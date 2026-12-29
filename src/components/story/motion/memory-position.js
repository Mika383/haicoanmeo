const rounding = 1;

/** @param {number} elapsed @param {{intro: number, turnStart: number}} travel */
export function isFlatMemoryPosition(elapsed, travel) {
  return elapsed >= travel.intro - rounding && elapsed <= travel.turnStart + rounding;
}

/** @param {number} start @param {{intro: number, slide: number, turnStart: number}} travel @param {number} ratio */
export function flatMemoryScroll(start, travel, ratio) {
  const first = Math.ceil(start + travel.intro + rounding);
  const last = Math.floor(start + travel.turnStart - rounding);
  return Math.max(first, Math.min(last, Math.round(start + travel.intro + travel.slide * ratio)));
}

/** @param {number} cardLeft @param {number} trackLeft @param {number} viewportLeft @param {number} beforeLeft @param {number} distance */
export function anchoredMemoryOffset(cardLeft, trackLeft, viewportLeft, beforeLeft, distance) {
  return Math.max(0, Math.min(distance, viewportLeft + cardLeft - trackLeft - beforeLeft));
}
