// 건물 안 꾸미기 R1(src/village/rooms.js): 처음 방 배치가 맞고, 판정이 틀린 배치를 잡고, 주민 일 자리가 화덕 앞이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { DEFAULT_ROOM, FURNITURE, ROOMS, ROOM_CELL, ROOM_N, cellXZ, footprint, roomProblems, workSpot } from '../src/village/rooms.js';

test('처음 빵집 방은 판정을 통과하고, 고정 가구(화덕)가 있다', () => {
  const items = DEFAULT_ROOM.bakery;
  assert.deepEqual(roomProblems(items), []);
  assert.ok(items.some((i) => FURNITURE[i.id].fixed));
});

test('판정은 방 밖 · 겹침 · 문 칸 · 벽 가구 떨어짐 · 모르는 가구를 잡는다', () => {
  assert.equal(roomProblems([{ id: 'oven', cx: 3, cz: 0 }]).length > 0, true);
  assert.equal(roomProblems([{ id: 'oven', cx: 0, cz: 0 }, { id: 'flour', cx: 1, cz: 1 }]).some((p) => p.includes('겹친다')), true);
  assert.equal(roomProblems([{ id: 'flour', cx: 2, cz: 3 }]).some((p) => p.includes('문 칸')), true);
  assert.equal(roomProblems([{ id: 'bread-shelf', cx: 2, cz: 1 }]).some((p) => p.includes('벽에 붙어야')), true);
  assert.equal(roomProblems([{ id: 'sofa', cx: 0, cz: 0 }]).some((p) => p.includes('모르는')), true);
});

const r = (xs) => xs.map((v) => +v.toFixed(10));
test('방 칸 좌표: 4×4 가 칸 안 0.8 × 0.8 에 들고, 2×2 가구 가운데는 두 칸 사이', () => {
  assert.deepEqual(r(cellXZ(0, 0)), [-0.3, -0.3]);
  assert.deepEqual(r(cellXZ(3, 3)), [0.3, 0.3]);
  assert.deepEqual(r(cellXZ(0, 0, 2, 2)), [-0.2, -0.2]);
  assert.equal(+(ROOM_N * ROOM_CELL).toFixed(10), 0.8);
  assert.equal(footprint({ id: 'oven', cx: 0, cz: 0 }).length, 4);
});

test('주민 일 자리는 화덕 바로 앞 칸, 화덕을 바라본다', () => {
  const s = workSpot(DEFAULT_ROOM.bakery);
  assert.equal(+s.x.toFixed(10), -0.2);
  assert.equal(+s.z.toFixed(10), 0.1);
  assert.equal(s.yaw, Math.PI);
  assert.deepEqual(workSpot([]), { x: 0, z: 0, yaw: Math.PI, clip: 'Idle' });
  assert.equal(s.clip, 'Kneel');
});

test('방 · 가구 모델 파일이 있다', () => {
  for (const r of Object.values(ROOMS)) assert.ok(existsSync(`public/packs/legend/isle/${r.model}.glb`), r.model);
  for (const f of Object.values(FURNITURE)) assert.ok(existsSync(`public/packs/legend/isle/${f.model}.glb`), f.model);
});

// ── R2: 놓기 · 돌리기 · 치우기 · 저장
import { canPlace, itemAt, placeFurniture, placeableCells, roomItems, sanitizeFurniture, sanitizeRoom, sizeOf, storeFurniture } from '../src/village/rooms.js';
import { newVillage, sanitizeVillage } from '../src/village/economy.js';

function bakeryVillage() {
  const v = newVillage();
  v.built.push({ id: 7, kind: 'bakery', sq: 'd4', tenant: 'panda_1', level: 0, ready: true });
  v.built.push({ id: 8, kind: 'shelter', sq: 'b2', tenant: 'meerkat_0', level: 0, ready: true });
  return v;
}
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

test('미리보기 칸 = 실제로 놓이는 칸 (무작위 방 200개 · 가구 · 네 방향 · 16칸, 어긋남 0)', () => {
  const ids = Object.keys(FURNITURE);
  let checked = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const r = rng(seed);
    const items = [];
    for (let k = 0; k < 6; k++) {
      const it = { id: ids[Math.floor(r() * ids.length)], cx: Math.floor(r() * 4), cz: Math.floor(r() * 4), r: Math.floor(r() * 4) };
      if (canPlace(items, it)) items.push(it);
    }
    const loose = ids.filter((x) => !FURNITURE[x].fixed);   // 주머니에서 꺼내 놓는 것은 고정 가구가 아닌 것뿐(고정 가구는 주머니에 들지 않는다)
    const id = loose[Math.floor(r() * loose.length)];
    for (let rr = 0; rr < 4; rr++) {
      const shown = new Set(placeableCells(items, id, rr).map(([x, z]) => `${x},${z}`));
      for (let cz = 0; cz < 4; cz++) for (let cx = 0; cx < 4; cx++) {
        const v = bakeryVillage();
        v.built[0].room = { items: items.map((i) => ({ ...i })) };
        v.furniture = { [id]: 1 };
        const res = placeFurniture(v, 7, { id, cx, cz, r: rr });
        assert.equal(res.ok, shown.has(`${cx},${cz}`), `방 ${seed} ${id} r${rr} ${cx},${cz}`);
        checked += 1;
      }
    }
  }
  assert.ok(checked === 200 * 4 * 16);
});

