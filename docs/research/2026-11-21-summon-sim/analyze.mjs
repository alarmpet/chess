// result-0a.json · result-0b.json 을 표로 줄인다.
import { readFileSync, existsSync } from 'node:fs';
const which = process.argv[2] || '0a';
const rows = JSON.parse(readFileSync(`result-${which}.json`, 'utf8'));
const pct = (x) => (x == null ? '—' : (x * 100).toFixed(0) + '%');
if (which === '0a') {
  for (const layout of ['near', 'far']) for (const need of [2, 3]) {
    const R = rows.filter((r) => r.layout === layout && r.need === need);
    const G = R.reduce((s, r) => s + r.games, 0);
    const W = R.reduce((s, r) => s + r.white, 0), B = R.reduce((s, r) => s + r.black, 0), D = R.reduce((s, r) => s + r.draw, 0);
    const reasons = {}; R.forEach((r) => Object.entries(r.reasons).forEach(([k, v]) => { reasons[k] = (reasons[k] || 0) + v; }));
    const plies = R.map((r) => r.plies.median).sort((a, b) => a - b);
    const fc = R.map((r) => r.firstCapture).sort((a, b) => a - b);
    const off = R.filter((r) => r.firstArmyShare != null).map((r) => ({ pair: r.pair, s: r.firstArmyShare, n: r.games - r.draw }));
    const worst = off.map((o) => ({ ...o, d: Math.abs(o.s - 0.5) })).sort((a, b) => b.d - a.d);
    console.log(`\n## ${layout} need=${need}: ${G}판 · 백 비율(결판) ${pct(W / (W + B))} · 무승부 ${pct(D / G)} · 길이 중앙값들 ${plies[0]}~${plies[plies.length - 1]} (가운데 ${plies[10]}) · 첫 잡기 ${fc[10]}반수 · 끝난 까닭 ${JSON.stringify(reasons)}`);
    console.log(`   0.65 넘는 쌍 ${worst.filter((w) => w.s > 0.65 || w.s < 0.35).length}/15 :`, worst.slice(0, 6).map((w) => `${w.pair} ${w.s}(${w.n})`).join(' · '));
    // 군단별 전체 승률(거울 쌍 제외)
    const army = {};
    for (const r of R) { if (r.firstArmyShare == null) continue; const [a, b] = r.pair.split('/'); const n = r.games - r.draw; const wa = r.firstArmyShare * n; for (const [x, w] of [[a, wa], [b, n - wa]]) { army[x] = army[x] || { w: 0, n: 0 }; army[x].w += w; army[x].n += n; } }
    console.log('   군단별:', Object.entries(army).sort((a, b) => b[1].w / b[1].n - a[1].w / a[1].n).map(([k, v]) => `${k} ${(v.w / v.n).toFixed(2)}`).join(' · '));
  }
}
if (which === '0b') {
  for (const need of [2, 3]) {
    console.log(`\n## need=${need}`);
    const tags = [...new Set(rows.map((r) => r.tag))];
    for (const tag of tags) {
      const R = rows.filter((r) => r.need === need && r.tag === tag);
      const G = R.reduce((s, r) => s + r.games, 0);
      const W = R.reduce((s, r) => s + r.white, 0), B = R.reduce((s, r) => s + r.black, 0), D = R.reduce((s, r) => s + r.draw, 0);
      const ch = R.reduce((s, r) => s + r.chances.w + r.chances.b, 0), pu = R.reduce((s, r) => s + r.pulls.w + r.pulls.b, 0);
      const plies = R.map((r) => r.plies.median).sort((a, b) => a - b);
      const reasons = {}; R.forEach((r) => Object.entries(r.reasons).forEach(([k, v]) => { reasons[k] = (reasons[k] || 0) + v; }));
      console.log(`${tag.padEnd(9)} ${G}판 · 백(결판) ${pct(W / (W + B))} · 무 ${pct(D / G)} · 길이 ${plies[2]}~${plies[3]} · 판당 스핀 ${(pu / G).toFixed(2)} · 기회당 당김 ${ch ? pct(pu / ch) : '—'} · ${JSON.stringify(reasons)}`);
    }
  }
}
