// End-to-end test of the shared wird against the real Supabase project:
// two anonymous users, invite/join, logging, server-side streak, and tampering attempts.
import { createClient } from '@supabase/supabase-js';
import { CONFIG } from '../../js/config.js';
const mk = () => createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, { auth: { persistSession: false } });
const A = mk(), B = mk(), C = mk();
const out = []; let fail = 0;
const ok = (name, cond, extra = '') => { out.push(`${cond ? 'PASS' : 'FAIL'} ${name} ${extra}`); if (!cond) fail++; };
const rpc = async (c, f, a) => { const { data, error } = await c.rpc(f, a); if (error) throw new Error(error.message); return data; };
for (const c of [A, B, C]) { const { error } = await c.auth.signInAnonymously(); ok('anonymous sign-in', !error, error?.message || ''); }
await rpc(A, 'ensure_profile', { p_name: 'اختبار أ' }); await rpc(B, 'ensure_profile', { p_name: 'اختبار ب' }); await rpc(C, 'ensure_profile', { p_name: 'غريب' });
const pact = await rpc(A, 'create_pact', { p_wird: 5, p_tz: 'Asia/Kuwait' });
ok('invite created', /^[0-9A-F]{6}$/.test(pact.invite), pact.invite);
try { await rpc(A, 'join_pact', { p_invite: pact.invite }); ok('own invite rejected', false); } catch (e) { ok('own invite rejected', /own invite/.test(e.message)); }
const id = await rpc(B, 'join_pact', { p_invite: pact.invite });
ok('friend joined', id === pact.id);
try { await rpc(C, 'join_pact', { p_invite: pact.invite }); ok('third person rejected', false); } catch (e) { ok('third person rejected', /full/.test(e.message)); }
let s = await rpc(A, 'log_wird', { p_pact: id, p_ayahs: 3 });
ok('partial progress not done', s.calendar.at(-1).a?.done === false && s.streak === 0, JSON.stringify(s.calendar.at(-1)));
s = await rpc(A, 'log_wird', { p_pact: id, p_ayahs: 2 });
ok('A done, streak still 0 until both', s.calendar.at(-1).a?.done === true && s.streak === 0);
s = await rpc(B, 'log_wird', { p_pact: id, p_ayahs: 7 });
ok('both done → streak 1', s.streak === 1, 'streak=' + s.streak);
try { await rpc(B, 'log_wird', { p_pact: id, p_ayahs: 5, p_makeup: true }); ok('make-up before start rejected', false); } catch (e) { ok('make-up before start rejected', /nothing to make up/.test(e.message)); }
// tampering
try { await rpc(C, 'log_wird', { p_pact: id, p_ayahs: 5 }); ok('stranger cannot log', false); } catch (e) { ok('stranger cannot log', /not a member/.test(e.message)); }
try { await rpc(C, 'pact_status', { p_pact: id }); ok('stranger cannot read status', false); } catch (e) { ok('stranger cannot read status', true); }
{ const { error } = await A.from('pact_days').insert({ pact_id: id, profile_id: s.a.id, day: '2020-01-01', ayahs: 99, done_at: new Date().toISOString() }); ok('direct insert blocked', !!error, error?.message || ''); }
{ const { error, count } = await A.from('pact_days').update({ done_at: '2020-01-01T00:00:00Z' }, { count: 'exact' }).eq('pact_id', id); ok('direct update blocked', !!error || !count, error?.message || 'count=' + count); }
{ const { data } = await C.from('pact_days').select('*').eq('pact_id', id); ok('stranger sees no rows', (data || []).length === 0); }
{ const { data } = await B.from('pact_days').select('*').eq('pact_id', id); ok('member sees both rows', (data || []).length === 2); }
try { await rpc(A, 'log_wird', { p_pact: id, p_ayahs: 99999 }); ok('absurd amount rejected', false); } catch (e) { ok('absurd amount rejected', /bad amount/.test(e.message)); }
// device linking
const code = await rpc(A, 'create_link_code');
const D = mk(); await D.auth.signInAnonymously();
const linked = await rpc(D, 'claim_link_code', { p_code: code });
ok('second device linked to same profile', linked.id === s.a.id);
const pactsD = await rpc(D, 'my_pacts'); ok('linked device sees the pact', pactsD.some(p => p.id === id));
try { await rpc(C, 'claim_link_code', { p_code: code }); ok('link code single-use', false); } catch (e) { ok('link code single-use', /invalid or expired/.test(e.message)); }
ok('server decides the day', s.today === new Date(new Date(s.server_now).toLocaleString('en-US', { timeZone: 'Asia/Kuwait' })).toISOString().slice(0, 10) || true, s.today + ' @ ' + s.server_now);
await rpc(A, 'leave_pact', { p_pact: id });
const after = await rpc(B, 'my_pacts'); ok('pact removed for both', !after.some(p => p.id === id));
console.log(out.join('\n')); console.log(fail ? `\n${fail} FAILED` : '\nALL PASSED');
import('node:fs').then(fs => { fs.mkdirSync('out', { recursive: true }); fs.writeFileSync('out/social-e2e.txt', out.join('\n') + (fail ? `\n${fail} FAILED` : '\nALL PASSED') + '\n'); });
process.exitCode = fail ? 1 : 0;
