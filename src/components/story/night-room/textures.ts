import { pooledTexture } from "../house/texture-pool";
import { CanvasTexture, SRGBColorSpace } from "three";
import { windowMoon, windowStars } from "./dusk-path";

export function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function paint(width: number, height: number, draw: (ctx: OffscreenCanvasRenderingContext2D) => void) {
  const canvas = new OffscreenCanvas(width, height);
  // The textures are read back by stipple and stampTexture. Keep that work off the WebGL GPU queue.
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D unavailable");
  draw(ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function solidTexture(color: string) {
  return paint(1, 1, (ctx) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
  });
}

function stipple(ctx: OffscreenCanvasRenderingContext2D, seed: number, strength: number) {
  const { width, height } = ctx.canvas;
  const dots = ctx.getImageData(0, 0, width, height);
  const rng = randomSequence(seed);
  for (let i = 0; i < dots.data.length; i += 4) {
    const grain = (rng() - 0.5) * strength;
    dots.data[i] += grain;
    dots.data[i + 1] += grain;
    dots.data[i + 2] += grain;
  }
  ctx.putImageData(dots, 0, 0);
}

function makewoodTexture(floor: boolean) {
  return paint(768, 512, (ctx) => {
    const rng = randomSequence(floor ? 31 : 129);
    const rows = floor ? 14 : 5;
    const band = 512 / rows;
    for (let row = 0; row < rows; row++) {
      const top = row * band;
      const tone = (floor ? 145 : 154) + rng() * (floor ? 24 : 13);
      const fade = ctx.createLinearGradient(0, top, 0, top + band);
      fade.addColorStop(0, `rgb(${tone - 9},${tone - 36},${tone - 56})`);
      fade.addColorStop(0.13, `rgb(${tone + 5},${tone - 20},${tone - 38})`);
      fade.addColorStop(1, `rgb(${tone},${tone - 30},${tone - 51})`);
      ctx.fillStyle = fade;
      ctx.fillRect(0, top, 768, band + 1);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, top, 768, band);
      ctx.clip();
      const knot = 110 + rng() * 590;
      const knotY = top + band * (0.28 + rng() * 0.42);
      const knotWidth = 18 + rng() * 18;
      for (let line = 0; line < band * 2.8; line++) {
        const y = top + rng() * band;
        const phase = rng() * Math.PI * 2;
        ctx.strokeStyle = rng() < 0.27 ? "rgba(255,226,191,.13)" : "rgba(58,28,22,.16)";
        ctx.lineWidth = 0.28 + rng() * 0.85;
        ctx.beginPath();
        for (let x = 0; x <= 768; x += 12) {
          const ripple = Math.sin(x / 46 + phase) * 1.7 +
            Math.cos(x / 113 + phase) * 2.9;
          const distance = (y - knotY) / (band * 0.28);
          const swell = Math.sign(distance) * (floor ? 6 : 12) *
            Math.exp(-(((x - knot) / (2.5 * knotWidth)) ** 2) - distance ** 2);
          ctx.lineTo(x, y + ripple + swell);
        }
        ctx.stroke();
      }
      if (row % (floor ? 3 : 2) === 1) {
        for (let ring = 1; ring <= 4; ring++) {
          ctx.strokeStyle = ring === 1 ? "#54322960" : "#61372c33";
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.ellipse(knot, knotY, knotWidth * ring / 4, (floor ? 2.4 : 5.3) * ring / 4, -0.04, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      ctx.restore();
      ctx.fillStyle = floor ? "#63483d" : "#906247";
      ctx.fillRect(0, top, 768, floor ? 1.6 : 0.65);
      if (floor) ctx.fillRect(30 + rng() * 700, top, 1.4, band);
    }
    stipple(ctx, 197, 16);
  });
}

function makefiberTexture(kind: "linen" | "paper" | "plaster" | "edges") {
  return paint(192, 192, (ctx) => {
    ctx.fillStyle = kind === "edges" ? "#e7ddd1" : "#dfd9d5";
    ctx.fillRect(0, 0, 192, 192);
    const rng = randomSequence(35);
    if (kind === "linen" || kind === "edges") {
      for (let y = 0; y < 192; y += kind === "edges" ? 7 : 3) {
        ctx.fillStyle = `rgba(68,39,39,${rng() * 0.23})`;
        ctx.fillRect(0, y, 192, 1);
      }
    }
    if (kind === "linen") {
      for (let x = 0; x < 192; x += 3) {
        ctx.fillStyle = "rgba(255,253,239,.22)";
        ctx.fillRect(x, 0, 1, 192);
      }
    }
    stipple(ctx, 146, kind === "linen" || kind === "edges" ? 25 : 9);
  });
}

export function coverTexture() {
  return paint(384, 512, (ctx) => {
    ctx.fillStyle = "#e5dad4";
    ctx.fillRect(0, 0, 384, 512);
    const rng = randomSequence(51);
    for (let i = 0; i < 8500; i++) {
      ctx.fillStyle = rng() < 0.52 ? "#fff6e528" : "#59494d1c";
      ctx.fillRect(rng() * 384, rng() * 512, 1 + rng() * 2, 0.5 + rng());
    }
    stipple(ctx, 188, 15);
  });
}

function makepaperTexture(leftPage: boolean) {
  return paint(256, 320, (ctx) => {
    const across = ctx.createLinearGradient(leftPage ? 256 : 0, 0, leftPage ? 0 : 256, 0);
    across.addColorStop(0, "#e3d1b8");
    across.addColorStop(0.085, "#f4e6cf");
    across.addColorStop(0.25, "#faf0dd");
    across.addColorStop(0.85, "#faf0dd");
    across.addColorStop(1, "#eee0c9");
    ctx.fillStyle = across;
    ctx.fillRect(0, 0, 256, 320);
    stipple(ctx, 33, 4);
  });
}

export function shadeLightTexture() {
  return paint(96, 128, (ctx) => {
    const glow = ctx.createLinearGradient(0, 0, 0, 128);
    glow.addColorStop(0, "#854928");
    glow.addColorStop(0.39, "#b87849");
    glow.addColorStop(0.74, "#ffd3a1");
    glow.addColorStop(1, "#ffe7bd");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 96, 128);
    stipple(ctx, 53, 10);
  });
}

export function glowTexture() {
  return paint(96, 96, (ctx) => {
    const glow = ctx.createRadialGradient(48, 48, 2, 48, 48, 48);
    glow.addColorStop(0, "#ffc48b77");
    glow.addColorStop(0.36, "#ffbd7949");
    glow.addColorStop(0.68, "#ffb86d16");
    glow.addColorStop(1, "#ffb86d00");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 96, 96);
  });
}

export function stampTexture(image: ImageBitmap) {
  const scale = 512 / Math.max(image.width, image.height);
  let foil = false;
  const texture = paint(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)), (ctx) => {
    const { width, height } = ctx.canvas;
    ctx.drawImage(image, 0, 0, width, height);
    const pixels = ctx.getImageData(0, 0, width, height).data;
    let transparent = 0;
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] < 224) transparent++;
    }
    foil = transparent > width * height * 0.025;
    if (foil) {
      ctx.globalCompositeOperation = "source-in";
      ctx.fillStyle = "#edc9ab";
      ctx.fillRect(0, 0, width, height);
    } else {
      ctx.clearRect(0, 0, width, height);
      ctx.beginPath();
      ctx.roundRect(0, 0, width, height, Math.min(width, height) * 0.095);
      ctx.clip();
      ctx.drawImage(image, 0, 0, width, height);
    }
  });
  return { texture, foil };
}

