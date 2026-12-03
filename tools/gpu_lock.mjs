// GPU 한 번에 하나(8GB): ComfyUI · TRELLIS · Blender 렌더 · GPU 를 쓰는 헤드리스 Chrome 검증이 겹치면 느려지거나 죽는다(CLAUDE.md 「이 PC 에서만」).
// 이 락은 **권고**다 — 이 파일을 거쳐 실행한 작업끼리만 서로를 막는다. 다른 저장소의 스크립트(D:/study-game 의 TRELLIS 실행기 등)는 모른다.
//   node tools/gpu_lock.mjs status
//   node tools/gpu_lock.mjs acquire <이름> [--ttl 분] [--need MiB]      (손으로 잡는 락: release 하거나 ttl 이 지날 때까지)
//   node tools/gpu_lock.mjs release <이름>
//   node tools/gpu_lock.mjs run <이름> [--ttl 분] [--need MiB] -- <명령 …>     잡고 → 실행 → 놓는다(명령의 끝 값을 그대로 낸다)
// 락 파일은 .reports/gpu.lock(커밋하지 않는다). 잡은 프로세스가 죽었거나 ttl 이 지났으면 낡은 락으로 보고 넘겨받는다.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LOCK_FILE = fileURLToPath(new URL('../.reports/gpu.lock', import.meta.url));
export const DEFAULT_TTL_MIN = 45;

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

/** nvidia-smi 로 읽은 VRAM(MiB). 못 읽으면 null. */
export function readVram() {
  try {
    const r = spawnSync('nvidia-smi', ['--query-gpu=name,memory.used,memory.total', '--format=csv,noheader,nounits'], { encoding: 'utf8', timeout: 5000 });
    if (r.status !== 0) return null;
    const [name, used, total] = r.stdout.trim().split('\n')[0].split(',').map((x) => x.trim());
    return { name, used: Number(used), total: Number(total), free: Number(total) - Number(used) };
  } catch { return null; }
}

/** 락 파일의 내용과 판정. { held, stale, owner, pid, since, until } — 파일이 없으면 held: false. */
export function lockState(file = LOCK_FILE, now = Date.now(), isAlive = alive) {
  if (!existsSync(file)) return { held: false, stale: false };
  let rec = null;
  try { rec = JSON.parse(readFileSync(file, 'utf8')); } catch { return { held: false, stale: true, why: '락 파일을 읽지 못했다' }; }
  const expired = now > rec.until;
  // pid 가 없는 락(명령줄의 acquire — 잡은 프로세스가 바로 끝난다)은 ttl 로만 낡는다
  const dead = rec.pid != null && !isAlive(rec.pid);
  const stale = expired || dead;
  return { held: !stale, stale, why: expired ? 'ttl 이 지났다' : dead ? '잡은 프로세스가 없다' : '', owner: rec.owner, pid: rec.pid, since: rec.since, until: rec.until };
}

/**
 * 락을 잡는다. 돌려주는 것: { ok: true } 또는 { ok: false, why, state }.
 * need(MiB)를 주면 비어 있는 VRAM 이 그보다 적을 때 잡지 않는다(vram 을 못 읽으면 그 검사는 건너뛴다).
 */
export function acquire(owner, { ttlMin = DEFAULT_TTL_MIN, need = 0, file = LOCK_FILE, pid = process.pid, now = Date.now(), isAlive = alive, vram = need ? readVram() : null } = {}) {
  if (!owner) return { ok: false, why: '이름이 없다' };
  const state = lockState(file, now, isAlive);
  if (state.held && state.owner !== owner) return { ok: false, why: `「${state.owner}」(pid ${state.pid})가 쓰는 중`, state };
  if (need && vram && vram.free < need) return { ok: false, why: `VRAM 이 모자란다: 빈 ${vram.free}MiB < 필요 ${need}MiB`, state, vram };
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ owner, pid, since: now, until: now + ttlMin * 60000 }));
  return { ok: true, took: state.stale ? `낡은 락을 넘겨받았다(${state.why})` : '' };
}

/** 내 락이면 놓는다. 남의 락은 건드리지 않는다. */
export function release(owner, { file = LOCK_FILE, isAlive = alive } = {}) {
  const state = lockState(file, Date.now(), isAlive);
  if (!existsSync(file)) return { ok: true, was: false };
  if (state.held && state.owner !== owner) return { ok: false, why: `「${state.owner}」의 락이다` };
  rmSync(file, { force: true });
  return { ok: true, was: true };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [cmd, owner, ...rest] = process.argv.slice(2);
  const split = rest.indexOf('--');
  const flags = split >= 0 ? rest.slice(0, split) : rest;
  const command = split >= 0 ? rest.slice(split + 1) : [];
  const num = (name, d) => { const i = flags.indexOf(name); return i >= 0 ? Number(flags[i + 1]) : d; };
  const opts = { ttlMin: num('--ttl', DEFAULT_TTL_MIN), need: num('--need', 0) };
  if (cmd === 'status') {
    console.log(JSON.stringify({ lock: lockState(), vram: readVram() }));
  } else if (cmd === 'acquire') {
    const r = acquire(owner, { ...opts, pid: null });
    console.log(JSON.stringify(r));
    process.exit(r.ok ? 0 : 1);
  } else if (cmd === 'release') {
    const r = release(owner);
    console.log(JSON.stringify(r));
    process.exit(r.ok ? 0 : 1);
  } else if (cmd === 'run' && command.length) {
    const r = acquire(owner, opts);
    if (!r.ok) { console.error(`GPU 락을 못 잡았다: ${r.why}`); process.exit(75); }
    // 락의 pid 를 이 프로세스로 둔다 — 이 프로세스가 죽으면 락도 낡은 것이 된다
    // 윈도우의 npm · npx 는 셸을 거쳐야 뜬다. 셸을 거칠 때는 빈칸 · 따옴표가 든 인수를 감싼다.
    const win = process.platform === 'win32';
    const q = (a) => (/[\s"&|<>^()]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a);
    const child = win ? spawn(command.map(q).join(' '), { stdio: 'inherit', shell: true }) : spawn(command[0], command.slice(1), { stdio: 'inherit' });
    const done = (code) => { release(owner); process.exit(code ?? 1); };
    child.on('exit', done);
    child.on('error', (e) => { console.error(String(e)); done(1); });
    for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { try { child.kill(); } catch { /* */ } });
  } else {
    console.log('쓰는 법: node tools/gpu_lock.mjs status | acquire <이름> [--ttl 분] [--need MiB] | release <이름> | run <이름> -- <명령 …>');
    process.exit(2);
  }
}
