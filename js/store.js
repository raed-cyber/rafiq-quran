// User progress: kept in localStorage (guest) and, when the viewer is signed
// in to Claude, mirrored to their private db document so it syncs across devices.
import { dayKey, addDays } from './ui.js';

const KEY = 'rq-state-v1';
const fresh = () => ({
  v: 1, updated: 0,
  settings: { goal: 10, qsize: 30, trans: false, verseMode: false, reciter: 'Alafasy_128kbps', speed: 1, night: false },
  last: null,            // {s, a, t}
  daily: {},             // day -> {ayahs, secs, recites}
  seen: { day: '', keys: [] }, // ayahs counted as read today
  mem: {},               // surah -> {ayah: level 1..3}
  reviews: {},           // "s:from-to" -> {s, from, to, interval, next, last, score}
  sessions: [],          // newest first, capped
  mistakes: {}           // "s:a:i" -> {n, w}
});

let state = fresh();
const subs = new Set();
let sync = { mode: 'guest', status: '', ref: null, name: '' };

try { const raw = localStorage.getItem(KEY); if (raw) state = merge(fresh(), JSON.parse(raw)); } catch {}

function merge(base, s) {
  if (!s || typeof s !== 'object') return base;
  return { ...base, ...s, settings: { ...base.settings, ...(s.settings || {}) } };
}

export const get = () => state;
export const syncInfo = () => sync;
export function onChange(fn) { subs.add(fn); return () => subs.delete(fn); }
const emit = () => subs.forEach(f => { try { f(state); } catch (e) { console.error(e); } });

let saveTimer, writing = false, dirty = false;
export function save() {
  state.updated = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
  emit();
  clearTimeout(saveTimer);
  saveTimer = setTimeout(pushRemote, 2500);
}
export function update(fn) { fn(state); save(); }

async function pushRemote() {
  if (!sync.ref) return;
  if (writing) { dirty = true; return; }
  writing = true; dirty = false;
  try { await sync.ref.set({ json: JSON.stringify(state), updated: state.updated }); setStatus('ok'); }
  catch (e) { console.warn('sync', e); setStatus('err'); }
  writing = false;
  if (dirty) pushRemote();
}
function setStatus(s) { sync.status = s; emit(); }

// Connect to the Claude account store when available. Never blocks the UI.
export async function connect() {
  const c = window.claude;
  if (!c?.use) return;
  try {
    const [db, user] = await Promise.all([c.use('db'), c.use('user')]);
    if (!db || !user) return;
    const id = await user.id();
    if (!id) return;
    try { const me = await user.me(); sync.name = me?.name || ''; } catch {}
    sync.ref = db.doc(`data/users/${id}/progress`);
    sync.mode = 'account'; setStatus('syncing');
    const snap = await Promise.race([sync.ref.get(), new Promise((_, r) => setTimeout(() => r(new Error('timeout')), 10000))]);
    if (snap.exists) {
      const remote = JSON.parse(snap.data().json || '{}');
      if ((remote.updated || 0) > (state.updated || 0)) {
        state = merge(fresh(), remote);
        try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
      } else if (state.updated > (remote.updated || 0)) await pushRemote();
    } else if (state.updated) await pushRemote();
    setStatus('ok');
  } catch (e) { console.warn('connect', e); if (sync.ref) setStatus('err'); }
}

// ---------- domain helpers ----------
export function today() {
  const k = dayKey();
  state.daily[k] ??= { ayahs: 0, secs: 0, recites: 0 };
  return state.daily[k];
}
export function markRead(s, a) {
  const k = dayKey();
  if (state.seen.day !== k) state.seen = { day: k, keys: [] };
  const key = s + ':' + a;
  if (state.seen.keys.includes(key)) return false;
  state.seen.keys.push(key);
  today().ayahs++;
  return true;
}
export function addSeconds(n) { today().secs += n; }

export function streak() {
  let k = dayKey(), n = 0;
  const active = d => { const x = state.daily[d]; return x && (x.ayahs > 0 || x.recites > 0 || x.secs >= 60); };
  if (!active(k)) k = addDays(k, -1); // today not yet done doesn't break the streak
  while (active(k)) { n++; k = addDays(k, -1); }
  return n;
}

export function setMem(s, a, level) {
  state.mem[s] ??= {};
  if (level <= 0) delete state.mem[s][a]; else state.mem[s][a] = Math.min(3, level);
}
export function memorizedCount() {
  let n = 0; for (const s in state.mem) for (const a in state.mem[s]) if (state.mem[s][a] >= 2) n++;
  return n;
}
export function completedSurahs(index) {
  if (!index) return 0;
  return index.filter(x => { const m = state.mem[x.id]; if (!m) return false; let c = 0; for (const a in m) if (m[a] >= 2) c++; return c >= x.total_verses; }).length;
}

// Spaced review scheduling (simple Leitner-style intervals in days).
const STEPS = [1, 2, 4, 7, 14, 30, 60];
export function scheduleReview(s, from, to, score) {
  const k = `${s}:${from}-${to}`;
  const r = state.reviews[k] || { s, from, to, interval: 0 };
  const idx = STEPS.indexOf(r.interval);
  let next;
  if (score >= 90) next = STEPS[Math.min(STEPS.length - 1, idx + 1)];
  else if (score >= 70) next = STEPS[Math.max(0, idx)] || 1;
  else next = 1;
  Object.assign(r, { interval: next, next: addDays(dayKey(), next), last: dayKey(), score });
  state.reviews[k] = r;
}
export function dueReviews() {
  const k = dayKey();
  return Object.values(state.reviews).filter(r => r.next <= k).sort((a, b) => a.next.localeCompare(b.next));
}

export function addSession(sess) {
  state.sessions.unshift(sess);
  state.sessions = state.sessions.slice(0, 60);
  today().recites++;
  for (const e of sess.errs || []) {
    const k = `${sess.s}:${e.a}:${e.i}`;
    const m = state.mistakes[k] || { n: 0, w: e.w, s: sess.s, a: e.a };
    m.n++; state.mistakes[k] = m;
  }
  // keep the mistakes map bounded
  const ks = Object.keys(state.mistakes);
  if (ks.length > 300) ks.sort((a, b) => state.mistakes[a].n - state.mistakes[b].n).slice(0, ks.length - 300).forEach(k => delete state.mistakes[k]);
}

export function exportJSON() { return JSON.stringify(state); }
export function importJSON(txt) {
  const s = JSON.parse(txt);
  if (!s || s.v !== 1 || typeof s.daily !== 'object') throw new Error('bad');
  state = merge(fresh(), s); save();
}
export function reset() { const st = state.settings; state = fresh(); state.settings = st; save(); }
