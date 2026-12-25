// Village game rules (docs/plans/2026-10-31-crown-island-plan.md). Pure: time is passed in, nothing touches the DOM.
// Every number here is a prototype guess, not a measured balance.
import { replayGame, growVillage, emptyVillage, addSteps } from './roster.js';
import { sanitizeKeep } from './keepsakes.js';
import { seededRoll } from '../cards/economy.js';

import { PARTS_MAX, WORK_MAX, WORK_PER_GAME, addWork, produceParts, sanitizeWorkshop } from './workshop.js';
import { advanceArch, archCost, boostedAnimals, emptyArch, giveSpecialties, islandIndex, nextChoices, sanitizeArch } from './archipelago.js';
import { growLandmark, landmarkPoints, sanitizeLandmark } from './landmarks.js';

export const VILLAGE_KEY = 'wildcrown.village.v1';
export const COINS = { win: 30, draw: 20, loss: 15 };
export const PET_DAILY_CAP = 10;            // Pokémon GO buddy: a daily heart cap ends the session kindly
export const MVP_HEARTS = 5;
export const HEART_STAGES = [[60, 'starlit'], [30, 'adult'], [10, 'grown'], [0, 'baby']];
// Rival visits run on finished games, not on the clock (island-economy plan §5, direction plan DR-0c, 2026-11-10):
// the old 「10 acorns every 4 hours」 was the only income that needed no chess. A visitor now comes once every
// VISIT_EVERY_GAMES finished games and leaves a common prop in the stash instead of acorns.
export const VISIT_EVERY_GAMES = 4;
export const VISIT_GIFT_PROPS = ['flowerbed', 'bench', 'signpost'];
export const VISIT_GIFT = 0;                 // acorns from a visit — none since DR-0c (kept for old imports)
export const GRAIN_MAX = 20;                // a full barn stops the field, nothing is thrown away
export const BREAD_MAX = 10;
export const GRAIN_PRICE = 2;
export const BREAD_PRICE = 8;
export const BONUS_MAX = 3;
export const LEVEL_MAX = 3;
export const QUEST_FROM_GAME = 5;           // the first games show only capturing and building
export const DEW_GRAIN = 1;                 // garden-short G2: a starting guess, to be compared on and off in play tests

// The chess game is the clock: a building placed now opens when the next game ends, and nothing runs on real time.
// minRarity is the resident a building needs to work: any animal of that rarity or better, never one named card.
// Names follow the undersea village (atlantis plan §3.4, decision 6); rules and costs are unchanged.
export const BUILDINGS = {
  field: { ko: '밭', en: 'Field', cost: 20, minRarity: 0, icon: '🌾', effect: '판이 끝나면 곡물이 자랍니다' },
  shelter: { ko: '산호 쉼터', en: 'Coral hut', cost: 30, minRarity: 0, icon: '🌳', effect: '이번 판 나무만큼 하트가 모입니다' },
  mill: { ko: '물레방아', en: 'Water wheel', cost: 40, minRarity: 0, icon: '💧', effect: '빵집이 곡물을 절반만 씁니다' },
  market: { ko: '장터', en: 'Market', cost: 60, minRarity: 0, icon: '🧺', effect: '남은 곡물과 빵을 도토리로 팝니다' },
  bakery: { ko: '빵집', en: 'Bakery', cost: 80, minRarity: 1, icon: '🥖', effect: '곡물로 빵을 굽습니다' },
  power: { ko: '플랑크톤 발전소', en: 'Plankton station', cost: 120, star: 3, minRarity: 1, icon: '✨', effect: '섬에 밤이 오고 모든 건물이 +1' },
  spring: { ko: '온천', en: 'Hot spring', cost: 160, star: 5, minRarity: 1, icon: '♨️', effect: '빵 하나가 하트 셋이 됩니다' },
  stage: { ko: '축제 무대', en: 'Festival stage', cost: 240, star: 8, minRarity: 2, icon: '🎪', effect: '의뢰를 해내면 그 동물의 축제가 열립니다' }
};
export const KIND_ORDER = Object.keys(BUILDINGS);
// 별가루(시장 경제 ME-1): 상위 건물 셋 · 희귀 · 전설 소품은 도토리와 별가루가 「둘 다」 든다. 별가루는 체스에서 한 일에서만 나온다
// (src/cards/economy.js settleStardust). 지갑은 카드 저장(`col.dust`)에 있어서, 쓰는 함수는 `col` 을 받아 거기서 뺀다. 섬마다 오르지 않는다.
export const buildingStar = (kind) => BUILDINGS[kind]?.star || 0;
const dustOf = (col) => Math.max(0, Number(col?.dust) || 0);

const FILES = 'abcdefgh';
const RAY = 3;                              // sliders stop here: a full chess line would cover the whole island
const ORTHO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const RING2 = [];
for (let df = -2; df <= 2; df++) for (let dr = -2; dr <= 2; dr++) if (Math.max(Math.abs(df), Math.abs(dr)) === 2) RING2.push([df, dr]);
const BOOSTED = {
  kangaroo: { steps: [...KNIGHT, ...KNIGHT.map(([a, b]) => [a * 2, b * 2])] },
  panda: { rays: DIAG, reach: 7 },
  rhino: { rays: ORTHO, reach: 7 },
  tiger: { rays: [...ORTHO, ...DIAG], reach: 3 },
  lion: { steps: [...ORTHO, ...DIAG, ...RING2] }
};
const SHAPES = {
  meerkat: { steps: [[0, 1]] },
  kangaroo: { steps: KNIGHT },
  panda: { rays: DIAG },
  rhino: { rays: ORTHO },
  tiger: { rays: [...ORTHO, ...DIAG], reach: 2 },
  lion: { steps: [...ORTHO, ...DIAG] }
};

