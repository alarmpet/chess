// 한 판이 가져온 것 한 줄(LoopStrip 에서 뗌, 12-07 ME-1): App 이 이것 하나 때문에 LoopStrip 전체를 첫 화면에 실었다.
/** Everything one finished game brought: its own acorns and hearts plus what the buildings made. */
export const gainText = (/** @type {any} */ summary) => {
  const h = summary.harvest || {};
  const coins = summary.coins + (h.coins || 0);
  const hearts = summary.hearts + (h.hearts || 0);
  return [`🌰 +${coins}`, h.grain && `🌾 +${h.grain}${summary.dew ? '💧' : ''}`, h.bread && `🥖 +${h.bread}`, `💗 +${hearts}`].filter(Boolean).join(' · ');
};
