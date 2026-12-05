import { $, $$, esc, fmtNum, toast, ICON } from '../ui.js';
import { t, getLang } from '../i18n.js';
import * as store from '../store.js';
import { getSurah } from '../data.js';
import { norm } from '../arabic.js';
import { player } from '../audio.js';
import { surahOptions, ayahOptions, surahById, showSimilar } from './common.js';

const TARGET = 5;
let saved = null;

export default async function memorize(root, p, app) {
  const L = getLang(), idx = app.index;
  const sel = p.s ? { s: +p.s, from: +p.from || 1, to: +p.to || 0 } : saved || { s: store.get().last?.s || 1, from: 1, to: 0 };
  let d = await getSurah(sel.s);
  const fix = () => { const n = d.verses.length; sel.from = Math.min(Math.max(1, sel.from), n); if (!sel.to) sel.to = Math.min(n, sel.from + 4); sel.to = Math.min(Math.max(sel.from, sel.to), n, sel.from + 49); };
  fix();
  let cur = sel.from, level = 0, reps = 0;
  saved = sel;

  root.innerHTML = `
    <h1>${esc(t('memTitle'))}</h1>
    <p class="sub">${esc(t('memSub'))}</p>
    <div class="card" style="margin-bottom:16px"><div class="grid g4" style="align-items:end">
      <label class="f" style="grid-column:span 2">${esc(t('selectSurah'))}<select id="ss">${surahOptions(idx, sel.s)}</select></label>
      <label class="f">${esc(t('fromAyah'))}<select id="fa"></select></label>
      <label class="f">${esc(t('toAyah'))}<select id="ta"></select></label>
    </div></div>
    <div class="stage">
      <div class="card">
        <div class="row"><span class="pill gold" id="pos"></span><span class="spacer"></span><button class="btn" id="sm">${esc(t('similarTitle'))}</button><button class="btn" id="la">${ICON.play}${esc(t('listenAyah'))}</button></div>
        <div id="ay" class="qtext" dir="rtl" lang="ar" style="margin:18px 0;min-height:120px;text-align:center"></div>
        <div class="row" style="justify-content:space-between">
          <button class="btn" id="pv">${ICON.next}${esc(t('prevAyah'))}</button>
          <button class="btn" id="nx">${esc(t('nextAyah'))}${ICON.prev}</button>
        </div>
      </div>
      <div class="card grid" style="align-content:start">
        <div><div class="small muted">${esc(t('level'))}</div>
          <div class="seg lvl" id="lv" style="width:100%">${[0, 1, 2, 3].map(n => `<button data-v="${n}">${esc(t('l' + n))}</button>`).join('')}</div></div>
        <div><div class="small muted">${esc(t('repeats'))}</div>
          <div class="row"><b id="rc" style="font-size:28px;font-variant-numeric:tabular-nums"></b><span class="spacer"></span><button class="btn gold" id="rp">${ICON.repeat}${esc(t('tapRepeat'))}</button></div>
          <div class="meter" style="margin-top:8px"><i id="rm"></i></div></div>
        <div class="row"><button class="btn" id="gd" style="flex:1">${esc(t('selfGood'))}</button><button class="btn" id="bd" style="flex:1">${esc(t('selfBad'))}</button></div>
        <div><div class="small muted">${esc(t('mastery'))}</div><div class="mast" id="mp"></div></div>
        <button class="btn pri" id="ts">${ICON.mic}${esc(t('testNow'))}</button>
      </div>
    </div>`;

  const fillSel = () => { $('#fa', root).innerHTML = ayahOptions(d.verses.length, sel.from); $('#ta', root).innerHTML = ayahOptions(Math.min(d.verses.length, sel.from + 49), sel.to); };
  const firstCluster = w => { const m = w.match(/^.[ؐ-ًؚ-ٰٟۖ-ۭ]*/u); return m ? m[0] : w[0]; };

  const draw = () => {
    const v = d.verses[cur - 1];
    const words = v.text.split(/\s+/).filter(Boolean);
    let k = 0;
    $('#ay', root).innerHTML = words.map(w => {
      if (!norm(w)) return esc(w) + ' ';
      const i = k++;
      const h = level === 3 || (level === 1 && i % 2 === 1);
      if (level === 2) return `<span class="w">${esc(firstCluster(w))}</span><span class="w hid" data-full="${esc(w)}">${esc(w.slice(firstCluster(w).length))}</span> `;
      return `<span class="w${h ? ' hid' : ''}">${esc(w)}</span> `;
    }).join('') + ` <span class="an">${fmtNum(cur, 'ar')}</span>`;
    $('#pos', root).textContent = `${surahById(idx, sel.s).name} · ${t('ayah')} ${fmtNum(cur, L)} (${fmtNum(cur - sel.from + 1, L)}/${fmtNum(sel.to - sel.from + 1, L)})`;
    $$('#lv button', root).forEach(b => b.classList.toggle('on', +b.dataset.v === level));
    $('#rc', root).textContent = `${fmtNum(reps, L)} / ${fmtNum(TARGET, L)}`;
    $('#rm', root).style.width = Math.min(100, (reps / TARGET) * 100) + '%';
    $('#pv', root).disabled = cur <= sel.from; $('#nx', root).disabled = cur >= sel.to;
    const m = store.get().mem[sel.s] || {};
    let g = ''; for (let a = sel.from; a <= sel.to; a++) g += `<i class="m${m[a] || 0}${a === cur ? '" style="outline:2px solid var(--gold)' : ''}" data-a="${a}" title="${a}">${fmtNum(a, L)}</i>`;
    $('#mp', root).innerHTML = g;
  };
  const go = a => { cur = a; level = 0; reps = 0; draw(); };

  $('#ay', root).onclick = e => { const el = e.target.closest('.w.hid'); if (el) el.classList.toggle('hint'); };
  $('#lv', root).onclick = e => { const b = e.target.closest('button'); if (b) { level = +b.dataset.v; draw(); } };
  $('#rp', root).onclick = () => {
    reps++;
    store.update(st => { store.markRead(sel.s, cur); if (!(st.mem[sel.s]?.[cur])) store.setMem(sel.s, cur, 1); });
    if (reps % 2 === 0 && level < 3) level++; // hide more as repetitions grow
    draw();
    if (reps === TARGET) toast(t('testNow'));
  };
  $('#pv', root).onclick = () => go(cur - 1);
  $('#nx', root).onclick = () => go(cur + 1);
  $('#gd', root).onclick = () => { store.update(() => store.setMem(sel.s, cur, Math.max(2, store.get().mem[sel.s]?.[cur] || 0))); toast('✓'); cur < sel.to ? go(cur + 1) : draw(); };
  $('#bd', root).onclick = () => { store.update(() => store.setMem(sel.s, cur, 1)); level = 0; reps = 0; draw(); };
  $('#mp', root).onclick = e => { const i = e.target.closest('[data-a]'); if (i) go(+i.dataset.a); };
  $('#la', root).onclick = () => player.play({ s: sel.s, from: cur, to: cur, rec: store.get().settings.reciter, speed: store.get().settings.speed, repeat: 1 }).catch(() => toast(t('audioBlocked'), 7000));
  $('#sm', root).onclick = () => showSimilar(idx, sel.s, cur, (s2, a2) => app.go('mushaf', { s: s2, a: a2 }));
  $('#ts', root).onclick = () => app.go('recite', { s: sel.s, from: sel.from, to: sel.to });
  $('#ss', root).onchange = async e => { sel.s = +e.target.value; d = await getSurah(sel.s); sel.from = 1; sel.to = 0; fix(); fillSel(); go(sel.from); };
  $('#fa', root).onchange = e => { sel.from = +e.target.value; sel.to = 0; fix(); fillSel(); go(sel.from); };
  $('#ta', root).onchange = e => { sel.to = +e.target.value; fix(); fillSel(); if (cur > sel.to) cur = sel.to; draw(); };
  const onKey = e => { if (e.target.matches('input,select,textarea')) return; if (e.key === ' ') { e.preventDefault(); $('#rp', root).click(); } };
  addEventListener('keydown', onKey);
  fillSel(); draw();
  return () => removeEventListener('keydown', onKey);
}
