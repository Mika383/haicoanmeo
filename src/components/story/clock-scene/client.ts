import Lenis from "lenis";
import { clockDuration, clockExit, clockHandoff, clockSky, clockTurn, letterAirEnd, smooth, type ClockShot } from "./timing";
import type { ClockReply, ClockRequest } from "./worker";

export function bindClockCounter(view: HTMLElement) {
  const element = view.querySelector<HTMLElement>("#counter");
  if (!element) throw new Error("Clock counter unavailable");
  const counter = element;
  const hint = view.querySelector<HTMLElement>("[data-clock-hint]");
  const clouds = view.querySelector<HTMLElement>(".clock-atmosphere");
  const motifs = view.querySelector<HTMLElement>(".clock-motif");
  const cord = counter.querySelector<HTMLElement>(".polaroids");
  const beats = [
    ["#counter-title", 0.48, 0],
    [".polaroid", 0.58, 0.10],
    [".counter-values > div", 0.82, 0.06],
    [".date-note", 0.99, 0],
    [".counter-controls", 1.05, 0],
  ] as const;
  const reveal = beats.flatMap(([selector, first, stagger]) =>
    Array.from(counter.querySelectorAll<HTMLElement>(selector), (element, index) => ({
      element,
      beat: first + index * stagger,
      print: selector === ".polaroid",
      previous: -1,
    })),
  );

  function paint(progress: number, live: boolean) {
    const t = progress * clockDuration;
    const out = t - clockExit;
    const locked = live && progress < 0.999;
    if (counter.inert !== locked) counter.inert = locked;
    const hintOn = live && t >= clockTurn && t < clockExit + 0.05;
    hint?.toggleAttribute("data-clock-hide", !hintOn);
    const motif = live ? smooth(out, 0.78, 1.16) : 1;
    if (motifs) motifs.style.opacity = Math.max(.004, motif).toFixed(3);
    const atmosphere = smooth(out, 0.18, 0.71) * (1 - smooth(out, 0.99, 1.24));
    if (clouds) {
      clouds.style.opacity = live ? (atmosphere * 0.17 + 0.006).toFixed(3) : ".12";
      clouds.toggleAttribute("data-clock-air", !live || out >= 0.19);
    }
    cord?.style.setProperty("--cord-cover", live ? smooth(out, 0.53, 0.72).toFixed(3) : "1");
    reveal.forEach((part) => {
      const { element, beat, print } = part;
      const amount = live ? smooth(out, beat, beat + (print ? 0.18 : 0.17)) : 1;
      if (amount === part.previous) return;
      part.previous = amount;
      if (print) {
        // Warm the backing tile behind the tabletop, then reveal the entire
        // print in a short swing, with the caption at full contrast.
        const shown = amount >= .10;
        element.style.opacity = shown ? "1" : ".004";
        element.style.setProperty("--print-rise", `${8 * (1 - amount)}px`);
        element.style.setProperty("--print-swing", `${-4 * (1 - amount)}deg`);
      } else {
        element.toggleAttribute("data-clock-hide", amount === 0);
        element.style.transform = `translateY(${(16 * (1 - amount)).toFixed(2)}px)`;
      }
    });
  }

  return { paint };
}

