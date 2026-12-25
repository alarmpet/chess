// 3대 3 소환전(?lab=trio, 2026-11-24) 화면 검증: 판 차리기 · 한 판 끝까지 · 한 판 더 · 조커 낙하.
// dev 서버(3000): node docs/qa/2026-11-24-trio/verify-trio.mjs   (빌드판: WC_URL=http://localhost:4173/ WC_RESULT=result-build.json)
// 내 수는 게임의 AI(보통 단계)가 고르고, 그 수를 판 위의 칸을 진짜로 눌러 둔다. 조커 판은 「잡히지 않게 피하는」 수로 25반수를 넘긴다.
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { chooseMove } from '../../../src/rules/ai.js';
import { TRIO_HILL_AT, openTrio } from '../../../src/rules/trioGame.js';

const OUT = new URL('./', import.meta.url);
const BASE = (process.env.WC_URL || 'http://localhost:3000/') + '?lab=trio';
const RESULT = process.env.WC_RESULT || 'result-trio.json';
mkdirSync(new URL('./shots/', OUT), { recursive: true });
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const rows = [];
const check = (item, want, got, ok) => { rows.push({ item, want, got, ok }); console.log(ok ? '✅' : '❌', item, '|', want, '|', typeof got === 'string' ? got : JSON.stringify(got)); };
const W = 'window.wizardChess';
const goalsOf = (cap) => ({ goals: [{ type: '*', count: 1 }, { type: '*', count: 1 }], need: 2, counts: { w: [cap.w > 0 ? 1 : 0, cap.w > 1 ? 1 : 0], b: [cap.b > 0 ? 1 : 0, cap.b > 1 ? 1 : 0] } });

