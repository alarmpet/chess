// 건물 안 꾸미기(2026-12-04, docs/plans/2026-12-04-building-interiors-plan.md). R1 빵집 방 · R2 놓기 · 돌리기 · 치우기 · 저장 + 쉼터 방.
// 확대하면 지붕과 카메라 쪽 두 벽이 걷히고 방이 보인다. 방은 칸의 0.8 × 0.8 을 4×4 방 칸(0.2)으로 나눈다.
// 방 칸 좌표: cx 0~3 = 왼쪽(-x) → 오른쪽(+x), cz 0~3 = 뒤 벽(-z) → 앞(문, +z). 가구는 w × d 방 칸을 차지하고,
// r(0~3)은 y 축으로 r × 90° 돌린 것이다(r 0 은 앞이 +z, r 1 은 앞이 +x). r 이 홀수면 w · d 가 바뀐다.
// 저장: 마을 저장의 건물 기록 `room: { items: [{ id, cx, cz, r }] }`, 치운 가구는 마을 저장 `furniture: { id: 개수 }` 주머니.
// 모델은 tools/make_isle_rooms.py(점토 장난감 화풍, 정점 색). 순수 데이터 · 함수 — three 없음.
// R3: 여섯 건물 방 · 가구 만들기(공방의 부품 + 도토리, 소품과 같은 값 표 workshop.js CRAFT_PARTS · CRAFT_COINS). 새 화폐는 없다.
// 첫 화면 번들(400KB)에 들지 않게 economy.js 는 이 파일을 부르지 않는다 — 섬 화면 쪽만 부른다.
import { CRAFT_COINS, CRAFT_PARTS } from './workshop.js';

export const ROOM_N = 4;
export const ROOM_CELL = 0.2;
export const ROOM_FLOOR = 0.05;        // 방 바닥 윗면 높이(make_isle_rooms.py FLOOR)
/** 문 칸: 앞 줄 가운데 두 칸. 주민이 드나드는 길이라 늘 비운다. */
export const ROOM_DOOR = [[1, 3], [2, 3]];

/**
 * 가구 목록. size = [w, d] 방 칸, fixed = 방을 말해 주는 고정 가구(옮기고 돌릴 수 있지만 치울 수 없다),
 * wall = 벽에 등을 댄다(r 0 이면 뒤 벽 cz 0, r 1 이면 왼쪽 벽 cx 0), work = 주민이 그 앞에서 일한다, rest = 그 앞에서 쉰다,
 * clip = 그때의 동작(기본 일 Kneel · 쉼 Sit), tier = 만들기 값의 등급(1 흔함 부품 4 · 2 고급 부품 8 + 도토리 10). 고정 가구는 만들 수 없다.
 */
