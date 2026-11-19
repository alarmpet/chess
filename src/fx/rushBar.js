// 왕관 러시의 시계 · 점수 · 결과 (src/rules/crownRush.js 의 화면). 늦게 받는 묶음이라 여기서 DOM 과 CSS 를 만든다.
// 위쪽 가운데 알약 하나: 남은 초 · 왕관 수 · 줄어드는 띠. 틀리면 「−3초」가 번쩍. 끝나면 가운데에 결과 카드.

const CSS = `
#rush-bar { position: fixed; z-index: 44; left: 50%; top: 78px; transform: translateX(-50%); display: none; align-items: center; gap: 12px; padding: 8px 16px 12px;
  border-radius: 18px; background: rgba(20, 30, 44, 0.9); color: #fff8e7; font-weight: 900; box-shadow: 0 6px 18px rgba(0, 0, 0, 0.35); pointer-events: none; white-space: nowrap; }
#rush-bar.on { display: flex; }
#rush-bar .rb-time { font-size: 26px; min-width: 2.2em; text-align: right; font-variant-numeric: tabular-nums; color: #ffe27a; }
#rush-bar.low .rb-time { color: #ff7a6b; animation: rb-pulse 0.5s ease-in-out infinite; }
#rush-bar .rb-score { font-size: 22px; }
#rush-bar .rb-hint { font-size: 12px; font-weight: 700; opacity: 0.85; max-width: 11em; white-space: normal; line-height: 1.25; }
#rush-bar .rb-track { position: absolute; left: 12px; right: 12px; bottom: 5px; height: 4px; border-radius: 2px; background: rgba(255, 255, 255, 0.18); overflow: hidden; }
#rush-bar .rb-fill { height: 100%; width: 100%; background: linear-gradient(90deg, #ffd24a, #ff9d3c); transform-origin: left center; }
#rush-bar .rb-pen { position: absolute; right: -8px; top: -14px; font-size: 18px; color: #ff7a6b; opacity: 0; }
#rush-bar .rb-pen.go { animation: rb-pen 0.8s ease-out both; }
#rush-bar .rb-plus { position: absolute; left: 50%; top: -16px; font-size: 20px; color: #ffe27a; opacity: 0; }
#rush-bar .rb-plus.go { animation: rb-pen 0.6s ease-out both; }
#rush-result { position: fixed; z-index: 46; inset: 0; display: none; align-items: center; justify-content: center; background: rgba(6, 10, 26, 0.55); }
#rush-result.on { display: flex; }
#rush-result .rr-card { width: min(360px, calc(100vw - 40px)); padding: 22px 20px 18px; border-radius: 22px; text-align: center; background: #fff8e4; color: #5a2d0c; border: 3px solid #ffcf5a;
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.45); animation: rb-in 0.35s cubic-bezier(0.2, 1.5, 0.4, 1) both; }
#rush-result .rr-top { font-size: 13px; font-weight: 800; letter-spacing: 0.2em; opacity: 0.7; }
#rush-result .rr-score { font-size: 54px; font-weight: 900; line-height: 1.1; margin: 4px 0; }
#rush-result .rr-best { font-size: 15px; font-weight: 800; }
#rush-result .rr-best.new { color: #d9541e; }
#rush-result .rr-note { font-size: 13px; font-weight: 600; opacity: 0.8; margin-top: 4px; }
#rush-result .rr-actions { display: flex; gap: 8px; justify-content: center; margin-top: 14px; }
#rush-result button { font: inherit; font-weight: 900; border: none; border-radius: 999px; padding: 9px 18px; cursor: pointer; background: #ffd27a; color: #5a2d0c; }
#rush-result button.secondary { background: rgba(90, 45, 12, 0.1); }
@keyframes rb-pulse { 50% { transform: scale(1.12); } }
@keyframes rb-pen { 0% { opacity: 0; transform: translateY(8px); } 20% { opacity: 1; } 100% { opacity: 0; transform: translateY(-14px); } }
@keyframes rb-in { from { transform: scale(0.7); opacity: 0; } to { transform: scale(1); opacity: 1; } }
@media (max-width: 520px) { #rush-bar { top: 104px; } #rush-bar .rb-hint { display: none; } }
@media (prefers-reduced-motion: reduce) { #rush-bar.low .rb-time, #rush-result .rr-card { animation: none; } }
`;

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };

export function createRushBar({ onAgain, onClose }) {
  const style = el('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  const bar = el('div');
  bar.id = 'rush-bar';
  bar.setAttribute('role', 'timer');
  const time = el('span', 'rb-time', '60');
  const score = el('span', 'rb-score', '👑 0');
  const hint = el('span', 'rb-hint', '한 수로 왕관을 완성하세요');
  const track = el('div', 'rb-track');
  const fill = el('div', 'rb-fill');
  track.appendChild(fill);
  const pen = el('span', 'rb-pen');
  const plus = el('span', 'rb-plus', '+1');
  bar.append(time, score, hint, track, pen, plus);

  const result = el('div');
  result.id = 'rush-result';
  result.setAttribute('role', 'dialog');
  const card = el('div', 'rr-card');
  const top = el('div', 'rr-top', '왕관 러시 끝!');
  const big = el('div', 'rr-score');
  const best = el('div', 'rr-best');
  const note = el('div', 'rr-note');
  const actions = el('div', 'rr-actions');
  const again = el('button', '', '한 번 더');
  const close = el('button', 'secondary', '닫기');
  again.type = close.type = 'button';
  again.id = 'rush-again';
  close.id = 'rush-close';
  again.addEventListener('click', () => onAgain());
  close.addEventListener('click', () => onClose());
  actions.append(again, close);
  card.append(top, big, best, note, actions);
  result.appendChild(card);
  document.body.append(bar, result);

  let shownSec = -1;
  let shownScore = -1;
  const flash = (node, text) => { if (text != null) node.textContent = text; node.classList.remove('go'); void node.offsetWidth; node.classList.add('go'); };

  return {
    show(total) {
      shownSec = -1; shownScore = -1;
      result.classList.remove('on');
      bar.classList.add('on');
      bar.classList.remove('low');
      this.update(total, total, 0);
    },
    /** 프레임마다 불러도 된다 — 보이는 숫자가 바뀔 때만 DOM 을 건드린다(띠는 변형만). */
    update(left, total, points) {
      const sec = Math.ceil(left);
      if (sec !== shownSec) { shownSec = sec; time.textContent = String(sec); bar.classList.toggle('low', sec <= 10); }
      if (points !== shownScore) { shownScore = points; score.textContent = `👑 ${points}`; }
      fill.style.transform = `scaleX(${Math.max(0, Math.min(1, left / total)).toFixed(3)})`;
    },
    solved() { flash(plus); },
    penalty(seconds) { flash(pen, `−${seconds}초`); },
    finish({ score: points, best: bestScore, fresh, wrong }) {
      bar.classList.remove('on');
      big.textContent = `👑 ${points}`;
      best.textContent = fresh ? `새 최고 기록! (전 기록 ${bestScore.prev})` : `최고 기록 ${bestScore.now}`;
      best.classList.toggle('new', Boolean(fresh));
      note.textContent = wrong > 0 ? `틀린 수 ${wrong}번 · 한 번에 3초씩 깎였어요` : '틀린 수 없이 끝냈어요!';
      result.classList.add('on');
      try { again.focus({ preventScroll: true }); } catch (e) { /* */ }
    },
    hide() { bar.classList.remove('on'); result.classList.remove('on'); },
    state: () => ({ on: bar.classList.contains('on'), result: result.classList.contains('on'), time: time.textContent, score: score.textContent, low: bar.classList.contains('low'),
      big: big.textContent, best: best.textContent, note: note.textContent, rect: (() => { const r = bar.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; })() })
  };
}
