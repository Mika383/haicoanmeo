import { paint, randomSequence } from "../night-room/textures";

export function dawnForest() {
  const width = 1536;
  const height = 1070;
  return paint(width, height, (ctx) => {
    const random = randomSequence(2011);
    const levels = [
      [638, 24, 7, 12, "#bfb7ad", "#d6cbb8"],
      [680, 32, 8, 24, "#a4a99c", "#c8c6af"],
      [734, 44, 9, 42, "#889587", "#bbc0a5"],
      [824, 36, 13, 75, "#687e70", "#a9b29a"],
      [941, 52, 24, 124, "#496656", "#85967b"],
      [1055, 31, 42, 176, "#2d4b3f", "#60745d"],
    ] as const;
    for (const [index, [base, wave, spacing, stature, ink, rim]] of levels.entries()) {
      const ridge = (x: number) => base + wave * Math.sin(x * (.004 + index * .00057) + index * 1.77)
        + wave * .51 * Math.cos(x * .009 + index * 2) + 2 * Math.sin(x * .10);
      ctx.beginPath();
      ctx.moveTo(-8, height);
      for (let x = -8; x <= width + 8; x += 2) ctx.lineTo(x, ridge(x));
      ctx.lineTo(width + 8, height);
      ctx.closePath();
      ctx.fillStyle = ink;
      ctx.fill();
      for (let row = 0; row < 2; row++) {
        for (let x = -60; x < width + 50; x += spacing * (.55 + random())) {
          const tall = stature * (.52 + random() * .78);
          const bottom = ridge(x) + tall * (.33 + random() * .5) + row * stature * .35;
          const top = bottom - tall;
          const reach = tall * (.12 + random() * .12);
          const lean = (random() - .6) * reach * .47;
          const sunlight = ctx.createLinearGradient(x - reach, top, x + reach, top + tall * .75);
          sunlight.addColorStop(0, rim);
          sunlight.addColorStop(.32, ink);
          sunlight.addColorStop(1, ink);
          ctx.fillStyle = sunlight;
          ctx.beginPath();
          ctx.moveTo(x + lean, top);
          const tiers = index >= 3 ? 25 : 11;
          for (const side of [1, -1]) {
            for (let n = 1; n <= tiers; n++) {
              const t = (side === 1 ? n : tiers + 1 - n) / (tiers + 1);
              const center = x + lean * (1 - t);
              const bough = reach * Math.sin(Math.PI * t * .79) * (.63 + random() * .53);
              ctx.lineTo(center + side * bough, top + tall * (t - random() * .04));
              ctx.lineTo(center + side * bough * .48, top + tall * (t + .012));
            }
          }
          ctx.closePath();
          ctx.fill();
        }
      }
      for (let n = 0; n < 9; n++) {
        const x = (n + random()) * width / 8;
        const y = base + 36 + random() * 57;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(180 + random() * 250, 13 + random() * 25);
        const fog = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        fog.addColorStop(0, index < 3 ? "#fff4ddd0" : "#f2ecd9af");
        fog.addColorStop(.52, "#f7edd555");
        fog.addColorStop(1, "#f7edd500");
        ctx.fillStyle = fog;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
      }
    }
  });
}