test('옮기기 · 돌리기: 제자리 돌리기는 자기와 겹치지 않고, 돌리면 크기가 바뀐다', () => {
  const v = bakeryVillage();
  const before = roomItems(v.built[0]).length;
  const i = itemAt(roomItems(v.built[0]), 3, 2);    // 손님 탁자
  assert.equal(placeFurniture(v, 7, { cx: 3, cz: 1, r: 1 }, i).ok, true);
  assert.equal(v.built[0].room.items.length, before);
  assert.deepEqual(sizeOf({ id: 'bread-shelf', r: 1 }), [1, 2]);
  // 진열장을 왼쪽 벽(r 1, cx 0)으로 — 화덕이 막고 있어 뒤 왼쪽은 안 되고 왼쪽 앞쪽 줄은 된다
  const shelf = v.built[0].room.items.findIndex((it) => it.id === 'bread-shelf');
  assert.equal(placeFurniture(v, 7, { cx: 0, cz: 0, r: 1 }, shelf).ok, false);
  assert.equal(placeFurniture(v, 7, { cx: 2, cz: 0, r: 1 }, shelf).ok, false, '왼쪽 벽이 아니다');
});

test('치우기: 주머니로 가고 다시 놓을 수 있다 · 고정 가구는 못 치운다 · 저장 왕복', () => {
  const v = bakeryVillage();
  const items = roomItems(v.built[0]);
  const flour = items.findIndex((it) => it.id === 'flour');
  assert.equal(storeFurniture(v, 7, flour).ok, true);
  assert.equal(v.furniture.flour, 1);
  const oven = v.built[0].room.items.findIndex((it) => it.id === 'oven');
  assert.equal(storeFurniture(v, 7, oven).ok, false);
  // 빵집에서 치운 자루를 쉼터에 놓아도 된다(어울림은 R3)
  assert.equal(placeFurniture(v, 8, { id: 'flour', cx: 0, cz: 2, r: 0 }).ok, true);
  assert.equal(v.furniture.flour, undefined);
  const back = sanitizeVillage(JSON.parse(JSON.stringify(v)));
  assert.deepEqual(back.built[0].room, v.built[0].room);
  assert.deepEqual(back.built[1].room, v.built[1].room);
  assert.deepEqual(back.furniture, {});
});

test('저장 정리: 모르는 가구 · 겹침 · 방 밖은 버리고, 주머니는 아는 가구의 양의 정수만', () => {
  const room = sanitizeRoom({ items: [{ id: 'oven', cx: 0, cz: 0 }, { id: 'flour', cx: 1, cz: 1 }, { id: 'sofa', cx: 3, cz: 3 }, { id: 'flour', cx: 5, cz: 0 }, { id: 'flour', cx: 3, cz: 3, r: 6 }] });
  assert.deepEqual(room.items, [{ id: 'oven', cx: 0, cz: 0, r: 0 }, { id: 'flour', cx: 3, cz: 3, r: 2 }]);
  assert.equal(sanitizeRoom(null), null);
  assert.deepEqual(sanitizeFurniture({ flour: 2, sofa: 1, oven: -1, cushion: 1.5 }), { flour: 2 });
});

test('쉼터 주민은 침대 앞에서 쉰다(앉기)', () => {
  const s = workSpot(DEFAULT_ROOM.shelter);
  assert.equal(s.clip, 'Sit');
  assert.equal(+s.z.toFixed(10), -0.1);
});

test('저장을 읽을 때 정리: 손으로 망가뜨린 방도 읽는 순간 맞는 가구만 남는다(첫 화면 번들 밖에서)', () => {
  const b = { id: 1, kind: 'bakery', ready: true, room: { items: [{ id: 'oven', cx: 0, cz: 0 }, { id: 'oven', cx: 1, cz: 1 }, { id: 'nope', cx: 3, cz: 3 }] } };
  assert.deepEqual(roomItems(b), [{ id: 'oven', cx: 0, cz: 0, r: 0 }]);
  assert.deepEqual(roomItems(b), [{ id: 'oven', cx: 0, cz: 0, r: 0 }], '다시 읽어도 같다');
});

