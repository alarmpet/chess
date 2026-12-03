// WILD CROWN 운영 콘솔(이 PC 에서만 · 127.0.0.1). 게임 번들과 무관하다 — dist 에 아무것도 넣지 않는다.
//   npm run console:old        → http://127.0.0.1:8770/   (다른 포트: node tools/console/server.mjs --port 8771)
// 2026-11-27: 8766 과 `npm run console` 은 새 콘솔(bin/console.py — 오피스 화면 · 읽기 전용)이 쓴다. 이 콘솔은 「검사 돌리기」 버튼 때문에 남겨 두었다.
// 하는 일: ① 저장소를 직접 읽어 지금 상태를 한 덩어리로(GET /api/state) ② 안전한 검사만 대신 돌리기(POST /api/action, 정해 둔 것만)
//          ③ 대표의 결재를 기록(POST /api/decision → docs/console/decisions.jsonl) — 다음 세션이 inbox.mjs 로 읽는다.
// 원칙: 손으로 적는 체크리스트가 없다. 재지 못하는 것은 「재지 않았다」로 보이고, 초록으로 칠하지 않는다.
// 읽지 않는 것: .env.local(있는지조차 값과 무관하게만), 저장소 밖. 밖으로 나가는 일(배포 · D1 생성 · 푸시)은 여기서 하지 않는다.
import { createServer } from 'node:http';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, createReadStream } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { connect } from 'node:net';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lockState, readVram } from '../gpu_lock.mjs';
import { checkText } from '../agents/citations.mjs';

const ROOT = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const HERE = fileURLToPath(new URL('./', import.meta.url));
const REPORTS = join(ROOT, '.reports', 'console');
const RESULTS = join(REPORTS, 'results.json');
export const DECISIONS = join(ROOT, 'docs', 'console', 'decisions.jsonl');
const PORT = Number(process.argv.includes('--port') ? process.argv[process.argv.indexOf('--port') + 1] : 8770);
const TOKEN = randomBytes(18).toString('hex');   // 이 서버가 내준 화면만 POST 할 수 있다(다른 웹 페이지가 127.0.0.1 로 쏘는 요청을 막는다)

const read = (p, d = '') => { try { return readFileSync(p, 'utf8'); } catch { return d; } };
const json = (p, d) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return d; } };
const git = (...args) => { const r = spawnSync('git', args, { cwd: ROOT, encoding: 'utf8', timeout: 15000 }); return r.status === 0 ? r.stdout.trim() : ''; };
const cached = new Map();
/** 비싼 것은 ttl 초 동안 다시 재지 않는다. */
function memo(key, ttl, fn) {
  const hit = cached.get(key);
  if (hit && Date.now() - hit.at < ttl * 1000) return hit.v;
  const v = fn();
  cached.set(key, { at: Date.now(), v });
  return v;
}

