import { $, $$, esc, fmtNum, toast, openModal, closeModal } from '../ui.js';
import { t, getLang } from '../i18n.js';
import * as social from '../social.js';

let currentPact = null;

export default async function friends(root, _p, app) {
  const L = getLang();
  if (!social.configured()) { root.innerHTML = `<h1>${esc(t('friendsTitle'))}</h1><div class="notice">${esc(t('socialOff'))}</div>`; return; }
  root.innerHTML = `<div class="loading"><div class="spin"></div></div>`;
  await social.init();
  const me = social.profile();

  if (!me) {
    root.innerHTML = `<h1>${esc(t('friendsTitle'))}</h1><p class="sub">${esc(t('friendsSub'))}</p>
      <div class="grid g2">
        <form class="card grid" id="su"><h2>${esc(t('startPact'))}</h2><label class="f">${esc(t('yourName'))}<input id="nm" maxlength="40" required autocomplete="nickname"></label><button class="btn pri">${esc(t('continue'))}</button><p class="small muted">${esc(t('anonNote'))}</p></form>
        <form class="card grid" id="ln"><h2>${esc(t('haveDevice'))}</h2><label class="f">${esc(t('linkCode'))}<input id="lc" maxlength="12" dir="ltr" autocomplete="off"></label><button class="btn">${esc(t('linkDevice'))}</button></form>
      </div>`;
    $('#su', root).onsubmit = async e => { e.preventDefault(); try { await social.signUp($('#nm', root).value.trim()); app.rerender(); } catch (er) { toast(errMsg(er)); } };
    $('#ln', root).onsubmit = async e => { e.preventDefault(); try { await social.claimLink($('#lc', root).value); toast('✓'); app.rerender(); } catch (er) { toast(errMsg(er)); } };
    return;
  }

  const pacts = await social.myPacts().catch(() => []);
  currentPact = pacts.find(p => p.id === currentPact?.id) || pacts.find(p => p.paired) || pacts[0] || null;
  root.innerHTML = `
    <div class="row"><h1 style="margin:0">${esc(t('friendsTitle'))}</h1><span class="spacer"></span><button class="btn" id="acct">${esc(me.name || '—')}</button></div>
    <p class="sub">${esc(t('friendsSub'))}</p>
    ${pacts.length > 1 ? `<div class="tabs">${pacts.map(p => `<button data-p="${esc(p.id)}" class="${p.id === currentPact?.id ? 'on' : ''}">${esc(t('wird'))} ${fmtNum(p.wird, L)} · ${esc(p.invite)}</button>`).join('')}</div>` : ''}
    <div id="pact"></div>
    <div class="grid g2" style="margin-top:16px">
      <form class="card grid" id="np"><h2>${esc(t('newPact'))}</h2><label class="f">${esc(t('wirdAyahs'))}<input id="wd" type="number" min="1" max="1000" value="10" required></label><button class="btn pri">${esc(t('createInvite'))}</button></form>
      <form class="card grid" id="jp"><h2>${esc(t('joinFriend'))}</h2><label class="f">${esc(t('inviteCode'))}<input id="ic" maxlength="10" dir="ltr" autocomplete="off" required></label><button class="btn">${esc(t('join'))}</button></form>
    </div>
    <div class="card" style="margin-top:16px"><h2>${esc(t('alerts'))}</h2><p class="small muted">${esc(t('alertsNote'))}</p><button class="btn" id="nt">${esc(t('enableAlerts'))}</button></div>`;

  $$('.tabs [data-p]', root).forEach(b => b.onclick = () => { currentPact = pacts.find(p => p.id === b.dataset.p); app.rerender(); });
  $('#np', root).onsubmit = async e => { e.preventDefault(); try { const r = await social.createPact(+$('#wd', root).value); currentPact = { id: r.id }; app.rerender(); } catch (er) { toast(errMsg(er)); } };
  $('#jp', root).onsubmit = async e => { e.preventDefault(); try { const id = await social.joinPact($('#ic', root).value); currentPact = { id }; toast('✓'); app.rerender(); } catch (er) { toast(errMsg(er)); } };
  $('#nt', root).onclick = async () => { if (!('Notification' in window)) { toast(t('noNotif')); return; } const p = await Notification.requestPermission(); toast(p === 'granted' ? '✓' : t('noNotif')); };
  $('#acct', root).onclick = () => account(app);
  if (currentPact) renderPact($('#pact', root), currentPact.id, app);
  else $('#pact', root).innerHTML = `<div class="card empty">${esc(t('noPact'))}</div>`;
  social.autoReport();
}

