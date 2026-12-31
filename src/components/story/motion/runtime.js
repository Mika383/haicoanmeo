import { setupHouseOpening } from "../house/opening-home";
import { createRestStops } from "./rest-stops";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { mountAlbumVolume } from "../house/album-volume";
import { albumTravel, flipScreens, journeyAnchor, journeyRestStops, readScreens, spreadAnchor } from "../house/journey";
import { setupClockScene } from "./clock";
import { setupStoryIndex } from "./index-rail";
import { setupLetterOpening } from "./letter";
import { setupProfileReveals } from "./opening";

/** @param {ScrollRestoration} mode */
export function setStoryScrollRestoration(mode) {
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.clearScrollMemory(mode);
}

export function mountStoryMotion(root, house) {
  gsap.registerPlugin(ScrollTrigger);
  const events = new AbortController();
  const { signal } = events;
  const book = root.querySelector("#timeline");
  const stage = book.querySelector(".book-stage");
  const previous = book.querySelector("[data-previous]");
  const next = book.querySelector("[data-next]");
  const currentLabel = book.querySelector("[data-current]");
  const hint = book.querySelector("[data-scroll-hint]");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const getPages = () => [...book.querySelectorAll("[data-memories] > li")];
  let pages = getPages();
  let bookTrigger, openingScene, volume, lenis, stops, lenisFrame = 0;
  let memoryIndex = 0, landing, touch, mist;
  let volumeFrame = 0;
  let measuredWidth = innerWidth, measuredHeight = innerHeight, readingLeaf, resizeTimer;

  function tick(time) {
    lenisFrame = 0;
    lenis?.raf(time);
    if (lenis?.isScrolling === "smooth") requestTick();
  }
  function requestTick() { if (!lenisFrame) lenisFrame = requestAnimationFrame(tick); }
  function goToY(y, immediate = false, duration = .82) {
    if (root.hasAttribute("data-album-loading") || !Number.isFinite(y)) return;
    stops?.cancel();
    if (immediate) openingScene?.syncPosition(y);
    if (lenis) {
      lenis.scrollTo(y, { immediate, duration });
      if (!immediate) requestTick();
    } else window.scrollTo({ top: y, behavior: immediate || reduce.matches ? "instant" : "smooth" });
    if (immediate) { ScrollTrigger.update(); house.sync(); updateControls(); }
  }
  function chapterPosition(section) {
    if (volume) {
      const spread = volume.pageFor(section);
      if (spread >= 0) return spreadAnchor(spread, house.geometry);
      const anchor = journeyAnchor(section.id, house.geometry);
      if (Number.isFinite(anchor)) return anchor;
    }
    return section.getBoundingClientRect().top + window.scrollY;
  }
  function findTarget(hash) {
    const id = hash.replace(/^#/, "");
    const target = document.getElementById(id === "memories" ? "timeline" : id);
    return target && root.contains(target) ? target : null;
  }
  function syncHint() {
    const text = root.dataset.scrollLabel;
    if (hint.textContent !== text) hint.textContent = text;
  }
  function updateControls() {
    if (volume && volume.active >= 0) {
      const pair = volume.sides[volume.active];
      const found = pair?.map(page => pages.indexOf(page)).find(index => index >= 0);
      memoryIndex = found ?? (volume.active === 0 ? 0 : Math.max(0, pages.length - 1));
    }
    const label = String(pages.length ? memoryIndex + 1 : 0).padStart(2, "0");
    if (currentLabel.textContent !== label) currentLabel.textContent = label;
    previous.disabled = volume ? volume.active <= 0 : memoryIndex <= 0;
    next.disabled = volume ? volume.active >= volume.sides.length - 1 : memoryIndex >= pages.length - 1;
    const turn = book.querySelector("[data-turn]");
    turn.hidden = Boolean(volume && volume.active === volume.sides.length - 1);
    if (measuredWidth === innerWidth && measuredHeight === innerHeight) {
      const pair = volume?.sides[volume.active];
      const target = findTarget(location.hash);
      readingLeaf = pair && volume.flat && house.position.memoriesFlat
        ? pair.find(page => page === target || page.contains(document.activeElement)) ?? pages[memoryIndex] ?? pair[1]
        : undefined;
    }
    if (landing && !landing.closest("[inert]")) {
      const rect = landing.getBoundingClientRect();
      if (rect.top >= -1 && rect.bottom <= innerHeight + 1) {
        landing.focus({ preventScroll: true }); landing = undefined;
      }
    }
  }
  function requestVolume() {
    if (volumeFrame) return;
    volumeFrame = requestAnimationFrame(() => { volumeFrame = 0; house.sync(); updateControls(); });
  }
  function flip(step) {
    if (volume) {
      const spread = Math.max(0, Math.min(volume.active + step, volume.sides.length - 1));
      if (spread === volume.active) return;
      const duration = step < 0 ? .6 : .7;
      goToY(spreadAnchor(spread, house.geometry), false, duration);
    } else {
        memoryIndex = Math.max(0, Math.min(memoryIndex + step, pages.length - 1));
      if (pages[memoryIndex]) goToY(chapterPosition(pages[memoryIndex]));
      updateControls();
    }
  }
  previous.addEventListener("click", () => flip(-1), { signal });
  next.addEventListener("click", () => flip(1), { signal });
  stage.addEventListener("keydown", event => {
    if (!volume || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey ||
      !["ArrowLeft", "ArrowRight"].includes(event.key) || event.target.closest("input, textarea, [contenteditable]")) return;
    event.preventDefault();
    if (!event.repeat) flip(event.key === "ArrowRight" ? 1 : -1);
  }, { signal });
  stage.addEventListener("touchstart", event => {
    const point = event.changedTouches[0];
    touch = event.touches.length === 1 && volume && stage.hasAttribute("data-album-portrait")
      ? { x: point.clientX, y: point.clientY } : undefined;
  }, { passive: true, signal });
  stage.addEventListener("touchend", event => {
    if (!touch) return;
    const x = event.changedTouches[0].clientX - touch.x;
    const y = event.changedTouches[0].clientY - touch.y;
    touch = undefined;
    if (Math.abs(x) > 40 && Math.abs(x) > Math.abs(y) * 1.45) {
      if (event.cancelable) event.preventDefault();
      flip(x < 0 ? 1 : -1);
    }
  }, { passive: false, signal });
  stage.addEventListener("touchcancel", () => { touch = undefined; }, { signal });
  stage.addEventListener("focusin", event => {
    if (!volume) return;
    const spread = volume.pageFor(event.target);
    if (spread >= 0 && spread !== volume.active) goToY(spreadAnchor(spread, house.geometry), true);
  }, { signal });
  function returnToOpening() {
    const el = root.querySelector(".story-return-mist");
    const finish = () => {
      goToY(0, true);
      const focus = root.querySelector("[data-pull-button]") ?? root.querySelector("#welcome-title");
      focus?.focus({ preventScroll: true });
    };
    if (!el || reduce.matches) { finish(); return; }
    mist?.cancel();
    const animation = el.animate([{ opacity: 0 }, { opacity: 1, offset: .49 }, { opacity: 1, offset: .51 }, { opacity: 0 }],
      { duration: 1220, easing: "ease-in-out" });
    mist = animation;
    const jump = window.setTimeout(() => { if (!signal.aborted && mist === animation) finish(); }, 610);
    animation.oncancel = () => clearTimeout(jump);
  }
  root.addEventListener("click", event => {
    const link = event.target instanceof Element && event.target.closest('a[href^="#"]');
    if (!link || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const target = findTarget(link.hash);
    if (!target || root.hasAttribute("data-album-loading")) return;
    event.preventDefault();
    const position = chapterPosition(target);
    if (location.hash !== link.hash) {
      history.replaceState({ ...history.state, storyY: window.scrollY }, "", location.href);
      history.pushState({ ...history.state, storyY: position }, "", link.hash);
    }
    if (target.id === "welcome" && link.closest("#thanks")) { returnToOpening(); return; }
    landing = target.querySelector("[tabindex='-1']") ?? undefined;
    goToY(position, false, link.hasAttribute("data-turn") ? 1.4 : link.hasAttribute("data-album") ? 1.55 : .82);
  }, { signal });
  window.addEventListener("popstate", event => {
    mist?.cancel(); landing = undefined;
    const target = findTarget(location.hash || "#welcome");
    const y = event.state?.storyY;
    if (Number.isFinite(y)) goToY(y, true);
    else if (target) goToY(chapterPosition(target), true);
  }, { signal });
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      const page = readingLeaf;
      measuredWidth = innerWidth; measuredHeight = innerHeight;
      if (page?.isConnected) {
        ScrollTrigger.refresh(); lenis?.resize();
        goToY(chapterPosition(page), true);
      }
    }, 260);
  }, { passive: true, signal });
  root.addEventListener("house:position", updateControls, { signal });
  root.addEventListener("house:paint", updateControls, { signal });

  const motion = gsap.matchMedia(root);
  motion.add({ animate: "(prefers-reduced-motion: no-preference)", wide: "(min-width: 781px) and (pointer: fine)",
    tall: "(min-height: 590px)", compactLetter: "(max-width: 640px)" }, ({ conditions }) => {
    if (!conditions.animate) return;
    let letter, clock;
    if (conditions.wide && conditions.tall) {
      lenis = new Lenis({ autoRaf: false, syncTouch: false, smoothWheel: true,
        virtualScroll: input => {
          const { event } = input;
          if (root.hasAttribute("data-album-loading") || event.target instanceof Element && event.target.closest('[role="dialog"]')) return false;
          requestTick(); return stops?.wheel(input) ?? true;
        },
      });
      lenis.on("scroll", ScrollTrigger.update);
    }
    if (conditions.tall && house.available) stops = createRestStops(lenis, () => journeyRestStops(house.geometry));
    openingScene = conditions.tall && house.available ? setupHouseOpening(root, gsap, house, goToY) : undefined;
    if (conditions.tall && house.available) {
      letter = setupLetterOpening(root, ScrollTrigger, house);
      clock = setupClockScene(root, ScrollTrigger, house);
      volume = mountAlbumVolume(root, house, requestVolume);
      let roomLength = 0, albumLength = 0, spreads = 1, height = 1;
      bookTrigger = ScrollTrigger.create({
        trigger: book, pin: stage, start: "top top",
        end: () => {
          height = stage.clientHeight;
          spreads = volume.refresh();
          roomLength = Math.max(1160, height * 1.75);
          albumLength = height * .54;
          return `+=${roomLength + albumLength + albumTravel(height, spreads) + height * 1.8}`;
        },
        onRefresh(trigger) {
          const roomEnd = trigger.start + roomLength;
          const albumEnd = roomEnd + albumLength;
          const closeStart = albumEnd + albumTravel(height, spreads);
          house.measure({ duskEnd: trigger.start, roomStart: trigger.start, roomEnd, albumEnd,
            turnStart: albumEnd + height * readScreens, turnEnd: albumEnd + height * (readScreens + flipScreens),
            closeStart, closeEnd: trigger.end, bookHeight: height, spreads });
          requestVolume();
        },
      });
    }
    const cleanProfiles = letter ? undefined : setupProfileReveals(root, gsap);
    return () => {
      stops?.dispose(); stops = undefined;
      openingScene?.cleanup(); openingScene = undefined;
      cleanProfiles?.(); letter?.cleanup(); clock?.cleanup();
      bookTrigger?.kill(); bookTrigger = undefined;
      volume?.dispose(); volume = undefined;
      cancelAnimationFrame(lenisFrame); lenisFrame = 0;
      lenis?.destroy(); lenis = undefined;
    };
  });
  const index = setupStoryIndex(root, ScrollTrigger, chapterPosition, goToY);
  const drift = setupDrift(root, reduce, signal);
  root.addEventListener("house:fallback", () => { motion.revert(); updateControls(); }, { signal });
  const initialFrame = requestAnimationFrame(() => { syncHint(); ScrollTrigger.refresh(); updateControls(); });
  document.fonts?.ready.then(() => { if (!signal.aborted) ScrollTrigger.refresh(); });
  return {
    finishStartup() {
      ScrollTrigger.refresh(); lenis?.resize();
      const restoredY = Number(root.dataset.albumRestoreY);
      delete root.dataset.albumRestoreY;
      const target = findTarget(location.hash);
      if (restoredY > 0 || target) goToY(restoredY > 0 ? restoredY : chapterPosition(target), true);
    },
    capturePosition: index.capturePosition,
    updateLanguage(position, keepWelcome = false) {
      syncHint(); drift.sync(); ScrollTrigger.refresh(); lenis?.resize();
      index.restorePosition(position); house.sync();
      if (keepWelcome) openingScene?.retainRestingTitle();
    },
    captureMemoryView() {
      const page = document.activeElement?.closest("[data-memories] > li") ?? pages[memoryIndex];
      return { id: page?.dataset.albumLeaf, item: memoryIndex, position: index.capturePosition(), flat: Boolean(volume?.flat) };
    },
    revealMemory(id, bringIntoView = true) {
      const page = pages.find(element => element.dataset.albumLeaf === id);
      if (!page) return;
      if (volume || bringIntoView) goToY(chapterPosition(page), true);
    },
    updateMemories(snapshot) {
      pages = getPages();
      const inside = volume && house.position.memoriesFlat;
      ScrollTrigger.refresh(); lenis?.resize();
      if (snapshot?.flat || !snapshot && inside) {
        const page = snapshot ? pages.find(element => element.dataset.albumLeaf === snapshot.id) ?? pages[Math.min(snapshot.item, pages.length - 1)] : pages[0];
        goToY(chapterPosition(page ?? book), true);
      } else if (snapshot) index.restorePosition(snapshot.position);
      requestVolume();
    },
    destroy() {
      events.abort(); mist?.cancel(); clearTimeout(resizeTimer);
      cancelAnimationFrame(initialFrame); cancelAnimationFrame(volumeFrame);
      drift.destroy(); index.destroy(); motion.revert();
    },
  };
}

function setupDrift(root, reduce, signal) {
  const toggle = root.querySelector("[data-motion-toggle]");
  let paused = false;
  function sync() {
    root.toggleAttribute("data-background-paused", paused || reduce.matches);
    toggle.disabled = reduce.matches;
    toggle.setAttribute("aria-pressed", String(paused));
    const label = paused || reduce.matches ? root.dataset.playLabel : root.dataset.pauseLabel;
    if (toggle.textContent !== label) toggle.textContent = label;
  }
  toggle.addEventListener("click", () => { paused = !paused; sync(); }, { signal });
  reduce.addEventListener("change", sync, { signal });
  sync();
  return { sync, destroy() { root.removeAttribute("data-background-paused"); } };
}
