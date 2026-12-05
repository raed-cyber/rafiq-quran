// A recitation session: receives audio segments, transcribes them in order,
// keeps every segment's audio (for replay), re-analyses doubtful segments at the
// end, and produces the verdict. The transcriber is injected so the same code
// runs with the in-browser model and in the Node accuracy tests.
import { hypWords, norm } from '../arabic.js';
import { judge, dedupeLoops } from './matcher.js';
import { splitHalf } from './segmenter.js';

export class Session {
  constructor({ ref, transcribe, onUpdate = () => {}, split = splitHalf }) {
    this.ref = ref; this.transcribe = transcribe; this.onUpdate = onUpdate; this.split = split;
    this.segs = []; this.queue = Promise.resolve(); this.closed = false;
  }
  add(seg) {
    const item = { ...seg, text: null, weak: false, re: false };
    this.segs.push(item);
    this.queue = this.queue.then(() => this.#run(item)).catch(e => { item.text = ''; item.error = String(e?.message || e); this.onUpdate(this.result(true)); });
    this.onUpdate(this.result(true));
  }
  async #run(item) {
    item.text = dedupeLoops(await this.transcribe(item.audio));
    item.weak = isWeak(item);
    this.onUpdate(this.result(!this.closed));
  }
  result(live = true) {
    const segs = this.segs.map(s => ({ text: s.text || '', weak: s.weak }));
    return { ...judge(this.ref, segs, hypWords, live), segs: this.segs };
  }
  pending() { return this.segs.filter(s => s.text === null).length; }
  async finish({ reanalyze = true, budgetSec = 120 } = {}) {
    this.closed = true;
    await this.queue;
    if (reanalyze) await this.reanalyze(budgetSec);
    return this.result(false);
  }
  // Re-analysis of unclear audio: segments that hold unclear / doubtful words,
  // or that produced too little text for their speech, are split at their
  // quietest middle point and transcribed again in halves (Whisper tends to
  // drop words in long or breathy segments). The new reading is adopted only
  // if it explains more of the expected text — never by guessing words.
  async reanalyze(budgetSec = 120) {
    let res = this.result(false), spent = 0;
    const bad = new Set();
    res.words.forEach((w, k) => {
      if (w.st !== 'unclear' && w.st !== 'err') return;
      const o = res.al.ops[k];
      if (o.hj.length) bad.add(res.hyp[o.hj[0]].seg);
      else { // missing word: blame the segments around it
        for (let q = k - 1; q >= 0; q--) if (res.al.ops[q].hj.length) { bad.add(res.hyp[res.al.ops[q].hj.at(-1)].seg); break; }
        for (let q = k + 1; q < res.words.length; q++) if (res.al.ops[q].hj.length) { bad.add(res.hyp[res.al.ops[q].hj[0]].seg); break; }
      }
    });
    this.segs.forEach((s, k) => { if (s.weak) bad.add(k); });
    for (const k of [...bad].sort((a, b) => a - b)) {
      const s = this.segs[k];
      const dur = s.end - s.start;
      if (s.re || dur < 1.6 || spent + dur > budgetSec) continue;
      spent += dur;
      const [a, b] = this.split(s.audio);
      const ta = dedupeLoops(await this.transcribe(a)), tb = dedupeLoops(await this.transcribe(b));
      const merged = joinHalves(ta, tb);
      const before = this.result(false).counts;
      const old = s.text; s.text = merged;
      const after = this.result(false).counts;
      const better = after.ok > before.ok || (after.ok === before.ok && after.err + after.unclear < before.err + before.unclear);
      if (better) { s.re = true; s.weak = isWeak(s); } else s.text = old;
    }
    return this.result(false);
  }
}

// the halves overlap by ~150 ms: drop a duplicated boundary word
export function joinHalves(a, b) {
  const A = a.split(/\s+/).filter(Boolean), B = b.split(/\s+/).filter(Boolean);
  if (A.length && B.length && norm(A.at(-1)) === norm(B[0])) B.shift();
  return [...A, ...B].join(' ');
}

// A segment is "weak" when the recognizer returned far less text than the
// amount of speech suggests (recitation is rarely slower than ~0.35 words/s).
function isWeak(s) {
  const n = hypWords(s.text || '').length;
  if (s.speech >= 1.2 && n === 0) return true;
  if (s.speech >= 4 && n / s.speech < 0.25) return true;
  return false;
}
