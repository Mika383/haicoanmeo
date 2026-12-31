import { duskForestTexture } from "../night-room/dusk-forest";
import { paint, randomSequence } from "../night-room/textures";
import type { OpeningTheme } from "./path";

const width = 1536;
const height = 800;

export const skyOverscan = .08;
export const forestOverscan = .40;
export const backdropHeight = 1 + skyOverscan + forestOverscan;

export function extendOpeningBackdrop(source: ImageBitmap | OffscreenCanvas, dark: boolean) {
  const { width, height } = source;
  const sky = height * skyOverscan;
  const forest = height * forestOverscan;
  const ground = sky + height;
  return paint(width, ground + forest, ctx => {
    ctx.drawImage(source, 0, sky);
    // Continue the fine grain above the original top row without stretching its edge texels.
    ctx.save();
    ctx.translate(0, sky);
    ctx.scale(1, -1);
    ctx.drawImage(source, 0, 0, width, sky, 0, 0, width, sky);
    ctx.restore();

    const depth = forest;
    const slope = new OffscreenCanvas(width, Math.ceil(depth));
    const brush = slope.getContext("2d");
    if (!brush) throw new Error("Opening forest canvas unavailable");
    const random = randomSequence(6208);
    const groundTint = brush.createLinearGradient(0, 0, 0, depth);
    const colors = dark ? ["#23334a", "#27384e", "#182936"] : ["#566859", "#596e59", "#3b5141"];
    colors.forEach((color, index) => groundTint.addColorStop(index / 2, color));
    brush.fillStyle = groundTint;
    brush.fillRect(0, 0, width, depth);

    // Broad overlapping crowns, viewed down the slope. Their short axes follow
    // the hillside; irregular branch whorls keep the canopy from reading as rain.
    // Rasterize branch whorls once. Reusing twelve crowns avoids thousands of
    // gradients/path fills during the worker's first warm-up while scrolling.
    const crowns=Array.from({length:12},()=>{
      const canvas=new OffscreenCanvas(128,64);
      const brush=canvas.getContext("2d");
      if(!brush) throw new Error("Opening crown canvas unavailable");
      const x=64, base=40, radius=45, tall=radius*(.16+random()*.09);
      const shade = brush.createRadialGradient(x-radius*.32,base-tall*.32,0,x,base,radius);
      shade.addColorStop(0, dark ? "#506271" : "#8d9c76");
      shade.addColorStop(.32, dark ? "#3e5362" : "#708262");
      shade.addColorStop(.72, dark ? "#273e4b" : "#415c46");
      shade.addColorStop(1, dark ? "#162934" : "#263e32");
      brush.fillStyle = shade;
      brush.beginPath();
      for (let branch = 0; branch < 26; branch++) {
        const angle = branch / 26 * Math.PI * 2;
        const reach = radius * (branch%2 ? .68 + random()*.16 : .91 + random()*.16);
        const px = x + Math.cos(angle)*reach;
        const py = base + Math.sin(angle)*reach*.14;
        if (branch === 0) brush.moveTo(px,py); else brush.lineTo(px,py);
      }
      brush.closePath();
      brush.fill();
      // Smaller nested whorls climb toward the lit leader, breaking up flat discs.
      for (let tier = 0; tier < 3; tier++) {
        const r = radius*(.67-tier*.18);
        const cy = base-tall*(.18+tier*.21);
        brush.fillStyle = dark ? ["#3c5260","#4a606d","#556c78"][tier] : ["#617a58","#7b9069","#8d9f72"][tier];
        brush.beginPath();
        for (let branch=0;branch<14;branch++) {
          const angle=branch/14*Math.PI*2;
          const reach=r*(branch%2?.48+random()*.20:.83+random()*.17);
          const px=x-radius*.08*tier+Math.cos(angle)*reach;
          const py=cy+Math.sin(angle)*reach*.14;
          if(branch===0) brush.moveTo(px,py); else brush.lineTo(px,py);
        }
        brush.closePath(); brush.fill();
      }
      return canvas;
    });
    for (let row = 0; row < 65; row++) {
      const step = depth / 62;
      for (let x = -32; x < width + 40; x += 8 + random() * 10) {
        const base = row * step + Math.sin(x * .009 + row * .37) * 7 + random() * step;
        const radius = (20 + random() * 20) * (.82 + row * .006);
        const crown=crowns[Math.floor(random()*crowns.length)];
        const scale=radius/45;
        brush.drawImage(crown,x-64*scale,base-40*scale,128*scale,64*scale);
      }
      // Mist lies between overlapping stands rather than on a flat ground wash.
      if (row%6 === 4) {
        brush.save();
        brush.translate(width*(.2+random()*.6),row*step);
        brush.scale(width*.70,depth*.035);
        const haze=brush.createRadialGradient(0,0,0,0,0,1);
        haze.addColorStop(0,dark?"#9caec34b":"#eeead58a");
        haze.addColorStop(1,dark?"#9caec300":"#eeead500");
        brush.fillStyle=haze; brush.fillRect(-1,-1,2,2);
        brush.restore();
      }
    }

    // Carry the existing forest's base into the first few metres of the slope.
    const blendRows = Math.round(forest * .075);
    ctx.save();
    ctx.translate(0, ground);
    ctx.scale(1, -1);
    ctx.drawImage(source, 0, height - 5, width, 5,
      0, -blendRows, width, blendRows);
    ctx.restore();
    const fade = brush.createLinearGradient(0, 0, 0, blendRows);
    fade.addColorStop(0, "#0000");
    fade.addColorStop(1, "#000");
    brush.globalCompositeOperation = "destination-in";
    brush.fillStyle = fade;
    brush.fillRect(0, 0, width, depth);
    ctx.drawImage(slope, 0, ground);
  });
}

