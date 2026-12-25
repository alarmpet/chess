// 필살기 연출 PR 2(2026-11-22) 화면 검증: 매치 포인트 무대(보석 → HUD · 판 고리 · 밀물) · 연속 공세 · 캥거루 결정타. PR 1 스크립트에서 갈라 왔다(장치는 같다).
// (PR 1 머리말) 보석 착지(매치 포인트로 가는 잡기) · 호랑이 결정타 + 사자 포효 · 결과 창 가림 · 흔들림 줄이기.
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
function playGame(set, seed) {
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
  return g.history({ verbose: true });
}
const mv = (m) => (m.promotion ? { from: m.from, to: m.to, promotion: m.promotion } : { from: m.from, to: m.to });
/** want(all, set) 가 고른 백의 수 번호 — 그 직전까지가 국면, 그 수를 진짜로 누른다. */
function findFixture(label, want) {
  const sets = CONTRACT_SETS.filter((s) => !s.joker);
  for (let seed = 1; seed < 4000; seed++) {
    const set = sets[seed % sets.length];
    const all = playGame(set, seed);
    const idx = want(all, set);
    if (idx == null || idx < 2 || all[idx].color !== 'w' || all[idx].promotion) continue;
    return { label, seed, set: set.id, plies: all.length, moves: all.slice(0, idx).map(mv), last: mv(all[idx]), piece: all[idx].piece };
  }
  throw new Error(`국면을 만들지 못했다: ${label}`);
}
const won = (all, set, piece) => { const v = contractVerdict(set, all, {}); const last = all[all.length - 1]; return v.over && v.reason === 'contract' && v.winner === 'w' && last.piece === piece ? all.length - 1 : null; };
const FIX = {
  stage: findFixture('매치 포인트', (all, set) => { const i = all.findIndex((m, k) => m.color === 'w' && m.piece !== 'k' && contractLadder(set, all.slice(0, k + 1)) === 3); return i >= 0 && i < all.length - 1 ? i : null; }),
  streak: findFixture('연속 공세', (all, set) => { const i = all.findIndex((m, k) => m.color === 'w' && contractLadder(set, all.slice(0, k + 1)) === 2); return i >= 0 ? i : null; }),
  knight: findFixture('캥거루 결정타', (all, set) => won(all, set, 'n'))
};
for (const f of Object.values(FIX)) console.log('국면', f.label, f.set, '시드', f.seed, '·', f.moves.length + 1, '번째 수(', f.piece, ')');

const OUT = new URL('./', import.meta.url);
const BASE = process.env.WC_URL || 'http://localhost:3000/';
const RESULT = process.env.WC_RESULT || 'result-skill2.json';
mkdirSync(new URL('./shots/', OUT), { recursive: true });
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const rows = [];
const check = (item, want, got, ok) => { rows.push({ item, want, got, ok }); console.log(ok ? '✅' : '❌', item, '|', want, '|', typeof got === 'string' ? got : JSON.stringify(got)); };
const W = 'window.wizardChess';
const median = (xs) => (xs.length ? +[...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)].toFixed(2) : null);
const shotsTaken = {};

