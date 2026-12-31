export interface ClockShot {
  progress: number;
  width: number;
  height: number;
  dpr: number;
  dark: boolean;
}

export const clockTurn = 0.82;
export const clockExit = 2.82;
export const clockDuration = 4.06;
export const clockHandoff = 3.81 / clockDuration;
export const letterAirEnd = 0.18;

export function between(value: number, start: number, end: number) {
  return Math.max(0, Math.min(1, (value - start) / (end - start)));
}

export function smooth(value: number, start: number, end: number) {
  const t = between(value, start, end);
  return t * t * (3 - 2 * t);
}

export function mix(from: number, to: number, progress: number) {
  return from + (to - from) * progress;
}

export const clockSky = {
  light: ["#ddacc2", "#f3b8b4", "#ffd4ad"],
  dark: ["#1d294d", "#393852", "#714953"],
} as const;
