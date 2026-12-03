// 점수표 캡처 묶음(TS-0, 2026-11-30 — docs/plans/2026-11-30-threejs-skills-upgrade-plan.md).
// 고정 상태를 데스크톱 1440×900 · 폰 390×844(DPR 2) 로 찍고, 장마다 렌더 수치(드로우콜 · 삼각형 · 기하 · 텍스처)와
// 픽셀 통계(tools/pixel_metrics.py)를 남긴다. 결정타는 같은 시드로 두 번 찍어 「같은 상태 → 같은 그림」(TS-9)도 잰다.
// 점수(10칸)는 이 도구가 매기지 않는다 — 코드를 못 보는 비평가가 그림만 보고 매긴다(.claude/skills/threejs-aaa-graphics-builder/references/visual-scorecard.md).
//
//   npm run build && node tools/scorecard_capture.mjs                 # vite preview 를 스스로 띄운다
//   SCORE_URL=http://localhost:3000/ node tools/scorecard_capture.mjs  # 떠 있는 서버
//   SCORE_OUT=docs/qa/2026-11-30-scorecard  SCORE_ONLY=desk|phone  SCORE_GPU=1(SwiftShader 대신 이 PC 의 GPU)
//   SCORE_STATES=island(쉼표로 board,spectacle,hit,slot,island 중 고른다)  SCORE_ISLAND_QUERY=isleslice=1  SCORE_ISLAND_FOCUS=h2:0.32(그 칸으로 다가가 한 장 더)  SCORE_ISLAND_LEVELS=0,1,2,3,…(고정 저장 건물의 단계를 차례로 바꾼다)
//   SCORE_ISLAND_BUILD=0.25,0.5,0.97(건물을 모두 방금 놓인 것으로 다시 그리고 그 진행에 멈춰 찍는다 + 끝난 뒤 한 장)
//
// 헤드리스 Chrome 을 DevTools 프로토콜로 직접 말한다(tools/drawcall_gate.mjs 와 같은 방식, 의존성 없음).
// 시험용 프로필 폴더를 새로 만들어 쓰므로 사용자의 저장(localStorage)은 건드리지 않는다.
import { spawn, execSync, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const OUT = process.env.SCORE_OUT || `docs/qa/${new Date().toISOString().slice(0, 10)}-scorecard`;
const RAW = join(process.env.TEMP || process.env.TMPDIR || '/tmp', 'wc-scorecard-raw');
const PORT = 4174;
const SEED = 7;
const VIEWS = [
  { id: 'desk', width: 1440, height: 900, scale: 1, mobile: false },
  { id: 'phone', width: 390, height: 844, scale: 2, mobile: true }
].filter((v) => !process.env.SCORE_ONLY || v.id === process.env.SCORE_ONLY);
const STATES = (process.env.SCORE_STATES || 'board,spectacle,hit,slot,island').split(',');
const want = (s) => STATES.includes(s);
const log = (m) => console.log(`[scorecard] ${m}`);
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const c = process.platform === 'win32'
    ? ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']
    : ['google-chrome', 'chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
  for (const p of c) {
    if (p.includes('/') && existsSync(p)) return p;
    if (!p.includes('/')) { try { execSync(`command -v ${p}`, { stdio: 'ignore' }); return p; } catch { /* 다음 후보 */ } }
  }
  throw new Error('Chrome 을 못 찾았다. CHROME=<경로>');
}

const children = [];
const kill = () => { for (const c of children) { try { c.kill(); } catch { /* 이미 끝남 */ } } };
process.on('exit', kill);

async function startServer() {
  if (process.env.SCORE_URL) return process.env.SCORE_URL;
  if (!existsSync('dist/index.html')) throw new Error('dist/ 가 없다. npm run build 뒤에 돌린다(또는 SCORE_URL).');
  const srv = spawn(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', shell: process.platform === 'win32' });
  children.push(srv);
  const url = `http://localhost:${PORT}/`;
  for (let i = 0; i < 60; i++) { try { if ((await fetch(url)).ok) return url; } catch { /* 아직 */ } await sleep(500); }
  throw new Error('vite preview 가 30초 안에 뜨지 않았다');
}

async function launchChrome() {
  const port = 9334;
  const profile = join(RAW, 'profile');
  rmSync(profile, { recursive: true, force: true });
  const gpu = process.env.SCORE_GPU === '1' ? [] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const ch = spawn(findChrome(), [`--remote-debugging-port=${port}`, '--headless=new', '--no-sandbox', '--disable-gpu-sandbox', ...gpu,
    '--window-size=1440,900', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  children.push(ch);
  for (let i = 0; i < 60; i++) {
    try {
      const page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* 아직 */ }
    await sleep(500);
  }
  throw new Error('Chrome DevTools 에 30초 안에 붙지 못했다');
}

function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0; const pending = new Map();
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const ready = new Promise((ok, no) => { ws.onopen = ok; ws.onerror = (e) => no(new Error(`ws ${e.message || e}`)); });
  const send = (method, params = {}) => new Promise((ok) => { const i = ++id; pending.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) throw new Error(`${r.result.exceptionDetails.text} ${r.result.exceptionDetails.exception?.description || ''}`.slice(0, 400));
    return r.result?.result?.value;
  };
  return { ready, evaluate, send, close: () => ws.close() };
}

const py = (args) => execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-X', 'utf8', 'tools/pixel_metrics.py', ...args], { encoding: 'utf8' }).trim();
const waitFor = (c, cond, ms = 90000) => c.evaluate(`new Promise((ok, no) => { const t0 = performance.now(); const t = setInterval(() => { let v = false; try { v = (${cond}); } catch (e) { v = false; } if (v) { clearInterval(t); ok(true); } else if (performance.now() - t0 > ${ms}) { clearInterval(t); no(new Error('기다림 초과: ' + ${JSON.stringify(cond)})); } }, 200); })`);
const CHESS_INFO = `(() => { const r = window.wizardChess.debugRenderer(); return { calls: r.info.render.calls, tris: r.info.render.triangles, geoms: r.info.memory.geometries, textures: r.info.memory.textures }; })()`;
const READY = `window.wizardChess?.isStarted?.() && window.wizardChess.debugScene().children.filter((o) => o.name === 'piece').length >= 32 && !window.wizardChess.debugBusy()`;

async function open(c, url, view) {
  await c.send('Emulation.setDeviceMetricsOverride', { width: view.width, height: view.height, deviceScaleFactor: view.scale, mobile: view.mobile });
  await c.send('Emulation.setTouchEmulationEnabled', { enabled: view.mobile });
  await c.send('Page.navigate', { url });
  await sleep(1500);
  await waitFor(c, 'window.wizardChess && window.wizardChess.debugRenderer');
}

async function shot(c, name, info) {
  // 손으로 한 프레임을 그린 뒤 찍는다(수동 진행 중이면 이것만 화면을 바꾼다)
  const r = await c.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  const png = join(RAW, `${name}.png`);
  writeFileSync(png, Buffer.from(r.result.data, 'base64'));
  const pix = JSON.parse(py([png]));
  delete pix.file;
  const rec = { name, ...pix, ...(info || {}) };
  log(`${name}: ${JSON.stringify(rec)}`);
  return { rec, png };
}

const results = [];
const repeat = [];
try {
  mkdirSync(RAW, { recursive: true });
  mkdirSync(OUT, { recursive: true });
  const url = await startServer();
  log(`서버 ${url} · 결과 ${OUT}`);
  const c = cdp(await launchChrome());
  await c.ready;
  await c.send('Page.enable');

  for (const view of VIEWS) {
    const V = view.id;
    // ① 보통 체스 첫 국면 — 효과 난수를 고정해 연다
    if (want('board') || want('spectacle')) {
    await open(c, `${url}?lab=classic&seed=${SEED}`, view);
    await waitFor(c, READY);
    await sleep(8000);
    await c.evaluate('(() => { document.querySelectorAll(".panel-overlay .panel-close").forEach((b) => b.click()); window.wizardChess.setManualStepMode(true); window.wizardChess.stepBy(0.2, 4); return true; })()');
    results.push((await shot(c, `${V}-board`, await c.evaluate(CHESS_INFO))).rec);

    // ② 결정타 셋 — 시간의 순수 함수(debugSpectacle t)라 멈춰 찍는다. 같은 시드로 한 번 더 · 시드 없이 한 번 더(대조)
    // 앞 셋은 11-30 기준선과 같은 조건(빈 칸 e5). 뒤 둘(11-30 PR-B)은 말이 선 e7 을 타격 정점(터진 뒤 0.03초)에 찍는다
    for (const [kind, t, at, from] of [['queen', 0.6, 'e5', 'e2'], ['rook', 1.2, 'e5', 'e2'], ['knight', 1.2, 'e5', 'e2'], ['bishop', 0.58, 'e7', 'b4'], ['king', 0.58, 'e7', 'e1']]) {
      const play = (seed) => c.evaluate(`(() => { const w = window.wizardChess; ${seed ? `w.seedFx(${seed});` : ''} w.debugSpectacle('${kind}', { at: '${at}', from: '${from}', t: ${t} }); w.stepBy(0.0001, 1); return true; })()`);
      await play(SEED);
      const a = await shot(c, `${V}-spectacle-${kind}-${t}`, await c.evaluate(CHESS_INFO));
      results.push(a.rec);
      await play(SEED);
      const b = await shot(c, `${V}-spectacle-${kind}-${t}-again`);
      await play(0);
      const n = await shot(c, `${V}-spectacle-${kind}-${t}-noseed`);
      repeat.push({ view: V, kind, t, sameSeed: JSON.parse(py(['--diff', a.png, b.png])), noSeed: JSON.parse(py(['--diff', a.png, n.png])) });
    }
    await c.evaluate('(() => { window.wizardChess.debugSpectacle(null); window.wizardChess.setManualStepMode(false); return true; })()');
    }

    // ③ 잡기 타격 순간(퀸이 퀸을) — 헤드리스는 느려 정확한 시각이 판마다 조금 다르다(반복 비교에는 쓰지 않는다)
    if (want('hit')) {
    const L = JSON.parse(readFileSync('tools/fixtures/capture-lines.json', 'utf8')).find((x) => x.key === 'queen>queen');
    await c.evaluate(`(() => { localStorage.clear(); localStorage.setItem('wildcrown.cards.v1', JSON.stringify({ v: 1, cards: {}, sinceRare: 0, sinceHero: 0, firstDone: true, games: 10, dust: 0, shelf: [], shelfSlots: 3 })); localStorage.setItem('wildcrown.resume.v1', ${JSON.stringify(JSON.stringify({ v: 1, gameId: 777, color: L.color, rivalId: null, moves: L.moves }))}); return true; })()`);
    await open(c, `${url}?lab=classic&seed=${SEED}`, view);
    // 이어 하기 국면은 앞서 잡힌 말이 있어 32개가 아니다 — 기물 수는 보지 않는다
    await waitFor(c, `window.wizardChess?.isStarted?.() && !window.wizardChess.debugBusy() && window.wizardChess.getHandBrainState?.()?.ready && window.wizardChess.getHandBrainState().turn === window.wizardChess.getHandBrainState().playerColor`);
    await sleep(4000);
    const hit = await c.evaluate(`new Promise((ok) => {
      const w = window.wizardChess; document.querySelectorAll('.panel-overlay .panel-close').forEach((b) => b.click());
      const imp0 = w.debugImpacts(); const L = ${JSON.stringify(L.last)};
      w.executeChessMove(L.from[0], L.from[1], L.to[0], L.to[1], {});
      const t0 = performance.now();
      const t = setInterval(() => { if (w.debugImpacts() > imp0 || performance.now() - t0 > 60000) { clearInterval(t); w.setManualStepMode(true); w.stepBy(0.12, 3); ok(w.debugImpacts() > imp0); } }, 16);
    })`);
    results.push((await shot(c, `${V}-capture-hit`, { ...(await c.evaluate(CHESS_INFO)), hit })).rec);
    await c.evaluate('(() => { window.wizardChess.setManualStepMode(false); localStorage.clear(); return true; })()');
    }

    // ④ 계약전 첫 화면(저장 없음 → 슬롯머신이 레버를 기다린다)
    if (want('slot')) {
    await open(c, `${url}?seed=${SEED}`, view);
    await waitFor(c, `window.wizardChess?.isStarted?.() && document.getElementById('slot-machine')`);
    await sleep(5000);
    results.push((await shot(c, `${V}-contract-slot`, await c.evaluate(CHESS_INFO))).rec);
    }

    // ⑤ 섬(완성 섬 고정 저장 — tools/fixtures/village-full.json, 기념물 없음)
    if (want('island')) {
    const fixture = JSON.parse(readFileSync('tools/fixtures/village-full.json', 'utf8'));
    if (process.env.SCORE_ISLAND_LEVELS) {
      const lv = process.env.SCORE_ISLAND_LEVELS.split(',').map(Number);
      fixture['wildcrown.village.v1'].built.forEach((b, i) => { if (Number.isFinite(lv[i])) b.level = lv[i]; });
    }
    const extra = process.env.SCORE_ISLAND_QUERY ? `&${process.env.SCORE_ISLAND_QUERY}` : '';
    await open(c, `${url}?lab=classic&seed=${SEED}${extra}`, view);
    await waitFor(c, `window.wizardChess?.isStarted?.() && document.getElementById('btn-village')`);
    await c.evaluate(`(() => { const f = ${JSON.stringify(fixture)}; for (const [k, v] of Object.entries(f)) localStorage.setItem(k, JSON.stringify(v)); document.querySelectorAll('.panel-overlay .panel-close').forEach((b) => b.click()); document.getElementById('btn-village').click(); return true; })()`);
    await waitFor(c, 'window.wildcrownIsland && window.wildcrownIsland.pending() === 0');
    await sleep(6000);
    const ISLAND_INFO = '({ calls: window.wildcrownIsland.renderCalls(), tris: window.wildcrownIsland.triangles(), dust: window.wildcrownIsland.debugDust?.() })';
    results.push((await shot(c, `${V}-island`, await c.evaluate(ISLAND_INFO))).rec);
    if (process.env.SCORE_ISLAND_BUILD) {
      await c.evaluate('window.wildcrownIsland.debugReplayBuilds()');
      await waitFor(c, 'window.wildcrownIsland.pending() === 0');
      for (const p of process.env.SCORE_ISLAND_BUILD.split(',').map(Number)) {
        await c.evaluate(`window.wildcrownIsland.debugBuild(${p})`);
        await sleep(700);
        results.push((await shot(c, `${V}-island-build-${p}`, await c.evaluate(ISLAND_INFO))).rec);
      }
      await c.evaluate('window.wildcrownIsland.debugBuild(null)');
      await sleep(2500);
      results.push((await shot(c, `${V}-island-build-done`, await c.evaluate(ISLAND_INFO))).rec);
    }
    if (process.env.SCORE_ISLAND_FOCUS) {
      const [sq, z] = process.env.SCORE_ISLAND_FOCUS.split(':');
      await c.evaluate(`window.wildcrownIsland.debugFocus('${sq}', ${Number(z) || 0.35})`);   // 기념물 카드의 「다가가기」와 같은 계산
      await sleep(4000);
      results.push((await shot(c, `${V}-island-${sq}`, await c.evaluate(ISLAND_INFO))).rec);
    }
    await c.evaluate('(() => { localStorage.clear(); return true; })()');
    }
  }
  c.close();

  for (const r of results) py(['--jpg', join(RAW, `${r.name}.png`), join(OUT, `${r.name}.jpg`)]);
  const gpu = process.env.SCORE_GPU === '1' ? 'gpu' : 'swiftshader';
  writeFileSync(join(OUT, 'metrics.json'), `${JSON.stringify({ at: new Date().toISOString(), seed: SEED, renderer: gpu, shots: results, repeat }, null, 1)}\n`);
  for (const r of repeat) log(`반복 ${r.view} ${r.kind}@${r.t}: 같은 시드 평균차 ${r.sameSeed.mad} · 바뀐 픽셀 ${r.sameSeed.changed} | 시드 없이 ${r.noSeed.mad} · ${r.noSeed.changed}`);
  log(`끝 — 그림 ${results.length}장(JPEG) · ${join(OUT, 'metrics.json')}`);
} catch (e) {
  log(`오류: ${e.message}`);
  process.exitCode = 1;
} finally {
  kill();
}