export function paintOpeningSky(theme: OpeningTheme) {
  const source = duskForestTexture();
  const day = theme === "light";
  try {
    return paint(width, height, (ctx) => {
      const rand = randomSequence(234);
      const sky = ctx.createLinearGradient(0, 15, 40, 630);
      const colors = day
        ? ["#a2bfd6", "#c8d6e1", "#eddfd9", "#f0c3ae", "#a5a0ac"]
        : ["#0c162d", "#162341", "#263857", "#55536d", "#353d56"];
      colors.forEach((color, index) => sky.addColorStop([0, 0.31, 0.60, 0.83, 1][index], color));
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.translate(453, 482);
      ctx.scale(540, 170);
      const dawn = ctx.createRadialGradient(0, 0, 0.01, 0, 0, 1);
      dawn.addColorStop(0, day ? "#ffe6b9c9" : "#a2788e56");
      dawn.addColorStop(0.42, day ? "#ffddc472" : "#805a763f");
      dawn.addColorStop(1, "#d0a59800");
      ctx.fillStyle = dawn;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();

      for (let i = 0; i < 100; i++) {
        const x = width * rand();
        const y = 243 + 264 * rand();
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(-0.085 + 0.11 * rand());
        ctx.scale(55 + 240 * rand(), 0.8 + 7 * rand());
        const cloud = ctx.createRadialGradient(0, 0, 0.03, 0, 0, 1);
        cloud.addColorStop(0, day ? (i % 3 ? "#fff2e329" : "#a68eac24") : "#8a728d14");
        cloud.addColorStop(1, "#ead8d500");
        ctx.fillStyle = cloud;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
      }

      if (!day) {
        for (let i = 0; i < 54; i++) {
          const x = width * rand();
          const y = 25 + rand() * 390;
          const overCopy = x > width*.115 && x < width*.73 && y > 48 && y < 390;
          const alpha = (0.15 + 0.62 * rand()) * (overCopy ? .08 : 1);
          ctx.fillStyle = `rgba(226,228,229,${alpha})`;
          ctx.beginPath();
          ctx.arc(x, y, 0.35 + 1.0 * rand(), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      for (let layer = 0; layer < 3; layer++) {
        const base = 495 + layer * 39;
        ctx.beginPath();
        ctx.moveTo(0, base);
        for (let x = 0; x <= width; x += 4) {
          const ridge = Math.sin(x * 0.008 + layer * 1.8) * (20 + 8 * layer) +
            Math.cos(x * 0.014 + layer * 2.7) * 12 + Math.sin(x * 0.042) * 2.6 +
            (rand() - 0.5) * 2.5;
          ctx.lineTo(x, base + ridge + 24 * Math.cos(x * 0.0027));
        }
        ctx.lineTo(width, height);
        ctx.lineTo(0, height);
        ctx.closePath();
        const veil = ctx.createLinearGradient(0, base - 45, 0, base + 125);
        veil.addColorStop(0, (day ? ["#b3a6ad", "#9c9da9", "#858f98"] : ["#494963", "#40465e", "#323f56"])[layer]);
        veil.addColorStop(1, day ? "#cfc5b9" : "#596175");
        ctx.fillStyle = veil;
        ctx.fill();
      }

      // Regrade the original forest plate, preserving its tree silhouettes, spacing and fog mask.
      const forest = new OffscreenCanvas(width, 365);
      const brush = forest.getContext("2d", { willReadFrequently: true });
      if (brush) {
        const original = source.image as OffscreenCanvas;
        brush.drawImage(original, 0, 860, original.width, original.height - 860, 0, 0, width, 365);
        if (day) {
          const pixels = brush.getImageData(0, 0, width, 365);
          for (let i = 0; i < pixels.data.length; i += 4) {
            const blue = pixels.data[i + 2];
            const light = Math.min(1, Math.max(0, (blue - 34) / 138));
            const mist = Math.max(0, (blue - 87) / 69);
            pixels.data[i] = 19 + light * 98 + mist * 47;
            pixels.data[i + 1] = 43 + light * 102 + mist * 40;
            pixels.data[i + 2] = 39 + light * 111 + mist * 43;
          }
          brush.putImageData(pixels, 0, 0);
        }
        ctx.drawImage(forest, 0, 440);
      }

      const grains = ctx.getImageData(0, 0, width, height);
      for (let i = 0; i < grains.data.length; i += 4) {
        const n = (rand() - 0.5) * (day ? 5 : 4);
        grains.data[i] += n;
        grains.data[i + 1] += n;
        grains.data[i + 2] += n;
      }
      ctx.putImageData(grains, 0, 0);
    });
  } finally {
    source.dispose();
  }
}