export function mountClockPreview(root: HTMLElement) {
  const track = root.querySelector<HTMLElement>("[data-clock-track]")!;
  const view = root.querySelector<HTMLElement>("[data-clock-view]")!;
  const surface = root.querySelector<HTMLElement>("[data-clock-render]")!;
  const theme = root.querySelector<HTMLButtonElement>("[data-clock-theme]")!;
  const pause = root.querySelector<HTMLButtonElement>("[data-motion-toggle]")!;
  const counter = bindClockCounter(view);
  const listener = new AbortController();
  const { signal } = listener;
  const animated = matchMedia("(min-height: 590px) and (prefers-reduced-motion: no-preference)");
  let lenis: Lenis | undefined;
  let worker: Worker | undefined;
  let firstFrameTimer: number | undefined;
  let animation = 0;
  let opening = 0;
  let pending: ClockShot | undefined;
  let sent: ClockShot | undefined;
  let painted: ClockShot | undefined;
  let ready = false;
  let busy = false;
  let low = false;
  let slowFrames = 0;
  let sentAt = 0;
  let startY = 0;
  let distance = 1;
  let width = 1;
  let height = 1;
  let dark = new URLSearchParams(location.search).get("theme") === "dark";
  let paused = false;

  function setTheme() {
    root.dataset.theme = dark ? "dark" : "light";
    const colors = dark ? clockSky.dark : clockSky.light;
    ["top", "middle", "horizon"].forEach((slot, i) => root.style.setProperty(`--sky-${slot}`, colors[i]));
    theme.setAttribute("aria-pressed", String(dark));
    const label = dark ? "Giao diện sáng" : "Giao diện tối";
    theme.setAttribute("aria-label", label);
    theme.title = label;
    request();
  }

  function readShot(): ClockShot {
    const y = window.scrollY - startY;
    const progress = Math.max(0, Math.min(1, y >= distance - 1 ? 1 : y / distance));
    return { progress, width, height, dpr: window.devicePixelRatio || 1, dark };
  }
  function same(a: ClockShot | undefined, b: ClockShot) {
    return a?.progress === b.progress && a.dark === b.dark && a.width === b.width && a.height === b.height && a.dpr === b.dpr;
  }
  function submit() {
    if (!worker || !ready || busy || !pending || same(sent, pending) || pending.progress >= clockHandoff) return;
    sent = pending;
    busy = true;
    sentAt = performance.now();
    const message: ClockRequest = { type: "paint", shot: sent, low };
    worker.postMessage(message);
  }
  function display() {
    if (!pending) return;
    const rollOut = pending.progress * clockDuration > clockExit + 0.46;
    const hasSky = (painted?.progress ?? 0) * clockDuration >= clockExit + 0.46;
    const skyFallback = !hasSky && pending.progress * clockDuration >= clockExit + 0.68;
    surface.toggleAttribute("data-clock-cleared", pending.progress >= clockHandoff || skyFallback);
    const drawn = painted;
    const matched = drawn && drawn.dark === pending.dark && drawn.width === pending.width && drawn.height === pending.height;
    // During a fast reversal the canvas can still be showing a later pose.
    const airAt = Math.max(pending.progress, matched ? drawn.progress : 0) * clockDuration;
    surface.style.setProperty("--letter-air-cover", (1 - smooth(airAt, .018, letterAirEnd)).toFixed(3));
    if (matched) surface.setAttribute("data-clock-painted", "");
    else if (pending.progress < clockHandoff) surface.removeAttribute("data-clock-painted");
    const visible = !rollOut || hasSky || skyFallback ? pending.progress : (clockExit + 0.46) / clockDuration;
    counter.paint(visible, true);
  }
  function read() {
    animation = 0;
    if (!worker) return;
    const next = readShot();
    if (same(pending, next)) return;
    pending = next;
    display();
    submit();
  }
  function request() {
    if (!animation && worker) animation = requestAnimationFrame(read);
  }
  function measure() {
    if (!worker) return;
    startY = track.getBoundingClientRect().top + window.scrollY;
    width = view.clientWidth;
    height = view.clientHeight;
    distance = Math.ceil(Math.max(1000, height * 1.6));
    track.style.height = `${distance + height}px`;
    lenis?.resize();
    request();
  }
  function stop() {
    cancelAnimationFrame(opening);
    window.clearTimeout(firstFrameTimer);
    worker?.terminate();
    worker = undefined;
    lenis?.destroy();
    lenis = undefined;
    surface.replaceChildren();
    surface.removeAttribute("data-clock-painted");
    surface.removeAttribute("data-clock-cleared");
    root.classList.remove("clock-live");
    document.documentElement.classList.remove("clock-eligible");
    track.style.removeProperty("height");
    pending = sent = painted = undefined;
    ready = busy = low = false;
    slowFrames = 0;
    counter.paint(1, false);
  }
  function boot() {
    if (worker) stop();
    if (!animated.matches) {
      stop();
      return;
    }
    const canvas = document.createElement("canvas");
    if (!canvas.transferControlToOffscreen) {
      stop();
      return;
    }
    cancelAnimationFrame(opening);
    opening = requestAnimationFrame(() => open(canvas));
  }
  function open(canvas: HTMLCanvasElement) {
    try {
      const channel = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
      worker = channel;
      channel.addEventListener("error", stop);
      channel.addEventListener("messageerror", stop);
      channel.addEventListener("message", (event: MessageEvent<ClockReply>) => {
        if (worker !== channel) return;
        const data = event.data;
        if (data.type === "fallback") {
          root.dataset.clockState = "fallback";
          stop();
          return;
        }
        if (data.type === "ready") {
          ready = true;
          sent = data.shot;
          root.dataset.clockGpu = data.gpu;
          root.dataset.clockState = "ready";
          window.clearTimeout(firstFrameTimer);
        } else {
          busy = false;
          slowFrames = data.cpuMs > 18 || performance.now() - sentAt > 32
            ? slowFrames + 1 : Math.max(0, slowFrames - 1);
          if (slowFrames >= 3) low = true;
          root.dispatchEvent(new CustomEvent("clockpaint", { detail: data }));
        }
        painted = data.shot;
        root.dataset.clockProgress = String(painted.progress);
        display();
        submit();
      });
      const transferred = canvas.transferControlToOffscreen();
      surface.append(canvas);
      root.classList.add("clock-live");
      document.documentElement.classList.remove("clock-eligible");
      lenis = new Lenis({ autoRaf: true, smoothWheel: true, syncTouch: false });
      measure();
      pending = readShot();
      display();
      const message: ClockRequest = { type: "open", shot: pending, surface: transferred };
      channel.postMessage(message, [transferred]);
      firstFrameTimer = window.setTimeout(stop, 15000);
    } catch {
      stop();
    }
  }

  theme.addEventListener("click", () => { dark = !dark; setTheme(); }, { signal });
  pause.addEventListener("click", () => {
    paused = !paused;
    root.toggleAttribute("data-background-paused", paused);
    pause.setAttribute("aria-pressed", String(paused));
    pause.textContent = paused ? "Tiếp tục nền" : "Tạm dừng nền";
  }, { signal });
  animated.addEventListener("change", boot, { signal });
  window.addEventListener("scroll", request, { passive: true, signal });
  const resize = new ResizeObserver(measure);
  resize.observe(view);
  setTheme();
  boot();

  return () => {
    listener.abort();
    resize.disconnect();
    cancelAnimationFrame(animation);
    stop();
  };
}

const preview = document.querySelector<HTMLElement>("[data-clock-preview]");
if (preview) mountClockPreview(preview);