async function renderPact(box, id, app) {
  const L = getLang();
  box.innerHTML = `<div class="loading"><div class="spin"></div></div>`;
  let s;
  try { s = await social.status(id); } catch (e) { box.innerHTML = `<div class="notice err">${esc(errMsg(e))}</div>`; return; }
  const mine = s.a.id === s.me ? 'a' : 'b', other = mine === 'a' ? 'b' : 'a';
  const cal = s.calendar, today = cal.at(-1) || {}, yest = cal.length > 1 ? cal.at(-2) : null;
  const me = today[mine] || {}, fr = today[other] || {};
  const pct = x => Math.min(100, Math.round(((x?.ayahs || 0) / s.wird) * 100));
  const left = Math.max(0, (new Date(s.makeup_deadline) - new Date(s.server_now)) / 36e5);
  const canMakeup = yest && !yest[mine]?.done && s.b;
  const dayCls = d => { const a = d.a?.done, b = d.b?.done; if (a && b) return d.a.made_up || d.b.made_up || d.a.late || d.b.late ? 'k mu' : 'k'; if (a || b) return 'h'; return ''; };
  box.innerHTML = `
    ${!s.b ? `<div class="card notice"><b>${esc(t('waitingFriend'))}</b><p>${esc(t('shareCode'))}</p><div class="row"><span class="code" dir="ltr">${esc(s.invite)}</span><button class="btn" id="cp">${esc(t('copyInvite'))}</button></div></div>` : ''}
    <section class="hero" style="margin-top:12px">
      <div style="position:relative;z-index:1">
        <div class="small" style="color:#e9d9ad">${esc(t('sharedStreak'))}</div>
        <div class="streak">${fmtNum(s.streak, L)}</div>
        <div class="small" style="color:#cfe3d8">${esc(t('bestStreak'))}: ${fmtNum(s.best, L)} · ${esc(t('wird'))}: ${fmtNum(s.wird, L)} ${esc(t('ayahs'))}</div>
      </div>
      <div class="last grid" style="gap:12px">
        ${[[mine, t('you')], [other, s[other]?.name || t('friend')]].map(([k, nm]) => `<div>
          <div class="row"><b>${esc(nm)}</b><span class="spacer"></span><span class="pill ${today[k]?.done ? 'gold' : ''}" style="color:var(--ink)">${today[k]?.done ? esc(t('wirdDone')) : esc(t('wirdNotYet'))}</span></div>
          <div class="meter" style="margin-top:6px;background:rgb(255 255 255/.15)"><i style="width:${pct(today[k])}%"></i></div>
          <div class="small" style="color:#cfe3d8">${fmtNum(today[k]?.ayahs || 0, L)} / ${fmtNum(s.wird, L)}</div></div>`).join('')}
      </div>
    </section>
    <div class="card row" style="margin-top:12px">
      <label class="f" style="flex:1">${esc(t('logRead'))}<input id="la" type="number" min="1" max="2000" value="${Math.max(1, s.wird - (me.ayahs || 0))}"></label>
      <button class="btn pri" id="lg">${esc(t('logToday'))}</button>
      ${canMakeup ? `<button class="btn gold" id="mk">${esc(t('makeupYesterday'))} · ${esc(t('hoursLeft', { h: fmtNum(Math.floor(left), L) }))}</button>` : ''}
    </div>
    <div class="card" style="margin-top:12px">
      <div class="row"><h2>${esc(t('calendar'))}</h2><span class="spacer"></span><span class="legend small"><span style="--c:var(--ok)">${esc(t('bothKept'))}</span><span style="--c:var(--gold)">${esc(t('madeUp'))}</span><span style="--c:color-mix(in srgb,var(--unc) 40%,transparent)">${esc(t('oneOnly'))}</span></span></div>
      <div class="cal">${cal.map(d => `<i class="${dayCls(d)}${d.day === s.today ? ' td' : ''}" title="${esc(d.day)}">${fmtNum(+d.day.slice(8), L)}</i>`).join('')}</div>
      <p class="small muted">${esc(t('streakRules'))}</p>
      <button class="btn danger" id="lv">${esc(t('leavePact'))}</button>
    </div>`;
  $('#cp', box)?.addEventListener('click', () => navigator.clipboard?.writeText(t('inviteMsg', { code: s.invite, url: location.origin + location.pathname + '#friends' })).then(() => toast(t('copied')), () => toast(s.invite)));
  $('#lg', box).onclick = async () => { try { await social.logWird(id, +$('#la', box).value); toast('✓'); renderPact(box, id, app); } catch (e) { toast(errMsg(e)); } };
  $('#mk', box)?.addEventListener('click', async () => { try { await social.logWird(id, s.wird - (yest[mine]?.ayahs || 0) || s.wird, true); toast('✓'); renderPact(box, id, app); } catch (e) { toast(errMsg(e)); } });
  $('#lv', box).onclick = () => openModal(`<h2>${esc(t('leavePact'))}</h2><p>${esc(t('leaveConfirm'))}</p><div class="row"><button class="btn danger" id="y">${esc(t('leavePact'))}</button><button class="btn" id="n">${esc(t('cancel'))}</button></div>`, m => {
    $('#y', m).onclick = async () => { await social.leavePact(id).catch(() => {}); closeModal(); currentPact = null; app.rerender(); };
    $('#n', m).onclick = closeModal;
  });
}

function account(app) {
  const me = social.profile();
  openModal(`<h2>${esc(t('account'))}</h2>
    <form id="rn" class="row"><input id="nn" value="${esc(me?.name || '')}" maxlength="40" style="flex:1"><button class="btn">${esc(t('save'))}</button></form>
    <h3 style="margin-top:16px">${esc(t('linkDevice'))}</h3><p class="small muted">${esc(t('linkNote'))}</p>
    <div class="row"><button class="btn" id="gc">${esc(t('makeLinkCode'))}</button><span class="code" id="cd" dir="ltr"></span></div>
    <button class="btn danger" id="so" style="margin-top:16px">${esc(t('signOut'))}</button>`, m => {
    $('#rn', m).onsubmit = async e => { e.preventDefault(); await social.rename($('#nn', m).value.trim()).catch(er => toast(errMsg(er))); closeModal(); app.rerender(); };
    $('#gc', m).onclick = async () => { try { $('#cd', m).textContent = await social.linkCode(); } catch (e) { toast(errMsg(e)); } };
    $('#so', m).onclick = async () => { await social.signOut(); closeModal(); app.rerender(); };
  });
}

const errMsg = e => {
  const m = String(e?.message || e);
  if (/invite not found/.test(m)) return t('eInvite');
  if (/full/.test(m)) return t('eFull');
  if (/own invite/.test(m)) return t('eOwn');
  if (/expired/.test(m)) return t('eLink');
  if (/nothing to make up/.test(m)) return t('eMakeup');
  if (/anonymous/i.test(m)) return t('eAnon');
  return t('eNet');
};