export const FURNITURE = {
  // 빵집(R1)
  oven: { ko: '벽돌 화덕', model: 'furn-oven', size: [2, 2], fixed: true, room: 'bakery', work: true },
  'bread-shelf': { ko: '빵 진열장', model: 'furn-bread-shelf', size: [2, 1], room: 'bakery', wall: true, tier: 2 },
  'dough-table': { ko: '반죽대', model: 'furn-dough-table', size: [1, 1], room: 'bakery', tier: 1 },
  'cafe-table': { ko: '손님 탁자', model: 'furn-cafe-table', size: [1, 1], room: 'bakery', tier: 1 },
  flour: { ko: '밀가루 자루', model: 'furn-flour', size: [1, 1], room: 'bakery', tier: 1 },
  // 산호 쉼터 = 집(R2)
  'straw-bed': { ko: '짚 침대', model: 'furn-straw-bed', size: [2, 1], fixed: true, room: 'shelter', wall: true, rest: true },
  'shell-lamp': { ko: '조개 등', model: 'furn-shell-lamp', size: [1, 1], room: 'shelter', tier: 1 },
  'low-table': { ko: '낮은 탁자', model: 'furn-low-table', size: [1, 1], room: 'shelter', tier: 1 },
  cushion: { ko: '방석', model: 'furn-cushion', size: [1, 1], room: 'shelter', tier: 1 },
  'coral-pot': { ko: '산호 화분', model: 'furn-coral-pot', size: [1, 1], room: 'shelter', tier: 1 },
  // 장터(R3)
  counter: { ko: '계산대', model: 'furn-counter', size: [2, 1], fixed: true, room: 'market', work: true, clip: 'Idle' },
  'display-rack': { ko: '진열 선반', model: 'furn-display-rack', size: [2, 1], room: 'market', wall: true, tier: 2 },
  'fruit-crate': { ko: '과일 상자', model: 'furn-fruit-crate', size: [1, 1], room: 'market', tier: 1 },
  scale: { ko: '저울', model: 'furn-scale', size: [1, 1], room: 'market', tier: 1 },
  'basket-pile': { ko: '바구니 더미', model: 'furn-basket-pile', size: [1, 1], room: 'market', tier: 1 },
  // 물레방아(R3)
  millstone: { ko: '맷돌', model: 'furn-millstone', size: [2, 2], fixed: true, room: 'mill', work: true },
  'tool-rack': { ko: '공구 걸이', model: 'furn-tool-rack', size: [2, 1], room: 'mill', wall: true, tier: 2 },
  'grain-sacks': { ko: '곡물 자루', model: 'furn-grain-sacks', size: [1, 1], room: 'mill', tier: 1 },
  barrel: { ko: '나무 통', model: 'furn-barrel', size: [1, 1], room: 'mill', tier: 1 },
  // 플랑크톤 발전소(R3)
  'orb-stand': { ko: '빛 구슬 받침', model: 'furn-orb-stand', size: [2, 2], fixed: true, room: 'power', work: true, clip: 'Idle' },
  'jar-shelf': { ko: '병 선반', model: 'furn-jar-shelf', size: [2, 1], room: 'power', wall: true, tier: 2 },
  'gauge-panel': { ko: '계기판', model: 'furn-gauge-panel', size: [1, 1], room: 'power', tier: 2 },
  'work-stool': { ko: '작업 의자', model: 'furn-work-stool', size: [1, 1], room: 'power', tier: 1 },
  'cable-reel': { ko: '전선 감개', model: 'furn-cable-reel', size: [1, 1], room: 'power', tier: 1 },
  // 온천(R3)
  bath: { ko: '돌 탕', model: 'furn-bath', size: [2, 2], fixed: true, room: 'spring', rest: true },
  'towel-shelf': { ko: '수건 선반', model: 'furn-towel-shelf', size: [2, 1], room: 'spring', wall: true, tier: 2 },
  'bath-stool': { ko: '나무 의자', model: 'furn-bath-stool', size: [1, 1], room: 'spring', tier: 1 },
  bucket: { ko: '물통', model: 'furn-bucket', size: [1, 1], room: 'spring', tier: 1 },
  'paper-lantern': { ko: '종이 등', model: 'furn-paper-lantern', size: [1, 1], room: 'spring', tier: 1 }
};

/** 방 껍데기가 있는 건물. */
export const ROOMS = {
  bakery: { model: 'room-bakery' },
  shelter: { model: 'room-shelter' },
  market: { model: 'room-market' },
  mill: { model: 'room-mill' },
  power: { model: 'room-power' },
  spring: { model: 'room-spring' }
};

