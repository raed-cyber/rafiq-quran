// Arabic text utilities shared by the browser and the Node accuracy tests.
// The reference is Uthmani script; recognizers return plain or partly
// diacritized Arabic. Everything is compared on normalized letter skeletons so
// that diacritics, Uthmani spelling and tajweed elongation never count as errors.

const DIAC = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g;

export function norm(w) {
  return String(w)
    .replace(DIAC, '')
    .replace(/[ٱآأإٲٳ]/g, 'ا') // alef forms (wasl, madda, hamza)
    .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[ىی]/g, 'ي').replace(/ة/g, 'ه')
    .replace(/ء/g, '')
    .replace(/[^ء-ي]/g, '')
    // madd: a recognizer may write a stretched vowel as repeated letters
    .replace(/([اوي])\1+/g, '$1')
    .replace(/(.)\1{2,}/g, '$1$1');
}

// Long vowels removed (except a leading letter): Uthmani "ٱلصَّلَوٰة" and
// imla'i "الصلاة" share the skeleton "الصله"→"لصله". Used only to soften a
// verdict to "unclear", never to accept a word as correct.
export function skel(s) {
  if (!s) return s;
  return s[0] + s.slice(1).replace(/[اوي]/g, '');
}
const noAlef = s => (s ? s[0] + s.slice(1).replace(/ا/g, '') : s);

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
const ratio = (a, b) => (a && b ? 1 - lev(a, b) / Math.max(a.length, b.length) : 0);

// Similarity of two normalized words in [0, 1].
export function sim(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  return Math.max(ratio(a, b), ratio(noAlef(a), noAlef(b)) - 0.02);
}

// Orthography-aware edit distance. Differences that are only spelling
// conventions cost 0: an inserted/removed alef (Uthmani dagger alef vs. written
// alef), و↔ا and ي↔ا (الصلوة/الصلاة، موسى), final ت↔ه (رحمت/رحمه).
// Every other letter change costs 1 — a different consonant is a different word.
const FREE_SUB = new Set(['\u0648\u0627', '\u0627\u0648', '\u064A\u0627', '\u0627\u064A']);
export function wdist(a, b) {
  const m = a.length, n = b.length;
  const D = [];
  for (let i = 0; i <= m; i++) D.push(new Array(n + 1).fill(0));
  // free deletions: an alef, or the doubled lam of "الّ" written once in Uthmani (ٱلَّيْل / الليل).
  // Allah / ilah stay distinct.
  const allah = /^[وفب]?(ال)?ل?له$|^[وفبل]?لله$/;
  const strict = allah.test(a) || allah.test(b);
  const dc = (s, i) => (s[i] === '\u0627' ? 0 : !strict && s[i] === '\u0644' && /\u0627\u0644\u0644/.test(s.slice(Math.max(0, i - 2), i + 2)) ? 0 : 1);
  for (let i = 1; i <= m; i++) D[i][0] = D[i - 1][0] + dc(a, i - 1);
  for (let j = 1; j <= n; j++) D[0][j] = D[0][j - 1] + dc(b, j - 1);
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    const x = a[i - 1], y = b[j - 1];
    let sc = x === y || FREE_SUB.has(x + y) ? 0 : 1;
    if (sc && i === m && j === n && ((x === '\u062A' && y === '\u0647') || (x === '\u0647' && y === '\u062A'))) sc = 0;
    let v = Math.min(D[i - 1][j] + dc(a, i - 1), D[i][j - 1] + dc(b, j - 1), D[i - 1][j - 1] + sc);
    if (i > 1 && j > 1 && x === b[j - 2] && a[i - 2] === y) v = Math.min(v, D[i - 2][j - 2] + 1); // adjacent swap
    D[i][j] = v;
  }
  return D[m][n];
}
// Verdict for one reference word vs one heard word: 'same' | 'near' | 'diff'
export function compare(ref, heard) {
  if (!ref || !heard || heard === '#') return 'diff';
  const d = wdist(ref, heard);
  if (d === 0) return 'same';
  const L = Math.max(skel(ref).length, 2);
  return d === 1 || d / L < 0.3 ? 'near' : 'diff';
}

// Huruf muqatta'at: verses that open with separated letters. The recognizer may
// write them joined ("الم") or spelled out ("الف لام ميم"); both are accepted.
const MUQ = new Set(['2:1', '3:1', '7:1', '10:1', '11:1', '12:1', '13:1', '14:1', '15:1', '19:1', '20:1', '26:1', '27:1', '28:1', '29:1', '30:1', '31:1', '32:1', '36:1', '38:1', '40:1', '41:1', '42:1', '42:2', '43:1', '44:1', '45:1', '46:1', '50:1', '68:1']);
const LETTER_NAMES = { 'ا': 'الف', 'ل': 'لام', 'م': 'ميم', 'ص': 'صاد', 'ر': 'را', 'ك': 'كاف', 'ه': 'ها', 'ي': 'يا', 'ع': 'عين', 'ط': 'طا', 'س': 'سين', 'ح': 'حا', 'ق': 'قاف', 'ن': 'نون' };
function muqAlts(n) {
  const names = [...n].map(c => LETTER_NAMES[c]);
  if (names.some(x => !x)) return null;
  return [n, names.map(norm).join('')];
}

// Split verses into display words. Stand-alone pause marks are glued to the
// previous word. s = surah number (needed to recognise muqatta'at).
export function tokenize(verses, s = 0) {
  const out = [];
  for (const v of verses) {
    let i = 0;
    for (const raw of String(v.text).split(/\s+/)) {
      if (!raw) continue;
      const n = norm(raw);
      if (!n) { if (out.length && out[out.length - 1].a === v.id) out[out.length - 1].text += ' ' + raw; continue; }
      const tok = { a: v.id, i, text: raw, n };
      if (i === 0 && MUQ.has(`${s}:${v.id}`) && /ٓ/.test(raw)) { const alts = muqAlts(n); if (alts) { tok.alts = alts; tok.muq = true; } }
      out.push(tok); i++;
    }
  }
  return out;
}

// Recognizer output → comparable tokens. Digits / Latin are kept as "#" tokens:
// they can never match, and are reported as unclear, not as mistakes.
export function hypWords(txt) {
  return String(txt).split(/\s+/).filter(Boolean).map(w => (/[0-9٠-٩a-zA-Z]/.test(w) && !/[ء-ي]/.test(w) ? '#' : norm(w))).filter(Boolean);
}

export const searchKey = s => String(s).split(/\s+/).map(norm).filter(Boolean).join(' ');
