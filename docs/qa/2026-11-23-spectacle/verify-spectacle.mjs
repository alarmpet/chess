// 결정타 스펙터클(2026-11-23) 화면 검증. dev 서버(3000): node docs/qa/2026-11-23-spectacle/verify-spectacle.mjs
// 국면: 인수인계 문서의 고정 국면(계약 p3nb, 흑 미어캣 bxa4 로 왕관 완성). 마지막 수는 판의 칸을 진짜로 누른다.
// 재는 것: 계단 4 · 스펙터클 재생 · 드로우콜 피크 · GPU(연출만 뺀 판과 번갈아) · 결과 창이 연출 뒤에 열림 · 흔들림 줄이기 · 화면 밝기 급변.
// 이어서 여섯 종을 같은 판 위에서 시각을 찍어(scrub) 한 장씩 남긴다 — 스펙터클은 시간의 순수 함수다.
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';

const OUT = new URL('./', import.meta.url);
const BASE = process.env.WC_URL || 'http://localhost:3000/';
mkdirSync(new URL('./shots/', OUT), { recursive: true });
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const rows = [];
const check = (item, want, got, ok) => { rows.push({ item, want, got, ok }); console.log(ok ? '✅' : '❌', item, '|', want, '|', JSON.stringify(got)); };
const W = 'window.wizardChess';
const median = (xs) => (xs.length ? +[...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)].toFixed(2) : null);
const MOVES = 'd2d4 b8c6 g1f3 e7e6 b1c3 g8f6 e2e4 d7d5 e4e5 f6e4 c3e4 d5e4 f1b5 d8d5 b5a4 b7b5 h1f1'.split(' ').map((m) => ({ from: m.slice(0, 2), to: m.slice(2) }));
const KINDS = [['pawn', 'd4', 'e5', 1.0], ['knight', 'e4', 'c5', 0.62], ['bishop', 'd4', 'g7', 1.05], ['rook', 'd4', 'd8', 1.05], ['queen', 'd4', 'd8', 0.95], ['king', 'd5', 'e6', 1.0]];

