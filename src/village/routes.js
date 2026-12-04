// 배달 길(2026-12-04, 재해석 계획 2단계 — Islands & Trains 의 「길을 놓으면 그 위를 무언가 돈다」를 우리 섬에 맞게).
// 발자국 단계만으로는 길이 남지 않는다: 여섯 걸음이면 꽃밭이 되어, 계약전만 둔 200판 시뮬에서 30판째에 64칸이 모두 꽃밭이었다
// (docs/research/2026-12-04-paths). 그래서 길을 「일하는 건물의 문과 문을 잇는 가장 싼 길」로 정한다.
// 내 말이 밟은 칸일수록 싸다 — 내 수가 길의 모양을 정하고, 건물이 일하는 동안 길은 끊기지 않는다.
// 순수 함수(three 없음). 섬 화면만 부른다.

const FILES = 'abcdefgh';
/** 짐이 흐르는 순서: 밭 → 물레방아 → 빵집 → 시장(economy.js harvest 의 순서). 일하는(문 열고 입주한) 것만 들른다. */
export const ROUTE_ORDER = ['field', 'mill', 'bakery', 'market'];
const WALKED = 1;      // 밟은 칸(발자국 1 이상) 한 칸의 값
const FRESH = 3;       // 안 밟은 칸 — 밟은 칸 세 칸만큼 돌아가도 밟은 길을 탄다

const at = (sq) => [FILES.indexOf(sq[0]), Number(sq[1])];
const name = (f, r) => (f >= 0 && f < 8 && r >= 1 && r <= 8 ? `${FILES[f]}${r}` : null);
const around = (sq) => { const [f, r] = at(sq); return [[0, -1], [1, 0], [-1, 0], [0, 1]].map(([df, dr]) => name(f + df, r + dr)).filter(Boolean); };

/** 건물의 문 칸: 문은 +z(한 줄 아래 칸). 막혔거나 섬 밖이면 막히지 않은 이웃 중 첫째. 없으면 null. */
export function doorSquare(sq, blocked) {
  const [f, r] = at(sq);
  const front = name(f, r - 1);
  if (front && !blocked.has(front)) return front;
  return around(sq).find((n) => !blocked.has(n)) || null;
}

function cheapest(from, to, blocked, steps) {
  const dist = new Map([[from, 0]]);
  const prev = new Map();
  const open = [from];
  while (open.length) {
    open.sort((a, b) => dist.get(a) - dist.get(b) || (a < b ? -1 : 1));
    const q = open.shift();
    if (q === to) break;
    for (const n of around(q)) {
      if (blocked.has(n) && n !== to) continue;
      const d = dist.get(q) + ((steps[n] || 0) > 0 ? WALKED : FRESH);
      if (d < (dist.get(n) ?? Infinity)) { dist.set(n, d); prev.set(n, q); if (!open.includes(n)) open.push(n); }
    }
  }
  if (!dist.has(to)) return null;
  const out = [to];
  while (out[0] !== from) out.unshift(prev.get(out[0]));
  return out;
}

/**
 * 배달 길: 들르는 건물(문 칸) 차례와 그 사이를 잇는 칸들. 일하는 건물이 둘 미만이면 null.
 * @returns {{ stops: string[], kinds: string[], squares: string[] } | null} squares 는 걷는 차례(첫 문 → 마지막 문), 이웃끼리 상하좌우로 붙어 있다.
 */
export function deliveryRoute(v) {
  const blocked = new Set([...(v.built || []).map((b) => b.sq), ...(v.decor || []).map((d) => d.sq), ...(v.keep || []).map((k) => k.sq), ...(v.workshop ? [v.workshop.sq] : [])]);
  const working = ROUTE_ORDER.map((kind) => (v.built || []).find((b) => b.kind === kind && b.ready && b.tenant)).filter(Boolean);
  const stops = [];
  const kinds = [];
  for (const b of working) {
    const door = doorSquare(b.sq, blocked);
    if (door && door !== stops[stops.length - 1]) { stops.push(door); kinds.push(b.kind); }
  }
  if (stops.length < 2) return null;
  const steps = v.map?.steps || {};
  const squares = [stops[0]];
  for (let i = 1; i < stops.length; i++) {
    const leg = cheapest(stops[i - 1], stops[i], blocked, steps);
    if (!leg) return null;
    squares.push(...leg.slice(1));
  }
  return { stops, kinds, squares };
}
