// Real-browser end-to-end test of the recitation page: Chromium plays a real
// recitation (EveryAyah, Alafasy) into the page as its microphone; the page
// downloads the Quran model, segments, recognizes and judges exactly as it
// would for a user. No mocks.
import { chromium, devices } from 'playwright';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';

const pad = n => String(n).padStart(3, '0');
fs.mkdirSync('audio', { recursive: true }); fs.mkdirSync('out', { recursive: true });
async function wav(name, list, reciter = 'Alafasy_128kbps') {
  const files = [];
  for (const [s, a] of list) {
    const f = `audio/${reciter}_${pad(s)}${pad(a)}.mp3`;
    if (!fs.existsSync(f)) fs.writeFileSync(f, Buffer.from(await (await fetch(`https://everyayah.com/data/${reciter}/${pad(s)}${pad(a)}.mp3`)).arrayBuffer()));
    files.push(f);
  }
  // 1.5 s of silence first (lets the page start), ayahs back to back, 3 s of silence at the end
  const inputs = files.flatMap(f => ['-i', f]);
  const norm = files.map((_, i) => `[${i}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=mono[a${i}]`).join(';');
  const filt = `${norm};anullsrc=r=48000:cl=mono:d=1.5,aformat=sample_fmts=fltp[s0];anullsrc=r=48000:cl=mono:d=3,aformat=sample_fmts=fltp[s1];[s0]${files.map((_, i) => `[a${i}]`).join('')}[s1]concat=n=${files.length + 2}:v=0:a=1[o]`;
  execFileSync('ffmpeg', ['-y', '-v', 'error', ...inputs, '-filter_complex', filt, '-map', '[o]', '-ar', '48000', '-ac', '1', `audio/${name}.wav`]);
  const dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', `audio/${name}.wav`]).toString());
  return { file: `audio/${name}.wav`, dur };
}

const srv = spawn('python3', ['-m', 'http.server', '8080', '-d', '../..'], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 1500));
const results = [];

async function run(name, list, surah, from, to, viewport) {
  const { file, dur } = await wav(name, list);
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${process.cwd()}/${file}%noloop`, '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ ...(viewport || { viewport: { width: 1280, height: 900 } }), permissions: ['microphone'] });
  const page = await ctx.newPage();
  const logs = []; page.on('console', m => logs.push(m.type() + ': ' + m.text())); page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  await page.goto('http://localhost:8080/#recite');
  await page.waitForSelector('#words .w');
  await page.selectOption('#ss', String(surah)); await page.waitForTimeout(1500);
  await page.selectOption('#fa', String(from)); await page.waitForTimeout(300);
  await page.selectOption('#ta', String(to)); await page.waitForTimeout(300);
  // warm the model first (download), as a returning user would have it cached
  const t0 = Date.now();
  await page.evaluate(async () => { const e = await import('/js/asr/engine.js'); await e.load(); });
  const loadSec = (Date.now() - t0) / 1000;
  await page.reload(); await page.waitForSelector('#words .w');
  await page.selectOption('#ss', String(surah)); await page.waitForTimeout(1500);
  await page.selectOption('#fa', String(from)); await page.waitForTimeout(300);
  await page.selectOption('#ta', String(to)); await page.waitForTimeout(300);
  const t1 = Date.now();
  await page.click('#mic');        // the fake microphone starts playing the file now
  await page.waitForTimeout((dur + 1) * 1000);
  const liveStates = await page.$$eval('#words .w', els => els.map(e => e.className));
  await page.click('#mic');
  await page.waitForSelector('.score', { timeout: 300000 });
  const totalSec = (Date.now() - t1) / 1000;
  const states = await page.$$eval('#words .w', els => els.map(e => ({ w: e.textContent, c: e.className.replace('w ', '') })));
  const score = await page.textContent('.score');
  const diag = await page.evaluate(() => window.__lastRecite);
  await page.screenshot({ path: `out/${name}.png`, fullPage: true });
  results.push({ name, surah, from, to, audioSec: +dur.toFixed(1), modelLoadSec: +loadSec.toFixed(1), stopToResultSec: +(totalSec - dur - 1).toFixed(1), score, liveOkBeforeStop: liveStates.filter(c => c.includes('ok')).length, states, diag, errors: logs.filter(l => /error/i.test(l)).slice(0, 10) });
  await browser.close();
}

await run('browser-ikhlas-correct', [[112, 1], [112, 2], [112, 3], [112, 4]], 112, 1, 4);
await run('browser-naba-correct', [[78, 1], [78, 2], [78, 3], [78, 4], [78, 5], [78, 6]], 78, 1, 6);
await run('browser-ikhlas-skip3', [[112, 1], [112, 2], [112, 4]], 112, 1, 4);
await run('browser-mobile-fatiha', [[1, 1], [1, 2], [1, 3], [1, 4], [1, 5], [1, 6], [1, 7]], 1, 1, 7, devices['Pixel 7']);
fs.writeFileSync('out/browser-e2e.json', JSON.stringify(results, null, 1));
for (const r of results) console.log(r.name, r.score, 'load', r.modelLoadSec, 's; result after stop', r.stopToResultSec, 's;', r.states.map(s => s.c).join(','), r.errors.join(' | '));
srv.kill();
