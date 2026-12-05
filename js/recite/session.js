// A recitation session: receives audio segments, transcribes them in order,
// keeps every segment's audio (for replay), re-analyses doubtful segments at the
// end, and produces the verdict. The transcriber is injected so the same code
// runs with the in-browser model and in the Node accuracy tests.
import { hypWords, norm } from '../arabic.js';
import { judge, dedupeLoops } from './matcher.js';
import { splitHalf } from './segmenter.js';

export class Session {
  constructor({ ref, transcribe, onUpdate = () => {}, split = splitHalf, join = joinAudio }) {
    this.ref = ref; this.transcribe = transcribe; this.onUpdate = onUpdate; this.split = split; this.join = join;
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
    const r = { ...judge(this.ref, segs, hypWords, live), segs: this.segs };
    if (!live) this.#agree(r);
    return r;
  }
  // Confidence by agreement: a mistake is confirmed only if the second, independent
  // reading of the same audio (re-analysis) does not contradict it.
  #agree(r) {
    // re-judge with each segment's alternative reading; a mistake stays confirmed only
    // if the alternative reading also shows it as a mistake at the same place
    const alts = new Map();
    const altResult = sid => {
      if (!alts.has(sid)) {
        const segs = this.segs.map((s, k) => ({ text: k === sid ? s.alt : s.text || '', weak: s.weak }));
        alts.set(sid, judge(this.ref, segs, hypWords, false));
      }
      return alts.get(sid);
    };
    let changed = false;
    r.words.forEach((w, k) => {
      if (w.st !== 'err') return;
      const o = r.al.ops[k];
      const segIds = new Set();
      if (o.hj.length) o.hj.forEach(q => segIds.add(r.hyp[q].seg));
      else {
        for (let q = k - 1; q >= 0; q--) if (r.al.ops[q].hj.length) { segIds.add(r.hyp[r.al.ops[q].hj.at(-1)].seg); break; }
        for (let q = k + 1; q < r.words.length; q++) if (r.al.ops[q].hj.length) { segIds.add(r.hyp[r.al.ops[q].hj[0]].seg); break; }
      }
      for (const sid of segIds) {
        if (this.segs[sid]?.alt == null) continue;
        const st2 = altResult(sid).words[k].st;
        if (st2 === 'ok' || st2 === 'unclear') { r.words[k] = { st: 'unclear', heard: w.heard, why: 'disagree' }; changed = true; break; }
      }
    });
    if (changed) {
      const c = { ok: 0, unclear: 0, err: 0, notread: 0, pend: 0 };
      r.words.forEach(x => c[x.st]++);
      r.counts = c; r.reached = c.ok + c.unclear + c.err; r.score = r.reached ? Math.round((c.ok / r.reached) * 100) : 0;
    }
  }
  pending() { return this.segs.filter(s => s.text === null).length; }
  async finish({ reanalyze = true, budgetSec = 120 } = {}) {
    this.closed = true;
    await this.queue;
    if (reanalyze) await this.reanalyze(budgetSec);
    return this.result(false);
  }
  // First pass: a word cut by a pause (long madd, breath) ends up split across
  // two segments — read the two neighbouring segments together as one.
  async #joins(budgetSec) {
    const res = this.result(false); let spent = 0;
    const doubt = new Set();
    res.words.forEach((w, k) => {
      if (w.st !== 'unclear' && w.st !== 'err') return;
      for (let q = k; q >= 0; q--) if (res.al.ops[q].hj.length) { doubt.add(res.hyp[res.al.ops[q].hj.at(-1)].seg); break; }
      for (let q = k; q < res.words.length; q++) if (res.al.ops[q].hj.length) { doubt.add(res.hyp[res.al.ops[q].hj[0]].seg); break; }
    });
    const tried = new Set();
    for (const k of [...doubt].sort((a, b) => a - b)) {
      for (const a of [k - 1, k]) {
        const b = a + 1, A = this.segs[a], Bs = this.segs[b];
        if (!A || !Bs || tried.has(a) || A.joined || Bs.joined) continue;
        const dur = Bs.end - A.start;
        if (Bs.start - A.end > 1.2 || dur > 22 || spent + dur > budgetSec) continue;
        tried.add(a); spent += dur;
        const jt = dedupeLoops(await this.transcribe(this.join(A.audio, Bs.audio)));
        const before = this.result(false).counts;
        const [ta, tb, wa, wb] = [A.text, Bs.text, A.weak, Bs.weak];
        A.text = jt; Bs.text = ''; A.weak = false; Bs.weak = false;
        const after = this.result(false).counts;
        const better = after.ok > before.ok || (after.ok === before.ok && after.err + after.unclear < before.err + before.unclear);
        if (better) { A.joined = Bs.joined = true; A.alt = ta + ' ' + tb; }
        else { A.text = ta; Bs.text = tb; A.weak = wa; Bs.weak = wb; }
      }
    }
  }
  // Re-analysis of unclear audio: segments that hold unclear / doubtful words,
  // or that produced too little text for their speech, are split at their
  // quietest middle point and transcribed again in halves (Whisper tends to
  // drop words in long or breathy segments). The new reading is adopted only
  // if it explains more of the expected text — never by guessing words.
  async reanalyze(budgetSec = 120) {
    await this.#joins(Math.min(40, budgetSec));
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
    // words before the first / after the last heard word: the edge segment may have dropped them
    const heardIdx = res.words.map((w, k) => (res.al.ops[k].hj.length ? k : -1)).filter(k => k >= 0);
    if (heardIdx.length) {
      if (heardIdx[0] > 0) bad.add(res.hyp[res.al.ops[heardIdx[0]].hj[0]].seg);
      const lk = heardIdx.at(-1);
      if (lk < res.words.length - 1) bad.add(res.hyp[res.al.ops[lk].hj.at(-1)].seg);
    }
    for (const k of [...bad].sort((a, b) => a - b)) {
      const s = this.segs[k];
      const dur = s.end - s.start;
      if (s.re || s.joined || dur < 1.6 || spent + dur > budgetSec) continue;
      spent += dur;
      const [a, b] = this.split(s.audio);
      const ta = dedupeLoops(await this.transcribe(a)), tb = dedupeLoops(await this.transcribe(b));
      const merged = joinHalves(ta, tb);
      const before = this.result(false).counts;
      const old = s.text; s.text = merged;
      const after = this.result(false).counts;
      const better = after.ok > before.ok || (after.ok === before.ok && after.err + after.unclear < before.err + before.unclear);
      s.re = true;
      if (better) { s.alt = old; s.weak = isWeak(s); } else { s.text = old; s.alt = merged; }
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

function joinAudio(a, b) { const y = new Float32Array(a.length + b.length); y.set(a); y.set(b, a.length); return y; }

// A segment is "weak" when the recognizer returned far less text than the
// amount of speech suggests (recitation is rarely slower than ~0.35 words/s).
function isWeak(s) {
  const n = hypWords(s.text || '').length;
  if (s.speech >= 1.2 && n === 0) return true;
  if (s.speech >= 4 && n / s.speech < 0.25) return true;
  return false;
}
