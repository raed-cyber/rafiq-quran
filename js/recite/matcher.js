// Recitation ↔ reference alignment with a three-way verdict per word:
//   ok      – the word was heard and matches the text
//   unclear – the system is not sure (asks the reciter to repeat); never counted as a mistake
//   err     – a confirmed deviation: a clearly different word, or a skipped word/phrase
//             while the surrounding words were heard cleanly
// Plus "pend" (live: not reached yet) and "notread" (final: outside what was recited).
// Pure module: runs in the browser and in Node (accuracy tests).
import { sim, compare } from '../arabic.js';

// word quality: 1 = same word (spelling/tajweed variants only), 0.6 = one letter differs, < 0.3 = different
export const OK = 1;
export const UNC = 0.6;
const SHORT = 2;             // very short words (و، في، من، لا) are often swallowed by recognizers

const q1 = (a, h) => { const v = compare(a, h); return v === 'same' ? 1 : v === 'near' ? 0.6 : 0.3 * sim(a, h); };
// two words pronounced as one: a final long vowel before a sakin is not pronounced (هدى للمتقين → هدللمتقين)
const pair = (a, b, h) => Math.max(q1(a + b, h), q1(a.replace(/[\u0627\u0648\u064A]+$/, '') + b, h));
const simRef = (r, h) => {
  if (!h || h === '#') return 0;
  let s = q1(r.n, h);
  if (r.alts) for (const a of r.alts) s = Math.max(s, q1(a, h));
  return s;
};

// hyp: [{w, seg}]  (w = normalized word, seg = segment index)
export function align(ref, hyp, live = false) {
  const n = ref.length, m = hyp.length, W = m + 1;
  const D = new Float32Array((n + 1) * W), B = new Uint8Array((n + 1) * W), K = new Uint8Array((n + 1) * W);
  const DEL = 1, INS = 0.55;
  const pc = s => (s >= OK ? 0 : s >= UNC ? 0.7 : 1.05);
  for (let j = 1; j <= m; j++) { D[j] = j * INS; B[j] = 2; }
  for (let i = 1; i <= n; i++) { D[i * W] = i * DEL; B[i * W] = 1; }
  for (let i = 1; i <= n; i++) {
    const r = ref[i - 1], maxK = r.alts ? 6 : 3;
    for (let j = 1; j <= m; j++) {
      let best = D[(i - 1) * W + j - 1] + pc(simRef(r, hyp[j - 1].w)) + i * 1e-4, bt = 3, bk = 1;
      // a skipped passage is one contiguous gap: opening a new gap costs a little more
      const del = D[(i - 1) * W + j] + DEL + (B[(i - 1) * W + j] === 1 ? 0 : 0.02); if (del < best) { best = del; bt = 1; }
      const ins = D[i * W + j - 1] + INS; if (ins < best) { best = ins; bt = 2; }
      // one reference word heard as k pieces ("يايها" → "يا ايها", "الم" → "الف لام ميم")
      let cat = hyp[j - 1].w;
      for (let k = 2; k <= maxK && j - k >= 0; k++) {
        cat = hyp[j - k].w + cat;
        const s = simRef(r, cat);
        if (s >= OK) { const c = D[(i - 1) * W + j - k] + pc(s) + 0.05 * (k - 1); if (c < best) { best = c; bt = 4; bk = k; } }
      }
      // two reference words heard as 1–3 pieces with a shifted boundary
      // ("من ربهم" → "مربهم", "اياك نعبد" → "ايا كان عبد")
      if (i > 1) {
        let hc = '';
        for (let k = 1; k <= 3 && j - k >= 0; k++) {
          hc = hyp[j - k].w + hc;
          const s = pair(ref[i - 2].n, r.n, hc);
          if (s >= OK) { const c = D[(i - 2) * W + j - k] + 0.05 * k; if (c < best) { best = c; bt = 5; bk = k; } }
        }
      }
      D[i * W + j] = best; B[i * W + j] = bt; K[i * W + j] = bk;
    }
  }
  let endI = n;
  if (live) { let bc = Infinity; for (let i = 0; i <= n; i++) { const c = D[i * W + m] - i * 0.001; if (c <= bc) { bc = c; endI = i; } } }
  const ops = ref.map(() => ({ op: live ? 'pend' : 'del', hj: [], s: 0, heard: '' }));
  const extra = [];
  let i = endI, j = m;
  while (i > 0 || j > 0) {
    const bt = i === 0 ? 2 : j === 0 ? 1 : B[i * W + j];
    if (bt === 3) { const s = simRef(ref[i - 1], hyp[j - 1].w); ops[i - 1] = { op: s >= OK ? 'match' : 'sub', hj: [j - 1], s, heard: hyp[j - 1].w }; i--; j--; }
    else if (bt === 4) { const k = K[i * W + j], hj = []; for (let q = j - k; q < j; q++) hj.push(q); const heard = hj.map(q => hyp[q].w).join(' '); ops[i - 1] = { op: 'match', hj, s: simRef(ref[i - 1], hj.map(q => hyp[q].w).join('')), heard }; i--; j -= k; }
    else if (bt === 5) { const k = K[i * W + j], hj = []; for (let q = j - k; q < j; q++) hj.push(q); const heard = hj.map(q => hyp[q].w).join(' '); ops[i - 1] = { op: 'match', hj, s: 1, heard }; ops[i - 2] = { op: 'match', hj, s: 1, heard }; i -= 2; j -= k; }
    else if (bt === 1) { ops[i - 1] = { op: 'del', hj: [], s: 0, heard: '' }; i--; }
    else { extra.push(j - 1); j--; }
  }
  return { ops, extra: extra.reverse(), reached: endI };
}

