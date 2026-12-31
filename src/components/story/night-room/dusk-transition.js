import { duskScrollScreens, ease, duskPose } from "./dusk-path.js";
import { connectNightRoom } from "./client.js";

const lightColors = [
  [0, ["#ddacc2", "#f3b8b4", "#ffd4ad"]],
  [0.15, ["#cc93b0", "#eea5aa", "#ffcbab"]],
  [0.26, ["#73608f", "#ca789b", "#ffb18c"]],
  [0.38, ["#232b55", "#705280", "#d88387"]],
  [0.53, ["#151e3e", "#2c4161", "#60526b"]],
];
const darkColors = [
  [0, ["#1d294d", "#393852", "#714953"]],
  [0.13, ["#222850", "#4a3b57", "#9b5c65"]],
  [0.25, ["#232747", "#573a59", "#c07a73"]],
  [0.39, ["#171f40", "#35395d", "#79546b"]],
  [0.49, ["#151e3e", "#2c4161", "#60526b"]],
];
// Centers and crop radii of hearts and stars in story-icons.webp (1060 × 880).
const motifs = [[72, 56, 25], [542, 60, 21], [801, 51, 25], [405, 221, 18],
  [640, 213, 27], [732, 449, 29], [990, 493, 21], [146, 604, 25],
  [490, 751, 25], [53, 770, 19], [987, 777, 25]];

function motifPoints(width, height) {
  const tile = Math.max(390, Math.min(530, width * 0.4));
  const result = [];
  for (const density of [1, 0.47, 0.36]) {
    const tileWidth = tile * density;
    const step = tileWidth / 1060;
    for (let top = -36; top < height * 0.57; top += tileWidth * 880 / 1060) {
      for (let left = 30 - tileWidth; left < width; left += tileWidth) {
        for (const [x, y, radius] of motifs) {
          const px = left + x * step;
          const py = top + y * step;
          if (px < 10 || px > width - 10 || py < 9 || py > height * 0.56) continue;
          if (density !== 1 && result.some(point =>
            Math.hypot(px - point.x, py - point.y) < Math.min(36, width * 0.068))) continue;
          result.push({ x: px, y: py, atlasX: x, atlasY: y, radius, step, density });
        }
      }
    }
    if (result.length >= 32) break;
  }
  if (result.length <= 34) return result;
  const original = result.filter(point => point.density === 1);
  const selected = original.length >= 34 ? original : original.concat(
    result.filter(point => point.density !== 1).filter((_, i, all) =>
      Math.floor(i * (34 - original.length) / all.length) !== Math.floor((i - 1) * (34 - original.length) / all.length)),
  );
  return selected.length <= 34 ? selected : Array.from({ length: 34 }, (_, i) => selected[Math.floor(i * selected.length / 34)]);
}

function makeMarks(layer, width, height) {
  const marks = motifPoints(width, height).map((point, index) => {
    const mark = document.createElement("i");
    const size = 2 * point.step * point.radius;
    mark.classList.toggle("dusk-fine-motif", point.density !== 1);
    mark.style.left = `${point.x}px`;
    mark.style.top = `${point.y}px`;
    mark.style.setProperty("--mark-size", `${size}px`);
    mark.style.setProperty("--mark-image-size", `${1060 * point.step}px`);
    mark.style.setProperty("--mark-offset", `${size / 2 - point.atlasX * point.step}px ${size / 2 - point.atlasY * point.step}px`);
    mark.style.setProperty("--mark-order", ((index * 11) % 31 / 31).toFixed(3));
    mark.style.setProperty("--dusk-point", `${1.1 + (index % 5) * 0.32}px`);
    return mark;
  });
  layer.replaceChildren(...marks);
}

function shadeAt(palette, progress, index) {
  const next = palette.findIndex(([stop]) => stop > progress);
  if (next < 1) return palette.at(-1)[1][index];
  const [start, previous] = palette[next - 1];
  const [stop, following] = palette[next];
  const value = (progress - start) / (stop - start);
  return `color-mix(in oklab, ${following[index]} ${(value * 100).toFixed(2)}%, ${previous[index]})`;
}

