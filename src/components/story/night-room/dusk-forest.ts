import { paint, randomSequence, skyPadding } from "./textures";
import { windowStars } from "./dusk-path";

type Brush = OffscreenCanvasRenderingContext2D;
type Random = ReturnType<typeof randomSequence>;

function fir(ctx: Brush, x: number, base: number, height: number, width: number,
  ink: string, rim: string, random: Random) {
  const bend = (random() - 0.5) * width * 0.28;
  const top = base - height;
  // Sink the exposed trunk into the next band of mist without shifting the crown.
  const trunkFog = ctx.createLinearGradient(0, base - height * 0.27, 0, base + height * 0.08);
  trunkFog.addColorStop(0, ink);
  trunkFog.addColorStop(0.49, ink + "a8");
  trunkFog.addColorStop(0.83, ink + "23");
  trunkFog.addColorStop(1, ink + "00");
  ctx.fillStyle = trunkFog;
  ctx.beginPath();
  ctx.moveTo(x - width * 0.04, base + height * 0.08);
  ctx.lineTo(x + bend, top);
  ctx.lineTo(x + width * 0.045, base + height * 0.08);
  ctx.fill();

  const crown = (t: number) => Math.pow(t + 0.04, 0.82) * Math.sin((0.12 + 0.78 * t) * Math.PI);
  const foliage = ctx.createLinearGradient(x - width / 2, top, x + width / 2, base);
  foliage.addColorStop(0, rim);
  foliage.addColorStop(0.31, ink);
  foliage.addColorStop(0.75, ink);
  foliage.addColorStop(0.92, ink + "9a");
  foliage.addColorStop(1, ink + "40");
  ctx.fillStyle = foliage;
  ctx.beginPath();
  ctx.moveTo(x + bend, top);
  for (const side of [1, -1]) {
    for (let i = 1; i <= 36; i++) {
      const t = (side > 0 ? i : 37 - i) / 37;
      const tier = 0.47 + 0.25 * Math.cos(i * 2.07) + random() * 0.22;
      const tip = x + bend * (1 - t) + side * width * crown(t) * tier;
      const y = top + height * t * 0.91;
      ctx.lineTo(tip, y - height * random() * 0.019);
      ctx.lineTo(x + (tip - x) * (0.71 + random() * 0.18), y + height * (side > 0 ? 0.017 : -0.012));
    }
  }
  ctx.closePath();
  ctx.fill();

  for (let branch = 0; branch < 18; branch++) {
    const t = (branch + random() * 0.7) / 18;
    const y = top + height * t * 0.90;
    ctx.globalAlpha = 1 - 0.86 * Math.max(0, (t - 0.76) / 0.24) ** 1.6;
    const trunk = x + bend * (1 - t);
    const envelope = crown(t);
    const direction = branch % 2 ? 1 : -1;
    const length = width * envelope * (0.54 + random() * 0.64);
    const endX = trunk + direction * length;
    const endY = y + (random() - 0.38) * height * 0.075;
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(0.7, height * (0.014 + 0.013 * t));
    ctx.beginPath();
    ctx.moveTo(trunk, y + height * 0.03);
    ctx.quadraticCurveTo(trunk + direction * length * 0.53, endY + height * 0.048, endX, endY);
    ctx.stroke();

    for (let tuft = 0; tuft < 6; tuft++) {
      const u = (tuft + random()) / 6;
      const branchX = trunk + direction * length * u;
      const branchY = y * (1 - u) + endY * u + height * (0.03 + u * (1 - u) * 0.068);
      const spread = height * (0.022 + random() * 0.048) * (1.25 - 0.6 * u);
      ctx.fillStyle = random() > 0.91 && direction > 0 ? rim : ink;
      ctx.beginPath();
      ctx.moveTo(branchX - spread * 0.32, branchY + spread * 0.59);
      ctx.lineTo(branchX + direction * spread * 0.66, branchY - spread * (0.55 + random()));
      ctx.lineTo(branchX + direction * spread * 0.49, branchY);
      ctx.lineTo(branchX + direction * spread * 0.91, branchY - spread * 0.36);
      ctx.lineTo(branchX + direction * spread * 0.66, branchY + spread * 0.25);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function haze(ctx: Brush, random: Random, level: number, alpha: number) {
  for (let i = 0; i < 7; i++) {
    ctx.save();
    ctx.translate(-220 + random() * 1240, level + (random() - 0.5) * 46);
    ctx.scale(135 + random() * 220, 12 + random() * 35);
    const fog = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    fog.addColorStop(0, `rgba(134,156,190,${alpha})`);
    fog.addColorStop(0.55, `rgba(124,144,177,${alpha * 0.48})`);
    fog.addColorStop(1, "#7c90b100");
    ctx.fillStyle = fog;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
}

export function duskForestTexture() {
  const { x: padX, y: padY } = skyPadding;
  return paint((768 + 2 * padX) * 1.5, (640 + 2 * padY) * 1.5, (ctx) => {
    ctx.scale(1.5, 1.5);
    ctx.translate(padX, padY);
    const random = randomSequence(2011);
    const anchor = randomSequence(96);
    windowStars(anchor);
    for (let i = 0; i < 22 * 5; i++) anchor();
    const anchors = [0, 1].map(layer => Array.from({ length: 11 }, (_, i) => ({
      x: i * 76 + anchor() * 38 - 20,
      base: 590 - anchor() * (layer === 0 ? 85 : 160) + 30 * layer,
      height: 72 + anchor() * 66,
    })));

    const valley = ctx.createLinearGradient(0, 440, 0, 865);
    valley.addColorStop(0, "#63779000");
    valley.addColorStop(0.32, "#455b776f");
    valley.addColorStop(0.72, "#25334cf5");
    valley.addColorStop(1, "#161e32");
    ctx.fillStyle = valley;
    ctx.fillRect(-padX, 438, 768 + 2 * padX, 420 + padY);

    for (const [level, height, spacing, ink, rim] of [
      [505, 55, 13, "#4f6582", "#5d7390"],
      [572, 105, 22, "#344963", "#485e7b"],
      [654, 144, 32, "#253650", "#374e70"],
      [761, 170, 40, "#1e2b43", "#304661"],
      [876, 228, 47, "#151f34", "#293b55"],
    ] as const) {
      for (let x = -padX - 30; x < 768 + padX + 30; x += spacing) {
        const tall = height * (0.52 + random() * 0.66);
        const base = level + 28 * Math.sin(x * 0.008 + level * 0.015) + 32 * random();
        fir(ctx, x + spacing * random(), base, tall, tall * (0.22 + random() * 0.20), ink, rim, random);
      }
      if (level === 572 || level === 654) {
        const group = level === 572 ? anchors[0] : anchors[1];
        for (const tree of group) {
          // Retain the tree tops and trunks of the approved window artwork.
          const top = tree.base - tree.height;
          const base = tree.base + 43;
          fir(ctx, tree.x, base, base - top, tree.height * 0.40, ink, rim, random);
        }
      }
      haze(ctx, random, level - 10, level < 700 ? 0.18 : 0.13);
    }
  });
}
