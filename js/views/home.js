import { $, esc, fmtNum, openModal, closeModal, toast } from '../ui.js';
import { t, getLang } from '../i18n.js';
import * as store from '../store.js';
import { getSurah } from '../data.js';
import { sName, bars, surahById } from './common.js';

export default async function home(root, _p, app) {
  const S = store.get(), L = getLang(), idx = app.index;
  const sync = store.syncInfo();
  const td = store.today(), goal = S.settings.goal || 10;
  const pct = Math.min(100, Math.round((td.ayahs / goal) * 100));
  const last = S.last, ls = last ? surahById(idx, last.s) : null;
  const due = store.dueReviews();
  const mem = store.memorizedCount();
  const hello = sync.name ? t('helloName', { name: sync.name.split(' ')[0] }) : t('hello');

  root.innerHTML = `
  <section class="hero">
    <div style="position:relative;z-index:1">
      <h1>${esc(hello)}</h1>
      <p class="sub">${esc(t('welcomeSub'))}</p>
      <div class="row">
        <a class="btn gold" href="#mushaf" id="contBtn">${esc(last ? t('continueReading') : t('startReading'))}</a>
        <a class="btn" href="#recite" style="background:transparent;color:#fff;border-color:rgb(255 255 255/.35)">${esc(t('navRecite'))}</a>
      </div>
    </div>
    <div class="last">
      <div class="small" style="color:#e9d9ad">${esc(t('lastRead'))}</div>
      ${ls ? `<div class="sname" style="font-size:30px">${esc(ls.name)}</div>
      <div class="small" style="color:#cfe3d8">${esc(ls.transliteration)} · ${esc(t('ayah'))} ${fmtNum(last.a, L)} / ${fmtNum(ls.total_verses, L)}</div>
      <div class="q" id="lastAyah" aria-live="polite"></div>` : `<p style="color:#cfe3d8">${esc(t('noLast'))}</p>`}
    </div>
  </section>

  <section class="grid g4" style="margin-top:16px">
    <div class="card row" style="gap:14px">
      <div class="ring" style="--p:${pct}"><i>${fmtNum(pct, L)}%</i></div>
      <div class="stat"><span>${esc(t('todayGoal'))}</span><b style="font-size:18px">${esc(t('goalOf', { a: fmtNum(td.ayahs, L), b: fmtNum(goal, L) }))}</b>
      <button class="btn" id="goalBtn" style="min-height:34px;padding:0 10px;font-size:13px;margin-top:4px">${esc(t('editGoal'))}</button></div>
    </div>
    <div class="card stat"><span>${esc(t('streak'))}</span><b>${fmtNum(store.streak(), L)}</b></div>
    <div class="card stat"><span>${esc(t('memorized'))}</span><b>${fmtNum(mem, L)}</b><div class="meter" style="margin-top:8px"><i style="width:${Math.min(100, (mem / 6236) * 100).toFixed(2)}%"></i></div></div>
    <div class="card stat"><span>${esc(t('completedSurahs'))}</span><b>${fmtNum(store.completedSurahs(idx), L)}</b><span>/ ${fmtNum(114, L)}</span></div>
  </section>

  <section class="grid g2" style="margin-top:16px">
    <div class="card">
      <div class="row"><h2>${esc(t('weekly'))}</h2><span class="spacer"></span><span class="pill">${esc(t('ayahsRead'))}</span></div>
      ${bars(7, 'ayahs')}
    </div>
    <div class="card">
      <h2>${esc(t('dueReview'))}</h2>
      ${due.length ? `<div class="grid" style="gap:8px">${due.slice(0, 5).map(r => { const x = surahById(idx, r.s); return `<div class="row"><span class="sname" style="font-size:20px">${esc(x.name)}</span><span class="muted small">${fmtNum(r.from, L)}–${fmtNum(r.to, L)}</span><span class="spacer"></span><button class="btn pri" data-rev="${r.s}:${r.from}:${r.to}">${esc(t('review'))}</button></div>`; }).join('')}</div>`
        : `<p class="muted">${esc(t('noDue'))}</p>`}
    </div>
  </section>

  <section class="card" style="margin-top:16px">
    <h2>${esc(t('shortcuts'))}</h2>
    <div class="short">
      <a href="#mushaf"><svg viewBox="0 0 24 24"><path d="M4 5c3-1.5 5.5-1.5 8 0 2.5-1.5 5-1.5 8 0v14c-3-1.5-5.5-1.5-8 0-2.5-1.5-5-1.5-8 0zM12 5v14"/></svg>${esc(t('navMushaf'))}</a>
      <a href="#recite"><svg viewBox="0 0 24 24"><path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3"/></svg>${esc(t('navRecite'))}</a>
      <a href="#memorize"><svg viewBox="0 0 24 24"><path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/></svg>${esc(t('navMemorize'))}</a>
    </div>
  </section>
  <p class="muted small" style="margin-top:18px">${esc(sync.mode === 'account' ? t('synced') : t('guest'))}</p>`;

  $('#contBtn').onclick = e => { e.preventDefault(); app.go('mushaf', last ? { s: last.s, a: last.a } : { s: 1, a: 1 }); };
  root.querySelectorAll('[data-rev]').forEach(b => b.onclick = () => { const [s, f, to] = b.dataset.rev.split(':').map(Number); app.go('recite', { s, from: f, to }); });
  $('#goalBtn').onclick = () => openModal(`<h2>${esc(t('editGoal'))}</h2><form id="gf" class="grid"><label class="f">${esc(t('goalLabel'))}<input id="gv" type="number" min="1" max="1000" value="${goal}" required></label><div class="row"><button class="btn pri">${esc(t('save'))}</button></div></form>`, m => {
    $('#gf', m).onsubmit = e => { e.preventDefault(); const v = Math.max(1, Math.min(1000, Number($('#gv', m).value) || 10)); store.update(s => { s.settings.goal = v; }); closeModal(); toast('✓'); app.rerender(); };
  });
  if (ls) getSurah(last.s).then(d => { const el = $('#lastAyah'); const v = d.verses[last.a - 1]; if (el && v) el.textContent = v.text; }).catch(() => {});
}