export function createDuskTransition(stage, { logo, onPaint = () => {}, onFallback = () => {}, forceFallback = false, shared = false }) {
  const surface = stage.querySelector("[data-dusk-surface]");
  const glyphs = stage.querySelector("[data-dusk-glyphs]");
  const reduced = matchMedia("(prefers-reduced-motion: reduce), (height < 590px)");
  const controller = new AbortController();
  const { signal } = controller;
  let size;
  let requested = Number.NaN;
  let displayed = Number.NaN;
  let room;
  let ready = false;
  let failed = false;
  let active = false;
  let dark = false;
  let lastShade = "";
  let reveal = "";
  let priority;

  const style = stage.style;
  const set = (key, value) => style.setProperty(key, String(value));

  function drawOverlay(progress) {
    const q = Math.min(1, Math.max(0, progress + 1));
    const fade = ease(q, 0.035, 0.36);
    const palette = dark ? darkColors : lightColors;
    const face = `${q}:${dark}`;
    if (lastShade !== face) {
      lastShade = face;
      set("--dusk-clock-out", fade > 0.999 ? 1 : fade);
      set("--dusk-motif-out", ease(q, 0.065, 0.36));
      set("--dusk-star-form", ease(q, 0.20, 0.424));
      set("--dusk-glyph-in", ease(q, 0.205, 0.30));
      set("--dusk-glyph-out", ease(q, 0.392, 0.466));
      set("--dusk-cloud", ease(q, 0.24, 0.31) * (1 - ease(q, 0.39, 0.512)));
      set("--dusk-cloud-drift", `${(q - 0.24) * 39}px`);
      set("--dusk-fallback-stars", ease(q, 0.445, 0.57) * (1 - ease(q, 0.64, 0.91)));
      set("--dusk-moon-rise", ease(q, 0.43, 0.57));
      set("--dusk-poster", ease(q, 0.62, 0.96));
      for (const [index, name] of ["zenith", "air", "horizon"].entries()) {
        set(`--dusk-${name}`, shadeAt(palette, q, index));
      }
    }
    const cover = ready ? 1 - ease(Math.min(q, displayed + 1), 0.33, 0.455) : 1 - ease(q, 0.62, 0.96);
    const nextReveal = cover.toFixed(4);
    if (nextReveal !== reveal) {
      reveal = nextReveal;
      set("--dusk-veil", nextReveal);
    }
  }

  function openRoom() {
    const fallback = () => {
      ready = false;
      failed = true;
      stage.removeAttribute("data-dusk-painted");
      if (Number.isFinite(requested)) drawOverlay(requested);
      onFallback();
    };
    if (forceFallback) {
      fallback();
      return;
    }
    try {
      room = connectNightRoom(surface, { size, logo, dusk: true }, (paint) => {
        if (!active || paint.initialSize && paint.progress !== requested) return;
        displayed = paint.progress;
        ready = true;
        stage.setAttribute("data-dusk-painted", "");
        drawOverlay(requested);
        onPaint(paint);
      }, fallback);
    } catch {
      fallback();
    }
  }

  function measure() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (!width || !height) return;
    const mobile = width < 781;
    const dpr = devicePixelRatio;
    if (size && width === size.width && height === size.height && dpr === size.dpr) return;
    size = { width, height, dpr, mobile };
    makeMarks(glyphs, width, height);
    const settled = duskPose(-0.40, width / height);
    set("--dusk-fallback-moon-x", `${settled.targetX * width}px`);
    set("--dusk-fallback-moon-y", `${settled.targetY * height}px`);
  }

  function render(progress, isDark = dark) {
    requested = progress;
    dark = isDark;
    if (!active || !size) return;
    drawOverlay(progress);
    if (progress >= -0.67 && !document.hidden) room?.frame(progress, size);
    else room?.pause();
  }

  function refresh() {
    active = !reduced.matches;
    stage.toggleAttribute("data-dusk-static", !active);
    if (!active) {
      room?.dispose();
      room = undefined;
      ready = false;
      stage.removeAttribute("data-dusk-painted");
      return;
    }
    measure();
    if (!size) return;
    if (!shared && !room && !failed) openRoom();
    render(Number.isFinite(requested) ? requested : -1);
  }

  function visibility(scrolling = false) {
    const hidden = document.hidden;
    const next = `${scrolling}:${hidden}`;
    if (priority !== next) {
      priority = next;
      room?.priority(scrolling, hidden);
    }
    if (hidden) room?.pause();
    else if (Number.isFinite(requested)) render(requested);
  }

  const observer = new ResizeObserver(refresh);
  observer.observe(stage);
  reduced.addEventListener("change", refresh, { signal });
  document.addEventListener("visibilitychange", () => visibility(), { signal });
  refresh();

  return {
    painted(progress) { displayed = progress; ready = true; stage.setAttribute("data-dusk-painted", ""); drawOverlay(requested); },
    render,
    refresh,
    visibility,
    get disabled() { return !active; },
    dispose() {
      controller.abort();
      observer.disconnect();
      room?.dispose();
      glyphs.replaceChildren();
    },
  };
}

export { duskScrollScreens };
