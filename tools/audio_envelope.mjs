// 음원 후보의 음량 곡선을 글자로 찍는다(들을 수 없을 때 고르는 보조). 20ms 창의 RMS 를 최고점 대비 dB 로.
//   node tools/audio_envelope.mjs <폴더 또는 파일들>
// 줄마다: 파일 · 길이 · 최고점 dBFS · 첫 소리(최고점 -30dB 넘는 첫 창) · 큰 박자 수(−10dB 안의 봉우리, 0.12초 이상 떨어진 것) · 곡선
import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const files = args.flatMap((a) => (statSync(a).isDirectory() ? readdirSync(a).filter((f) => /\.(mp3|wav|ogg)$/i.test(f)).sort().map((f) => join(a, f)) : [a]));
const RAMP = ' .:-=+*#%@';
for (const f of files) {
  const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], { maxBuffer: 64 * 1024 * 1024 });
  const n = Math.floor(pcm.length / 2);
  const win = 160;
  const rms = [];
  let peak = 0;
  for (let i = 0; i + win <= n; i += win) {
    let s = 0;
    for (let k = 0; k < win; k++) { const v = pcm.readInt16LE((i + k) * 2) / 32768; s += v * v; if (Math.abs(v) > peak) peak = Math.abs(v); }
    rms.push(Math.sqrt(s / win));
  }
  const top = Math.max(...rms, 1e-9);
  const db = rms.map((r) => 20 * Math.log10(Math.max(r, 1e-9) / top));
  const first = db.findIndex((d) => d > -30);
  const beats = [];
  for (let i = 1; i < db.length - 1; i++) if (db[i] > -10 && db[i] >= db[i - 1] && db[i] >= db[i + 1] && (!beats.length || i - beats[beats.length - 1] >= 6)) beats.push(i);
  const line = db.map((d) => RAMP[Math.max(0, Math.min(9, Math.round((d + 40) / 40 * 9)))]).join('');
  console.log(`${f.split(/[\\/]/).pop().padEnd(24)} ${(n / 8000).toFixed(2)}s peak ${(20 * Math.log10(peak || 1e-9)).toFixed(1)}dB first ${(first * 0.02).toFixed(2)}s beats ${beats.length} [${beats.map((b) => (b * 0.02).toFixed(2)).join(',')}]\n  |${line}|`);
}
