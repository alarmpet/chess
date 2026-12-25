// 냉정 평가 2단계(2026-11-19) 화면 검증: ① 슬롯이 멈춘 뒤 고르기(이대로 · 잠금 · 다시 돌리기) ② 걸기(판 키우기).
// dev 서버(3000): node docs/qa/2026-11-19-stage2/verify-stage2.mjs   (빌드판: WC_URL=http://localhost:4173/ WC_RESULT=result-build.json)
// 진짜 누르기(마우스 · 터치)로 릴과 단추를 누른다. 레버만 스크립트가 당긴다(wizardChess.pullLever).
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { contractById, isJackpot, respinPool } from '../../../src/rules/contractSets.js';
import { SLOT_CHOICE_SEC } from '../../../src/fx/slotMachine.js';

const OUT = new URL('./', import.meta.url);
const BASE = process.env.WC_URL || 'http://localhost:3000/';
const RESULT = process.env.WC_RESULT || 'result-stage2.json';
mkdirSync(new URL('./shots/', OUT), { recursive: true });
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const rows = [];
const check = (item, want, got, ok) => { rows.push({ item, want, got, ok }); console.log(ok ? '✅' : '❌', item, '|', want, '|', typeof got === 'string' ? got : JSON.stringify(got)); };
const W = 'window.wizardChess';
// 백이 캥거루를, 흑이 판다를 하나씩 잡은 자리(p2nb: 미어캣 ×2 · 캥거루 · 판다) — 양쪽 다 보석 하나, 백 차례
const ONE_EACH = [['e2', 'e4'], ['b8', 'c6'], ['f1', 'b5'], ['a7', 'a6'], ['b5', 'c6'], ['d7', 'c6']];

