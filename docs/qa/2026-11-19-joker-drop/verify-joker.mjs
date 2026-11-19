// 조커 낙하 + 판돈 이월(2026-11-19) 화면 검증: 차례 상한에서 보석이 같으면 조커가 떨어지고, 지키면 이기고, 연장도 끝나면 판돈이 넘어간다.
// dev 서버(3000): node docs/qa/2026-11-19-joker-drop/verify-joker.mjs   (빌드판: WC_URL=http://localhost:4173/ WC_RESULT=result-build.json)
// 국면은 gen-fixtures.mjs 가 게임의 규칙 · AI 로 만든 것(fixtures.json)을 이어 하기 기록으로 넣는다. 마지막 수는 게임 속 AI 가 둔다.
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import { CONTRACT_COINS, HILL_HOLD, HILL_OVERTIME, HILL_SQUARES, JACKPOT_COIN_MULT } from '../../../src/rules/contractGame.js';
const FIX = JSON.parse(readFileSync(new URL('./fixtures.json', import.meta.url), 'utf8'));

const OUT = new URL('./', import.meta.url);
const BASE = process.env.WC_URL || 'http://localhost:3000/';
const RESULT = process.env.WC_RESULT || 'result-joker.json';
mkdirSync(new URL('./shots/', OUT), { recursive: true });
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const rows = [];
const check = (item, want, got, ok) => { rows.push({ item, want, got, ok }); console.log(ok ? '✅' : '❌', item, '|', want, '|', typeof got === 'string' ? got : JSON.stringify(got)); };
const W = 'window.wizardChess';
// 백이 캥거루를, 흑이 판다를 하나씩 잡은 자리(p2nb: 미어캣 ×2 · 캥거루 · 판다) — 양쪽 다 보석 하나, 백 차례
const ONE_EACH = [['e2', 'e4'], ['b8', 'c6'], ['f1', 'b5'], ['a7', 'a6'], ['b5', 'c6'], ['d7', 'c6']];