for (const [port, name, w, h, touch] of [[9850, 'desk', 1280, 800, false], [9851, 'phone', 390, 844, true]]) {
  if (process.env.WC_ONLY && process.env.WC_ONLY !== name) continue;
  const dir = `${process.env.TEMP}/wc-spectacle-${name}`;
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
  let cast = null;
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.method === 'Page.screencastFrame') { if (cast) cast.push({ t: Date.now(), data: m.params.data }); ws.send(JSON.stringify({ id: ++id, method: 'Page.screencastFrameAck', params: { sessionId: m.params.sessionId } })); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description?.slice(0, 200));
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  };
  await new Promise((ok) => { ws.onopen = ok; });
  const send = (method, params = {}) => new Promise((ok) => { const i = ++id; pending.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
  const until = async (expr, ms = 60000, step = 40) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(expr).catch(() => false)) return true; await sleep(step); } return false; };
  const shot = async (file) => { const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 86 }); writeFileSync(new URL(`./shots/${file}`, OUT), Buffer.from(s.result.data, 'base64')); };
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
  const open = async ({ fxOff = false } = {}) => {
    await send('Page.navigate', { url: `${BASE}?lab=contract` });
    await sleep(700);
    await ev(`(() => { localStorage.setItem('wildcrown.resume.v1', ${JSON.stringify(JSON.stringify({ v: 1, gameId: 24125, color: 'b', rivalId: null, moves: MOVES, contract: 'p3nb' }))});
      localStorage.setItem('wildcrown.contract.v1', JSON.stringify({ v: 1, on: true, games: 6, win: 0, loss: 0, draw: 0, byReason: {}, last: null, rung: 2, lossRun: 0, practice: 1, pot: 0 })); return 1; })()`);
    await send('Page.navigate', { url: `${BASE}?lab=contract` });
    await until(`${W}?.isStarted?.() === true && !${W}.debugBusy() && ${W}.debugLadder().loaded && ${W}.debugLadder().spectacle && ${W}.debugHistory().length === 17`, 180000);
    if (fxOff) await ev(`${W}.setLadderFx(false)`);
    await sleep(1500);
  };
  /** bxa4 를 진짜로 누르고 seconds 동안 표본을 모은다. */
  const strike = async (tag, { seconds = 5, record = false } = {}) => {
    await tap('b5');
    if (record) { cast = []; await send('Page.startScreencast', { format: 'jpeg', quality: 72, everyNthFrame: 1 }); }
    await tap('a4');
    const t0 = Date.now();
    await until(`${W}.debugLadder().last?.step === 4`, 15000, 20);
    const tHit = Date.now() - t0;
    await ev(`${W}.debugGpuMs()`);
    const samples = [];
    while (Date.now() - t0 < tHit + seconds * 1000) {
      const s = await ev(`(() => { const l = ${W}.debugLadder(); return { calls: ${W}.debugRenderCalls(), hold: document.body.classList.contains('fx-hold'), overlay: getComputedStyle(document.getElementById('checkmate-overlay')).opacity, sp: l.spectacle?.kind || null, vis: (l.spectacle?.visible || []).length, fx: l.fx?.plays }; })()`);
      samples.push({ t: Date.now() - t0 - tHit, ...s });
      await sleep(30);
    }
    const gpu = (await ev(`${W}.debugGpuMs()`)) || [];
    let frames = null;
    if (record) { await send('Page.stopScreencast'); frames = cast; cast = null; frames.forEach((f, k) => writeFileSync(new URL(`./shots/${name}-${tag}-${String(k).padStart(3, '0')}.jpg`, OUT), Buffer.from(f.data, 'base64'))); }
    const soundsRaw = (await ev(`${W}.debugSounds().recent`)) || [];
    const sounds = soundsRaw.map((n) => String(n).replace(/~$/, '')); // 끝의 ~ 는 음원 파일로 재생했다는 표시
    const sampled = soundsRaw.filter((n) => /^spec.*~$/.test(n)).length;
    const cam = await ev(`${W}.debugCamera().position.toArray().map((v) => +v.toFixed(2))`);
    return { tHit, samples, sounds, cam, gpu: median(gpu), gpuMax: gpu.length ? +Math.max(...gpu).toFixed(2) : null, peak: Math.max(...samples.map((s) => s.calls)), last: await ev(`${W}.debugLadder()`), frames: frames ? { n: frames.length, hitAt: tHit, span: frames.at(-1).t - frames[0].t } : null };
  };

  // 1) 실제 결정타: 연출 켬 / 연출만 뺀 판을 번갈아 세 번
  const on = []; const off = [];
  for (let r = 0; r < 3; r++) for (const fxOn of r % 2 ? [true, false] : [false, true]) {
    await open({ fxOff: !fxOn });
    (fxOn ? on : off).push(await strike(fxOn ? 'play' : 'off', { record: fxOn && r === 0 }));
  }
  const a = on[0];
  const spec = a.samples.filter((s) => s.sp === 'pawn');
  const firstShown = a.samples.find((s) => Number(s.overlay) > 0.9);
  const peakOn = Math.max(...on.map((x) => x.peak)); const peakOff = Math.max(...off.map((x) => x.peak));
  check(`${name} 결정타 스펙터클`, '계단 4 · 스펙터클(미어캣) · 메시 다섯 · 이어서 보석과 포효 · 드로우콜 상한 100 이하',
    { step: a.last.last?.step, spectacle: a.last.last?.spectacle, seconds: spec.length ? +((spec.at(-1).t - spec[0].t) / 1000).toFixed(2) : 0, meshes: Math.max(...a.samples.map((s) => s.vis)), plays: a.last.fx?.plays, peak: [peakOn, peakOff] },
    a.last.last?.step === 4 && a.last.last?.spectacle === true && spec.length > 10 && Math.max(...a.samples.map((s) => s.vis)) === 5 && a.last.fx?.plays.finisher === 1 && a.last.fx?.plays.roar === 1 && peakOn <= 100);
  // 소리: 기 모으기와 원소 소리가 차례로 나갔다(헤드리스는 음소거지만 재생 요청은 기록된다)
  check(`${name} 소리`, 'specCharge → specPawn 이 재생 목록에 있고 그 뒤에 보석 착지음', { recent: a.sounds.slice(-8) },
    a.sounds.includes('specCharge') && a.sounds.includes('specPawn') && a.sounds.indexOf('specCharge') < a.sounds.indexOf('specPawn') && a.sounds.lastIndexOf('gemLand') > a.sounds.indexOf('specPawn'));
  // 판 네 귀퉁이가 화면 안에 있는가(연출이 끝난 카메라 자리에서)
  const corners = await ev(`(() => { const W = window.wizardChess; return ['a1','h1','a8','h8'].map((sq) => { const p = W.debugSquareClient(8 - Number(sq[1]), sq.charCodeAt(0) - 97); return p && p.x != null ? [Math.round(p.x), Math.round(p.y)] : null; }); })()`);
  check(`${name} 카메라`, '연출 뒤 판 네 귀퉁이 칸이 모두 화면 안', { cam: a.cam, corners, view: [w, h] }, corners.every((c) => c && c[0] > 8 && c[0] < w - 8 && c[1] > 40 && c[1] < h - 8));
  check(`${name} GPU`, '같은 장면 연출 끔보다 GPU(중앙) × 1.2 안', { on: on.map((x) => x.gpu), off: off.map((x) => x.gpu), max: Math.max(...on.map((x) => x.gpuMax || 0)) },
    median(on.map((x) => x.gpu)) <= median(off.map((x) => x.gpu)) * 1.2);
  const specSec = spec.length ? (spec.at(-1).t - spec[0].t) / 1000 : 0;
  check(`${name} 타격 전 기 모으기`, '기 모으기가 타격 전에 시작한다(pre) · 타격 뒤에 남은 스펙터클은 2.6초가 아니라 약 2초', { pre: a.last.last?.pre, afterHit: +specSec.toFixed(2) },
    a.last.last?.pre === true && specSec > 1.6 && specSec < 2.35);
  check(`${name} 결과 창은 연출 뒤`, '스펙터클 동안 결과 창 투명 · 끝나면 열린다', { shownAt: firstShown?.t ?? null, earlyHidden: a.samples.filter((s) => s.t < 2500).every((s) => Number(s.overlay) === 0) },
    Boolean(firstShown) && firstShown.t > 2500 && a.samples.filter((s) => s.t < 2500).every((s) => Number(s.overlay) === 0));

  // 2) 흔들림 줄이기: 그리지 않는다
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await open();
  const red = await strike('reduce', { seconds: 1.2 });
  check(`${name} 흔들림 줄이기`, '계단 4 는 고르되 스펙터클을 그리지 않고 결과 창을 가리지 않는다', { step: red.last.last?.step, drawn: red.last.last?.drawn, spectacle: red.samples.some((s) => s.sp), hold: red.samples.some((s) => s.hold) },
    red.last.last?.step === 4 && red.last.last?.drawn === false && !red.samples.some((s) => s.sp) && !red.samples.some((s) => s.hold));
  await send('Emulation.setEmulatedMedia', { features: [] });

  // 3) 여섯 종 한 장씩(시각을 찍어 그린다) — 결정타 뒤의 비스듬한 카메라 그대로
  await open();
  await strike('pose', { seconds: 5 });
  await ev(`document.body.classList.add('fx-hold')`);
  const stills = {};
  for (const [kind, at, from, t] of KINDS) {
    const st = await ev(`${W}.debugSpectacle(${JSON.stringify(kind)}, { at: ${JSON.stringify(at)}, from: ${JSON.stringify(from)}, t: ${t} })`);
    await sleep(350);
    await shot(`${name}-${kind}.jpg`);
    stills[kind] = { meshes: st?.visible?.length, parts: st?.parts, calls: await ev(`${W}.debugRenderCalls()`) };
  }
  await ev(`${W}.debugSpectacle(null)`);
  check(`${name} 여섯 종`, '여섯 종 모두 그려지고 드로우콜 100 이하', stills, Object.values(stills).every((s) => s.meshes >= 4 && s.calls <= 100));
  // 4) 잡지 않는 체크메이트(보통 체스, 바보 메이트 Qh4#): 기 모으기가 내려앉기 전에 시작한다
  await send('Emulation.setEmulatedMedia', { features: [] });
  await send('Page.navigate', { url: `${BASE}?lab=classic` });
  await sleep(700);
  await ev(`(() => { localStorage.setItem('wildcrown.resume.v1', ${JSON.stringify(JSON.stringify({ v: 1, gameId: 24126, color: 'b', rivalId: null, moves: 'f2f3 e7e5 g2g4'.split(' ').map((m) => ({ from: m.slice(0, 2), to: m.slice(2) })) }))}); return 1; })()`);
  await send('Page.navigate', { url: `${BASE}?lab=classic` });
  const quietReady = await until(`${W}?.isStarted?.() === true && !${W}.debugBusy() && ${W}.debugLadder().loaded && ${W}.debugLadder().spectacle && ${W}.debugHistory().length === 3`, 180000);
  await sleep(1500);
  let quiet = null;
  if (quietReady) {
    await tap('d8'); await tap('h4');
    await until(`${W}.debugLadder().last?.step === 4`, 15000, 20);
    quiet = await ev(`(() => { const d = ${W}.debugLadder(); return { step: d.last?.step, pre: d.last?.pre, spectacle: d.last?.spectacle, san: ${W}.debugHistory().at(-1)?.san, kind: d.spectacle?.kind ?? null }; })()`);
    await sleep(3500);
  }
  check(`${name} 잡지 않는 체크메이트`, 'Qh4# 가 계단 4 · 스펙터클 · 기 모으기가 먼저(pre)', { ready: quietReady, ...quiet }, quiet?.step === 4 && quiet?.spectacle === true && quiet?.pre === true);
  // 5) 앙파상 결정타(보통 체스, 1928년 군데르센–파울의 15.hxg6# e.p.): 잡힌 졸이 도착 칸 옆에 있어도 기 모으기가 먼저다
  const EP = 'e2e4 e7e6 d2d4 d7d5 e4e5 c7c5 c2c3 c5d4 c3d4 f8b4 b1c3 b8c6 g1f3 g8e7 f1d3 e8g8 d3h7 g8h7 f3g5 h7g6 h2h4 c6d4 d1g4 f7f5 h4h5 g6h6 g5e6 g7g5'.split(' ').map((m) => ({ from: m.slice(0, 2), to: m.slice(2) }));
  await send('Page.navigate', { url: `${BASE}?lab=classic` });
  await sleep(700);
  await ev(`(() => { localStorage.setItem('wildcrown.resume.v1', ${JSON.stringify(JSON.stringify({ v: 1, gameId: 24127, color: 'w', rivalId: null, moves: EP }))}); return 1; })()`);
  await send('Page.navigate', { url: `${BASE}?lab=classic` });
  const epReady = await until(`${W}?.isStarted?.() === true && !${W}.debugBusy() && ${W}.debugLadder().loaded && ${W}.debugLadder().spectacle && ${W}.debugHistory().length === 28`, 180000);
  await sleep(1500);
  let ep = null;
  if (epReady) {
    await tap('h5'); await tap('g6');
    await until(`${W}.debugLadder().last?.step === 4`, 15000, 20);
    ep = await ev(`(() => { const d = ${W}.debugLadder(); return { step: d.last?.step, pre: d.last?.pre, spectacle: d.last?.spectacle, san: ${W}.debugHistory().at(-1)?.san, kind: d.spectacle?.kind ?? null }; })()`);
    await sleep(3500);
  }
  check(`${name} 앙파상 결정타`, 'hxg6# (앙파상)이 계단 4 · 스펙터클 · 기 모으기가 먼저(pre)', { ready: epReady, ...ep }, ep?.step === 4 && ep?.spectacle === true && ep?.pre === true);
  check(`${name} 오류 없음`, '페이지 예외 0', errors.slice(0, 3), errors.length === 0);
  await ev(`(() => { localStorage.removeItem('wildcrown.resume.v1'); return 1; })()`);
  ws.close(); chrome.kill();
  await sleep(600);
  rows.push({ item: `${name} 화면 흐름`, want: '기록', got: a.frames, ok: true });
}
const pass = rows.filter((r) => r.ok).length;
writeFileSync(new URL('./result-spectacle.json', OUT), JSON.stringify({ url: BASE, at: new Date().toISOString(), pass, total: rows.length, rows }, null, 1));
console.log(`${pass}/${rows.length}`);
process.exit(pass === rows.length ? 0 : 1);
