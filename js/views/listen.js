import { $, $$, esc, fmtNum, toast, ICON } from '../ui.js';
import { t, getLang } from '../i18n.js';
import * as store from '../store.js';
import { getSurah } from '../data.js';
import { player, RECITERS } from '../audio.js';
import { surahOptions, ayahOptions, surahById } from './common.js';

let sel = null; // remembered selection while the app is open

export default async function listen(root, p, app) {
  const S = store.get().settings, L = getLang(), idx = app.index;
  sel = { s: Number(p.s) || sel?.s || store.get().last?.s || 1, from: Number(p.from) || 1, to: Number(p.to) || 0, repeat: sel?.repeat || 1 };
  let d = await getSurah(sel.s);
  if (!sel.to || sel.to > d.verses.length) sel.to = d.verses.length;
  if (sel.from > sel.to) sel.from = 1;

  root.innerHTML = `
    <h1>${esc(t('navListen'))}</h1>
    <p class="sub">${esc(t('audioSrc'))}</p>
    <div class="grid g2">
      <div class="card player">
        <label class="f">${esc(t('reciter'))}<select id="rc">${[...RECITERS].sort((a, b) => (L === 'ar' ? a.ar.localeCompare(b.ar, 'ar') : a.en.localeCompare(b.en))).map(r => `<option value="${r.id}"${r.id === S.reciter ? ' selected' : ''}>${esc(L === 'ar' ? r.ar : r.en)}</option>`).join('')}</select></label>
        <label class="f">${esc(t('selectSurah'))}<select id="ss">${surahOptions(idx, sel.s)}</select></label>
        <div class="grid g2" style="gap:10px">
          <label class="f">${esc(t('fromAyah'))}<select id="fa"></select></label>
          <label class="f">${esc(t('toAyah'))}<select id="ta"></select></label>
        </div>
        <div class="row"><span class="muted small">${esc(t('repeatAyah'))}</span><div class="seg" id="rp">${[1, 2, 3, 5, 10].map(n => `<button data-v="${n}" class="${n === sel.repeat ? 'on' : ''}">${fmtNum(n, L)}×</button>`).join('')}</div></div>
        <div class="row"><span class="muted small">${esc(t('speed'))}</span><div class="seg" id="sp">${[0.75, 1, 1.25, 1.5].map(n => `<button data-v="${n}" class="${n === S.speed ? 'on' : ''}">${n}×</button>`).join('')}</div></div>
        <div class="ctrls">
          <button class="btn" id="pv" aria-label="${esc(t('prevAyah'))}">${ICON.next}</button>
          <button class="play" id="pl" aria-label="play">${ICON.play}</button>
          <button class="btn" id="nx" aria-label="${esc(t('nextAyah'))}">${ICON.prev}</button>
          <button class="btn" id="st" aria-label="stop">${ICON.stop}</button>
        </div>
        <div id="msg"></div>
      </div>
      <div class="card"><div id="cur" class="small muted" style="margin-bottom:8px"></div><div id="lst" class="qtext verse-mode" dir="rtl" style="max-height:62vh;overflow:auto;font-size:24px"></div></div>
    </div>`;

  const fill = () => {
    $('#fa', root).innerHTML = ayahOptions(d.verses.length, sel.from);
    $('#ta', root).innerHTML = ayahOptions(d.verses.length, sel.to);
    $('#lst', root).innerHTML = d.verses.map(v => `<span class="ayah" data-a="${v.id}" id="l${v.id}">${esc(v.text)} <span class="an">${fmtNum(v.id, 'ar')}</span></span>`).join('');
  };
  fill();
  const plBtn = $('#pl', root);
  const setPlaying = on => { plBtn.innerHTML = on ? ICON.pause : ICON.play; plBtn.dataset.playing = on ? '1' : '0'; };
  const blocked = () => { const m = $('#msg', root); if (!m || !root.contains(m)) return; m.innerHTML = `<div class="notice err">${esc(t('audioBlocked'))}</div>`; setPlaying(false); };
  const start = a => {
    const m = $('#msg', root); if (m) m.innerHTML = '';
    player.play({ s: sel.s, from: sel.from, to: sel.to, a: a ?? sel.from, rec: store.get().settings.reciter, repeat: sel.repeat, speed: store.get().settings.speed }).catch(blocked);
  };

  const off = player.on(ev => {
    if (ev.q && ev.q.s !== sel.s) return;
    if (ev.type === 'ayah') {
      $$('.ayah.cur', root).forEach(x => x.classList.remove('cur'));
      const el = $('#l' + ev.a, root); el?.classList.add('cur'); el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      const m = surahById(idx, sel.s);
      $('#cur', root).textContent = `${m.name} · ${t('ayah')} ${fmtNum(ev.a, L)}`;
      store.markRead(sel.s, ev.a); store.save();
    }
    if (ev.type === 'play') setPlaying(true);
    if (ev.type === 'pause' || ev.type === 'stop' || ev.type === 'done') setPlaying(false);
    if (ev.type === 'error') blocked();
  });
  if (player.playing && player.q?.s === sel.s) setPlaying(true);

  plBtn.onclick = () => { if (player.q && player.q.s === sel.s) player.toggle(); else start(); };
  $('#st', root).onclick = () => player.stop();
  $('#nx', root).onclick = () => { const a = (player.q?.a || sel.from) + 1; if (a <= sel.to) player.q ? player.jump(a) : start(a); };
  $('#pv', root).onclick = () => { const a = (player.q?.a || sel.from) - 1; if (a >= sel.from) player.q ? player.jump(a) : start(a); };
  $('#lst', root).onclick = e => { const el = e.target.closest('.ayah'); if (!el) return; const a = +el.dataset.a; if (a < sel.from || a > sel.to) { sel.from = a; sel.to = d.verses.length; fill(); } player.q?.s === sel.s ? player.jump(a) : start(a); };
  $('#rc', root).onchange = e => { store.update(s => { s.settings.reciter = e.target.value; }); if (player.q) start(player.q.a); };
  $('#ss', root).onchange = async e => { player.stop(); sel.s = +e.target.value; d = await getSurah(sel.s); sel.from = 1; sel.to = d.verses.length; fill(); };
  $('#fa', root).onchange = e => { sel.from = +e.target.value; if (sel.to < sel.from) sel.to = sel.from; fill(); };
  $('#ta', root).onchange = e => { sel.to = +e.target.value; if (sel.from > sel.to) sel.from = sel.to; fill(); };
  $('#rp', root).onclick = e => { const b = e.target.closest('button'); if (!b) return; sel.repeat = +b.dataset.v; player.setRepeat(sel.repeat); $$('#rp button', root).forEach(x => x.classList.toggle('on', x === b)); };
  $('#sp', root).onclick = e => { const b = e.target.closest('button'); if (!b) return; const v = +b.dataset.v; store.update(s => { s.settings.speed = v; }); player.setSpeed(v); $$('#sp button', root).forEach(x => x.classList.toggle('on', x === b)); };
  return () => off();
}