// ── R3: 여섯 방 · 가구 만들기
import { craftFurniture, craftableFor, furnitureCost } from '../src/village/rooms.js';
import { BUILDINGS } from '../src/village/economy.js';

test('여섯 건물 방: 있는 건물이고, 처음 배치가 판정을 통과하고, 고정 가구 하나 · 만들 가구 셋 이상', () => {
  assert.deepEqual(Object.keys(ROOMS).sort(), ['bakery', 'market', 'mill', 'power', 'shelter', 'spring']);
  for (const kind of Object.keys(ROOMS)) {
    assert.ok(BUILDINGS[kind], kind);
    assert.deepEqual(roomProblems(DEFAULT_ROOM[kind]), [], kind);
    assert.equal(DEFAULT_ROOM[kind].filter((i) => FURNITURE[i.id].fixed).length, 1, kind);
    assert.ok(craftableFor(kind).length >= 3, kind);
    assert.ok(DEFAULT_ROOM[kind].every((i) => FURNITURE[i.id].room === kind), kind);
    assert.notEqual(workSpot(DEFAULT_ROOM[kind]).clip, undefined, kind);
  }
  for (const [id, f] of Object.entries(FURNITURE)) assert.ok(f.fixed ? !furnitureCost(id) : [1, 2].includes(f.tier), id);
});

test('가구 만들기: 공방 · 부품 · 도토리 · 다음 건물 몫을 본다, 만들면 주머니에 든다', () => {
  const v = bakeryVillage();
  assert.equal(craftFurniture(v, 'flour'), 'none');
  v.workshop = { sq: 'e2', work: 0, parts: 3, made: 0, crafted: 0 };
  v.coins = 50;
  assert.equal(craftFurniture(v, 'oven'), 'kind', '고정 가구는 못 만든다');
  assert.equal(craftFurniture(v, 'flour'), 'parts');
  v.workshop.parts = 20;
  assert.equal(craftFurniture(v, 'flour'), null);
  assert.deepEqual([v.workshop.parts, v.coins, v.furniture.flour, v.workshop.crafted], [16, 50, 1, 1]);
  assert.equal(craftFurniture(v, 'bread-shelf', { reserve: 45 }), 'reserve');
  assert.equal(craftFurniture(v, 'bread-shelf'), null);
  assert.deepEqual([v.workshop.parts, v.coins, v.furniture['bread-shelf']], [8, 40, 1]);
  v.coins = 5;
  assert.equal(craftFurniture(v, 'bread-shelf'), 'coins');
});

test('새 섬으로 갈 때 방에 놓은 가구는 주머니로 따라간다(고정 가구는 주머니에서 빠진다)', async () => {
  const { startNewIsland, KIND_ORDER } = await import('../src/village/economy.js');
  const v = bakeryVillage();
  v.built = KIND_ORDER.map((kind, i) => ({ id: i + 1, kind, sq: `${'abcdefgh'[i]}2`, tenant: null, level: 0, ready: true }));
  const bakery = v.built.find((b) => b.kind === 'bakery');
  v.workshop = { sq: 'e2', work: 0, parts: 20, made: 0, crafted: 0 };
  craftFurniture(v, 'cafe-table');
  assert.equal(placeFurniture(v, bakery.id, { id: 'cafe-table', cx: 3, cz: 3, r: 0 }).ok, true);
  assert.equal(startNewIsland(v, 'panda'), true);
  assert.equal(v.built.length, 0);
  const pouch = sanitizeFurniture(v.furniture);
  assert.equal(pouch['cafe-table'], 2, '처음 탁자 + 만든 탁자');
  assert.equal(pouch.oven, undefined, '화덕은 따라가지 않는다');
  assert.equal(pouch.flour, 1);
});

test('옮기기 미리보기 = 실제 옮기기 (무작위 방 200개 · 방 안 가구 모두(고정 가구 포함) · 네 방향 · 16칸)', () => {
  const ids = Object.keys(FURNITURE);
  let checked = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const r = rng(seed * 7 + 3);
    const items = [];
    for (let k = 0; k < 6; k++) {
      const it = { id: ids[Math.floor(r() * ids.length)], cx: Math.floor(r() * 4), cz: Math.floor(r() * 4), r: Math.floor(r() * 4) };
      if (canPlace(items, it)) items.push(it);
    }
    items.forEach((it, k) => {
      for (let rr = 0; rr < 4; rr++) {
        const shown = new Set(placeableCells(items, it.id, rr, k).map(([x, z]) => `${x},${z}`));
        for (let cz = 0; cz < 4; cz++) for (let cx = 0; cx < 4; cx++) {
          const v = bakeryVillage();
          v.built[0].room = { items: items.map((i) => ({ ...i })) };
          assert.equal(placeFurniture(v, 7, { cx, cz, r: rr }, k).ok, shown.has(`${cx},${cz}`), `방 ${seed} #${k} r${rr} ${cx},${cz}`);
          checked += 1;
        }
      }
    });
  }
  assert.ok(checked > 10000, String(checked));
});

