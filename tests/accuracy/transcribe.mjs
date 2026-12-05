// Phase A (needs network + ffmpeg): download the real recitations, segment them
// with the site's own Segmenter, transcribe every segment (and its two halves,
// for the re-analysis step) with each model, and save everything to
// out/transcripts.json. Phase B (evaluate.mjs) scores the saved transcripts.
import { pipeline } from '@huggingface/transformers';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { CASES, MODELS } from './cases.mjs';
import { Segmenter, splitHalf, SR } from '../../js/recite/segmenter.js';

const OUT = path.resolve('out'); const CACHE = path.resolve('cache');
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(CACHE, { recursive: true });
const only = process.env.MODELS ? process.env.MODELS.split(',') : Object.keys(MODELS);
const pad = n => String(n).padStart(3, '0');

async function download(url, file) {
  if (fs.existsSync(file)) return;
  for (let t = 0; t < 4; t++) {
    try { const r = await fetch(url); if (!r.ok) throw new Error(r.status + ' ' + url); fs.writeFileSync(file, Buffer.from(await r.arrayBuffer())); return; }
    catch (e) { if (t === 3) throw e; await new Promise(r => setTimeout(r, 2000 * (t + 1))); }
  }
}
function decode(file, filters = '') {
  const args = ['-v', 'error', '-i', file, ...(filters ? ['-af', filters] : []), '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'];
  const buf = execFileSync('ffmpeg', args, { maxBuffer: 1 << 30 });
  return new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4).slice();
}
function addNoise(x, snrDb, seed = 7) {
  // white Gaussian noise relative to the RMS of the voiced part
  let e = 0, c = 0; for (const v of x) if (Math.abs(v) > 0.01) { e += v * v; c++; }
  const rms = Math.sqrt(e / Math.max(c, 1)), nr = rms / 10 ** (snrDb / 20);
  let s = seed; const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const y = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) { const g = Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd()); y[i] = x[i] + nr * g; }
  return y;
}
const concat = arr => { const n = arr.reduce((a, b) => a + b.length, 0), y = new Float32Array(n); let o = 0; for (const a of arr) { y.set(a, o); o += a.length; } return y; };

async function caseAudio(c) {
  const parts = [];
  for (const [s, a] of c.audio) {
    const f = path.join(CACHE, `${c.reciter}_${pad(s)}${pad(a)}.mp3`);
    await download(`https://everyayah.com/data/${c.reciter}/${pad(s)}${pad(a)}.mp3`, f);
    let filt = '';
    if (c.fx === 'phone') filt = 'highpass=f=300,lowpass=f=3400,aresample=8000,aresample=16000';
    if (c.fx?.startsWith('tempo')) filt = `atempo=${c.fx.slice(5)}`;
    parts.push(decode(f, filt));
  }
  let x = concat(parts);
  if (c.fx?.startsWith('noise')) x = addNoise(x, Number(c.fx.slice(5)));
  return x;
}
function segment(x) {
  const segs = []; const sg = new Segmenter(s => segs.push(s));
  for (let i = 0; i < x.length; i += 2048) sg.push(x.subarray(i, i + 2048));   // stream like a microphone
  sg.flush();
  return segs;
}

const file = path.join(OUT, 'transcripts.json');
const db = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { cases: {}, models: {} };
const audioCache = new Map();

for (const mk of only) {
  const M = MODELS[mk];
  let asr;
  const t0 = Date.now();
  try { asr = await pipeline('automatic-speech-recognition', M.id, { dtype: M.dtype }); }
  catch (e) { console.error('model load failed', mk, e.message); db.models[mk] = { error: e.message }; continue; }
  const opts = M.language ? { language: M.language, task: 'transcribe' } : {};
  const run = async a => { try { return (await asr(a, opts)).text.trim(); } catch (e) { if (opts.language) { delete opts.language; delete opts.task; return (await asr(a, opts)).text.trim(); } throw e; } };
  let audioSec = 0, procMs = 0;
  for (const c of CASES) {
    if (!audioCache.has(c.id)) {
      const x = await caseAudio(c);
      const segs = segment(x);
      audioCache.set(c.id, segs);
      db.cases[c.id] = { dur: x.length / SR, segs: segs.map(s => ({ start: +s.start.toFixed(2), end: +s.end.toFixed(2), speech: +s.speech.toFixed(2), forced: s.forced })) };
    }
    const segs = audioCache.get(c.id);
    const rec = (db.cases[c.id].models ??= {})[mk] = { full: [], halves: [], joins: [] };
    for (const s of segs) {
      const t = Date.now();
      rec.full.push(await run(s.audio));
      if (s.end - s.start >= 1.6) { const [a, b] = splitHalf(s.audio); rec.halves.push([await run(a), await run(b)]); } else rec.halves.push(null);
      procMs += Date.now() - t; audioSec += s.audio.length / SR;
    }
    // neighbouring segments read together (re-analysis of words cut by a pause)
    for (let k = 0; k + 1 < segs.length; k++) {
      const A = segs[k], B = segs[k + 1];
      if (B.start - A.end > 1.2 || B.end - A.start > 22) { rec.joins.push(null); continue; }
      const y = new Float32Array(A.audio.length + B.audio.length); y.set(A.audio); y.set(B.audio, A.audio.length);
      rec.joins.push(await run(y));
    }
    console.log(mk, c.id, segs.length, 'segments');
  }
  db.models[mk] = { ...M, loadMs: Date.now() - t0 - procMs, audioSec: +audioSec.toFixed(1), procMs, rtf: +(procMs / 1000 / audioSec).toFixed(3) };
  fs.writeFileSync(file, JSON.stringify(db));
}
fs.writeFileSync(file, JSON.stringify(db));

// reference text for every ayah used (from the same source as the site)
const need = new Set(); for (const c of CASES) for (const [s] of [...c.audio, ...c.ref]) need.add(s);
const quran = {};
for (const s of need) { const r = await fetch(`https://cdn.jsdelivr.net/npm/quran-json@3.1.2/dist/chapters/${s}.json`); quran[s] = (await r.json()).verses.map(v => ({ id: v.id, text: v.text })); }
fs.writeFileSync(path.join(OUT, 'quran-subset.json'), JSON.stringify(quran));
console.log('done');
