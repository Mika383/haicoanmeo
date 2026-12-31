import { ScrollTrigger } from "gsap/ScrollTrigger";
import { bindClockCounter } from "../clock-scene/counter";
import { createDuskTransition } from "../night-room/dusk-transition";
import { createLetterLayers } from "./letter-layers";
import { connectHouse } from "./client";
import type { HouseAct, HousePaint, HouseStats } from "./acts";
import { journeyAt, type JourneyGeometry } from "./journey";
import { between } from "../letter-scene/timing";
import { clockDuration, clockExit, clockHandoff, smooth } from "../clock-scene/timing";

export function mountHomepageHouse(root: HTMLElement) {
  const host = root.querySelector<HTMLElement>(".house-host")!;
  const chapter = root.querySelector<HTMLElement>("#about-us")!;
  const letterStage = chapter.querySelector<HTMLElement>(".letter-stage")!;
  const pages = letterStage.querySelector<HTMLElement>(".letter-pages")!;
  const foliage = letterStage.querySelector<HTMLElement>(".letter-foliage")!;
  const time = root.querySelector<HTMLElement>(".time-stage")!;
  const counterElement = time.querySelector<HTMLElement>("#counter")!;
  const logo = root.querySelector<HTMLElement>("[data-night-logo]");
  const poster = host.querySelector<HTMLElement>(".house-poster")!;
  const media = matchMedia("(min-height: 590px) and (prefers-reduced-motion: no-preference)");
  const events = new AbortController();
  const ready = new Set<HouseAct>();
  const waiting = new Map<HouseAct, Set<() => void>>();
  let failed = !media.matches || typeof Worker === "undefined" || !HTMLCanvasElement.prototype.transferControlToOffscreen;
  let disposed = false, quiet = 0, scheduled = 0, lastKey = "";
  let layers: ReturnType<typeof createLetterLayers> | undefined;
  let dusk: ReturnType<typeof createDuskTransition> | undefined;
  let paintListener: ((paint: HousePaint) => void) | undefined;
  let stats: HouseStats | undefined;
  let painted: HousePaint | undefined;
  let geometry: JourneyGeometry = { letterStart: Infinity, letterEnd: Infinity, clockStart: Infinity,
    clockEnd: Infinity, duskEnd: Infinity, roomStart: Infinity, roomEnd: Infinity, albumEnd: Infinity };
  let current = journeyAt(0, geometry);
  const counter = bindClockCounter(time);
  const isDark = () => document.documentElement.classList.contains("dark");
  const resolveReady = () => {
    for (const [act, callbacks] of waiting) if (ready.has(act) || failed || disposed) {
      for (const resolve of callbacks) resolve(); callbacks.clear();
    }
  };
  function fallback() {
    if (disposed) return;
    failed = true;
    house?.dispose();
    root.removeAttribute("data-house-motion");
    root.setAttribute("data-house-static", "");
    root.removeAttribute("data-letter-animated");
    chapter.classList.remove("is-letter-animated");
    letterStage.style.removeProperty("visibility"); time.style.removeProperty("visibility");
    letterStage.inert = false;
    layers?.dispose(); layers = undefined;
    counter.paint(1, false);
    resolveReady();
    root.dispatchEvent(new Event("house:fallback"));
    const room = root.querySelector<HTMLElement>(".album-entrance");
    if (room) room.hidden = false;
  }
  const house = failed ? undefined : connectHouse(host, {
    onReady(acts) { for (const act of acts) ready.add(act); resolveReady(); },
    onStats(value) { stats = value; },
    onFallback: fallback,
    onWaiting() { host.removeAttribute("data-house-painted"); },
    onPaint(frame) {
      if (disposed) return;
      painted = frame;
      const matches = frame.request.act === current.act && frame.request.dark === isDark();
      host.toggleAttribute("data-house-painted", matches);
      if (!matches) return;
      if (frame.request.act === "letter") {
        letterStage.setAttribute("data-letter-painted", "");
        const value = frame.request.progress < .32 || frame.request.progress >= .955 || current.letter < .32
          ? frame.request.progress : current.letter;
        layers?.render(value, isDark(), frame);
      }
      if (frame.request.act === "night") { dusk?.painted(frame.request.progress); paintListener?.(frame); }
      if (frame.request.act === "clock" && frame.sky?.hasSky) counter.paint(current.clock, true);
      root.dispatchEvent(new CustomEvent("house:paint", { detail: frame }));
    },
  });
  if (house) {
    house.logo(logo?.dataset.nightLogo ?? "/brand/logo-icon.webp");
    void house.show({ act: "letter", progress: 0, dark: isDark() });
    house.prefer("clock");
    layers = createLetterLayers(root);
    dusk = createDuskTransition(host, { logo: logo?.dataset.nightLogo, shared: true });
  }

  function draw() {
    scheduled = 0;
    if (disposed) return;
    const dark = isDark();
    const theme = dark ? "dark" : "light";
    root.dataset.letterTheme = theme; root.dataset.theme = theme; time.dataset.theme = theme;
    if (failed || !house) return;
    current = journeyAt(window.scrollY, geometry);
    root.toggleAttribute("data-house-visible", current.visible);
    chapter.classList.toggle("is-letter-animated", true);
    root.setAttribute("data-letter-animated", "");
    root.setAttribute("data-house-motion", "");
    letterStage.style.visibility = current.letterVisible && window.scrollY < geometry.letterEnd ? "visible" : "hidden";
    letterStage.inert = !current.letterVisible || window.scrollY >= geometry.letterEnd || root.hasAttribute("data-album-loading");
    time.style.setProperty("--dusk-clock-out", "0");
    time.style.visibility = current.counterVisible ? "visible" : "hidden";
    const letterFrame = painted?.request.act === "letter" ? painted : undefined;
    const letterProgress = letterFrame && (letterFrame.request.progress < .32 || letterFrame.request.progress >= .955 || current.letter < .32)
      ? letterFrame.request.progress : current.letter;
    layers?.render(letterProgress, dark);
    pages.style.opacity = String(1 - between(current.letter, .92, .955));
    const seam = current.letterVisible && window.scrollY >= geometry.letterEnd;
    host.toggleAttribute("data-house-letter-seam", seam);
    host.style.setProperty("--house-leaf-transform", foliage.style.transform);
    const clockCleared = current.act === "clock" && current.clock >= clockHandoff;
    host.toggleAttribute("data-house-clock-cleared", clockCleared);
    // Match the approved clock: reveal type only once the displayed camera has
    // reached the sky; beyond handoff, HTML and the sky no longer need a draw.
    const hasSky = painted?.request.act === "clock" && painted.sky?.hasSky;
    const counterProgress = current.act !== "clock" || clockCleared || hasSky
      ? current.clock : Math.min(current.clock, (clockExit + .46) / clockDuration);
    counter.paint(counterProgress, true);
    counterElement.inert = !current.counterVisible || current.clock < .999 || current.dusk > -.965 || root.hasAttribute("data-album-loading");
    dusk?.render(current.dusk, dark);
    const fade = host.style.getPropertyValue("--dusk-clock-out") || "0";
    time.style.setProperty("--dusk-clock-out", current.duskVisible ? fade : "0");
    host.dataset.act = current.act;
    host.style.setProperty("--clock-marks", String(current.act === "letter" ? 0 : current.act === "clock" ? smooth(current.clock * clockDuration - clockExit, .78, 1.16) : 1));
    host.style.setProperty("--house-motif", `url("/story/clock/motif-${theme}.webp")`);
    host.toggleAttribute("data-house-dusk", current.duskVisible);
    const colors = dark ? ["#1d294d", "#393852", "#714953"] : ["#ddacc2", "#f3b8b4", "#ffd4ad"];
    host.style.setProperty("--house-sky", `linear-gradient(180deg in oklab, ${colors[0]}, ${colors[1]} 53%, ${colors[2]})`);
    const scene = current.act === "letter" ? `house/letter/poster-${theme}` : current.act === "clock" ? `clock/poster-${theme}` : "night-room/room";
    poster.style.backgroundImage = `url("/story/${scene}-${innerWidth < innerHeight ? "portrait" : "wide"}.webp")`;
    host.toggleAttribute("data-house-painted", painted?.request.act === current.act && painted.request.dark === dark);
    if (!current.visible) return;
    const progress = current.act === "letter" && current.progress >= .32 && current.progress < .955 ? .32 : current.progress;
    const key = `${current.act}/${progress.toFixed(5)}/${dark}/${innerWidth}/${innerHeight}`;
    if (key !== lastKey) {
      lastKey = key;
      void house.show({ act: current.act, progress, dark });
      house.prefer(current.next);
    }
  }
  function schedule() { if (!scheduled) scheduled = requestAnimationFrame(draw); }
  function refresh() {
    const overflow = [...chapter.querySelectorAll<HTMLElement>(".profile-sheet")]
      .some(sheet => sheet.scrollHeight > innerHeight + 2);
    const heading = chapter.querySelector<HTMLElement>("#about-us-title");
    if (!failed && (overflow || (heading?.scrollHeight ?? 0) > innerHeight - 64)) { fallback(); return; }
    draw();
  }
  function noteScroll() {
    house?.priority(true, document.hidden);
    clearTimeout(quiet);
    quiet = window.setTimeout(() => house?.priority(false, document.hidden), 150);
    schedule();
  }
  const themeWatch = new MutationObserver(() => { lastKey = ""; schedule(); });
  themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  const logoWatch = new MutationObserver(() => { if (logo?.dataset.nightLogo) house?.logo(logo.dataset.nightLogo); });
  if (logo) logoWatch.observe(logo, { attributes: true, attributeFilter: ["data-night-logo"] });
  window.addEventListener("scroll", noteScroll, { passive: true, signal: events.signal });
  window.addEventListener("resize", schedule, { passive: true, signal: events.signal });
  document.addEventListener("visibilitychange", () => { house?.priority(false, document.hidden); if (!document.hidden) schedule(); }, { signal: events.signal });
  media.addEventListener("change", () => { if (!media.matches) fallback(); }, { signal: events.signal });
  ScrollTrigger.addEventListener("refresh", refresh);
  if (failed) fallback();
  return {
    get available() { return !failed; },
    ready(act: HouseAct) {
      if (ready.has(act) || failed || disposed) return Promise.resolve();
      return new Promise<void>(resolve => { const callbacks = waiting.get(act) ?? new Set(); callbacks.add(resolve); waiting.set(act, callbacks); });
    },
    measure(next: Partial<JourneyGeometry>) {
      if (Object.entries(next).every(([key, value]) => geometry[key as keyof JourneyGeometry] === value)) return;
      geometry = { ...geometry, ...next };
      root.dispatchEvent(new CustomEvent("house:measure", { detail: geometry })); schedule();
    },
    sync: draw,
    onRoomPaint(listener: (frame: HousePaint) => void) { paintListener = listener; return () => { paintListener = undefined; }; },
    get geometry() { return geometry; },
    get position() { return journeyAt(window.scrollY, geometry); },
    get stats() { return stats; },
    get lastPaint() { return painted; },
    dispose() {
      disposed = true; resolveReady(); events.abort(); themeWatch.disconnect(); logoWatch.disconnect();
      ScrollTrigger.removeEventListener("refresh", refresh);
      clearTimeout(quiet); cancelAnimationFrame(scheduled);
      layers?.dispose(); counter.dispose(); dusk?.dispose(); house?.dispose();
      letterStage.style.removeProperty("visibility"); time.style.removeProperty("visibility");
      letterStage.inert = false;
      letterStage.removeAttribute("data-letter-painted");
      time.style.removeProperty("--dusk-clock-out");
      host.removeAttribute("style");
      for (const attribute of ["data-act", "data-house-painted", "data-house-dusk", "data-house-letter-seam", "data-house-clock-cleared", "data-dusk-painted"]) host.removeAttribute(attribute);
      for (const attribute of ["data-house-motion", "data-house-visible", "data-house-static", "data-letter-animated"]) root.removeAttribute(attribute);
      chapter.classList.remove("is-letter-animated"); counterElement.inert = false;
    },
  };
}

export type HomepageHouse = ReturnType<typeof mountHomepageHouse>;
