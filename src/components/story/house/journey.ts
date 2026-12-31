import { scrollPlateau } from "../motion/rest-stops";
import { welcomeStop } from "../opening-scene/path";
import type { HouseAct } from "./acts";

export type JourneyGeometry = {
  openingStart: number; openingEnd: number; openingHeight: number;
  letterStart: number; letterEnd: number; clockStart: number; clockEnd: number;
  duskEnd: number; roomStart: number; roomEnd: number; albumEnd: number;
  turnStart: number; turnEnd: number; closeStart: number; closeEnd: number;
  bookHeight: number; spreads: number;
};
export const openingRange = (height: number) => scrollPlateau(Math.ceil(Math.max(1740, height * 2.12) + height * .55), welcomeStop, Math.round(height * .9));
export function journeyRestStops(g: JourneyGeometry) {
  const h = (g.letterEnd - g.letterStart) / letterScreens;
  return [g.openingStart + openingRange(g.openingHeight).start,
    g.letterStart + letterOffset(.735) * h, g.letterStart + letterOffset(.90) * h,
    g.clockStart + (g.clockEnd - g.clockStart) * 1.6 / 2.5,
    spreadAnchor(g.spreads - 1, g)].filter(Number.isFinite);
}
export const readScreens = .55;
export const flipScreens = .60;
const spreadScreens = readScreens + flipScreens;
export const albumTravel = (height: number, spreads: number) => height * (readScreens + (spreads - 1) * spreadScreens);
export const spreadAnchor = (spread: number, g: JourneyGeometry) => g.albumEnd + (spread * spreadScreens + .04) * g.bookHeight;
export const smooth = (value: number) => value * value * (3 - 2 * value);
export const unit = (value: number) => Number.isNaN(value) ? 0 : Math.max(0, Math.min(1, value));
const portion = (y: number, start: number, end: number) => unit((y - start) / Math.max(1, end - start));
// Preserve the original fold distances; insert two .9-screen reading rests.
export const letterScreens = 7.25;
const letterTravel = 5.45;
const letterStops = [.735, .90];
function letterAt(y: number, g: JourneyGeometry) {
  let screen = portion(y, g.letterStart, g.letterEnd) * letterScreens;
  for (const stop of letterStops) {
    const start = stop / .955 * letterTravel;
    if (screen <= start) break;
    const rest = Math.min(.9, screen - start);
    screen -= rest;
    // Subsequent stops are expressed in the remaining original travel.
    if (rest < .9) break;
  }
  return .955 * unit(screen / letterTravel);
}
function letterOffset(progress: number) {
  return progress / .955 * letterTravel + .9 * letterStops.filter(stop => stop < progress).length;
}

/** Half-open intervals share measured edges, including the two flat paper handoffs. */
export function journeyAt(y: number, g: JourneyGeometry) {
  const elapsed = Math.max(0, (y - g.albumEnd) / g.bookHeight) || 0;
  const spread = Math.max(0, Math.min(g.spreads - 1, Math.floor(elapsed / spreadScreens)));
  const turn = spread < g.spreads - 1 ? unit((elapsed - spread * spreadScreens - readScreens) / flipScreens) : 0;
  const close = portion(y, g.closeStart, g.closeEnd);
  const unfold = portion(y, g.roomEnd, g.albumEnd);
  let act: HouseAct = "letter", progress = 0;
  if (y < g.letterStart) { act = "opening"; progress = openingRange(g.openingHeight).progress(y - g.openingStart); }
  else if (y < g.letterEnd) progress = letterAt(y, g);
  else if (y < g.clockStart) progress = .955 + .045 * portion(y, g.letterEnd, g.clockStart);
  else if (y < g.clockEnd) { act = "clock"; progress = portion(y, g.clockStart, g.clockStart + (g.clockEnd - g.clockStart) * 1.6 / 2.5); }
  else if (y < g.duskEnd) { act = "night"; progress = -1 + portion(y, g.clockEnd, g.duskEnd); }
  else if (y < g.roomEnd) { act = "night"; progress = portion(y, g.roomStart, g.roomEnd); }
  else if (close < .28) { act = turn > 0 ? "curl" : "desk"; progress = turn > 0 ? turn : close > 0 ? 1 - close / .28 : unfold; }
  else { act = "closing"; progress = close; }
  const letter = act === "letter" ? progress : 1;
  const clock = act === "opening" || act === "letter" ? 0 : act === "clock" ? progress : 1;
  const dusk = act === "night" ? Math.min(0, progress) : -1;
  return {
    act, progress, letter, clock, dusk, unfold, spread, turn, close,
    album: portion(y, g.roomStart, g.albumEnd),
    memoriesFlat: y >= g.albumEnd && y < g.closeStart && turn === 0,
    endingFlat: spread === g.spreads - 1 && y >= g.albumEnd && y < g.closeStart,
    thanksFlat: close >= .9,
    letterVisible: y >= g.letterStart && y < g.clockStart,
    counterVisible: y >= g.clockStart && y < g.duskEnd,
    duskVisible: y >= g.clockEnd && y < g.duskEnd,
    visible: y >= g.openingStart,
    next: (act === "opening" ? "letter" : act === "letter" ? "clock" : act === "clock" ? "night" : act === "night" ? "desk" : "closing") as HouseAct,
  };
}

export function journeyAnchor(id: string, g: JourneyGeometry) {
  if (id === "welcome") return g.openingStart;
  if (id === "about-us") return g.letterStart;
  if (id === "introductions") return g.letterStart + (g.letterEnd - g.letterStart) * (letterOffset(.735) + .1) / letterScreens;
  if (id === "hai") return g.letterStart + (g.letterEnd - g.letterStart) * (letterOffset(.90) + .1) / letterScreens;
  if (id === "counter") return g.clockEnd - 1;
  if (id === "timeline" || id === "memories") return spreadAnchor(0, g);
  if (id === "ending") return spreadAnchor(g.spreads - 1, g);
  if (id === "thanks") return g.closeStart + (g.closeEnd - g.closeStart) * .96;
}