export function rugTexture() {
  return paint(768, 512, (ctx) => {
    ctx.fillStyle = "#b9847e";
    ctx.fillRect(0, 0, 768, 512);
    ctx.fillStyle = "#d2a5a0";
    ctx.fillRect(25, 25, 718, 462);
    const rings = [11, 19, 28, 41];
    rings.forEach((inset, i) => {
      ctx.beginPath();
      ctx.roundRect(inset, inset, 768 - 2 * inset, 512 - 2 * inset, i * 4);
      ctx.strokeStyle = i % 2 ? "#ae7978" : "#ecd0c1";
      ctx.lineWidth = i === 2 ? 6 : 2;
      ctx.stroke();
    });
    for (let y = 64; y < 480; y += 35) {
      for (let x = 64; x < 730; x += 35) {
        ctx.beginPath();
        ctx.moveTo(x, y - 5);
        ctx.lineTo(x + 4, y);
        ctx.lineTo(x, y + 5);
        ctx.lineTo(x - 4, y);
        ctx.closePath();
        ctx.fillStyle = "#e2beb2";
        ctx.fill();
      }
    }
    const rng = randomSequence(85);
    for (let y = 0; y < 512; y += 2) {
      ctx.fillStyle = `rgba(64,38,34,${rng() * 0.11})`;
      ctx.fillRect(0, y, 768, 1);
    }
    stipple(ctx, 111, 27);
  });
}

