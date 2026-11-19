// 냉정 평가 1단계(2026-11-19) 화면 검증: ① 계약전 판 중 부가 목표가 꺼졌는가(보통 체스는 그대로) ② 왕관 러시가 끝까지 도는가.
// dev 서버(3000): node docs/qa/2026-11-19-stage1/verify-stage1.mjs   (빌드판: WC_URL=http://localhost:4173/ WC_RESULT=result-build.json)
// 크롬을 그래픽 카드로 띄운다(러시의 시계는 프레임으로 간다 — 소프트웨어 렌더는 너무 느리다).
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { CROWN_RUSH } from '../../../src/rules/crownRushData.js';
import { RUSH_PENALTY, RUSH_SEC } from '../../../src/rules/crownRush.js';

const OUT = new URL('./', import.meta.url);
const BASE = process.env.WC_URL || 'http://localhost:3000/';
const RESULT = process.env.WC_RESULT || 'result-stage1.json';
mkdirSync(new URL('./shots/', OUT), { recursive: true });
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const rows = [];
const check = (item, want, got, ok) => { rows.push({ item, want, got, ok }); console.log(ok ? '✅' : '❌', item, '|', want, '|', typeof got === 'string' ? got : JSON.stringify(got)); };
const W = 'window.wizardChess';
const byId = Object.fromEntries(CROWN_RUSH.map((p) => [p.id, p]));

