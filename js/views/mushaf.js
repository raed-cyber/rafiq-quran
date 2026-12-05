import { $, $$, esc, fmtNum, openModal, closeModal, toast, ICON } from '../ui.js';
import { t, getLang } from '../i18n.js';
import * as store from '../store.js';
import { getSurah, getAll, JUZ, juzOf } from '../data.js';
import { searchKey, norm } from '../arabic.js';
import { player } from '../audio.js';
import { sName, surahById, showSimilar } from './common.js';

const PAGE = 20; // ayahs per screen page inside a surah
let listTab = 'surahs';

export default async function mushaf(root, p, app) {
  if (p.s) return reader(root, Number(p.s), Number(p.a) || 1, app);
  return list(root, app);
}

function list(root, app) {
  const idx = app.index, L = getLang(), last = store.get().last;
  root.innerHTML = `
    <h1>${esc(t('navMushaf'))}</h1>
    <p class="sub">${esc(t('source'))}</p>
    <form class="row" id="sf" style="margin-bottom:14px">
      <input id="q" type="search" placeholder="${esc(t('searchPh'))}" style="flex:1;min-width:200px" autocomplete="off">
      <button class="btn" id="sa" type="button">${ICON.search}${esc(t('searchAyahs'))}</button>
    </form>
    ${last ? `<button class="btn gold" id="cont" style="margin-bottom:14px">${esc(t('continueReading'))} · ${esc(sName(surahById(idx, last.s)))} ${fmtNum(last.a, L)}</button>` : ''}
    <div class="tabs"><button data-t="surahs">${esc(t('surahs'))}</button><button data-t="juzs">${esc(t('juzs'))}</button></div>
    <div id="out"></div>`;
  const out = $('#out', root), q = $('#q', root);
  const renderList = () => {
    $$('.tabs button', root).forEach(b => b.classList.toggle('on', b.dataset.t === listTab));
    const term = q.value.trim(), nt = norm(term), lt = term.toLowerCase();
    if (listTab === 'juzs' && !term) {
      out.innerHTML = `<div class="jlist">${JUZ.map(([s, a], i) => `<button class="sitem" data-s="${s}" data-a="${a}"><span class="num"><span>${fmtNum(i + 1, L)}</span></span><span><b>${esc(t('juz'))} ${fmtNum(i + 1, L)}</b><div class="meta">${esc(sName(surahById(idx, s)))} ${fmtNum(a, L)}</div></span></button>`).join('')}</div>`;
      return;
    }
    const items = idx.filter(x => !term || String(x.id) === term || (nt && norm(x.name).includes(nt)) || x.transliteration.toLowerCase().includes(lt));
    out.innerHTML = items.length ? `<div class="slist">${items.map(x => `<button class="sitem" data-s="${x.id}" data-a="1"><span class="num"><span>${fmtNum(x.id, L)}</span></span><span style="flex:1"><div class="sname">${esc(x.name)}</div><div class="meta">${esc(x.transliteration)} · ${esc(t(x.type))} · ${fmtNum(x.total_verses, L)} ${esc(t('ayahs'))}</div></span></button>`).join('')}</div>` : `<p class="empty">${esc(t('noResults'))}</p>`;
  };
  renderList();
  q.addEventListener('input', renderList);
  $$('.tabs button', root).forEach(b => b.onclick = () => { listTab = b.dataset.t; renderList(); });
  out.addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) app.go('mushaf', { s: +b.dataset.s, a: +b.dataset.a }); });
  $('#cont', root)?.addEventListener('click', () => app.go('mushaf', { s: last.s, a: last.a }));
  $('#sf', root).onsubmit = e => {
    e.preventDefault();
    const m = q.value.trim().match(/^(\d{1,3})\s*[:：.\s]\s*(\d{1,3})$/);
    if (m) { const s = +m[1], a = +m[2], x = idx[s - 1]; if (x && a >= 1 && a <= x.total_verses) app.go('mushaf', { s, a }); else toast(t('noResults')); return; }
    const first = idx.find(x => String(x.id) === q.value.trim()); if (first) app.go('mushaf', { s: first.id, a: 1 });
  };
  $('#sa', root).onclick = () => ayahSearch(q.value.trim(), app);
}

async function ayahSearch(term, app) {
  const key = searchKey(term);
  if (key.length < 2) { toast(t('searchPh')); return; }
  openModal(`<h2>${esc(t('results'))}</h2><div id="sr" class="loading"><div class="spin"></div><p>${esc(t('loadingAll'))}</p></div>`);
  try {
    const all = await getAll();
    const hits = [];
    for (const s of all) { for (const v of s.verses) { if (searchKey(v.text).includes(key)) { hits.push([s, v]); if (hits.length >= 60) break; } } if (hits.length >= 60) break; }
    const box = $('#sr'); if (!box) return;
    box.className = 'results';
    box.innerHTML = hits.length ? hits.map(([s, v]) => `<button class="res" data-s="${s.id}" data-a="${v.id}"><div class="small muted">${esc(s.name)} · ${fmtNum(v.id, getLang())}</div><div class="q" dir="rtl">${esc(v.text)}</div></button>`).join('') : `<p class="empty">${esc(t('noResults'))}</p>`;
    box.onclick = e => { const b = e.target.closest('[data-s]'); if (b) { closeModal(); app.go('mushaf', { s: +b.dataset.s, a: +b.dataset.a }); } };
  } catch { const box = $('#sr'); if (box) { box.className = 'notice err'; box.textContent = t('loadFail'); } }
}

