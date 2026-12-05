// Shared wird with a friend (Supabase). Every rule — today's date, make-up
// window, streak — is computed by database functions with the server clock
// (see supabase/schema.sql). The page only reads results and reports progress.
import { CONFIG } from './config.js';
import * as store from './store.js';
import { dayKey } from './ui.js';

let sb = null, me = null, initP = null;
const subs = new Set();
export const configured = () => !!(CONFIG.supabaseUrl && CONFIG.supabaseAnonKey);
export const profile = () => me;
export const onChange = fn => { subs.add(fn); return () => subs.delete(fn); };
const emit = () => subs.forEach(f => { try { f(); } catch (e) { console.error(e); } });

async function client() {
  if (sb) return sb;
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'rq-auth' } });
  return sb;
}
const rpc = async (fn, args) => {
  const c = await client();
  const { data, error } = await c.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data;
};

// Restore an existing session (never creates an account on its own).
export function init() {
  if (!configured()) return Promise.resolve(null);
  initP ??= (async () => {
    const c = await client();
    const { data } = await c.auth.getSession();
    if (data.session) { me = await rpc('ensure_profile', {}); emit(); }
    return me;
  })().catch(e => { console.warn('social init', e); initP = null; return null; });
  return initP;
}
export async function signUp(name) {
  const c = await client();
  const { data } = await c.auth.getSession();
  if (!data.session) { const { error } = await c.auth.signInAnonymously(); if (error) throw new Error(error.message); }
  me = await rpc('ensure_profile', { p_name: name }); emit(); return me;
}
export async function rename(name) { me = await rpc('ensure_profile', { p_name: name }); emit(); return me; }
export const linkCode = () => rpc('create_link_code');
export async function claimLink(code) {
  const c = await client();
  const { data } = await c.auth.getSession();
  if (!data.session) { const { error } = await c.auth.signInAnonymously(); if (error) throw new Error(error.message); }
  me = await rpc('claim_link_code', { p_code: code }); emit(); return me;
}
export const myPacts = () => rpc('my_pacts');
export const createPact = wird => rpc('create_pact', { p_wird: wird, p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kuwait' });
export const joinPact = code => rpc('join_pact', { p_invite: code });
export const leavePact = id => rpc('leave_pact', { p_pact: id });
export const status = id => rpc('pact_status', { p_pact: id });
export const logWird = (id, n, makeup = false) => rpc('log_wird', { p_pact: id, p_ayahs: n, p_makeup: makeup });
export async function signOut() { const c = await client(); await c.auth.signOut(); me = null; emit(); }

// Report today's reading automatically: the ayahs read in the app (counted
// locally) that were not reported yet are sent to every pact.
let syncing = false;
export async function autoReport() {
  if (!me || syncing) return;
  syncing = true;
  try {
    const st = store.get(), k = dayKey();
    const read = st.daily[k]?.ayahs || 0;
    const rep = st.reported?.day === k ? st.reported.n : 0;
    const delta = read - rep;
    if (delta <= 0) return;
    const pacts = await myPacts();
    for (const p of pacts) if (p.paired) await logWird(p.id, delta);
    store.update(s => { s.reported = { day: k, n: read }; });
  } catch (e) { console.warn('autoReport', e); } finally { syncing = false; }
}

// In-app alerts: friend finished, make-up window closing. Uses the system
// notification only if the reader allowed it (and while the site is open).
const seen = {};
export async function watch(onAlert) {
  if (!me) return;
  try {
    const pacts = (await myPacts()).filter(p => p.paired);
    for (const p of pacts) {
      const s = await status(p.id);
      const mine = s.a.id === s.me ? 'a' : 'b', other = mine === 'a' ? 'b' : 'a';
      const today = s.calendar.at(-1), yest = s.calendar.at(-2);
      const prev = seen[p.id];
      if (prev && !prev.friendDone && today?.[other]?.done) alert(onAlert, 'friendDone', s[other].name);
      if (prev && !prev.meDone && today?.[mine]?.done) alert(onAlert, 'meDone');
      const left = (new Date(s.makeup_deadline) - new Date(s.server_now)) / 36e5;
      if (yest && !yest[mine]?.done && left < 3 && !prev?.warned) { alert(onAlert, 'makeupSoon', Math.max(1, Math.round(left * 60))); seen[p.id] = { ...(seen[p.id] || {}), warned: true }; }
      seen[p.id] = { ...(seen[p.id] || {}), friendDone: !!today?.[other]?.done, meDone: !!today?.[mine]?.done };
    }
  } catch (e) { console.warn('watch', e); }
}
function alert(cb, kind, arg) {
  const msg = cb(kind, arg);
  try { if (msg && 'Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') new Notification(msg); } catch {}
}
