// 운영 콘솔(2026-11-26) 검증: 떠 있는 서버(기본 127.0.0.1:8766)에 대고 상태 API · 보안 · 검사 돌리기 · 결재 기록 · 화면을 본다.
//   npm run console   (다른 창)   →   node docs/qa/2026-11-26-ops-console/verify-console.mjs
// 결재 기록(docs/console/decisions.jsonl)은 시험 전으로 되돌린다.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OUT = new URL('./', import.meta.url);
const BASE = process.env.CONSOLE_URL || 'http://127.0.0.1:8766';
const DEC = fileURLToPath(new URL('../../console/decisions.jsonl', import.meta.url));
mkdirSync(new URL('./shots/', OUT), { recursive: true });
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const rows = [];
const check = (item, want, got, ok) => { rows.push({ item, want, got, ok }); console.log(ok ? '✅' : '❌', item, '|', want, '|', typeof got === 'string' ? got : JSON.stringify(got)); };
const decBefore = existsSync(DEC) ? readFileSync(DEC, 'utf8') : null;

// 1) 상태 API
const s = await (await fetch(`${BASE}/api/state`)).json();
const roles = s.org.teams.flatMap((t) => t.roles);
check('상태 API', '한 번의 GET 으로 git · 검사 · dist · 열린 항목 · 라운드 · GPU · 포트 · 조직도 · 결재가 온다. 모든 일에 상태와 근거 한 줄',
  { branch: s.git.branch, dirty: s.git.dirty, gates: Object.keys(s.gates).length, open: s.status.open, rounds: s.rounds.count, vram: s.gpu.vram && `${s.gpu.vram.used}/${s.gpu.vram.total}`, roles: roles.length, approvals: s.approvals.map((a) => a.id), keys: s.infra.storageKeys.length },
  Boolean(s.git.branch) && Object.keys(s.gates).length === 7 && s.status.open > 0 && s.rounds.count > 20 && roles.length >= 12 && roles.every((r) => ['ok', 'warn', 'block', 'idle'].includes(r.status.state) && r.status.note) && s.infra.storageKeys.length >= 10);
check('재지 않은 것은 초록이 아니다', '돌린 적 없는 검사는 「재지 않음」, 원격 DB 가 없으면 「막힘」', { idle: Object.entries(s.gates).filter(([, g]) => !g.last).map(([k]) => k), d1: roles.find((r) => r.id === 'rank').status },
  Object.values(s.gates).every((g) => g.last || !g.stale) && roles.find((r) => r.id === 'rank').status.state === (s.infra.d1.remote ? 'ok' : 'block'));

