import { $, esc, fmtNum, openModal, closeModal, toast } from '../ui.js';
import { t, getLang } from '../i18n.js';
import * as store from '../store.js';
import { bars, surahById } from './common.js';

export default function stats(root, _p, app) {
  const S = store.get(), L = getLang(), idx = app.index, sync = store.syncInfo();
  const totalSecs = Object.values(S.daily).reduce((n, d) => n + (d.secs || 0), 0);
  const totalRead = Object.values(S.daily).reduce((n, d) => n + (d.ayahs || 0), 0);
  const sess = S.sessions;
  const avg = sess.length ? Math.round(sess.reduce((n, x) => n + x.score, 0) / sess.length) : 0;
  const mist = Object.values(S.mistakes).sort((a, b) => b.n - a.n).slice(0, 12);
  const memRows = Object.keys(S.mem).map(Number).filter(s => Object.keys(S.mem[s]).length).sort((a, b) => a - b).map(s => {
    const x = surahById(idx, s), m = S.mem[s]; let g = 0; for (const a in m) if (m[a] >= 2) g++;
    return { x, g, pct: Math.round((g / x.total_verses) * 100) };
  });
  const dt = ms => new Date(ms).toLocaleDateString(L === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  root.innerHTML = `
    <h1>${esc(t('statsTitle'))}</h1>
    <p class="sub">${esc(sync.mode === 'account' ? t('synced') : t('guest'))}</p>
    <section class="grid g4">
      <div class="card stat"><span>${esc(t('memorized'))}</span><b>${fmtNum(store.memorizedCount(), L)}</b></div>
      <div class="card stat"><span>${esc(t('completedSurahs'))}</span><b>${fmtNum(store.completedSurahs(idx), L)}</b></div>
      <div class="card stat"><span>${esc(t('readTime'))}</span><b>${esc(t('mins', { n: fmtNum(Math.round(totalSecs / 60), L) }))}</b></div>
      <div class="card stat"><span>${esc(t('streak'))}</span><b>${fmtNum(store.streak(), L)}</b></div>
      <div class="card stat"><span>${esc(t('ayahsRead'))}</span><b>${fmtNum(totalRead, L)}</b></div>
      <div class="card stat"><span>${esc(t('sessionsCount'))}</span><b>${fmtNum(sess.length, L)}</b></div>
      <div class="card stat"><span>${esc(t('avgScore'))}</span><b>${fmtNum(avg, L)}%</b></div>
      <div class="card stat"><span>${esc(t('dueReview'))}</span><b>${fmtNum(store.dueReviews().length, L)}</b></div>
    </section>
    <section class="grid g2" style="margin-top:16px">
      <div class="card"><div class="row"><h2>${esc(t('weekly'))}</h2><span class="spacer"></span><span class="pill">${esc(t('ayahsRead'))}</span></div>${bars(7, 'ayahs')}</div>
      <div class="card"><div class="row"><h2>${esc(t('monthly'))}</h2><span class="spacer"></span><span class="pill gold">${esc(t('readTime'))} (${esc(t('minutes'))})</span></div>${bars(30, 'mins')}</div>
    </section>
    <section class="card" style="margin-top:16px">
      <h2>${esc(t('sessions'))}</h2>
      ${sess.length ? `<table class="stack"><thead><tr><th>${esc(t('date'))}</th><th>${esc(t('range'))}</th><th>${esc(t('score'))}</th><th>${esc(t('mistakes'))}</th></tr></thead><tbody>${sess.slice(0, 20).map(x => `<tr><td>${esc(dt(x.t))}</td><td>${esc(surahById(idx, x.s).name)} ${fmtNum(x.from, L)}–${fmtNum(x.to, L)}</td><td class="n">${fmtNum(x.score, L)}%</td><td class="n">${fmtNum(x.err ?? ((x.bad || 0) + (x.miss || 0)), L)}</td></tr>`).join('')}</tbody></table>` : `<p class="empty">${esc(t('noSessions'))}</p>`}
    </section>
    <section class="grid g2" style="margin-top:16px">
      <div class="card"><h2>${esc(t('pastMistakes'))}</h2>
        ${mist.length ? `<table><tbody>${mist.map(m => `<tr><td><span class="sname" style="font-size:22px">${esc(m.w)}</span></td><td class="muted">${esc(surahById(idx, m.s).name)} ${fmtNum(m.a, L)}</td><td class="n">×${fmtNum(m.n, L)}</td></tr>`).join('')}</tbody></table>` : `<p class="muted">—</p>`}
      </div>
      <div class="card"><h2>${esc(t('memMap'))}</h2>
        ${memRows.length ? memRows.map(r => `<div style="margin-bottom:10px"><div class="row"><span>${esc(r.x.name)}</span><span class="spacer"></span><span class="muted small">${fmtNum(r.g, L)}/${fmtNum(r.x.total_verses, L)}</span></div><div class="meter"><i style="width:${r.pct}%"></i></div></div>`).join('') : `<p class="muted">—</p>`}
      </div>
    </section>
    <section class="card" style="margin-top:16px">
      <h2>${esc(t('account'))}</h2>
      <p>${esc(sync.mode === 'account' ? t('synced') : t('guest'))}</p>
      <div class="row"><button class="btn" id="ex">${esc(t('exportData'))}</button><button class="btn" id="im">${esc(t('importData'))}</button><button class="btn danger" id="rs">${esc(t('resetData'))}</button></div>
    </section>`;

  $('#ex', root).onclick = () => navigator.clipboard?.writeText(store.exportJSON()).then(() => toast(t('copied')), () => toast('—'));
  $('#im', root).onclick = () => openModal(`<h2>${esc(t('importData'))}</h2><textarea id="ij" placeholder="${esc(t('importPh'))}" dir="ltr"></textarea><div class="row" style="margin-top:10px"><button class="btn pri" id="ig">${esc(t('importData'))}</button></div>`, m => {
    $('#ig', m).onclick = () => { try { store.importJSON($('#ij', m).value); closeModal(); toast(t('imported')); app.rerender(); } catch { toast(t('badImport')); } };
  });
  $('#rs', root).onclick = () => openModal(`<h2>${esc(t('resetData'))}</h2><p>${esc(t('confirmReset'))}</p><div class="row"><button class="btn danger" id="yes">${esc(t('resetData'))}</button><button class="btn" id="no">${esc(t('cancel'))}</button></div>`, m => {
    $('#yes', m).onclick = () => { store.reset(); closeModal(); app.rerender(); };
    $('#no', m).onclick = closeModal;
  });
}
