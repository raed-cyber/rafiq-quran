// Speech-to-text adapter. Prefers the Claude page "dictation" capability
// (works inside the published artifact), falls back to the browser's Web
// Speech API when the site is self-hosted, and reports null when neither exists.
// Callers must resolve getSpeech() BEFORE the click, then call start() inside it.

let cached;
export async function getSpeech() {
  if (cached !== undefined) return cached;
  cached = await resolve();
  return cached;
}
async function resolve() {
  let d = null;
  try { d = await window.claude?.use?.('dictation'); } catch { d = null; }
  if (d) return dictation(d);
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR && !window.claude) return webSpeech(SR);
  return null;
}

function dictation(d) {
  const h = { partial: () => {}, final: () => {}, state: () => {} };
  d.onPartial(e => h.partial(e.text || ''));
  d.onFinal(e => h.final(e.text || ''));
  d.onState(e => h.state(e.state, e.reason));
  return {
    kind: 'dictation',
    start: () => d.start({ language: 'ar' }).catch(e => { throw (e?.code || 'upstream_error'); }),
    stop: () => d.stop(),
    on: (k, fn) => { h[k] = fn; }
  };
}

function webSpeech(SR) {
  const h = { partial: () => {}, final: () => {}, state: () => {} };
  let rec = null, want = false;
  const make = () => {
    const r = new SR();
    r.lang = 'ar-SA'; r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
    r.onresult = ev => {
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res.isFinal) h.final(' ' + res[0].transcript); else interim += res[0].transcript;
      }
      h.partial(interim);
    };
    r.onerror = ev => {
      if (ev.error === 'no-speech' || ev.error === 'aborted') return;
      want = false;
      h.state('idle', ev.error === 'not-allowed' || ev.error === 'service-not-allowed' ? 'not_granted' : 'upstream_error');
    };
    r.onend = () => { if (want) { try { r.start(); } catch { want = false; h.state('idle', 'upstream_error'); } } else h.state('idle', 'stopped'); };
    return r;
  };
  return {
    kind: 'webspeech',
    start() {
      want = true; rec = make();
      try { rec.start(); h.state('listening'); return Promise.resolve(); }
      catch { want = false; return Promise.reject('upstream_error'); }
    },
    stop() { want = false; try { rec?.stop(); } catch {} return new Promise(r => setTimeout(r, 400)); },
    on: (k, fn) => { h[k] = fn; }
  };
}