/** 처음 방: 문을 연 건물에 방을 처음 열면 이 배치로 시작한다. */
export const DEFAULT_ROOM = {
  bakery: [
    { id: 'oven', cx: 0, cz: 0, r: 0 },
    { id: 'bread-shelf', cx: 2, cz: 0, r: 0 },
    { id: 'dough-table', cx: 0, cz: 2, r: 0 },
    { id: 'cafe-table', cx: 3, cz: 2, r: 0 },
    { id: 'flour', cx: 0, cz: 3, r: 0 }
  ],
  shelter: [
    { id: 'straw-bed', cx: 0, cz: 0, r: 0 },
    { id: 'shell-lamp', cx: 2, cz: 0, r: 0 },
    { id: 'low-table', cx: 2, cz: 2, r: 0 },
    { id: 'cushion', cx: 3, cz: 2, r: 0 },
    { id: 'coral-pot', cx: 3, cz: 0, r: 0 }
  ],
  market: [
    { id: 'counter', cx: 1, cz: 1, r: 0 },
    { id: 'display-rack', cx: 2, cz: 0, r: 0 },
    { id: 'fruit-crate', cx: 0, cz: 0, r: 0 },
    { id: 'scale', cx: 3, cz: 2, r: 0 },
    { id: 'basket-pile', cx: 0, cz: 3, r: 0 }
  ],
  mill: [
    { id: 'millstone', cx: 1, cz: 0, r: 0 },
    { id: 'tool-rack', cx: 0, cz: 1, r: 1 },
    { id: 'grain-sacks', cx: 3, cz: 0, r: 0 },
    { id: 'barrel', cx: 3, cz: 2, r: 0 }
  ],
  power: [
    { id: 'orb-stand', cx: 0, cz: 0, r: 0 },
    { id: 'jar-shelf', cx: 2, cz: 0, r: 0 },
    { id: 'gauge-panel', cx: 3, cz: 1, r: 0 },
    { id: 'work-stool', cx: 3, cz: 2, r: 0 },
    { id: 'cable-reel', cx: 0, cz: 3, r: 0 }
  ],
  spring: [
    { id: 'bath', cx: 1, cz: 0, r: 0 },
    { id: 'towel-shelf', cx: 0, cz: 0, r: 1 },
    { id: 'bucket', cx: 3, cz: 0, r: 0 },
    { id: 'bath-stool', cx: 3, cz: 2, r: 0 },
    { id: 'paper-lantern', cx: 0, cz: 3, r: 0 }
  ]
};

const rot = (r) => ((Number(r) || 0) % 4 + 4) % 4;
/** 돌린 뒤의 크기 [w, d]. */
export function sizeOf(item) {
  const [w, d] = FURNITURE[item.id]?.size || [1, 1];
  return rot(item.r) % 2 ? [d, w] : [w, d];
}

/** 방 칸(가구 왼뒤 모서리 cx, cz 와 크기 w, d) → 칸 중심 기준 가구 가운데 [x, z]. */
export function cellXZ(cx, cz, w = 1, d = 1) {
  const left = -(ROOM_N * ROOM_CELL) / 2;
  return [left + (cx + w / 2) * ROOM_CELL, left + (cz + d / 2) * ROOM_CELL];
}

/** 가구 가운데 [x, z]와 모델을 돌릴 각(y 축, 라디안). */
export function itemPose(item) {
  const [w, d] = sizeOf(item);
  const [x, z] = cellXZ(item.cx, item.cz, w, d);
  return { x, z, yaw: (rot(item.r) * Math.PI) / 2 };
}

/** 가구가 덮는 방 칸들. */
export function footprint(item) {
  const [w, d] = sizeOf(item);
  const out = [];
  for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) out.push([item.cx + i, item.cz + j]);
  return out;
}

/** 방 배치가 맞는가: 모르는 가구 · 방 밖 · 겹침 · 문 칸 막기 · 벽 가구가 벽에서 떨어짐이 없어야 한다. 틀린 까닭 목록(맞으면 빈 목록). */
export function roomProblems(items) {
  const used = new Set();
  const out = [];
  const door = new Set(ROOM_DOOR.map(([x, z]) => `${x},${z}`));
  for (const it of items) {
    const f = FURNITURE[it.id];
    if (!f) { out.push(`모르는 가구 ${it.id}`); continue; }
    const r = rot(it.r);
    if (f.wall && !((r === 0 && it.cz === 0) || (r === 1 && it.cx === 0))) out.push(`${it.id} 는 벽에 붙어야 한다`);
    for (const [x, z] of footprint(it)) {
      const key = `${x},${z}`;
      if (x < 0 || z < 0 || x >= ROOM_N || z >= ROOM_N) out.push(`${it.id} 방 밖 ${key}`);
      else if (door.has(key)) out.push(`${it.id} 가 문 칸 ${key} 을 막는다`);
      else if (used.has(key)) out.push(`${it.id} 가 ${key} 에서 겹친다`);
      used.add(key);
    }
  }
  return out;
}

/** 이 방의 가구들(저장에 없으면 처음 배치의 사본). */
export function roomItems(b) {
  // 저장은 첫 화면 쪽(economy.js)이 정리하지 않는다 — 읽을 때마다 여기서 정리해 그 자리에 둔다(틀린 자리 · 모르는 가구는 버린다, 같은 결과를 다시 내는 정리)
  if (b?.room) b.room = sanitizeRoom(b.room) || { items: [] };
  if (b?.room && Array.isArray(b.room.items)) return b.room.items;
  return (DEFAULT_ROOM[b?.kind] || []).map((i) => ({ ...i }));
}