// ── 검사 대신 돌리기: 정해 둔 것만. 한 번에 하나. GPU 를 쓰는 것은 락을 거친다.
export const ACTIONS = {
  lint: { name: '타입 검사', cmd: 'npm run lint', about: 'tsc --noEmit' },
  test: { name: '빠른 테스트', cmd: 'npm test', about: '규칙 · 경제 · 팩 · 에이전트 부품' },
  golden: { name: 'AI 기록-재생', cmd: 'node tools/ai_golden.mjs replay', about: '같은 국면 → 같은 수' },
  assets: { name: '에셋 게이트', cmd: 'npm run gate:assets', about: 'GLB 크기 · 본 · 텍스처' },
  bundle: { name: '빌드 + 번들 게이트', cmd: 'npm run build && npm run gate:bundle', about: '첫 화면 JS 400KB · CSS 12KB' },
  drawcalls: { name: '드로우콜 게이트', cmd: 'node tools/gpu_lock.mjs run drawcall-gate --ttl 20 -- npm run gate:drawcalls', about: '빌드 뒤 · GPU 를 쓴다(락)', gpu: true },
  health: { name: '에이전트 CLI 점검', cmd: 'node tools/agents/health.mjs', about: '판 번호만(모델을 부르지 않는다)' }
};
let running = null;   // { id, since }
function summaryOf(log, id) {
  const lines = log.replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
  if (id === 'test') { const p = lines.find((l) => /^# pass/.test(l)); const f = lines.find((l) => /^# fail/.test(l)); if (p) return `${p.replace('# ', '')} · ${(f || '').replace('# ', '')}`; }
  if (id === 'bundle') { const l = lines.find((x) => /^첫 화면 JS/.test(x)); if (l) return l; }
  if (id === 'lint') return lines.some((l) => /error TS\d+/.test(l)) ? `타입 오류 ${lines.filter((l) => /error TS\d+/.test(l)).length}건` : '타입 오류 0';
  if (id === 'golden') return lines.filter((l) => /^(quick|full) /.test(l)).join(' · ') || lines.at(-1) || '';
  return (lines.at(-1) || '').slice(0, 200);
}
function runAction(id) {
  const a = ACTIONS[id];
  if (!a) return { ok: false, why: '모르는 검사' };
  if (running) return { ok: false, why: `「${ACTIONS[running.id].name}」가 도는 중` };
  mkdirSync(REPORTS, { recursive: true });
  const logFile = join(REPORTS, `${id}.log`);
  const t0 = Date.now();
  running = { id, since: t0 };
  let log = '';
  const child = spawn('bash', ['-c', a.cmd], { cwd: ROOT, windowsHide: true });
  const take = (d) => { log += d; };
  child.stdout.on('data', take);
  child.stderr.on('data', take);
  const done = (code) => {
    if (!running || running.id !== id) return;
    writeFileSync(logFile, log);
    const all = json(RESULTS, {});
    all[id] = { at: new Date().toISOString(), ok: code === 0, code, seconds: Math.round((Date.now() - t0) / 1000), summary: summaryOf(log, id), head: git('rev-parse', '--short', 'HEAD'), dirty: Boolean(git('status', '--porcelain')) };
    writeFileSync(RESULTS, `${JSON.stringify(all, null, 1)}\n`);
    running = null;
    cached.clear();
  };
  child.on('exit', done);
  child.on('error', (e) => { log += `\n${String(e)}`; done(127); });
  return { ok: true };
}

// ── 관측: 전부 저장소에서 읽는다
function gitState() {
  return memo('git', 8, () => {
    const porcelain = git('status', '--porcelain').split('\n').filter(Boolean);
    const upstream = git('rev-list', '--count', '@{u}..HEAD');
    return {
      branch: git('branch', '--show-current'), head: git('rev-parse', '--short', 'HEAD'),
      dirty: porcelain.length, modified: porcelain.filter((l) => !l.startsWith('??')).length, untracked: porcelain.filter((l) => l.startsWith('??')).length,
      ahead: upstream === '' ? null : Number(upstream),
      log: git('log', '-14', '--format=%h\t%cI\t%s').split('\n').filter(Boolean).map((l) => { const [h, at, ...s] = l.split('\t'); return { h, at, s: s.join('\t') }; })
    };
  });
}
function gates() {
  const res = json(RESULTS, {});
  const head = git('rev-parse', '--short', 'HEAD');
  const out = {};
  for (const [id, a] of Object.entries(ACTIONS)) {
    const r = res[id] || null;
    // 그때의 커밋과 지금이 다르면 「낡은 결과」다 — 초록으로 치지 않는다
    out[id] = { name: a.name, about: a.about, gpu: Boolean(a.gpu), last: r, stale: Boolean(r && r.head !== head), running: running?.id === id };
  }
  return out;
}
function distState() {
  return memo('dist', 20, () => {
    const dir = join(ROOT, 'dist', 'assets');
    if (!existsSync(dir)) return { built: false };
    const stems = new Map();
    let newest = 0;
    for (const f of readdirSync(dir)) {
      const m = f.match(/^(.*)-[A-Za-z0-9_-]{8}\.(js|css)$/);
      if (m) stems.set(`${m[1]}.${m[2]}`, (stems.get(`${m[1]}.${m[2]}`) || 0) + 1);
      newest = Math.max(newest, statSync(join(dir, f)).mtimeMs);
    }
    const dup = [...stems.entries()].filter(([, n]) => n > 1).length;
    return { built: true, files: stems.size, staleMix: dup, builtAt: new Date(newest).toISOString() };
  });
}
function statusDoc() {
  return memo('status', 20, () => {
    const lines = read(join(ROOT, 'docs', 'STATUS.md')).split('\n');
    const open = lines.filter((l) => /^\s*- \[ \]/.test(l));
    const done = lines.filter((l) => /^\s*- \[x\]/i.test(l)).length;
    const title = (l) => (l.match(/\*\*(.+?)\*\*/)?.[1] || l.replace(/^\s*- \[ \]\s*/, '')).slice(0, 90);
    return { lines: lines.length, open: open.length, done, items: open.slice(0, 40).map(title) };
  });
}
const IMG = new Set(['.jpg', '.jpeg', '.png', '.webp']);
function qaState() {
  return memo('qa', 30, () => {
    const dir = join(ROOT, 'docs', 'qa');
    if (!existsSync(dir)) return { notes: [], shots: [] };
    const notes = [];
    const shots = [];
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isFile() && e.name.endsWith('.md')) notes.push({ name: e.name, at: statSync(join(dir, e.name)).mtimeMs });
      if (e.isDirectory()) {
        const walk = (d, depth) => {
          for (const x of readdirSync(d, { withFileTypes: true })) {
            const p = join(d, x.name);
            if (x.isDirectory() && depth < 1) walk(p, depth + 1);
            else if (x.isFile() && IMG.has(extname(x.name).toLowerCase()) && !/-play-\d+|tone-\d/.test(x.name)) shots.push({ path: p.slice(ROOT.length + 1).replace(/\\/g, '/'), at: statSync(p).mtimeMs });
          }
        };
        try { walk(join(dir, e.name), 0); } catch { /* */ }
      }
    }
    notes.sort((a, b) => b.at - a.at);
    shots.sort((a, b) => b.at - a.at);
    return { count: notes.length, notes: notes.slice(0, 10).map((n) => ({ name: n.name, at: new Date(n.at).toISOString() })), shots: shots.slice(0, 12).map((s) => ({ path: s.path, at: new Date(s.at).toISOString() })) };
  });
}
function roundsState() {
  return memo('rounds', 30, () => {
    const dir = join(ROOT, 'docs', 'research', 'agent-rounds');
    if (!existsSync(dir)) return { count: 0, recent: [] };
    const all = readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort().reverse();
    const recent = all.slice(0, 6).map((name) => {
      const d = join(dir, name);
      const files = readdirSync(d).filter((f) => /^r\d-(agy|grok|codex)\.md$/.test(f));
      let total = 0, bad = 0;
      for (const f of files) { const r = checkText(read(join(d, f))); total += r.total; bad += r.missing.length + r.range.length; }
      return { name, answers: files.length, citations: total, bad, prior: existsSync(join(d, 'r1-claude.md')) };
    });
    return { count: all.length, recent };
  });
}
function agentsState() {
  const h = json(join(ROOT, '.reports', 'agents-health.json'), null);
  return h ? { at: h.at, versions: h.versions, smoke: h.smoke } : null;
}
function skillsState() {
  return memo('skills', 120, () => {
    const home = process.env.USERPROFILE || process.env.HOME || '';
    const at = (p) => existsSync(join(home, p));
    // 정본 표시: 옛 스킬이 새 스킬을 가리키면 두 곳이어도 갈린 것이 아니다(2026-11-26 사용자 결정)
    const pointed = read(join(home, '.claude/skills/chess-character-pipeline/SKILL.md')).includes('wild-crown-character-pipeline');
    return {
      characterCanon: pointed ? 'codex' : null,
      claudeCharacter: at('.claude/skills/chess-character-pipeline/SKILL.md'), codexCharacter: at('.codex/skills/wild-crown-character-pipeline/SKILL.md'),
      triAgent: at('.claude/skills/tri-agent-review/SKILL.md'), egoBrowser: at('.claude/skills/ego-browser/SKILL.md')
    };
  });
}
function infraState() {
  return memo('infra', 60, () => {
    const w = read(join(ROOT, 'wrangler.jsonc'));
    const id = w.match(/"database_id"\s*:\s*"([^"]+)"/)?.[1] || null;
    const mig = join(ROOT, 'worker', 'migrations');
    const tables = new Set();
    let migrations = 0;
    if (existsSync(mig)) for (const f of readdirSync(mig).filter((x) => x.endsWith('.sql'))) { migrations += 1; for (const m of read(join(mig, f)).matchAll(/CREATE TABLE(?: IF NOT EXISTS)?\s+([a-z_]+)/gi)) tables.add(m[1]); }
    // 저장 키: 소스에서 직접 센다(문서가 아니라). .env.local 은 읽지 않는다 — 있는지만.
    const keys = new Set();
    const walk = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(js|ts|tsx)$/.test(e.name)) for (const m of read(p).matchAll(/wildcrown\.[a-z]+\.v\d/g)) keys.add(m[0]); } };
    try { walk(join(ROOT, 'src')); } catch { /* */ }
    return { d1: { remote: Boolean(id && !/^0{8}-/.test(id)), migrations, tables: [...tables].sort() }, storageKeys: [...keys].sort(), envLocal: existsSync(join(ROOT, '.env.local')) };
  });
}
function portOpen(port) {
  return new Promise((ok) => {
    const s = connect({ port, host: '127.0.0.1' });
    const end = (v) => { s.destroy(); ok(v); };
    s.setTimeout(350, () => end(false));
    s.on('connect', () => end(true));
    s.on('error', () => end(false));
  });
}
function decisions() {
  const rows = read(DECISIONS).split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  const closed = new Set(rows.filter((r) => r.resolves).map((r) => r.resolves));
  const latest = {};
  for (const r of rows) if (r.item) latest[r.item] = r;
  return { rows, latest, open: rows.filter((r) => r.verdict === 'fix' && !closed.has(r.id)) };
}

