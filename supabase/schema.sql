-- رفيق القرآن — shared daily wird (ورد مشترك) between two friends.
-- All rules (which day it is, whether a day was kept, make-up window, streak)
-- are evaluated here with the database clock, never with the device clock.
-- Clients can only READ their own rows; every write goes through the
-- SECURITY DEFINER functions below.

create extension if not exists pgcrypto;

create table if not exists profiles (
  id uuid primary key default gen_random_uuid(),
  name text not null default '' check (char_length(name) <= 40),
  created_at timestamptz not null default now()
);
-- every signed-in device (anonymous auth user) belongs to one profile
create table if not exists devices (
  auth_uid uuid primary key,
  profile_id uuid not null references profiles(id) on delete cascade,
  added_at timestamptz not null default now()
);
create table if not exists link_codes (
  code text primary key,
  profile_id uuid not null references profiles(id) on delete cascade,
  expires_at timestamptz not null
);
create table if not exists pacts (
  id uuid primary key default gen_random_uuid(),
  a uuid not null references profiles(id) on delete cascade,
  b uuid references profiles(id) on delete cascade,
  invite text unique not null,
  wird int not null check (wird between 1 and 1000),
  tz text not null default 'Asia/Kuwait',
  start_day date not null,
  created_at timestamptz not null default now()
);
create table if not exists pact_days (
  pact_id uuid not null references pacts(id) on delete cascade,
  profile_id uuid not null references profiles(id) on delete cascade,
  day date not null,
  ayahs int not null default 0,
  done_at timestamptz,          -- when the wird was reached (server time)
  made_up boolean not null default false,
  primary key (pact_id, profile_id, day)
);

alter table profiles enable row level security;
alter table devices enable row level security;
alter table link_codes enable row level security;
alter table pacts enable row level security;
alter table pact_days enable row level security;

create or replace function me() returns uuid language sql stable security definer set search_path = public, extensions as
$$ select profile_id from devices where auth_uid = auth.uid() $$;

drop policy if exists p_read on profiles;
create policy p_read on profiles for select using (
  id = me() or id in (select a from pacts where b = me()) or id in (select b from pacts where a = me()));
drop policy if exists d_read on devices;
create policy d_read on devices for select using (profile_id = me());
drop policy if exists pa_read on pacts;
create policy pa_read on pacts for select using (a = me() or b = me());
drop policy if exists pd_read on pact_days;
create policy pd_read on pact_days for select using (pact_id in (select id from pacts where a = me() or b = me()));

-- ---------- identity ----------
create or replace function ensure_profile(p_name text default null) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare pid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select profile_id into pid from devices where auth_uid = auth.uid();
  if pid is null then
    insert into profiles(name) values (coalesce(left(p_name, 40), '')) returning id into pid;
    insert into devices(auth_uid, profile_id) values (auth.uid(), pid);
  elsif p_name is not null then
    update profiles set name = left(p_name, 40) where id = pid;
  end if;
  return (select json_build_object('id', id, 'name', name) from profiles where id = pid);
end $$;

-- link another device to the same profile (code valid 10 minutes)
create or replace function create_link_code() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare c text;
begin
  if me() is null then raise exception 'no profile'; end if;
  c := upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8));
  insert into link_codes values (c, me(), now() + interval '10 minutes');
  return c;
