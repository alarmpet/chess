// 오늘의 계약(2026-11-20) 화면 검증: 메뉴에서 열기 · 같은 수에는 같은 수 · 결과 상자의 칸 줄 · 공유 · 첫 판만 기록.
// dev 서버(3000): node docs/qa/2026-11-20-daily-contract/verify-daily.mjs   (빌드판: WC_URL=http://localhost:4173/ WC_RESULT=result-build.json)
// 끝나는 국면은 이 스크립트가 게임의 규칙 · AI 로 그날의 세트에서 만든다(백이 한 수로 왕관을 완성하는 자리). 결정타는 진짜 누르기로 둔다.
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { chooseMove } from '../../../src/rules/ai.js';
import { RUNG_FULL, contractAiState, contractVerdict } from '../../../src/rules/contractGame.js';
import { dailyRecord, dailySet, dailyShareText, dayKey } from '../../../src/rules/dailyContract.js';

const KEY = dayKey();
const SET = dailySet(KEY);
// 그날의 세트로 AI 끼리 둬서, 백이 왕관 완성으로 이기는 판을 찾는다. 마지막 수(결정타)만 남겨 둔다.
function makeFixture() {
  for (let seed = 1; seed < 400; seed++) {
    const g = new Chess();
    let verdict = null;
    for (let ply = 0; ply < 60 && !g.isGameOver(); ply++) {
      const hist = g.history({ verbose: true });
      const m = chooseMove(g.fen(), { level: 'normal', contract: contractAiState(SET, hist, undefined, RUNG_FULL, g.turn(), null), seed: seed * 1000 + ply });
      if (!m) break;
      g.move(m);
      verdict = contractVerdict(SET, g.history({ verbose: true }), {});
      if (verdict.over) break;
    }
    const all = g.history({ verbose: true });
    const last = all[all.length - 1];
    if (verdict && verdict.over && verdict.reason === 'contract' && verdict.winner === 'w' && last.color === 'w' && !last.promotion && all.length >= 9) {
      return { seed, all, moves: all.slice(0, -1).map((m) => (m.promotion ? { from: m.from, to: m.to, promotion: m.promotion } : { from: m.from, to: m.to })), last: { from: last.from, to: last.to } };
    }
  }
  throw new Error('백이 왕관으로 이기는 판을 만들지 못했다');
}
const FIX = makeFixture();
const WANT_REC = dailyRecord(KEY, SET, FIX.all, 'w', { result: 'win', reason: 'contract' });
const WANT = { cells: WANT_REC.cells, turns: WANT_REC.turns, text: dailyShareText(WANT_REC, 2) };
const SEEN = {};
console.log('오늘', KEY, '세트', SET.id, '· 만든 판', FIX.all.length, '반수 (시드', FIX.seed + ')');

const OUT = new URL('./', import.meta.url);
const BASE = process.env.WC_URL || 'http://localhost:3000/';
const RESULT = process.env.WC_RESULT || 'result-daily.json';
mkdirSync(new URL('./shots/', OUT), { recursive: true });
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const rows = [];
const check = (item, want, got, ok) => { rows.push({ item, want, got, ok }); console.log(ok ? '✅' : '❌', item, '|', want, '|', typeof got === 'string' ? got : JSON.stringify(got)); };
const W = 'window.wizardChess';
// 백이 캥거루를, 흑이 판다를 하나씩 잡은 자리(p2nb: 미어캣 ×2 · 캥거루 · 판다) — 양쪽 다 보석 하나, 백 차례
const ONE_EACH = [['e2', 'e4'], ['b8', 'c6'], ['f1', 'b5'], ['a7', 'a6'], ['b5', 'c6'], ['d7', 'c6']];

