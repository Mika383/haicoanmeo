import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { projectPaper } from "./projection";
import { between, enterPaper, exitStart, folds, handoff, part, scrollScreens } from "./timing";
import type { Shot } from "./scene";
import type { PaintRequest, PaintResult } from "./worker";

type LetterFrame = ReturnType<PaintResult> & {
  type: "painted";
  shot: Shot;
  revision: number;
  elapsed: number;
};

function makeTypewriter(typing: HTMLElement) {
  const source = typing.querySelector<HTMLElement>("[data-typing-source]")!;
  const text = source.textContent ?? "";
  const graphemes = typeof Intl.Segmenter === "function"
    ? [...new Intl.Segmenter("vi", { granularity: "grapheme" }).segment(text)].map(({ segment }) => segment)
    : Array.from(text);
  const visual = document.createElement("span");
  const pending = document.createElement("span");
  const shown = document.createTextNode("");
  visual.dataset.typingVisual = "";
  visual.setAttribute("aria-hidden", "true");
  pending.dataset.untyped = "";
  visual.append(shown, pending);
  typing.append(visual);
  source.dataset.typingHidden = "";
  let last = -1;
  return {
    render(progress: number) {
      const visible = Math.round(progress * graphemes.length);
      if (visible === last) return;
      last = visible;
      shown.data = graphemes.slice(0, visible).join("");
      pending.textContent = graphemes.slice(visible).join("");
    },
    destroy() {
      visual.remove();
      delete source.dataset.typingHidden;
    },
  };
}