/** 대표만 정할 수 있는 것: 사실에서 뽑는다. 이미 「확인했어요」한 것은 그 사실이 그대로인 동안 다시 올리지 않는다. */
function approvals(g, infra, skills, dist, dec) {
  const items = [];
  if (g.dirty) items.push({ id: 'commit', title: `커밋하지 않은 변경 ${g.dirty}개`, detail: `바뀐 파일 ${g.modified} · 새 파일 ${g.untracked}. 커밋은 대표가 「커밋」이라고 할 때만 한다.`, fact: `dirty:${g.dirty}` });
  if (g.ahead) items.push({ id: 'push', title: `올리지 않은 커밋 ${g.ahead}개`, detail: '푸시도 대표의 말이 있어야 한다.', fact: `ahead:${g.ahead}` });
  if (!infra.d1.remote) items.push({ id: 'd1', title: '원격 랭크 DB(D1)가 없다', detail: `wrangler.jsonc 의 database_id 가 자리표시자다. 로컬 마이그레이션 ${infra.d1.migrations}개는 준비돼 있다. 만드는 일(npx wrangler d1 create)은 밖으로 나가는 일이라 대표가 한다.`, fact: 'd1:placeholder' });
  if (skills.claudeCharacter && skills.codexCharacter && !skills.characterCanon) items.push({ id: 'skills', title: '캐릭터 제작 절차가 두 곳에 있다', detail: '~/.claude 의 옛 절차(make_biped.py)와 ~/.codex 의 새 절차(prepare_legend_piece.py). 어느 쪽을 정본으로 둘지.', fact: 'skills:dual' });
  if (dist.built && dist.staleMix) items.push({ id: 'dist', title: 'dist 에 옛 빌드가 섞여 있다', detail: `이름 ${dist.staleMix}개가 해시 둘 이상 — 번들 게이트가 두 배로 센다. 「빌드 + 번들 게이트」를 돌리면 풀린다.`, fact: `dist:${dist.staleMix}` });
  items.push({ id: 'human-test', title: '사람 시험', detail: '어느 모드가 재미있는지는 사람만 답한다. 시험한 결과를 「고쳐 줘」 칸에 적어 주면 다음 세션이 읽는다.', fact: 'human:manual' });
  for (const it of items) { const d = dec.latest[it.id]; it.decided = d && d.fact === it.fact ? { verdict: d.verdict, note: d.note || '', at: d.at } : null; }
  return items;
}