for (const [port, name, w, h, touch] of [[9840, 'desk', 1280, 800, false], [9841, 'phone', 390, 844, true]]) {
  if (process.env.WC_ONLY && process.env.WC_ONLY !== name) continue;
  const dir = `${process.env.TEMP}/wc-skill2-${name}`;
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
    const resume = { v: 1, gameId: 77, color: 'w', rivalId: null, moves: fix.moves, contract: fix.set };
    await ev(`(() => { localStorage.setItem('wildcrown.contract.v1', JSON.stringify({ v: 1, on: true, games: 6, win: 0, loss: 0, draw: 0, byReason: {}, last: null, rung: 2, lossRun: 0, practice: 1, pot: 0 }));
      localStorage.setItem('wildcrown.resume.v1', ${JSON.stringify(JSON.stringify(resume))});
      ${post ? "localStorage.removeItem('wildcrown.fx.v1');" : "localStorage.setItem('wildcrown.fx.v1', JSON.stringify({ post: false }));"} return 1; })()`);
    await send('Page.navigate', { url: BASE });
    await until(`${W}?.isStarted?.() === true && !${W}.debugBusy() && ${W}.debugLadder().loaded && ${W}.debugContract().set === ${JSON.stringify(fix.set)}`, 120000);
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
      const s = await ev(`(() => { const l = ${W}.debugLadder(); return { calls: ${W}.debugRenderCalls(), hold: document.body.classList.contains('fx-hold'), overlay: getComputedStyle(document.getElementById('checkmate-overlay')).opacity, vis: (l.fx || {}).visible || [], tide: l.tide, pulse: Boolean(document.querySelector('.fx-hud-pulse')), n: l.count.reduce((x, y) => x + y, 0), len: ${W}.debugHistory().length, busy: ${W}.debugBusy() }; })()`);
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
    const reply = hitSamples.find((x) => x.len >= n0 + 2);
    const sortedGpu = [...gpuFx].sort((a, b) => a - b);
    const q = (f) => (sortedGpu.length ? +sortedGpu[Math.min(sortedGpu.length - 1, Math.floor(sortedGpu.length * f))].toFixed(1) : null);
    // 프레임별 GPU 시간의 분포: 장수 · 19.5ms 넘는 장의 비율 · 사분위(중앙값이 두 덩어리 사이를 오가는지 본다)
    const gpuDist = { n: gpuFx.length, hi: gpuFx.length ? +(gpuFx.filter((v) => v > 19.5).length / gpuFx.length).toFixed(2) : null, q: [q(0.1), q(0.25), q(0.5), q(0.75), q(0.9)] };
    return { tHit, tDone, gpuDist, tReply: reply ? reply.t : null, pulse: hitSamples.some((x) => x.pulse), samples: hitSamples, gpuFx: median(gpuFx), gpuFxMax: gpuFx.length ? +Math.max(...gpuFx).toFixed(2) : null, peakCalls: Math.max(...hitSamples.map((s) => s.calls)), after };
  };
  const myTurnBack = async () => { const t0 = Date.now(); const ok = await until(`${W}.debugHistory().length % 2 === 0 && !${W}.debugBusy()`, 30000, 25); return ok ? Date.now() - t0 : null; };

  // A) 보석 착지: 첫 보석 → 매치 포인트(계단 3) — 빛줄기가 왕관으로, 입력은 막지 않는다
  // 같은 국면을 연출 끔(화면 보정 끔이면 사다리를 그리지 않는다)으로 한 번 더 두어, 같은 잡기 장면끼리 GPU · 움직임 시간을 견준다.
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
  const T = (x) => ({ gpuOnOff: [x.gpuOn, x.gpuOff], runs: x.on.map((r) => r.gpuFx), offRuns: x.off.map((r) => r.gpuFx), reply: [x.on.map((r) => r.tReply), x.off.map((r) => r.tReply)], hit: [x.on.map((r) => r.tHit), x.off.map((r) => r.tHit)], dist: [x.on.map((r) => r.gpuDist), x.off.map((r) => r.gpuDist)], calls: [Math.max(...x.on.map((r) => r.peakCalls)), Math.max(...x.off.map((r) => r.peakCalls))] });
  const callsOk = (x, room = 4) => Math.max(...x.on.map((r) => r.peakCalls)) <= Math.max(...x.off.map((r) => r.peakCalls)) + room && Math.max(...x.on.map((r) => r.peakCalls)) <= 100;

  // 1) 매치 포인트: 보석이 HUD 로 날아가 왕관 칸이 튄다 · 판 전체 고리 + 테두리 · 밀물 출렁
  const S = await pairs(FIX.stage, 'stage', 2.4);
  const s0 = S.on[0];
  const tides = s0.samples.map((x) => x.tide).filter((v) => v != null);
  check(`${name} 매치 포인트 무대`, '계단 3 · 보석이 HUD 왕관 칸으로 날아가 도착(+1) · 판 무대 고리 · 밀물이 한 번 출렁 · 드로우콜 연출 끔 +4 이하 · GPU(중앙) 연출 끔 +1ms 안',
    { mine: s0.after.log?.find((e) => e.mover === 'w' && e.step === 3), plays: s0.after.fx?.plays, landed: s0.after.fx?.landed, pulse: s0.pulse, tide: tides.length ? [Math.min(...tides), Math.max(...tides)].map((v) => +v.toFixed(3)) : null, ...T(S) },
    Boolean(s0.after.log?.find((e) => e.mover === 'w' && e.step === 3 && e.drawn)) && s0.after.fx?.plays.hud >= 1 && s0.after.fx?.landed >= 1 && s0.after.fx?.plays.stage >= 1 && tides.length > 3 && Math.max(...tides) - Math.min(...tides) > 0.05 && callsOk(S) && S.gpuOn <= S.gpuOff + 1);
  check(`${name} 매치 포인트 입력`, '내 수를 눌러 다시 누를 수 있게 되기까지 연출 끔보다 0.1초 넘게 늘지 않는다',
    { on: S.on.map((r) => r.tDone), off: S.off.map((r) => r.tDone) }, median(S.on.map((r) => r.tDone)) <= median(S.off.map((r) => r.tDone)) + 100);

  // 2) 연속 공세
  await open(FIX.streak);
  const c = await strike(FIX.streak, 'streak', { seconds: 1.6 });
  const cMine = c.after.log?.find((e) => e.mover === 'w' && e.step === 2);
  check(`${name} 연속 공세`, '잡기만으로 두 번째 이상 → 계단 2 · 「n연속!」 · 원소 별 + 고리', { mine: cMine, plays: c.after.fx?.plays, calls: c.peakCalls },
    Boolean(cMine?.drawn) && cMine.n >= 2 && c.after.fx?.plays.streak >= 1 && c.peakCalls <= 100);

  // 3) 캥거루 결정타: 번개 세 발 + 사자 포효
  const K = await pairs(FIX.knight, 'knight', 3.2);
  const k0 = K.on[0];
  const sawBeam = k0.samples.filter((x) => x.vis.includes('finisher-beam')).length;
  check(`${name} 캥거루 결정타`, '나이트가 왕관 완성 → 계단 4 · 번개(빛줄기 판이 보인 표본 있음) · 사자 포효 · 드로우콜 연출 끔 +4 이하 · GPU(중앙) 연출 끔 × 1.2 안',
    { step: k0.after.last?.step, attacker: k0.after.last?.attacker, plays: k0.after.fx?.plays, sawBeam, ...T(K) },
    k0.after.last?.step === 4 && k0.after.last?.attacker === 'knight' && k0.after.fx?.plays.finisher === 1 && k0.after.fx?.plays.roar === 1 && sawBeam > 0 && callsOk(K, 9) && K.gpuOn <= K.gpuOff * 1.2);

  check(`${name} 오류 없음`, '페이지 예외 0', errors.slice(0, 3), errors.length === 0);
  await ev(`(() => { localStorage.removeItem('wildcrown.fx.v1'); localStorage.removeItem('wildcrown.resume.v1'); return 1; })()`);
  ws.close(); chrome.kill();
  await sleep(600);
}
const pass = rows.filter((r) => r.ok).length;
writeFileSync(new URL(RESULT, OUT), JSON.stringify({ url: BASE, at: new Date().toISOString(), fixture: Object.fromEntries(Object.entries(FIX).map(([k, f]) => [k, { set: f.set, seed: f.seed, ply: f.moves.length + 1, piece: f.piece }])), shots: shotsTaken, pass, total: rows.length, rows }, null, 1));
console.log(`${pass}/${rows.length}`);
process.exit(pass === rows.length ? 0 : 1);
