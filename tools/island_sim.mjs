// 섬 페이스 시뮬 (원본 docs/research/agent-rounds/2026-10-31-town-survey/island_sim.mjs 를 DR-3 에 맞춰 옮김, 2026-11-11).
// 실제 chess.js 판(무작위·잡기 선호 봇) → 카드(src/cards/economy.js) → 섬 정산(src/village/economy.js settleGame) 그대로.
// 봇이 사람은 아니다 — 경제의 모양을 잰다.
//   node tools/island_sim.mjs [회 수=60] [base|decor] [--json out.json]
//   base  = 소품을 사도 놓지 않는다(손님 없음, DR-3 전과 같은 흐름)
//   decor = 산 소품·라이벌 방문 선물 소품을 빈 칸에 놓고, 판마다 섬에 들러 손님 선물을 모아 받는다(DR-3)
//   workshop = decor + 공방(WS-1, 2026-11-16): 받을 수 있으면 받고, 다음 건물 몫을 남긴 도토리로 부품이 되는 만큼 소품을 만든다(곡물은 사지 않는다)
//   rooms = workshop + 건물 안 가구(건물 안 꾸미기 R3, 2026-12-04): 문 연 건물의 방 가구를 싼 것부터 소품보다 먼저 만들어 그 방 빈 칸에 놓는다
//   + landmark(어느 모드에든 덧붙임, 2026-12-07 4단계): 장인 코뿔소 카드가 생기면 문 연 건물에 들이고(봇은 보통 낮은 등급부터 들인다),
//     다음 건물 몫을 남기고도 값이 되면 빈 칸에 등대를 시작한다 — 장인 · 시작 · 완성 판 수를 잰다
// 매대 정책은 spare(다음 건물 값을 남기고 남는 도토리로만 산다 — shelfReserve 와 같은 뜻).
// 잴 것: 8채 완성 판 수(중앙값·p90), 도토리 수입 중 손님 선물 몫, 20판째 꾸밈 점수·매대 레벨·놓인 소품, 손님 도감 종류 수.
import { writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { awardCard, consolationCard, mergeCard, mergeList, newCollection, settleStardust, stardustDeeds } from '../src/cards/economy.js';
import {
  BUILDINGS, KIND_ORDER, PROPS, PROP_PRICE, buildBlocked, buyProp, collectGifts, decorScore, moveIn, newVillage, placeProp,
  reconcileTenants, settleGame, shelfLevel, startBuild, tenantBlocked, tenantRarity, tickVillage
, squareTaken, squareFree, moveOut } from '../src/village/economy.js';
import { claimWorkshop, craftCost, craftProp, workshopOffered } from '../src/village/workshop.js';
import { landmarkBuilders, landmarkCost, startLandmark, landmarkDone } from '../src/village/landmarks.js';
import { TREES, buyPlot, orchardOpen, plantTree, plotCost, readOrchard, sellFruit, tendOrchard } from '../src/village/orchard.js';
import { ROOMS, craftFurniture, craftableFor, furnitureCost, placeFurniture, placeableCells, roomItems } from '../src/village/rooms.js';

const args = process.argv.slice(2);
const RUNS = Number(args.find((a) => /^\d+$/.test(a)) || 60);
const LANDMARK = args.includes('landmark');
// + orchard(ME-2, 2026-12-07): 밭이 열리면 다음 건물 몫(도토리 · 별가루)을 남기고 칸을 사고 비싼 나무부터 심는다. 판 끝마다 거두고 장터에 모두 판다.
const ORCHARD = args.includes('orchard');
// 12-07 원인 가르기: --lm-reserve none(다음 건물 몫을 남기지 않는다) · --lm-cost N(값을 바꿔 본다, 시뮬 안에서만)
const LM_RESERVE = !args.includes('none');
const LM_SAVE = args.includes('save');   // 장인이 집에 있으면 매대에서 명소 값을 남기고 산다(사람이 「등대를 짓자」고 마음먹은 경우)
const costAt = args.indexOf('--lm-cost');
const LM_COST = costAt >= 0 ? Number(args[costAt + 1]) : null;
const MODE = args.includes('rooms') ? 'rooms' : args.includes('workshop') ? 'workshop' : args.includes('decor') ? 'decor' : 'base';
const jsonAt = args.indexOf('--json');
const GAMES = 45;
const TYPE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const SQUARES = ['c3', 'f3', 'c6', 'f6', 'd4', 'e5', 'b5', 'g4'];
const RIVALS = [{ id: 'picnic', visitsFor: 'shelter' }, { id: 'bamboo_band', visitsFor: 'market' }, { id: 'acorn_court', visitsFor: 'spring' }];
const FREE = [];
for (const f of 'abcdefgh') for (let r = 1; r <= 8; r++) FREE.push(`${f}${r}`);

function choose(chess, skill) {
  const moves = chess.moves({ verbose: true });
  if (Math.random() < skill) {
    let best = null;
    let top = 0;
    for (const m of moves) {
      const s = (m.san.endsWith('#') ? 100 : 0) + (m.captured ? VALUE[m.captured] : 0);
      if (s > top) { top = s; best = m; }
    }
    if (best) return best;
  }
  return moves[Math.floor(Math.random() * moves.length)];
}
function playGame(mine, theirs, col) {
  const chess = new Chess();
  const moves = [];
  let got = 0;
  while (!chess.isGameOver() && moves.length < 160) {
    const white = chess.turn() === 'w';
    const m = chess.move(choose(chess, white ? mine : theirs));
    moves.push(m);
    if (white && m.captured) { awardCard(col, TYPE[m.captured], Math.random()); got += 1; }
  }
  const won = chess.isCheckmate() && chess.turn() === 'b';
  const lost = chess.isCheckmate() && chess.turn() === 'w';
  if (won) awardCard(col, 'king', Math.random());
  else if (!got) consolationCard(col, Math.random());
  while (mergeList(col).length) { const { animal, rarity } = mergeList(col)[0]; mergeCard(col, animal, rarity); }
  // 별가루(ME-1): 게임과 같은 규칙 — 한 일(이김 · 큰 말 · 메이트) + 빈손 보장 + 넘친 카드, 판당 최대 3. 의뢰(미션 등)는 이 봇에 없다
  const result = won ? 'win' : lost ? 'loss' : 'draw';
  const star = settleStardust(col, stardustDeeds({ result, moves, color: 'w' }));
  col.games += 1;
  return { moves, result, star: star.gained };
}
function shop(v, reserve, col) {
  for (let i = 0; i < v.shelf.slots.length; i++) {
    const slot = v.shelf.slots[i];
    const price = PROP_PRICE[PROPS[slot.kind]?.tier] ?? Infinity;
    while (slot.stock > 0 && v.coins - price >= reserve && !buyProp(v, i, col)) { /* bought one */ }
  }
}
const nextCost = (v) => { const k = KIND_ORDER.find((x) => !v.built.some((b) => b.kind === x)); return k ? BUILDINGS[k].cost : 0; };
const nextStar = (v) => { const k = KIND_ORDER.find((x) => !v.built.some((b) => b.kind === x)); return k ? BUILDINGS[k].star || 0 : 0; };
const starWait = { n: 0 };   // 도토리는 되는데 별가루가 모자라 다음 건물을 못 시작한 판 수(ME-1)
function tidy(v, col) {
  reconcileTenants(v, col);
  for (const b of [...v.built].sort((a, c) => BUILDINGS[c.kind].minRarity - BUILDINGS[a.kind].minRarity)) {
    if (b.tenant) continue;
    const ids = Object.keys(col.cards).filter((id) => col.cards[id] > 0).sort((a, c) => tenantRarity(a) - tenantRarity(c));
    const id = ids.find((x) => !tenantBlocked(v, col, b.id, x));
    if (id) moveIn(v, col, b.id, id);
  }
  const kind = KIND_ORDER.find((k) => !v.built.some((b) => b.kind === k));
  if (kind && !buildBlocked(v, kind, SQUARES[v.built.length], col)) startBuild(v, kind, SQUARES[v.built.length], col);
  else if (kind && buildBlocked(v, kind, SQUARES[v.built.length], col) === 'star') starWait.n += 1;
}
// Props go on free squares away from the building plots (the bot keeps its eight plots clear).
function placeAll(v) {
  for (const kind of Object.keys(v.stash)) {
    while (v.stash[kind] > 0) {
      const sq = FREE.find((s) => !SQUARES.includes(s) && squareFree(v, s));   // 과수원 나무 칸도 건너뛴다(ME-2)
      if (!sq || placeProp(v, kind, sq)) break;
    }
  }
}

function run(mine, theirs) {
  const v = newVillage();
  const col = newCollection();
  let play = 0, guest = 0, at20 = null, done = null, crafted = 0, furn = 0, firstFurn = null, at45 = null;
  let heroAt = null, lmStart = null, lmDone = null;
  let starGot = 0, starGames = 0;
  let chessCoins = 0, islandCoins = 0, fruitCoins = 0, firstFruit = null, firstTree = null, openAt = null;
  starWait.n = 0;
  const blocked = {};
  for (let g = 1; g <= GAMES; g++) {
    tidy(v, col);
    if (LANDMARK) {
      const hero = 'rhino_3';
      if ((col.cards[hero] || 0) > 0 && !heroAt) heroAt = g;
      if ((col.cards[hero] || 0) > 0 && !v.built.some((b) => b.tenant === hero)) {
        const home = v.built.find((b) => b.ready);
        if (home) { moveOut(v, home.id); moveIn(v, col, home.id, hero); }
      }
      if (!v.landmark) {
        // 시작 못 한 판마다 까닭 하나를 센다: 장인 카드 없음 · 장인이 집에 못 듦 · 도토리(값) · 도토리(다음 건물 몫) · 빈 칸 없음
        const cost = LM_COST ?? landmarkCost(v);
        const why = !(col.cards[hero] > 0) ? 'noCard' : !landmarkBuilders(v).includes('rhino') ? 'notHome' : v.coins < cost ? 'coins' : LM_RESERVE && v.coins - cost < nextCost(v) ? 'reserve' : null;
        if (why) blocked[why] = (blocked[why] || 0) + 1;
        else {
          const sq = FREE.find((x) => !SQUARES.includes(x) && squareFree(v, x));
          const saved = v.coins;
          if (LM_COST !== null) v.coins += landmarkCost(v) - LM_COST;   // 시뮬 안에서만 값을 바꾼다(규칙 파일은 그대로)
          if (sq && startLandmark(v, 'rhino', sq, (x) => squareFree(v, x))) lmStart = g;
          else { v.coins = saved; blocked.noSquare = (blocked.noSquare || 0) + 1; }
        }
      }
    }
    if (MODE === 'rooms') {
      if (workshopOffered(v)) claimWorkshop(v, (sq) => squareTaken(v, sq) || SQUARES.includes(sq));
      // 방 가구 먼저: 판마다 방 하나에 하나씩 돌아가며(가구가 적은 방부터), 그 방에 놓을 칸이 있는 가구 중 싼 것을 만들어 바로 놓는다.
      // 첫 판(12-04)은 앞의 방(쉼터)이 차도 계속 만들어 주머니에 조개 등 13개가 쌓였다 — 봇의 정책 문제라 고쳤다.
      for (const b of v.built.filter((x) => x.ready && ROOMS[x.kind]).sort((a, c) => roomItems(a).length - roomItems(c).length)) {
        const items = roomItems(b);
        const fits = craftableFor(b.kind).filter((id) => [0, 1, 2, 3].some((r) => placeableCells(items, id, r).length)).sort((a, c) => furnitureCost(a).parts - furnitureCost(c).parts);
        const id = fits.find((x) => !craftFurniture(v, x, { reserve: nextCost(v) }));
        if (!id) continue;
        let put = false;
        for (let r = 0; r < 4 && !put; r++) for (const [cx, cz] of placeableCells(items, id, r)) { if ((put = placeFurniture(v, b.id, { id, cx, cz, r }).ok)) break; }
        furn += 1;
        if (!firstFurn) firstFurn = g;
      }
    }
    if (MODE === 'workshop' || MODE === 'rooms') {
      if (workshopOffered(v)) claimWorkshop(v, (sq) => squareTaken(v, sq) || SQUARES.includes(sq));
      // 부품이 되는 만큼, 다음 건물 몫을 남긴 도토리로 가장 비싼 것부터 만든다(매대보다 먼저 — 고른 것을 먼저 만든다)
      for (const kind of Object.keys(PROPS).filter((k) => craftCost(k)).sort((a, b) => craftCost(b).parts - craftCost(a).parts)) {
        while (!craftProp(v, kind, { reserve: nextCost(v) })) crafted += 1;
      }
    }
    if (ORCHARD && orchardOpen(v)) {
      const keep = nextCost(v);
      const keepStar = nextStar(v);
      const o = readOrchard(v);
      if (o.trees.length >= o.plots && o.plots < 6) { const c = plotCost(o.plots + 1); if (v.coins - c.coins >= keep && col.dust - c.star >= keepStar) buyPlot(v, col); }
      openAt ??= g;
      for (const kind of ['peach', 'grape', 'orange', 'apple']) {
        const t = TREES[kind];
        // 첫 칸은 무료이고 사과는 🌰20 — 사람은 밭이 열리면 바로 한 그루 심는다(다음 건물 몫을 기다리지 않는다)
        const first = !o.trees.length && kind === 'apple' && !firstTree;
        if (!first && (v.coins - t.cost < keep || col.dust - t.star < keepStar)) continue;
        const sq = FREE.find((x) => !SQUARES.includes(x) && squareFree(v, x));
        if (sq && plantTree(v, kind, sq, col, (x) => !squareFree(v, x))) { firstTree ??= g; break; }
      }
    }
    shop(v, nextCost(v) + (LANDMARK && LM_SAVE && !v.landmark && landmarkBuilders(v).includes('rhino') ? (LM_COST ?? landmarkCost(v)) : 0), col);
    if (MODE !== 'base') placeAll(v);
    const { moves, result, star } = playGame(mine, theirs, col);
    starGot += star;
    if (star) starGames += 1;
    const before = v.coins;
    const sum = settleGame(v, { moves, color: 'w', result });
    play += v.coins - before;
    chessCoins += sum.coins;
    islandCoins += sum.harvest?.coins || 0;
    if (ORCHARD) {
      const got = tendOrchard(v);
      if (!firstFruit && Object.keys(got.picked).length) firstFruit = g;
      for (const k of Object.keys(TREES)) { const c = sellFruit(v, k); if (typeof c === 'number') fruitCoins += c; }
    }
    // Opening the island after the game: visitors (one prop every few games), and gifts collected.
    tickVillage(v, RIVALS, g);
    if (MODE !== 'base') { const c = collectGifts(v); guest += c.acorns; placeAll(v); }
    if (g === 20) at20 = { parts: v.workshop?.made ?? 0, crafted, grainLeft: v.grain, score: decorScore(v), shelf: shelfLevel(v), props: v.decor.filter((d) => PROPS[d.kind]).length, kinds: Object.keys(v.guestBook || {}).length, furn };
    if (g === GAMES) at45 = { furn, rooms: v.built.filter((b) => b.ready && ROOMS[b.kind]).map((b) => roomItems(b).length), pouch: Object.values(v.furniture || {}).reduce((a, n) => a + n, 0) };
    if (process.env.ROOMS_DEBUG && g === GAMES) console.log(JSON.stringify({ rooms: v.built.map((b) => [b.kind, b.ready, roomItems(b).length]), pouch: v.furniture, furn }));
    if (LANDMARK && !lmDone && landmarkDone(v)) lmDone = g;
    if (!done && KIND_ORDER.every((k) => v.built.some((b) => b.kind === k && b.ready))) done = g;
  }
  return { chessShare: chessCoins / Math.max(1, chessCoins + islandCoins + fruitCoins + guest), fruitShare: fruitCoins / Math.max(1, chessCoins + islandCoins + fruitCoins + guest), firstFruit: firstFruit ?? GAMES + 1, firstTree: firstTree ?? GAMES + 1, openAt: openAt ?? GAMES + 1, fruitAfterOpen: (firstFruit ?? GAMES + 1) - (openAt ?? GAMES + 1), trees45: readOrchard(v).trees.length, star: starGot / GAMES, starShare: starGames / GAMES, starWait: starWait.n, starLeft: col.dust, blocked, heroAt: heroAt ?? GAMES + 1, lmStart: lmStart ?? GAMES + 1, lmDone: lmDone ?? GAMES + 1, done: done ?? GAMES + 1, guestShare: play + guest ? guest / (play + guest) : 0, guestPerGame: guest / GAMES, at20, firstFurn: firstFurn ?? GAMES + 1, at45 };
}

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const p90 = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length * 0.9)];
const out = { runs: RUNS, mode: MODE, profiles: [] };
for (const [label, mine, theirs] of [['strong', 0.8, 0.3], ['even', 0.5, 0.5], ['weak', 0.25, 0.7]]) {
  const rows = Array.from({ length: RUNS }, () => run(mine, theirs));
  const a20 = rows.map((r) => r.at20).filter(Boolean);
  const prof = {
    label, done: { median: median(rows.map((r) => r.done)), p90: p90(rows.map((r) => r.done)), unfinished: rows.filter((r) => r.done > GAMES).length },
    guestShare: +median(rows.map((r) => r.guestShare)).toFixed(3), guestPerGame: +median(rows.map((r) => r.guestPerGame)).toFixed(2),
    at20: { parts: median(a20.map((x) => x.parts)), crafted: median(a20.map((x) => x.crafted)), score: median(a20.map((x) => x.score)), shelf: median(a20.map((x) => x.shelf)), props: median(a20.map((x) => x.props)), guestKinds: median(a20.map((x) => x.kinds)) }
  };
  prof.star = { perGame: +median(rows.map((r) => r.star)).toFixed(2), share: +median(rows.map((r) => r.starShare)).toFixed(2), waitGames: median(rows.map((r) => r.starWait)), left45: median(rows.map((r) => r.starLeft)) };
  out.profiles.push(prof);
  {   // 과수원이 없어도 체스 도토리 몫을 찍는다(견줄 기준)
    prof.orchard = { openAt: median(rows.map((r) => r.openAt)), fruitAfterOpen: median(rows.map((r) => r.fruitAfterOpen)), fruitAfterOpenP90: p90(rows.map((r) => r.fruitAfterOpen)), firstTree: median(rows.map((r) => r.firstTree)), firstFruit: median(rows.map((r) => r.firstFruit)), firstFruitP90: p90(rows.map((r) => r.firstFruit)), trees45: median(rows.map((r) => r.trees45)), chessShare: +median(rows.map((r) => r.chessShare)).toFixed(2), fruitShare: +median(rows.map((r) => r.fruitShare)).toFixed(2) };
    console.log(`  과수원: 밭 문 연 판 ${prof.orchard.openAt} · 연 뒤 첫 열매까지 ${prof.orchard.fruitAfterOpen}판(p90 ${prof.orchard.fruitAfterOpenP90}) · 첫 나무 ${prof.orchard.firstTree}판 · 첫 열매 ${prof.orchard.firstFruit}판(p90 ${prof.orchard.firstFruitP90}) · 45판째 나무 ${prof.orchard.trees45} · 체스 도토리 몫 ${prof.orchard.chessShare} · 과일 몫 ${prof.orchard.fruitShare}`);
  }
  console.log(`  별가루: 판당 ${prof.star.perGame} · 받은 판 ${(100 * prof.star.share).toFixed(0)}% · 별가루만 모자라 기다린 판 ${prof.star.waitGames} · 45판째 남은 ${prof.star.left45}`);
  console.log(`${label} (${mine} vs ${theirs}, ${RUNS}회, ${MODE}): 8채 완성 중앙값 ${prof.done.median}판 · p90 ${prof.done.p90}${prof.done.unfinished ? ` · 못 끝냄 ${prof.done.unfinished}` : ''} · 손님 몫 ${(100 * prof.guestShare).toFixed(1)}% · 판당 손님 도토리 ${prof.guestPerGame} · 20판째 부품 ${prof.at20.parts} 만든 소품 ${prof.at20.crafted} 점수 ${prof.at20.score} 매대 Lv${prof.at20.shelf} 소품 ${prof.at20.props} 손님 종류 ${prof.at20.guestKinds}`);
  if (LANDMARK) {
    const m = (k) => median(rows.map((r) => r[k]));
    prof.landmark = { heroAt: m('heroAt'), start: m('lmStart'), done: m('lmDone'), doneP90: p90(rows.map((r) => r.lmDone)), none: rows.filter((r) => r.lmDone > GAMES).length, noHero: rows.filter((r) => r.heroAt > GAMES).length };
    const tally = {};
    for (const r of rows) for (const [k, n] of Object.entries(r.blocked)) tally[k] = (tally[k] || 0) + n;
    prof.landmark.blockedGames = tally;
    console.log(`  명소 못 시작한 판(${RUNS}회 합): ${Object.entries(tally).map(([k, n]) => `${k} ${n}`).join(' · ')}`);
    console.log(`  명소(등대): 장인 코뿔소 카드 중앙값 ${prof.landmark.heroAt}판 · 시작 ${prof.landmark.start}판 · 완성 ${prof.landmark.done}판(p90 ${prof.landmark.doneP90}) · 45판 안에 못 지음 ${prof.landmark.none}회(장인 없음 ${prof.landmark.noHero}회)`);
  }
  if (MODE === 'rooms') {
    prof.rooms = { firstFurniture: median(rows.map((r) => r.firstFurn)), firstP90: p90(rows.map((r) => r.firstFurn)), none: rows.filter((r) => r.firstFurn > GAMES).length, at20: median(a20.map((x) => x.furn)), at45: median(rows.map((r) => r.at45.furn)), itemsPerRoom45: median(rows.flatMap((r) => r.at45.rooms)), pouch45: median(rows.map((r) => r.at45.pouch)) };
    console.log(`  가구: 첫 가구 중앙값 ${prof.rooms.firstFurniture}판 · p90 ${prof.rooms.firstP90} · 45판 안에 못 만듦 ${prof.rooms.none}회 · 20판째 만든 가구 ${prof.rooms.at20} · 45판째 ${prof.rooms.at45} · 45판째 방 하나 가구 수 중앙값 ${prof.rooms.itemsPerRoom45}(처음 4~5) · 주머니에 남은 것 ${prof.rooms.pouch45}`);
  }
}
if (jsonAt >= 0) writeFileSync(args[jsonAt + 1], JSON.stringify(out, null, 1));