for (const [port, name, w, h, touch] of [[9770, 'desk', 1280, 800, false], [9771, 'phone', 390, 844, true]]) {
  if (process.env.WC_ONLY && process.env.WC_ONLY !== name) continue;
  const dir = `${process.env.TEMP}/wc-stage1-${name}`;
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
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description?.slice(0, 200)); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  await new Promise((ok) => { ws.onopen = ok; });
  const send = (method, params = {}) => new Promise((ok) => { const i = ++id; pending.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
  const until = async (expr, ms = 60000, step = 40) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(expr).catch(() => false)) return true; await sleep(step); } return false; };
  const shot = async (file) => { const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); try { writeFileSync(new URL(`./shots/${file}`, OUT), Buffer.from(s.result.data, 'base64')); } catch (e) { console.log('⚠️ 캡처를 못 씀', String(e.code || e)); } };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: touch ? 2 : 1, mobile: touch });
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: 'setInterval(() => { try { window.wizardChess?.pullLever?.(); } catch (e) {} }, 120); window.__starts = []; window.addEventListener("gamestarted", (e) => window.__starts.push(e.detail));' });
  const tap = async (r, c) => {
    const p = await ev(`${W}.debugSquareClient(${r}, ${c})`);
    if (touch) { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    else { await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', buttons: 1, clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', buttons: 0, clickCount: 1 }); }
    await sleep(110);
  };
  const rc = (sq) => [8 - Number(sq[1]), sq.charCodeAt(0) - 97];
  // 판 수 10(미션 · 현상금이 열린 사람)의 저장으로 연다
  const open = async (query = '') => {
    await send('Page.navigate', { url: BASE + query });
    await sleep(700);
    await ev(`(() => { localStorage.setItem('wildcrown.cards.v1', JSON.stringify({ v: 1, cards: {}, sinceRare: 0, sinceHero: 0, firstDone: true, games: 10, dust: 0, shelf: [], shelfSlots: 3, settled: [], stamps: {} }));
      localStorage.setItem('wildcrown.fx.v1', JSON.stringify({ shake: true, quick: true, cards: true, dive: false, quests: true, blitz: true, post: true }));
      localStorage.setItem('wildcrown.contract.v1', JSON.stringify({ v: 1, on: true, games: 3, win: 0, loss: 0, draw: 0, byReason: {}, last: null, rung: 2, lossRun: 0, practice: 1 }));
      localStorage.removeItem('wildcrown.resume.v1'); localStorage.removeItem('wildcrown.rush.v1'); return 1; })()`);
    await send('Page.navigate', { url: BASE + query });
    await until(`${W}?.isStarted?.() === true && !${W}.debugBusy()`, 120000);
  };
  const strip = () => ev(`({ mission: Boolean(document.getElementById('mission-chip')), bounty: Boolean(document.getElementById('game-strip-bounty')), rally: Boolean(document.getElementById('game-strip-rally')), blitz: Boolean(document.querySelector('.blitz-glass, #blitz-glass, .blitz')), start: window.__starts.at(-1) })`);

  // 1) 계약전 판: 부가 목표가 없다
  await open();
  await until(`${W}.debugReel().phase === 'idle' && ${W}.debugReel().plays >= 1`, 40000);
  await sleep(1200);
  const a = await strip();
  await shot(`${name}-contract.jpg`);
  check(`${name} 계약전 판`, '판 시작 사건에 contract=true · 미션 칩 없음 · 현상금 · 반격 없음', a, a.start?.contract === true && !a.mission && !a.bounty && !a.rally);

  // 2) 보통 체스: 미션은 그대로 있다
  await open('?lab=classic');
  await sleep(1500);
  const b = await strip();
  check(`${name} 보통 체스는 그대로`, 'contract=false · 미션 칩 있음', b, b.start?.contract === false && b.mission === true);

  // 3) 왕관 러시: 메뉴 단추 → 문제를 셋 풀고 → 틀린 수 한 번 → 시간이 다 되면 결과
  await open();
  await until(`${W}.debugReel().phase === 'idle' && ${W}.debugReel().plays >= 1`, 40000);
  await ev(`document.getElementById('btn-mobile-controls').click()`);
  const btn = await until(`Boolean(document.getElementById('btn-rush'))`, 5000);
  await sleep(300);
  const clicked = await ev(`(() => { const x = document.getElementById('btn-rush'); if (!x) return false; x.click(); return true; })()`);
  const started = await until(`${W}.debugRush().rush && ${W}.debugPuzzle().puzzle?.kind === 'rush' && !${W}.debugRush().loading && !${W}.debugBusy()`, 30000);
  await sleep(400);
  const r0 = await ev(`${W}.debugRush()`);
  await shot(`${name}-rush-start.jpg`);
  check(`${name} 러시 시작`, `메뉴에 단추 · 누르면 시작 · 시계 ${RUSH_SEC}초 근처 · 점수 0 · 문제 ${CROWN_RUSH.length}개 · 시계가 화면 안`, { btn, clicked, started, left: r0?.rush?.left, score: r0?.rush?.score, count: r0?.count, bar: r0?.bar },
    btn && clicked && started && r0.rush.left > RUSH_SEC - 3 && r0.rush.score === 0 && r0.count === CROWN_RUSH.length && r0.bar.on && r0.bar.rect.x >= 0 && r0.bar.rect.x + r0.bar.rect.w <= w + 1);

  const gaps = [];
  let solvedN = 0;
  for (let k = 0; k < 3; k++) {
    const pid = await ev(`${W}.debugPuzzle().puzzle?.id`);
    const def = byId[pid];
    if (!def) break;
    await tap(...rc(def.answer.slice(0, 2))); await tap(...rc(def.answer.slice(2, 4)));
    const t0 = Date.now();
    if (!(await until(`${W}.debugRush().rush?.score === ${k + 1}`, 6000))) break;
    solvedN += 1;
    if (!(await until(`${W}.debugPuzzle().puzzle?.id !== ${JSON.stringify(pid)} && !${W}.debugRush().loading && !${W}.debugBusy()`, 15000))) break;
    gaps.push(Date.now() - t0);
  }
  const r3 = await ev(`${W}.debugRush()`);
  check(`${name} 풀면 다음 문제`, '셋을 풀어 3점 · 푼 뒤 다음 문제까지 1.5초 안 · 푸는 동안 시계는 거의 안 감', { solvedN, score: r3.rush?.score, gapsMs: gaps, left: r3.rush?.left },
    solvedN === 3 && r3.rush.score === 3 && gaps.length === 3 && Math.max(...gaps) <= 1500 && r3.rush.left > RUSH_SEC - 12);

  // 틀린 수: 표적이 아닌 합법 수(아무 폰 한 칸) — 놓이지 않고 3초가 깎인다
  const before = (await ev(`${W}.debugRush()`)).rush?.left ?? 0;
  const beforeAt = Date.now();   // 시계는 생각하는 동안 계속 간다 — 벌과 그냥 흐른 시간을 가르려고 잰다
  const wrongMove = await ev(`(() => { const w = ${W}; const p = w.debugPuzzle().puzzle; return p ? p.id : null; })()`);
  const def = byId[wrongMove];
  // 답이 아닌 수: 답의 출발 칸 말을 답이 아닌 합법 칸으로 — 없으면 건너뛴다
  const alt = await ev(`(() => { const w = ${W}; const ms = w.debugLegalMoves ? w.debugLegalMoves() : null; return ms; })()`);
  let penalized = null;
  if (def) {
    const { Chess } = await import('chess.js');
    const g = new Chess();
    for (const m of def.moves.split(' ')) g.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
    const wrong = g.moves({ verbose: true }).find((m) => m.from + m.to !== def.answer.slice(0, 4) && !m.captured && !m.promotion);
    if (wrong) {
      await tap(...rc(wrong.from)); await tap(...rc(wrong.to));
      await sleep(500);
      const after = await ev(`${W}.debugRush()`);
      penalized = { move: wrong.san, before: +before.toFixed(1), after: +after.rush.left.toFixed(1), elapsed: +((Date.now() - beforeAt) / 1000).toFixed(1), wrong: after.rush.wrong, plies: await ev(`${W}.debugHistory().length`), want: def.moves.split(' ').length };
    }
  }
  check(`${name} 틀린 수`, `수는 놓이지 않고 시계에서 ${RUSH_PENALTY}초(+ 그사이 흐른 시간)가 깎임 · 틀린 수 1`, { ...penalized, alt: alt ? 'api' : null },
    Boolean(penalized) && penalized.wrong === 1 && penalized.before - penalized.after >= RUSH_PENALTY - 0.2 && penalized.before - penalized.after <= RUSH_PENALTY + penalized.elapsed + 0.4 && penalized.plies === penalized.want);

  // 시간이 다 될 때까지 기다린다(생각 시간만 간다)
  const over = await until(`${W}.debugRush().rush?.over === true`, (RUSH_SEC + 30) * 1000, 250);
  await sleep(700);
  const end = await ev(`({ rush: ${W}.debugRush(), saved: JSON.parse(localStorage.getItem('wildcrown.rush.v1') || 'null') })`);
  await shot(`${name}-rush-result.jpg`);
  check(`${name} 러시 끝`, '시간이 다 되면 결과 카드 · 👑 3 · 새 최고 기록 · 저장 best 3 · plays 1', { over, bar: end.rush.bar && { result: end.rush.bar.result, big: end.rush.bar.big, best: end.rush.bar.best, note: end.rush.bar.note }, saved: end.saved },
    over && end.rush.bar.result && end.rush.bar.big === '👑 3' && /새 최고 기록/.test(end.rush.bar.best) && end.saved?.best === 3 && end.saved?.plays === 1);

  // 끝난 뒤에는 판이 안 눌린다 → 「한 번 더」는 새 러시, 「닫기」는 보통 새 판(슬롯머신)
  await ev(`document.getElementById('rush-again').click()`);
  const again = await until(`${W}.debugRush().rush && ${W}.debugRush().rush.over === false && ${W}.debugRush().rush.score === 0 && ${W}.debugPuzzle().puzzle?.kind === 'rush'`, 20000);
  await sleep(600);
  await ev(`${W}.closeRush()`);
  const closed = await until(`!${W}.debugRush().rush && !${W}.debugPuzzle().puzzle && ${W}.debugHistory().length === 0`, 20000);
  await sleep(600);
  const fin = await ev(`({ bar: ${W}.debugRush().bar, reel: ${W}.debugReel().phase, plays: ${W}.debugReel().plays })`);
  check(`${name} 한 번 더 · 닫기`, '한 번 더 = 새 러시(0점) · 닫기 = 시계 숨김 · 보통 새 판', { again, closed, bar: { on: fin.bar.on, result: fin.bar.result }, reel: fin.reel }, again && closed && !fin.bar.on && !fin.bar.result);
  check(`${name} 오류 없음`, '페이지 예외 0', errors.slice(0, 3), errors.length === 0);

  await ev(`(localStorage.removeItem('wildcrown.rush.v1'), localStorage.removeItem('wildcrown.contract.v1'), localStorage.removeItem('wildcrown.cards.v1'), 1)`);
  ws.close(); chrome.kill();
  await sleep(600);
  try { rmSync(dir, { recursive: true, force: true }); } catch { /* */ }
}
const pass = rows.filter((r) => r.ok).length;
writeFileSync(new URL(RESULT, OUT), JSON.stringify({ url: BASE, at: new Date().toISOString(), pass, total: rows.length, rows }, null, 1));
console.log(`${pass}/${rows.length}`);
process.exit(pass === rows.length ? 0 : 1);
