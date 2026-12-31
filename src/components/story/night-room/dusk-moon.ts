import { clamp, windowMoon } from "./dusk-path";
import { paint, randomSequence } from "./textures";

export const haloExtent = 380;

const seas = [
  [-14, -5, 11, 15, 0.22],
  [-6, -15, 11, 6, 0.2],
  [5, -17, 8, 6, 0.16],
  [16, -11, 9, 7, 0.14],
  [-9, 9, 7, 5, 0.14],
  [7, 11, 11, 7, 0.2],
  [13, 20, 5, 3, 0.15],
  [-1, 19, 5, 5, 0.12],
] as const;

function smooth(value: number) {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
}

export function duskMoonTexture() {
  const radius = windowMoon.radius;
  return paint(haloExtent * 2, haloExtent * 2, (ctx) => {
    const size = ctx.canvas.width;
    const data = ctx.createImageData(size, size);
    const noise = randomSequence(723);
    for (let j = 0; j < size; j++) {
      const y = j + 0.5 - haloExtent;
      for (let i = 0; i < size; i++) {
        const x = i + 0.5 - haloExtent;
        const distance = Math.hypot(x, y);
        if (distance >= haloExtent) continue;
        const index = (j * size + i) * 4;
        const grain = noise() - 0.5;
        const core = 0.32 / (1 + (distance / 43) ** 4);
        const haze = 0.126 * Math.exp(-((distance / 88) ** 2));
        const tail = 0.073 * Math.exp(-((distance / 155) ** 2));
        const edge = 1 - smooth((distance - 208) / (haloExtent - 208));
        const halo = (core + haze + tail) * edge;
        const disk = smooth(radius + 0.85 - distance);
        const opacity = disk + halo * (1 - disk);
        if (opacity <= 0) continue;
        data.data[index + 3] = Math.round((opacity + grain * Math.min(edge, opacity * 6) / 255) * 255);
        if (!disk) {
          data.data[index] = 195;
          data.data[index + 1] = 220;
          data.data[index + 2] = 245;
          continue;
        }

        const warpX = x + 1.3 * Math.sin(y * 0.36) + 0.8 * Math.sin(x * 0.72 + y * 0.42);
        const warpY = y + 1.5 * Math.sin(x * 0.29) + 0.8 * Math.cos(y * 0.63);
        let maria = 0;
        for (const [cx, cy, rx, ry, depth] of seas) {
          const basin = Math.hypot((warpX - cx) / rx, (warpY - cy) / ry);
          maria = Math.max(maria, depth * (1 - smooth((basin - 0.52) / 0.65)));
        }
        const limb = 0.088 * smooth((distance / radius - 0.73) / 0.27);
        const relief = 0.013 * Math.sin(x * 0.73 + y * 0.41) * Math.cos(y * 0.65 - x * 0.27);
        const albedo = 1 - maria * 0.8 - limb + relief + grain * 0.018;
        const surface = disk / opacity;
        data.data[index] = 195 * (1 - surface) + 255 * albedo * surface;
        data.data[index + 1] = 220 * (1 - surface) + 241 * albedo * surface;
        data.data[index + 2] = 245 * (1 - surface) + 216 * albedo * surface;
      }
    }
    ctx.putImageData(data, 0, 0);
  });
}