/** 그 가구를 (cx, cz, r)로 두면 맞는가 — 놓을 칸 미리보기와 실제 놓기가 같은 판정을 쓴다(12-04 D1 교훈). skip 은 옮기는 중인 가구의 번호. */
export function canPlace(items, item, skip = -1) {
  const rest = items.filter((_, i) => i !== skip);
  return roomProblems([...rest, item]).length === 0 && roomProblems(rest).length === 0;
}

/** 미리보기: 그 가구를 r 로 두었을 때 놓을 수 있는 왼뒤 모서리 칸들. */
export function placeableCells(items, id, r = 0, skip = -1) {
  const out = [];
  for (let cz = 0; cz < ROOM_N; cz++) for (let cx = 0; cx < ROOM_N; cx++) if (canPlace(items, { id, cx, cz, r: rot(r) }, skip)) out.push([cx, cz]);
  return out;
}

/** 방 칸 하나를 덮는 가구의 번호(없으면 -1). */
export function itemAt(items, cx, cz) {
  return items.findIndex((it) => footprint(it).some(([x, z]) => x === cx && z === cz));
}

const building = (v, id) => (v.built || []).find((b) => b.id === id && b.ready && ROOMS[b.kind]);
const own = (b) => { const items = roomItems(b); if (!b.room) b.room = { items }; return b.room.items; };

/**
 * 가구를 놓는다(마을 저장을 고친다). from 이 'pouch' 면 주머니에서 꺼내고, 숫자면 방 안의 그 가구를 옮기거나 돌린다.
 * @param {any} v
 * @param {number} buildingId
 * @param {{ id?: string, cx: number, cz: number, r?: number }} spot
 * @param {number | 'pouch'} [from]
 * @returns {{ ok: boolean, why?: string }}
 */
export function placeFurniture(v, buildingId, { id, cx, cz, r = 0 }, from = 'pouch') {
  const b = building(v, buildingId);
  if (!b) return { ok: false, why: '방이 없는 건물' };
  const items = own(b);
  const skip = from === 'pouch' ? -1 : Number(from);
  if (from !== 'pouch' && !items[skip]) return { ok: false, why: '없는 가구' };
  const pick = from === 'pouch' ? id : items[skip].id;
  v.furniture = sanitizeFurniture(v.furniture);
  if (from === 'pouch' && !((v.furniture || {})[pick] > 0)) return { ok: false, why: '주머니에 없다' };
  const next = { id: pick, cx, cz, r: rot(r) };
  if (!canPlace(items, next, skip)) return { ok: false, why: '그 칸에는 놓을 수 없다' };
  if (from === 'pouch') {
    v.furniture[pick] -= 1;
    if (!v.furniture[pick]) delete v.furniture[pick];
    items.push(next);
  } else items[skip] = next;
  return { ok: true };
}

/**
 * 가구를 치워 주머니에 넣는다. 고정 가구는 치울 수 없다.
 * @param {any} v
 * @param {number} buildingId
 * @param {number} index
 * @returns {{ ok: boolean, why?: string }}
 */
export function storeFurniture(v, buildingId, index) {
  const b = building(v, buildingId);
  if (!b) return { ok: false, why: '방이 없는 건물' };
  const items = own(b);
  const it = items[index];
  if (!it) return { ok: false, why: '없는 가구' };
  if (FURNITURE[it.id]?.fixed) return { ok: false, why: `${FURNITURE[it.id].ko}는 이 방의 얼굴이라 치울 수 없어요` };
  items.splice(index, 1);
  v.furniture = sanitizeFurniture(v.furniture);
  v.furniture[it.id] = (v.furniture[it.id] || 0) + 1;
  return { ok: true };
}

