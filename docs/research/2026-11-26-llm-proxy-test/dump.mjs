// LLM 대리 시험의 자료 만들기(2026-11-26): 처음 온 사람이 폰에서 보는 화면을 그림과 「화면에 보이는 글자」로 떠 둔다.
// 규칙 설명은 넣지 않는다 — 모델은 화면만 보고 규칙을 맞혀야 한다(블라인드 이해 시험).
//   dev 서버(3000): node docs/research/2026-11-26-llm-proxy-test/dump.mjs  → scenes/*.jpg · scenes/*.txt · scenes.json
// 저장은 새 프로필에서만 건드린다(이 PC 의 브라우저 저장과 무관).
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { chooseMove } from '../../../src/rules/ai.js';
import { openTrio } from '../../../src/rules/trioGame.js';

const OUT = new URL('./', import.meta.url);
const ROOT = process.env.WC_URL || 'http://localhost:3000/';
mkdirSync(new URL('./scenes/', OUT), { recursive: true });
const W = 'window.wizardChess';
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const scenes = [];

async function browser(port, fn) {
  const dir = `${process.env.TEMP}/wc-proxy-${port}`;
  try { rmSync(dir, { recursive: true, force: true }); } catch { /* */ }
  const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', [`--remote-debugging-port=${port}`, '--headless=new', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--no-first-run', '--mute-audio', '--window-size=390,844', `--user-data-dir=${dir}`, 'about:blank'], { stdio: 'ignore' });
  let wsUrl = null;
  for (let i = 0; i < 60 && !wsUrl; i++) { try { wsUrl = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page')?.webSocketDebuggerUrl; } catch { /* */ } if (!wsUrl) await sleep(400); }
  const ws = new WebSocket(wsUrl);
  let id = 0; const pending = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  await new Promise((ok) => { ws.onopen = ok; });
  const send = (method, params = {}) => new Promise((ok) => { const i = ++id; pending.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
  const until = async (expr, ms = 60000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(expr).catch(() => false)) return true; await sleep(60); } return false; };
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const press = async (x, y) => { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(160); };
  const tap = async (sq) => { const p = await ev(`${W}.debugSquareClient(${8 - Number(sq[1])}, ${sq.charCodeAt(0) - 97})`); await press(p.x, p.y); };
  /** 화면에 보이는 글자: 보이는 잎 요소를 위에서 아래로, 화면의 어느 띠(위 · 가운데 · 아래)에 있는지와 함께. */
  const seen = () => ev(`(() => { const out = []; const seenText = new Set();
    for (const el of document.querySelectorAll('body *')) {
      if (el.children.length || ['SCRIPT','STYLE','CANVAS'].includes(el.tagName)) continue;
      const t = (el.textContent || '').replace(/\\s+/g, ' ').trim(); if (!t || t.length > 140) continue;
      const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
      if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) continue;
      let hidden = false; for (let p = el; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) < 0.05) { hidden = true; break; } }
      if (hidden) continue;
      const key = t + '|' + Math.round(r.top / 8); if (seenText.has(key)) continue; seenText.add(key);
      const band = r.top < innerHeight * 0.3 ? '위' : r.top < innerHeight * 0.7 ? '가운데' : '아래';
      const tag = el.closest('button') ? '단추' : '글자';
      out.push({ y: Math.round(r.top), line: '[' + band + ' · ' + tag + '] ' + t });
    }
    return out.sort((a, b) => a.y - b.y).map((x) => x.line).join('\\n'); })()`);
  const snap = async (name, title) => {
    const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 84 });
    writeFileSync(new URL(`./scenes/${name}.jpg`, OUT), Buffer.from(s.result.data, 'base64'));
    const text = await seen();
    writeFileSync(new URL(`./scenes/${name}.txt`, OUT), `${text}\n`);
    scenes.push({ name, title, lines: text.split('\n').length });
  };
  try { await fn({ send, ev, until, tap, press, snap }); } finally { ws.close(); chrome.kill(); await sleep(500); }
}

// A) 아무 주소도 붙이지 않은 첫 접속(지금의 기본 = 왕관 계약전)
await browser(9901, async ({ send, ev, until, snap }) => {
  await send('Page.navigate', { url: ROOT });
  await until(`${W}?.isStarted?.() === true`, 120000);
  await sleep(3500);
  await snap('a1-first-visit-4s', '첫 접속, 판이 뜬 지 약 4초');
  await sleep(6000);
  await snap('a2-first-visit-10s', '첫 접속, 약 10초(아무것도 누르지 않았다)');
  await ev(`${W}.pullLever?.()`);
  await sleep(7000);
  await snap('a3-first-visit-after-lever', '첫 접속, 화면의 레버를 당긴 뒤 약 7초');
  await sleep(9000);
  await snap('a4-first-visit-later', '첫 접속, 그 뒤 약 9초');
});
// B) 보통 체스
await browser(9902, async ({ send, until, snap }) => {
  await send('Page.navigate', { url: `${ROOT}?lab=classic` });
  await until(`${W}?.isStarted?.() === true && !${W}.debugBusy()`, 120000);
  await sleep(4000);
  await snap('b1-classic-start', '둘째 방식, 판이 뜬 지 약 4초');
});
// C) 3대 3
await browser(9903, async ({ send, ev, until, tap, snap }) => {
  await send('Page.navigate', { url: `${ROOT}?lab=trio` });
  await until(`${W}?.isStarted?.() === true && ${W}.debugTrio().screen?.intro === true`, 120000);
  await sleep(1500);
  await snap('c1-third-intro', '셋째 방식, 열자마자 약 1.5초');
  await until(`!${W}.debugTrio().screen.intro && !${W}.debugBusy()`, 15000);
  await sleep(700);
  await snap('c2-third-board', '셋째 방식, 판이 보인 직후');
  // 첫 잡기가 날 때까지 둔다(내 수는 AI 가 고른다)
  const goals = (cap) => ({ goals: [{ type: '*', count: 1 }, { type: '*', count: 1 }], need: 2, counts: { w: [cap.w > 0 ? 1 : 0, cap.w > 1 ? 1 : 0], b: [cap.b > 0 ? 1 : 0, cap.b > 1 ? 1 : 0] } });
  for (let i = 0; i < 20; i++) {
    await until(`${W}.debugTrio().state !== 'playing' || (${W}.debugTrio().fen.split(' ')[1] === 'w' && !${W}.debugBusy()) || ${W}.debugTrio().screen?.flashing > 0`, 60000);
    const s = await ev(`${W}.debugTrio()`);
    if (s.screen?.flashing > 0 || s.captures.w + s.captures.b > 0) { await sleep(500); await snap('c3-third-after-capture', '셋째 방식, 말 하나가 잡힌 직후'); break; }
    if (s.state !== 'playing') break;
    const g = openTrio(s.fen);
    const m = chooseMove(s.fen, { level: 'normal', contract: goals(s.captures) });
    if (!m || g.turn() !== 'w') break;
    await tap(m.from); await tap(m.to);
    await until(`${W}.debugTrio().plies > ${s.plies} || ${W}.debugTrio().state !== 'playing'`, 20000);
  }
});
writeFileSync(new URL('./scenes.json', OUT), `${JSON.stringify(scenes, null, 1)}\n`);
console.log(JSON.stringify(scenes));