// segInfo[k] = {weak: bool}  (weak = the recognizer probably lost audio in that segment)
export function classify(ref, hyp, al, segInfo = [], live = false) {
  const { ops } = al;
  const n = ref.length;
  const st = new Array(n);
  // span actually recited: first..last reference word that has any hypothesis attached
  let first = -1, last = -1;
  ops.forEach((o, k) => { if (o.hj.length) { if (first < 0) first = k; last = k; } });
  const weakAt = k => { const o = ops[k]; return o.hj.some(q => segInfo[hyp[q].seg]?.weak); };
  const segOf = k => (ops[k].hj.length ? hyp[ops[k].hj[0]].seg : -1);

  for (let k = 0; k < n; k++) {
    const o = ops[k], r = ref[k];
    if (o.op === 'pend') { st[k] = { st: 'pend' }; continue; }
    if (o.op === 'match') { st[k] = { st: 'ok', heard: o.heard, s: o.s }; continue; }
    if (o.op === 'sub') {
      const h = o.heard;
      if (h === '#') st[k] = { st: 'unclear', heard: h, why: 'num' };
      else if (o.s >= UNC) st[k] = { st: 'unclear', heard: h, why: 'near' };
      else if (weakAt(k)) st[k] = { st: 'unclear', heard: h, why: 'weak' };
      else st[k] = { st: 'err', heard: h, why: 'diff' };
      continue;
    }
    // deletion
    if (first < 0 || k < first || k > last) { st[k] = { st: live ? 'pend' : 'notread' }; continue; }
    st[k] = null; // decided below per run
  }
  // runs of deletions inside the recited span
  for (let k = 0; k < n; k++) {
    if (st[k] !== null) continue;
    let e = k; while (e + 1 < n && st[e + 1] === null) e++;
    const len = e - k + 1;
    const L = k - 1, R = e + 1;                         // neighbours (exist: run is inside the span)
    const lOk = st[L]?.st === 'ok', rOk = st[R]?.st === 'ok';
    const sL = segOf(L), sR = segOf(R);
    const contiguous = lOk && rOk && ops[R].hj[0] === ops[L].hj[ops[L].hj.length - 1] + 1; // nothing heard in between
    const weak = (sL >= 0 && segInfo[sL]?.weak) || (sR >= 0 && segInfo[sR]?.weak);
    const boundary = sL !== sR;                         // gap falls between two audio segments
    const allShort = ref.slice(k, e + 1).every(r => r.n.length <= SHORT);
    let verdict;
    if (len >= 3 && lOk && rOk && !weak) verdict = 'err';            // a phrase / ayah was skipped
    else if (contiguous && !weak && !boundary && !allShort) verdict = 'err';
    else verdict = 'unclear';
    for (let q = k; q <= e; q++) st[q] = { st: verdict, heard: '', why: verdict === 'err' ? 'skip' : boundary ? 'boundary' : weak ? 'weak' : 'unheard' };
    k = e;
  }
  const c = { ok: 0, unclear: 0, err: 0, notread: 0, pend: 0 };
  st.forEach(x => c[x.st]++);
  const reached = c.ok + c.unclear + c.err;
  return { words: st, counts: c, reached, extra: al.extra, score: reached ? Math.round((c.ok / reached) * 100) : 0 };
}

// Convenience: full verdict for a list of segment transcripts.
// segs: [{text, weak}] ; hypWordsFn = arabic.hypWords
export function judge(ref, segs, hypWordsFn, live = false) {
  const hyp = [];
  segs.forEach((sg, k) => { for (const w of hypWordsFn(sg.text || '')) hyp.push({ w, seg: k }); });
  const al = align(ref, hyp, live);
  return { ...classify(ref, hyp, al, segs, live), hyp, al };
}

// Collapse recognizer loops ("قل قل قل قل") that Whisper sometimes produces on long silences.
export function dedupeLoops(text) {
  const w = String(text).split(/\s+/).filter(Boolean);
  for (let size = 1; size <= 4; size++) {
    for (let i = 0; i + size * 3 <= w.length; i++) {
      const g = w.slice(i, i + size).join(' ');
      let r = 1; while (w.slice(i + size * r, i + size * (r + 1)).join(' ') === g) r++;
      if (r >= 3) { w.splice(i + size, size * (r - 1)); }
    }
  }
  return w.join(' ');
}
