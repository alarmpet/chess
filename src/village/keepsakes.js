// 잡은 자리에 기념물이 선다 (2026-11-30, 결정 기록 docs/plans/2026-11-30-keepsake-decision.md).
// 한 판의 대표 잡기(가장 값진 말을 잡은 수)를, 섬의 같은 칸(섬도 a1~h8 이다)에 잡힌 말 종류의 기념물로 세운다. 누르면 그 수가 나온다.
// 같은 칸에서 또 잡으면 새로 세우지 않고 그 자리의 기념물이 자란다(지우지 않는다). 더 값진 말이면 모양이 바뀐다.
// 새 재화가 아니다 — 사고팔지 않고, 생산하지 않고, 판 결과를 바꾸지 않는다. 「이 꽃밭, 내가 첫 연습에서 폰을 잡은 자리야」.
// 기존 발자국 마을(roster.js)은 내 말이 쓰러진 칸에 나무를 심는다. 기념물은 그 반대편 — 내가 잡은 칸이다.
//
// 처음 안(11-30 오전: 한 판에 종류별 셋 · 섬에 16개까지 · 넘으면 오래된 것부터 내림)은 봇 60판 시뮬에서
// 7판 만에 끝에 닿아 117개가 지워졌고, 56% 가 잡은 칸이 차 있어 옆 칸으로 밀렸다(docs/research/2026-11-30-keepsakes).
// 「내가 잡은 그 자리」가 깨져서 이 안으로 바꿨다.
// 순수 함수(DOM·three·저장 없음). 저장은 마을 저장(wildcrown.village.v1)의 `keep` 칸.

/** 잡은 말 → 기념물. 모양은 섬에 이미 있는 소품 그림을 쓴다(islandScene makeOldDecor 의 소품). */
export const KEEP_KINDS = {
  p: { prop: 'flowerbed', ko: '꽃밭', en: 'Flowerbed', piece: '폰', value: 1 },
  n: { prop: 'signpost', ko: '이정표', en: 'Signpost', piece: '나이트', value: 3 },
  b: { prop: 'lantern', ko: '등불', en: 'Lantern', piece: '비숍', value: 3.1 },
  r: { prop: 'arch', ko: '꽃 아치', en: 'Flower arch', piece: '룩', value: 5 },
  q: { prop: 'statue', ko: '왕관 동상', en: 'Crown statue', piece: '퀸', value: 9 }
};
export const KEEP_GROW_MAX = 3;     // 한 칸의 기념물이 자라는 끝(크기 단계). 그 뒤로도 기록은 남는다
export const KEEP_MEMO_MAX = 3;     // 한 칸이 기억하는 수(가장 최근 셋)
const MODES = new Set(['contract', 'classic', 'practice']);
const FILES = 'abcdefgh';

const moveText = (m) => m.from + m.to + (m.promotion || '');
/** 잡힌 말이 쓰러진 칸. 앙파상은 지나간 칸이 아니라 폰이 있던 칸이다. */
export const fallSquare = (m) => (m.flags && m.flags.includes('e') ? `${m.to[0]}${m.from[1]}` : m.to);

/**
 * 한 판에서 `color` 가 잡은 수 전부(킹은 잡히지 않는다 — 메이트 칸에는 이미 깃발이 선다, economy settleGame).
 * `only` 가 'last' 면 마지막 수 하나만 본다(연습 문제: 앞의 기보는 봇 판이라 내가 둔 수가 아니다).
 */
export function capturesOf(moves, color, { only = null } = {}) {
  if (!Array.isArray(moves)) return [];
  const list = only === 'last' ? [[moves[moves.length - 1], moves.length - 1]] : moves.map((m, i) => [m, i]);
  const out = [];
  for (const [m, ply] of list) {
    if (!m || m.color !== color || !m.captured || !KEEP_KINDS[m.captured]) continue;
    out.push({ ply, kind: m.captured, piece: m.piece, from: m.from, to: m.to, sq: fallSquare(m), moves: moves.slice(0, ply + 1).map(moveText).join(' ') });
  }
  return out;
}

/** 이 판의 대표 잡기: 가장 값진 말을 잡은 수, 같으면 먼저 둔 수. 없으면 null. */
export function bestCapture(moves, color, opts = {}) {
  const all = capturesOf(moves, color, opts);
  let best = null;
  for (const c of all) if (!best || KEEP_KINDS[c.kind].value > KEEP_KINDS[best.kind].value) best = c;
  return best;
}

