import { ScrollTrigger } from "gsap/ScrollTrigger";
import { bindClockCounter } from "../clock-scene/counter";
import { createDuskTransition } from "../night-room/dusk-transition";
import { createLetterLayers } from "./letter-layers";
import { connectHouse } from "./client";
import type { HouseAct, HousePaint, HouseStats } from "./acts";
import type { AlbumPose } from "./album-camera";
import { journeyAt, type JourneyGeometry } from "./journey";
import { clockDuration, clockExit, clockHandoff, smooth } from "../clock-scene/timing";

export function mountHomepageHouse(root: HTMLElement) {
  const opening = root.querySelector<HTMLElement>("[data-opening]")!;
  const host = root.querySelector<HTMLElement>(".house-host")!;
  const chapter = root.querySelector<HTMLElement>("#about-us")!;
  const letterStage = chapter.querySelector<HTMLElement>(".letter-stage")!;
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
  let priming = false, disposed = false, quiet = 0, scheduled = 0, lastKey = "", moving = false;
  let layers: ReturnType<typeof createLetterLayers> | undefined;
  let dusk: ReturnType<typeof createDuskTransition> | undefined;
  let albumRenderer: ((position: ReturnType<typeof journeyAt>, paint?: HousePaint) => AlbumPose | undefined) | undefined;
  let openingTug = 0;
  let stats: HouseStats | undefined;
  let painted: HousePaint | undefined;
  let geometry: JourneyGeometry = { openingStart: 0, openingEnd: Infinity, openingHeight: innerHeight, letterStart: Infinity, letterEnd: Infinity, clockStart: Infinity,
    clockEnd: Infinity, duskEnd: Infinity, roomStart: Infinity, roomEnd: Infinity, albumEnd: Infinity,
    turnStart: Infinity, turnEnd: Infinity, closeStart: Infinity, closeEnd: Infinity, bookHeight: 1, spreads: 1 };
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
    counterElement.inert = false;
    counterElement.removeAttribute("data-counter-flat");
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
    onPaint(frame) {
      if (disposed) return;
      painted = frame;
      const matches = frame.request.act === current.act && frame.request.dark === isDark();
      host.toggleAttribute("data-house-painted", compatible(frame));
      albumRenderer?.(current, frame);
      if (!matches) return;
      if (frame.request.act === "letter") {
        letterStage.setAttribute("data-letter-painted", "");
        const value = frame.request.progress < .32 || frame.request.progress >= .955 || current.letter < .32
          ? frame.request.progress : current.letter;
        layers?.render(value, isDark(), frame);
      }
      if (frame.request.act === "night") dusk?.painted(frame.request.progress);
      if (frame.request.act === "clock" && frame.sky?.hasSky) counter.paint(current.clock, true);
      root.dispatchEvent(new CustomEvent("house:paint", { detail: frame }));
    },
  });
  if (house) {
    house.logo(logo?.dataset.nightLogo ?? "/brand/logo-icon.webp");
    void house.show({ act: "opening", progress: 0, dark: isDark(), homepage: true });
    house.prefer("opening");
    layers = createLetterLayers(root);
    dusk = createDuskTransition(host, { logo: logo?.dataset.nightLogo, shared: true });
  }

  function compatible(frame: HousePaint | undefined) {
    if (!frame) return false;
    const { act, album } = frame.request;
    if (current.act === "desk" || current.act === "curl") return Boolean(album && (!frame.printed || album.spread === current.spread));
    if (current.act === "closing") return act === "closing"
      ? Math.abs(frame.request.progress - current.close) <= .18
      : Boolean(album && current.close < .36);
    return act === current.act || act === "letter" && current.act === "clock" && current.clock < .06;
  }
  function draw() {
    scheduled = 0;
    if (disposed || priming) return;
    const dark = isDark();
    const theme = dark ? "dark" : "light";
    if (opening.dataset.theme !== theme) opening.dataset.theme = theme;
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
    const counterFlat = current.counterVisible && current.clock >= .999 && current.dusk <= -.965 &&
      !root.hasAttribute("data-album-loading");
    counterElement.inert = !counterFlat;
    counterElement.toggleAttribute("data-counter-flat", counterFlat);
    dusk?.render(current.dusk, dark);
    const fade = host.style.getPropertyValue("--dusk-clock-out") || "0";
    time.style.setProperty("--dusk-clock-out", current.duskVisible ? fade : "0");
    host.dataset.act = current.act;
    host.style.setProperty("--clock-marks", String(current.act === "clock" ? smooth(current.clock * clockDuration - clockExit, .78, 1.16) : current.duskVisible ? 1 : 0));
    host.style.setProperty("--house-motif", `url("/story/clock/motif-${theme}.webp")`);
    host.toggleAttribute("data-house-dusk", current.duskVisible);
    const colors = dark ? ["#1d294d", "#393852", "#714953"] : ["#ddacc2", "#f3b8b4", "#ffd4ad"];
    host.style.setProperty("--house-sky", `linear-gradient(180deg in oklab, ${colors[0]}, ${colors[1]} 53%, ${colors[2]})`);
    const scene = current.act === "opening" ? `opening/closed` : current.act === "closing" ? `closing/${current.close > .7 ? (dark ? "blue" : "dawn") : "room"}` : current.act === "letter" ? `house/letter/poster-${theme}` : current.act === "clock" ? `clock/poster-${theme}` : "night-room/room";
    poster.style.backgroundImage = current.act === "opening"
      ? `url("/story/opening/${current.progress < .3 ? "closed" : "welcome"}-${innerWidth < 700 ? "tall" : "wide"}-${theme}.webp")`
      : `url("/story/${scene}-${innerWidth < innerHeight ? "portrait" : "wide"}.webp")`;
    const volume = current.act === "desk" || current.act === "curl";
    host.toggleAttribute("data-album-poster", volume);
    if (volume) {
      const family = innerWidth / innerHeight < .8 ? "portrait" : "wide";
      poster.style.backgroundImage = `url("/story/closing/open${dark ? "-dark" : ""}-${family}.webp")`;
    }
    host.toggleAttribute("data-house-painted", compatible(painted));
    const album = albumRenderer?.(current, painted);
    root.dispatchEvent(new Event("house:position"));
    if (!current.visible) return;
    const progress = current.act === "letter" && current.progress >= .32 && current.progress < .955 ? .32 : current.progress;
    const low = moving && (!ready.has("closing") || current.act === "opening" || current.act === "clock");
    const key = `${current.act}/${progress.toFixed(5)}/${dark}/${innerWidth}/${innerHeight}/${low}/${album?.spread ?? ""}/${album?.total ?? ""}/${album?.prints?.join("/") ?? ""}/${openingTug.toFixed(3)}`;
    if (key !== lastKey) {
      lastKey = key;
      void house.show({ act: current.act, progress, dark, album, homepage: true, albumCover: current.act === "closing" && current.close < .475,
        ...(current.act === "opening" ? { time: performance.now() / 1000, moving, tug: openingTug } : {}), low: low || undefined });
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
    if (!moving) house?.priority(true, document.hidden);
    moving = true;
    clearTimeout(quiet);
    quiet = window.setTimeout(() => {
      moving = false;
      house?.priority(false, document.hidden);
      schedule();
    }, 150);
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
    // The first raster of these large HTML stages can block the GPU for about
    // 80 ms. Draw them once, imperceptibly, while the loading blind is closed.
    async prime() {
      if (failed || disposed || !house || window.scrollY > 1) return;
      const stages = [letterStage, time];
      const frame = () => new Promise<void>(resolve => {
        const timer = window.setTimeout(resolve, 120);
        requestAnimationFrame(() => { clearTimeout(timer); resolve(); });
      });
      priming = true;
      try {
        for (const stage of stages) stage.style.setProperty("--prime-shift", `${-stage.getBoundingClientRect().top}px`);
        counter.paint(1, true);
        root.setAttribute("data-house-priming", "");
        for (let count = 0; count < 24 && !disposed; count++) await frame();
      } finally {
        priming = false;
        root.removeAttribute("data-house-priming");
        for (const stage of stages) stage.style.removeProperty("--prime-shift");
        if (!disposed) draw();
      }
    },
    sync: draw,
    tugOpening(value: number) { openingTug = value; schedule(); },
    print(bitmap: ImageBitmap, key?: string) { if (house && !failed && !disposed) house.print(bitmap, key); else bitmap.close(); },
    retainPrints(keys: string[]) { house?.retainPrints(keys); },
    onAlbumRender(listener: typeof albumRenderer) { albumRenderer = listener; return () => { albumRenderer = undefined; }; },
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
      for (const attribute of ["data-act", "data-house-painted", "data-house-dusk", "data-house-letter-seam", "data-house-clock-cleared", "data-dusk-painted", "data-album-poster"]) host.removeAttribute(attribute);
      for (const attribute of ["data-house-motion", "data-house-visible", "data-house-static", "data-letter-animated"]) root.removeAttribute(attribute);
      chapter.classList.remove("is-letter-animated"); counterElement.inert = false;
      counterElement.removeAttribute("data-counter-flat");
    },
  };
}

export type HomepageHouse = ReturnType<typeof mountHomepageHouse>;
