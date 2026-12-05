// Microphone capture → 16 kHz mono → Segmenter (pause-based segments).
import { Segmenter, Resampler } from '../recite/segmenter.js';

const WORKLET = `class Cap extends AudioWorkletProcessor{process(i){const c=i[0]&&i[0][0];if(c)this.port.postMessage(c.slice(0));return true}}registerProcessor('cap',Cap)`;

export class Mic {
  constructor({ onSegment, onLevel = () => {} }) { this.onSegment = onSegment; this.onLevel = onLevel; this.on = false; }
  // must be called from a user gesture
  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true }
    });
    const Ctx = window.AudioContext || window.webkitAudioContext;
    this.ctx = new Ctx();
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    const src = this.ctx.createMediaStreamSource(this.stream);
    this.rs = new Resampler(this.ctx.sampleRate);
    this.seg = new Segmenter(s => this.onSegment(s));
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
    await this.ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    this.node = new AudioWorkletNode(this.ctx, 'cap');
    let n = 0;
    this.node.port.onmessage = e => {
      if (!this.on) return;
      this.seg.push(this.rs.process(e.data));
      if (++n % 8 === 0) this.onLevel(this.seg.level, this.seg.inSpeech);
    };
    src.connect(this.node);
    // keep the graph alive without playing the microphone back
    const g = this.ctx.createGain(); g.gain.value = 0; this.node.connect(g).connect(this.ctx.destination);
    this.on = true;
  }
  async stop() {
    if (!this.on) return;
    this.on = false;
    try { this.seg.flush(); } catch {}
    this.stream?.getTracks().forEach(t => t.stop());
    try { await this.ctx?.close(); } catch {}
  }
}

// Float32 16 kHz → WAV blob URL for replaying a segment
export function wavUrl(x, sr = 16000) {
  const b = new ArrayBuffer(44 + x.length * 2), v = new DataView(b);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 0x7fff, true);
  return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
}