const dist = (a, b) => Math.max(Math.abs(FILES.indexOf(a[0]) - FILES.indexOf(b[0])), Math.abs(Number(a[1]) - Number(b[1])));
const ALL = [];
for (const f of FILES) for (let r = 1; r <= 8; r++) ALL.push(`${f}${r}`);

/** `sq` 가 차 있으면 가장 가까운 빈 칸(같은 거리면 칸 이름 순). 빈 칸이 없으면 null. */
export function nearestFree(sq, isTaken) {
  if (!isTaken(sq)) return sq;
  const free = ALL.filter((s) => !isTaken(s));
  if (!free.length) return null;
  free.sort((a, b) => dist(sq, a) - dist(sq, b) || (a < b ? -1 : 1));
  return free[0];
}

export function sanitizeKeep(raw) {
  const ok = (k) => k && typeof k === 'object' && KEEP_KINDS[k.kind] && /^[a-h][1-8]$/.test(k.sq || '') && Array.isArray(k.memos) && k.memos.length > 0;
  return Array.isArray(raw) ? raw.filter(ok) : [];
}

/**
 * 끝난 판 하나의 기념물. `v` 는 마을 저장(고친다). `key` 는 판을 가리는 열쇠 — 같은 판(같은 연습 문제)은 한 번만.
 * `isTaken(sq)` 는 건물·소품·공방이 있는 칸(기념물 칸은 빼고 — 기념물 칸은 자란다).
 * 돌려주는 것: 이번에 서거나 자란 기념물(잡기가 없으면 null 대신 빈 값 아닌 null), 이미 받은 판이면 null. { keep, grew, moved }
 * 기권한 판은 부르는 쪽이 부르지 않는다.
 * @param {any} v
 * @param {{ key: string, mode: string, color: string, moves: any[], set?: string | null, only?: string | null, at?: string | null, isTaken?: (sq: string) => boolean }} opts
 */
export function addKeepsake(v, { key, mode, color, moves, set = null, only = null, at = null, isTaken = () => false }) {
  if (!MODES.has(mode) || !key) return null;
  v.keep = sanitizeKeep(v.keep);
  v.keptKeys = Array.isArray(v.keptKeys) ? v.keptKeys : [];
  if (v.keptKeys.includes(key)) return null;
  const c = bestCapture(moves, color, { only });
  if (!c) return null;
  const onKeep = (sq) => v.keep.find((k) => k.sq === sq);
  // 그 칸에 기념물이 있으면 자란다. 건물이 서 있으면 가장 가까운, 기념물도 건물도 없는 칸으로.
  const sq = onKeep(c.sq) ? c.sq : nearestFree(c.sq, (s) => isTaken(s) || Boolean(onKeep(s)));
  if (!sq) return null;
  v.keptKeys = [...v.keptKeys, key].slice(-60);
  v.keepGames = (v.keepGames || 0) + 1;
  const memo = { mode, set, color, ply: c.ply, piece: c.piece, kind: c.kind, from: c.from, to: c.to, at: c.sq, moves: c.moves, game: v.keepGames, when: at };
  const here = onKeep(sq);
  if (here) {
    here.memos = [...here.memos, memo].slice(-KEEP_MEMO_MAX);
    here.n = (here.n || 1) + 1;
    if (KEEP_KINDS[c.kind].value > KEEP_KINDS[here.kind].value) here.kind = c.kind;   // 더 값진 말을 잡으면 모양이 바뀐다
    return { keep: here, grew: true, moved: false };
  }
  v.keepNext = (v.keepNext || 0) + 1;
  const keep = { id: v.keepNext, kind: c.kind, sq, n: 1, memos: [memo] };
  v.keep.push(keep);
  return { keep, grew: false, moved: sq !== c.sq };
}

/** 그 칸의 크기 단계 1..KEEP_GROW_MAX. */
export const keepStage = (k) => Math.max(1, Math.min(KEEP_GROW_MAX, k?.n || 1));

/** 받침: 끝 글자에 받침이 있으면 앞 말, 없으면 뒤 말(「미어캣이」 · 「판다가」). 한글이 아니면 뒤 말. */
export const josa = (word, withF, without) => {
  const w = String(word || '');
  const c = w.charCodeAt(w.length - 1);
  return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? withF : without;
};