/**
 * Squares a resident of this animal touches from `sq`: the way that chess piece moves, kept on the island.
 * `boosted` 는 그 동물의 섬(군도 AR-2)에서 넓어진 모양: 캥거루는 두 번 뛴 L자, 판다·코뿔소는 줄이 섬 끝까지, 호랑이는 세 칸, 사자는 둘레 두 칸.
 */
export function influenceSquares(animal, sq, boosted = false) {
  const base = SHAPES[animal];
  if (!base) return [];
  const shape = boosted ? BOOSTED[animal] || base : base;
  const f = FILES.indexOf(sq[0]);
  const r = Number(sq[1]);
  const out = [];
  const add = (df, dr) => {
    const nf = f + df;
    const nr = r + dr;
    if (nf >= 0 && nf < 8 && nr >= 1 && nr <= 8) out.push(`${FILES[nf]}${nr}`);
  };
  for (const [df, dr] of shape.steps || []) add(df, dr);
  for (const [df, dr] of shape.rays || []) for (let i = 1; i <= (shape.reach || RAY); i++) add(df * i, dr * i);
  return out;
}

export const tenantAnimal = (id) => id.split('_')[0];
export const tenantRarity = (id) => Number(id.split('_')[1]);

/** Extra output a building gets from the residents whose shape reaches it. Better cards touch twice as hard. */
export function influenceBonus(v, building) {
  let bonus = 0;
  for (const b of v.built) {
    if (b === building || !b.tenant || !b.ready) continue;
    const animal = tenantAnimal(b.tenant);
    if (influenceSquares(animal, b.sq, boostedAnimals(v.arch).includes(animal)).includes(building.sq)) bonus += tenantRarity(b.tenant) >= 1 ? 2 : 1;
  }
  return Math.min(BONUS_MAX, bonus);
}

const blank = () => ({
  v: 2,
  coins: 30,
  grain: 0,
  bread: 0,
  map: emptyVillage(),
  hearts: {},
  names: {},
  built: [],
  decor: [{ kind: 'house', sq: 'g7' }],
  flags: [],
  nextId: 1,
  night: false,
  quest: null,
  festival: null,
  island: 1,
  walk: null,
  petDay: '',
  petCount: 0,
  rivals: {},
  visits: {},
  gifts: [],
  lastSeen: 0,
  games: 0,
  dewDay: '',
  dewAt: 0,
  seed: 0,
  week: { w: -1, n: 0, pick: null },
  shelf: { g: -1, n: 0, lv: 1, xp: 0, slots: [] },
  stash: {},
  workshop: null,       // 공방(WS-1): 받기 전에는 null — src/village/workshop.js
  arch: emptyArch(),    // 군도(AR-1): 지금 섬과 끝낸 섬들 — src/village/archipelago.js
  pending: [],          // DR-3: guests' gifts waiting on the island until 「모아 받기」
  guestBook: {},        // DR-3: guest kind → visits so far
  keep: [],             // 기념물(11-30): 잡은 칸에 선 꽃밭·이정표·등불… — src/village/keepsakes.js
  landmark: null        // 명소(12-07 4단계): { animal, sq, stage 0~3, since } — src/village/landmarks.js
});

export const newVillage = blank;

// The first village built on real time: what stood there stays as decoration, and what was still being built is finished.
function fromV1(raw) {
  const decor = (raw.built || []).map((b) => ({ kind: b.kind, sq: b.sq }));
  if (raw.build) decor.push({ kind: raw.build.kind, sq: raw.build.sq });
  const { build, ...rest } = raw;
  return { ...rest, v: 2, built: [], decor };
}

export function sanitizeVillage(raw) {
  const base = blank();
  if (!raw || typeof raw !== 'object') return base;
  const v2 = raw.v === 1 ? fromV1(raw) : raw;
  if (v2.v !== 2) return base;
  const out = { ...base, ...v2, map: { ...base.map, ...v2.map } };
  // DR-3 fields: a save from before them, or a broken one, starts with none waiting.
  if (!Array.isArray(out.pending)) out.pending = [];
  if (!out.guestBook || typeof out.guestBook !== 'object') out.guestBook = {};
  out.keep = sanitizeKeep(out.keep);
  out.workshop = sanitizeWorkshop(out.workshop);
  out.arch = sanitizeArch(out.arch);
  out.landmark = sanitizeLandmark(out.landmark);
  // 건물 안 꾸미기(12-04 R2)의 방 배치 `built[].room` · 가구 주머니 `furniture` 는 그대로 둔다 — 정리는 읽을 때 rooms.js 가 한다
  // (rooms.js 를 여기서 부르면 첫 화면 번들에 가구 목록이 들어가 400KB 를 넘었다, 12-04).
  return out;
}

export function stageForHearts(hearts = 0) {
  return HEART_STAGES.find(([n]) => hearts >= n)[1];
}

/** Look stages from the smallest up: baby, grown, adult, starlit. */
export const STAGE_ORDER = HEART_STAGES.map(([, id]) => id).reverse();

/** The role of a start square id such as `w_e2` (desire plan D1 groups hearts by role). */
export function roleOfSlot(id) {
  if (id[3] === '2' || id[3] === '7') return 'pawn';
  return { a: 'rook', b: 'knight', c: 'bishop', d: 'queen', e: 'king', f: 'bishop', g: 'knight', h: 'rook' }[id[2]];
}

/**
 * The look stages a side has earned, role by role: the most grown piece of that role sets how far the appearance panel
 * opens. Each role also says the next stage and how many more hearts its most loved piece needs (null at the top).
 * Shape: { w: { pawn: { stage, hearts, next: { stage, need } | null } … }, b: … }.
 */
