import { esc, dayKey, addDays, fmtNum } from '../ui.js';
import { t, getLang } from '../i18n.js';
import * as store from '../store.js';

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