export function mountLetter(root: HTMLElement, {
  workerUrl = new URL("./worker.js", import.meta.url),
  logoUrl = new URL("../logo.webp", import.meta.url),
} = {}) {
  const chapter = root.querySelector<HTMLElement>("#about-us")!;
  const stage = root.querySelector<HTMLElement>(".letter-stage")!;
  const desk = stage.querySelector<HTMLElement>(".letter-desk")!;
  const pages = root.querySelector<HTMLElement>(".letter-pages")!;
  const run = root.querySelector<HTMLElement>(".letter-paper-run")!;
  const coverClip = run.querySelector<HTMLElement>(".letter-cover-clip")!;
  const shadow = root.querySelector<HTMLElement>(".letter-fold-shadow")!;
  const faces = [...stage.querySelectorAll<HTMLElement>(".letter-face")];
  const joints = [...stage.querySelectorAll<HTMLElement>(".letter-joint")];
  const leaves = stage.querySelector<HTMLElement>(".letter-foliage")!;
  const windowPattern = stage.querySelector<HTMLElement>(".window-pattern")!;
  const hint = stage.querySelector<HTMLElement>(".letter-hint")!;
  const canvasHost = stage.querySelector<HTMLElement>(".letter-canvas")!;
  const theme = document.querySelector<HTMLButtonElement>(".letter-theme")!;
  const dialog = document.querySelector<HTMLDialogElement>(".letter-profile-dialog")!;
  const dialogCopy = dialog.querySelector<HTMLElement>(".letter-dialog-copy")!;
  const media = matchMedia("(prefers-reduced-motion: reduce), (max-height: 589px)");
  const events = new AbortController();
  const { signal } = events;
  let dark = document.documentElement.dataset.letterTheme === "dark";
  let worker: Worker | undefined;
  let ready = false, inFlight = false, low = false;
  let revision = 0, progress = 0;
  let lastSent = "";
  let width = 1, height = 1;
  let runtime: (() => void) | undefined;
  let painted: LetterFrame | undefined;
  let activeFace = -1;
  let watchdog = 0;
  let sentAt = 0;
  let slowReplies = 0;
  let typing: ReturnType<typeof makeTypewriter> | undefined;
  let fallback = false;
  let primed = 0;

  function measure() {
    width = stage.clientWidth || 1;
    height = desk.clientHeight || 1;
  }

  function poseLetter(value: number) {
    const pose = painted;
    const aligned = value >= handoff;
    if (!aligned) {
      const compatible = pose && pose.shot.width === width && pose.shot.height === height && pose.shot.progress >= enterPaper && pose.shot.progress < handoff;
      coverClip.style.opacity = compatible ? String(between(pose.shot.progress, enterPaper, .141)) : "0";
      if (compatible) {
        faces[0].style.transform = projectPaper(pose.points, width, height);
        const lip = pose.pocketLip;
        coverClip.style.clipPath = lip
          ? `polygon(0 0, 100% 0, 100% ${lip[2][1]}px, ${[...lip].reverse().map(([x, y]) => `${x}px ${y}px`).join(", ")}, 0 ${lip[0][1]}px)`
          : "";
        faces[0].style.setProperty("--fold-shade", String(0.39 * (1 - pose.approach)));
        faces[0].style.setProperty("--letter-ink", String(between(pose.exposure, 0.52, 0.84)));
        const [a, b, , d] = pose.points;
        const across = Math.hypot(b[0] - a[0], b[1] - a[1]) / width;
        const down = Math.hypot(d[0] - a[0], d[1] - a[1]) / height;
        // Preserve the proportions of printed type on the landscape sheet,
        // then ease into the actual reading layout as the four edges align.
        faces[0].style.setProperty("--letter-type-stretch", String(Math.min(3.1, across / down)));
      }
    } else {
      coverClip.style.opacity = value < folds[0].end ? "1" : "0";
      faces[0].style.transform = "";
      coverClip.style.clipPath = "";
      faces[0].style.setProperty("--fold-shade", "0");
      faces[0].style.setProperty("--letter-ink", "1");
      faces[0].style.setProperty("--letter-type-stretch", "1");
    }
    const drift = Math.sin(value * 19) * 1.4;
    const arc = between(value, 0.04, 1);
    const exit = between(value, exitStart, 1);
    const sweep = arc * Math.min(width * .095, 113);
    leaves.style.transform = `translate(${sweep + drift * 2}px, ${arc * 39 - drift * 2}px) rotate(${arc * 8 + drift * .42}deg) scale(${1 + arc * 192 / width}, ${1 + arc * 110 / height})`;
    windowPattern.style.transform = `translate(${sweep * .63}px, ${arc * 30}px) skewX(${arc * 7}deg) scale(${1 + arc * 220 / width}, ${1 + arc * 100 / height})`;
    const overCopy = between(value, 0.56, 0.66) * (1 - between(value, .96, 1));
    leaves.parentElement!.style.setProperty("--shadow-density", String((dark ? .25 : .31) - overCopy * .16));
    hint.style.opacity = String(1 - between(value, 0.01, 0.08));

    let currentFace = 0;
    let cast = 0;
    let castAt = 0;
    let castWidth = 1;
    for (let index = 0; index < folds.length; index++) {
      const fold = folds[index];
      const amount = between(value, fold.start, fold.end);
      const joint = joints[index];
      const face = faces[index + 1];
      const show = value > fold.start && value < (folds[index + 1]?.end ?? 1);
      joint.style.opacity = show ? "1" : index < primed ? ".006" : "0";
      const nextAmount = folds[index + 1] ? between(value, folds[index + 1].start, folds[index + 1].end) : exit;
      const hingeY = (1 - Math.sin(amount * Math.PI / 2)) * height - Math.sin(nextAmount * Math.PI / 2) * height;
      joint.style.transform = show ? `translateY(${hingeY}px)` : "";
      face.style.transform = show ? `rotateX(${-89.7 * (1 - amount)}deg)` : "";
      face.style.setProperty("--fold-shade", String(Math.sin((1 - amount) * Math.PI / 2) * 0.78));
      if (amount > 0 && amount < 1) {
        const angle = (1 - amount) * Math.PI / 2;
        const perspective = 1 + Math.sin(angle) * height / 1300;
        cast = Math.sin(Math.PI * amount);
        castAt = hingeY + Math.cos(angle) * height / perspective - height * .075;
        castWidth = Math.min(1, 1 / perspective + .13);
      }
      if (amount >= 1) currentFace = index + 1;
    }
    shadow.style.opacity = String(Math.max(.004, cast * .92, Math.sin(exit * Math.PI) * .73));
    shadow.style.transform = `translateY(${cast ? castAt : height * (1 - Math.sin(exit * Math.PI / 2))}px) scaleX(${castWidth})`;
    faces[0].style.translate = `0 ${-Math.sin(between(value, folds[0].start, folds[0].end) * Math.PI / 2) * height}px`;
    if (value < handoff || value >= 1) currentFace = -1;
    if (activeFace !== currentFace) {
      faces.forEach((face, index) => {
        face.inert = index !== currentFace;
        if (face.matches(".profile[data-own-profile]")) face.toggleAttribute("data-profile-flat", index === currentFace);
      });
      activeFace = currentFace;
    }
    const amber = dark ? 0 : between(value, .32, 1) * .16;
    pages.style.setProperty("--letter-evening", String(amber));
    typing?.render(part(value, 0.625, 0.727));
  }

  function requestFrame() {
    if (!worker || !ready || inFlight || document.hidden) return;
    const shotProgress = progress >= handoff && progress < exitStart ? handoff : progress;
    const shot = { width, height, progress: shotProgress, dark, dpr: devicePixelRatio };
    const key = `${shot.progress.toFixed(4)}/${width}/${height}/${shot.dark}/${shot.dpr}/${low}`;
    if (key === lastSent) return;
    lastSent = key;
    inFlight = true;
    sentAt = performance.now();
    worker.postMessage({ type: "frame", shot, revision: ++revision, low } satisfies PaintRequest);
  }

  function paint(progressToRender: number) {
    progress = progressToRender;
    poseLetter(progress);
    requestFrame();
  }

  function stopWorker() {
    clearTimeout(watchdog);
    worker?.terminate();
    worker = undefined;
    ready = inFlight = false;
    painted = undefined;
    lastSent = "";
    slowReplies = 0;
    canvasHost.replaceChildren();
    stage.removeAttribute("data-letter-painted");
  }

  function showStatic() {
    runtime?.();
    runtime = undefined;
    stopWorker();
    hint.hidden = true;
  }

  function fail() {
    fallback = true;
    showStatic();
  }

  function start() {
    if (media.matches || fallback || typeof Worker === "undefined" || !HTMLCanvasElement.prototype.transferControlToOffscreen) {
      showStatic();
      return;
    }
    if (worker || document.hidden) return;
    hint.hidden = false;
    try {
      const canvas = document.createElement("canvas");
      const offscreen = canvas.transferControlToOffscreen();
      worker = new Worker(workerUrl, { type: "module", name: "letter-desk" });
      worker.onerror = fail;
      worker.onmessage = ({ data }: MessageEvent<LetterFrame | { type: "supported" } | { type: "ready" } | { type: "fallback" }>) => {
        if (data.type === "fallback") {
          fail();
        } else if (data.type === "supported") {
          animate();
        } else if (data.type === "ready") {
          clearTimeout(watchdog);
          ready = true;
          requestFrame();
        } else if (data.type === "painted") {
          painted = data;
          inFlight = false;
          const roundTrip = performance.now() - sentAt;
          slowReplies = roundTrip > 44 || data.elapsed > 21 ? slowReplies + 1 : 0;
          if (slowReplies >= 2) low = true;
          stage.setAttribute("data-letter-painted", "");
          root.dispatchEvent(new CustomEvent("letter-frame", { detail: { ...data, roundTrip } }));
          poseLetter(progress);
          requestFrame();
        }
      };
      canvasHost.append(canvas);
      measure();
      const shot: Shot = { progress, width, height, dark, dpr: devicePixelRatio };
      worker.postMessage({ type: "start", canvas: offscreen, shot, logo: logoUrl.href }, [offscreen]);
      watchdog = window.setTimeout(fail, 12_000);
    } catch {
      fail();
    }
  }

  function animate() {
    if (runtime) return;
    root.setAttribute("data-letter-animated", "");
    chapter.classList.add("is-letter-animated");
    activeFace = -2;
    measure();
    gsap.registerPlugin(ScrollTrigger);
    typing = makeTypewriter(stage.querySelector<HTMLElement>("[data-profile-typing]")!);
    // Keep the compositor tiles resident. Prime one flat face per pair of frames,
    // with enough opacity for Chrome to raster it while the desk is visible.
    void (async () => {
      await Promise.all([
        document.fonts.ready,
        ...[...stage.querySelectorAll<HTMLImageElement>(".profile-portrait-media img")].map((img) => img.decode().catch(() => {})),
      ]);
      for (let index = 0; index < joints.length; index++) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        if (signal.aborted || !runtime) return;
        primed = index + 1;
        poseLetter(progress);
      }
    })();
    const lenis = new Lenis({ lerp: 0.09, smoothWheel: true, autoRaf: false });
    const lenisTick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(lenisTick);
    lenis.on("scroll", ScrollTrigger.update);
    const playhead = { value: 0 };
    const sequence = gsap.timeline({ defaults: { ease: "none" }, paused: true });
    sequence.addLabel("unseal", 0)
      .addLabel("read", handoff)
      .addLabel("introductions", folds[1].end)
      .addLabel("hai", folds[2].end)
      .addLabel("afternoon", exitStart)
      .to(playhead, { value: 1, duration: 1, onUpdate: () => paint(playhead.value) }, "unseal");
    const trigger = ScrollTrigger.create({
      trigger: chapter,
      pin: stage,
      start: "top top",
      end: () => `+=${Math.round(stage.clientHeight * scrollScreens)}`,
      scrub: true,
      animation: sequence,
      onRefresh() {
        measure();
        paint(playhead.value);
      },
    });
    runtime = () => {
      trigger.kill();
      sequence.kill();
      gsap.ticker.remove(lenisTick);
      lenis.destroy();
      typing?.destroy();
      typing = undefined;
      root.removeAttribute("data-letter-animated");
      primed = 0;
      chapter.classList.remove("is-letter-animated");
      for (const node of [...faces, ...joints, pages, coverClip, shadow, leaves, leaves.parentElement!, windowPattern, hint]) node.removeAttribute("style");
      faces.forEach((face) => {
        face.inert = false;
        face.removeAttribute("data-profile-flat");
      });
    };
    paint(trigger.progress);
    void document.fonts.ready.then(() => {
      if (runtime && !signal.aborted) trigger.refresh();
    });
  }

  for (const portrait of stage.querySelectorAll<HTMLImageElement>(".profile-portrait-media img")) {
    void portrait.decode().catch(() => {});
  }
  theme.hidden = false;
  if (media.matches) hint.hidden = true;
  theme.addEventListener("click", () => {
    dark = !dark;
    document.documentElement.dataset.letterTheme = dark ? "dark" : "light";
    theme.setAttribute("aria-pressed", String(dark));
    if (runtime) paint(progress);
  }, { signal });
  stage.addEventListener("click", (event) => {
    const target = event.target as HTMLElement;
    const profile = target.closest(".profile-image-button")?.closest(".profile");
    if (!profile) return;
    const heading = profile.querySelector("h2")!.cloneNode(true) as HTMLElement;
    const text = document.createElement("p");
    text.textContent = (profile.querySelector("[data-typing-source]") ?? profile.querySelector(".profile-copy p:last-child"))?.textContent ?? "";
    const photo = profile.querySelector("img")?.cloneNode(true);
    heading.id = "letter-dialog-heading";
    dialog.setAttribute("aria-labelledby", heading.id);
    dialogCopy.replaceChildren(heading, text, ...(photo ? [photo] : []));
    dialog.showModal();
  }, { signal });
  media.addEventListener("change", () => media.matches ? showStatic() : start(), { signal });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      start();
      requestFrame();
    }
  }, { signal });
  start();
  return () => {
    events.abort();
    showStatic();
  };
}

const preview = document.querySelector<HTMLElement>(".letter-preview");
if (preview) mountLetter(preview);
