// Arabic text normalization and recitation-vs-reference word alignment.
// Speech-to-text returns plain (undiacritized, imla'i) Arabic while the
// reference is Uthmani script, so matching is done on a normalized skeleton
// with fuzzy word similarity. This detects forgotten / swapped / skipped
// words; it does not judge tajweed.

const DIAC = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;
export function norm(w) {
  return String(w)
    .replace(DIAC, '')
    .replace(/[ٱآأإٲٳ]/g, 'ا') // alef forms
    .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[ىی]/g, 'ي').replace(/ة/g, 'ه')
    .replace(/ء/g, '')
    .replace(/[^ء-ي]/g, '');
}
const noAlef = s => s[0] + s.slice(1).replace(/\u0627/g, '');

function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = new Array(n + 1), cur = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    [prev, cur] = [cur, prev];
  }
  return prev[n];
}
export function sim(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const s1 = 1 - lev(a, b) / Math.max(a.length, b.length);
  const a2 = noAlef(a), b2 = noAlef(b);
  const s2 = a2 && b2 ? 1 - lev(a2, b2) / Math.max(a2.length, b2.length) : 0;
  // words that differ only by a leading "و" / "ف" conjunction count as near-matches
  return Math.max(s1, s2 - 0.02);
}
export const MATCH = 0.72;

// Split verses into display words; pause marks that stand alone are glued
// to the previous word so every displayed word has comparable letters.
export function tokenize(verses) {
  const out = [];
  for (const v of verses) {
    let i = 0;
    for (const raw of String(v.text).split(/\s+/)) {
      if (!raw) continue;
      const n = norm(raw);
      if (!n) { if (out.length && out[out.length - 1].a === v.id) out[out.length - 1].text += ' ' + raw; continue; }
      out.push({ a: v.id, i: i++, text: raw, n });
    }
  }
  return out;
}
export const hypWords = txt => String(txt).split(/\s+/).map(norm).filter(Boolean);

// Align reference words with heard words.
// live=true: reference words after the last aligned point are "pending".
export function align(ref, hyp, live = false) {
  const n = ref.length, m = hyp.length, W = m + 1;
  const D = new Float32Array((n + 1) * W), B = new Uint8Array((n + 1) * W);
  const DEL = 1, INS = 0.55;
  const pc = s => (s >= MATCH ? (1 - s) * 0.5 : 1.05);
  for (let j = 1; j <= m; j++) { D[j] = j * INS; B[j] = 2; }
  for (let i = 1; i <= n; i++) { D[i * W] = i * DEL; B[i * W] = 1; }
  for (let i = 1; i <= n; i++) {
    const r = ref[i - 1].n;
    for (let j = 1; j <= m; j++) {
      let best = D[(i - 1) * W + j - 1] + pc(sim(r, hyp[j - 1])) + i * 1e-4, bt = 3;
      const del = D[(i - 1) * W + j] + DEL; if (del < best) { best = del; bt = 1; }
      const ins = D[i * W + j - 1] + INS; if (ins < best) { best = ins; bt = 2; }
      if (j > 1) { // one reference word heard as two (e.g. "يايها" → "يا ايها")
        const sm = sim(r, hyp[j - 2] + hyp[j - 1]); const c = D[(i - 1) * W + j - 2] + pc(sm) + 0.1; if (sm >= MATCH && c < best) { best = c; bt = 4; }
      }
      if (i > 1) { // two reference words heard as one
        const sm = sim(ref[i - 2].n + r, hyp[j - 1]); const c = D[(i - 2) * W + j - 1] + pc(sm) + 0.1; if (sm >= MATCH && c < best) { best = c; bt = 5; }
      }
      D[i * W + j] = best; B[i * W + j] = bt;
    }
  }
  let endI = n;
  if (live) { // allow the recitation to stop anywhere
    let bc = Infinity;
    for (let i = 0; i <= n; i++) { const c = D[i * W + m] - i * 0.001; if (c <= bc) { bc = c; endI = i; } }
  }
  const res = ref.map(() => ({ st: live ? 'pend' : 'miss', heard: '' }));
  const extra = [];
  let i = endI, j = m;
  while (i > 0 || j > 0) {
    const bt = i === 0 ? 2 : j === 0 ? 1 : B[i * W + j];
    if (bt === 3) { const s = sim(ref[i - 1].n, hyp[j - 1]); res[i - 1] = { st: s >= MATCH ? 'ok' : 'bad', heard: hyp[j - 1] }; i--; j--; }
    else if (bt === 4) { const h = hyp[j - 2] + ' ' + hyp[j - 1]; res[i - 1] = { st: sim(ref[i - 1].n, hyp[j - 2] + hyp[j - 1]) >= MATCH ? 'ok' : 'bad', heard: h }; i--; j -= 2; }
    else if (bt === 5) { const ok = sim(ref[i - 2].n + ref[i - 1].n, hyp[j - 1]) >= MATCH ? 'ok' : 'bad'; res[i - 1] = { st: ok, heard: hyp[j - 1] }; res[i - 2] = { st: ok, heard: hyp[j - 1] }; i -= 2; j--; }
    else if (bt === 1) { res[i - 1] = { st: 'miss', heard: '' }; i--; }
    else { extra.push(hyp[j - 1]); j--; }
  }
  const total = n, ok = res.filter(r => r.st === 'ok').length;
  return {
    words: res, extra: extra.reverse(), total, ok,
    bad: res.filter(r => r.st === 'bad').length,
    miss: res.filter(r => r.st === 'miss').length,
    reached: endI,
    score: total ? Math.round((ok / total) * 100) : 0
  };
}

// Plain-text search key for a verse (diacritics removed, spaces kept).
export const searchKey = s => String(s).split(/\s+/).map(norm).filter(Boolean).join(' ');
