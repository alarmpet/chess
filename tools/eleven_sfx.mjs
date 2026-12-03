// ElevenLabs 효과음 생성(API). 프롬프트는 audio/manifest.json 의 `spectacle` 목록이 원본이다.
// 키는 .env.local 의 ELEVENLABS_API_KEY — 이 스크립트는 값을 찍지 않는다. 원본 후보는 저장소 밖에 받는다.
//   node --env-file=.env.local tools/eleven_sfx.mjs [목록 이름=spectacle] [받을 폴더=D:/tmp/wc-audio/raw-spectacle]
// 이미 받은 후보는 건너뛴다(다시 돌려도 크레딧을 또 쓰지 않는다). 쓴 크레딧은 시작 · 끝 잔량으로 적는다.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [list = 'spectacle', OUT = 'D:/tmp/wc-audio/raw-spectacle'] = process.argv.slice(2);
const KEY = process.env.ELEVENLABS_API_KEY;
if (!KEY) { console.error('ELEVENLABS_API_KEY 가 없다(.env.local).'); process.exit(2); }
const manifest = JSON.parse(readFileSync(new URL('../audio/manifest.json', import.meta.url), 'utf8'));
const items = manifest[list];
if (!Array.isArray(items)) { console.error(`목록이 없다: ${list}`); process.exit(2); }
mkdirSync(OUT, { recursive: true });
const api = (path, init = {}) => fetch(`https://api.elevenlabs.io${path}`, { ...init, headers: { 'xi-api-key': KEY, ...(init.headers || {}) } });
const credits = async () => { try { const r = await api('/v1/user/subscription'); if (!r.ok) return null; const j = await r.json(); return { used: j.character_count, limit: j.character_limit, tier: j.tier }; } catch { return null; } };

const before = await credits();
console.log('시작 잔량', before ? `${before.limit - before.used} (요금제 ${before.tier})` : '모름');
const log = [];
for (const it of items) {
  for (let take = 1; take <= (it.takes || 2); take++) {
    const file = join(OUT, `${it.id}_take${take}.mp3`);
    if (existsSync(file)) { console.log('있음', it.id, take); continue; }
    const body = { text: it.prompt, prompt_influence: it.promptInfluence ?? 0.4, ...(it.seconds ? { duration_seconds: it.seconds } : {}) };
    const r = await api('/v1/sound-generation?output_format=mp3_44100_128', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) { const msg = (await r.text()).slice(0, 200); console.log('실패', it.id, take, r.status, msg); log.push({ id: it.id, take, ok: false, status: r.status, msg }); continue; }
    const bytes = Buffer.from(await r.arrayBuffer());
    writeFileSync(file, bytes);
    console.log('받음', it.id, take, `${Math.round(bytes.length / 1024)}KB`);
    log.push({ id: it.id, take, ok: true, bytes: bytes.length });
  }
}
const after = await credits();
const spent = before && after ? after.used - before.used : null;
console.log('끝 잔량', after ? after.limit - after.used : '모름', '· 쓴 크레딧', spent ?? '모름');
writeFileSync(join(OUT, 'run.json'), JSON.stringify({ at: new Date().toISOString(), list, spent, left: after ? after.limit - after.used : null, tier: after?.tier || null, log }, null, 1));
