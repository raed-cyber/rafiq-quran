import { esc, dayKey, addDays, fmtNum } from '../ui.js';
import { t, getLang } from '../i18n.js';
import * as store from '../store.js';
import { openModal, closeModal } from '../ui.js';
import { similarTo } from '../similar.js';

export const sName = x => (getLang() === 'ar' ? x.name : x.transliteration);
export function surahOptions(index, sel) {
  return index.map(x => `<option value="${x.id}"${x.id == sel ? ' selected' : ''}>${x.id}. ${esc(x.name)} — ${esc(x.transliteration)}</option>`).join('');
}
export function ayahOptions(n, sel) {
  let o = ''; for (let i = 1; i <= n; i++) o += `<option value="${i}"${i == sel ? ' selected' : ''}>${i}</option>`; return o;
}
// Bar chart rows from the daily log. field: 'ayahs' | 'mins'
export function bars(days, field) {
  const L = getLang(), D = store.get().daily, today = dayKey();
  const keys = []; for (let i = days - 1; i >= 0; i--) keys.push(addDays(today, -i));
  const vals = keys.map(k => { const d = D[k] || {}; return field === 'mins' ? Math.round((d.secs || 0) / 60) : d.ayahs || 0; });
  const max = Math.max(1, ...vals);
  const label = k => { const [y, m, d] = k.split('-').map(Number); const dt = new Date(y, m - 1, d); return days <= 7 ? t('days')[dt.getDay()] : (d % 5 === 0 || k === today ? fmtNum(d, L) : ''); };
  return `<div class="bars" style="--n:${days}" role="img" aria-label="${esc(field)}">${keys.map((k, i) => `<div title="${esc(k)}: ${vals[i]}"><u class="${k === today ? 'today' : ''}" style="height:${Math.round((vals[i] / max) * 100)}%"></u><span>${label(k)}</span></div>`).join('')}</div>`;
}
export const surahById = (index, id) => index[Number(id) - 1];

// Similar verses (mutashabihat) modal — differing words are highlighted.
export async function showSimilar(index, s, a, go) {
  const L = getLang();
  openModal(`<h2>${esc(t('similarTitle'))}</h2><p class="small muted">${esc(t('similarSub'))}</p><div id="simb" class="loading"><div class="spin"></div><p>${esc(t('loadingAll'))}</p></div>`);
  try {
    const list = await similarTo(s, a);
    const box = document.getElementById('simb'); if (!box) return;
    box.className = 'results';
    box.innerHTML = list.length ? list.map(x => `<button class="res sim" data-s="${x.s}" data-a="${x.a}"><div class="small muted">${esc(index[x.s - 1].name)} · ${fmtNum(x.a, L)} · ${fmtNum(Math.round(x.score * 100), L)}%</div><div class="q" dir="rtl">${x.diff.map(w => w.d ? `<del>${esc(w.x)}</del>` : esc(w.x)).join(' ')}</div></button>`).join('') : `<p class="empty">${esc(t('noSimilar'))}</p>`;
    box.onclick = e => { const b = e.target.closest('[data-s]'); if (b) { closeModal(); go(+b.dataset.s, +b.dataset.a); } };
  } catch { const box = document.getElementById('simb'); if (box) { box.className = 'notice err'; box.textContent = t('loadFail'); } }
}
