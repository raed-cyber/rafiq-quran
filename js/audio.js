// Recitation player using per-ayah MP3 files published by EveryAyah.com.
import { pad3 } from './ui.js';

// Every folder below was checked to exist on EveryAyah.com (tests/reciters-verified.txt).
export const RECITERS = [
  { id: 'Alafasy_128kbps', ar: 'مشاري راشد العفاسي', en: 'Mishary Rashid Alafasy' },
  { id: 'Abdul_Basit_Murattal_192kbps', ar: 'عبد الباسط عبد الصمد (مرتّل)', en: 'Abdul Basit (Murattal)' },
  { id: 'Abdul_Basit_Mujawwad_128kbps', ar: 'عبد الباسط عبد الصمد (مجوّد)', en: 'Abdul Basit (Mujawwad)' },
  { id: 'Husary_128kbps', ar: 'محمود خليل الحصري (مرتّل)', en: 'Mahmoud Khalil Al-Husary (Murattal)' },
  { id: 'Husary_Mujawwad_64kbps', ar: 'محمود خليل الحصري (مجوّد)', en: 'Al-Husary (Mujawwad)' },
  { id: 'Husary_Muallim_128kbps', ar: 'محمود خليل الحصري (المعلّم)', en: 'Al-Husary (Teaching)' },
  { id: 'Minshawy_Murattal_128kbps', ar: 'محمد صديق المنشاوي (مرتّل)', en: 'Al-Minshawi (Murattal)' },
  { id: 'Minshawy_Mujawwad_192kbps', ar: 'محمد صديق المنشاوي (مجوّد)', en: 'Al-Minshawi (Mujawwad)' },
  { id: 'Minshawy_Teacher_128kbps', ar: 'محمد صديق المنشاوي (المعلّم)', en: 'Al-Minshawi (Teaching)' },
  { id: 'MaherAlMuaiqly128kbps', ar: 'ماهر المعيقلي', en: 'Maher Al-Muaiqly' },
  { id: 'Abdurrahmaan_As-Sudais_192kbps', ar: 'عبد الرحمن السديس', en: 'Abdurrahman As-Sudais' },
  { id: 'Saood_ash-Shuraym_128kbps', ar: 'سعود الشريم', en: 'Saud Ash-Shuraim' },
  { id: 'Yasser_Ad-Dussary_128kbps', ar: 'ياسر الدوسري', en: 'Yasser Al-Dosari' },
  { id: 'Ghamadi_40kbps', ar: 'سعد الغامدي', en: 'Saad Al-Ghamdi' },
  { id: 'Ahmed_ibn_Ali_al-Ajamy_128kbps_ketaballah.net', ar: 'أحمد بن علي العجمي', en: 'Ahmed Al-Ajmi' },
  { id: 'Abu_Bakr_Ash-Shaatree_128kbps', ar: 'أبو بكر الشاطري', en: 'Abu Bakr Ash-Shatri' },
  { id: 'Hudhaify_128kbps', ar: 'علي الحذيفي', en: 'Ali Al-Hudhaifi' },
  { id: 'Muhammad_Ayyoub_128kbps', ar: 'محمد أيوب', en: 'Muhammad Ayyub' },
  { id: 'Muhammad_Jibreel_128kbps', ar: 'محمد جبريل', en: 'Muhammad Jibreel' },
  { id: 'Nasser_Alqatami_128kbps', ar: 'ناصر القطامي', en: 'Nasser Al-Qatami' },
  { id: 'Fares_Abbad_64kbps', ar: 'فارس عباد', en: 'Fares Abbad' },
  { id: 'Hani_Rifai_192kbps', ar: 'هاني الرفاعي', en: 'Hani Ar-Rifai' },
  { id: 'Abdullah_Basfar_192kbps', ar: 'عبد الله بصفر', en: 'Abdullah Basfar' },
  { id: 'Abdullaah_3awwaad_Al-Juhaynee_128kbps', ar: 'عبد الله عواد الجهني', en: 'Abdullah Al-Juhani' },
  { id: 'Abdullah_Matroud_128kbps', ar: 'عبد الله المطرود', en: 'Abdullah Al-Matroud' },
  { id: 'Salah_Al_Budair_128kbps', ar: 'صلاح البدير', en: 'Salah Al-Budair' },
  { id: 'Khaalid_Abdullaah_al-Qahtaanee_192kbps', ar: 'خالد القحطاني', en: 'Khalid Al-Qahtani' },
  { id: 'Mohammad_al_Tablaway_128kbps', ar: 'محمد محمود الطبلاوي', en: 'Mohammad Al-Tablawi' },
  { id: 'Mustafa_Ismail_48kbps', ar: 'مصطفى إسماعيل', en: 'Mustafa Ismail' },
  { id: 'Mahmoud_Ali_Al_Banna_32kbps', ar: 'محمود علي البنا', en: 'Mahmoud Ali Al-Banna' },
  { id: 'Ahmed_Neana_128kbps', ar: 'أحمد نعينع', en: 'Ahmed Neana' },
  { id: 'Ali_Jaber_64kbps', ar: 'علي جابر', en: 'Ali Jaber' },
  { id: 'Ibrahim_Akhdar_32kbps', ar: 'إبراهيم الأخضر', en: 'Ibrahim Al-Akhdar' },
  { id: 'Muhsin_Al_Qasim_192kbps', ar: 'محسن القاسم', en: 'Muhsin Al-Qasim' },
  { id: 'Yaser_Salamah_128kbps', ar: 'ياسر سلامة', en: 'Yasser Salamah' },
  { id: 'Ayman_Sowaid_64kbps', ar: 'أيمن سويد', en: 'Ayman Swaid' },
  { id: 'Akram_AlAlaqimy_128kbps', ar: 'أكرم العلاقمي', en: 'Akram Al-Alaqimi' },
  { id: 'Sahl_Yassin_128kbps', ar: 'سهل ياسين', en: 'Sahl Yassin' },
  { id: 'Salaah_AbdulRahman_Bukhatir_128kbps', ar: 'صلاح بوخاطر', en: 'Salah Bukhatir' },
  { id: 'Khalefa_Al_Tunaiji_64kbps', ar: 'خليفة الطنيجي', en: 'Khalifa Al-Tunaiji' },
  { id: 'Ali_Hajjaj_AlSuesy_128kbps', ar: 'علي حجاج السويسي', en: 'Ali Hajjaj As-Suesy' },
  { id: 'Nabil_Rifa3i_48kbps', ar: 'نبيل الرفاعي', en: 'Nabil Ar-Rifai' },
  { id: 'Muhammad_AbdulKareem_128kbps', ar: 'محمد عبد الكريم', en: 'Muhammad Abdul Kareem' },
  { id: 'aziz_alili_128kbps', ar: 'عزيز عليلي', en: 'Aziz Alili' }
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
