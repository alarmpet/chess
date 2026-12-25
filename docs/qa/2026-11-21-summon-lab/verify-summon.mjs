// 슬롯 소환전 1단계(?lab=summon, 2026-11-21) 화면 검증: 판 차리기 · 군단 릴 · 레버를 진짜로 눌러 증원 · 상대의 레버 · 판 끝 · 「한 판 더」 기록.
// dev 서버(3000): node docs/qa/2026-11-21-summon-lab/verify-summon.mjs   (빌드판: WC_URL=http://localhost:4173/ WC_RESULT=result-build.json)
// 내 수는 게임의 AI(보통 단계, 소환전 목표)가 고르고, 그 수를 판 위의 칸을 진짜로 눌러 둔다.
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { chooseMove } from '../../../src/rules/ai.js';
import { SUMMON_ARMIES, summonAiContract } from '../../../src/rules/summonGame.js';

const OUT = new URL('./', import.meta.url);
const BASE = (process.env.WC_URL || 'http://localhost:3000/') + '?lab=summon';
const RESULT = process.env.WC_RESULT || 'result-summon.json';
mkdirSync(new URL('./shots/', OUT), { recursive: true });
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const rows = [];
const check = (item, want, got, ok) => { rows.push({ item, want, got, ok }); console.log(ok ? '✅' : '❌', item, '|', want, '|', typeof got === 'string' ? got : JSON.stringify(got)); };
const W = 'window.wizardChess';

