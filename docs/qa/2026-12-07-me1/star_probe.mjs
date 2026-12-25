import { Chess } from 'file:///D:/chess/node_modules/chess.js/dist/esm/chess.js';
import { awardCard, consolationCard, convertOverflow, mergeCard, mergeList, newCollection, stardustDeeds, STAR_CAP, STAR_DRY } from 'file:///D:/chess/src/cards/economy.js';
const SK = { strong: [0.8, 0.3], even: [0.5, 0.5], weak: [0.25, 0.7] };
const TYPE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' }; const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 };
function choose(c, s) { const ms = c.moves({ verbose: true }); if (Math.random() < s) { let b = null, t = 0; for (const m of ms) { const v = (m.san.endsWith('#') ? 100 : 0) + (m.captured ? VALUE[m.captured] : 0); if (v > t) { t = v; b = m; } } if (b) return b; } return ms[Math.floor(Math.random() * ms.length)]; }
const OVER_MAX = Number(process.argv[2] ?? 99);
for (const p of ['strong', 'even', 'weak']) {
  const deedsPer = [], at20 = [], at45 = [];
  for (let r = 0; r < 8; r++) {
    const col = newCollection(); let deedSum = 0;
    for (let g = 1; g <= 45; g++) {
      const c = new Chess(); const moves = []; let got = 0;
      while (!c.isGameOver() && moves.length < 160) { const w = c.turn() === 'w'; const m = c.move(choose(c, w ? SK[p][0] : SK[p][1])); moves.push(m); if (w && m.captured) { awardCard(col, TYPE[m.captured], Math.random()); got++; } }
      const won = c.isCheckmate() && c.turn() === 'b', lost = c.isCheckmate() && c.turn() === 'w';
      if (won) awardCard(col, 'king', Math.random()); else if (!got) consolationCard(col, Math.random());
      while (mergeList(col).length) { const { animal, rarity } = mergeList(col)[0]; mergeCard(col, animal, rarity); }
      const deeds = stardustDeeds({ result: won ? 'win' : lost ? 'loss' : 'draw', moves, color: 'w' }).slice(0, STAR_CAP);
      const pity = !deeds.length && col.dry >= STAR_DRY ? 1 : 0;
      col.dust += deeds.length + pity; deedSum += deeds.length + pity;
      const ov = convertOverflow(col, Math.min(OVER_MAX, STAR_CAP - deeds.length - pity));
      col.dry = deeds.length + pity + ov ? 0 : Math.min(STAR_DRY, col.dry + 1);
      if (g === 20) at20.push(col.dust); if (g === 45) at45.push(col.dust);
    }
    deedsPer.push(deedSum / 45);
  }
  const avg = (a) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1);
  console.log(`넘침 최대 ${OVER_MAX} · ${p}: 한 일(+보장) 판당 ${avg(deedsPer)} · 20판 누계 ${avg(at20)} · 45판 누계 ${avg(at45)}`);
}
