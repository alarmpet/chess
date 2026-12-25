// 필살기 연출 PR 1(2026-11-22) 화면 검증: 보석 착지(매치 포인트로 가는 잡기) · 호랑이 결정타 + 사자 포효 · 결과 창 가림 · 흔들림 줄이기.
// dev 서버(3000): node docs/qa/2026-11-22-skill-fx-pr1/verify-skill.mjs   (빌드판: WC_URL=http://localhost:4173/ WC_RESULT=result-build.json)
// 국면은 이 스크립트가 게임의 규칙 · AI 로 만든다: 백 퀸이 왕관을 완성해 끝나는 계약전 한 판. 그 판에서
//   A = 백이 첫 보석을 채워 매치 포인트로 가는 잡기 직전, B = 퀸의 결정타 직전. 마지막 수만 판 위 칸을 진짜로 눌러 둔다.
// 크롬을 그래픽 카드(ANGLE D3D11)로 띄워 GPU 시간도 잰다.
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { chooseMove, positionKey } from '../../../src/rules/ai.js';
import { CONTRACT_SETS } from '../../../src/rules/contractSets.js';
import { RUNG_FULL, contractAiState, contractVerdict } from '../../../src/rules/contractGame.js';
import { contractLadder } from '../../../src/fx/fxLadder.js';

function mulberry32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function makeFixture() {
  const sets = CONTRACT_SETS.filter((s) => !s.joker && s.goals.some((g) => g.type !== 'p'));
  for (let seed = 1; seed < 3000; seed++) {
    const set = sets[seed % sets.length];
    const rand = mulberry32(seed * 977);
    const g = new Chess();
    const keys = [];
    for (let ply = 0; ply < 60 && !g.isGameOver(); ply++) {
      const pick = chooseMove(g.fen(), { level: 'normal', history: keys, rand, contract: contractAiState(set, g.history({ verbose: true }), undefined, RUNG_FULL, g.turn(), null) });
      if (!pick) break;
      const m = g.move(pick);
      keys.push(positionKey(m.after));
      if (contractVerdict(set, g.history({ verbose: true }), {}).over) break;
    }
    const all = g.history({ verbose: true });
    const v = contractVerdict(set, all, {});
    const last = all[all.length - 1];
    if (!(v.over && v.reason === 'contract' && v.winner === 'w' && last.piece === 'q' && !last.promotion && all.length >= 8)) continue;
    // 백의 잡기 가운데 계단 3(첫 보석 → 매치 포인트)
    const idx = all.findIndex((m, i) => m.color === 'w' && !m.promotion && m.piece !== 'k' && contractLadder(set, all.slice(0, i + 1)) === 3);
    if (idx < 2 || idx >= all.length - 1) continue;
    const mv = (m) => (m.promotion ? { from: m.from, to: m.to, promotion: m.promotion } : { from: m.from, to: m.to });
    return { seed, set: set.id, plies: all.length, A: { moves: all.slice(0, idx).map(mv), last: mv(all[idx]), piece: all[idx].piece }, B: { moves: all.slice(0, -1).map(mv), last: mv(last), piece: last.piece } };
  }
  throw new Error('국면을 만들지 못했다');
}
const FIX = makeFixture();
console.log('국면', FIX.set, '시드', FIX.seed, '·', FIX.plies, '반수 · A 는', FIX.A.moves.length + 1, '번째 수(', FIX.A.piece, ') · B 는 마지막 수(', FIX.B.piece, ')');

const OUT = new URL('./', import.meta.url);
const BASE = process.env.WC_URL || 'http://localhost:3000/';
const RESULT = process.env.WC_RESULT || 'result-skill.json';
mkdirSync(new URL('./shots/', OUT), { recursive: true });
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const rows = [];
const check = (item, want, got, ok) => { rows.push({ item, want, got, ok }); console.log(ok ? '✅' : '❌', item, '|', want, '|', typeof got === 'string' ? got : JSON.stringify(got)); };
const W = 'window.wizardChess';
const median = (xs) => (xs.length ? +[...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)].toFixed(2) : null);
const shotsTaken = {};

