// The game notes one at a time (2026-11-06). One move can bring a mission, a bounty, a quest and a comeback goal at
// once; the notes used to replace each other and only the last stayed (qa 2026-11-06-quests, 2026-11-06-rally).
// Now they wait in line: a note with others behind it stays a shorter while, the same text is not queued twice,
// and at most `max` wait (the oldest waiting one gives way). Pure apart from the timer it is given.
export function noteQueue({ show, wait = (fn, ms) => setTimeout(fn, ms), max = 3, crowdedMs = 1800 }) {
  let current = null;
  let gen = 0;   // 급한 알림이 끼어들면 앞 알림의 타이머를 무효로 한다
  const line = [];
  // A note's time runs in steps of `crowdedMs`: after each step it gives way if another is waiting, else it stays on
  // for the rest. Notes of one move arrive in the same moment, so the first of them learns of the others this way.
  const hold = (left) => {
    const step = Math.min(left, crowdedMs);
    const mine = gen;
    wait(() => { if (mine !== gen) return; if (left - step > 0 && !line.length) hold(left - step); else next(); }, step);
  };
  const next = () => {
    gen += 1;
    current = line.shift() || null;
    show(current ? current.text : '');
    if (current) hold(current.ms);
  };
  return {
    // urgent: 지금 바로(앞 알림을 밀어낸다). 막힌 수의 경고처럼 그 순간에 보여야 하는 것(2026-11-26 — 아차 알림이
    // 「지난 판을 이어서 둡니다」 뒤에 줄을 서서 막힌 순간에 보이지 않았다).
    say(text, ms = 2400, urgent = false) {
      if (current?.text === text || line.some((n) => n.text === text)) return;
      if (urgent) { line.unshift({ text, ms }); next(); return; }
      line.push({ text, ms });
      if (line.length > max) line.shift();
      if (!current) next();
    },
    waiting: () => line.length
  };
}
