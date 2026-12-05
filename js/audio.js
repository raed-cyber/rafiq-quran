// Recitation player using per-ayah MP3 files published by EveryAyah.com.
import { pad3 } from './ui.js';

export const RECITERS = [
  { id: 'Alafasy_128kbps', ar: 'مشاري راشد العفاسي', en: 'Mishary Rashid Alafasy' },
  { id: 'Husary_128kbps', ar: 'محمود خليل الحصري', en: 'Mahmoud Khalil Al-Husary' },
  { id: 'Minshawy_Murattal_128kbps', ar: 'محمد صديق المنشاوي', en: 'Mohamed Siddiq Al-Minshawi' },
  { id: 'Abdul_Basit_Murattal_192kbps', ar: 'عبد الباسط عبد الصمد', en: 'Abdul Basit Abdus Samad' },
  { id: 'Abdurrahmaan_As-Sudais_192kbps', ar: 'عبد الرحمن السديس', en: 'Abdurrahman As-Sudais' },
  { id: 'MaherAlMuaiqly128kbps', ar: 'ماهر المعيقلي', en: 'Maher Al-Muaiqly' },
  { id: 'Saood_ash-Shuraym_128kbps', ar: 'سعود الشريم', en: 'Saud Ash-Shuraim' }
];
export const ayahUrl = (rec, s, a) => `https://everyayah.com/data/${rec}/${pad3(s)}${pad3(a)}.mp3`;

// One shared player for the whole app.
class Player {
  constructor() {
    this.el = new Audio(); this.el.preload = 'auto';
    this.pre = new Audio(); this.pre.preload = 'auto';
    this.q = null; this.listeners = new Set();
    this.el.addEventListener('ended', () => this.#ended());
    this.el.addEventListener('error', () => this.#emit({ type: 'error' }));
    this.el.addEventListener('play', () => this.#emit({ type: 'play' }));
    this.el.addEventListener('playing', () => clearTimeout(this.wd));
    this.el.addEventListener('pause', () => this.#emit({ type: 'pause' }));
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  #emit(e) { e.q = this.q; this.listeners.forEach(f => f(e)); }
  // q: {s, from, to, a, rec, repeat, speed}
  play(q) {
    this.q = { rep: 1, ...q, a: q.a ?? q.from };
    return this.#load();
  }
  #load() {
    const q = this.q;
    this.el.src = ayahUrl(q.rec, q.s, q.a);
    this.el.playbackRate = q.speed || 1;
    if (q.a < q.to) this.pre.src = ayahUrl(q.rec, q.s, q.a + 1);
    this.#emit({ type: 'ayah', a: q.a });
    clearTimeout(this.wd);
    // watchdog: a blocked or unreachable audio host may never answer
    this.wd = setTimeout(() => { if (this.q && this.el.readyState < 3) { this.el.pause(); this.#emit({ type: 'error', err: 'timeout' }); } }, 9000);
    return this.el.play().catch(err => { this.#emit({ type: 'error', err }); throw err; });
  }
  #ended() {
    const q = this.q; if (!q) return;
    if (q.rep < (q.repeat || 1)) { q.rep++; this.#load().catch(() => {}); return; }
    if (q.a < q.to) { q.a++; q.rep = 1; this.#load().catch(() => {}); return; }
    this.#emit({ type: 'done' });
  }
  toggle() { if (!this.q) return; if (this.el.paused) this.el.play().catch(() => {}); else this.el.pause(); }
  stop() { clearTimeout(this.wd); this.el.pause(); this.q = null; this.#emit({ type: 'stop' }); }
  setSpeed(v) { this.el.playbackRate = v; if (this.q) this.q.speed = v; }
  setRepeat(n) { if (this.q) this.q.repeat = n; }
  jump(a) { if (!this.q) return; this.q.a = a; this.q.rep = 1; return this.#load().catch(() => {}); }
  get playing() { return !!this.q && !this.el.paused; }
}
export const player = new Player();