/** 조직도의 상태 판정. 돌려주는 것: { state: 'ok' | 'warn' | 'block' | 'idle', note } */
function probe(name, ctx) {
  const g = (id) => ctx.gates[id];
  const gate = (id, label) => {
    const x = g(id);
    if (x.running) return { state: 'warn', note: `${label} 도는 중` };
    if (!x.last) return { state: 'idle', note: `${label}: 재지 않았다` };
    if (!x.last.ok) return { state: 'block', note: `${label} 실패 — ${x.last.summary}` };
    return x.stale ? { state: 'warn', note: `${label}: 예전 커밋(${x.last.head})의 결과` } : { state: 'ok', note: x.last.summary || `${label} 통과` };
  };
  switch (name) {
    case 'inbox': return ctx.decisions.open.length ? { state: 'warn', note: `읽지 않은 「고쳐 줘」 ${ctx.decisions.open.length}건` } : { state: 'ok', note: '받은 것 없음' };
    case 'record': return ctx.status.lines > 300 ? { state: 'warn', note: `STATUS.md ${ctx.status.lines}줄 · 열린 항목 ${ctx.status.open}` } : { state: 'ok', note: `열린 항목 ${ctx.status.open}` };
    case 'agents': {
      const a = ctx.agents;
      if (!a) return { state: 'idle', note: '점검한 적 없다' };
      const missing = Object.entries(a.versions).filter(([, v]) => !v.ok).map(([k]) => k);
      if (missing.length) return { state: 'block', note: `없는 CLI: ${missing.join(', ')}` };
      const failed = a.smoke ? Object.entries(a.smoke).filter(([, s]) => !s.ok).map(([k]) => k) : [];
      if (failed.length) return { state: 'warn', note: `한 줄 답 실패: ${failed.join(', ')}` };
      return { state: 'ok', note: a.smoke ? `세 모델이 답했다(${a.at.slice(0, 10)})` : '판 번호만 확인(실제 답은 --smoke)' };
    }
    case 'cite': {
      const r = ctx.rounds.recent[0];
      if (!r) return { state: 'idle', note: '라운드가 없다' };
      return r.bad ? { state: 'warn', note: `최근 라운드 인용 ${r.citations} 중 틀림 ${r.bad}(지금 파일 기준)` } : { state: 'ok', note: `최근 라운드 인용 ${r.citations} · 틀림 0` };
    }
    case 'golden': return gate('golden', 'AI 기록-재생');
    case 'tests': return gate('test', '빠른 테스트');
    case 'lint': return gate('lint', '타입 검사');
    case 'assets': return gate('assets', '에셋 게이트');
    case 'budget': {
      if (ctx.dist.built && ctx.dist.staleMix) return { state: 'block', note: 'dist 에 옛 빌드가 섞였다 — 다시 빌드' };
      return gate('bundle', '번들 게이트');
    }
    case 'gpu': {
      const v = ctx.gpu.vram;
      const l = ctx.gpu.lock;
      if (!v) return { state: 'idle', note: 'nvidia-smi 를 못 읽었다' };
      if (l.held) return { state: 'warn', note: `「${l.owner}」가 쓰는 중 · ${v.used}/${v.total}MiB` };
      return { state: v.free < 2000 ? 'warn' : 'ok', note: `${v.used}/${v.total}MiB · 락 없음` };
    }
    case 'd1': return ctx.infra.d1.remote ? { state: 'ok', note: '원격 DB 연결됨' } : { state: 'block', note: '원격 DB 없음(로컬만)' };
    default: return null;
  }
}
function lastTouch(paths) {
  return memo(`touch:${paths.join('|')}`, 60, () => git('log', '-1', '--format=%cI', '--', ...paths) || null);
}

