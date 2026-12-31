import { randomSequence } from "../night-room/textures";

export const samplePrints = ["fog", "lake", "path"] as const;
type Print = (typeof samplePrints)[number];

const palette = {
  fog: { upper: "#a0a4a0", lower: "#e7cdb0", range: ["#a19e90", "#858a7b", "#6c796b", "#475d51"], seed: 355 },
  lake: { upper: "#8f8494", lower: "#eab898", range: ["#ad8e94", "#8f797e", "#776d6a", "#4c5554"], seed: 751 },
  path: { upper: "#899497", lower: "#dfc8a0", range: ["#9b9f92", "#738279", "#5c6d62", "#35493f"], seed: 912 },
} as const;

/** Draw the three fictional film scans used by the prototype. */
export function drawSamplePrint(ctx: CanvasRenderingContext2D, kind: Print) {
  const { width, height } = ctx.canvas;
  const spec = palette[kind];
  const rand = randomSequence(spec.seed);
  const sky = ctx.createLinearGradient(0, 0, 0, height * 0.68);
  sky.addColorStop(0, spec.upper);
  sky.addColorStop(1, spec.lower);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  for (let cloud = 0; cloud < 160; cloud++) {
    const x = rand() * width;
    const y = height * (0.16 + rand() ** 1.9 * 0.48);
    const radius = width * (0.036 + rand() * 0.17);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.06 + rand() * 0.15);
    const haze = ctx.createRadialGradient(0, 0, 1, 0, 0, radius);
    haze.addColorStop(0, cloud % 3 ? "#f4d6b921" : "#75698018");
    haze.addColorStop(1, "#d5baa200");
    ctx.fillStyle = haze;
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    ctx.restore();
  }
  const reference = height * (kind === "lake" ? 0.54 : 0.61);

  function ridge(x: number, layer: number) {
    const p = x / width;
    const scale = height * (0.14 + layer * 0.036);
    return reference + layer * height * 0.048 + scale * (
      Math.sin(p * (7 + layer * 0.9) + layer * 1.58) * 0.43
      + Math.sin(p * 18 + layer) * 0.18
      + Math.sin(p * 39 + layer) * 0.071
      + Math.sin(p * 91 - layer) * 0.026
      + Math.sin(p * 203 + layer * 7) * 0.012
      + Math.sin(p * 349 - layer * 3) * 0.006
    );
  }

  function spruce(x: number, y: number, size: number, color: string) {
    const lean = (rand() - 0.5) * size * 0.12;
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.7 + rand() * 0.3;
    ctx.beginPath();
    ctx.moveTo(x - size * 0.013, y + size * 0.08);
    ctx.lineTo(x + lean, y - size);
    ctx.lineTo(x + size * 0.012, y + size * 0.08);
    ctx.fill();
    const tiers = Math.ceil(8 + size / 15);
    for (let i = 0; i < tiers; i++) {
      const s = (i + 1) / tiers;
      const flare = size * (0.04 + s * (0.12 + rand() * 0.16));
      const h = y - size + s * size * 0.89;
      const c = x + lean * (1 - s);
      ctx.beginPath();
      ctx.moveTo(c, h - size * (0.10 + rand() * 0.14));
      ctx.lineTo(c - flare * (0.71 + rand() * 0.27), h + size * 0.06);
      ctx.lineTo(c - flare * 0.40, h + size * (0.01 + rand() * 0.08));
      ctx.lineTo(c - flare * 0.12, h + size * 0.08);
      ctx.lineTo(c + flare * 0.24, h + size * 0.04);
      ctx.lineTo(c + flare, h + size * (0.01 + rand() * 0.12));
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  for (let layer = 0; layer < 4; layer++) {
    ctx.fillStyle = spec.range[layer];
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width + 2; x += 2) ctx.lineTo(x, ridge(x, layer));
    ctx.lineTo(width, height);
    ctx.fill();
    ctx.save();
    ctx.clip();
    // Small light and dark pockets break up the even tone on each slope.
    for (let i = 0; i < 900; i++) {
      const x = rand() * width;
      const y = ridge(x, layer) + rand() ** 1.8 * height * 0.27;
      const size = (0.5 + rand() ** 3 * 10) * width / 600;
      ctx.fillStyle = i % 3 ? "#dac39f18" : "#112b2c23";
      ctx.beginPath();
      ctx.ellipse(x, y, size * 1.55, size * 0.54, -0.55 + rand() * 0.46, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    for (let i = 0; i < 560; i++) {
      const x = rand() * width;
      const y = ridge(x, layer) + rand() ** 1.8 * height * 0.04;
      const size = (0.45 + rand() ** 3 * (layer + 1) * 4.8) * height / 430;
      spruce(x, y, size, i % 7 === 0 ? spec.range[Math.max(0, layer - 1)] : spec.range[layer]);
    }
    const air = ctx.createLinearGradient(0, height * 0.42, 0, height);
    air.addColorStop(0, "#e8d3af00");
    air.addColorStop(0.38, layer < 3 ? "#e8d3af39" : "#e8d3af17");
    air.addColorStop(0.72, "#e8d3af00");
    ctx.fillStyle = air;
    ctx.fillRect(0, height * 0.42, width, height * 0.58);
  }

  if (kind === "lake") {
    const reflection = new OffscreenCanvas(width, height);
    const mirror = reflection.getContext("2d");
    if (mirror) {
      const shore = height * 0.724;
      mirror.translate(0, shore * 1.67);
      mirror.scale(1, -0.67);
      mirror.drawImage(ctx.canvas, 0, 0);
      mirror.resetTransform();
      mirror.globalCompositeOperation = "destination-in";
      const falloff = mirror.createLinearGradient(0, shore, 0, height);
      falloff.addColorStop(0, "#ffffffdc");
      falloff.addColorStop(1, "#ffffff00");
      mirror.fillStyle = falloff;
      mirror.fillRect(0, 0, width, height);
    }
    const water = ctx.createLinearGradient(0, height * 0.715, 0, height);
    water.addColorStop(0, "#9c8582");
    water.addColorStop(0.47, "#a4988f");
    water.addColorStop(1, "#6c7776");
    ctx.fillStyle = water;
    ctx.beginPath();
    ctx.moveTo(width, height * 0.706);
    ctx.bezierCurveTo(width * 0.72, height * 0.699, width * 0.45, height * 0.744, width * 0.34, height * 0.733);
    ctx.bezierCurveTo(width * 0.20, height * 0.739, width * 0.14, height * 0.79, 0, height * 0.811);
    ctx.lineTo(0, height);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.globalAlpha = .55;
    ctx.filter = "blur(1.8px)";
    ctx.drawImage(reflection, 0, 0);
    ctx.filter = "none";
    ctx.globalAlpha = 1;
    for (let i = 0; i < 1600; i++) {
      const x = rand() * width;
      const y = height * (0.71 + rand() * 0.29);
      const light = Math.exp(-17 * (x / width - 0.58) ** 2);
      ctx.fillStyle = i % 2 ? `rgba(251,206,165,${light * rand() * 0.34})` : "#353e4626";
      ctx.fillRect(x, y, 0.7 + rand() * (y / height - 0.69) * 92, 0.35 + rand() * 1.25);
    }
    ctx.restore();
  }

  if (kind === "path") {
    ctx.fillStyle = "#9b8c72";
    ctx.beginPath();
    ctx.moveTo(width * 0.51, height * 0.75);
    ctx.bezierCurveTo(width * 0.40, height * 0.83, width * 0.76, height * 0.88, width * 0.64, height);
    ctx.lineTo(width * 0.22, height);
    ctx.bezierCurveTo(width * 0.60, height * 0.90, width * 0.39, height * 0.84, width * 0.51, height * 0.75);
    ctx.fill();
    ctx.save();
    ctx.clip();
    const surface = ctx.createLinearGradient(width * .28, height, width * .72, height * .85);
    surface.addColorStop(0, "#645a443e");
    surface.addColorStop(0.42, "#ebd6a322");
    surface.addColorStop(0.67, "#b6aa852e");
    surface.addColorStop(1, "#4c4b3d53");
    ctx.fillStyle = surface;
    ctx.fillRect(0, height * 0.75, width, height * 0.25);
    for (let i = 0; i < 2100; i++) {
      const y = height * (0.75 + rand() * 0.25);
      ctx.fillStyle = i % 3 ? "#ddd2a742" : "#433c3262";
      ctx.fillRect(rand() * width, y, 0.5 + rand() * 5, 0.5 + rand() * 2);
    }
    ctx.restore();
  }

  for (let i = 0; i < 60; i++) {
    const side = i % 2 ? -1 : 1;
    const edge = rand() ** 1.5 * (kind === "fog" ? 0.39 : 0.22);
    const x = width * (0.5 + side * (0.51 - edge));
    const depth = rand();
    const y = height * (0.78 + depth * 0.28);
    const scale = height * (0.026 + depth ** 2 * (0.12 + rand() * 0.35));
    if (kind === "lake" && side === 1 && x < width * 0.90) continue;
    ctx.filter = depth > 0.78 ? "blur(2.5px)" : depth > 0.56 ? "blur(1px)" : "none";
    spruce(x, y, scale, ["#35493e", "#44584c", "#293d36", "#536052"][i % 4]);
  }
  ctx.filter = "none";

  const scan = new OffscreenCanvas(width, height);
  const copy = scan.getContext("2d");
  if (copy) {
    copy.drawImage(ctx.canvas, 0, 0);
    ctx.filter = "blur(1.12px)";
    ctx.drawImage(scan, 0, 0);
    ctx.filter = "none";
  }

  const flare = ctx.createRadialGradient(width * 0.40, height * 0.26, 0, width * 0.40, height * 0.26, width * 0.59);
  flare.addColorStop(0, kind === "lake" ? "#ffe0c32b" : "#ffecc338");
  flare.addColorStop(1, "#ffe5c400");
  ctx.fillStyle = flare;
  ctx.fillRect(0, 0, width, height);

  const lens = ctx.createRadialGradient(width * 0.5, height * 0.43, width * 0.21, width * 0.5, height * 0.43, width * 0.71);
  lens.addColorStop(0, "#3a292900");
  lens.addColorStop(1, "#261f2a76");
  ctx.fillStyle = lens;
  ctx.fillRect(0, 0, width, height);
  const image = ctx.getImageData(0, 0, width, height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const spot = (rand() - 0.5) * (rand() < 0.017 ? 49 : 24);
      const i = (y * width + x) * 4;
      for (let channel = 0; channel < 3; channel++) image.data[i + channel] += spot + (rand() - 0.5) * 3;
    }
  }
  ctx.putImageData(image, 0, 0);
}
