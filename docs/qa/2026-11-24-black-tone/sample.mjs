// 흑 진영 색 견본(2026-11-24, 사용자 「흑 색깔이 어두운 보라색이라 안 예쁘다 — 샘플 하나 만들어 봐」).
// 같은 판(보통 체스 첫 국면, 데스크 1280×800)에서 흑 말의 몸 색조와 테두리 빛만 바꿔 흑 진영 쪽을 잘라 찍고, 한 장으로 묶는다.
// dev 서버(3000): node docs/qa/2026-11-24-black-tone/sample.mjs  → sample.jpg · 후보별 tone-*.jpg
// 게임은 바꾸지 않는다(시험 API setSideTone 만 쓴다). 저장은 건드리지 않는다.
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs';

const OUT = new URL('./', import.meta.url);
const BASE = (process.env.WC_URL || 'http://localhost:3000/') + '?lab=classic';
const W = 'window.wizardChess';
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
// [이름, 한 줄 설명, 몸 색조, 테두리 빛] — 몸 색조는 텍스처 색에 곱한다(1 = 그대로). 백은 [1.02, 0.95, 0.87] · 테두리 [0.78, 0.49, 0.22].
// 0번은 비교용: 흑 말에 백과 같은 몸 색 · 테두리를 입힌 것. 후보마다 이것과의 차이를 잰다(「백이랑 비슷하지 않나」 — 사용자 11-24).
export const PALETTES = [
  ['비교 · 백과 같은 색', '흑 말에 백의 색을 입힘', [1.02, 0.95, 0.87], [0.78, 0.49, 0.22]],
  ['지금 · 남보라', '11-19 에 정한 색', [0.53, 0.51, 0.8], [0.67, 0.53, 0.95]],
  // 2판(11-24): 1판 후보 다섯은 모두 백과 차이 28~30 · 밝기 111~115 로 지금 색과 다를 게 없었다(사용자 「먹빛 금테는 백이랑 비슷하지 않나」 — 맞았다:
  // 몸을 회색으로 조금 누르고 테두리는 백과 같은 금빛이었다). 그래서 더 어둡고 색이 분명한 쪽으로 다시 골랐다.
  ['밤하늘', '짙은 남색 · 하늘빛 테두리', [0.32, 0.4, 0.66], [0.45, 0.85, 1.0]],
  ['다크 초콜릿', '짙은 갈색 · 주황 테두리', [0.5, 0.33, 0.25], [1.0, 0.6, 0.28]],
  ['흑요석', '거의 검정 · 은빛 테두리', [0.3, 0.3, 0.35], [0.85, 0.92, 1.0]],
  ['자정 청록', '짙은 청록 · 민트 테두리', [0.24, 0.48, 0.52], [0.4, 1.0, 0.88]],
  ['와인', '짙은 자주 · 장밋빛 테두리', [0.56, 0.26, 0.36], [1.0, 0.45, 0.62]]
];

const dir = `${process.env.TEMP}/wc-black-tone`;
try { rmSync(dir, { recursive: true, force: true }); } catch { /* */ }
const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--remote-debugging-port=9870', '--headless=new',
  '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-first-run', '--mute-audio', '--window-size=1280,800', `--user-data-dir=${dir}`, 'about:blank'], { stdio: 'ignore' });
