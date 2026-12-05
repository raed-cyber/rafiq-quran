import { $, $$, esc, fmtNum, openModal, toast, ICON } from '../ui.js';
import { t, getLang } from '../i18n.js';
import * as store from '../store.js';
import { getSurah } from '../data.js';
import { tokenize, hypWords, align } from '../arabic.js';
import { getSpeech } from '../speech.js';
import { surahOptions, ayahOptions, surahById } from './common.js';

const MAX_AYAHS = 30;
let mode = null, hide = true;

export default async function recite(root, p, app) {
  const L = getLang(), idx = app.index;
  const sel = { s: Number(p.s) || store.get().last?.s || 1, from: Number(p.from) || 1, to: Number(p.to) || 0 };
  let d = await getSurah(sel.s);
  const clampRange = () => {
    const n = d.verses.length;
    sel.from = Math.min(Math.max(1, sel.from), n);
    if (!sel.to) sel.to = Math.min(n, sel.from + 6);
    sel.to = Math.min(Math.max(sel.from, sel.to), n, sel.from + MAX_AYAHS - 1);
  };
  clampRange();

  const sp = await getSpeech();
  mode ??= sp ? 'voice' : 'type';

  root.innerHTML = `
    <h1>${esc(t('reciteTitle'))}</h1>
    <p class="sub">${esc(t('reciteSub'))}</p>
    <div class="card" style="margin-bottom:16px">
      <div class="grid g4" style="align-items:end">
        <label class="f" style="grid-column:span 2">${esc(t('selectSurah'))}<select id="ss">${surahOptions(idx, sel.s)}</select></label>
        <label class="f">${esc(t('fromAyah'))}<select id="fa"></select></label>
        <label class="f">${esc(t('toAyah'))}<select id="ta"></select></label>
      </div>
      <div class="row" style="margin-top:12px">
        <div class="tabs" style="margin:0"><button data-m="voice">${esc(t('voiceMode'))}</button><button data-m="type">${esc(t('typeMode'))}</button></div>
        <span class="spacer"></span>
        <button class="btn" id="hd">${ICON.eye}<span></span></button>
      </div>
    </div>
    <div class="stage">
      <div class="card"><div id="words" class="qtext" dir="rtl" lang="ar" style="text-align:start;text-align-last:auto"></div>
        <div class="legend" style="margin-top:12px">
          <span style="--c:color-mix(in srgb,var(--ok) 40%,transparent)">${esc(t('correct'))}</span>
          <span style="--c:color-mix(in srgb,var(--bad) 40%,transparent)">${esc(t('wrong'))}</span>
          <span style="--c:color-mix(in srgb,var(--miss) 40%,transparent)">${esc(t('missing'))}</span>
          <span style="--c:var(--soft)">${esc(t('pending'))}</span>
        </div>
      </div>
      <div class="card grid" id="side" style="align-content:start"></div>
    </div>
    <div id="res" style="margin-top:16px"></div>
    <p class="muted small" style="margin-top:14px">${esc(t('disclaimer'))}</p>`;

  let ref = [], finalTxt = '', partial = '', listening = false, finishing = false, raf = 0, lastRes = null;
  const W = () => $('#words', root);

  const build = () => {
    $('#fa', root).innerHTML = ayahOptions(d.verses.length, sel.from);
    $('#ta', root).innerHTML = ayahOptions(Math.min(d.verses.length, sel.from + MAX_AYAHS - 1), sel.to).replace(/<option value="(\d+)"/g, (m, v) => (+v < sel.from ? '<option hidden value="' + v + '"' : m));
    const verses = d.verses.slice(sel.from - 1, sel.to);
    ref = tokenize(verses);
    let html = '', prevA = 0;
    ref.forEach((w, k) => {
      if (w.a !== prevA && prevA) html += `<span class="an">${fmtNum(prevA, 'ar')}</span> `;
      prevA = w.a;
      html += `<span class="w${hide ? ' hid' : ''}" data-k="${k}">${esc(w.text)}</span> `;
    });
    if (prevA) html += `<span class="an">${fmtNum(prevA, 'ar')}</span>`;
    W().innerHTML = html;
    $('#res', root).innerHTML = '';
    lastRes = null; finalTxt = ''; partial = '';
    side();
  };

  const paint = (res, live) => {
    const els = W().children;
    let k = 0;
    for (const el of els) {
      if (!el.classList.contains('w')) continue;
      const r = res.words[k++];
      el.className = 'w ' + (r.st === 'ok' ? 'ok' : r.st === 'bad' ? 'bad' : r.st === 'miss' ? 'miss' : (hide ? 'hid' : ''));
    }
    if (live && res.reached < ref.length) W().querySelector(`[data-k="${res.reached}"]`)?.classList.add('cur');
  };
  const relive = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const h = $('#heard', root);
      if (h) h.innerHTML = finalTxt || partial ? `${esc(finalTxt)} <i>${esc(partial)}</i>` : `<i>${esc(t('heardEmpty'))}</i>`;
      const res = align(ref, hypWords(finalTxt + ' ' + partial), true);
      paint(res, true);
    });
  };

  const side = () => {
    $$('.tabs [data-m]', root).forEach(b => b.classList.toggle('on', b.dataset.m === mode));
    $('#hd span', root).textContent = hide ? t('showText') : t('hideText');
    const box = $('#side', root);
    if (mode === 'type') {
      box.innerHTML = `<h3>${esc(t('typeMode'))}</h3><textarea id="tx" dir="rtl" lang="ar" placeholder="${esc(t('typePh'))}"></textarea><button class="btn pri" id="ck">${esc(t('check'))}</button>`;
      $('#ck', box).onclick = () => { finalTxt = $('#tx', box).value; finish(); };
      return;
    }
    if (!sp) { box.innerHTML = `<div class="notice">${esc(t('sttNone'))}</div><button class="btn" id="gt">${esc(t('typeMode'))}</button>`; $('#gt', box).onclick = () => { mode = 'type'; side(); }; return; }
    box.innerHTML = `
      <button class="mic" id="mic" aria-label="${esc(t('start'))}">${ICON.mic}</button>
      <p class="muted" id="st" style="text-align:center;margin:0">${esc(t('start'))}</p>
      <div><div class="small muted">${esc(t('heard'))}</div><div class="heard" id="heard" dir="rtl"><i>${esc(t('heardEmpty'))}</i></div></div>
      <div id="sm"></div>`;
    $('#mic', box).onclick = micClick;
  };

  const sttMsg = code => ({ not_granted: t('sttDenied'), unavailable: t('sttUnavailableLang'), rate_limited: t('sttBusy') }[code] || t('sttError'));
  const setLive = on => {
    listening = on;
    const m = $('#mic', root); if (!m) return;
    m.classList.toggle('live', on); m.innerHTML = on ? ICON.stop : ICON.mic;
    $('#st', root).textContent = on ? t('listening') : t('start');
  };
  if (sp) {
    sp.on('partial', txt => { partial = txt; relive(); });
    sp.on('final', txt => { finalTxt = (finalTxt ? finalTxt + ' ' : '') + txt.trim(); partial = ''; relive(); });
    sp.on('state', (state, reason) => {
      if (state === 'listening') setLive(true);
      if (state === 'idle') {
        const was = listening; setLive(false);
        if (finishing) return;
        if (['not_granted', 'unavailable', 'rate_limited', 'upstream_error'].includes(reason)) { const sm = $('#sm', root); if (sm) sm.innerHTML = `<div class="notice err">${esc(sttMsg(reason))}</div>`; }
        else if (was && (finalTxt || partial)) finish();
      }
    });
  }
  function micClick() {
    if (listening) { stopAndFinish(); return; }
    finalTxt = ''; partial = ''; $('#res', root).innerHTML = ''; $('#sm', root).innerHTML = '';
    if (!hide) { hide = true; build(); }
    sp.start().then(() => { setLive(true); relive(); }).catch(code => {
      setLive(false);
      const sm = $('#sm', root); if (code !== 'stopped' && sm) sm.innerHTML = `<div class="notice err">${esc(sttMsg(code))}</div>`;
    });
    setLive(true);
  }
  async function stopAndFinish() { finishing = true; try { await sp.stop(); } catch {} finishing = false; setLive(false); finish(); }

  function finish() {
    cancelAnimationFrame(raf);
    const text = (finalTxt + ' ' + partial).trim(); partial = '';
    const res = align(ref, hypWords(text), false);
    lastRes = res;
    paint(res, false);
    if (!text) { toast(t('heardEmpty')); return; }
    const errs = [];
    res.words.forEach((r, k) => { if (r.st !== 'ok' && errs.length < 30) errs.push({ a: ref[k].a, i: ref[k].i, w: ref[k].text, h: r.heard }); });
    // per-ayah mastery
    const byA = {}; res.words.forEach((r, k) => { const a = ref[k].a; byA[a] ??= true; if (r.st !== 'ok') byA[a] = false; });
    store.update(st => {
      store.addSession({ id: Date.now().toString(36), t: Date.now(), s: sel.s, from: sel.from, to: sel.to, score: res.score, total: res.total, ok: res.ok, bad: res.bad, miss: res.miss, mode, errs });
      for (const a in byA) { const cur = st.mem[sel.s]?.[a] || 0; store.setMem(sel.s, +a, byA[a] ? Math.max(2, cur >= 2 ? 3 : 2) : 1); }
      store.scheduleReview(sel.s, sel.from, sel.to, res.score);
    });
    const meta = surahById(idx, sel.s);
    $('#res', root).innerHTML = `<div class="card">
      <div class="row" style="gap:24px">
        <div><div class="small muted">${esc(t('score'))}</div><div class="score">${fmtNum(res.score, L)}%</div></div>
        <div class="grid g3" style="flex:1;min-width:240px">
          <div class="stat"><b style="color:var(--ok)">${fmtNum(res.ok, L)}</b><span>${esc(t('correct'))}</span></div>
          <div class="stat"><b style="color:var(--bad)">${fmtNum(res.bad, L)}</b><span>${esc(t('wrong'))}</span></div>
          <div class="stat"><b style="color:var(--miss)">${fmtNum(res.miss, L)}</b><span>${esc(t('missing'))}</span></div>
        </div>
      </div>
      <p class="muted small">${esc(meta.name)} ${fmtNum(sel.from, L)}–${fmtNum(sel.to, L)} · ${fmtNum(res.total, L)} ${esc(t('words'))}</p>
      <div class="row"><button class="btn pri" id="again">${esc(t('tryAgain'))}</button><button class="btn" id="show">${esc(t('showText'))}</button></div></div>`;
    $('#again', root).onclick = () => { hide = true; build(); scrollTo({ top: 0, behavior: 'smooth' }); };
    $('#show', root).onclick = () => { $$('.w.hid', W()).forEach(el => el.classList.remove('hid')); };
    $('#res', root).scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  // Tap a wrong / missing word: show the correct word and the full correct ayah.
  W().addEventListener('click', e => {
    const el = e.target.closest('.w'); if (!el) return;
    const k = +el.dataset.k, w = ref[k];
    if (el.classList.contains('hid')) { el.classList.toggle('hint'); return; }
    if (!el.classList.contains('bad') && !el.classList.contains('miss')) return;
    const r = lastRes?.words[k];
    const v = d.verses[w.a - 1];
    openModal(`<div class="small muted">${esc(surahById(idx, sel.s).name)} · ${esc(t('ayah'))} ${fmtNum(w.a, L)}</div>
      <div class="grid g2" style="margin:12px 0">
        <div class="card"><div class="small muted">${esc(t('correctIs'))}</div><div class="sname" style="font-size:30px">${esc(w.text)}</div></div>
        <div class="card"><div class="small muted">${esc(t('youSaid'))}</div><div style="font-size:22px" dir="rtl">${r?.heard ? esc(r.heard) : esc(t('notRead'))}</div></div>
      </div>
      <p class="qtext" dir="rtl" style="font-size:26px;text-align:start">${esc(v.text)}</p>`);
  });

  $$('.tabs [data-m]', root).forEach(b => b.onclick = () => { if (listening) return; mode = b.dataset.m; side(); });
  $('#hd', root).onclick = () => { hide = !hide; $$('.w', W()).forEach(el => { if (!/ok|bad|miss/.test(el.className)) el.classList.toggle('hid', hide); }); side(); };
  $('#ss', root).onchange = async e => { if (listening) return; sel.s = +e.target.value; d = await getSurah(sel.s); sel.from = 1; sel.to = 0; clampRange(); build(); };
  $('#fa', root).onchange = e => { sel.from = +e.target.value; if (sel.to < sel.from || sel.to > sel.from + MAX_AYAHS - 1) sel.to = Math.min(d.verses.length, sel.from + 6); clampRange(); build(); };
  $('#ta', root).onchange = e => { sel.to = +e.target.value; clampRange(); build(); };
  build();
  return () => { cancelAnimationFrame(raf); if (listening) { finishing = true; sp?.stop().catch(() => {}); } };
}