/** 저장에서 읽은 방: 모르는 가구 · 틀린 자리는 앞에서부터 하나씩 넣어 보며 맞는 것만 남긴다. 저장에 방이 없으면 null(처음 배치를 쓴다). */
export function sanitizeRoom(raw) {
  if (!raw || !Array.isArray(raw.items)) return null;
  const out = [];
  for (const it of raw.items) {
    if (!it || !FURNITURE[it.id]) continue;
    const next = { id: it.id, cx: Math.floor(Number(it.cx)), cz: Math.floor(Number(it.cz)), r: rot(it.r) };
    if (canPlace(out, next)) out.push(next);
  }
  return { items: out };
}

/** 저장에서 읽은 주머니: 아는 가구(고정 가구 빼고)의 양의 정수만. */
export function sanitizeFurniture(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, n] of Object.entries(raw)) if (FURNITURE[id] && !FURNITURE[id].fixed && Number.isInteger(n) && n > 0) out[id] = Math.min(n, 99);   // 고정 가구는 주머니에 들지 않는다(새 섬으로 옮길 때 딸려 온 것)
  return out;
}

/**
 * 주민이 방에서 있을 자리: 일터 가구(work) 앞에서 일하고(무릎), 없으면 쉼 가구(rest) 앞에서 쉰다(앉기). 둘 다 없으면 방 가운데.
 * 「앞」은 돌린 방향을 따른다. 그 칸이 방 밖이면 가구 가운데 옆에 선다.
 * @returns {{ x: number, z: number, yaw: number, clip: string }}
 */
export function workSpot(items) {
  const it = items.find((i) => FURNITURE[i.id]?.work) || items.find((i) => FURNITURE[i.id]?.rest);
  if (!it) return { x: 0, z: 0, yaw: Math.PI, clip: 'Idle' };
  const clip = FURNITURE[it.id].clip || (FURNITURE[it.id].work ? 'Kneel' : 'Sit');
  const [w, d] = sizeOf(it);
  const r = rot(it.r);
  const [mx, mz] = cellXZ(it.cx, it.cz, w, d);
  const half = ROOM_CELL / 2;
  const reach = (n) => (n * ROOM_CELL) / 2 + half;
  // 가구의 앞 방향(r 0: +z, r 1: +x, r 2: -z, r 3: -x)으로 한 칸 나가 가구를 바라본다
  const out = [[mx, mz + reach(d), Math.PI], [mx + reach(w), mz, -Math.PI / 2], [mx, mz - reach(d), 0], [mx - reach(w), mz, Math.PI / 2]][r];
  const lim = (ROOM_N * ROOM_CELL) / 2 - half;
  return { x: Math.max(-lim, Math.min(lim, out[0])), z: Math.max(-lim, Math.min(lim, out[1])), yaw: out[2], clip };
}

/** 이 가구를 공방에서 만드는 값(소품과 같은 등급 표). 고정 가구 · 모르는 가구는 null. */
export function furnitureCost(id) {
  const t = FURNITURE[id]?.tier;
  if (!t || FURNITURE[id].fixed || !CRAFT_PARTS[t]) return null;
  return { parts: CRAFT_PARTS[t], coins: CRAFT_COINS[t] };
}

/** 그 방에서 만들 수 있는 가구(고정 가구 빼고). */
export function craftableFor(kind) {
  return Object.keys(FURNITURE).filter((id) => FURNITURE[id].room === kind && furnitureCost(id));
}

/**
 * 공방에서 가구를 만들어 가구 주머니에 넣는다. 만들었으면 null, 아니면 까닭('none' 공방 없음 · 'kind' · 'parts' · 'coins' · 'reserve').
 * reserve 는 남겨 둘 도토리(다음 건물 몫) — 소품 만들기(workshop.js craftProp)와 같은 뜻.
 */
export function craftFurniture(v, id, { reserve = 0 } = {}) {
  const w = v.workshop;
  if (!w) return 'none';
  const cost = furnitureCost(id);
  if (!cost) return 'kind';
  if (w.parts < cost.parts) return 'parts';
  if (v.coins < cost.coins) return 'coins';
  if (cost.coins > 0 && v.coins - cost.coins < reserve) return 'reserve';
  v.coins -= cost.coins;
  w.parts -= cost.parts;
  w.crafted = (w.crafted || 0) + 1;
  v.furniture = sanitizeFurniture(v.furniture);
  v.furniture[id] = (v.furniture[id] || 0) + 1;
  return null;
}