// mid = 위쪽 단추 줄이 두 줄로 접히는 폭(사용자가 보낸 화면, 2026-11-24: 막대가 단추를 덮었다)
for (const [port, name, w, h, touch] of [[9860, 'desk', 1280, 800, false], [9862, 'mid', 650, 800, false], [9861, 'phone', 390, 844, true]]) {
  if (process.env.WC_ONLY && process.env.WC_ONLY !== name) continue;
  const dir = `${process.env.TEMP}/wc-trio-${name}`;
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
  const pressEl = async (sel) => {
    const p = await ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const top = document.elementFromPoint(x, y); return { x, y, hit: Boolean(top && (top === el || el.contains(top))) }; })()`);
    if (!p || !p.hit) return { ok: false, ...p };
    await press(p.x, p.y);
    return { ok: true, ...p };
  };
  const tap = async (sq) => { const p = await ev(`${W}.debugSquareClient(${8 - Number(sq[1])}, ${sq.charCodeAt(0) - 97})`); await press(p.x, p.y); };
  const st = () => ev(`${W}.debugTrio()`);
  /** 점수판의 자리와 글자 + 위쪽 단추를 덮는지(단추마다 겹치는 넓이) */
  const hud = () => ev(`(() => { const s = ${W}.debugTrio().screen; const b = document.getElementById('trio-board').getBoundingClientRect();
    const covers = [...document.querySelectorAll('#hud-top button, #hud-top .turn-indicator, #hud-top #hud-left > *')].filter((el) => { const r = el.getBoundingClientRect(); if (!r.width || !r.height) return false;
      return Math.min(r.right, b.right) - Math.max(r.left, b.left) > 2 && Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 2; }).map((el) => el.id || el.className || el.tagName);
    const f = document.querySelector('#trio-board .tb-foot'); const clipped = f.scrollWidth > f.clientWidth + 1 || [...f.children].some((c) => { const r = c.getBoundingClientRect(); return r.width > 0 && (r.left < b.left - 1 || r.right > b.right + 1); });
    return { ...s, covers, clipped, lever: Boolean(document.getElementById('summon-lever')), size: [innerWidth, innerHeight] }; })()`);
  const idle = `!${W}.debugBusy()`;
  const myTurn = `${W}.debugTrio().fen.split(' ')[1] === 'w' && ${idle}`;
  const open = async () => {
    await send('Page.navigate', { url: BASE });
    await until(`${W}?.isStarted?.() === true && ${W}.debugTrio().hud && ${W}.debugTrio().state === 'playing' && ${idle}`, 120000);
    await until(`!${W}.debugTrio().screen.intro`, 15000);   // 세 칸 릴이 걷힌다
    await sleep(500);
  };
  /** 한 판을 둔다. pick(상태) 가 내 수를 고른다. stop(상태) 가 참이면 멈춘다. 처음 잡힌 순간의 점수판을 firstLoss 에 남긴다. */
  let firstLoss = null;
  const playGame = async (pick, stop = () => false) => {
    for (let turns = 0; turns < 40; turns++) {
      await until(`${W}.debugTrio().state !== 'playing' || (${myTurn}) || (${W}.debugTrio().screen?.flashing > 0)`, 60000);
      if (!firstLoss) { const f = await ev(`${W}.debugTrio().screen`); if (f?.flashing > 0) { firstLoss = { bands: f.bands, flashing: f.flashing, toast: f.toast, faces: f.faces }; await shot(`${name}-captured.jpg`); } }
      await until(`${W}.debugTrio().state !== 'playing' || (${myTurn})`, 60000);
      const s = await st();
      if (s.state !== 'playing' || stop(s)) return s;
      const m = pick(s);
      if (!m) return s;
      await tap(m.from); await tap(m.to);
      await until(`${W}.debugTrio().plies > ${s.plies} || ${W}.debugTrio().state !== 'playing'`, 20000);
    }
    return st();
  };
  const best = (s) => chooseMove(s.fen, { level: 'normal', contract: goalsOf(s.captures) });
  /** 잡지 않고, 둔 뒤에 상대가 잡을 수 없는 수(없으면 잡지 않는 아무 수). 조커 칸이 있으면 그 칸으로 가는 안전한 수가 먼저. */
  const dodge = (s) => {
    const g = openTrio(s.fen);
    const quiet = g.moves({ verbose: true }).filter((m) => !m.captured);
    const safe = quiet.filter((m) => { const p = openTrio(s.fen); p.move(m); return !p.moves({ verbose: true }).some((x) => x.captured); });
    const pool = safe.length ? safe : quiet;
    const toHill = s.hill ? pool.find((m) => m.to === s.hill.sq) : null;
    const stay = s.hill && g.get(s.hill.sq)?.color === 'w' ? pool.find((m) => m.from !== s.hill.sq) : null;
    const m = toHill || stay || pool[Math.floor(pool.length / 2)];
    return m ? { from: m.from, to: m.to } : null;
  };

  await send('Page.navigate', { url: BASE });
  await sleep(700);
  // 보통 판의 저장을 일부러 남겨 둔다 — 3대 3 은 그것을 불러오지 않아야 한다(11-24 사용자 캡처: 판에 흑 말이 열여섯)
  const before = await ev(`(() => { localStorage.removeItem('wildcrown.trio.v1'); localStorage.setItem('wildcrown.resume.v1', JSON.stringify({ v: 1, gameId: 5, color: 'w', rivalId: null, moves: [{ from: 'e2', to: 'e4' }, { from: 'e7', to: 'e5' }] })); return { skill: localStorage.getItem('wildcrown.skill.v1'), resume: localStorage.getItem('wildcrown.resume.v1') }; })()`);
  await send('Page.navigate', { url: BASE });
  await until(`${W}?.isStarted?.() === true && ${W}.debugTrio().screen?.intro === true`, 120000);
  await sleep(1500);   // 세 칸이 다 멈춘 때
  await shot(`${name}-reel.jpg`);
  const reel = await ev(`({ names: document.querySelector('#trio-intro .ti-names').textContent, rule: document.querySelector('#trio-intro .ti-rule').textContent, reels: document.querySelectorAll('#trio-intro .ti-reel.hit').length })`);
  await until(`!${W}.debugTrio().screen.intro && !${W}.debugBusy()`, 15000);
  await sleep(500);
  check(`${name} 세 칸 릴`, '판을 열면 화면 가운데에 릴 셋이 돌다 멈추고 말 이름 셋과 이기는 법이 보인다', reel, reel.reels === 3 && reel.names.split('·').length === 3 && /둘을 먼저/.test(reel.rule));

  // 1) 판 차리기
  const s0 = await st();
  const h0 = await hud();
  const g0 = openTrio(s0.fen);
  const pcs = g0.board().flat().filter(Boolean);
  const kinds = (c) => pcs.filter((p) => p.color === c).map((p) => p.type).sort().join('');
  const calls0 = await ev(`${W}.debugRenderCalls()`);
  const contractOff = await ev(`!${W}.isContractOn()`);
  const pill = await ev(`[...document.querySelectorAll('body *')].some((el) => el.children.length === 0 && /쉬운 상대예요/.test(el.textContent || '') && el.getBoundingClientRect().width > 0)`);
  await shot(`${name}-start.jpg`);
  check(`${name} 판 차리기`, '?lab=trio → 말 여섯(셋씩, 같은 종류) · 킹 없음 · 계약전 꺼짐 · 점수판(보석 ◇◇ / ◇◇ · 말 셋 그림과 「양쪽 모두 이 셋」 · 조커 칸이 언제 생기고 어떻게 이기는지)이 위쪽 단추를 덮지 않고 화면 안 · 레버 단추 없음 · 드로우콜 100 이하',
    { types: s0.types, fen: s0.fen, easyPill: pill, pieces: pcs.length, white: kinds('w'), black: kinds('b'), contractOff, hud: h0, calls: calls0 },
    s0.state === 'playing' && pcs.length === 6 && kinds('w') === kinds('b') && kinds('w').length === 3 && !pcs.some((p) => p.type === 'k') && contractOff && !pill && h0.on && !h0.lever && h0.inside && h0.covers.length === 0 && h0.clipped === false && h0.rect.y >= h0.hudBottom && h0.cards === 3 && /13차례 뒤 가운데에 조커 칸/.test(h0.joker) && /두 번 버티면 승리/.test(h0.joker) && h0.gems.join('|') === '◇◇|◇◇' && calls0 <= 100);

  // 2) 한 판 끝까지(내 수는 AI 가 고른다)
  const t0 = Date.now();
  await playGame(best);
  const ended = await until(`${W}.debugTrio().state === 'finished' && document.getElementById('checkmate-overlay').classList.contains('visible')`, 120000);
  await sleep(1000);
  const end = await st();
  const banner = await ev(`({ title: document.getElementById('checkmate-title').textContent, sub: document.getElementById('checkmate-subtitle').textContent, crown: document.getElementById('checkmate-crown').textContent })`);
  const stores = await ev(`({ resume: localStorage.getItem('wildcrown.resume.v1'), skill: localStorage.getItem('wildcrown.skill.v1') })`);
  const callsEnd = await ev(`${W}.debugRenderCalls()`);
  const hEnd = await hud();
  await shot(`${name}-end.jpg`);
  check(`${name} 한 판 끝까지`, '둘 먼저 잡거나 조커 · 결과 창이 뜬다 · 기록에 끝난 판 1 · 남아 있던 보통 판의 저장 · 실력 점수는 건드리지 않음 · 보석 칸이 잡은 동물 얼굴 · 카드의 띠가 잡힌 말 수와 같음 · 드로우콜 100 이하',
    { ended, seconds: Math.round((Date.now() - t0) / 1000), reason: end.last?.reason, winner: end.last?.winner, captures: end.captures, plies: end.plies, banner, store: { started: end.store.started, finished: end.store.finished, last: end.store.last }, stores, calls: callsEnd, gems: hEnd.gems, faces: hEnd.faces, bands: hEnd.bands },
    ended && hEnd.gems.join('').split('◆').length - 1 === end.captures.w + end.captures.b && hEnd.faces[0] + hEnd.faces[1] === end.captures.w + end.captures.b
      && hEnd.bands.join('').replace(/-/g, '').length === end.captures.w + end.captures.b && ['trio', 'hill', 'stuck', 'limit'].includes(end.last?.reason) && end.store.finished === 1 && end.store.started === 1 && Boolean(banner.title) && stores.resume === before.resume && stores.skill === before.skill && callsEnd <= 100);

  check(`${name} 무엇을 잡았나`, '잡힌 순간 그 말의 카드가 흑백으로 점멸하고 잡힌 쪽의 띠(백 = 흰 · 흑 = 검은)가 둘린다 · 「…잡았어요 / 잡혔어요」 알림', firstLoss || '잡기를 보지 못했다',
    Boolean(firstLoss) && firstLoss.flashing >= 1 && firstLoss.bands.some((b) => b !== '--') && /잡았어요|잡혔어요/.test(firstLoss.toast));

  // 3) 한 판 더
  await until(`!document.body.classList.contains('fx-hold')`, 15000);
  await sleep(300);
  const again = await pressEl('#btn-checkmate-newgame');
  await until(`${W}.debugTrio().state === 'playing' && ${W}.debugTrio().plies === 0`, 20000);
  await until(`!${W}.debugTrio().screen.intro`, 15000);
  await sleep(500);
  const s4 = await st();
  await shot(`${name}-again.jpg`);
  check(`${name} 한 판 더`, '결과 창의 「새 판」을 진짜로 누르면 새로 뽑은 3대 3 판(카드 띠 · 얼굴은 비워짐) · 기록의 again 1 · started 2', { pressed: again.ok, types: s4.types, bands: s4.screen?.bands, faces: s4.screen?.faces, store: { started: s4.store.started, again: s4.store.again } },
    again.ok && s4.screen?.bands.every((b) => b === '--') && s4.screen?.faces.every((n) => n === 0) && s4.state === 'playing' && s4.store.again === 1 && s4.store.started === 2 && openTrio(s4.fen).board().flat().filter(Boolean).length === 6);

  // 4) 조커 낙하: 잡히지 않게 피하며 25반수를 넘긴다(상대가 잡아 버리면 새 판으로 다시 — 열네 판까지)
  let joker = null;
  for (let tries = 1; tries <= 14 && !joker; tries++) {
    if (tries > 1 || s4.state !== 'playing') await open();
    const s = await playGame(dodge, (x) => Boolean(x.hill));
    if (s.hill) {
      await sleep(1600);
      const toast = await ev(`document.getElementById('trio-toast').textContent`);
      const hj = await hud();
      const s5 = await st();
      await shot(`${name}-joker.jpg`);
      joker = { tries, plies: s5.plies, hill: s5.hill, toast, board: { rule: hj.rule, joker: hj.joker, covers: hj.covers, clipped: hj.clipped }, calls: await ev(`${W}.debugRenderCalls()`) };
      // 조커 뒤를 끝까지: 판이 끝나야 한다(조커 칸 · 잡기 · 연장 상한)
      await playGame(dodge);
      const done = await until(`${W}.debugTrio().state === 'finished'`, 120000);
      await sleep(1200);
      const s6 = await st();
      await shot(`${name}-joker-end.jpg`);
      joker.end = { done, reason: s6.last?.reason, winner: s6.last?.winner, plies: s6.plies };
    }
  }
  check(`${name} 조커 낙하`, `${TRIO_HILL_AT}반수 뒤 가운데 칸에 조커 표시(고리 · 빛기둥 · 별)와 알림 · 그 뒤 판이 끝난다 · 드로우콜 100 이하`, joker || '열네 판 안에 25반수를 넘기지 못했다',
    Boolean(joker) && joker.plies >= TRIO_HILL_AT && joker.hill.mark === true && ['d4', 'e4', 'd5', 'e5'].includes(joker.hill.sq) && /조커/.test(joker.board.rule) && joker.board.covers.length === 0 && joker.board.clipped === false && joker.calls <= 100 && joker.end?.done === true);

  check(`${name} 오류 없음`, '페이지 예외 0', errors.slice(0, 3), errors.length === 0);
  await ev(`(() => { localStorage.removeItem('wildcrown.trio.v1'); localStorage.removeItem('wildcrown.resume.v1'); return 1; })()`);
  ws.close(); chrome.kill();
  await sleep(600);
}
const pass = rows.filter((r) => r.ok).length;
writeFileSync(new URL(`./${RESULT}`, OUT), JSON.stringify({ url: BASE, at: new Date().toISOString(), pass, total: rows.length, rows }, null, 1));
console.log(`${pass}/${rows.length}`);
process.exit(pass === rows.length ? 0 : 1);
