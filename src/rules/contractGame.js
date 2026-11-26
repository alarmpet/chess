// 계약전 한 판의 판정 (슬롯 체스 계획서 2026-11-11 §3.1 · §3.2, SC-1).
// 표준 합법 행마는 그대로 두고, 「언제·누가 이겨서 끝나는가」만 다시 정한다. 순수 함수(DOM·three·chess.js 없음).
import { RESPIN_COIN_MULT, WAGER_COIN_MULT, contractById, contractProgress, isJackpot, wagerNeed } from './contractSets.js';

/** 길이 상한: 양쪽 24차례씩(§3.1). 흑의 24번째 수까지 둔 뒤에 판정한다. */
export const CONTRACT_PLY_LIMIT = 48;
/** 연장이 끝났는데 보석 수가 달라져 있으면 많은 쪽이 이기는가(시뮬 결과로 정한다 — 아래 조커 낙하). */
export const HILL_TIMEOUT_BY_GEMS = false;

// ── 조커 낙하(2026-11-19, 사용자 결정 「1번 + 4번」): 차례 상한에서 보석 수가 같으면 비기지 않고 연장한다.
// 가운데 네 칸 가운데 빈 칸 하나에 조커 ★ 가 떨어지고, 그 칸에 말(킹 빼고)을 올려 **상대 차례를 두 번** 버티면 이긴다.
// 연장 중에도 보석 완성 · 체크메이트로 이긴다. 연장(양쪽 10차례)이 끝나도 안 났으면 무승부 — 판돈이 다음 판으로 넘어간다(아래 「판돈 이월」).
// 시뮬(docs/research/2026-11-19-stage3/, AI 끼리 · 14세트 × 40판 + 잭팟 셋 120판씩): 무승부 10.0 → 3.0%,
//   조커로 끝난 판 가운데 백 0.53(한 차례 버티기는 0.63 — 연장에서 먼저 두는 쪽이 유리했다), 조커로 끝날 때까지 6~8반수.
export const HILL_OVERTIME = 20;
export const HILL_HOLD = 2;
export const HILL_SQUARES = ['d4', 'e4', 'd5', 'e5'];

/**
 * 조커가 떨어지는 칸: 상한의 마지막 수 뒤 국면(`moves[limit - 1].after`)에서 비어 있는 가운데 칸 하나.
 * 국면에서 정해지므로 다시 접속해도 같은 칸이다. 빈 칸이 없거나 국면을 모르면 null(연장 없이 무승부).
 */
export function hillSquare(moves, limit = CONTRACT_PLY_LIMIT) {
  const fen = moves[limit - 1]?.after;
  if (typeof fen !== 'string') return null;
  const rows = fen.split(' ')[0].split('/');
  const at = (sq) => {
    let file = 0;
    for (const ch of rows[8 - Number(sq[1])] || '') {
      if (ch >= '1' && ch <= '8') { file += Number(ch); continue; }
      if (file === sq.charCodeAt(0) - 97) return ch;
      file += 1;
    }
    return null;
  };
  const empty = HILL_SQUARES.filter((sq) => !at(sq));
  if (!empty.length) return null;
  let h = 0;
  for (let i = 0; i < fen.length; i++) h = (h * 31 + fen.charCodeAt(i)) >>> 0;
  return empty[h % empty.length];
}

/**
 * 연장의 상태를 상한 뒤의 수들에서 다시 센다. 연장이 아니면 null.
 *   { sq, held: { color, count } | null, winner, plies(연장에서 둔 반수) }
 * `held.count` 는 그 색의 말이 조커 칸에서 버틴 상대 차례 수. 버티는 쪽이 다른 말을 둬도 남고, 칸을 비우거나 잡히면 지워진다.
 */