end $$;
create or replace function claim_link_code(p_code text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare pid uuid;
begin
  select profile_id into pid from link_codes where code = upper(trim(p_code)) and expires_at > now();
  if pid is null then raise exception 'invalid or expired code'; end if;
  delete from link_codes where code = upper(trim(p_code));
  insert into devices(auth_uid, profile_id) values (auth.uid(), pid)
    on conflict (auth_uid) do update set profile_id = excluded.profile_id;
  return (select json_build_object('id', id, 'name', name) from profiles where id = pid);
end $$;

-- ---------- pacts ----------
create or replace function today_in(p_tz text) returns date language sql stable as
$$ select (now() at time zone p_tz)::date $$;

create or replace function create_pact(p_wird int, p_tz text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare r pacts;
begin
  if me() is null then raise exception 'no profile'; end if;
  if not exists (select 1 from pg_timezone_names where name = p_tz) then p_tz := 'Asia/Kuwait'; end if;
  insert into pacts(a, invite, wird, tz, start_day)
  values (me(), upper(substr(encode(gen_random_bytes(5), 'hex'), 1, 6)), greatest(1, least(p_wird, 1000)), p_tz, today_in(p_tz))
  returning * into r;
  return json_build_object('id', r.id, 'invite', r.invite);
end $$;

create or replace function join_pact(p_invite text) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare r pacts;
begin
  if me() is null then raise exception 'no profile'; end if;
  select * into r from pacts where invite = upper(trim(p_invite));
  if r.id is null then raise exception 'invite not found'; end if;
  if r.a = me() then raise exception 'own invite'; end if;
  if r.b is not null and r.b <> me() then raise exception 'pact is full'; end if;
  update pacts set b = me(), start_day = today_in(r.tz) where id = r.id and b is null;
  return r.id;
end $$;

create or replace function leave_pact(p_pact uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  delete from pacts where id = p_pact and (a = me() or b = me());
end $$;

-- Report reading progress. The server decides the day. p_makeup = true credits
-- yesterday instead (allowed only until the end of today: one-day make-up window).
create or replace function log_wird(p_pact uuid, p_ayahs int, p_makeup boolean default false) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare r pacts; d date; cur pact_days;
begin
  select * into r from pacts where id = p_pact and (a = me() or b = me());
  if r.id is null then raise exception 'not a member'; end if;
  if p_ayahs < 1 or p_ayahs > 2000 then raise exception 'bad amount'; end if;
  d := today_in(r.tz);
  if p_makeup then
    d := d - 1;
    if d < r.start_day then raise exception 'nothing to make up'; end if;
  end if;
  insert into pact_days(pact_id, profile_id, day, ayahs, made_up)
  values (p_pact, me(), d, p_ayahs, p_makeup)
  on conflict (pact_id, profile_id, day) do update set ayahs = pact_days.ayahs + excluded.ayahs,
    made_up = pact_days.made_up or excluded.made_up;
  update pact_days set done_at = now()
   where pact_id = p_pact and profile_id = me() and day = d and done_at is null and ayahs >= r.wird;
  return pact_status(p_pact);
end $$;

-- Streak and calendar, evaluated with the server clock.
-- A day is kept when BOTH members reached the wird by the end of the following
-- day (same day, or made up the next day). Today never breaks the streak while
-- it is still open; yesterday stays open until today ends (make-up window).
create or replace function pact_status(p_pact uuid) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare r pacts; t date; d date; streak int := 0; best int := 0; run int := 0; broken boolean := false;
  cal json; ka boolean; kb boolean; deadline timestamptz;
begin
  select * into r from pacts where id = p_pact and (a = me() or b = me());
  if r.id is null then raise exception 'not a member'; end if;
  t := today_in(r.tz);
  -- streak: walk back from yesterday (today counts only once both are done)
  d := t;
  if exists (select 1 from pact_days where pact_id = r.id and day = t and done_at is not null group by day having count(*) = 2) then streak := 1; end if;
  d := t - 1;
  while r.b is not null and d >= r.start_day loop
    select count(*) = 2 into ka from pact_days where pact_id = r.id and day = d and done_at is not null
      and done_at < ((d + 2)::timestamp at time zone r.tz);
    if ka then streak := streak + 1;
    elsif d = t - 1 then null;  -- yesterday still in make-up window: neither adds nor breaks
    else exit; end if;
    d := d - 1;
  end loop;
  -- best streak over the whole history
  for d in select generate_series(r.start_day, t, interval '1 day')::date loop
    select count(*) = 2 into kb from pact_days where pact_id = r.id and day = d and done_at is not null
      and done_at < ((d + 2)::timestamp at time zone r.tz);
    if kb then run := run + 1; best := greatest(best, run); elsif d < t - 1 then run := 0; end if;
  end loop;
  select json_agg(x order by x.day) into cal from (
    select g::date as day,
      (select json_build_object('ayahs', ayahs, 'done', done_at is not null, 'late', done_at >= ((g::date + 1)::timestamp at time zone r.tz), 'made_up', made_up)
         from pact_days where pact_id = r.id and profile_id = r.a and day = g::date) as a,
      (select json_build_object('ayahs', ayahs, 'done', done_at is not null, 'late', done_at >= ((g::date + 1)::timestamp at time zone r.tz), 'made_up', made_up)
         from pact_days where pact_id = r.id and profile_id = r.b and day = g::date) as b
    from generate_series(greatest(r.start_day, t - 41), t, interval '1 day') g) x;
  deadline := ((t + 1)::timestamp at time zone r.tz);   -- yesterday's make-up closes when today ends
  return json_build_object(
    'id', r.id, 'invite', r.invite, 'wird', r.wird, 'tz', r.tz, 'today', t, 'start', r.start_day,
    'me', me(), 'a', json_build_object('id', r.a, 'name', (select name from profiles where id = r.a)),
    'b', case when r.b is null then null else json_build_object('id', r.b, 'name', (select name from profiles where id = r.b)) end,
    'streak', streak, 'best', greatest(best, streak), 'calendar', coalesce(cal, '[]'::json),
    'makeup_deadline', deadline, 'server_now', now());
end $$;

create or replace function my_pacts() returns json
language sql security definer set search_path = public, extensions as $$
  select coalesce(json_agg(json_build_object('id', id, 'invite', invite, 'wird', wird, 'paired', b is not null) order by created_at), '[]'::json)
  from pacts where a = me() or b = me()
$$;

revoke all on function ensure_profile(text), create_link_code(), claim_link_code(text), create_pact(int, text), join_pact(text), leave_pact(uuid), log_wird(uuid, int, boolean), pact_status(uuid), my_pacts() from public, anon;
grant execute on function ensure_profile(text), create_link_code(), claim_link_code(text), create_pact(int, text), join_pact(text), leave_pact(uuid), log_wird(uuid, int, boolean), pact_status(uuid), my_pacts() to authenticated;
grant select on profiles, devices, pacts, pact_days to authenticated;
revoke insert, update, delete on profiles, devices, link_codes, pacts, pact_days from anon, authenticated;
revoke select on link_codes from anon, authenticated;
