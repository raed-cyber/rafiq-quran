// App shell: routing (#home, #mushaf, …), theme, language, reading timer.
import { $, $$, esc, toast, closeModal } from './ui.js';
import { t, getLang, setLang, applyLang } from './i18n.js';
import * as store from './store.js';
import { getIndex } from './data.js';
import home from './views/home.js';
import mushaf from './views/mushaf.js';
import listen from './views/listen.js';
import recite from './views/recite.js';
import memorize from './views/memorize.js';
import stats from './views/stats.js';

const VIEWS = { home, mushaf, listen, recite, memorize, stats };
const view = $('#view');
let current = null, cleanup = null, params = {};
export const app = { index: null, params: () => params, go, rerender: () => show(current, true) };

function go(name, p = {}) {
  params = p;
  if (location.hash.slice(1) === name) show(name, true);
  else location.hash = name;
}

async function show(name, force) {
  if (!VIEWS[name]) name = 'home';
  if (name === current && !force) return;
  try { cleanup?.(); } catch {}
  cleanup = null; current = name;
  $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.r === name));
  view.innerHTML = `<div class="loading"><div class="spin"></div><p>${esc(t('loading'))}</p></div>`;
  try {
    app.index ??= await getIndex();
    if (current !== name) return;
    view.innerHTML = '';
    view.style.animation = 'none'; void view.offsetWidth; view.style.animation = '';
    cleanup = await VIEWS[name](view, params, app) || null;
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="card notice err"><p>${esc(t('loadFail'))}</p><button class="btn pri" id="retry">${esc(t('retry'))}</button></div>`;
    $('#retry').onclick = () => show(name, true);
  }
  params = {};
}

// theme (reader's night mode) — independent from the host's light/dark
function applyNight() {
  document.documentElement.classList.toggle('night', !!store.get().settings.night);
}
$('#nightBtn').onclick = () => { store.update(s => { s.settings.night = !s.settings.night; }); applyNight(); };
$('#langBtn').onclick = () => { setLang(getLang() === 'ar' ? 'en' : 'ar'); show(current, true); };
$('#modalClose').onclick = closeModal;
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });
$('#nav').addEventListener('click', e => { const a = e.target.closest('a[data-r]'); if (a && a.dataset.r === current) { e.preventDefault(); go(current, {}); } });
addEventListener('hashchange', () => show(location.hash.slice(1) || 'home'));

// reading time: counts 15 s ticks while a study view is visible and in use
let lastInput = Date.now();
['pointerdown', 'keydown', 'scroll', 'wheel', 'touchstart'].forEach(ev => addEventListener(ev, () => { lastInput = Date.now(); }, { passive: true, capture: true }));
setInterval(() => {
  if (document.visibilityState !== 'visible') return;
  if (!['mushaf', 'memorize', 'listen', 'recite'].includes(current)) return;
  const audioOn = document.querySelector('[data-playing="1"]');
  if (Date.now() - lastInput > 120000 && !audioOn) return;
  store.update(() => store.addSeconds(15));
}, 15000);

applyLang();
applyNight();
show(location.hash.slice(1) || 'home');
store.connect().then(() => { applyNight(); if (current === 'home' || current === 'stats') show(current, true); });
window.addEventListener('error', e => console.error(e.error || e.message));
export { toast };
