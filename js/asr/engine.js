// On-device recitation recognizer (main-thread side). One shared worker.
export const MODEL = { id: 'iqbalaesthetic/Basira', dtype: 'q8', sizeMB: 102, name: 'Tarteel whisper-base-ar-quran' };

let worker = null, ready = false, loadP = null, seq = 0;
const waits = new Map();
const progressSubs = new Set();
const files = new Map();

export const supported = () => typeof Worker !== 'undefined' && typeof WebAssembly === 'object' && !!navigator.mediaDevices?.getUserMedia && typeof AudioContext !== 'undefined';
export const isReady = () => ready;
export const onProgress = fn => { progressSubs.add(fn); return () => progressSubs.delete(fn); };

// Whether the model files are already in the browser cache (no download needed).
export async function cached() {
  try { const c = await caches.open('transformers-cache'); const keys = await c.keys(); return keys.some(k => k.url.includes(MODEL.id) && k.url.includes('decoder')); } catch { return false; }
}

function spawn() {
  if (worker) return worker;
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data: m }) => {
    if (m.type === 'progress') {
      if (m.p.file && m.p.total) files.set(m.p.file, { loaded: m.p.loaded || 0, total: m.p.total });
      let l = 0, t = 0; for (const f of files.values()) { l += f.loaded; t += f.total; }
      progressSubs.forEach(f => f({ loaded: l, total: t, status: m.p.status }));
    } else if (m.type === 'ready') { ready = true; waits.get('load')?.res(); waits.delete('load'); }
    else if (m.type === 'result') { waits.get(m.id)?.res(m.text); waits.delete(m.id); }
    else if (m.type === 'error') {
      const w = waits.get(m.id ?? 'load'); w?.rej(new Error(m.error)); waits.delete(m.id ?? 'load');
      if (m.id == null) { loadP = null; }
    }
  };
  worker.onerror = e => { const w = waits.get('load'); w?.rej(new Error(e.message || 'worker failed')); waits.delete('load'); loadP = null; };
  return worker;
}

export function load() {
  if (ready) return Promise.resolve();
  loadP ??= new Promise((res, rej) => { waits.set('load', { res, rej }); spawn().postMessage({ type: 'load', model: MODEL.id, dtype: MODEL.dtype }); });
  return loadP;
}

export function transcribe(audio) {
  const id = ++seq;
  return new Promise((res, rej) => {
    waits.set(id, { res, rej });
    spawn().postMessage({ type: 'run', id, model: MODEL.id, dtype: MODEL.dtype, audio }, []);
  });
}
