import type { HouseAct } from "./acts";

export type JourneyGeometry = {
  letterStart: number; letterEnd: number; clockStart: number; clockEnd: number;
  duskEnd: number; roomStart: number; roomEnd: number; albumEnd: number;
};
export const unit = (value: number) => Number.isNaN(value) ? 0 : Math.max(0, Math.min(1, value));
const portion = (y: number, start: number, end: number) => unit((y - start) / Math.max(1, end - start));

/** Half-open intervals share their measured edges; every scroll offset has one owner. */
export function journeyAt(y: number, g: JourneyGeometry) {
  let act: HouseAct = "letter", progress = 0;
  if (y < g.letterEnd) progress = .955 * portion(y, g.letterStart, g.letterEnd);
  else if (y < g.clockStart) progress = .955 + .045 * portion(y, g.letterEnd, g.clockStart);
  else if (y < g.clockEnd) { act = "clock"; progress = portion(y, g.clockStart, g.clockEnd); }
  else if (y < g.duskEnd) { act = "night"; progress = -1 + portion(y, g.clockEnd, g.duskEnd); }
  else { act = "night"; progress = portion(y, g.roomStart, g.roomEnd); }
  const letter = act === "letter" ? progress : 1;
  const clock = act === "letter" ? 0 : act === "clock" ? progress : 1;
  const dusk = act === "night" ? Math.min(0, progress) : -1;
  return {
    act, progress, letter, clock, dusk, album: portion(y, g.roomStart, g.albumEnd),
    letterVisible: y >= g.letterStart && y < g.clockStart,
    counterVisible: y >= g.clockStart && y < g.duskEnd,
    duskVisible: y >= g.clockEnd && y < g.duskEnd,
    visible: y >= g.letterStart,
    next: (act === "letter" ? "clock" : "night") as HouseAct,
  };
}

export function journeyAnchor(id: string, g: JourneyGeometry) {
  if (id === "about-us") return g.letterStart;
  if (id === "introductions") return g.letterStart + (g.letterEnd - g.letterStart) * .735 / .955;
  if (id === "hai") return g.letterStart + (g.letterEnd - g.letterStart) * .90 / .955;
  if (id === "counter") return g.clockEnd - 1;
}
