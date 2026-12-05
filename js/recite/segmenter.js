// Voice-activity segmentation for recitation (16 kHz mono Float32).
// Cuts only at real pauses (waqf / breath), never inside a word: madd and
// ghunna are voiced, so they keep the segment open. Very long passages without
// a pause are split at the quietest moment of the last few seconds.
// Pure module: used by the browser microphone pipeline and by the Node tests.

export const SR = 16000;
const FRAME = 480;                    // 30 ms

export class Segmenter {
  constructor(onSegment, opt = {}) {
    this.onSegment = onSegment;
    this.o = { pauseMs: 650, minSpeechMs: 250, maxSegMs: 20000, preMs: 300, postMs: 250, startDb: 11, keepDb: 6, floorDb: -58, ...opt };
    this.buf = new Float32Array(0);   // unconsumed samples
    this.frames = [];                 // frames of the open segment: {db, data}
    this.pre = [];                    // rolling pre-roll frames
    this.noise = null;                // adaptive noise floor (dB)
    this.inSpeech = false; this.silence = 0; this.speechFrames = 0;
    this.t = 0;                       // samples processed
    this.segStart = 0; this.count = 0;
    this.level = -90;                 // last frame level, for meters
  }
  push(chunk) {
    const b = new Float32Array(this.buf.length + chunk.length);
    b.set(this.buf); b.set(chunk, this.buf.length);
    let off = 0;
    while (off + FRAME <= b.length) { this.#frame(b.subarray(off, off + FRAME)); off += FRAME; }
    this.buf = b.slice(off);
  }
  #frame(f) {
    let e = 0; for (let i = 0; i < f.length; i++) e += f[i] * f[i];
    const db = 10 * Math.log10(e / f.length + 1e-12);
    this.level = db;
    const data = f.slice();
    if (this.noise === null) this.noise = Math.min(db, -45);
    const o = this.o;
    if (!this.inSpeech) {
      // track the noise floor while not speaking: fast down, slow up
      this.noise = db < this.noise ? 0.7 * this.noise + 0.3 * db : 0.985 * this.noise + 0.015 * db;
      this.pre.push({ db, data });
      const maxPre = Math.round(o.preMs / 30); while (this.pre.length > maxPre) this.pre.shift();
      if (db > Math.max(this.noise + o.startDb, o.floorDb)) {
        this.inSpeech = true; this.silence = 0; this.speechFrames = 1;
        this.segStart = this.t - this.pre.length * FRAME;
        this.frames = [...this.pre, { db, data }]; this.pre = [];
      }
    } else {
      this.frames.push({ db, data });
      const voiced = db > Math.max(this.noise + o.keepDb, o.floorDb);
      if (voiced) { this.silence = 0; this.speechFrames++; } else this.silence++;
      if (this.silence * 30 >= o.pauseMs) this.#close(this.frames.length - this.silence + Math.round(o.postMs / 30));
      else if (this.frames.length * 30 >= o.maxSegMs) this.#forceSplit();
    }
    this.t += FRAME;
  }
  // close the open segment keeping `keep` frames; remaining frames become pre-roll
  #close(keep) {
    keep = Math.min(keep, this.frames.length);
    const seg = this.frames.slice(0, keep), rest = this.frames.slice(keep);
    if (this.speechFrames * 30 >= this.o.minSpeechMs) this.#emit(seg, this.segStart);
    this.inSpeech = false; this.silence = 0; this.speechFrames = 0; this.frames = [];
    this.pre = rest.slice(-Math.round(this.o.preMs / 30));
  }
  #forceSplit() {
    // quietest 150 ms window in the last 5 s
    const fr = this.frames, from = Math.max(5, fr.length - Math.round(5000 / 30));
    let bi = fr.length - 3, bv = Infinity;
    for (let i = from; i < fr.length - 5; i++) { const v = fr[i].db + fr[i + 1].db + fr[i + 2].db + fr[i + 3].db + fr[i + 4].db; if (v < bv) { bv = v; bi = i + 2; } }
    const seg = fr.slice(0, bi + 1), rest = fr.slice(bi + 1);
    this.#emit(seg, this.segStart, true);
    this.segStart += seg.length * FRAME; this.frames = rest;
    this.speechFrames = rest.filter(x => x.db > this.noise + this.o.keepDb).length;
  }
  #emit(frames, start, forced = false) {
    const audio = new Float32Array(frames.length * FRAME);
    frames.forEach((f, i) => audio.set(f.data, i * FRAME));
    const speech = frames.filter(f => f.db > this.noise + this.o.keepDb).length * 0.03;
    this.onSegment({ id: this.count++, start: start / SR, end: (start + audio.length) / SR, audio: prepare(audio), speech, forced });
  }
  flush() {
    if (this.inSpeech) this.#close(this.frames.length);
    this.buf = new Float32Array(0);
  }
}

// Pre-processing before recognition: remove DC / rumble (one-pole high-pass
// ~70 Hz) and normalize the peak so quiet microphones are not under-recognized.
export function prepare(x) {
  const y = new Float32Array(x.length);
  const a = Math.exp(-2 * Math.PI * 70 / SR);
  let px = 0, py = 0, peak = 0;
  for (let i = 0; i < x.length; i++) { const v = a * (py + x[i] - px); px = x[i]; py = v; y[i] = v; const av = Math.abs(v); if (av > peak) peak = av; }
  const g = peak > 0 ? Math.min(0.9 / peak, 12) : 1;
  for (let i = 0; i < y.length; i++) y[i] *= g;
  return y;
}

// Split a segment at the quietest point near its middle (used to re-analyse unclear audio).
export function splitHalf(audio) {
  const n = audio.length, lo = Math.floor(n * 0.3), hi = Math.floor(n * 0.7), w = 1600;
  let best = Math.floor(n / 2), bv = Infinity;
  for (let i = lo; i + w < hi; i += 160) { let e = 0; for (let k = i; k < i + w; k++) e += audio[k] * audio[k]; if (e < bv) { bv = e; best = i + w / 2; } }
  const pad = 2400; // 150 ms overlap so a word on the cut is complete in one half
  return [audio.subarray(0, Math.min(n, best + pad)), audio.subarray(Math.max(0, best - pad))];
}

// Streaming resampler to 16 kHz (box low-pass + linear interpolation).
export class Resampler {
  constructor(inRate) { this.r = inRate / SR; this.pos = 0; this.prev = 0; this.k = Math.max(1, Math.round(this.r)); this.hist = []; }
  process(x) {
    if (this.r === 1) return x.slice();
    // low-pass: moving average of k samples
    const k = this.k, y = new Float32Array(x.length);
    for (let i = 0; i < x.length; i++) { this.hist.push(x[i]); if (this.hist.length > k) this.hist.shift(); let s = 0; for (const v of this.hist) s += v; y[i] = s / this.hist.length; }
    const out = [];
    let p = this.pos;
    while (p < y.length) { const i = Math.floor(p), f = p - i; const a = i - 1 < 0 ? this.prev : y[i - 1], b = y[i]; out.push(a + (b - a) * f); p += this.r; }
    this.pos = p - y.length; this.prev = y[y.length - 1];
    return Float32Array.from(out);
  }
}