// 2) 보안: 토큰 없는 POST · 다른 출처 · 경로 빠져나가기 · 모르는 검사
const page = await (await fetch(`${BASE}/`)).text();
const token = page.match(/const TOKEN = '([0-9a-f]+)'/)?.[1];
const post = (path, body, headers = {}) => fetch(`${BASE}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const noToken = await post('/api/action', { id: 'lint' });
const badOrigin = await post('/api/action', { id: 'lint' }, { 'x-console-token': token, origin: 'https://example.com' });
const unknown = await (await post('/api/action', { id: 'rm -rf' }, { 'x-console-token': token })).json();
const escape1 = await fetch(`${BASE}/media/..%2F..%2Fpackage.json`);
const escape2 = await fetch(`${BASE}/media/docs/qa/..%2F..%2F.env.local`);
const escape3 = await fetch(`${BASE}/media/docs/STATUS.md`);
check('보안', '토큰 없는 요청 403 · 다른 출처 403 · 정해 두지 않은 검사 거절 · /media 는 docs/qa · docs/concepts 의 그림만',
  { noToken: noToken.status, badOrigin: badOrigin.status, unknown, media: [escape1.status, escape2.status, escape3.status], token: Boolean(token) },
  noToken.status === 403 && badOrigin.status === 403 && unknown.ok === false && [escape1.status, escape2.status, escape3.status].every((c) => c === 404) && Boolean(token));

// 3) 검사를 진짜로 돌린다(타입 검사) — 도는 동안 다른 검사는 거절, 끝나면 결과가 커밋과 함께 남는다
const started = await (await post('/api/action', { id: 'lint' }, { 'x-console-token': token })).json();
const second = await (await post('/api/action', { id: 'test' }, { 'x-console-token': token })).json();
let lint = null;
for (let i = 0; i < 180; i++) { await sleep(1000); const st = await (await fetch(`${BASE}/api/state`)).json(); if (!st.running && st.gates.lint.last) { lint = st.gates.lint; break; } }
const log = await (await fetch(`${BASE}/api/log?id=lint`)).text();
check('검사 돌리기', '「타입 검사」를 눌러 실제로 돈다 · 도는 동안 둘째는 거절 · 끝나면 통과/실패 · 걸린 시간 · 그때의 커밋이 남는다', { started, second, last: lint?.last, stale: lint?.stale, logChars: log.length },
  started.ok === true && second.ok === false && lint?.last?.ok === true && lint.last.head === s.git.head && lint.stale === false && log.length > 10);

// 4) 결재: 「고쳐 줘」 → 파일에 한 줄 → 상태의 받은함에 보인다 → inbox 로 닫는다
const before = await (await fetch(`${BASE}/api/state`)).json();
const item = before.approvals.find((a) => a.id === 'human-test');
const dec = await (await post('/api/decision', { item: item.id, verdict: 'fix', fact: item.fact, title: item.title, note: '(검증) 3대 3 을 세 판 뒀다 — 조커 설명이 어렵다' }, { 'x-console-token': token })).json();
const after = await (await fetch(`${BASE}/api/state`)).json();
const inInbox = after.inbox.some((r) => r.id === dec.id);
const cli = await new Promise((ok) => { let o = ''; const c = spawn('node', ['tools/console/inbox.mjs'], { cwd: fileURLToPath(new URL('../../../', import.meta.url)) }); c.stdout.on('data', (d) => { o += d; }); c.on('exit', () => ok(o)); });
await new Promise((ok) => { const c = spawn('node', ['tools/console/inbox.mjs', 'resolve', dec.id, '(검증) 닫음'], { cwd: fileURLToPath(new URL('../../../', import.meta.url)) }); c.on('exit', ok); });
const closed = await (await fetch(`${BASE}/api/state`)).json();
const bad = await post('/api/decision', { item: 'x', verdict: 'delete-everything' }, { 'x-console-token': token });
check('결재 → 받은함 → 닫기', '「고쳐 줘」가 decisions.jsonl 에 쌓이고 · 상태의 받은함과 inbox.mjs 에 보이고 · resolve 로 닫힌다 · 모르는 결재는 거절',
  { saved: dec.ok, inInbox, cliShows: cli.includes(dec.id), afterResolve: closed.inbox.some((r) => r.id === dec.id), decided: after.approvals.find((a) => a.id === 'human-test').decided?.verdict, bad: bad.status },
  dec.ok && inInbox && cli.includes(dec.id) && !closed.inbox.some((r) => r.id === dec.id) && after.approvals.find((a) => a.id === 'human-test').decided?.verdict === 'fix' && bad.status === 400);
// 결재 기록을 시험 전으로
if (decBefore == null) rmSync(DEC, { force: true }); else writeFileSync(DEC, decBefore);

// 5) 화면: 다섯 탭 · 데스크와 폰 · 밝은/어두운
const chrome = spawn(process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', ['--remote-debugging-port=9890', '--headless=new', '--no-first-run', '--mute-audio', '--window-size=1360,900', `--user-data-dir=${process.env.TEMP}/wc-console`, 'about:blank'], { stdio: 'ignore' });
let wsUrl = null;
for (let i = 0; i < 60 && !wsUrl; i++) { try { wsUrl = (await (await fetch('http://127.0.0.1:9890/json/list')).json()).find((t) => t.type === 'page')?.webSocketDebuggerUrl; } catch { /* */ } if (!wsUrl) await sleep(400); }
const ws = new WebSocket(wsUrl);
let id = 0; const pending = new Map(); const errors = [];
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails?.exception?.description?.slice(0, 160)); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
await new Promise((ok) => { ws.onopen = ok; });
const send = (method, params = {}) => new Promise((ok) => { const i = ++id; pending.set(i, ok); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
const shot = async (file) => { const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 86 }); writeFileSync(new URL(`./shots/${file}`, OUT), Buffer.from(r.result.data, 'base64')); };
await send('Runtime.enable'); await send('Page.enable');
const seen = {};
for (const [name, w, h, mobile, scheme] of [['desk', 1360, 900, false, 'light'], ['phone', 390, 844, true, 'dark']]) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] });
  for (const tab of ['home', 'org', 'approvals', 'log', 'rules']) {
    await send('Page.navigate', { url: `${BASE}/#${tab}` });
    await sleep(tab === 'home' ? 2200 : 1300);
    if (tab === 'org') { await ev(`document.querySelector('#org .role')?.click()`); await sleep(300); }
    seen[`${name}-${tab}`] = await ev(`(() => { const s = document.querySelector('section.on'); return { id: s?.id, chars: s?.innerText.length, wide: document.documentElement.scrollWidth > innerWidth + 2, cards: s?.querySelectorAll('.card').length }; })()`);
    await shot(`${name}-${tab}.jpg`);
  }
}
ws.close(); chrome.kill();
check('화면', '다섯 탭이 데스크(밝게) · 폰(어둡게)에서 그려지고 옆으로 넘치지 않는다 · 페이지 예외 0', { seen, errors },
  Object.entries(seen).every(([k, v]) => v.id === k.split('-')[1] && v.chars > 80 && !v.wide && v.cards > 0) && errors.length === 0);

const pass = rows.filter((r) => r.ok).length;
writeFileSync(new URL('./result-console.json', OUT), JSON.stringify({ url: BASE, at: new Date().toISOString(), pass, total: rows.length, rows }, null, 1));
console.log(`${pass}/${rows.length}`);
process.exit(pass === rows.length ? 0 : 1);