// ── R4: 일꾼의 하루
import { FAVORITE, buildCrew, favoriteIn } from '../src/village/rooms.js';
import { JOBS } from '../src/village/workers.js';

test('밤에는 쉼 가구 앞에서 앉는다 · 낮에는 일터', () => {
  const items = [...DEFAULT_ROOM.bakery.filter((i) => i.id !== 'cafe-table' && i.id !== 'flour'), { id: 'cushion', cx: 3, cz: 2, r: 0 }];
  assert.equal(workSpot(items).clip, 'Kneel');
  assert.equal(workSpot(items, 'rest').clip, 'Kneel', '쉼 가구가 없으면 밤에도 일터');
  const bed = [...DEFAULT_ROOM.shelter];
  assert.equal(workSpot(bed, 'rest').clip, 'Sit');
  const both = [{ id: 'oven', cx: 0, cz: 0, r: 0 }, { id: 'straw-bed', cx: 2, cz: 0, r: 0 }];
  assert.equal(workSpot(both).clip, 'Kneel');
  assert.equal(workSpot(both, 'rest').clip, 'Sit');
  assert.ok(workSpot(both, 'rest').x > 0, '침대 앞(오른쪽)');
});

test('단골 가구: 여섯 직업마다 있는 가구, 방에 있으면 찾는다', () => {
  for (const j of Object.values(JOBS)) assert.ok(FURNITURE[FAVORITE[j.id]], j.id);
  assert.equal(new Set(Object.values(FAVORITE)).size, 6);
  assert.equal(favoriteIn(DEFAULT_ROOM.shelter, 'mayor'), 1);
  assert.equal(favoriteIn(DEFAULT_ROOM.bakery, 'mayor'), -1);
});

test('짓는 일꾼: 짓는 건물마다 한 명, 코뿔소 먼저, 한 명은 한 곳만', () => {
  const v = newVillage();
  v.built.push({ id: 1, kind: 'bakery', sq: 'd4', ready: false }, { id: 2, kind: 'market', sq: 'f4', ready: false }, { id: 3, kind: 'mill', sq: 'b4', ready: true });
  const crew = buildCrew(v, [{ key: 'a', animal: 'panda' }, { key: 'b', animal: 'rhino' }]);
  assert.deepEqual(crew, [{ buildingId: 1, key: 'b' }, { buildingId: 2, key: 'a' }]);
  assert.deepEqual(buildCrew(v, [{ key: 'a', animal: 'panda' }]), [{ buildingId: 1, key: 'a' }]);
  assert.deepEqual(buildCrew(v, []), []);
});

// ── 어울림 점수(대표 12-04 「어울림만 점수」)
import { roomPoints } from '../src/village/rooms.js';
import { decorScore } from '../src/village/economy.js';

test('어울림 점수: 그 방 가구만 소품 등급 점수, 다른 방 가구 0, 처음 배치 몫은 뺀다', () => {
  assert.equal(roomPoints('bakery', DEFAULT_ROOM.bakery), 0, '처음 방은 0');
  assert.equal(roomPoints('bakery', [...DEFAULT_ROOM.bakery, { id: 'flour', cx: 3, cz: 3, r: 0 }]), 5);
  assert.equal(roomPoints('bakery', [...DEFAULT_ROOM.bakery, { id: 'cushion', cx: 3, cz: 3, r: 0 }]), 0, '쉼터 가구는 빵집에서 0');
  assert.equal(roomPoints('bakery', [{ id: 'oven', cx: 0, cz: 0, r: 0 }]), 0, '처음 가구를 치워도 음수는 없다');
  const v = bakeryVillage();
  v.workshop = { sq: 'e2', work: 0, parts: 20, made: 0, crafted: 0 };
  const before = decorScore(v);
  craftFurniture(v, 'flour');
  assert.equal(placeFurniture(v, 7, { id: 'flour', cx: 3, cz: 3, r: 0 }).ok, true);
  assert.equal(decorScore(v), before + 5);
  craftFurniture(v, 'cushion');
  assert.equal(placeFurniture(v, 7, { id: 'cushion', cx: 1, cz: 1, r: 0 }).ok, false, '화덕 자리');
  const i = v.built[0].room.items.findIndex((it) => it.id === 'flour');
  assert.equal(storeFurniture(v, 7, i).ok, true);
  assert.equal(decorScore(v), before, '치우면 점수도 빠진다');
  v.built[0].room.points = 99999;
  assert.equal(decorScore(v), before + 120, '손댄 저장은 한 방 120 까지');
});