async function reader(root, s, a, app) {
  const idx = app.index, L = getLang(), meta = surahById(idx, s);
  if (!meta) return list(root, app);
  const [d, d1] = await Promise.all([getSurah(s), s !== 1 && s !== 9 ? getSurah(1) : null]);
  const S = store.get().settings;
  const pages = Math.ceil(d.verses.length / PAGE);
  let page = Math.floor((a - 1) / PAGE);

  root.innerHTML = `
    <div class="rbar">
      <button class="btn" id="back" title="${esc(t('backToList'))}">${ICON.prev}<span>${esc(t('backToList'))}</span></button>
      <select id="ss" aria-label="${esc(t('selectSurah'))}" style="max-width:220px">${idx.map(x => `<option value="${x.id}"${x.id === s ? ' selected' : ''}>${x.id}. ${esc(x.name)}</option>`).join('')}</select>
      <select id="sj" aria-label="${esc(t('juz'))}">${JUZ.map((_, i) => `<option value="${i}"${juzOf(s, a) === i + 1 ? ' selected' : ''}>${esc(t('juz'))} ${fmtNum(i + 1, L)}</option>`).join('')}</select>
      <span class="spacer"></span>
      <div class="seg" aria-label="${esc(t('fontSize'))}"><button id="fm" title="A-">A−</button><button id="fp" title="A+">A+</button></div>
      <button class="btn" id="tr" aria-pressed="${S.trans}">${esc(t('translation'))}</button>
      <button class="btn" id="vm" aria-pressed="${S.verseMode}">${esc(t('verseMode'))}</button>
    </div>
    <article class="page" id="pg">
      <div class="shead"><div class="sname">${esc(meta.name)}</div><div class="small muted">${esc(meta.transliteration)} · ${esc(t(meta.type))} · ${fmtNum(meta.total_verses, L)} ${esc(t('ayahs'))} · ${esc(t('juz'))} ${fmtNum(juzOf(s, 1), L)}</div></div>
      <div id="txt"></div>
      <div class="pager">
        <button class="btn" id="pp">${ICON.prev}</button>
        <span class="muted small" id="pl" style="align-self:center"></span>
        <button class="btn" id="np">${ICON.next}</button>
      </div>
    </article>
    <div class="row" style="margin-top:14px;justify-content:center">
      <button class="btn" id="ps" ${s === 1 ? 'disabled' : ''}>${esc(t('prevSurah'))}</button>
      <button class="btn pri" id="rc">${ICON.mic}${esc(t('reciteThis'))}</button>
      <button class="btn" id="mz">${ICON.star}${esc(t('memorizeThis'))}</button>
      <button class="btn" id="ns" ${s === 114 ? 'disabled' : ''}>${esc(t('nextSurah'))}</button>
    </div>`;

  const txt = $('#txt', root);
  const setSize = v => { S.qsize = Math.max(20, Math.min(56, v)); document.documentElement.style.setProperty('--qsize', S.qsize + 'px'); };
  setSize(S.qsize);
  let io, timers = new Map();

  const render = (focusA) => {
    const from = page * PAGE, to = Math.min(d.verses.length, from + PAGE);
    const basm = page === 0 && d1 ? `<div class="basm">${esc(d1.verses[0].text)}</div>` : '';
    txt.innerHTML = basm + `<div class="qtext ${S.verseMode || S.trans ? 'verse-mode' : ''}" dir="rtl" lang="ar">${d.verses.slice(from, to).map(v =>
      `<span class="ayah" data-a="${v.id}" id="a${v.id}" tabindex="0">${esc(v.text)} <span class="an">${fmtNum(v.id, 'ar')}</span></span>${S.trans ? `<div class="trans">${esc(v.translation)}</div>` : ' '}`).join('')}</div>`;
    $('#pl', root).textContent = t('pageOf', { a: fmtNum(page + 1, L), b: fmtNum(pages, L) });
    $('#pp', root).disabled = page === 0; $('#np', root).disabled = page >= pages - 1;
    observe();
    const target = focusA && $('#a' + focusA, root);
    if (target && focusA > 1) { target.classList.add('cur'); target.scrollIntoView({ block: 'center' }); setTimeout(() => target.classList.remove('cur'), 2200); }
    else scrollTo({ top: 0 });
  };

  // Track reading: an ayah counts as read after ~1.5 s on screen; last position follows the reader.
  const observe = () => {
    io?.disconnect();
    io = new IntersectionObserver(entries => {
      for (const en of entries) {
        const id = +en.target.dataset.a;
        if (en.isIntersecting) {
          if (!timers.has(id)) timers.set(id, setTimeout(() => {
            timers.delete(id);
            const changed = store.markRead(s, id);
            const L2 = store.get().last;
            const moved = !L2 || L2.s !== s || id > L2.a;
            if (moved) store.get().last = { s, a: id, t: Date.now() };
            if (changed || moved) store.save();
          }, 1500));
        } else { clearTimeout(timers.get(id)); timers.delete(id); }
      }
    }, { threshold: 0.6 });
    $$('.ayah', txt).forEach(el => io.observe(el));
  };
  render(a);

  txt.addEventListener('click', e => { const el = e.target.closest('.ayah'); if (el) ayahMenu(s, +el.dataset.a, d, meta, app); });
  txt.addEventListener('keydown', e => { if (e.key === 'Enter') { const el = e.target.closest('.ayah'); if (el) ayahMenu(s, +el.dataset.a, d, meta, app); } });
  $('#pp', root).onclick = () => { page--; render(); };
  $('#np', root).onclick = () => { page++; render(); };
  $('#back', root).onclick = () => app.go('mushaf', {});
  $('#ss', root).onchange = e => app.go('mushaf', { s: +e.target.value, a: 1 });
  $('#sj', root).onchange = e => { const [js, ja] = JUZ[+e.target.value]; app.go('mushaf', { s: js, a: ja }); };
  $('#fm', root).onclick = () => { setSize(S.qsize - 2); store.save(); };
  $('#fp', root).onclick = () => { setSize(S.qsize + 2); store.save(); };
  $('#tr', root).onclick = e => { S.trans = !S.trans; e.currentTarget.setAttribute('aria-pressed', S.trans); store.save(); render(); };
  $('#vm', root).onclick = e => { S.verseMode = !S.verseMode; e.currentTarget.setAttribute('aria-pressed', S.verseMode); store.save(); render(); };
  $('#ps', root).onclick = () => app.go('mushaf', { s: s - 1, a: 1 });
  $('#ns', root).onclick = () => app.go('mushaf', { s: s + 1, a: 1 });
  $('#rc', root).onclick = () => app.go('recite', { s, from: page * PAGE + 1, to: Math.min(d.verses.length, page * PAGE + Math.min(PAGE, 10)) });
  $('#mz', root).onclick = () => app.go('memorize', { s, from: page * PAGE + 1, to: Math.min(d.verses.length, page * PAGE + 5) });

  // highlight the ayah being played (if audio started from here)
  const off = player.on(ev => {
    if (ev.type === 'ayah' && ev.q?.s === s) { $$('.ayah.cur', txt).forEach(x => x.classList.remove('cur')); const el = $('#a' + ev.a, txt); if (el) { el.classList.add('cur'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } else if (Math.floor((ev.a - 1) / PAGE) !== page) { page = Math.floor((ev.a - 1) / PAGE); render(ev.a); } }
    if (ev.type === 'error') toast(t('audioBlocked'), 7000);
  });
  return () => { io?.disconnect(); timers.forEach(clearTimeout); off(); };
}

function ayahMenu(s, a, d, meta, app) {
  const v = d.verses[a - 1], L = getLang();
  openModal(`<div class="small muted">${esc(meta.name)} · ${esc(t('ayah'))} ${fmtNum(a, L)}</div>
    <p class="qtext" dir="rtl" style="font-size:28px;text-align:start">${esc(v.text)}</p>
    <p class="trans">${esc(v.translation)}</p>
    <div class="row">
      <button class="btn pri" data-k="play">${ICON.play}${esc(t('listenAyah'))}</button>
      <button class="btn" data-k="save">${esc(t('savePos'))}</button>
      <button class="btn" data-k="rec">${ICON.mic}${esc(t('navRecite'))}</button>
      <button class="btn" data-k="mem">${ICON.star}${esc(t('navMemorize'))}</button>
      <button class="btn" data-k="sim">${esc(t('similarTitle'))}</button>
      <button class="btn" data-k="copy">${esc(t('copy'))}</button>
    </div>`, m => {
    m.onclick = e => {
      const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return;
      if (k === 'play') { player.play({ s, from: a, to: a, rec: store.get().settings.reciter, speed: store.get().settings.speed }).catch(() => toast(t('audioBlocked'), 7000)); }
      if (k === 'save') { store.update(st => { st.last = { s, a, t: Date.now() }; }); toast(t('savedPos')); closeModal(); }
      if (k === 'rec') { closeModal(); app.go('recite', { s, from: a, to: Math.min(d.verses.length, a + 4) }); }
      if (k === 'mem') { closeModal(); app.go('memorize', { s, from: a, to: Math.min(d.verses.length, a + 4) }); }
      if (k === 'sim') showSimilar(app.index, s, a, (s2, a2) => app.go('mushaf', { s: s2, a: a2 }));
      if (k === 'copy') navigator.clipboard?.writeText(`${v.text} [${meta.name}: ${a}]`).then(() => toast(t('copied')), () => toast('—'));
    };
  });
}
