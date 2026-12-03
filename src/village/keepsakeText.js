// 기념물 카드의 글(11-30) — 섬 화면(늦게 받는 조각)만 쓴다. 첫 화면 번들(398/400KB)에 넣지 않으려고 keepsakes.js 에서 떼었다.
import { KEEP_KINDS, josa } from './keepsakes.js';

const PIECE_KO = { p: '폰', n: '나이트', b: '비숍', r: '룩', q: '퀸', k: '킹' };
const MODE_KO = { contract: '왕관 계약전', classic: '보통 체스', practice: '첫 연습' };
/** 한 수의 글: 「내 캥거루(나이트)가 e7 칸에서 상대 코뿔소(룩)을 잡았어요」(양쪽이 같은 동물이라 내 · 상대를 붙인다). 동물 이름은 부르는 쪽이 붙인다(말 종류 → 동물은 화면이 안다). */
export function memoLine(m, animalOf = (t) => PIECE_KO[t]) {
  if (!m) return '';
  const who = PIECE_KO[m.piece] || '말';
  const whom = PIECE_KO[m.kind] || '말';
  return `내 ${animalOf(m.piece) || who}(${who})${josa(who, '이', '가')} ${m.at} 칸에서 상대 ${animalOf(m.kind) || whom}(${whom})${josa(whom, '을', '를')} 잡았어요`;
}

/** 기념물 카드의 글: { title, line, sub, older[] }. 가장 최근 수가 앞, 그 칸의 지난 수가 `older`. */
export function keepsakeText(k, animalOf = (t) => PIECE_KO[t]) {
  const def = KEEP_KINDS[k?.kind];
  if (!def || !k.memos?.length) return null;
  const m = k.memos[k.memos.length - 1];
  const n = Math.floor((m.ply || 0) / 2) + 1;
  return {
    title: `${def.ko}${k.n > 1 ? ` · 이 칸에서 ${k.n}번째` : ''}`,
    line: memoLine(m, animalOf),
    sub: `${m.game ? `${m.game}번째 기념 판 · ` : ''}${MODE_KO[m.mode] || ''} · ${n}수째${m.at !== k.sq ? ` · 그 칸에 건물이 있어 옆 칸 ${k.sq} 에 섰어요` : ''}`,
    older: k.memos.slice(0, -1).reverse().map((x) => `${x.game ? `${x.game}번째 · ` : ''}${memoLine(x, animalOf)}`)
  };
}
