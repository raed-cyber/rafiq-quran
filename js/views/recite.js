import { $, $$, esc, fmtNum, openModal, closeModal, toast, ICON } from '../ui.js';
import { t, getLang } from '../i18n.js';
import * as store from '../store.js';
import { getSurah } from '../data.js';
import { tokenize, hypWords } from '../arabic.js';
import { judge } from '../recite/matcher.js';
import { Session } from '../recite/session.js';
import * as engine from '../asr/engine.js';
import { Mic, wavUrl } from '../asr/mic.js';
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

  const sp = await getSpeech();                         // browser / platform speech-to-text (fallback)
  const modelOk = engine.supported();
  if (!mode || (mode === 'model' && !modelOk) || (mode === 'browser' && !sp)) mode = modelOk ? 'model' : sp ? 'browser' : 'type';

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
        <div class="tabs" style="margin:0">
          ${modelOk ? `<button data-m="model">${esc(t('engModel'))}</button>` : ''}
          ${sp ? `<button data-m="browser">${esc(t('engBrowser'))}</button>` : ''}
          <button data-m="type">${esc(t('typeMode'))}</button>
        </div>
        <span class="spacer"></span>
        <button class="btn" id="hd">${ICON.eye}<span></span></button>
      </div>
    </div>
    <div class="stage">
      <div class="card">
        <div id="ctxB" class="ctx" dir="rtl"></div>
        <div id="words" class="qtext" dir="rtl" lang="ar" style="text-align:start;text-align-last:auto"></div>
        <div id="ctxA" class="ctx" dir="rtl"></div>
        <div class="legend" style="margin-top:12px">
          <span style="--c:color-mix(in srgb,var(--ok) 40%,transparent)">${esc(t('correct'))}</span>
          <span style="--c:color-mix(in srgb,var(--unc) 45%,transparent)">${esc(t('unclear'))}</span>
          <span style="--c:color-mix(in srgb,var(--bad) 40%,transparent)">${esc(t('wrong'))}</span>
          <span style="--c:var(--soft)">${esc(t('pending'))}</span>
        </div>
      </div>
      <div class="card grid" id="side" style="align-content:start"></div>
    </div>
    <div id="res" style="margin-top:16px"></div>
    <p class="muted small" style="margin-top:14px">${esc(t('disclaimer'))}</p>`;

  let ref = [], last = null, session = null, mic = null, listening = false, busy = false;
  let bText = '', bPartial = '';                        // browser engine text
  const W = () => $('#words', root);

  const build = () => {
    $('#fa', root).innerHTML = ayahOptions(d.verses.length, sel.from);
    $('#ta', root).innerHTML = ayahOptions(Math.min(d.verses.length, sel.from + MAX_AYAHS - 1), sel.to).replace(/<option value="(\d+)"/g, (m, v) => (+v < sel.from ? '<option hidden value="' + v + '"' : m));
    ref = tokenize(d.verses.slice(sel.from - 1, sel.to), sel.s);
    let html = '', prevA = 0;
    ref.forEach((w, k) => {
      if (w.a !== prevA && prevA) html += `<span class="an">${fmtNum(prevA, 'ar')}</span> `;
      prevA = w.a;
      html += `<span class="w${hide ? ' hid' : ''}" data-k="${k}">${esc(w.text)}</span> `;
    });
    if (prevA) html += `<span class="an">${fmtNum(prevA, 'ar')}</span>`;
    W().innerHTML = html;
    // context: end of the previous ayah and start of the next one
    const pv = d.verses[sel.from - 2], nx = d.verses[sel.to];
    $('#ctxB', root).textContent = pv ? '… ' + pv.text.split(/\s+/).slice(-4).join(' ') : '';
    $('#ctxA', root).textContent = nx ? nx.text.split(/\s+/).slice(0, 3).join(' ') + ' …' : '';
    $('#res', root).innerHTML = ''; last = null; session = null;
    side();
  };

  const paint = (res, live) => {
    let k = 0;
    for (const el of W().children) {
      if (!el.classList.contains('w')) continue;
      const r = res.words[k++];
      const c = { ok: 'ok', unclear: 'unc', err: 'bad', notread: hide ? 'hid' : 'nr' }[r.st] || (hide ? 'hid' : '');
      el.className = 'w ' + c;
    }
    if (live && res.al && res.al.reached < ref.length) W().querySelector(`[data-k="${res.al.reached}"]`)?.classList.add('cur');
  };

  // ---------- side panel per engine ----------
  const side = () => {
    $$('.tabs [data-m]', root).forEach(b => b.classList.toggle('on', b.dataset.m === mode));
    $('#hd span', root).textContent = hide ? t('showText') : t('hideText');
    const box = $('#side', root);
    if (mode === 'type') {
      box.innerHTML = `<h3>${esc(t('typeMode'))}</h3><textarea id="tx" dir="rtl" lang="ar" placeholder="${esc(t('typePh'))}"></textarea><button class="btn pri" id="ck">${esc(t('check'))}</button>`;
      $('#ck', box).onclick = () => finishWith(judge(ref, [{ text: $('#tx', box).value }], hypWords, false), 'type');
      return;
    }
    box.innerHTML = `
      <button class="mic" id="mic" aria-label="${esc(t('start'))}">${ICON.mic}</button>
      <p class="muted" id="st" style="text-align:center;margin:0">${esc(t('start'))}</p>
      <div class="meter" aria-hidden="true"><i id="lvl" style="width:0"></i></div>
      <div id="eng" class="small muted"></div>
      ${mode === 'browser' ? `<div><div class="small muted">${esc(t('heard'))}</div><div class="heard" id="heard" dir="rtl"><i>${esc(t('heardEmpty'))}</i></div></div>` : ''}
      <div id="sm"></div>`;
    $('#mic', box).onclick = micClick;
    if (mode === 'model') modelInfo();
  };
  const sm = html => { const e = $('#sm', root); if (e) e.innerHTML = html; };
  const setLive = on => {
    listening = on;
    const m = $('#mic', root); if (!m) return;
    m.classList.toggle('live', on); m.innerHTML = on ? ICON.stop : ICON.mic;
    $('#st', root).textContent = on ? t('listening') : t('start');
  };

  async function modelInfo() {
    const e = $('#eng', root); if (!e) return;
    if (engine.isReady()) { e.textContent = t('modelReady'); return; }
    const c = await engine.cached();
    e.textContent = c ? t('modelCached') : t('modelDownload', { mb: engine.MODEL.sizeMB });
  }
  const offProg = engine.onProgress(p => {
    const e = $('#eng', root); if (!e || !p.total) return;
    e.textContent = t('modelLoading', { p: Math.round((p.loaded / p.total) * 100), mb: Math.round(p.total / 1e6) });
  });

  // ---------- start / stop ----------
  function micClick() {
    if (busy) return;
    if (listening) { stop(); return; }
    $('#res', root).innerHTML = ''; sm('');
    if (!hide) { hide = true; build(); }
    if (mode === 'model') startModel(); else startBrowser();
  }

  function startModel() {
    session = new Session({ ref, transcribe: a => engine.transcribe(a), onUpdate: r => { last = r; paint(r, true); status(r); } });
    mic = new Mic({ onSegment: s => session.add(s), onLevel: (db, sp) => { const l = $('#lvl', root); if (l) l.style.width = Math.max(0, Math.min(100, (db + 70) * 1.6)) + '%'; if (l) l.style.background = sp ? 'var(--ok)' : 'var(--gold)'; } });
    setLive(true);
    mic.start().catch(err => { setLive(false); sm(`<div class="notice err">${esc(err?.name === 'NotAllowedError' ? t('sttDenied') : t('micError'))}</div>`); session = null; });
    engine.load().then(() => modelInfo()).catch(err => {
      sm(`<div class="notice err">${esc(t('modelFail'))}${sp ? ' ' + esc(t('useBrowser')) : ''}</div>`);
      console.error(err);
      if (listening) { mic.stop(); setLive(false); }
    });
  }
  function status(r) {
    const e = $('#eng', root); if (!e || !session) return;
    const n = session.pending();
    if (n) e.textContent = t('processing', { n: fmtNum(n, L) }); else if (engine.isReady()) e.textContent = t('modelReady');
  }

  function startBrowser() {
    bText = ''; bPartial = '';
    sp.on('partial', x => { bPartial = x; live(); });
    sp.on('final', x => { bText = (bText ? bText + ' ' : '') + x.trim(); bPartial = ''; live(); });
    sp.on('state', (state, reason) => {
      if (state === 'listening') setLive(true);
      if (state === 'idle') { const was = listening; setLive(false); if (['not_granted', 'unavailable', 'rate_limited', 'upstream_error'].includes(reason)) sm(`<div class="notice err">${esc(sttMsg(reason))}</div>`); else if (was && bText) finishBrowser(); }
    });
    sp.start().then(() => setLive(true)).catch(code => { setLive(false); if (code !== 'stopped') sm(`<div class="notice err">${esc(sttMsg(code))}</div>`); });
    setLive(true);
  }
  const sttMsg = code => ({ not_granted: t('sttDenied'), unavailable: t('sttUnavailableLang'), rate_limited: t('sttBusy') }[code] || t('sttError'));
  let raf = 0;
  function live() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const h = $('#heard', root); if (h) h.innerHTML = bText || bPartial ? `${esc(bText)} <i>${esc(bPartial)}</i>` : `<i>${esc(t('heardEmpty'))}</i>`;
      paint(judge(ref, [{ text: bText + ' ' + bPartial }], hypWords, true), true);
    });
  }
  async function finishBrowser() { const r = judge(ref, [{ text: (bText + ' ' + bPartial).trim() }], hypWords, false); bPartial = ''; finishWith(r, 'browser'); }

  async function stop() {
    if (mode === 'browser') { try { await sp.stop(); } catch {} setLive(false); finishBrowser(); return; }
    busy = true; setLive(false);
    $('#st', root).textContent = t('analyzing');
    await mic?.stop();
    if (!session) { busy = false; return; }
    try {
      const r = await session.finish({ reanalyze: true, budgetSec: 45 });
      finishWith(r, 'model');
      const st = $('#st', root); if (st) st.textContent = t('start');
    } catch (e) { console.error(e); sm(`<div class="notice err">${esc(t('sttError'))}</div>`); }
    busy = false;
  }

  // ---------- results ----------
  function finishWith(res, eng) {
    last = res; paint(res, false);
    // diagnostics for the automated browser test (no audio, text only)
    window.__lastRecite = { segs: (res.segs || []).map(s => ({ start: s.start, end: s.end, text: s.text, alt: s.alt })), words: res.words.map((w, k) => ({ ref: ref[k].text, ...w })) };
    const c = res.counts;
    if (!res.reached) { toast(t('heardEmpty')); return; }
    const errs = [];
    res.words.forEach((r, k) => { if ((r.st === 'err' || r.st === 'unclear') && errs.length < 30) errs.push({ a: ref[k].a, i: ref[k].i, w: ref[k].text, h: r.heard || '', t: r.st === 'err' ? 'e' : 'u' }); });
    const byA = {};
    res.words.forEach((r, k) => { const a = ref[k].a; if (r.st === 'notread') return; byA[a] ??= 'ok'; if (r.st === 'err') byA[a] = 'err'; else if (r.st === 'unclear' && byA[a] === 'ok') byA[a] = 'unc'; });
    store.update(st => {
      store.addSession({ id: Date.now().toString(36), t: Date.now(), s: sel.s, from: sel.from, to: sel.to, score: res.score, total: ref.length, ok: c.ok, err: c.err, unclear: c.unclear, notread: c.notread, mode: eng, errs });
      for (const a in byA) { const cur = st.mem[sel.s]?.[a] || 0; if (byA[a] === 'ok') store.setMem(sel.s, +a, cur >= 2 ? 3 : 2); else if (byA[a] === 'err') store.setMem(sel.s, +a, 1); }
      store.scheduleReview(sel.s, sel.from, sel.to, res.score);
    });
    const meta = surahById(idx, sel.s);
    const issues = errs.map((e, i) => `<button class="chip ${e.t === 'e' ? 'e' : 'u'}" data-i="${res.words.findIndex((w, k) => ref[k].a === e.a && ref[k].i === e.i)}">${esc(e.w)} <small>${fmtNum(e.a, L)}</small></button>`).join('');
    $('#res', root).innerHTML = `<div class="card">
      <div class="row" style="gap:24px">
        <div><div class="small muted">${esc(t('score'))}</div><div class="score">${fmtNum(res.score, L)}%</div></div>
        <div class="grid g4" style="flex:1;min-width:260px">
          <div class="stat"><b style="color:var(--ok)">${fmtNum(c.ok, L)}</b><span>${esc(t('correct'))}</span></div>
          <div class="stat"><b style="color:var(--unc)">${fmtNum(c.unclear, L)}</b><span>${esc(t('unclear'))}</span></div>
          <div class="stat"><b style="color:var(--bad)">${fmtNum(c.err, L)}</b><span>${esc(t('wrong'))}</span></div>
          <div class="stat"><b class="muted">${fmtNum(c.notread, L)}</b><span>${esc(t('notReached'))}</span></div>
        </div>
      </div>
      <p class="muted small">${esc(meta.name)} ${fmtNum(sel.from, L)}–${fmtNum(sel.to, L)} · ${fmtNum(ref.length, L)} ${esc(t('words'))}${eng === 'model' ? ' · ' + esc(t('engModel')) : ''}</p>
      ${issues ? `<div class="small muted" style="margin:6px 0">${esc(t('reviewThese'))}</div><div class="chips">${issues}</div>` : ''}
      <div class="row" style="margin-top:12px"><button class="btn pri" id="again">${esc(t('tryAgain'))}</button><button class="btn" id="show">${esc(t('showText'))}</button></div></div>`;
    $('#again', root).onclick = () => { hide = true; build(); scrollTo({ top: 0, behavior: 'smooth' }); };
    $('#show', root).onclick = () => { $$('.w.hid', W()).forEach(el => el.classList.remove('hid')); };
    $('#res .chips', root)?.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) wordInfo(+b.dataset.i); });
    $('#res', root).scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  // word details: correct word, what was heard, the full ayah, replay of the audio segment, re-recite
  function wordInfo(k) {
    const w = ref[k], r = last?.words[k]; if (!w || !r) return;
    const v = d.verses[w.a - 1];
    let segIdx = -1;
    const o = last.al?.ops[k];
    if (o?.hj?.length) segIdx = last.hyp[o.hj[0]].seg;
    else if (last.al) { for (let q = k; q >= 0 && segIdx < 0; q--) if (last.al.ops[q].hj.length) segIdx = last.hyp[last.al.ops[q].hj.at(-1)].seg; }
    const seg = segIdx >= 0 && last.segs ? last.segs[segIdx] : null;
    const why = { near: t('whyNear'), num: t('whyNum'), weak: t('whyWeak'), boundary: t('whyBoundary'), unheard: t('whyUnheard'), diff: t('whyDiff'), skip: t('whySkip') }[r.why] || '';
    openModal(`<div class="small muted">${esc(surahById(idx, sel.s).name)} · ${esc(t('ayah'))} ${fmtNum(w.a, L)} · <b style="color:${r.st === 'err' ? 'var(--bad)' : 'var(--unc)'}">${esc(r.st === 'err' ? t('wrong') : t('unclear'))}</b></div>
      <div class="grid g2" style="margin:12px 0">
        <div class="card"><div class="small muted">${esc(t('correctIs'))}</div><div class="sname" style="font-size:30px">${esc(w.text)}</div></div>
        <div class="card"><div class="small muted">${esc(t('youSaid'))}</div><div style="font-size:22px" dir="rtl">${r.heard && r.heard !== '#' ? esc(r.heard) : esc(t('notRead'))}</div></div>
      </div>
      ${why ? `<p class="small">${esc(why)}</p>` : ''}
      <p class="qtext" dir="rtl" style="font-size:26px;text-align:start">${esc(v.text)}</p>
      <div class="row">${seg?.audio ? `<button class="btn" id="rp">${ICON.play}${esc(t('replaySeg'))}</button>` : ''}<button class="btn pri" id="rr">${ICON.mic}${esc(t('reReciteAyah'))}</button></div>`, m => {
      if (seg?.audio) $('#rp', m).onclick = () => { const u = wavUrl(seg.audio); const au = new Audio(u); au.onended = () => URL.revokeObjectURL(u); au.play().catch(() => toast(t('sttError'))); };
      $('#rr', m).onclick = () => { closeModal(); sel.from = w.a; sel.to = w.a; hide = true; build(); scrollTo({ top: 0, behavior: 'smooth' }); };
    });
  }

  W().addEventListener('click', e => {
    const el = e.target.closest('.w'); if (!el) return;
    if (el.classList.contains('hid')) { el.classList.toggle('hint'); return; }
    if (el.classList.contains('bad') || el.classList.contains('unc')) wordInfo(+el.dataset.k);
  });
  $$('.tabs [data-m]', root).forEach(b => b.onclick = () => { if (listening || busy) return; mode = b.dataset.m; side(); });
  $('#hd', root).onclick = () => { hide = !hide; $$('.w', W()).forEach(el => { if (!/ok|bad|unc/.test(el.className)) el.classList.toggle('hid', hide); }); side(); };
  $('#ss', root).onchange = async e => { if (listening || busy) return; sel.s = +e.target.value; d = await getSurah(sel.s); sel.from = 1; sel.to = 0; clampRange(); build(); };
  $('#fa', root).onchange = e => { if (listening || busy) return; sel.from = +e.target.value; if (sel.to < sel.from || sel.to > sel.from + MAX_AYAHS - 1) sel.to = Math.min(d.verses.length, sel.from + 6); clampRange(); build(); };
  $('#ta', root).onchange = e => { if (listening || busy) return; sel.to = +e.target.value; clampRange(); build(); };
  build();
  return () => { offProg(); cancelAnimationFrame(raf); if (listening) { mic?.stop(); if (mode === 'browser') sp?.stop().catch(() => {}); } };
}