for (const [port, name, w, h, touch] of [[9780, 'desk', 1280, 800, false], [9781, 'phone', 390, 844, true]]) {
  if (process.env.WC_ONLY && process.env.WC_ONLY !== name) continue;
  const dir = `${process.env.TEMP}/wc-stage2-${name}`;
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
  await send('Page.addScriptToEvaluateOnNewDocument', { source: 'setInterval(() => { try { window.wizardChess?.pullLever?.(); } catch (e) {} }, 120);' });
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
  const open = async ({ resume = null, games = 3 } = {}) => {
    await send('Page.navigate', { url: BASE });
    await sleep(700);
    await ev(`(() => { localStorage.setItem('wildcrown.contract.v1', JSON.stringify({ v: 1, on: true, games: ${games}, win: 0, loss: 0, draw: 0, byReason: {}, last: null, rung: 2, lossRun: 0, practice: 1 }));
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

  // 1) 고르기가 뜨고, 가만히 두면 이대로 시작한다
  const up = await openToChoice();
  const t0 = Date.now();
  const r1 = await reel();
  const set1 = contractById(r1.contract);
  const btns = await ev(`(() => { const box = (id) => { const r = document.getElementById(id)?.getBoundingClientRect(); return r ? { w: Math.round(r.width), h: Math.round(r.height), inside: r.width > 0 && r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 } : null; };
    return { keep: box('slot-keep'), respin: box('slot-respin'), pull: getComputedStyle(document.getElementById('slot-pull')).display, msg: document.querySelector('#slot-machine .sm-msg').textContent }; })()`);
  await shot(`${name}-choice.jpg`);
  const wantLock = [0, 1, 2].map((i) => respinPool(set1, i).length > 0);
  check(`${name} 고르기가 뜬다`, '멈춘 뒤 두 단추가 화면 안 · 레버 단추는 숨음 · 잠글 수 있는 칸이 규칙과 같음 · 아직 한 수도 안 뒀다',
    { up, set: r1.contract, phase: r1.phase, btns, lockable: r1.lockable, plies: (await ev(`${W}.debugPlies?.() ?? 0`)) },
    up && r1.phase === 'done' && !isJackpot(set1) && btns.keep?.inside && btns.respin?.inside && btns.pull === 'none' && JSON.stringify(r1.lockable) === JSON.stringify(wantLock));
  const left = await until(`${W}.debugReel().phase === 'idle'`, 15000);
  const waited = (Date.now() - t0) / 1000;
  const c1 = await con();
  check(`${name} 가만히 두면 이대로`, `${SLOT_CHOICE_SEC}초쯤 뒤 기계가 빠지고 세트는 그대로 · 다시 돌린 판이 아님 · 고를 수 있었던 판으로 셈`, { left, waited: +waited.toFixed(1), set: c1.set, respun: c1.respun, offered: c1.offered, revealed: c1.revealed },
    left && waited < SLOT_CHOICE_SEC + 3 && c1.set === r1.contract && c1.respun === false && c1.offered === true && c1.revealed.every(Boolean));

  // 2) 「이대로 시작」을 누르면 바로 빠진다
  await openToChoice();
  const k0 = Date.now();
  const kp = await pressEl('#slot-keep');
  const kLeft = await until(`${W}.debugReel().phase === 'idle'`, 8000);
  check(`${name} 이대로 시작`, '단추를 누르면 1.5초 안에 기계가 빠진다', { pressed: kp.ok, sec: +((Date.now() - k0) / 1000).toFixed(2) }, kp.ok && kLeft && Date.now() - k0 < 1500);

  // 3) 한 칸을 잠그면 시계가 서고, 다시 돌리면 잠근 표적은 남고 세트가 바뀐다
  await openToChoice('p2nb');
  const lk = await pressEl('#slot-machine .sm-reel:nth-child(3)');   // 판다(셋째 칸)
  const r3 = await reel();
  await sleep((SLOT_CHOICE_SEC + 1.5) * 1000);
  const r3b = await reel();
  await shot(`${name}-locked.jpg`);
  check(`${name} 잠그면 시계가 선다`, '셋째 릴(판다)이 잠기고, 고를 시간이 지나도 기다린다', { pressed: lk.ok, lock: r3.lock, held: r3.held, stillChoosing: r3b.choosing, phase: r3b.phase },
    lk.ok && r3.lock === 2 && r3.held === true && r3b.choosing === true && r3b.phase === 'done');
  const rp = await pressEl('#slot-respin');
  const spun = await until(`${W}.debugReel().phase === 'spin'`, 3000);
  const mid = await reel();
  await shot(`${name}-respin.jpg`);
  await until(`${W}.debugReel().phase === 'idle'`, 20000);
  const r3c = await reel();
  const c3 = await con();
  const set3 = contractById(c3.set);
  const hud3 = await ev(`[...document.querySelectorAll('#contract-hud .ch-name')].map((n) => n.textContent)`);
  check(`${name} 다시 돌리기`, '잠근 릴은 서 있고 둘만 돈다 · 새 세트는 p2nb 가 아니고 판다 ×1 을 가진다 · 다시 고르기는 없다 · HUD 가 새 세트',
    { pressed: rp.ok, spun, midStopped: mid.stopped, set: c3.set, respun: c3.respun, choosing: r3c.choosing, pulls: r3c.pulls, revealed: c3.revealed, hud: hud3 },
    rp.ok && spun && mid.stopped[2] === true && c3.set !== 'p2nb' && Boolean(set3?.goals.some((g) => g.type === 'b' && g.count === 1)) && c3.respun === true && r3c.choosing === false
      && c3.revealed.every(Boolean) && hud3.length === 3);
  // 한 수 두고 다시 열어도 같은 세트 · 다시 돌린 판
  await until(`!${W}.debugBusy()`, 20000);
  await tap('e2'); await tap('e4');
  await until(`localStorage.getItem('wildcrown.resume.v1') !== null`, 8000);
  await sleep(300);
  await send('Page.navigate', { url: BASE });
  await until(`${W}?.isStarted?.() === true && ${W}.debugContract().set !== null`, 120000);
  await sleep(800);
  const c3r = await con();
  check(`${name} 다시 돌린 판을 이어 한다`, `다시 열어도 ${c3.set} · 다시 돌린 판`, { set: c3r.set, respun: c3r.respun }, c3r.set === c3.set && c3r.respun === true);

  // 4) 갈 곳이 없는 칸(p3nb 의 미어캣 ×3)은 잠기지 않는다
  await openToChoice('p3nb');
  const no = await pressEl('#slot-machine .sm-reel:nth-child(1)');
  const r4 = await reel();
  const msg4 = await ev(`document.querySelector('#slot-machine .sm-msg').textContent`);
  check(`${name} 못 잠그는 칸`, '미어캣 ×3 은 잠기지 않고 까닭을 말한다', { pressed: no.ok, lock: r4.lock, lockable: r4.lockable, msg: msg4 }, no.ok && r4.lock === null && r4.lockable[0] === false && /잠가도/.test(msg4));

  // 5) 첫 두 판(익히는 판)에는 고르기가 없다
  await open({ games: 0 });
  await until(`${W}.debugReel().phase === 'idle' && ${W}.debugReel().plays >= 1`, 40000);
  const c5 = await con();
  check(`${name} 첫 판에는 없다`, '판 수 0: 고르기 없이 p2nb 로 시작', { set: c5.set, offered: c5.offered }, c5.set === 'p2nb' && c5.offered === false);

  // 6) 걸기: 보석 하나를 박은 자리에서 단추가 뜨고, 누르면 양쪽 다 보석 셋
  await open({ resume: { v: 1, gameId: 424242, color: 'w', rivalId: null, moves: ONE_EACH.map(([from, to]) => ({ from, to })), contract: 'p2nb' } });
  await until(`${W}.debugContract().set === 'p2nb' && ${W}.debugContract().hud?.on`, 30000);
  await sleep(600);
  const c6 = await con();
  await shot(`${name}-wager-offer.jpg`);
  const wg = await pressEl('#contract-wager');
  await sleep(500);
  const c6b = await con();
  const gems6 = await ev(`[...document.querySelectorAll('#contract-hud .ch-crown')].map((c) => [...c.querySelectorAll('.ch-gem')].filter((g) => getComputedStyle(g).display !== 'none').length)`);
  await shot(`${name}-wagered.jpg`);
  check(`${name} 걸기`, '보석 1 대 1 에서 단추가 뜨고(화면 안 · 가려지지 않음) 누르면 필요 보석이 양쪽 다 셋 · 왕관 자리 셋 · 단추는 사라짐 · AI 도 셋으로 안다',
    { open: c6.wagerOpen, need0: c6.need, pressed: wg.ok, box: wg.ok ? { w: Math.round(wg.w), h: Math.round(wg.h) } : wg, wager: c6b.wager, need: c6b.need, openAfter: c6b.wagerOpen, gems: gems6, ai: c6b.aiContract?.need },
    c6.wagerOpen === true && c6.need?.w === 2 && wg.ok && c6b.wager.w === true && c6b.need.w === 3 && c6b.need.b === 3 && c6b.wagerOpen === false && gems6.every((n) => n === 3) && c6b.aiContract?.need?.b === 3);
  // 걸고 나서 다시 열어도 건 판이다
  await send('Page.navigate', { url: BASE });
  await until(`${W}?.isStarted?.() === true && ${W}.debugContract().set === 'p2nb'`, 120000);
  await sleep(800);
  const c6r = await con();
  check(`${name} 건 판을 이어 한다`, '다시 열어도 필요 보석 셋', { wager: c6r.wager, need: c6r.need }, c6r.wager.w === true && c6r.need?.w === 3 && c6r.need?.b === 3);

  check(`${name} 오류 없음`, '페이지 예외 0', errors.slice(0, 3), errors.length === 0);
  ws.close(); chrome.kill();
  await sleep(600);
}
const pass = rows.filter((r) => r.ok).length;
writeFileSync(new URL(RESULT, OUT), JSON.stringify({ url: BASE, at: new Date().toISOString(), pass, total: rows.length, rows }, null, 1));
console.log(`${pass}/${rows.length}`);
process.exit(pass === rows.length ? 0 : 1);