export function earnedLooks(hearts = {}) {
  const out = { w: {}, b: {} };
  for (const color of ['w', 'b']) {
    for (const role of ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn']) out[color][role] = 0;
  }
  for (const [slot, n] of Object.entries(hearts || {})) {
    const color = slot[0];
    const role = out[color] && roleOfSlot(slot);
    if (!role || !Number.isFinite(n)) continue;
    out[color][role] = Math.max(out[color][role], n);
  }
  const thresholds = HEART_STAGES.map(([n]) => n).reverse();
  for (const color of ['w', 'b']) {
    for (const [role, best] of Object.entries(out[color])) {
      const stage = stageForHearts(best);
      const i = STAGE_ORDER.indexOf(stage);
      const next = i + 1 < STAGE_ORDER.length ? { stage: STAGE_ORDER[i + 1], need: thresholds[i + 1] - best } : null;
      out[color][role] = { stage, hearts: best, next };
    }
  }
  return out;
}

/** The piece of `color` that did most this game: the mating piece first, then promotions, captures and moves. */
export function pickMvp(game, color) {
  const mine = Object.entries(game.slots).filter(([id]) => id.startsWith(`${color}_`));
  const score = (s) => (s.mated ? 1000 : 0) + (s.promotedTo ? 100 : 0) + s.captures * 10 + s.moves;
  mine.sort((a, b) => score(b[1]) - score(a[1]) || (a[0] < b[0] ? -1 : 1));
  return mine[0]?.[0] || `${color}_e1`;
}

/** Squares one piece walked this game, start square first. */
export function routeOf(moves, slot) {
  const route = [slot.slice(2)];
  for (const m of moves) if (m.from === route[route.length - 1]) route.push(m.to);
  return route;
}

const add = (v, key, n, max) => {
  const room = Math.max(0, Math.min(n, max - v[key]));
  v[key] += room;
  return room;
};

// One pass through the buildings, farm to market, so grain made this game can already become bread and acorns.
function harvest(v, mvp, trees, dew = false) {
  const got = { grain: 0, bread: 0, coins: 0, hearts: 0, sold: 0 };
  const working = (kind) => v.built.filter((b) => b.kind === kind && b.ready && b.tenant);
  const lit = working('power').length;
  const output = (b) => (b.level || 0) + influenceBonus(v, b) + lit;
  const milled = working('mill').length > 0;
  for (const b of working('field')) got.grain += add(v, 'grain', 2 + output(b) + (dew ? DEW_GRAIN : 0), GRAIN_MAX);
  // 공방(WS-1)은 밭 바로 뒤에서 곡물을 먼저 쓴다 — 장터가 다 팔아 버리기 전에.
  got.parts = produceParts(v);
  for (const b of working('bakery')) {
    const want = 1 + output(b) + (milled ? 1 : 0);
    const cost = milled ? 1 : 2;
    const made = Math.min(want, Math.floor(v.grain / cost), BREAD_MAX - v.bread);
    v.grain -= made * cost;
    v.bread += made;
    got.bread += made;
  }
  for (const b of working('shelter')) got.hearts += Math.min(trees, 2 + output(b));
  for (const b of working('spring')) {
    const soaks = Math.min(1 + output(b), v.bread);
    v.bread -= soaks;
    got.hearts += soaks * 3;
  }
  for (const b of working('market')) {
    const reach = 3 + output(b);
    const grain = Math.min(reach, v.grain);
    const bread = Math.min(Math.max(1, Math.floor(reach / 2)), v.bread);
    v.grain -= grain;
    v.bread -= bread;
    got.coins += grain * GRAIN_PRICE + bread * BREAD_PRICE;
    got.sold += grain + bread;
  }
  v.coins += got.coins;
  if (got.hearts) v.hearts[mvp] = (v.hearts[mvp] || 0) + got.hearts;
  return got;
}

const QUEST_PIECES = ['pawn', 'knight', 'bishop', 'rook', 'queen'];

/** A resident asks for one capture in the next game. It rotates with the game count, so the same save always asks the same thing. */
export function nextQuest(v) {
  const homes = v.built.filter((b) => b.ready && b.tenant);
  if (v.games < QUEST_FROM_GAME || !homes.length) return null;
  const b = homes[v.games % homes.length];
  return { buildingId: b.id, piece: QUEST_PIECES[(v.games * 3) % QUEST_PIECES.length] };
}

/**
 * The island's three-step loop, plant → one game → harvest (garden-short plan G1), read from the save.
 * `next` is the one thing to do now: build somewhere, give a building a resident, or play the game that grows it.
 */
export function loopStep(v) {
  const working = v.built.filter((b) => b.ready && b.tenant).length;
  const waiting = v.built.filter((b) => !b.ready).length;
  const empty = v.built.filter((b) => b.ready && !b.tenant).length;
  const next = empty ? 'resident' : working || waiting ? 'play' : 'build';
  return { next, working, waiting, empty };
}

function settleQuest(v, moves, color) {
  const q = v.quest;
  if (!q) return null;
  const b = v.built.find((x) => x.id === q.buildingId);
  const letter = q.piece === 'knight' ? 'n' : q.piece[0];
  if (!b || !moves.some((m) => m.color === color && m.captured === letter)) return { ...q, done: false };
  const before = b.level || 0;
  b.level = Math.min(LEVEL_MAX, before + 1);
  const festival = b.tenant && v.built.some((x) => x.kind === 'stage' && x.ready && x.tenant) ? tenantAnimal(b.tenant) : null;
  v.festival = festival;
  // grew: 실제로 단계가 올랐나 — 최고 단계 건물의 의뢰는 성공해도 자라지 않는다(화면이 「자랐어요」라고 하지 않게, 12-04 D2)
  return { ...q, done: true, festival, grew: b.level > before, level: b.level };
}

/** Pay out one finished game. `result` is the player's: win, draw or loss. Losing never takes anything away. */
export function settleGame(v, { moves, color, result, rivalId = null, gameId = null, now = null }) {
  // A game is paid once, even if its end is reported again (a resumed game, a second listener).
  if (gameId !== null) {
    if ((v.settled || []).includes(gameId)) return null;
    v.settled = [...(v.settled || []), gameId].slice(-20);
  }
  const game = replayGame(moves);
  const coins = COINS[result] ?? 0;
  const mvp = pickMvp(game, color);
  v.coins += coins;
  v.games += 1;
  v.hearts[mvp] = (v.hearts[mvp] || 0) + MVP_HEARTS;
  const added = growVillage(v.map, game, moves, color);
  v.walk = { slot: mvp, route: routeOf(moves, mvp) };
  if (rivalId) v.rivals[rivalId] = { result, mvp, plies: game.plies };
  const last = moves[moves.length - 1];
  if (last?.san?.endsWith('#') && last.color === color) v.flags.push({ sq: last.to, game: v.games });
  v.festival = null;
  const quest = settleQuest(v, moves, color);
  const dew = dewReady(v, now);
  if (dew) {
    v.dewDay = dayKey(now);
    v.dewAt = now;
  }
  const work = addWork(v, WORK_PER_GAME.normal);
  // 끝낸 섬들의 특산물(AR-3)은 수확보다 먼저 온다 — 곡물·진도가 이번 판의 공방에 바로 쓰인다.
  const gifts = giveSpecialties(v, v.arch, { mvp, limits: { grain: GRAIN_MAX, parts: PARTS_MAX, work: WORK_MAX } });
  const harvested = harvest(v, mvp, added.trees.length, dew);
  const opened = v.built.filter((b) => !b.ready).map((b) => b.kind);
  for (const b of v.built) b.ready = true;
  // 명소(12-07 4단계): 판이 끝날 때마다 한 단계 — 자리 → 기초 → 탑 → 꼭대기
  const landmark = growLandmark(v);
  v.quest = nextQuest(v);
  const guests = guestsVisit(v);
  const shelfUp = growShelf(v);
  stockShelf(v);
  return { coins, mvp, hearts: MVP_HEARTS, added, harvest: harvested, opened, quest, dew, shelfUp, guests, work, parts: harvested.parts || 0, gifts, landmark };
}

/** 계약전 한 판의 도토리(SC-2). 마을은 자라지 않는다 — 판 수·하트·나무는 일반 판만 올린다. 같은 판은 한 번만 준다. */
export function settleContract(v, { gameId, coins, reason = '' }) {
  const key = `c${gameId}`;
  if ((v.settled || []).includes(key)) return null;
  v.settled = [...(v.settled || []), key].slice(-20);
  const paid = Number.isFinite(coins) && coins > 0 ? Math.floor(coins) : 0;
  v.coins += paid;
  // 공방 진도(WS-1): 끝까지 둔 짧은 판만 0.5일. 기권한 판은 없다. 곡물이 있으면 바로 부품이 된다.
  const work = reason === 'resign' ? 0 : addWork(v, WORK_PER_GAME.contract);
  const gifts = reason === 'resign' ? [] : giveSpecialties(v, v.arch, { limits: { grain: GRAIN_MAX, parts: PARTS_MAX, work: WORK_MAX } });
  const parts = produceParts(v);
  return { coins: paid, work, parts, gifts };
}

/**
 * 계약전 한 판에도 섬의 일꾼이 일한다(일꾼 섬 W1-2 · 기념물 결정의 K-3, docs/plans/2026-12-03-worker-island-plan.md §2.3).
 * 계약전이 기본 모드인데 마을은 일반 판에서만 자랐다 — 판 수 · 지은 건물 열기 · 수확이 계약전에서 없었다.
 * settleContract(도토리 · 공방 진도)는 그대로 두고 그 뒤에 부른다. 같은 판은 한 번만(`w` 열쇠), 기권한 판은 쉰다.
 * 하트는 그 판의 MVP 를 계약전 기보로 고르지 않는다(세트마다 시작 배치가 달라 칸 → 말 추적이 맞지 않는다) — 촌장(킹 칸)에 모은다.
 * 의뢰 · 방문 · 주간 · 매대는 일반 판의 몫으로 남긴다.
 */
export function settleContractWork(v, { gameId, color = 'w', reason = '', moves = /** @type {any[]} */ ([]) }) {
  const key = `w${gameId}`;
  if ((v.settled || []).includes(key)) return null;
  v.settled = [...(v.settled || []), key].slice(-20);
  if (reason === 'resign') return { games: v.games, opened: [], harvest: null };
  v.games += 1;
  // 발자국 길(12-04 D4, grok): 일반 판처럼 내 수가 섬의 길이 된다. 나무 · 하트 · 깃발은 일반 판에만(11-30 기념물 결정의 범위)
  const steps = addSteps(v.map, moves, color === 'b' ? 'b' : 'w');
  const opened = v.built.filter((b) => !b.ready).map((b) => b.kind);
  for (const b of v.built) b.ready = true;
  const landmark = growLandmark(v);
  const harvested = harvest(v, `${color === 'b' ? 'b' : 'w'}_e1`, 0, false);
  return { games: v.games, opened, harvest: harvested, steps, landmark };
}

const taken = (v, sq) => v.built.some((b) => b.sq === sq) || v.decor.some((d) => d.sq === sq) || v.workshop?.sq === sq || (v.keep || []).some((k) => k.sq === sq) || v.landmark?.sq === sq || (v.orchard?.trees || []).some((/** @type {any} */ t) => t.sq === sq && (v.orchard.island ?? v.island) === v.island);
/** 건물 · 소품을 놓을 수 있는 빈 칸인가 — startBuild · placeProp 과 같은 판정(놓을 칸 미리보기가 이것을 쓴다, 12-04 D1). */
export const squareFree = (v, sq) => !taken(v, sq);
/** 이 칸이 차 있는가(건물·소품·공방). 공방 자리를 고를 때 쓴다. */
export const squareTaken = (v, sq) => taken(v, sq) || sq === 'g7';

/** 이 섬에서 이 건물의 값(군도 AR-2: 섬마다 15% 씩 오른다). */
export function buildingCost(v, kind) {
  return BUILDINGS[kind] ? archCost(BUILDINGS[kind].cost, islandIndex(v.arch)) : Infinity;
}

/** 못 짓는 까닭, 없으면 null. `col` 은 별가루 지갑(카드 저장) — 별가루가 드는 건물은 없으면 'star'. */
export function buildBlocked(v, kind, sq, col = /** @type {{ dust: number } | null} */ (null)) {
  const b = BUILDINGS[kind];
  if (!b) return 'unknown';
  if (v.built.some((x) => !x.ready)) return 'busy';
  if (v.built.some((x) => x.kind === kind)) return 'owned';
  if (v.coins < buildingCost(v, kind)) return 'coins';
  if (dustOf(col) < buildingStar(kind)) return 'star';
  if (sq && taken(v, sq)) return 'taken';
  return null;
}

export function startBuild(v, kind, sq, col = /** @type {{ dust: number } | null} */ (null)) {
  if (!sq || buildBlocked(v, kind, sq, col)) return false;
  v.coins -= buildingCost(v, kind);
  if (buildingStar(kind) && col) col.dust -= buildingStar(kind);
  v.built.push({ id: v.nextId, kind, sq, tenant: null, level: 0, ready: false });
  v.nextId += 1;
  return true;
}

/** Why this card cannot live here, or null. A card never leaves the album: one copy is one resident. */
export function tenantBlocked(v, col, buildingId, card) {
  const b = v.built.find((x) => x.id === buildingId);
  if (!b) return 'unknown';
  if (tenantRarity(card) < BUILDINGS[b.kind].minRarity) return 'rarity';
  const used = v.built.filter((x) => x !== b && x.tenant === card).length;
  if (used >= (col.cards[card] || 0)) return 'busy';
  return null;
}

export function moveIn(v, col, buildingId, card) {
  if (tenantBlocked(v, col, buildingId, card)) return false;
  v.built.find((x) => x.id === buildingId).tenant = card;
  return true;
}

export function moveOut(v, buildingId) {
  const b = v.built.find((x) => x.id === buildingId);
  if (b) b.tenant = null;
  return Boolean(b);
}

/** Merging can spend a copy that was living somewhere: that resident goes home, nothing else changes. */
export function reconcileTenants(v, col) {
  const used = {};
  for (const b of v.built) {
    if (!b.tenant) continue;
    used[b.tenant] = (used[b.tenant] || 0) + 1;
    if (used[b.tenant] > (col.cards[b.tenant] || 0)) b.tenant = null;
  }
  return v;
}

export const islandDone = (v) => KIND_ORDER.every((k) => v.built.some((b) => b.kind === k && b.ready));

/** A finished island goes into the album. Residents, hearts and acorns carry over; the land starts again. */
export function startNewIsland(v, theme = nextChoices(v.arch)[0]) {
  if (!islandDone(v)) return false;
  // 군도(AR-1 · AR-2): 지금 섬을 기록으로 남기고 고른 섬으로 간다. 고를 섬이 없으면(왕관 섬까지 끝) 새 섬은 없다.
  if (!v.arch) v.arch = emptyArch();
  if (advanceArch(v.arch, v, theme)) return false;
  const next = blank();
  v.island += 1;
  v.map = next.map;
  // 건물 안 꾸미기(12-04 R3): 방에 놓은 가구는 가구 주머니로 따라간다(소품이 보관함으로 가듯). 고정 가구(화덕 등)는
  // 주머니를 읽을 때 rooms.js sanitizeFurniture 가 버린다 — 이 파일은 첫 화면 번들이라 가구 목록을 부르지 않는다.
  for (const b of v.built) for (const it of b.room?.items || []) if (it && typeof it.id === 'string') { v.furniture = v.furniture || {}; v.furniture[it.id] = (v.furniture[it.id] || 0) + 1; }
  v.built = [];
  // 명소는 다음 섬으로 따라간다(12-07 대표 「다음 섬으로 따라감」): 시작할 돈은 보통 섬을 다 지은 뒤에야 모여서, 비우면
  // 짓던 명소와 낸 도토리가 바로 사라졌다(봇 시뮬, docs/qa/2026-12-07-landmark). 같은 칸 · 같은 단계로 새 섬에 선다 — 새 섬은 비어 있어 칸이 막히지 않는다.
  // Bought props travel to the new island in the stash; the old buildings left standing as decoration do not.
  for (const d of v.decor) if (PROPS[d.kind]) v.stash[d.kind] = (v.stash[d.kind] || 0) + 1;
  v.decor = [];
  v.flags = [];
  v.night = false;
  v.quest = null;
  v.festival = null;
  v.grain = 0;
  v.bread = 0;
  return true;
}

export const nightOpen = (v) => v.built.some((b) => b.kind === 'power' && b.ready && b.tenant);

function dayKey(now) {
  const d = new Date(now);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/**
 * Overnight dew (garden-short G2): on a new day, the first finished game gives each working field a little more.
 * It never piles up over missed days and missing it takes nothing away. A clock set back earlier than the last dew
 * brings none, so a day can be had once. It only shows where it can land: a working field with room in the barn.
 */
export function dewReady(v, now) {
  if (!Number.isFinite(now) || now < (v.dewAt || 0) || v.dewDay === dayKey(now)) return false;
  return v.grain < GRAIN_MAX && v.built.some((b) => b.kind === 'field' && b.ready && b.tenant);
}

const DAY_MS = 86_400_000;

/** Days since 1970-01-01 of the device's local date (harvest-hollow calendar.js dayIndex, read in the device's zone). */
export function dayIndex(now) {
  const d = new Date(now);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
}

/** The Monday-start week of a day index. 1970-01-01 was a Thursday. */
export const weekIndex = (day) => Math.floor((day + 3) / 7);

/** True when the island's week is behind the calendar. A clock set back never rolls it again. */
export function weekDue(v, now) {
  return Number.isFinite(now) && (v.week?.w ?? -1) < weekIndex(dayIndex(now));
}

/**
 * The calendar week (garden-short G3, reverse-engineering report 2nd ed.). A new week replaces last week's pick whole,
 * and only the current week is filled, however many were missed. The pick is keyed by a counter, never by the date,
 * so moving the clock can only bring the next pick sooner, not choose one. Returns the new pick, or null.
 */
export function rollWeek(v, pool, now, newSeed = () => Math.floor(Math.random() * 0x7ffffffe) + 1) {
  const list = (pool || []).filter((x) => x && typeof x.id === 'string');
  if (!list.length || !weekDue(v, now)) return null;
  if (!v.seed) v.seed = newSeed();
  const n = v.week?.n || 0;
  const pick = list[Math.floor(seededRoll(v.seed, 'week', n) * list.length)];
  v.week = { w: weekIndex(dayIndex(now)), n: n + 1, pick: pick.id };
  return pick;
}

/** This week's entry from the pack's weekly list, or null when there is none or the pack changed. */
export const weekPick = (v, pool) => (pool || []).find((x) => x && x.id === v.week?.pick) || null;

// The island shelf (garden-short G4, reverse-engineering report 2nd ed. G4 table). Three slots of island props.
// Each slot draws a tier by the shelf level's weights, then a prop of that tier evenly, and slots may repeat
// (SNKRX buy_screen.lua:351-355). The level grows by itself, one point every second game, needing 3, 4, 5, 6 points,
// up to 5 (arena.lua:979-991); acorns never buy points, rerolls or a lower level. Each slot keeps a stock count and an
// empty one refuses the sale (SS14 vending, Eject.cs:153-168). All three slots are drawn again when a game ends
// (set_cards clears them all), keyed by the island seed and a counter, so reopening between games shows the same shelf.
export const PROPS = {
  flowerbed: { ko: '꽃밭', icon: '🌷', tier: 1 },
  bench: { ko: '벤치', icon: '🪑', tier: 1 },
  signpost: { ko: '표지판', icon: '🪧', tier: 1 },
  lantern: { ko: '등불', icon: '🏮', tier: 2 },
  birdhouse: { ko: '새집', icon: '🐦', tier: 2 },
  fountain: { ko: '분수', icon: '⛲', tier: 3 },
  arch: { ko: '꽃 아치', icon: '🌸', tier: 3 },
  statue: { ko: '왕관 동상', icon: '👑', tier: 4 }
};
export const TIER_KO = ['', '흔함', '고급', '희귀', '전설'];
export const PROP_PRICE = [0, 15, 30, 60, 120];   // starting guesses
export const PROP_STAR = [0, 0, 0, 2, 4];          // ME-1: 희귀 · 전설은 별가루도 든다(시작값)
export const PROP_STOCK = [0, 3, 2, 1, 1];
export const SHELF_ODDS = [[70, 20, 10, 0], [50, 30, 15, 5], [25, 45, 20, 10], [10, 25, 45, 20], [5, 15, 30, 50]];
export const SHELF_XP = [3, 4, 5, 6];
export const SHELF_SLOTS = 3;
export const SHELF_LEVEL_MAX = SHELF_ODDS.length;

const ensureSeed = (v, newSeed) => {
  if (!v.seed) v.seed = newSeed();
  return v.seed;
};
const anySeed = () => Math.floor(Math.random() * 0x7ffffffe) + 1;

/** Index of the weight a roll in [0, 1) lands on; a zero weight is never picked. */
function weightedIndex(weights, roll) {
  let at = roll * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < weights.length; i++) {
    if (at < weights[i]) return i;
    at -= weights[i];
  }
  return weights.findLastIndex((w) => w > 0);
}

/** One point every second game, as SNKRX gives its shop one point every second round. */
export function growShelf(v) {
  const s = v.shelf;
  if (v.games % 2 !== 0 || s.lv >= SHELF_LEVEL_MAX) return false;
  s.xp += 1;
  if (s.xp < SHELF_XP[s.lv - 1]) return false;
  s.xp = 0;
  s.lv += 1;
  return true;
}

/** Draw all three slots for this game count, once. Returns true when it drew. */
export function stockShelf(v, newSeed = anySeed) {
  const s = v.shelf;
  if (s.g === v.games) return false;
  const seed = ensureSeed(v, newSeed);
  const odds = SHELF_ODDS[shelfLevel(v) - 1];
  s.slots = [];
  for (let i = 0; i < SHELF_SLOTS; i++) {
    const tier = weightedIndex(odds, seededRoll(seed, `shelf:${s.n}:tier`, i)) + 1;
    const kinds = Object.keys(PROPS).filter((k) => PROPS[k].tier === tier);
    const kind = kinds[Math.floor(seededRoll(seed, `shelf:${s.n}:kind`, i) * kinds.length)];
    s.slots.push({ kind, stock: PROP_STOCK[tier] });
  }
  s.n += 1;
  s.g = v.games;
  return true;
}

/**
 * The cheapest building not yet started, whose cost the shelf leaves untouched; null once all are started.
 * island_sim.mjs: a bot that bought every prop it could never finished an island in 45 games, one that kept this back kept the 20–26 game pace.
 */
export function shelfReserve(v) {
  const left = KIND_ORDER.filter((k) => !v.built.some((b) => b.kind === k));
  if (!left.length) return null;
  const kind = left.reduce((a, k) => (BUILDINGS[k].cost < BUILDINGS[a].cost ? k : a));
  return { kind, cost: buildingCost(v, kind), star: buildingStar(kind) };
}

/**
 * Buy from a slot into the stash. Null when bought, else why not: 'gone', 'empty', 'coins', 'star' (희귀 · 전설은 별가루도 든다, ME-1)
 * or 'reserve' (it would eat the next building's acorns or stardust). `col` 은 별가루 지갑(카드 저장).
 */
export function buyProp(v, i, col = /** @type {{ dust: number } | null} */ (null)) {
  const slot = v.shelf.slots[i];
  if (!slot || !PROPS[slot.kind]) return 'gone';
  if (slot.stock <= 0) return 'empty';
  const price = PROP_PRICE[PROPS[slot.kind].tier];
  const star = PROP_STAR[PROPS[slot.kind].tier];
  if (v.coins < price) return 'coins';
  if (dustOf(col) < star) return 'star';
  const keep = shelfReserve(v);
  if (v.coins - price < (keep?.cost ?? 0) || (star && dustOf(col) - star < (keep?.star ?? 0))) return 'reserve';
  v.coins -= price;
  if (star && col) col.dust -= star;
  slot.stock -= 1;
  v.stash[slot.kind] = (v.stash[slot.kind] || 0) + 1;
  return null;
}

/** Put a stashed prop on a free square. Null when placed, else 'none', 'bounds' or 'blocked'. */
export function placeProp(v, kind, sq) {
  if (!PROPS[kind] || !(v.stash[kind] > 0)) return 'none';
  if (!/^[a-h][1-8]$/.test(sq)) return 'bounds';
  if (taken(v, sq)) return 'blocked';
  v.decor.push({ kind, sq });
  v.stash[kind] -= 1;
  if (!v.stash[kind]) delete v.stash[kind];
  return null;
}

/** Take a placed prop back into the stash. Old buildings kept as decoration stay where they are. */
export function storeProp(v, sq) {
  const i = v.decor.findIndex((d) => d.sq === sq && PROPS[d.kind]);
  if (i < 0) return false;
  const [d] = v.decor.splice(i, 1);
  v.stash[d.kind] = (v.stash[d.kind] || 0) + 1;
  return true;
}

/** Pet a piece. After the daily cap it still reacts, it just stops adding hearts. */
export function pet(v, slot, now) {
  const day = dayKey(now);
  if (v.petDay !== day) {
    v.petDay = day;
    v.petCount = 0;
  }
  if (v.petCount >= PET_DAILY_CAP) return false;
  v.petCount += 1;
  v.hearts[slot] = (v.hearts[slot] || 0) + 1;
  return true;
}

/**
 * Visitors on opening the village. They count finished games, never the clock: absence adds nothing and takes nothing.
 * A rival comes when its building stands and VISIT_EVERY_GAMES games have ended since its last visit, and leaves a
 * common prop in the stash. One visitor every VISIT_EVERY_GAMES games in all. `now` only stamps the gift. Returns what happened.
 */
export function tickVillage(v, rivals, now) {
  const events = [];
  const due = [];
  (rivals || []).forEach((r, i) => {
    if (!r.visitsFor || !v.built.some((b) => b.kind === r.visitsFor && b.ready)) return;
    let last = v.visits[r.id];
    // Old saves kept a timestamp here; count from the games played so far instead.
    if (typeof last === 'number' && last > 1e6) last = v.visits[r.id] = v.games;
    const since = typeof last === 'number' ? v.games - last : v.games;
    if (since >= VISIT_EVERY_GAMES) due.push({ r, i, since });
  });
  // One visitor every VISIT_EVERY_GAMES games in all, whoever waited longest (then pack order), so three rivals do not
  // turn into three gifts (visit sim 2026-11-10: per rival it was one prop every second game for a heavy player).
  const lastAny = Math.max(-Infinity, ...Object.values(v.visits).filter((x) => typeof x === 'number' && x <= 1e6));
  due.sort((a, b) => b.since - a.since || a.i - b.i);
  const pick = Number.isFinite(lastAny) && v.games - lastAny < VISIT_EVERY_GAMES ? null : due[0];
  if (pick) {
    const { r, i } = pick;
    v.visits[r.id] = v.games;
    const gift = VISIT_GIFT_PROPS[(v.games + i) % VISIT_GIFT_PROPS.length];
    v.stash[gift] = (v.stash[gift] || 0) + 1;
    const memory = v.rivals[r.id] || null;
    v.gifts.push({ rival: r.id, at: now, memory, gift });
    events.push({ type: 'visit', rival: r.id, memory, gift, coins: 0 });
  }
  v.gifts = v.gifts.slice(-10);
  return events;
}

// ── DR-3 (direction plan §4.2, 2026-11-11): placed props bring sea guests, gifts wait to be collected, decor scores ──
// Neko Atsume's loop (research B §3: goodies bring cats, cats leave fish) on the island: each prop on a square may bring
// a guest when a game ends; the guest leaves acorns on that square until the player taps 「모아 받기」. Nothing is lost by
// waiting and nothing arrives without a finished game — the clock stays chess (island-economy plan §7).
// Guests: three have island models (reeffish · butterfly · turtle in public/packs/legend/sea); for now all show as icons.
export const GUESTS = {
  reeffish: { ko: '열대어', en: 'Reef fish', icon: '🐠', gift: 2 },
  butterfly: { ko: '나비고기', en: 'Butterflyfish', icon: '🐟', gift: 2 },
  turtle: { ko: '바다거북', en: 'Sea turtle', icon: '🐢', gift: 3 },
  crab: { ko: '꽃게', en: 'Crab', icon: '🦀', gift: 3 },
  octopus: { ko: '문어', en: 'Octopus', icon: '🐙', gift: 4 },
  whale: { ko: '아기 고래', en: 'Baby whale', icon: '🐳', gift: 6 }
};
/** Who each prop brings: [usual, rare]. The rare one comes GUEST_RARE of the time. */
export const PROP_GUESTS = {
  flowerbed: ['reeffish', 'butterfly'],
  bench: ['turtle', 'reeffish'],
  signpost: ['butterfly', 'crab'],
  lantern: ['octopus', 'turtle'],
  birdhouse: ['crab', 'butterfly'],
  fountain: ['turtle', 'whale'],
  arch: ['octopus', 'whale'],
  statue: ['whale', 'whale']
};
export const GUEST_CHANCE = 0.4;      // per placed prop per finished game (starting guess, tools/island_sim.mjs)
export const GUEST_RARE = 0.25;
export const GUESTS_PER_GAME = 2;

/** Guests for the game that just ended: placed props in order, each with GUEST_CHANCE, at most GUESTS_PER_GAME. */
export function guestsVisit(v, newSeed = anySeed) {
  const seed = ensureSeed(v, newSeed);
  const props = (v.decor || []).filter((d) => PROPS[d.kind]);
  const came = [];
  // Start the scan at a game-dependent prop so the same corner of the island is not always first.
  const start = props.length ? Math.floor(seededRoll(seed, `guest:${v.games}:start`, 0) * props.length) : 0;
  for (let k = 0; k < props.length && came.length < GUESTS_PER_GAME; k++) {
    const d = props[(start + k) % props.length];
    if (seededRoll(seed, `guest:${v.games}:${d.sq}`, 0) >= GUEST_CHANCE) continue;
    const [usual, rare] = PROP_GUESTS[d.kind];
    const guest = seededRoll(seed, `guest:${v.games}:${d.sq}`, 1) < GUEST_RARE ? rare : usual;
    const fresh = !(v.guestBook || {})[guest];
    v.guestBook = { ...(v.guestBook || {}), [guest]: ((v.guestBook || {})[guest] || 0) + 1 };
    const gift = { sq: d.sq, guest, acorns: GUESTS[guest].gift };
    v.pending = [...(v.pending || []), gift];
    came.push({ ...gift, fresh });
  }
  return came;
}

/** 「모아 받기」: every waiting gift into acorns at once. Returns what was collected. */
export function collectGifts(v) {
  const gifts = v.pending || [];
  const acorns = gifts.reduce((n, g) => n + (Number(g.acorns) || 0), 0);
  v.coins += acorns;
  v.pending = [];
  return { acorns, gifts };
}

// Decor score (research B §7 #3, Cookie Run's Decor Points): props and standing buildings add up to one number shown by
// the island's name. Its thresholds open shelf levels, so decorating leads to better decorations; the games-grown level
// still counts too — the shelf shows whichever is higher.
export const DECOR_POINTS = [0, 5, 10, 20, 40];          // by prop tier
export const BUILDING_POINTS = 10;                       // + 5 a level
export const SCORE_LEVELS = [0, 40, 90, 160, 260];       // shelf level 1..5
export function decorScore(v) {
  const props = (v.decor || []).filter((d) => PROPS[d.kind]).reduce((n, d) => n + DECOR_POINTS[PROPS[d.kind].tier], 0);
  const built = (v.built || []).filter((b) => b.ready).reduce((n, b) => n + BUILDING_POINTS + 5 * (b.level || 0), 0);
  // 어울림 가구(12-04 대표 「어울림만 점수」): 방 가구의 점수는 rooms.js 가 셈해 room.points 에 둔다. 한 방 120 까지(손댄 저장 막이)
  const rooms = (v.built || []).filter((b) => b.ready).reduce((n, b) => n + Math.min(120, Math.max(0, Number(b.room?.points) || 0)), 0);
  return props + built + rooms + landmarkPoints(v);
}
export function scoreLevel(score) {
  let lv = 1;
  SCORE_LEVELS.forEach((need, i) => { if (score >= need) lv = i + 1; });
  return Math.min(SHELF_LEVEL_MAX, lv);
}
/** The shelf's level: the higher of the games-grown level and the decor-score level. */
export const shelfLevel = (v) => Math.max(v.shelf?.lv || 1, scoreLevel(decorScore(v)));
/** Points to the next score level, or null at the top. */
export function nextScoreLevel(v) {
  const score = decorScore(v);
  const lv = scoreLevel(score);
  return lv >= SHELF_LEVEL_MAX ? null : { level: lv + 1, need: SCORE_LEVELS[lv] - score };
}
