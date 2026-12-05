// Phase B: score saved transcripts. Runs offline.
//   BEFORE = previous matcher (two states: correct / mistake), as shipped before this change
//   AFTER  = new matcher (correct / unclear / confirmed mistake) + re-analysis of doubtful segments
// Metrics (per category, words weighted):
//   correct recitations → recognised % (words judged correct), false-error % (words wrongly
//                         called mistakes), unclear % (words the system asks to repeat)
//   mistake cases       → detected % (true mistakes flagged as mistakes), flagged % (as mistake
//                         or unclear), false-error % on the words that were read correctly
import fs from 'node:fs';
import path from 'node:path';
import { CASES, MODELS } from './cases.mjs';
import { tokenize, hypWords, compare } from '../../js/arabic.js';
import { Session } from '../../js/recite/session.js';
import * as v1 from '../legacy/arabic_v1.js';

const OUT = path.resolve('out');
const db = JSON.parse(fs.readFileSync(path.join(OUT, 'transcripts.json'), 'utf8'));
const quran = JSON.parse(fs.readFileSync(path.join(OUT, 'quran-subset.json'), 'utf8'));
const verse = (s, a) => quran[s][a - 1];

// reference tokens for a list of [s,a] (may span surahs)
function refTokens(list) {
  const out = [];
  for (const [s, a] of list) for (const t of tokenize([verse(s, a)], Number(s))) out.push({ ...t, key: `${s}:${a}` });
  return out;
}
// expected mistakes: reference words that the recited text does not contain (LCS on exact word identity)
function gold(c, ref) {
  if (c.kind !== 'mistake') return new Set();
  const heard = refTokens(c.audio).map(t => t.n);
  const n = ref.length, m = heard.length, L = Array.from({ length: n + 1 }, () => new Int16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = compare(ref[i].n, heard[j]) === 'same' ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const keep = new Set(); let i = 0, j = 0;
  while (i < n && j < m) { if (compare(ref[i].n, heard[j]) === 'same') { keep.add(i); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  return new Set(ref.map((_, k) => k).filter(k => !keep.has(k)));
}

// BEFORE: the previous algorithm (v1 align over the whole transcript; 'bad' and 'miss' are both mistakes)
function before(c, texts) {
  const ref = v1.tokenize(c.ref.map(([s, a]) => verse(s, a)));
  const r = v1.align(ref, v1.hypWords(texts.join(' ')), false);
  return r.words.map(w => (w.st === 'ok' ? 'ok' : 'err'));
}
// AFTER: the new pipeline, replayed from the saved transcripts
async function after(c, rec, meta, reanalyze) {
  const ref = refTokens(c.ref);
  const byId = new Map();
  const ses = new Session({
    ref,
    transcribe: async a => (a.join != null ? (rec.joins?.[a.join] ?? '') : a.part ? (rec.halves[a.k]?.[a.part === 'a' ? 0 : 1] ?? '') : rec.full[a.k]),
    split: a => [{ k: a.k, part: 'a' }, { k: a.k, part: 'b' }],
    join: (a, b) => ({ join: a.k })
  });
  meta.segs.forEach((s, k) => { const seg = { id: k, start: s.start, end: s.end, speech: s.speech, audio: { k } }; byId.set(k, seg); ses.add(seg); });
  const res = await ses.finish({ reanalyze, budgetSec: 1e9 });
  return res.words.map(w => w.st);
}

function tally(states, G) {
  const t = { n: 0, ok: 0, unclear: 0, err: 0, notread: 0, g: G.size, gErr: 0, gAny: 0, clean: 0, cleanErr: 0 };
  states.forEach((s, k) => {
    t.n++; t[s] = (t[s] || 0) + 1;
    if (G.has(k)) { if (s === 'err') t.gErr++; if (s === 'err' || s === 'unclear') t.gAny++; }
    else { t.clean++; if (s === 'err') t.cleanErr++; }
  });
  return t;
}
const sum = (a, b) => { const o = { ...a }; for (const k in b) o[k] = (o[k] || 0) + b[k]; return o; };
const pct = (x, y) => (y ? +(100 * x / y).toFixed(1) : null);

const rows = [];   // {model, pipeline, case, cats, kind, tally}
for (const mk of Object.keys(MODELS)) {
  if (!db.models[mk] || db.models[mk].error) continue;
  for (const c of CASES) {
    const meta = db.cases[c.id]; const rec = meta?.models?.[mk]; if (!rec) continue;
    const ref = refTokens(c.ref), G = gold(c, ref);
    rows.push({ model: mk, pipe: 'before', c, t: tally(before(c, rec.full), G) });
    rows.push({ model: mk, pipe: 'after-no-reanalysis', c, t: tally(await after(c, rec, meta, false), G) });
    rows.push({ model: mk, pipe: 'after', c, t: tally(await after(c, rec, meta, true), G) });
  }
}

const CATS = ['slow', 'normal', 'fast', 'madd', 'ghunna', 'waqf', 'muqattaat', 'clarity', 'speed', 'similar', 'skip'];
const report = { generated: new Date().toISOString(), models: db.models, summary: [], byCategory: [], cases: [] };
for (const mk of Object.keys(MODELS)) for (const pipe of ['before', 'after-no-reanalysis', 'after']) {
  const R = rows.filter(r => r.model === mk && r.pipe === pipe); if (!R.length) continue;
  const corr = R.filter(r => r.c.kind === 'correct').reduce((a, r) => sum(a, r.t), {});
  const mis = R.filter(r => r.c.kind === 'mistake').reduce((a, r) => sum(a, r.t), {});
  report.summary.push({ model: mk, pipe, words: corr.n, recognised: pct(corr.ok, corr.n), falseError: pct(corr.err, corr.n), unclear: pct(corr.unclear, corr.n), notRead: pct(corr.notread || 0, corr.n),
    mistakeWords: mis.g, detected: pct(mis.gErr, mis.g), flagged: pct(mis.gAny, mis.g), falseErrorOnCorrectWords: pct(mis.cleanErr, mis.clean) });
  for (const cat of CATS) {
    const C = R.filter(r => r.c.cats.includes(cat)); if (!C.length) continue;
    const t = C.reduce((a, r) => sum(a, r.t), {});
    report.byCategory.push(C[0].c.kind === 'mistake'
      ? { model: mk, pipe, cat, words: t.n, mistakeWords: t.g, detected: pct(t.gErr, t.g), flagged: pct(t.gAny, t.g), falseErrorOnCorrectWords: pct(t.cleanErr, t.clean) }
      : { model: mk, pipe, cat, words: t.n, recognised: pct(t.ok, t.n), falseError: pct(t.err, t.n), unclear: pct(t.unclear, t.n) });
  }
}
for (const r of rows) report.cases.push({ model: r.model, pipe: r.pipe, id: r.c.id, kind: r.c.kind, ...r.t });
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));

// markdown
const L = [];
L.push(`# تقرير دقة التسميع`, '', `أُنشئ: ${report.generated}`, '');
L.push('| النموذج | المسار | كلمات | تعرّف صحيح % | أخطاء وهمية % | غير واضح % | كشف الأخطاء الحقيقية % | تنبيه (خطأ أو غير واضح) % |', '|---|---|---|---|---|---|---|---|');
for (const s of report.summary) L.push(`| ${s.model} | ${s.pipe} | ${s.words} | ${s.recognised} | ${s.falseError} | ${s.unclear} | ${s.detected} | ${s.flagged} |`);
L.push('', '## حسب الفئة', '', '| النموذج | المسار | الفئة | كلمات | تعرّف % | أخطاء وهمية % | غير واضح % | كشف % | تنبيه % |', '|---|---|---|---|---|---|---|---|---|');
for (const s of report.byCategory) L.push(`| ${s.model} | ${s.pipe} | ${s.cat} | ${s.words} | ${s.recognised ?? ''} | ${s.falseError ?? s.falseErrorOnCorrectWords ?? ''} | ${s.unclear ?? ''} | ${s.detected ?? ''} | ${s.flagged ?? ''} |`);
L.push('', '## سرعة النماذج', '', '| النموذج | ثواني صوت | زمن المعالجة / زمن الصوت |', '|---|---|---|');
for (const [k, m] of Object.entries(db.models)) L.push(`| ${k} | ${m.audioSec ?? '-'} | ${m.rtf ?? m.error} |`);
fs.writeFileSync(path.join(OUT, 'report.md'), L.join('\n'));
console.log(L.slice(0, 16).join('\n'));
