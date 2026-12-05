// Speech-recognition worker: runs Tarteel's Quran-tuned Whisper (whisper-base-ar-quran,
// Apache-2.0, ONNX export "iqbalaesthetic/Basira") fully on the device with
// transformers.js. Audio never leaves the browser.
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';

env.allowLocalModels = false;
let asr = null, loading = null, opts = {};

async function load(model, dtype) {
  if (asr) return;
  loading ??= pipeline('automatic-speech-recognition', model, {
    dtype, device: 'wasm',
    progress_callback: p => postMessage({ type: 'progress', p: { status: p.status, file: p.file, loaded: p.loaded, total: p.total, progress: p.progress } })
  }).then(p => { asr = p; });
  await loading;
}

onmessage = async ({ data: m }) => {
  try {
    if (m.type === 'load') { await load(m.model, m.dtype); postMessage({ type: 'ready' }); return; }
    if (m.type === 'run') {
      await load(m.model, m.dtype);
      const t0 = performance.now();
      let out;
      try { out = await asr(m.audio, opts); }
      catch (e) { if (opts.language) { opts = {}; out = await asr(m.audio, opts); } else throw e; }
      postMessage({ type: 'result', id: m.id, text: (out.text || '').trim(), ms: performance.now() - t0 });
    }
  } catch (e) {
    postMessage({ type: 'error', id: m.id, error: String(e?.message || e) });
  }
};