for (const [port, name, w, h, touch] of [[9820, 'desk', 1280, 800, false], [9821, 'phone', 390, 844, true]]) {
  if (process.env.WC_ONLY && process.env.WC_ONLY !== name) continue;
  const dir = `${process.env.TEMP}/wc-summon-${name}`;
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
  const shot = async (file) => { const s = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); try { writeFileSync(new URL(`./shots/${file}`, OUT), Buffer.from(s.result.data, 'base64')); } catch (e) { console.log('⚠️ 캡처를 못 씀', file); } };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: touch ? 2 : 1, mobile: touch });
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const press = async (x, y) => {
    if (touch) { await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    else { await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 }); }
    await sleep(140);
  };
  /** 선택자의 가운데를 진짜로 누른다. 화면 밖이거나 다른 것에 가려 있으면 누르지 않고 false. */
  const pressEl = async (sel) => {
    const p = await ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const top = document.elementFromPoint(x, y); return { x, y, w: r.width, h: r.height, hit: Boolean(top && (top === el || el.contains(top))), inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 }; })()`);
    if (!p || !p.hit || !p.inside) return { ok: false, ...p };
    await press(p.x, p.y);
    return { ok: true, ...p };
  };
  const tap = async (sq) => { const p = await ev(`${W}.debugSquareClient(${8 - Number(sq[1])}, ${sq.charCodeAt(0) - 97})`); await press(p.x, p.y); };
  const sm = () => ev(`${W}.debugSummon()`);
  const pieces = () => ev(`(() => { const f = ${W}.debugSummon().fen.split(' ')[0]; return f.replace(/[^a-zA-Z]/g, '').length; })()`);
  const lever = () => ev(`(() => { const b = document.getElementById('summon-lever'); const r = b.getBoundingClientRect(); const bar = document.getElementById('summon-bar').getBoundingClientRect();
    return { on: b.classList.contains('on'), ready: b.classList.contains('ready'), text: b.textContent, h: Math.round(r.height), inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
      barInside: bar.left >= 0 && bar.right <= innerWidth, gems: [...document.querySelectorAll('#summon-bar .sb-gems')].map((x) => x.textContent) }; })()`);
  const idle = `!${W}.debugBusy() && !${W}.debugSummon().busy`;

  await send('Page.navigate', { url: BASE });
  await sleep(700);
  const before = await ev(`(() => { localStorage.removeItem('wildcrown.summon.v1'); localStorage.removeItem('wildcrown.resume.v1'); return { skill: localStorage.getItem('wildcrown.skill.v1') }; })()`);
  await send('Page.navigate', { url: BASE });
  await until(`${W}?.isStarted?.() === true && ${W}.debugSummon().hud && ${idle}`, 120000);
  await sleep(2600);   // 군단 릴이 멈추고 알림이 지나간다
  // 1) 판 차리기
  const s0 = await sm();
  const n0 = await pieces();
  const lv0 = await lever();
  const g0 = new Chess(s0.fen);
  const mirror = g0.board().every((row, r) => row.every((p, c) => { const q = g0.board()[7 - r][c]; return (!p && !q) || (p && q && p.type === q.type && p.color !== q.color); }));
  const contractOff = await ev(`!${W}.isContractOn()`);
  await shot(`${name}-start.jpg`);
  check(`${name} 판 차리기`, '?lab=summon → 소환전 · 군단 하나 · 킹 둘 + 말 열(양쪽 같은 군단, 거울) · 계약전 꺼짐 · 레버 단추는 보이되 「잡으면 충전」',
    { army: s0.army, state: s0.state, pieces: n0, mirror, contractOff, lever: lv0 },
    s0.state === 'playing' && Boolean(SUMMON_ARMIES[s0.army]) && n0 === 12 && mirror && contractOff && lv0.on && !lv0.ready && /충전/.test(lv0.text) && lv0.inside && lv0.barInside && lv0.gems.join('|') === '○○○|○○○');

  // 2) 둔다: 내 레버가 찰 때까지
  let pulledMine = null;
  let sawAiPull = null;
  let turns = 0;
  for (; turns < 40; turns++) {
    await until(`(${W}.debugSummon().state !== 'playing') || (${W}.debugTurn?.() ?? ${W}.debugSummon().fen.split(' ')[1]) === 'w' && ${idle}`, 60000);
    const s = await sm();
    if (s.state !== 'playing') break;
    if (s.pulls.b > 0 && !sawAiPull) sawAiPull = { at: s.plies, last: s.last, pulls: s.pulls };
    if (s.ready && !pulledMine) {
      const lv = await lever();
      await shot(`${name}-lever-ready.jpg`);
      const n1 = await pieces();
      const pr = await pressEl('#summon-lever');
      const spun = await until(`${W}.debugSummon().busy`, 3000, 20);
      await until(idle, 15000);
      await sleep(900);
      const s2 = await sm();
      const n2 = await pieces();
      await shot(`${name}-lever-drop.jpg`);
      const back = (s2.last?.squares || []).every((sq) => sq[1] === '1' || sq[1] === '2');
      pulledMine = { lever: lv, pressed: pr.ok, spun, drop: s2.last, before: n1, after: n2, turn: s2.fen.split(' ')[1], plies: [s.plies, s2.plies], ready: s2.ready };
      check(`${name} 레버를 진짜로 눌러 증원`, '잡으면 레버가 빛남(「레버!」 · 높이 76 이상) → 눌러 릴이 돈다 → 뒷줄에 한 마리(★ 면 둘) · 아직 내 차례(공짜) · 다시 누를 수 없음',
        pulledMine, lv.ready && /레버/.test(lv.text) && lv.h >= 76 && pr.ok && spun && s2.last?.color === 'w' && n2 - n1 === s2.last.squares.length && n2 > n1 && back && s2.fen.split(' ')[1] === 'w' && s2.plies === s.plies && !s2.ready);
    }
    const s3 = await sm();
    if (s3.state !== 'playing') break;
    const g = new Chess(s3.fen);
    const m = chooseMove(s3.fen, { level: 'normal', contract: summonAiContract(s3.captures, s3.plies) });
    if (!m || g.turn() !== 'w') break;
    await tap(m.from); await tap(m.to);
    await until(`${W}.debugSummon().plies > ${s3.plies} || ${W}.debugSummon().state !== 'playing'`, 20000);
  }
  if (!pulledMine) check(`${name} 레버를 진짜로 눌러 증원`, '잡으면 레버가 빛난다', { turns }, false);
  check(`${name} 상대도 레버를 당긴다`, '상대가 잡으면 제 차례에 저절로 당기고 이어서 둔다(흑 증원)', sawAiPull || (await sm()).pulls, Boolean(sawAiPull) || (await sm()).pulls.b > 0);

  // 3) 판 끝
  const ended = await until(`${W}.debugSummon().state === 'finished' && document.getElementById('checkmate-overlay').classList.contains('visible')`, 120000);
  await sleep(1200);
  const end = await sm();
  const banner = await ev(`({ title: document.getElementById('checkmate-title').textContent, sub: document.getElementById('checkmate-subtitle').textContent, crown: document.getElementById('checkmate-crown').textContent })`);
  const calls = await ev(`${W}.debugRenderCalls()`);
  const stores = await ev(`({ resume: localStorage.getItem('wildcrown.resume.v1'), skill: localStorage.getItem('wildcrown.skill.v1') })`);
  await shot(`${name}-end.jpg`);
  check(`${name} 판 끝`, '셋을 먼저 잡거나 상한 · 결과 창에 왕관/상대가 왕관/무승부와 「말 셋」 · 기록에 끝난 판 1 · 이어 하기 · 실력 점수는 건드리지 않음 · 드로우콜 100 이하',
    { ended, captures: end.captures, plies: end.plies, banner, store: { started: end.store.started, finished: end.store.finished, last: end.store.last, pulls: end.store.pulls, aiPulls: end.store.aiPulls }, stores, calls, turns },
    ended && end.store.finished === 1 && end.store.started === 1 && /왕관|무승부/.test(banner.title) && stores.resume === null && stores.skill === before.skill && calls <= 100);

  // 4) 한 판 더
  // 결정타 연출 동안 결과 창이 가려져 있다(스펙터클 11-23) — 걷힌 뒤에 누른다
  await until(`!document.body.classList.contains('fx-hold')`, 15000);
  await sleep(300);
  const again = await pressEl('#btn-checkmate-newgame');
  await until(`${W}.debugSummon().state === 'playing' && ${W}.debugSummon().plies === 0`, 20000);
  await sleep(2600);
  const s4 = await sm();
  await shot(`${name}-again.jpg`);
  check(`${name} 한 판 더`, '결과 창의 「새 판」을 진짜로 누르면 새 군단 판 · 기록의 again 1 · started 2', { pressed: again.ok, army: s4.army, store: { started: s4.store.started, again: s4.store.again, quitMid: s4.store.quitMid }, pieces: await pieces() },
    again.ok && s4.state === 'playing' && s4.store.again === 1 && s4.store.started === 2 && (await pieces()) === 12);

  check(`${name} 오류 없음`, '페이지 예외 0', errors.slice(0, 3), errors.length === 0);
  await ev(`(() => { localStorage.removeItem('wildcrown.summon.v1'); return 1; })()`);
  ws.close(); chrome.kill();
  await sleep(600);
}
const pass = rows.filter((r) => r.ok).length;
writeFileSync(new URL(RESULT, OUT), JSON.stringify({ url: BASE, at: new Date().toISOString(), pass, total: rows.length, rows }, null, 1));
console.log(`${pass}/${rows.length}`);
process.exit(pass === rows.length ? 0 : 1);
