// Resuming an unfinished game after a reload (docs/plans/2026-11-02-island-economy-plan.md §2).
// Only the move list is stored. Replaying it on a fresh referee rebuilds the board, the takeback snapshots and
// the full history the village settles from, so a resumed game ends exactly as an unbroken one. Pure: no DOM.
import { Chess } from 'chess.js';
import { TYPE_FROM_LETTER, squareRC } from './referee.js';
import { contractById } from './contractSets.js';

export const RESUME_KEY = 'wildcrown.resume.v1';
export const RESUME_MAX_PLIES = 600;

function cellsOf(chess, moved) {
  return chess.board().map((row) =>
    row.map((p) => (p ? { type: TYPE_FROM_LETTER[p.type], color: p.color, hasMoved: moved.has(p.square) } : null))
  );
}

/** What gets stored: enough to replay, nothing about cards or the island. */
export function resumeRecord({ gameId, color, rivalId = null, history, contract = null, respun = false, wager = null, daily = null }) {
  const record = {
    v: 1,
    gameId: gameId >>> 0,
    color: color === 'b' ? 'b' : 'w',
    rivalId: rivalId || null,
    moves: history.map((m) => (m.promotion ? { from: m.from, to: m.to, promotion: m.promotion } : { from: m.from, to: m.to }))
  };
  // 계약전(SC-1): 세트 이름만 둔다. 진도는 수에서 다시 센다 — 다시 접속해도 같은 계약, 같은 진도.
  if (contract && contractById(contract)) {
    record.contract = contract;
    // 2단계: 다시 돌린 판(보상 0.7배)과 건 판(양쪽 다 보석 셋, 건 색)도 같이 둔다
    if (respun) record.respun = true;
    if (wager === 'w' || wager === 'b') record.wager = wager;
    // 오늘의 계약: 그 판의 날짜 열쇠 — 이어 해도 같은 날의 판, 같은 상대
    if (typeof daily === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(daily)) record.daily = daily;
  }
  return record;
}

/** A stored record, checked by replaying it. Null when there is nothing worth resuming or it no longer replays. */
export function sanitizeResume(raw) {
  if (!raw || raw.v !== 1 || !Array.isArray(raw.moves) || raw.moves.length === 0 || raw.moves.length > RESUME_MAX_PLIES) return null;
  const record = {
    v: 1,
    gameId: Number(raw.gameId) >>> 0,
    color: raw.color === 'b' ? 'b' : 'w',
    rivalId: typeof raw.rivalId === 'string' ? raw.rivalId : null,
    moves: raw.moves
  };
  if (typeof raw.contract === 'string' && contractById(raw.contract)) {
    record.contract = raw.contract;
    if (raw.respun === true) record.respun = true;
    if (raw.wager === 'w' || raw.wager === 'b') record.wager = raw.wager;
    if (typeof raw.daily === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.daily)) record.daily = raw.daily;
  }
  return replayResume(record) ? record : null;
}

/**
 * Plays the stored moves on a fresh board. Returns the final board in the engine's cell grid, one snapshot per ply
 * (the board before that move, for takeback), the capture counts and the replayed chess.js game.
 * Null if any move is illegal or the game is already over.
 */
export function replayResume(record) {
  const chess = new Chess();
  const moved = new Set();
  const before = [];
  let capturedByWhite = 0;
  let capturedByBlack = 0;
  for (const step of record.moves) {
    if (!step || typeof step.from !== 'string' || typeof step.to !== 'string') return null;
    const cells = cellsOf(chess, moved);
    let m = null;
    try {
      m = chess.move({ from: step.from, to: step.to, promotion: step.promotion });
    } catch (e) {
      m = null;
    }
    if (!m) return null;
    before.push({ cells, turn: m.color, capturedByWhite, capturedByBlack, fen: m.before, move: m });
    if (m.captured) {
      if (m.color === 'w') capturedByWhite += 1;
      else capturedByBlack += 1;
    }
    moved.add(m.to);
    if (m.isKingsideCastle()) moved.add(`f${m.from[1]}`);
    if (m.isQueensideCastle()) moved.add(`d${m.from[1]}`);
  }
  if (chess.isGameOver()) return null;
  return { chess, cells: cellsOf(chess, moved), turn: chess.turn(), capturedByWhite, capturedByBlack, before };
}

/** The engine's takeback entry for one replayed ply. */
export function takebackEntry(step) {
  const from = squareRC(step.move.from);
  const to = squareRC(step.move.to);
  return {
    snapshot: {
      fen: step.fen,
      currentTurn: step.turn,
      gameOver: false,
      capturedByWhite: step.capturedByWhite,
      capturedByBlack: step.capturedByBlack,
      scriptCursor: 0,
      scriptedGameActive: false,
      scriptDeviated: false,
      cells: step.cells
    },
    move: {
      color: step.move.color,
      pieceType: TYPE_FROM_LETTER[step.move.piece],
      fromR: from.r,
      fromC: from.c,
      toR: to.r,
      toC: to.c,
      capture: Boolean(step.move.captured),
      promotion: step.move.promotion ? TYPE_FROM_LETTER[step.move.promotion] : 'queen'
    }
  };
}