export function hillState(moves, limit = CONTRACT_PLY_LIMIT) {
  if (moves.length < limit) return null;
  const sq = hillSquare(moves, limit);
  if (!sq) return null;
  let on = null;      // 조커 칸에 선 말 { color, type }
  let held = null;
  let winner = null;
  for (let i = limit; i < moves.length && !winner; i++) {
    const m = moves[i];
    if (m.from === sq) on = null;
    if (m.to === sq) on = { color: m.color, type: m.promotion || m.piece };
    const stands = on && on.type !== 'k' ? on.color : null;
    if (stands && stands !== m.color) {
      held = { color: stands, count: (held && held.color === stands ? held.count : 0) + 1 };
      if (held.count >= HILL_HOLD) winner = stands;
    } else held = !stands ? null : held && held.color === stands ? held : { color: stands, count: 0 };
  }
  return { sq, held, winner, plies: moves.length - limit };
}

/**
 * 방금 수까지의 판정. `moves` 는 chess.js verbose 기보, `standard` 는 지금 국면의 표준 종료 사실:
 *   { checkmate, stalemate, threefold, fifty, kingsOnly }
 * 순서(§3.2-1): 체크메이트 → 계약 2개 → 스테일메이트 → 3회 반복 → 50수 → 킹만 남음 → 차례 상한(보석이 같으면 조커 낙하 연장).
 * 기물 부족 무승부는 「킹만 남음」 말고는 쓰지 않는다 — 메이트가 안 돼도 목표 포획으로 이길 수 있다(§3.2-5).
 * 돌려주는 값: { over, winner('w'|'b'|null), reason, progress, pliesLeft }
 *   reason: 'checkmate' | 'contract' | 'hill'(조커 칸을 지켰다) | 'stalemate' | 'threefold' | 'fifty' | 'kings' | 'limit' | null
 *   연장 중이면 `hill`(hillState)이 실리고 `pliesLeft` 는 연장의 남은 반수다.
 */
export function contractVerdict(set, moves = [], standard = {}, limit = CONTRACT_PLY_LIMIT, wager = null) {
  const progress = contractProgress(set, moves, wagerNeed(wager));
  const pliesLeft = Math.max(0, limit - moves.length);
  const end = (winner, reason) => ({ over: true, winner, reason, progress, pliesLeft });
  if (standard.checkmate) return end(moves.length ? moves[moves.length - 1].color : null, 'checkmate');
  if (progress.winner) return end(progress.winner, 'contract');
  if (standard.stalemate) return end(null, 'stalemate');
  if (standard.threefold) return end(null, 'threefold');
  if (standard.fifty) return end(null, 'fifty');
  if (standard.kingsOnly) return end(null, 'kings');
  if (moves.length >= limit) {
    // 걸기: 건 쪽은 상한까지 셋을 못 채웠으면 진다(둘 다 걸었으면 보석 수로 가린다).
    if (Boolean(wager?.w) !== Boolean(wager?.b)) return end(wager?.w ? 'b' : 'w', 'limit');
    // 상한에 닿은 순간의 보석으로 가린다. 같으면 조커 낙하 연장.
    const atLimit = moves.length === limit ? progress : contractProgress(set, moves.slice(0, limit), wagerNeed(wager));
    const w = atLimit.w.done, b = atLimit.b.done;
    if (w !== b) return end(w > b ? 'w' : 'b', 'limit');
    const hill = hillState(moves, limit);
    if (!hill) return end(null, 'limit');
    if (hill.winner) return { ...end(hill.winner, 'hill'), hill };
    const left = limit + HILL_OVERTIME - moves.length;
    if (left <= 0) return { ...end(HILL_TIMEOUT_BY_GEMS && progress.w.done !== progress.b.done ? (progress.w.done > progress.b.done ? 'w' : 'b') : null, 'limit'), hill };
    return { over: false, winner: null, reason: null, progress, pliesLeft: left, hill };
  }
  return { over: false, winner: null, reason: null, progress, pliesLeft };
}