for (const [port, name, w, h, touch] of [[9800, 'desk', 1280, 800, false], [9801, 'phone', 390, 844, true]]) {
  if (process.env.WC_ONLY && process.env.WC_ONLY !== name) continue;
  const dir = `${process.env.TEMP}/wc-daily-${name}`;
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
  await send('Page.addScriptToEvaluateOnNewDocument', { source: 'setInterval(() => { try { if (!sessionStorage.getItem("nopull")) window.wizardChess?.pullLever?.(); } catch (e) {} }, 120);' });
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
  const open = async ({ resume = null, games = 3, pot = 0, daily = null } = {}) => {
    await send('Page.navigate', { url: BASE });
    await sleep(700);
    await ev(`(() => { localStorage.setItem('wildcrown.contract.v1', JSON.stringify({ v: 1, on: true, games: ${games}, win: 0, loss: 0, draw: 0, byReason: {}, last: null, rung: 1, lossRun: 0, practice: 1, pot: ${pot} }));
      localStorage.removeItem('wildcrown.resume.v1'); localStorage.removeItem('wildcrown.daily.v1'); ${daily ? `localStorage.setItem('wildcrown.daily.v1', ${JSON.stringify(JSON.stringify(daily))});` : ''} ${resume ? `localStorage.setItem('wildcrown.resume.v1', ${JSON.stringify(JSON.stringify(resume))});` : ''} return 1; })()`);
    await send('Page.navigate', { url: BASE });
    await until(`${W}?.isStarted?.() === true && !${W}.debugBusy()`, 120000);
  };
  const reel = () => ev(`${W}.debugReel()`);
  const con = () => ev(`${W}.debugContract()`);
  /** 잭팟이 아닌 판이 나와 고르기가 뜰 때까지 연다(잭팟은 여덟 판에 한 번쯤 — 그때는 다시 연다). */
  const openToChoice = async (setId = null) => {
    for (let k = 0; k < 6; k++) {
      await open();
      if (setId) { await until(`${W}.debugReel().loaded`, 30000); await ev(`${W}.playReel(${JSON.stringify(setId)})`); }
      if (await until(`${W}.debugReel().choosing === true`, 30000)) return true;
    }
    return false;
  };

  const HIST = `(${W}.debugHistory().map((m) => m.from + m.to + (m.promotion || '')).join(' '))`;
  const hud = () => ev(`({ rival: document.querySelector('#contract-hud')?.textContent || '', shown: Boolean(document.querySelector('#contract-hud')) })`);
  const startDaily = async (shotName = null) => {
    // 메뉴를 열고(☰) 그 안의 진짜 단추를 누른다. 가려 있어 눌리지 않으면 click() 으로(그때는 표에 real:false 로 남는다).
    await until(`${W}.debugReel().phase === 'idle' && ${W}.debugReel().plays >= 1`, 40000);
    const playsBefore = await ev(`${W}.debugReel().plays`);
    const menu = await pressEl('#btn-mobile-controls');
    if (!menu.ok) await ev(`document.getElementById('btn-mobile-controls')?.click()`);
    const there = await until(`Boolean(document.getElementById('btn-daily'))`, 8000);
    await ev(`document.getElementById('btn-daily')?.scrollIntoView({ block: 'center' })`);
    await sleep(400);
    if (shotName) await shot(shotName);
    const real = await pressEl('#btn-daily');
    if (!real.ok) await ev(`document.getElementById('btn-daily')?.click()`);
    const ok = await until(`${W}.debugContract().daily === ${JSON.stringify(KEY)}`, 8000);
    const reelDone = await until(`${W}.debugReel().plays > ${playsBefore} && ${W}.debugReel().phase === 'idle' && !${W}.debugReel().active && ${W}.debugContract().revealed.every(Boolean)`, 40000);
    return { ok, there, menu: menu.ok, real: real.ok, reelDone };
  };
  /** 내 수를 정해진 규칙으로 고른다(SAN 가나다순 첫 수) — 두 번 둬도, 다른 기기에서 둬도 같은 수. */
  const playMine = async (turns) => {
    for (let t = 0; t < turns; t++) {
      await until(`${W}.debugHistory().length === ${t * 2} && !${W}.debugBusy()`, 40000);
      const fen = await ev(`(() => { const h = ${W}.debugHistory(); return h.length ? h[h.length - 1].after : null; })()`);
      const g = fen ? new Chess(fen) : new Chess();
      const m = g.moves({ verbose: true }).filter((x) => !x.promotion).sort((a, b) => (a.san < b.san ? -1 : 1))[0];
      await tap(m.from); await tap(m.to);
      await until(`${W}.debugHistory().length >= ${t * 2 + 2} && !${W}.debugBusy()`, 40000);
    }
    return ev(HIST);
  };

  // 1) 메뉴에서 연다: 그날의 세트 · 고정 상대 · 다시 돌리기와 걸기는 없다
  await open();
  const st0 = await ev(`${W}.dailyState()`);
  const started = await startDaily(`${name}-menu.jpg`);
  await until(`${W}.debugContract().revealed.every(Boolean)`, 30000);
  await sleep(600);
  const c1 = await con();
  const r1 = await reel();
  const h1 = await hud();
  await shot(`${name}-start.jpg`);
  check(`${name} 메뉴에서 연다`, `📅 오늘의 계약 단추 → 오늘(${KEY})의 세트 ${SET.id} · 상대 칸 고정 · 다시 돌리기 없음 · 걸기 없음 · HUD 에 「오늘의 계약」`,
    { started, state: st0, daily: c1.daily, set: c1.set, rung: c1.rung, offered: c1.offered, choosing: r1.choosing, wagerOpen: c1.wagerOpen, hud: /오늘의 계약/.test(h1.rival) },
    started.ok && started.real && st0.key === KEY && st0.set === SET.id && st0.done === false && c1.daily === KEY && c1.set === SET.id && c1.rung === RUNG_FULL && c1.offered === false && !r1.choosing && c1.wagerOpen === false && /오늘의 계약/.test(h1.rival));

  // 2) 같은 수를 두면 같은 수가 돌아온다: 세 차례를 두고, 새로 열어 똑같이 둔다. 다른 기기(데스크 ↔ 폰)와도 맞춘다.
  const first = await playMine(3);
  await open();
  await startDaily();
  await until(`${W}.debugContract().revealed.every(Boolean)`, 30000);
  const second = await playMine(3);
  check(`${name} 같은 수에는 같은 수`, '세 차례(6반수)를 두 번 뒀을 때 기보가 같다 · 앞 기기와도 같다', { first, second, other: SEEN.line || null },
    first.split(' ').length === 6 && first === second && (!SEEN.line || SEEN.line === first));
  SEEN.line = first;
  // 무르기는 없다
  const took = await ev(`${W}.takeBackMove()`);
  const after = (await ev(HIST)).split(' ').length;
  check(`${name} 무르지 않는다`, '오늘의 계약에서는 되돌리기가 먹지 않는다(6반수 그대로)', { took, plies: after }, after === 6);

  // 3) 끝까지: 어제도 둔 기록을 넣고, 한 수 남은 자리에서 이어 한다 → 결정타를 진짜 누르기로 둔다
  const yesterday = dayKey(Date.now() - 86400000);
  const store = { v: 1, days: { [yesterday]: { key: yesterday, set: 'p2nb', result: 'loss', reason: 'contract', plies: 20, turns: 10, hits: 1, cells: '⬜🟩' } }, streak: 1, best: 1, last: yesterday };
  const resume = { v: 1, gameId: 616161, color: 'w', rivalId: null, moves: FIX.moves, contract: SET.id, daily: KEY };
  await open({ resume, daily: store });
  const c3a = await con();
  await tap(FIX.last.from); await tap(FIX.last.to);
  const ended = await until(`${W}.debugContract().gameOver === true && ${W}.debugContract().end !== null`, 40000);
  await until(`Boolean(document.getElementById('contract-daily'))`, 15000);
  await sleep(1500);
  const c3 = await con();
  const box = await ev(`(() => { const d = document.getElementById('contract-daily'); if (!d) return null; const r = d.getBoundingClientRect(); return { head: d.querySelector('.cr-daily-head')?.textContent, rows: Array.from(d.querySelectorAll('.cr-daily-cells > div')).map((x) => Array.from(x.textContent).length), cells: d.querySelector('.cr-daily-cells')?.textContent, inside: r.top >= 0 && r.bottom <= innerHeight + 1, btnH: document.getElementById('contract-share')?.getBoundingClientRect().height }; })()`);
  const saved = await ev(`({ daily: JSON.parse(localStorage.getItem('wildcrown.daily.v1')), rung: JSON.parse(localStorage.getItem('wildcrown.contract.v1')).rung, resume: localStorage.getItem('wildcrown.resume.v1') })`);
  const calls = await ev(`${W}.debugRenderCalls()`);
  await shot(`${name}-result.jpg`);
  const day = KEY.slice(5).replace('-', '/');
  check(`${name} 이어 하기`, '다시 접속해도 같은 날의 판(날짜 열쇠 · 사다리 칸 1 이어도 상대는 고정 칸)', { daily: c3a.daily, rung: c3a.rung, storeRung: c3a.storeRung, set: c3a.set }, c3a.daily === KEY && c3a.rung === RUNG_FULL && c3a.storeRung === 1 && c3a.set === SET.id);
  check(`${name} 결과 상자`, `왕관 완성 → 📅 오늘의 계약 ${day} · 🔥 2일째 · 칸 줄(여덟 칸씩, 끝은 👑) · 단추 높이 40 이상 · 화면 안 · 드로우콜 100 이하`,
    { ended, end: c3.end && { result: c3.end.result, reason: c3.end.reason, daily: c3.end.daily && { first: c3.end.daily.first, streak: c3.end.daily.streak } }, box, calls },
    ended && c3.end.result === 'win' && c3.end.reason === 'contract' && c3.end.daily.first === true && c3.end.daily.streak === 2 && box && box.head.includes(`오늘의 계약 ${day}`) && /2일째/.test(box.head) && !/연습/.test(box.head)
      && box.cells === WANT.cells && box.rows.every((n) => n <= 8) && Array.from(box.cells).at(-1) === '👑' && box.btnH >= 40 && box.inside && calls <= 100);
  check(`${name} 저장`, '그날의 기록이 남고 연속 2일 · 사다리 칸은 그대로(1 — 이겨도 오르지 않는다) · 이어 하기 기록은 지워짐',
    { today: saved.daily?.days?.[KEY], streak: saved.daily?.streak, rung: saved.rung, resume: saved.resume },
    saved.daily?.days?.[KEY]?.cells === WANT.cells && saved.daily.days[KEY].turns === WANT.turns && saved.daily.streak === 2 && saved.daily.best === 2 && saved.rung === 1 && saved.resume === null);

  // 4) 공유 단추: 진짜 누르기 → 글자가 나간다(데스크는 복사, 폰은 공유 창 또는 복사). 글에 주소 · 이름이 없다
  await ev(`(() => { window.__shared = null; window.__copied = null; try { navigator.share = async (d) => { window.__shared = d.text; }; } catch (e) {} try { const w = navigator.clipboard.writeText.bind(navigator.clipboard); navigator.clipboard.writeText = async (t) => { window.__copied = t; try { await w(t); } catch (e) {} }; } catch (e) {} return 1; })()`);
  let pressed = await pressEl('#contract-share');
  let cover = null;
  if (!pressed.ok) {
    // 무엇이 가리고 있는지 적고, 그것을 닫은 뒤 다시 누른다
    cover = await ev(`(() => { const b = document.getElementById('contract-share'); if (!b) return 'no button'; const r = b.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return t ? (t.id || t.className || t.tagName).toString().slice(0, 80) : 'none'; })()`);
    await ev(`(() => { const b = document.getElementById('contract-share'); const r = b.getBoundingClientRect(); const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); t?.click?.(); return 1; })()`);
    await sleep(1200);
    pressed = await pressEl('#contract-share');
  }
  await until(`/복사했어요|보냈어요|못했어요/.test(document.getElementById('contract-share')?.textContent || '')`, 6000);
  const sh = await ev(`({ label: document.getElementById('contract-share')?.textContent, shared: window.__shared, copied: window.__copied })`);
  await shot(`${name}-shared.jpg`);
  const out = sh.shared || sh.copied || '';
  check(`${name} 공유`, `단추를 진짜로 눌러 글이 나간다 · 글 = 「${WANT.text.split('\n')[1]}」 + 칸 줄 · 주소와 이름 없음`, { pressed: pressed.ok, cover, label: sh.label, how: sh.shared ? 'share' : sh.copied ? 'copy' : 'none', text: out },
    pressed.ok && out === WANT.text && !/http|@|\.com/.test(out) && /복사했어요|보냈어요/.test(sh.label || ''));

  // 5) 같은 날 다시 두면 연습: 기록은 첫 판 그대로
  const lossFix = { v: 1, gameId: 717171, color: 'w', rivalId: null, moves: FIX.moves, contract: SET.id, daily: KEY };
  await open({ resume: lossFix, daily: saved.daily });
  const st5 = await ev(`${W}.dailyState()`);
  await tap(FIX.last.from); await tap(FIX.last.to);
  await until(`${W}.debugContract().gameOver === true && ${W}.debugContract().end !== null`, 40000);
  await until(`Boolean(document.getElementById('contract-daily'))`, 15000);
  const again = await ev(`({ head: document.querySelector('#contract-daily .cr-daily-head')?.textContent, first: ${W}.debugContract().end.daily.first, streak: ${W}.debugContract().end.daily.streak, store: JSON.parse(localStorage.getItem('wildcrown.daily.v1')) })`);
  check(`${name} 다시 두면 연습`, '메뉴 상태가 「오늘 뒀음」 · 결과 상자에 「연습」 · 기록과 연속 일수는 그대로', { done: st5.done, streak: st5.streak, again: { head: again.head, first: again.first, streak: again.streak } },
    st5.done === true && st5.streak === 2 && again.first === false && /연습/.test(again.head || '') && again.streak === 2 && again.store.streak === 2 && Object.keys(again.store.days).length === 2);

  check(`${name} 오류 없음`, '페이지 예외 0', errors.slice(0, 3), errors.length === 0);
  ws.close(); chrome.kill();
  await sleep(600);
}
const pass = rows.filter((r) => r.ok).length;
writeFileSync(new URL(RESULT, OUT), JSON.stringify({ url: BASE, at: new Date().toISOString(), key: KEY, set: SET.id, fixturePlies: FIX.moves.length + 1, pass, total: rows.length, rows }, null, 1));
console.log(`${pass}/${rows.length}`);
process.exit(pass === rows.length ? 0 : 1);
