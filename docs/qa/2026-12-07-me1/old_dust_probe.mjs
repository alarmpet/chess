import { Chess } from 'file:///D:/chess/node_modules/chess.js/dist/esm/chess.js';
import { awardCard, consolationCard, convertOverflow, mergeCard, mergeList, newCollection } from 'file:///D:/chess/src/cards/economy.js';
const SK = { strong: [0.8, 0.3], even: [0.5, 0.5], weak: [0.25, 0.7] };
const TYPE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' }; const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 };
function choose(c, s) { const ms = c.moves({ verbose: true }); if (Math.random() < s) { let b = null, t = 0; for (const m of ms) { const v = (m.san.endsWith('#') ? 100 : 0) + (m.captured ? VALUE[m.captured] : 0); if (v > t) { t = v; b = m; } } if (b) return b; } return ms[Math.floor(Math.random() * ms.length)]; }
const W = [10, 20, 30, 50, 100, 200];
for (const p of ['strong', 'weak']) {
  const acc = W.map(() => []);
  for (let r = 0; r < 6; r++) {
    const col = newCollection(); let g = 0;
    for (const lim of [200]) while (g < lim) {
      const c = new Chess(); let got = 0; let n = 0;
      while (!c.isGameOver() && n < 160) { const w = c.turn() === 'w'; const m = c.move(choose(c, w ? SK[p][0] : SK[p][1])); n++; if (w && m.captured) { awardCard(col, TYPE[m.captured], Math.random()); got++; } }
      if (c.isCheckmate() && c.turn() === 'b') awardCard(col, 'king', Math.random()); else if (!got) consolationCard(col, Math.random());
      while (mergeList(col).length) { const { animal, rarity } = mergeList(col)[0]; mergeCard(col, animal, rarity); }
      convertOverflow(col); g++;
      const i = W.indexOf(g); if (i >= 0) acc[i].push(col.dust);
    }
  }
  console.log(p, W.map((w, i) => `${w}판:${Math.round(acc[i].reduce((a, b) => a + b, 0) / acc[i].length)}`).join(' '));
}
