// 흑요석을 넣은 뒤(2026-11-24) 판 전체를 데스크 · 폰으로 찍는다. 보통 체스 첫 국면과 3대 3 판.
// dev 서버(3000): node docs/qa/2026-11-24-black-tone/after.mjs → after-*.jpg. 저장은 시험 전으로 되돌린다.
import { spawn } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';

const OUT = new URL('./', import.meta.url);
const ROOT = process.env.WC_URL || 'http://localhost:3000/';
const W = 'window.wizardChess';
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const out = [];
for (const [port, name, w, h, touch] of [[9880, 'desk', 1280, 800, false], [9881, 'phone', 390, 844, true]]) {
  const dir = `${process.env.TEMP}/wc-black-after-${name}`;
  try { rmSync(dir, { recursive: true, force: true }); } catch { /* */ }
  const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', [`--remote-debugging-port=${port}`, '--headless=new',
    '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-first-run', '--mute-audio', `--window-size=${w},${h}`, `--user-data-dir=${dir}`, 'about:blank'], { stdio: 'ignore' });
  let wsUrl = null;
  for (let i = 0; i < 60 && !wsUrl; i++) {
    try { wsUrl = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page')?.webSocketDebuggerUrl; } catch { /* */ }
    if (!wsUrl) await sleep(500);
  }
  const ws = new WebSocket(wsUrl);
  let id = 0; const pending = new Map(); const errors = [];
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description?.slice(0, 160)); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  await new Promise((ok) => { ws.onopen = ok; });
  const send = (method, params = {}) => new Promise((ok) => { const i = ++id; pending.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
  const until = async (expr, ms = 60000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(expr).catch(() => false)) return true; await sleep(60); } return false; };
  const shot = async (file) => { const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); writeFileSync(new URL(`./${file}`, OUT), Buffer.from(s.result.data, 'base64')); out.push(file); };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: touch ? 2 : 1, mobile: touch });
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.navigate', { url: `${ROOT}?lab=classic` });
  await sleep(800);
  const saved = await ev(`localStorage.getItem('wildcrown.resume.v1')`);
  await ev(`(() => { localStorage.removeItem('wildcrown.resume.v1'); return 1; })()`);
  for (const lab of ['classic', 'trio']) {
    await send('Page.navigate', { url: `${ROOT}?lab=${lab}` });
    await until(`${W}?.isStarted?.() === true && !${W}.debugBusy() && (${lab === 'trio'} ? !${W}.debugTrio().screen?.intro : true)`, 120000);
    await sleep(3200);
    const tone = await ev(`${W}.setSideTone('b')`);
    await shot(`after-${name}-${lab}.jpg`);
    out.push({ lab, name, tone });
  }
  await ev(saved ? `(() => { localStorage.setItem('wildcrown.resume.v1', ${JSON.stringify(saved)}); return 1; })()` : `(() => { localStorage.removeItem('wildcrown.resume.v1'); localStorage.removeItem('wildcrown.trio.v1'); return 1; })()`);
  out.push({ name, errors });
  ws.close(); chrome.kill();
  await sleep(500);
}
console.log(JSON.stringify(out));