async function state() {
  const g = gitState();
  const ctx = { gates: gates(), dist: distState(), status: statusDoc(), rounds: roundsState(), agents: agentsState(), infra: infraState(), decisions: decisions(), gpu: { vram: memo('vram', 6, readVram), lock: lockState() } };
  const skills = skillsState();
  const org = json(join(HERE, 'org.json'), { teams: [] });
  for (const t of org.teams) for (const r of t.roles) {
    r.last = lastTouch(r.where);
    // 판정이 없는 일은 초록으로 칠하지 않는다 — 마지막으로 손댄 때만 말한다
    r.status = (r.probe && probe(r.probe, ctx)) || { state: 'idle', note: r.last ? `판정 없음 · 마지막 커밋 ${r.last.slice(0, 10)}` : '판정 없음 · 커밋 없음' };
  }
  const ports = {};
  for (const [name, p] of [['dev', 3000], ['preview', 4173], ['trellis', 7960], ['worker', 8787]]) ports[name] = { port: p, open: await portOpen(p) };
  const ap = approvals(g, ctx.infra, skills, ctx.dist, ctx.decisions);
  const blocks = [];
  for (const t of org.teams) for (const r of t.roles) if (r.status.state === 'block') blocks.push(`${r.name}: ${r.status.note}`);
  return {
    generated: new Date().toISOString(), root: ROOT, running, git: g, gates: ctx.gates, dist: ctx.dist, status: ctx.status, qa: qaState(), rounds: ctx.rounds,
    agents: ctx.agents, skills, infra: ctx.infra, gpu: ctx.gpu, ports, org, approvals: ap, inbox: ctx.decisions.open, decided: ctx.decisions.rows.slice(-12).reverse(), blocks
  };
}

