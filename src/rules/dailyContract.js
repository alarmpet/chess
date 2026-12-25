// 오늘의 계약 (냉정 평가 2026-11-19 로드맵 4단계, 아이디어 5번): 하루에 하나, 모두 같은 계약 · 같은 상대.
// 날짜에서 시드가 나오고, 시드에서 세트와 AI 의 무작위가 나온다 — 같은 날 같은 수를 두면 누구에게나 같은 판이 된다.
// 결과는 색 칸 한 줄로 남기고(몇 수에 무엇으로 끝났나) 글자로 공유한다. 서버는 쓰지 않는다.
// 순수 함수(DOM · three 없음).
import { CONTRACT_SETS, contractById, contractProgress, pickContract, FIRST_GAMES } from './contractSets.js';

export const DAILY_KEY = 'wildcrown.daily.v1';
/** 하루의 경계: 한국 시간 자정(UTC+9). 어디서 열든 같은 순간에 같은 날이다. */
const DAY_OFFSET_MS = 9 * 3600 * 1000;
const KEEP_DAYS = 60;

/** 그 순간의 날짜 열쇠 'YYYY-MM-DD'. */
export function dayKey(now = Date.now()) {
  return new Date(now + DAY_OFFSET_MS).toISOString().slice(0, 10);
}
/** 날짜 열쇠 → 날 번호(1970-01-01 = 0). 잘못된 열쇠는 NaN. */
export function dayNumber(key) {
  const t = Date.parse(`${key}T00:00:00Z`);
  return Number.isFinite(t) ? Math.round(t / 86400000) : NaN;
}
/** 날짜 열쇠 → 32비트 시드(FNV-1a). */
export function dailySeed(key) {
  let h = 0x811c9dc5;
  const s = `wildcrown-daily:${key}`;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
/** 시드 하나로 만드는 0 이상 1 미만의 난수열(mulberry32). */
export function seededRand(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** 그날의 세트. 풀 전체에서 가중치대로(잭팟도 나온다). */
export function dailySet(key, sets = CONTRACT_SETS) {
  return pickContract(seededRand(dailySeed(key))(), FIRST_GAMES, sets);
}
/**
 * AI 가 `ply` 번째 반수(0부터)를 둘 때 쓰는 시드. 같은 날 같은 반수면 늘 같다 —
 * 내가 같은 수를 두면 상대도 같은 수를 둔다. (국면이 다르면 같은 난수여도 다른 수가 나온다.)
 */
export function dailyMoveSeed(key, ply) {
  return (dailySeed(key) ^ Math.imul((ply + 1) >>> 0, 0x9e3779b1)) >>> 0;
}

// ── 결과 한 줄: 내 차례마다 칸 하나. 🟩 표적을 잡아 진도가 나감 · 🟨 그 밖의 잡기 · ⬜ 조용한 수.
// 마지막 칸은 끝난 모양: 👑 왕관 완성 · ★ 조커 왕관 · ♚ 체크메이트. 상대가 진도를 낸 차례 뒤에는 🟥 을 끼운다.
const END_MARK = { contract: '👑', hill: '⭐', checkmate: '♚' };
/**
 * 기보(chess.js verbose)에서 내 색의 칸 줄을 만든다. `need` 는 색별 필요 보석 수(걸었으면 셋).
 * 돌려주는 값: { cells: 문자열, mine: 내 차례 수, hits: 진도가 나간 내 잡기 수 }
 */
export function dailyCells(set, moves, color, end = {}, need = null) {
  let cells = '';
  let mine = 0;
  let hits = 0;
  let before = contractProgress(set, [], need);
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    const after = contractProgress(set, moves.slice(0, i + 1), need);
    const side = (p, c) => p[c].counts.reduce((s, x) => s + x, 0);
    const gained = side(after, m.color) > side(before, m.color);
    if (m.color === color) {
      mine += 1;
      const last = i === moves.length - 1 && end.result === 'win' && END_MARK[end.reason];
      if (gained) hits += 1;
      cells += last || (gained ? '🟩' : m.captured ? '🟨' : '⬜');
    } else if (gained) cells += '🟥';
    before = after;
  }
  return { cells, mine, hits };
}

const RESULT_WORD = { win: '승', loss: '패', draw: '무' };
const REASON_WORD = { contract: '왕관 완성', hill: '조커 왕관', checkmate: '체크메이트', limit: '차례 끝', resign: '기권', stalemate: '무승부', threefold: '무승부', fifty: '무승부', kings: '무승부' };
/** 그날의 기록 하나. `plies` 는 판 전체 반수. */
export function dailyRecord(key, set, moves, color, end, need = null) {
  const { cells, mine, hits } = dailyCells(set, moves, color, end, need);
  return { key, set: set.id, result: end.result, reason: end.reason, plies: moves.length, turns: mine, hits, cells };
}
/** 공유할 글. 주소 · 이름은 넣지 않는다(부르는 쪽이 붙인다). */
export function dailyShareText(record, streak = 0) {
  const day = record.key.slice(5).replace('-', '/');
  const head = `WILD CROWN 오늘의 계약 ${day}`;
  const line = `${RESULT_WORD[record.result] || '?'} · ${REASON_WORD[record.reason] || record.reason} · ${record.turns}차례${streak > 1 ? ` · 🔥${streak}일` : ''}`;
  // 칸이 길면 여덟 칸씩 끊는다(메신저에서 한 줄이 넘치지 않게)
  const chars = Array.from(record.cells);
  const rows = [];
  for (let i = 0; i < chars.length; i += 8) rows.push(chars.slice(i, i + 8).join(''));
  return [head, line, ...rows].join('\n');
}

// ── 저장: 날마다 첫 판만 기록에 남는다(다시 두는 것은 연습). 연속 일수는 「이긴 날」이 아니라 「둔 날」로 센다.
export const emptyDailyStore = () => ({ v: 1, days: {}, streak: 0, best: 0, last: null });
export function sanitizeDailyStore(raw) {
  const base = emptyDailyStore();
  if (!raw || raw.v !== 1 || typeof raw.days !== 'object' || !raw.days) return base;
  const n = (x) => (Number.isFinite(x) && x >= 0 ? Math.floor(x) : 0);
  const days = {};
  for (const [key, r] of Object.entries(raw.days)) {
    if (!Number.isFinite(dayNumber(key)) || !r || !contractById(r.set) || !RESULT_WORD[r.result]) continue;
    days[key] = { key, set: r.set, result: r.result, reason: String(r.reason).slice(0, 20), plies: n(r.plies), turns: n(r.turns), hits: n(r.hits), cells: String(r.cells || '').slice(0, 400) };
  }
  const last = typeof raw.last === 'string' && days[raw.last] ? raw.last : null;
  return { v: 1, days, streak: last ? Math.max(1, n(raw.streak)) : 0, best: n(raw.best), last };
}
/** 오늘 이미 기록이 있는가. */
export const dailyDone = (store, key) => Boolean(sanitizeDailyStore(store).days[key]);
/**
 * 기록을 넣는다. 그날의 첫 판만 남는다 — 이미 있으면 그대로 두고 `first` 가 false.
 * 어제도 뒀으면 연속 일수가 하나 늘고, 하루라도 건너뛰었으면 1 로 돌아간다.
 */
export function addDailyResult(store, record) {
  const s = sanitizeDailyStore(store);
  if (s.days[record.key]) return { store: s, first: false, streak: s.streak };
  const today = dayNumber(record.key);
  const streak = s.last && dayNumber(s.last) === today - 1 ? s.streak + 1 : 1;
  const days = { ...s.days, [record.key]: { ...record } };
  // 오래된 날은 버린다
  const keys = Object.keys(days).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) delete days[k];
  return { store: { v: 1, days, streak, best: Math.max(s.best, streak), last: record.key }, first: true, streak };
}