let wsUrl = null;
for (let i = 0; i < 60 && !wsUrl; i++) {
  try { wsUrl = (await (await fetch('http://127.0.0.1:9870/json/list')).json()).find((t) => t.type === 'page')?.webSocketDebuggerUrl; } catch { /* */ }
  if (!wsUrl) await sleep(500);
}
const ws = new WebSocket(wsUrl);
let id = 0; const pending = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
await new Promise((ok) => { ws.onopen = ok; });
const send = (method, params = {}) => new Promise((ok) => { const i = ++id; pending.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
const until = async (expr, ms = 60000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(expr).catch(() => false)) return true; await sleep(60); } return false; };
await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 2, mobile: false });
await send('Page.navigate', { url: BASE });
await sleep(800);
const saved = await ev(`localStorage.getItem('wildcrown.resume.v1')`);
await ev(`(() => { localStorage.removeItem('wildcrown.resume.v1'); return 1; })()`);
await send('Page.navigate', { url: BASE });
await until(`${W}?.isStarted?.() === true && !${W}.debugBusy()`, 120000);
await sleep(3500);   // 말이 다 내려앉고 화면이 가라앉는다
await ev(`document.body.classList.add('cinematic-ui-hidden')`);   // 위쪽 단추를 숨겨 판만 보이게
// 흑 진영(위쪽 두 줄)이 들어오는 상자: a8 · h8 · a7 · h7 칸의 화면 자리에서
const box = await ev(`(() => { const W = window.wizardChess; const pts = [[0,2],[0,5],[1,2],[1,5]].map(([r,c]) => W.debugSquareClient(r, c));
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y); return { x: Math.min(...xs), X: Math.max(...xs), y: Math.min(...ys), Y: Math.max(...ys) }; })()`);
const clip = { x: Math.max(0, box.x - 60), y: Math.max(0, box.y - 120), width: Math.min(1280, box.X - box.x + 120), height: Math.min(800, box.Y - box.y + 150), scale: 2 };
// 백 진영도 한 장(견줄 수 있게)
const shots = [];
for (const [name, note, tone, rim] of PALETTES) {
  await ev(`${W}.setSideTone('b', ${JSON.stringify(tone)}, ${JSON.stringify(rim)})`);
  await sleep(500);
  const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 90, clip });
  const file = `tone-${shots.length}.jpg`;
  writeFileSync(new URL(`./${file}`, OUT), Buffer.from(s.result.data, 'base64'));
  shots.push({ name, note, tone, rim, file, data: s.result.data });
}
await ev(`${W}.setSideTone('b', ${JSON.stringify(PALETTES[1][2])}, ${JSON.stringify(PALETTES[1][3])})`);
// 0번(백과 같은 색)과의 차이: 같은 자리 픽셀의 RGB 절댓값 평균(0~255) · 밝기 평균. 배경도 같은 자리라 차이는 말에서만 난다 — 말이 차지하는 칸만 센다(차이가 6 넘는 픽셀).
await send('Page.navigate', { url: 'about:blank' });
await sleep(300);
const metrics = await ev(`(async () => {
  const load = (b) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = 'data:image/jpeg;base64,' + b; });
  const imgs = await Promise.all(${JSON.stringify(shots.map((x) => x.data))}.map(load));
  const px = (img) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
  const all = imgs.map(px);
  const base = all[0];
  // 말 자리: 어느 후보에서든 0번과 차이가 나는 픽셀
  const mask = new Uint8Array(base.length / 4);
  for (const d of all.slice(1)) for (let i = 0; i < mask.length; i++) { const k = i * 4; if (Math.abs(d[k] - base[k]) + Math.abs(d[k + 1] - base[k + 1]) + Math.abs(d[k + 2] - base[k + 2]) > 18) mask[i] = 1; }
  let n = 0; for (const m of mask) n += m;
  return all.map((d) => { let diff = 0, luma = 0; for (let i = 0; i < mask.length; i++) if (mask[i]) { const k = i * 4; diff += (Math.abs(d[k] - base[k]) + Math.abs(d[k + 1] - base[k + 1]) + Math.abs(d[k + 2] - base[k + 2])) / 3; luma += 0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2]; }
    return { diff: Math.round(diff / n), luma: Math.round(luma / n) }; });
})()`);
shots.forEach((x, i) => { x.diff = metrics[i].diff; x.luma = metrics[i].luma; });
// 한 장으로 묶기: 같은 브라우저에서 빈 페이지에 그려 찍는다
const cards = shots.map((s, i) => `<figure><img src="data:image/jpeg;base64,${s.data}"><figcaption><b>${i}. ${s.name}</b><span>${s.note} · ${i ? `백과 차이 <em>${s.diff}</em>` : '기준'} · 밝기 ${s.luma}</span></figcaption></figure>`).join('');
const html = `<!doctype html><meta charset="utf-8"><style>
 body{margin:0;padding:18px;background:#16282b;font-family:'Malgun Gothic',system-ui,sans-serif;color:#fff2d7}
 h1{margin:0 0 4px;font-size:22px} p{margin:0 0 14px;font-size:13px;opacity:.8}
 .grid{display:grid;grid-template-columns:repeat(2,1fr);gap:14px}
 figure{margin:0;background:#0e1d1f;border:2px solid #ac8050;border-radius:14px;overflow:hidden}
 figure:first-child{border-color:#ddd;border-style:dashed}
 img{display:block;width:100%} figcaption{display:flex;justify-content:space-between;gap:8px;padding:8px 12px;font-size:15px}
 figcaption span{font-size:12px;opacity:.8;align-self:center} em{font-style:normal;color:#ffd24a;font-weight:900}
</style><h1>흑 진영 색 견본</h1><p>같은 판 · 같은 카메라 · 흑 말의 몸 색조와 테두리 빛만 바꿨다. 받침(분홍 고리)은 그대로. 「백과 차이」= 0번(흑 말에 백의 색을 입힘)과 말 픽셀의 RGB 차이 평균(0~255, 클수록 백과 다르다).</p><div class="grid">${cards}</div>`;
writeFileSync(new URL('./sample.html', OUT), html);
await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'about:blank' });
await sleep(300);
await ev(`(() => { document.open(); document.write(${JSON.stringify(html)}); document.close(); return 1; })()`);
await sleep(800);
const h = await ev(`document.documentElement.scrollHeight`);
const sheet = await send('Page.captureScreenshot', { format: 'jpeg', quality: 90, clip: { x: 0, y: 0, width: 1400, height: h, scale: 1 }, captureBeyondViewport: true });
writeFileSync(new URL('./sample.jpg', OUT), Buffer.from(sheet.result.data, 'base64'));
rmSync(new URL('./sample.html', OUT));
// 저장을 시험 전으로
await send('Page.navigate', { url: BASE });
await sleep(800);
await ev(saved ? `(() => { localStorage.setItem('wildcrown.resume.v1', ${JSON.stringify(saved)}); return 1; })()` : `1`);
ws.close(); chrome.kill();
console.log(JSON.stringify({ clip, sheetHeight: h, metrics: shots.map((s) => ({ name: s.name, diff: s.diff, luma: s.luma })) }));