// ── HTTP
const send = (res, code, body, type = 'application/json; charset=utf-8') => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
const bodyOf = (req) => new Promise((ok) => { let s = ''; req.on('data', (d) => { s += d; if (s.length > 20000) req.destroy(); }); req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch { ok(null); } }); });
const MIME = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };

export function createConsole() {
  return createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    try {
      if (req.method === 'GET' && url.pathname === '/') return send(res, 200, read(join(HERE, 'ui', 'index.html')).replace('__TOKEN__', TOKEN), 'text/html; charset=utf-8');
      if (req.method === 'GET' && url.pathname === '/api/state') return send(res, 200, await state());
      if (req.method === 'GET' && url.pathname === '/api/log') {
        const id = url.searchParams.get('id');
        if (!ACTIONS[id]) return send(res, 404, { ok: false });
        return send(res, 200, read(join(REPORTS, `${id}.log`), '(기록 없음)').slice(-12000), 'text/plain; charset=utf-8');
      }
      if (req.method === 'GET' && url.pathname.startsWith('/media/')) {
        // docs/qa · docs/concepts 의 그림만. 경로를 풀어 본 뒤에도 그 안에 있어야 한다.
        const rel = normalize(decodeURIComponent(url.pathname.slice('/media/'.length)));
        const file = resolve(ROOT, rel);
        const okDir = [join(ROOT, 'docs', 'qa') + sep, join(ROOT, 'docs', 'concepts') + sep].some((d) => file.startsWith(d));
        if (!okDir || !MIME[extname(file).toLowerCase()] || !existsSync(file)) return send(res, 404, { ok: false });
        res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()], 'cache-control': 'max-age=60' });
        return createReadStream(file).pipe(res);
      }
      if (req.method === 'POST') {
        // 이 서버가 내준 화면에서만: 토큰 + (있다면) 같은 출처
        const origin = req.headers.origin;
        if (req.headers['x-console-token'] !== TOKEN || (origin && !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))) return send(res, 403, { ok: false, why: '이 콘솔의 화면에서만 보낼 수 있다' });
        const body = await bodyOf(req);
        if (!body) return send(res, 400, { ok: false, why: '읽지 못한 요청' });
        if (url.pathname === '/api/action') return send(res, 200, runAction(String(body.id || '')));
        if (url.pathname === '/api/decision') {
          const verdict = ['ok', 'fix', 'later'].includes(body.verdict) ? body.verdict : null;
          const item = String(body.item || '').slice(0, 40);
          if (!verdict || !item) return send(res, 400, { ok: false, why: '무엇에 대한 어떤 결재인지 없다' });
          mkdirSync(join(ROOT, 'docs', 'console'), { recursive: true });
          const row = { id: `d${Date.now().toString(36)}`, at: new Date().toISOString(), item, verdict, fact: String(body.fact || '').slice(0, 60), title: String(body.title || '').slice(0, 120), note: String(body.note || '').slice(0, 2000) };
          appendFileSync(DECISIONS, `${JSON.stringify(row)}\n`);
          return send(res, 200, { ok: true, id: row.id });
        }
      }
      return send(res, 404, { ok: false });
    } catch (e) {
      return send(res, 500, { ok: false, why: String(e?.message || e) });
    }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  createConsole().listen(PORT, '127.0.0.1', () => console.log(`WILD CROWN 운영 콘솔  http://127.0.0.1:${PORT}/   (이 PC 에서만 열린다 · Ctrl+C 로 끈다)`));
}
export { state, TOKEN };