for (const [port, name, w, h, touch] of [[9790, 'desk', 1280, 800, false], [9791, 'phone', 390, 844, true]]) {
  if (process.env.WC_ONLY && process.env.WC_ONLY !== name) continue;
  const dir = `${process.env.TEMP}/wc-joker-${name}`;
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
  const open = async ({ resume = null, games = 3, pot = 0 } = {}) => {
    await send('Page.navigate', { url: BASE });
    await sleep(700);
    await ev(`(() => { localStorage.setItem('wildcrown.contract.v1', JSON.stringify({ v: 1, on: true, games: ${games}, win: 0, loss: 0, draw: 0, byReason: {}, last: null, rung: 2, lossRun: 0, practice: 1, pot: ${pot} }));
      localStorage.removeItem('wildcrown.resume.v1'); ${resume ? `localStorage.setItem('wildcrown.resume.v1', ${JSON.stringify(JSON.stringify(resume))});` : ''} return 1; })()`);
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

  const rec = (f) => ({ v: 1, gameId: 515151, color: 'w', rivalId: null, moves: f.moves, contract: f.set });
  const hudText = () => ev(`({ hill: document.querySelector('#contract-hud .ch-hill')?.textContent || '', hillShown: getComputedStyle(document.querySelector('#contract-hud .ch-hill') || document.body).display !== 'none', turns: document.querySelector('#contract-hud .ch-turns')?.textContent || '', hint: document.querySelector('#contract-hud .ch-hint.on')?.textContent || '' })`);

  // 1) 조커가 떨어진다: 47반수째에서 이어 하면 AI 가 48번째 수를 두고, 보석이 같으니 연장
  await open({ resume: rec(FIX.drop) });
  const dropped = await until(`${W}.debugContract().hill !== null && !${W}.debugBusy()`, 60000);
  await sleep(900);
  const c1 = await con();
  const h1 = await hudText();
  const calls = await ev(`${W}.debugRenderCalls()`);
  await shot(`${name}-drop.jpg`);
  check(`${name} 조커 낙하`, `48반수 뒤 판이 끝나지 않고 가운데 빈 칸에 조커 · 판 위 표시 · HUD 「연장 ${HILL_OVERTIME / 2}」 · 규칙 한 줄 · 드로우콜 100 이하`,
    { dropped, plies: (await ev(`${W}.debugHistory().length`)), hill: c1.hill, gameOver: c1.gameOver, hud: h1, calls },
    dropped && c1.gameOver === false && HILL_SQUARES.includes(c1.hill.sq) && c1.hill.mark === true && c1.hill.left === HILL_OVERTIME && h1.hillShown && /연장/.test(h1.hill) && h1.turns === `연장 ${HILL_OVERTIME / 2}` && /조커 낙하/.test(h1.hint) && calls <= 100);

  // 내 말을 조커 칸에 올려 본다(갈 수 있는 말이 있을 때): HUD 가 「내 말 버팀」으로 바뀐다
  const sq = c1.hill.sq;
  const fen = await ev(`(() => { const h = ${W}.debugHistory(); const last = h[h.length - 1]; return last ? last.after : null; })()`);
  let stepped = 'skip';
  if (fen) {
    const { Chess } = await import('chess.js');
    const m = new Chess(fen).moves({ verbose: true }).find((x) => x.to === sq && x.piece !== 'k' && !x.promotion);
    if (m) {
      await tap(m.from); await tap(m.to);
      await until(`${W}.debugHistory().length >= ${FIX.drop.moves.length + 2}`, 15000);
      const mine = await ev(`(() => { const x = ${W}.debugHistory()[${FIX.drop.moves.length + 1}]; return x ? x.from + x.to : null; })()`);
      stepped = { move: m.san, played: mine, ok: mine === m.from + m.to };
    }
  }
  check(`${name} 조커 칸에 올라선다`, '갈 수 있는 말이 있으면 진짜 누르기로 그 칸에 올라간다(없으면 건너뜀)', stepped, stepped === 'skip' || stepped.ok);

  // 2) 조커 왕관: 내 말이 한 번 버틴 자리(흑 차례) — AI 가 무엇을 두든 두 번째를 버텨 이긴다
  await open({ resume: rec(FIX.win), pot: 12 });
  const won = await until(`${W}.debugContract().gameOver === true && ${W}.debugContract().end !== null`, 60000);
  await sleep(1500);
  const c2 = await con();
  const res2 = await ev(`({ title: document.getElementById('checkmate-title')?.textContent, line: document.querySelector('#contract-result .cr-line')?.textContent, pay: document.getElementById('contract-pay')?.textContent, pot: JSON.parse(localStorage.getItem('wildcrown.contract.v1')).pot })`);
  await shot(`${name}-joker-win.jpg`);
  const wantCoins = CONTRACT_COINS.win * JACKPOT_COIN_MULT + 12;
  check(`${name} 조커 왕관`, `조커 칸을 ${HILL_HOLD}번 지켜 승리 · 배너 「조커 왕관」 · 도토리 ${wantCoins}(잭팟 2배 + 쌓인 판돈 12) · 판돈은 비워짐`,
    { won, end: c2.end, res: res2 },
    won && c2.end.result === 'win' && c2.end.reason === 'hill' && c2.end.coins === wantCoins && c2.end.pot === 12 && res2.title === '조커 왕관' && /조커 칸을 두 번 지켜/.test(res2.line || '') && /쌓인 판돈 \+12/.test(res2.pay || '') && res2.pot === 0);

  // 3) 연장도 끝났다: 무승부 — 도토리는 받지 않고 판돈으로 넘어간다
  await open({ resume: rec(FIX.draw) });
  const drew = await until(`${W}.debugContract().gameOver === true && ${W}.debugContract().end !== null`, 60000);
  await sleep(1500);
  const c3 = await con();
  const res3 = await ev(`({ pay: document.getElementById('contract-pay')?.textContent, pot: JSON.parse(localStorage.getItem('wildcrown.contract.v1')).pot, plies: ${W}.debugHistory().length })`);
  await shot(`${name}-carry.jpg`);
  const wantPot = CONTRACT_COINS.draw * JACKPOT_COIN_MULT;
  check(`${name} 판돈 이월`, `연장 ${HILL_OVERTIME}반수가 끝나 무승부 · 도토리 0 · 판돈 ${wantPot} 이 쌓임 · 결과 상자에 한 줄`, { drew, end: c3.end, res: res3 },
    drew && c3.end.result === 'draw' && c3.end.coins === 0 && c3.end.carried === wantPot && res3.pot === wantPot && res3.plies === 48 + HILL_OVERTIME && new RegExp(`판돈 ${wantPot}`).test(res3.pay || ''));

  // 다음 판의 슬롯머신이 쌓인 판돈을 알린다(레버를 당기기 전)
  await ev(`sessionStorage.setItem('nopull', '1')`);
  await send('Page.navigate', { url: BASE });
  await until(`${W}?.isStarted?.() === true`, 120000);
  const waiting = await until(`${W}.debugReel().waiting === true`, 40000);
  const msg = await ev(`document.querySelector('#slot-machine .sm-msg')?.textContent`);
  await shot(`${name}-pot-slot.jpg`);
  check(`${name} 다음 판에 알린다`, `슬롯머신이 「쌓인 판돈 ${wantPot}」을 말한다`, { waiting, msg }, waiting && new RegExp(`쌓인 판돈 ${wantPot}`).test(msg || ''));
  await ev(`sessionStorage.removeItem('nopull')`);

  check(`${name} 오류 없음`, '페이지 예외 0', errors.slice(0, 3), errors.length === 0);
  ws.close(); chrome.kill();
  await sleep(600);
}
const pass = rows.filter((r) => r.ok).length;
writeFileSync(new URL(RESULT, OUT), JSON.stringify({ url: BASE, at: new Date().toISOString(), pass, total: rows.length, rows }, null, 1));
console.log(`${pass}/${rows.length}`);
process.exit(pass === rows.length ? 0 : 1);
