import { $, esc, fmtNum, openModal, closeModal, toast, dayKey, addDays } from '../ui.js';
import * as social from '../social.js';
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

  <section class="grid g2" style="margin-top:16px">
    <div class="card" id="planCard">${planHtml(S, L)}</div>
    <div class="card"><h2>${esc(t('weakTitle'))}</h2><p class="small muted">${esc(t('weakSub'))}</p>${weakHtml(S, idx, L)}</div>
  </section>
  <section id="pactCard"></section>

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
  const goalModal = () => openModal(`<h2>${esc(t('editGoal'))}</h2><form id="gf" class="grid"><label class="f">${esc(t('goalLabel'))}<input id="gv" type="number" min="1" max="1000" value="${goal}" required></label><div class="row"><button class="btn pri">${esc(t('save'))}</button></div></form>
    <hr style="border:0;border-top:1px solid var(--line);margin:18px 0"><h3>${esc(t('planTitle'))}</h3>
    <form id="pf" class="row"><label class="f" style="flex:1">${esc(t('planDays'))}<input id="pd" type="number" min="7" max="3650" value="${S.settings.plan?.days || 30}" required></label><button class="btn gold">${esc(t('planSet'))}</button></form>
    ${S.settings.plan ? `<button class="btn danger" id="pc" style="margin-top:10px">${esc(t('planClear'))}</button>` : ''}`, m => {
    $('#gf', m).onsubmit = e => { e.preventDefault(); const v = Math.max(1, Math.min(1000, Number($('#gv', m).value) || 10)); store.update(s => { s.settings.goal = v; }); closeModal(); toast('✓'); app.rerender(); };
    $('#pf', m).onsubmit = e => { e.preventDefault(); const days = Math.max(7, Math.min(3650, Number($('#pd', m).value) || 30)); store.update(s => { s.settings.plan = { start: dayKey(), days }; s.settings.goal = Math.ceil(6236 / days); }); closeModal(); app.rerender(); };
    $('#pc', m)?.addEventListener('click', () => { store.update(s => { delete s.settings.plan; }); closeModal(); app.rerender(); });
  });
  $('#goalBtn').onclick = goalModal;
  $('#planBtn')?.addEventListener('click', goalModal);
  root.querySelectorAll('[data-weak]').forEach(b => b.onclick = () => { const [s, a] = b.dataset.weak.split(':').map(Number); app.go('recite', { s, from: a, to: a }); });
  pactCard(root, L);
  if (ls) getSurah(last.s).then(d => { const el = $('#lastAyah'); const v = d.verses[last.a - 1]; if (el && v) el.textContent = v.text; }).catch(() => {});
}

function planHtml(S, L) {
  const p = S.settings.plan;
  if (!p) return `<h2>${esc(t('planTitle'))}</h2><p class="small muted">${esc(t('planNone'))}</p><button class="btn" id="planBtn">${esc(t('planSet'))}</button>`;
  const per = Math.ceil(6236 / p.days);
  let dayN = 1, k = p.start, read = 0;
  while (k < dayKey()) { read += S.daily[k]?.ayahs || 0; k = addDays(k, 1); dayN++; }
  read += S.daily[dayKey()]?.ayahs || 0;
  const expected = Math.min(6236, per * (dayN - 1)), diff = read - expected;
  const pct = Math.min(100, (read / 6236) * 100);
  return `<div class="row"><h2>${esc(t('planTitle'))}</h2><span class="spacer"></span><span class="pill gold">${esc(t('planDay', { a: fmtNum(Math.min(dayN, p.days), L), b: fmtNum(p.days, L) }))}</span></div>
    <div class="stat"><b>${fmtNum(read, L)} <span class="muted" style="font-size:15px">/ ${fmtNum(6236, L)}</span></b></div>
    <div class="meter" style="margin:8px 0"><i style="width:${pct.toFixed(1)}%"></i></div>
    <p class="small" style="color:${diff >= 0 ? 'var(--ok)' : 'var(--bad)'}">${esc(diff > 0 ? t('planAhead', { n: fmtNum(diff, L) }) : diff < 0 ? t('planBehind', { n: fmtNum(-diff, L) }) : t('planOn'))} · ${esc(t('todayGoal'))}: ${fmtNum(per, L)}</p>
    <button class="btn" id="planBtn">${esc(t('editGoal'))}</button>`;
}
function weakHtml(S, idx, L) {
  const by = {};
  for (const m of Object.values(S.mistakes)) { if (!m.s) continue; const k = m.s + ':' + m.a; by[k] = (by[k] || 0) + m.n; }
  const top = Object.entries(by).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 4);
  if (!top.length) return `<p class="muted">—</p>`;
  return `<div class="grid" style="gap:8px">${top.map(([k, n]) => { const [s, a] = k.split(':').map(Number); return `<div class="row"><span class="sname" style="font-size:20px">${esc(idx[s - 1].name)}</span><span class="muted small">${esc(t('ayah'))} ${fmtNum(a, L)} · ×${fmtNum(n, L)}</span><span class="spacer"></span><button class="btn" data-weak="${k}">${esc(t('fixNow'))}</button></div>`; }).join('')}</div>`;
}
async function pactCard(root, L) {
  if (!social.configured()) return;
  const me = await social.init(); if (!me) return;
  try {
    const p = (await social.myPacts()).find(x => x.paired); if (!p) return;
    const s = await social.status(p.id);
    const mine = s.a.id === s.me ? 'a' : 'b', other = mine === 'a' ? 'b' : 'a', td = s.calendar.at(-1) || {};
    const box = root.querySelector('#pactCard'); if (!box) return;
    box.innerHTML = `<a class="card row" href="#friends" style="margin-top:16px;text-decoration:none;color:inherit;gap:18px">
      <div class="streak" style="font-size:48px">${fmtNum(s.streak, L)}</div>
      <div style="flex:1"><b>${esc(t('sharedStreak'))}</b><div class="small muted">${esc(t('you'))}: ${td[mine]?.done ? '✓' : fmtNum(td[mine]?.ayahs || 0, L) + '/' + fmtNum(s.wird, L)} · ${esc(s[other]?.name || t('friend'))}: ${td[other]?.done ? '✓' : esc(t('wirdNotYet'))}</div></div></a>`;
  } catch {}
}
