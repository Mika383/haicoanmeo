export const scrollScreens = 5.45;
export const handoff = 0.32;
export const enterPaper = 0.128;
export const folds = [
  { start: 0.355, end: 0.475 },
  { start: 0.547, end: 0.675 },
  { start: 0.755, end: 0.872 },
] as const;
export const exitStart = 0.955;

export const clamp = (value: number) => Math.min(1, Math.max(0, value));
export const part = (value: number, start: number, end: number) => clamp((value - start) / (end - start));
export const smooth = (value: number) => value * value * (3 - 2 * value);
export const between = (value: number, start: number, end: number) => smooth(part(value, start, end));
export const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;