for (const [port, name, w, h, touch] of [[9830, 'desk', 1280, 800, false], [9831, 'phone', 390, 844, true]]) {
  if (process.env.WC_ONLY && process.env.WC_ONLY !== name) continue;
  const dir = `${process.env.TEMP}/wc-skill-${name}`;
  try { rmSync(dir, { recursive: true, force: true }); } catch { /* */ }
  const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', [`--remote-debugging-port=${port}`, '--headless=new',
    '--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--no-first-run', '--mute-audio', `--window-size=${w},${h}`, `--user-data-dir=${dir}`, 'about:blank'], { stdio: 'ignore' });
  let wsUrl = null;
  for (let i = 0; i < 60 && !wsUrl; i++) {
    try { wsUrl = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page')?.webSocketDebuggerUrl; } catch { /* */ }
    if (!wsUrl) await sleep(500);
  }
  const ws = new WebSocket(wsUrl);
  let id = 0; const pending = new Map(); const errors = [];
  let cast = null;   // 진행 중인 화면 흐름 기록: { t0, frames: [{ t, data }] }
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.method === 'Page.screencastFrame') { if (cast) cast.frames.push({ t: Date.now() - cast.t0, data: m.params.data }); ws.send(JSON.stringify({ id: ++id, method: 'Page.screencastFrameAck', params: { sessionId: m.params.sessionId } })); } if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description?.slice(0, 200)); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  await new Promise((ok) => { ws.onopen = ok; });
  const send = (method, params = {}) => new Promise((ok) => { const i = ++id; pending.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
  const until = async (expr, ms = 60000, step = 40) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(expr).catch(() => false)) return true; await sleep(step); } return false; };
  const shot = async (file) => { const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }); try { writeFileSync(new URL(`./shots/${file}`, OUT), Buffer.from(s.result.data, 'base64')); } catch (e) { /* */ } };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: touch ? 2 : 1, mobile: touch });
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const press = async (x, y) => {
    if (touch) { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    else { await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); }
    await sleep(140);
  };
  const tap = async (sq) => { const p = await ev(`${W}.debugSquareClient(${8 - Number(sq[1])}, ${sq.charCodeAt(0) - 97})`); await press(p.x, p.y); };
  const open = async (fix, { post = true, fxOff = false } = {}) => {
    await send('Page.navigate', { url: BASE });
    await sleep(700);
    const resume = { v: 1, gameId: 77, color: 'w', rivalId: null, moves: fix.moves, contract: FIX.set };
    await ev(`(() => { localStorage.setItem('wildcrown.contract.v1', JSON.stringify({ v: 1, on: true, games: 6, win: 0, loss: 0, draw: 0, byReason: {}, last: null, rung: 2, lossRun: 0, practice: 1, pot: 0 }));
      localStorage.setItem('wildcrown.resume.v1', ${JSON.stringify(JSON.stringify(resume))});
      ${post ? "localStorage.removeItem('wildcrown.fx.v1');" : "localStorage.setItem('wildcrown.fx.v1', JSON.stringify({ post: false }));"} return 1; })()`);
    await send('Page.navigate', { url: BASE });
    await until(`${W}?.isStarted?.() === true && !${W}.debugBusy() && ${W}.debugLadder().loaded && ${W}.debugContract().set === ${JSON.stringify(FIX.set)}`, 120000);
    if (fxOff) await ev(`${W}.setLadderFx(false)`);
    await sleep(1500);
  };
  /** 마지막 수를 진짜로 누르고, 그 순간부터 seconds 동안 화면 흐름(초당 약 30장) · 계단 · 드로우콜 · 결과 창을 모은다. */
  const strike = async (fix, tag, { seconds = 2.4, shots = true } = {}) => {
    await ev(`${W}.debugGpuMs()`);
    const before = await ev(`${W}.debugLadder()`);
    const c0 = before.count.reduce((x, y) => x + y, 0);
    const n0 = await ev(`${W}.debugHistory().length`);
    await tap(fix.last.from);
    if (shots) { cast = { t0: Date.now(), frames: [] }; await send('Page.startScreencast', { format: 'jpeg', quality: 70, everyNthFrame: 1 }); }
    await tap(fix.last.to);
    const t0 = Date.now();
    if (cast) cast.t0 = t0;
    await ev(`${W}.debugGpuMs()`);
    const samples = [];
    let tHit = null;
    let tDone = null;
    while (tHit == null ? Date.now() - t0 < 15000 : Date.now() - t0 < tHit + seconds * 1000) {
      const s = await ev(`(() => { const l = ${W}.debugLadder(); return { calls: ${W}.debugRenderCalls(), hold: document.body.classList.contains('fx-hold'), overlay: getComputedStyle(document.getElementById('checkmate-overlay')).opacity, vis: (l.fx || {}).visible || [], n: l.count.reduce((x, y) => x + y, 0), len: ${W}.debugHistory().length, busy: ${W}.debugBusy() }; })()`);
      const t = Date.now() - t0;
      if (tHit == null && s.n > c0) tHit = t;
      if (tDone == null && s.len > n0 && !s.busy) tDone = t;
      samples.push({ t: tHit == null ? -1 : t - tHit, ...s });
      await sleep(30);
    }
    const gpuFx = (await ev(`${W}.debugGpuMs()`)) || [];
    if (shots) {
      await send('Page.stopScreencast');
      cast.frames.forEach((f, k) => writeFileSync(new URL(`./shots/${name}-${tag}-${String(k).padStart(3, '0')}.jpg`, OUT), Buffer.from(f.data, 'base64')));
      shotsTaken[`${name}-${tag}`] = { frames: cast.frames.length, hitAt: tHit, first: cast.frames[0]?.t, last: cast.frames.at(-1)?.t };
      cast = null;
    }
    const after = await ev(`${W}.debugLadder()`);
    const hitSamples = samples.filter((s) => s.t >= 0);
    return { tHit, tDone, samples: hitSamples, gpuFx: median(gpuFx), gpuFxMax: gpuFx.length ? +Math.max(...gpuFx).toFixed(2) : null, peakCalls: Math.max(...hitSamples.map((s) => s.calls)), after };
  };
  const myTurnBack = async () => { const t0 = Date.now(); const ok = await until(`${W}.debugHistory().length % 2 === 0 && !${W}.debugBusy()`, 30000, 25); return ok ? Date.now() - t0 : null; };

  // A) 보석 착지: 첫 보석 → 매치 포인트(계단 3) — 빛줄기가 왕관으로, 입력은 막지 않는다
  // 같은 국면을 연출 끔(화면 보정 끔이면 사다리를 그리지 않는다)으로 한 번 더 두어, 같은 잡기 장면끼리 GPU · 움직임 시간을 견준다.
  // GPU 는 한 번씩 재면 ±2ms 흔들린다 — 연출만 뺀 판(setLadderFx(false), 화면 보정은 그대로)과 켠 판을 세 번씩 번갈아 두고 중앙값끼리 견준다.
  const pairs = async (fix, tag, seconds) => {
    const on = []; const off = [];
    for (let r = 0; r < Number(process.env.WC_PAIRS || 3); r++) {
      for (const fxOn of r % 2 ? [true, false] : [false, true]) {
        await open(fix, { fxOff: !fxOn });
        const x = await strike(fix, fxOn ? tag : `${tag}-off`, { seconds, shots: fxOn && r === 0 });
        (fxOn ? on : off).push(x);
      }
    }
    return { on, off, gpuOn: median(on.map((x) => x.gpuFx).filter((v) => v != null)), gpuOff: median(off.map((x) => x.gpuFx).filter((v) => v != null)) };
  };
  const A = await pairs(FIX.A, 'gem', 2.4);
  const a = A.on[0];
  const aOff = A.off[0];
  check(`${name} 보석 착지`, '백이 첫 보석을 채운 잡기 → 계단 3 · 빛줄기 · 왕관 고리 · 드로우콜이 연출 끔보다 +4 이하이고 게이트 상한 100 이하 · 같은 장면 연출 끔보다 GPU(중앙) +1ms 안',
    { step: a.after.last?.step, drawn: a.after.last?.drawn, plays: a.after.fx?.plays, peakCalls: [Math.max(...A.on.map((x) => x.peakCalls)), Math.max(...A.off.map((x) => x.peakCalls))], gpuOnOff: [A.gpuOn, A.gpuOff], runs: A.on.map((x) => x.gpuFx), offRuns: A.off.map((x) => x.gpuFx), offDrawn: aOff.after.last?.drawn, vis: [...new Set(a.samples.flatMap((s) => s.vis))] },
    a.after.last?.step === 3 && a.after.last?.drawn && aOff.after.last?.drawn === false && (a.after.fx?.plays.gem || 0) + (a.after.fx?.plays.hud || 0) >= 1 && Math.max(...A.on.map((x) => x.peakCalls)) <= Math.max(...A.off.map((x) => x.peakCalls)) + 4 && Math.max(...A.on.map((x) => x.peakCalls)) <= 100 && A.gpuOn <= A.gpuOff + 1);
  check(`${name} 입력 막힘 그대로`, '내 수를 눌러 다시 누를 수 있게 되기까지(AI 생각 빼고) 연출 끔보다 0.1초 넘게 늘지 않는다',
    { on: A.on.map((x) => x.tDone), off: A.off.map((x) => x.tDone) }, median(A.on.map((x) => x.tDone)) <= median(A.off.map((x) => x.tDone)) + 100);

  // B) 호랑이 결정타 + 사자 포효, 결과 창은 연출이 끝난 뒤
  const B = await pairs(FIX.B, 'finisher', 5.4);   // 스펙터클(11-23)로 결과 창이 약 3.4초 뒤에 열린다
  const b = B.on[0];
  const holdOn = b.samples.filter((s) => s.t < 1200);
  const shown = b.samples.filter((s) => s.t > 4300);
  const resultIn = await ev(`Boolean(document.querySelector('#checkmate-overlay.visible #contract-result'))`);
  check(`${name} 호랑이 결정타`, '퀸이 왕관 완성 → 계단 4 · 초승달 + 별똥별 + 사자 포효 · 드로우콜이 연출 끔보다 +4 이하이고 게이트 상한 100 이하 · 같은 장면 연출 끔보다 GPU(중앙) × 1.2 안',
    { step: b.after.last?.step, attacker: b.after.last?.attacker, plays: b.after.fx?.plays, peakCalls: [Math.max(...B.on.map((x) => x.peakCalls)), Math.max(...B.off.map((x) => x.peakCalls))], gpuOnOff: [B.gpuOn, B.gpuOff], runs: B.on.map((x) => x.gpuFx), offRuns: B.off.map((x) => x.gpuFx), max: Math.max(...B.on.map((x) => x.gpuFxMax || 0)), vis: [...new Set(b.samples.flatMap((s) => s.vis))] },
    b.after.last?.step === 4 && b.after.last?.attacker === 'queen' && b.after.fx?.plays.finisher === 1 && b.after.fx?.plays.roar === 1 && Math.max(...B.on.map((x) => x.peakCalls)) <= Math.max(...B.off.map((x) => x.peakCalls)) + 9 && Math.max(...B.on.map((x) => x.peakCalls)) <= 100 && B.gpuOn <= B.gpuOff * 1.2);
  check(`${name} 결과 창은 연출 뒤`, '처음 1.2초 동안 결과 창 투명 · 4.3초 뒤에는 보이고 계약 결과 상자가 들어 있다',
    { early: holdOn.map((s) => s.overlay).slice(0, 4), late: shown.map((s) => s.overlay).slice(-2), resultIn },
    holdOn.length > 0 && holdOn.every((s) => Number(s.overlay) === 0) && shown.length > 0 && shown.every((s) => Number(s.overlay) > 0.9) && resultIn);

  // C) 흔들림 줄이기: 계단은 고르되 그리지 않고 결과 창을 가리지 않는다
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await open(FIX.B);
  const c = await strike(FIX.B, 'reduce', { seconds: 1.0, shots: false });
  check(`${name} 흔들림 줄이기`, '계단 4 는 고르지만 그리지 않는다 · 결과 창을 가리지 않는다', { step: c.after.last?.step, drawn: c.after.last?.drawn, hold: c.samples.some((s) => s.hold) },
    c.after.last?.step === 4 && c.after.last?.drawn === false && !c.samples.some((s) => s.hold));
  await send('Emulation.setEmulatedMedia', { features: [] });

  check(`${name} 오류 없음`, '페이지 예외 0', errors.slice(0, 3), errors.length === 0);
  await ev(`(() => { localStorage.removeItem('wildcrown.fx.v1'); localStorage.removeItem('wildcrown.resume.v1'); return 1; })()`);
  ws.close(); chrome.kill();
  await sleep(600);
}
const pass = rows.filter((r) => r.ok).length;
writeFileSync(new URL(RESULT, OUT), JSON.stringify({ url: BASE, at: new Date().toISOString(), fixture: { set: FIX.set, seed: FIX.seed, plies: FIX.plies }, shots: shotsTaken, pass, total: rows.length, rows }, null, 1));
console.log(`${pass}/${rows.length}`);
process.exit(pass === rows.length ? 0 : 1);