export const skyPadding = { x: 288, y: 224 };


export function skyTexture(scale = 1, part: "all" | "sky" | "moon" = "all") {
  const pad = part === "all" ? { x: 0, y: 0 } : skyPadding;
  const { x: mx, y: my, extent } = windowMoon;
  const width = part === "moon" ? 2 * extent : 768 + 2 * pad.x;
  const height = part === "moon" ? 2 * extent : 640 + 2 * pad.y;
  return paint(width * scale, height * scale, (ctx) => {
    ctx.scale(scale, scale);
    if (part === "moon") ctx.translate(extent - mx, extent - my);
    else ctx.translate(pad.x, pad.y);
    ctx.globalAlpha = part === "all" || part === "sky" ? 1 : 0;
    const sky = ctx.createLinearGradient(0, 0, 0, 640);
    sky.addColorStop(0, "#111a38");
    sky.addColorStop(0.7, "#304b70");
    sky.addColorStop(1, "#65556e");
    ctx.fillStyle = sky;
    ctx.fillRect(-pad.x, -pad.y, 768 + 2 * pad.x, 640 + 2 * pad.y);
    const rng = randomSequence(96);
    ctx.globalAlpha = part === "all" || part === "moon" ? 1 : 0;
    const halo = ctx.createRadialGradient(mx, my, 23, mx, my, 180);
    halo.addColorStop(0, part === "moon" ? "#c9dff69a" : "#b7d8ef5b");
    if (part === "moon") halo.addColorStop(0.21, "#bfd6f075");
    halo.addColorStop(1, "#b7d8ef00");
    ctx.fillStyle = halo;
    if (part === "moon") ctx.fillRect(mx - extent, my - extent, extent * 2, extent * 2);
    else ctx.fillRect(300, 0, 400, 350);
    ctx.globalAlpha = part === "all" || part === "sky" ? 1 : 0;
    for (const { x, y, alpha, radius } of windowStars(rng)) {
      const falloff = part === "sky" ? Math.min(1, 0.27 + Math.hypot(x - mx, y - my) / 192) : 1;
      ctx.fillStyle = `rgba(232,238,249,${alpha * falloff})`;
      ctx.beginPath();
      ctx.arc(x, y, radius * (part === "sky" ? 0.64 : 1), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.globalAlpha = part === "all" || part === "moon" ? 1 : 0;
    ctx.arc(mx, my, 35, 0, Math.PI * 2);
    ctx.fillStyle = "#fff0ce";
    ctx.fill();
    ctx.save();
    ctx.clip();
    for (let i = 0; i < 22; i++) {
      ctx.beginPath();
      const cx = mx - 32 + rng() * 64;
      const cy = my - 32 + rng() * 64;
      const rx = 2 + rng() * 11;
      const ry = 2 + rng() * 8;
      const tilt = rng() * 3;
      if (part === "moon") {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(tilt);
        ctx.scale(rx, ry);
        const crater = ctx.createRadialGradient(-0.17, -0.21, 0.02, 0, 0, 1.35);
        crater.addColorStop(0, "#8d80843a");
        crater.addColorStop(0.6, "#a59a9b20");
        crater.addColorStop(1, "#ada0a100");
        ctx.fillStyle = crater;
        ctx.fillRect(-1.35, -1.35, 2.7, 2.7);
        ctx.restore();
      } else {
        ctx.ellipse(cx, cy, rx, ry, tilt, 0, Math.PI * 2);
        ctx.fillStyle = "#afa7ab24";
        ctx.fill();
      }
    }
    ctx.restore();

    ctx.globalAlpha = 1;
    if (part === "all") {
      for (let layer = 0; layer < 2; layer++) {
        ctx.fillStyle = layer === 0 ? "#27354e" : "#171e35";
        for (let i = 0; i < 11; i++) {
          const x = i * 76 + rng() * 38 - 20;
          const y = 590 - rng() * (layer === 0 ? 85 : 160) + 30 * layer;
          const h = 72 + rng() * 66;
          ctx.fillRect(x - 3, y, 7, 640 - y);
          for (let branch = 0; branch < 4; branch++) {
            const at = y - h + branch * h * 0.27;
            const width = 12 + branch * 8;
            ctx.beginPath();
            ctx.moveTo(x, at);
            ctx.quadraticCurveTo(x + width * 0.34, at + 17, x + width, at + 34);
            ctx.quadraticCurveTo(x, at + 29, x - width, at + 38);
            ctx.quadraticCurveTo(x - width * 0.33, at + 16, x, at);
            ctx.fill();
          }
        }
      }
    }
    if (part === "sky") {
      const extra = randomSequence(444);
      for (let i = 0; i < 32; i++) {
        const x = i % 2 ? -extra() * pad.x : 770 + extra() * pad.x;
        const y = extra() * 720 - 150;
        ctx.fillStyle = `rgba(232,238,249,${0.2 + 0.52 * extra()})`;
        ctx.beginPath();
        ctx.arc(x, y, 0.49 + extra() * 1.14, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (part === "all" || part === "sky") stipple(ctx, 107, 5);
  });
}

export function printTexture(variant: number) {
  return paint(240, 300, (ctx) => {
    ctx.fillStyle = "#e9d2bc";
    ctx.fillRect(0, 0, 240, 300);
    ctx.fillStyle = variant ? "#bd8790" : "#c9997f";
    ctx.fillRect(17, 17, 206, 266);
    ctx.fillStyle = "#f4ce9f";
    ctx.beginPath();
    ctx.arc(variant ? 93 : 152, 96, 27, 0, Math.PI * 2);
    ctx.fill();
    for (const [color, offset] of [["#8c687c", 0], ["#776875", 39], ["#4e5c67", 72]] as const) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(17, 167 + offset);
      ctx.bezierCurveTo(91, 111 + offset, 161, 239 - offset * 0.2, 223, 143 + offset);
      ctx.lineTo(223, 283);
      ctx.lineTo(17, 283);
      ctx.fill();
    }
    stipple(ctx, 53, 13);
  });
}

export function contactTexture() {
  return paint(96, 96, (ctx) => {
    const shadow = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
    shadow.addColorStop(0, "#150e17d9");
    shadow.addColorStop(0.26, "#150e1790");
    shadow.addColorStop(0.66, "#150e173b");
    shadow.addColorStop(1, "#150e1700");
    ctx.fillStyle = shadow;
    ctx.fillRect(0, 0, 96, 96);
  });
}

export function woodTexture(floor: boolean) {
  return pooledTexture(`woodTexture/${floor}`, () => makewoodTexture(floor));
}

export function fiberTexture(kind: "linen" | "paper" | "plaster" | "edges") {
  return pooledTexture(`fiberTexture/${kind}`, () => makefiberTexture(kind));
}

export function paperTexture(leftPage: boolean) {
  return pooledTexture(`paperTexture/${leftPage}`, () => makepaperTexture(leftPage));
}
