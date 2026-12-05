// Quran text loader. The text is never generated: it comes from the published
// npm package quran-json@3.1.2 (Uthmani text from QuranEnc, CC-BY-4.0),
// served by jsDelivr as ES modules (/+esm) so it loads under a strict CSP.
export const CDN = 'https://cdn.jsdelivr.net/npm/quran-json@3.1.2/dist/';
const load = p => import(/* @vite-ignore */ CDN + p + '/+esm').then(m => m.default);

let indexP, allP;
const surahCache = new Map();

export function getIndex() {
  indexP ??= load('chapters/index.json').catch(e => { indexP = null; throw e; });
  return indexP;
}
export function getSurah(n) {
  n = Number(n);
  if (!surahCache.has(n)) {
    surahCache.set(n, load(`chapters/en/${n}.json`).catch(e => { surahCache.delete(n); throw e; }));
  }
  return surahCache.get(n);
}
// Whole Quran (Arabic only) — loaded lazily for ayah search.
export function getAll() {
  allP ??= load('quran.json').catch(e => { allP = null; throw e; });
  return allP;
}

// Juz (para) starting points [surah, ayah] — standard Madani division.
export const JUZ = [[1,1],[2,142],[2,253],[3,93],[4,24],[4,148],[5,82],[6,111],[7,88],[8,41],[9,93],[11,6],[12,53],[15,1],[17,1],[18,75],[21,1],[23,1],[25,21],[27,56],[29,46],[33,31],[36,28],[39,32],[41,47],[46,1],[51,31],[58,1],[67,1],[78,1]];
export function juzOf(s, a) {
  let j = 1;
  for (let i = 0; i < JUZ.length; i++) { const [js, ja] = JUZ[i]; if (s > js || (s === js && a >= ja)) j = i + 1; }
  return j;
}
export const TOTAL_AYAHS = 6236;
