// Mutashabihat finder: verses that share long runs of words with a given verse,
// computed from the Quran text itself (word-bigram overlap), with the
// differing words marked — the classic trap when memorizing.
import { getAll } from './data.js';
import { norm, compare } from './arabic.js';

let idx = null;
async function build() {
  if (idx) return idx;
  const all = await getAll();
  const verses = [], inv = new Map();
  for (const s of all) for (const v of s.verses) {
    const w = v.text.split(/\s+/).map(norm).filter(Boolean);
    const id = verses.length;
    const bg = new Set(); for (let i = 0; i + 1 < w.length; i++) bg.add(w[i] + ' ' + w[i + 1]);
    verses.push({ s: s.id, a: v.id, text: v.text, w, bg });
    for (const b of bg) { let l = inv.get(b); if (!l) inv.set(b, l = []); l.push(id); }
  }
  idx = { verses, inv, pos: new Map(verses.map((v, i) => [v.s + ':' + v.a, i])) };
  return idx;
}

export async function similarTo(s, a, max = 6) {
  const X = await build();
  const me = X.verses[X.pos.get(s + ':' + a)];
  if (!me || me.w.length < 3) return [];
  const hits = new Map();
  for (const b of me.bg) for (const id of X.inv.get(b) || []) hits.set(id, (hits.get(id) || 0) + 1);
  const out = [];
  for (const [id, n] of hits) {
    const v = X.verses[id];
    if (v === me || n < 2) continue;
    const score = n / Math.min(me.bg.size, v.bg.size);
    if (score >= 0.45) out.push({ s: v.s, a: v.a, text: v.text, score, diff: diffWords(me.w, v.text) });
  }
  return out.sort((x, y) => y.score - x.score).slice(0, max);
}

// mark words of `text` that are not in the LCS with reference words `w`
function diffWords(w, text) {
  const raw = text.split(/\s+/).filter(Boolean), h = raw.map(norm);
  const n = w.length, m = h.length, L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = h[j] && compare(w[i], h[j]) === 'same' ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const keep = new Set(); let i = 0, j = 0;
  while (i < n && j < m) { if (h[j] && compare(w[i], h[j]) === 'same') { keep.add(j); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  return raw.map((x, k) => ({ x, d: !!h[k] && !keep.has(k) }));
}