// ── 상대가 함께 자란다(직관성 계획 §0.2 ②, IR-1): AI 가 「계약을 아는 정도」가 계약전의 첫 난이도다.
//   0 입문 — 계약을 모른다 · 1 초급 — 제 목표를 노리기만 하고 내 표적은 지키지 않는다 · 2 정식 — 다 안다
// 이기면 한 칸 오르고, 두 판을 내리 지면 한 칸 내려온다. 판 사이에만 바뀌고 화면에 이름으로 적는다.
export const RUNG_NOVICE = 0;
export const RUNG_ATTACK = 1;
export const RUNG_FULL = 2;
// 화면에 보이는 이름(2026-11-26: 「입문」을 어린이 역할이 몰랐다 → 쉬운 말로). 주석 · 테스트의 「입문 · 초급 · 정식」은 같은 세 단계를 가리킨다.
export const RUNG_NAMES = ['쉬운', '보통', '센'];
export const RUNG_DROP_AFTER = 2;
export function nextRung(rung, lossRun, result) {
  if (result === 'win') return { rung: Math.min(RUNG_FULL, rung + 1), lossRun: 0 };
  if (result !== 'loss') return { rung, lossRun };
  return lossRun + 1 >= RUNG_DROP_AFTER ? { rung: Math.max(RUNG_NOVICE, rung - 1), lossRun: 0 } : { rung, lossRun: lossRun + 1 };
}

/** AI 에게 넘기는 계약 상태(평범한 데이터 — 작업자 스레드로 건너간다). */
export function contractAiState(set, moves = [], limit = CONTRACT_PLY_LIMIT, rung = RUNG_FULL, aiColor = null, wager = null) {
  if (rung <= RUNG_NOVICE) return undefined;   // 입문: 상대는 계약을 모른다 — 일반 체스처럼 둔다
  const need = wagerNeed(wager);
  const progress = contractProgress(set, moves, need);
  // 조커 낙하 연장: 상한에서 보석이 같았을 때만. 남은 차례는 연장의 것으로 센다.
  let hill = null;
  if (moves.length >= limit) {
    const atLimit = moves.length === limit ? progress : contractProgress(set, moves.slice(0, limit), need);
    if (atLimit.w.done === atLimit.b.done && Boolean(wager?.w) === Boolean(wager?.b)) hill = hillState(moves, limit);
  }
  return {
    ...(rung === RUNG_ATTACK && aiColor ? { only: aiColor } : {}),
    goals: set.goals.map((g) => ({ type: g.type, count: g.count })),
    need,
    wager: { w: Boolean(wager?.w), b: Boolean(wager?.b) },
    counts: { w: progress.w.counts.slice(), b: progress.b.counts.slice() },
    left: Math.max(0, limit + (hill ? HILL_OVERTIME : 0) - moves.length),
    ...(hill ? { hill: { sq: hill.sq, need: HILL_HOLD, held: hill.held } } : {})
  };
}

// ── 보상(SC-2, 계획서 §7.2): 짧은 판이라 일반 판(30/20/15)보다 적다. 기권한 판은 받지 않는다(끝까지 둔 판만).
// 잭팟 판(세 칸이 다 같은 말, 11-18)은 이기든 지든 두 배다.
export const CONTRACT_COINS = { win: 18, draw: 12, loss: 10 };
export const JACKPOT_COIN_MULT = 2;
// 판돈 이월(2026-11-19, 조커 낙하와 한 묶음): 비긴 판의 도토리는 아무도 받지 않고 다음 판으로 쌓인다(`pot`).
// 다음 판을 내가 이기면 다 받고, 지면 사라지고, 또 비기면 더 쌓인다.
/** 비긴 판이 판돈에 더하는 양. 비기지 않았으면 0. */
export function contractPotAdd(result, setId = null, extra = {}) {
  if (result !== 'draw') return 0;
  return Math.round(CONTRACT_COINS.draw * (isJackpot(contractById(setId)) ? JACKPOT_COIN_MULT : 1) * (extra.respun ? RESPIN_COIN_MULT : 1));
}
/** `extra`: `respun` 다시 돌린 판(0.7배) · `wager` 내가 걸고 왕관 셋을 채워 이긴 판(2배) · `pot` 쌓여 있던 판돈(이기면 받는다). */
export function contractCoins(result, reason, setId = null, extra = {}) {
  if (reason === 'resign' || result === 'draw') return 0;
  const pot = result === 'win' ? Math.max(0, Math.floor(extra.pot || 0)) : 0;
  const base = (CONTRACT_COINS[result] ?? 0) * (isJackpot(contractById(setId)) ? JACKPOT_COIN_MULT : 1);
  const won = extra.wager && result === 'win' && reason === 'contract' ? WAGER_COIN_MULT : 1;
  return Math.round(base * won * (extra.respun ? RESPIN_COIN_MULT : 1)) + pot;
}

