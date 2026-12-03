// 섬 건물의 문 높이(2026-12-03, MengTo site-3d-game-structures 「먼저 캐릭터 키 · 문 높이」).
// 건물은 섬에서 LOOKS.size / 바닥 폭(x · z 중 큰 쪽)으로 커지므로, 칸 단위 문 높이 = 모델 문 높이 × LOOKS.size / 바닥 폭.
// 입주 주민(islandScene.ts syncActors 의 height)이 지나가려면 그 1.05 배 이상이어야 한다.
// 문 높이(모델 단위)는 생성기(tools/make_isle_buildings.py)가 public/packs/legend/isle/doors.json 에 남긴다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const scene = readFileSync('src/village/islandScene.ts', 'utf8');
const LOOKS = Object.fromEntries([...scene.matchAll(/^\s{2}(\w+): \{ size: ([\d.]+)/gm)].map((m) => [m[1], Number(m[2])]));
const resident = Number(scene.match(/home: door, height: ([\d.]+)/)[1]);
const doors = JSON.parse(readFileSync('public/packs/legend/isle/doors.json', 'utf8'));

function footprint(file) {
  const b = readFileSync(file);
  const len = b.readUInt32LE(12);
  const j = JSON.parse(b.subarray(20, 20 + len).toString('utf8'));
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (const node of j.nodes) {
    if (node.mesh === undefined) continue;
    const t = node.translation || [0, 0, 0];
    assert.equal(node.rotation, undefined, `${file}: 노드 회전이 있으면 바닥 폭 계산을 고쳐야 한다`);
    const s = node.scale || [1, 1, 1];
    for (const p of j.meshes[node.mesh].primitives) {
      const a = j.accessors[p.attributes.POSITION];
      for (let i = 0; i < 3; i++) {
        lo[i] = Math.min(lo[i], a.min[i] * s[i] + t[i]);
        hi[i] = Math.max(hi[i], a.max[i] * s[i] + t[i]);
      }
    }
  }
  return Math.max(hi[0] - lo[0], hi[2] - lo[2]);
}

test('섬 주민 키와 건물 크기를 읽는다', () => {
  assert.equal(resident > 0.3 && resident < 1, true, `주민 키 ${resident}`);
  for (const k of ['house', 'bakery', 'mill', 'shelter', 'power']) assert.equal(LOOKS[k] > 0, true, k);
});

test('문이 있는 건물마다 칸 단위 문 높이 ≥ 주민 키 × 1.05', () => {
  const kinds = Object.keys(doors);
  assert.equal(kinds.length >= 5, true, '문 기록이 다섯 이상');
  for (const name of kinds) {
    const kind = name.replace(/^b-/, '');
    const s = LOOKS[kind] / footprint(`public/packs/legend/isle/${name}.glb`);
    const tile = doors[name] * s;
    assert.equal(tile >= resident * 1.05, true, `${kind}: 문 ${tile.toFixed(3)}칸 < 주민 ${resident} × 1.05`);
  }
});
