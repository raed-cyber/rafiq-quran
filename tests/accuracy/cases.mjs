// Accuracy test set — real recitations from EveryAyah.com (Hafs ʿan ʿĀṣim).
// A case = audio of `audio` ayahs played back-to-back (natural pauses between
// ayahs) judged against the reference text of `ref` ayahs.
// Correct recitations: every flagged mistake is a false error.
// Mistake cases: the expected mistakes are derived from the two real texts.

const R = {
  husary: 'Husary_128kbps',                       // slow, measured murattal
  alafasy: 'Alafasy_128kbps',                     // natural pace
  maher: 'MaherAlMuaiqly128kbps',                 // natural pace
  sudais: 'Abdurrahmaan_As-Sudais_192kbps',       // fast
  basitMuj: 'Abdul_Basit_Mujawwad_128kbps',       // very long madd, mujawwad
  minshawiMuj: 'Minshawy_Mujawwad_192kbps',       // mujawwad
  husaryMuj: 'Husary_Mujawwad_64kbps'             // slow mujawwad
};
const range = (s, a, b) => Array.from({ length: b - a + 1 }, (_, i) => [s, a + i]);

// Passages chosen for tajweed content:
//  fatiha  – madd lazim/ʿarid (الضالين), madd tabiʿi throughout
//  baqara  – muqattaʿat (الم), idgham bi-ghunna (هدى للمتقين، من ربهم), ikhfa (ينفقون، أنزل)
//  muawwidhat – ghunna in إن/ن mushaddada, idgham (ولم يكن له), ikhfa (من شر)
//  naba    – iqlab/ikhfa/idgham dense short ayahs, waqf after every ayah
const P = {
  fatiha: range(1, 1, 7),
  baqara: range(2, 1, 5),
  ikhlas_falaq_nas: [...range(112, 1, 4), ...range(113, 1, 5), ...range(114, 1, 6)],
  naba: range(78, 1, 12)
};
const TAG = { fatiha: ['madd'], baqara: ['muqattaat', 'ghunna'], ikhlas_falaq_nas: ['ghunna', 'madd'], naba: ['ghunna', 'waqf'] };

export const CASES = [];
const add = (c) => CASES.push({ ...c, ref: c.ref || c.audio, kind: c.kind || 'correct' });

for (const [rk, pace] of [['husary', 'slow'], ['alafasy', 'normal'], ['maher', 'normal'], ['sudais', 'fast']])
  for (const p of Object.keys(P)) add({ id: `${rk}-${p}`, reciter: R[rk], audio: P[p], cats: [pace, 'waqf', ...TAG[p]] });

for (const rk of ['basitMuj', 'minshawiMuj', 'husaryMuj'])
  for (const p of ['fatiha', 'ikhlas_falaq_nas']) add({ id: `${rk}-${p}`, reciter: R[rk], audio: P[p], cats: ['madd', 'slow', 'ghunna', 'waqf'] });

// huruf muqattaʿat (single ayahs)
const MUQ = [[2, 1], [3, 1], [7, 1], [19, 1], [20, 1], [26, 1], [36, 1], [38, 1], [42, 1], [42, 2], [50, 1], [68, 1]];
for (const rk of ['alafasy', 'husary', 'maher']) add({ id: `${rk}-muqattaat`, reciter: R[rk], audio: MUQ, cats: ['muqattaat'] });

// voice clarity / speed variants of the same audio (signal processing, see run.mjs)
for (const fx of ['noise20', 'noise10', 'noise5', 'phone', 'tempo0.8', 'tempo1.25'])
  for (const p of ['fatiha', 'ikhlas_falaq_nas']) add({ id: `alafasy-${p}-${fx}`, reciter: R.alafasy, audio: P[p], fx, cats: [fx.startsWith('tempo') ? 'speed' : 'clarity'] });

// similar verses (mutashabihat): audio of one ayah, judged against its look-alike
const SIM = [[[2, 58], [7, 161]], [[2, 35], [7, 19]], [[2, 173], [16, 115]], [[2, 62], [5, 69]], [[7, 161], [2, 58]]];
for (const rk of ['alafasy', 'husary'])
  SIM.forEach(([a, b], i) => add({ id: `${rk}-similar${i + 1}`, reciter: R[rk], audio: [a], ref: [b], kind: 'mistake', cats: ['similar'] }));

// skipped ayah in the middle (real audio, one ayah left out)
for (const rk of ['alafasy', 'husary', 'sudais']) {
  add({ id: `${rk}-skip-naba`, reciter: R[rk], audio: [[78, 1], [78, 2], [78, 4], [78, 5]], ref: range(78, 1, 5), kind: 'mistake', cats: ['skip'] });
  add({ id: `${rk}-skip-baqara`, reciter: R[rk], audio: [[2, 2], [2, 4], [2, 5]], ref: range(2, 2, 5), kind: 'mistake', cats: ['skip'] });
}

export const MODELS = {
  'general-base': { id: 'onnx-community/whisper-base', dtype: 'q8', language: 'arabic', label: 'Whisper base (general)' },
  'general-small': { id: 'onnx-community/whisper-small', dtype: 'q8', language: 'arabic', label: 'Whisper small (general)' },
  'quran-base': { id: 'iqbalaesthetic/Basira', dtype: 'q8', language: null, label: 'Tarteel whisper-base-ar-quran' }
};