// ── 전용 기록(§3.1 「계약전과 일반 체스의 결과를 분리」). 일반 판의 실력 점수·카드·마을 정산과 섞지 않는다.
export const CONTRACT_STORE_KEY = 'wildcrown.contract.v1';
// `offered` · `respun`: 다시 돌리기를 고를 수 있었던 판 · 실제로 돌린 판. `wagerSeen` · `wagered` · `wagerWon`: 걸 기회가 온 판 · 건 판 · 걸고 이긴 판(2단계 측정).
export const emptyContractStore = () => ({ v: 1, on: true, games: 0, win: 0, loss: 0, draw: 0, byReason: {}, last: null, rung: RUNG_NOVICE, lossRun: 0, practice: 0, offered: 0, respun: 0, wagerSeen: 0, wagered: 0, wagerWon: 0, pot: 0 });

export function sanitizeContractStore(raw) {
  const base = emptyContractStore();
  if (!raw || raw.v !== 1) return base;
  const n = (x) => (Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
  const byReason = {};
  for (const [k, v] of Object.entries(raw.byReason || {})) if (typeof k === 'string' && k.length < 20) byReason[k] = n(v);
  const last = raw.last && contractById(raw.last.set) ? { set: raw.last.set, result: String(raw.last.result), reason: String(raw.last.reason), plies: n(raw.last.plies) } : null;
  return { v: 1, on: raw.on !== false, games: n(raw.games), win: n(raw.win), loss: n(raw.loss), draw: n(raw.draw), byReason, last, rung: Math.min(RUNG_FULL, n(raw.rung)), lossRun: Math.min(RUNG_DROP_AFTER, n(raw.lossRun)), practice: raw.practice ? 1 : 0,
    offered: n(raw.offered), respun: n(raw.respun), wagerSeen: n(raw.wagerSeen), wagered: n(raw.wagered), wagerWon: n(raw.wagerWon), pot: Math.min(999, n(raw.pot)) };
}

/** 끝난 판 하나를 기록에 더한다. `result` 는 내 쪽에서 본 'win' | 'loss' | 'draw'. */
export function addContractResult(store, { set, result, reason, plies, offered = false, respun = false, wagerSeen = false, wager = false }) {
  const next = sanitizeContractStore(store);
  if (!['win', 'loss', 'draw'].includes(result)) return next;
  next.games += 1;
  next[result] += 1;
  next.byReason[reason] = (next.byReason[reason] || 0) + 1;
  next.last = { set, result, reason, plies };
  if (offered) next.offered += 1;
  if (respun) next.respun += 1;
  if (wagerSeen || wager) next.wagerSeen += 1;
  if (wager) next.wagered += 1;
  if (wager && result === 'win') next.wagerWon += 1;
  // 판돈: 비기면 쌓이고, 승패가 나면 비워진다(이긴 쪽이 가져갔다)
  next.pot = result === 'draw' ? Math.min(999, next.pot + contractPotAdd(result, set, { respun })) : 0;
  Object.assign(next, nextRung(next.rung, next.lossRun, result));
  return next;
}
