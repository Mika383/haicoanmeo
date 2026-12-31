import Lenis from "lenis";
import { clamp, ease } from "../night-room/dusk-path.js";
import { flatMemoryScroll } from "../motion/memory-position.js";
import { makeRoomClient } from "./room-client";
import { asset } from "./fixtures";
import { paintRibbon } from "./ribbon";
import { preparePrintPage } from "./print-page";
import { paperCamera } from "./paper-camera";
import type { RoomMode } from "./room";

const motionQuery = "(min-height: 590px) and (prefers-reduced-motion: no-preference)";

export function mountClosing(root: HTMLElement, posterOnly: boolean) {
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const book = find(".book");
  const stage = find(".book-stage");
  const paper = find(".book-paper");
  const timeline = find(".timeline-page");
  const view = find(".timeline-viewport");
  const track = find(".timeline-track");
  const ending = find(".ending");
  const thanks = find(".thanks");
  const hint = find("[data-scroll-hint]");
  const ribbon = find<HTMLCanvasElement>(".ribbon");
  const previous = find<HTMLButtonElement>("[data-previous]");
  const next = find<HTMLButtonElement>("[data-next]");
  const current = find("[data-current]");
  const progress = find(".timeline-progress > span");
  const images = [...root.querySelectorAll<HTMLImageElement>("img[data-album-src]")];
  const cards = [...track.querySelectorAll<HTMLButtonElement>("[data-memory]")];
  const motion = matchMedia(motionQuery);
  const scope = new AbortController();
  const { signal } = scope;
  let lenis: Lenis | undefined;
  let frame = 0;
  let wide = false;
  let room: ReturnType<typeof makeRoomClient>;
  const printPage = preparePrintPage(stage, timeline, track, ribbon);
  let height = 1;
  let width = 1;
  let distance = 0;
  let travel = { intro: 0, slide: 0, turnStart: 0, turnLength: 0, closeStart: 0, total: 0 };
  let active = -1;
  let lastOffset = -1;
  let started = false;
  let paintedMode: RoomMode | undefined;
  let paintedTurn = 0;
  let scheduledWarm = 0;
  let scheduledPrint = 0;
  let lastScroll = -Infinity;
  let landing: { y: number; element: HTMLElement } | undefined;
  let originalTop = 0;

  function readyImages() {
    const queue = [...images];
    const preload = [
      asset("paper-light"), asset("paper-dark"), asset("paper-fibre"),
      asset("emboss"), asset("tape"),
    ];
    function decodeNext() {
      if (signal.aborted) return;
      const img = queue.shift();
      if (img) {
        img.src = img.dataset.albumSrc!;
        void img.decode().then(() => {
          img.dataset.albumDecoded = "";
          queuePrint();
        }).catch(() => {
          img.src = asset("missing-print");
          img.dataset.albumDecoded = "";
        });
      } else {
        const src = preload.shift();
        if (src) {
          const texture = new Image();
          texture.src = src;
          void texture.decode().catch(() => {});
        }
      }
      if (queue.length || preload.length) requestAnimationFrame(decodeNext);
    }
    requestAnimationFrame(decodeNext);
  }

  function queuePrint() {
    clearTimeout(scheduledPrint);
    if (!room || !motion.matches) return;
    scheduledPrint = window.setTimeout(() => {
      if (performance.now() - lastScroll < 260) { queuePrint(); return; }
      void printPage(root.dataset.theme === "dark", wide ? distance : view.scrollLeft).then((bitmap) => {
        if (!bitmap) return;
        if (room && !signal.aborted) room.print(bitmap);
        else bitmap.close();
      }).catch(() => {});
    }, 95);
  }

  function showProgress(offset: number) {
    if (!cards.length) return;
    const index = Math.round(clamp(offset / (distance || 1)) * (cards.length - 1));
    if (index === active && next.disabled === (index >= cards.length - 1 || distance <= 1)) return;
    active = index;
    current.textContent = String(active + 1).padStart(2, "0");
    previous.disabled = active === 0;
    next.disabled = active >= cards.length - 1 || distance <= 1;
    progress.style.setProperty("--progress", String((active + 1) / cards.length));
  }

  function scrollToPosition(top: number, instant = false) {
    if (lenis) lenis.scrollTo(top, { immediate: instant, duration: 1.1 });
    else window.scrollTo({ top, behavior: instant || !motion.matches ? "instant" : "smooth" });
  }

  function select(index: number, instant = false) {
    const card = cards[index];
    if (!card) return;
    const offset = card.parentElement!.offsetLeft - cards[0].parentElement!.offsetLeft;
    if (wide && travel.slide) {
      const ratio = instant ? clamp(offset / distance) : index / Math.max(1, cards.length - 1);
      scrollToPosition(flatMemoryScroll(originalTop, travel, ratio), instant);
    }
    else if (motion.matches && scrollY < originalTop + travel.intro) scrollToPosition(originalTop + travel.intro, instant);
    if (!wide) view.scrollTo({ left: offset, behavior: instant ? "instant" : "smooth" });
  }

  function render() {
    frame = 0;
    if (!motion.matches) {
      showProgress(view.scrollLeft);
      return;
    }
    const y = Math.max(0, scrollY - originalTop);
    const unfold = clamp(y / travel.intro);
    const turn = clamp((y - travel.turnStart) / travel.turnLength);
    const close = clamp((y - travel.closeStart) / (height * 1.8));
    const retract = 1 - clamp(close / .28);
    const dark = root.dataset.theme === "dark";
    root.toggleAttribute("data-start", y < height * 0.085);
    const desk = paperCamera(width, height, close > 0 ? retract : unfold);
    const fitted = unfold < 1 || close > 0;
    const pageScaleX = desk.width / width;
    const pageScaleY = desk.height / height;
    const contentScale = Math.min(pageScaleX, pageScaleY);
    const fit = `${contentScale / pageScaleX} ${contentScale / pageScaleY}`;
    const pageTransform = fitted
      ? `translate3d(${desk.left}px,${desk.top}px,0) scale(${pageScaleX},${pageScaleY})`
      : "none";
    stage.style.setProperty("--content-fit", unfold < 1 ? fit : "1");
    stage.style.setProperty("--ending-content-fit", close > 0 ? fit : "1");
    stage.style.setProperty("--desk-camera", `translate3d(${desk.x}px,${desk.y}px,0) scale(${desk.sx},${desk.sy})`);
    stage.style.setProperty("--reading-camera", close === 0 ? pageTransform : "none");
    stage.style.setProperty("--ending-transform", close > 0 ? pageTransform : "none");
    stage.style.setProperty("--paper-opacity", String(Math.max(.006, ease(unfold, .76, 1))));
    stage.style.setProperty("--read-visible", String(Math.max(.008, ease(unfold, .12, .65))));
    stage.style.setProperty("--ending-paper", String(close > 0 ? ease(retract, .76, 1) : 1));
    stage.style.setProperty("--ending-opacity", turn > 0 && close < .48 ? "1" : ".006");
    if (close < .28) stage.style.removeProperty("--cover-clip");
    stage.style.setProperty("--cover-inset", `${ease(close, .371, .475) * 100}%`);
    stage.style.setProperty("--ending-copy", close < .48 ? "visible" : "hidden");
    stage.style.setProperty("--room-poster", String(Math.max(.001, ease(close, .28, .45))));
    stage.style.setProperty("--window-poster", String(Math.max(.001, ease(close, .48, .69))));
    stage.style.setProperty("--poster-mix", String(Math.max(.001, ease(close, .70, .95))));
    const curling = turn > 0 && turn < 1;
    const paintedCurl = curling && paintedMode === "curl";
    const paintedRoom = close >= .28 && paintedMode === "room";
    const deskProgress = close > 0 ? retract : unfold;
    const paintedDesk = paintedMode === "desk" && Math.abs(paintedTurn - deskProgress) < .065
      && (unfold < 1 || close > 0 && close < .28);
    stage.toggleAttribute("data-curl", curling);
    stage.toggleAttribute("data-live-curl", paintedCurl);
    const deskAlpha = close > 0 ? ease(close, .005, .075) : ease(unfold, .03, .16);
    stage.style.setProperty("--room-visible", paintedCurl ? "1" : paintedRoom ? String(Math.max(.001, ease(close, .28, .34)))
      : paintedDesk ? String(Math.max(.001, deskAlpha)) : ".001");
    stage.style.setProperty("--fold-shadow", String(paintedCurl ? 0 : .29 * Math.sin(turn * Math.PI)));
    stage.style.setProperty("--fold-left", `${Math.max(0, 100 - 135 * turn)}%`);
    stage.style.setProperty("--fallback-turn", `${-Math.min(91, Math.max(0, turn - .045) * 194)}deg`);
    const fold = 1 - 1.58 * paintedTurn;
    const tilt = .075 * Math.sin(Math.PI * paintedTurn);
    stage.style.setProperty("--flat-paper", `polygon(0 0,${100 * clamp(fold + tilt)}% 0,${100 * clamp(fold - tilt)}% 100%,0 100%)`);
    paper.classList.toggle("is-folded", turn === 1);
    stage.style.setProperty("--thanks-visible", close >= 0.9 ? "visible" : "hidden");
    paper.inert = unfold <= 0.96 || turn > 0;
    ending.inert = turn < 0.95 || close > 0.198;
    thanks.inert = close < 0.9;
    if (landing && Math.abs(scrollY - landing.y) <= 2 && !landing.element.closest("[inert]")) {
      landing.element.focus({ preventScroll: true });
      landing = undefined;
    }

    if (wide) {
      const offset = distance * clamp((y - travel.intro) / (travel.slide || 1));
      if (offset !== lastOffset) track.style.transform = `translate3d(${-offset}px,0,0)`;
      lastOffset = offset;
      showProgress(offset);
    } else showProgress(view.scrollLeft);

    if (curling) room?.frame(turn, dark, "curl");
    else if (close >= .28) room?.frame(close, dark);
    else if (unfold < 1 || close > 0) room?.frame(deskProgress, dark, "desk");
  }

  function request() {
    if (!frame) frame = requestAnimationFrame(render);
  }

  function measure() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    distance = Math.max(0, track.offsetWidth - view.clientWidth);
    wide = motion.matches && width >= 781 && height >= 700;
    root.toggleAttribute("data-wide", wide);
    hint.textContent = wide ? "Cuộn để xem các kỷ niệm" : "Vuốt ngang hoặc dùng mũi tên để xem ảnh";
    originalTop = book.getBoundingClientRect().top + scrollY;
    const intro = height * .54;
    const slide = wide && distance > 1 ? Math.max(650, distance * 1.12) : 0;
    const turnStart = intro + slide + (wide ? 215 : 155);
    const turnLength = Math.max(860, height * 1.15);
    const closeStart = turnStart + turnLength + Math.max(100, height * .24);
    travel = { intro, slide, turnStart, turnLength, closeStart, total: closeStart + height * 1.8 };
    book.style.setProperty("--closing-length", `${travel.total + height}px`);
    lastOffset = -1;
    if (ribbon.width === 300 || ribbon.dataset.width !== String(track.offsetWidth)) {
      paintRibbon(ribbon, track);
      ribbon.dataset.width = String(track.offsetWidth);
    }
    room?.resize(width, height);
    queuePrint();
    request();
  }

  function startRoom() {
    if (signal.aborted || !motion.matches || started || posterOnly) return;
    if (performance.now() - lastScroll < 340
      && scrollY < originalTop + travel.closeStart + height * .43) {
      scheduledWarm = window.setTimeout(startRoom, 340);
      return;
    }
    started = true;
    room = makeRoomClient(find(".closing-canvas"), (mode, progress, clip) => {
      paintedMode = mode;
      paintedTurn = progress;
      if (clip) stage.style.setProperty("--cover-clip", clip);
      root.dataset.closingPainted = "";
      request();
    }, () => {
      paintedMode = undefined;
      root.removeAttribute("data-closing-painted");
      request();
    });
    room?.resize(width, height);
    room?.frame(0, root.dataset.theme === "dark", "desk");
    queuePrint();
  }

  function updateMotion() {
    root.toggleAttribute("data-motion", motion.matches);
    if (motion.matches) {
      lenis = new Lenis({ autoRaf: true, syncTouch: false, smoothWheel: true });
      scheduledWarm = window.setTimeout(startRoom, 1150);
    } else {
      clearTimeout(scheduledWarm);
      lenis?.destroy();
      lenis = undefined;
      room?.dispose();
      room = undefined;
      started = false;
      paintedMode = undefined;
      paper.classList.remove("is-folded");
      track.style.removeProperty("transform");
      root.removeAttribute("data-start");
      root.removeAttribute("data-closing-painted");
      paper.inert = ending.inert = thanks.inert = false;
    }
    measure();
  }

  window.addEventListener("scroll", () => {
    lastScroll = performance.now();
    request();
  }, { passive: true, signal });
  view.addEventListener("scroll", () => { request(); queuePrint(); }, { passive: true, signal });
  previous.addEventListener("click", () => select(active - 1), { signal });
  next.addEventListener("click", () => select(active + 1), { signal });
  view.addEventListener("focusin", (event) => {
    const card = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-memory]");
    if (!card || !wide || !cards.includes(card)) return;
    const edges = card.getBoundingClientRect();
    const window = view.getBoundingClientRect();
    if (edges.left < window.left || edges.right > window.right) select(Number(card.dataset.memory), true);
  }, { signal });
  root.addEventListener("click", (event) => {
    const link = (event.target as HTMLElement).closest<HTMLAnchorElement>("a");
    if (!motion.matches || !link) return;
    if (link.hasAttribute("data-read")) {
      event.preventDefault();
      landing = { y: originalTop + travel.intro, element: find("#timeline-title") };
      scrollToPosition(landing.y);
    } else if (link.hasAttribute("data-turn")) {
      event.preventDefault();
      landing = { y: originalTop + travel.turnStart + travel.turnLength + 8, element: find(".ending-copy") };
      scrollToPosition(landing.y);
    } else if (link.hash === "#welcome") {
      event.preventDefault();
      landing = { y: 0, element: find("[data-read]") };
      scrollToPosition(0);
    }
  }, { signal });
  motion.addEventListener("change", updateMotion, { signal });
  const resize = new ResizeObserver(measure);
  resize.observe(stage);
  resize.observe(track);
  const theme = new MutationObserver(() => { request(); queuePrint(); });
  theme.observe(root, { attributeFilter: ["data-theme"] });
  readyImages();
  updateMotion();
  root.dataset.closingReady = "";
  return () => {
    scope.abort();
    clearTimeout(scheduledWarm);
    clearTimeout(scheduledPrint);
    cancelAnimationFrame(frame);
    resize.disconnect();
    theme.disconnect();
    lenis?.destroy();
    room?.dispose();
    root.removeAttribute("data-closing-ready");
    root.removeAttribute("data-closing-painted");
  };
}
