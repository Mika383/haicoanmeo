import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { setupAlbumEntrance } from "./album-entrance.js";
import { setupClockScene } from "./clock.js";
import { setupStoryIndex } from "./index-rail.js";
import { setupLetterOpening } from "./letter.js";
import { setupOpening, setupProfileReveals } from "./opening.js";
import { createPageCurl } from "./page-turn.js";
import { anchoredMemoryOffset, flatMemoryScroll, isFlatMemoryPosition } from "./memory-position.js";

const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

/** @param {ScrollRestoration} mode */
export function setStoryScrollRestoration(mode) {
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.clearScrollMemory(mode);
}

export function mountStoryMotion(root, house) {
  gsap.registerPlugin(ScrollTrigger);

  const events = new AbortController();
  const signal = events.signal;
  const book = root.querySelector(".book");
  const stage = book.querySelector(".book-stage");
  const paper = book.querySelector(".book-paper");
  const timelinePage = paper.querySelector(".timeline-page");
  const ending = book.querySelector(".ending");
  const viewport = book.querySelector(".timeline-viewport");
  const track = book.querySelector(".timeline-track");
  const ribbon = track.querySelector("canvas");
  const memoryList = track.querySelector("[data-memories]");
  const previousButton = book.querySelector("[data-previous]");
  const nextButton = book.querySelector("[data-next]");
  const turnLink = book.querySelector("[data-turn]");
  const currentLabel = book.querySelector("[data-current]");
  const progress = book.querySelector(".timeline-progress");
  const hint = book.querySelector("[data-scroll-hint]");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const horizontalDistance = () =>
    Math.max(0, track.offsetWidth - viewport.clientWidth);
  let lenis, bookTrigger, bookTravel, openingScene, letterScene, clockScene, pageCurl, album;
  let desktopTimeline = false;
  let activeIndex = 0;
  let hasHorizontalTravel = false;
  let memoryCount = memoryList.children.length;

  function syncHint() {
    hint.textContent = desktopTimeline
      ? root.dataset.scrollLabel
      : root.dataset.swipeLabel;
  }

  function goToY(y, immediate = false, duration = 0.82) {
    if (root.hasAttribute("data-album-loading")) return;
    if (immediate) openingScene?.syncPosition(y);
    if (lenis) lenis.scrollTo(y, { immediate, duration });
    else
      window.scrollTo({
        top: y,
        behavior: immediate || reduce.matches ? "instant" : "smooth",
      });
  }

  function chapterPosition(section) {
    if (section === ending && bookTrigger)
      return (
        bookTrigger.start + bookTravel.turnStart + bookTravel.turnLength * 0.65
      );
    if (section === book && bookTrigger) return bookTrigger.start;
    return (
      letterScene?.positionFor(section) ??
      clockScene?.positionFor(section) ??
      section.getBoundingClientRect().top + window.scrollY
    );
  }

  function showProgress(value) {
    const ratio = clamp(value, 0, 1);
    activeIndex = Math.round(ratio * Math.max(0, memoryCount - 1));
    const label = String(memoryCount ? activeIndex + 1 : 0).padStart(2, "0");
    if (currentLabel.textContent !== label) currentLabel.textContent = label;
    progress.style.setProperty(
      "--progress",
      memoryCount ? (activeIndex + 1) / memoryCount : 0,
    );
    previousButton.disabled = activeIndex === 0;
    nextButton.disabled = activeIndex >= memoryCount - 1;
    turnLink.hidden = ratio < 0.985 && hasHorizontalTravel;
  }

  function revealItem(index, immediate = false) {
    const ratio = clamp(index / Math.max(1, memoryCount - 1), 0, 1);
    if (desktopTimeline && bookTrigger)
      goToY(
        flatMemoryScroll(bookTrigger.start, bookTravel, ratio),
        immediate,
      );
    else
      viewport.scrollTo({
        left: horizontalDistance() * ratio,
        behavior: immediate || reduce.matches ? "instant" : "smooth",
      });
  }

  function drawRibbon() {
    const width = track.offsetWidth;
    const height = ribbon.clientHeight;
    if (!width || !height || !memoryCount) return;
    const scale = Math.min(devicePixelRatio || 1, 2, 8192 / width);
    ribbon.width = Math.round(width * scale);
    ribbon.height = Math.round(height * scale);
    const context = ribbon.getContext("2d");
    if (!context) return;
    context.scale(scale, scale);
    const knots = [
      [-18, 106],
      ...Array.from(memoryList.children, (card) => [
        card.offsetLeft + card.offsetWidth / 2,
        card.offsetTop + 40,
      ]),
      [width + 20, 120],
    ];
    const color = getComputedStyle(root).getPropertyValue("--ribbon").trim();
    for (const [offset, thickness, paint] of [
      [2, 10, "#4e283c26"],
      [0, 8, color],
      [-2, 1, "#fff8efbc"],
    ]) {
      context.beginPath();
      context.moveTo(knots[0][0], knots[0][1] + offset);
      for (let index = 1; index < knots.length; index += 1) {
        const [x1, y1] = knots[index - 1];
        const [x2, y2] = knots[index];
        const span = x2 - x1;
        context.bezierCurveTo(
          x1 + span * 0.52,
          y1 + 118 + offset,
          x2 - span * 0.48,
          y2 + 111 + offset,
          x2,
          y2 + offset,
        );
      }
      context.lineWidth = thickness;
      context.strokeStyle = paint;
      context.stroke();
    }
    pageCurl?.invalidate();
  }

  const sizes = new ResizeObserver(drawRibbon);
  sizes.observe(track);
  previousButton.addEventListener("click", () => revealItem(activeIndex - 1), {
    signal,
  });
  nextButton.addEventListener("click", () => revealItem(activeIndex + 1), {
    signal,
  });
  viewport.addEventListener(
    "scroll",
    () => {
      if (!desktopTimeline)
        showProgress(viewport.scrollLeft / (horizontalDistance() || 1));
    },
    { passive: true, signal },
  );
  memoryList.addEventListener(
    "focusin",
    (event) => {
      const card = event.target.closest("[data-memory]");
      if (!card || !desktopTimeline) return;
      const frame = viewport.getBoundingClientRect();
      const bounds = card.getBoundingClientRect();
      if (bounds.left < frame.left || bounds.right > frame.right)
        revealItem(Number(card.dataset.memory), true);
    },
    { signal },
  );
  root.addEventListener(
    "click",
    (event) => {
      const link =
        event.target instanceof Element && event.target.closest('a[href^="#"]');
      if (
        !link ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      const target = root.querySelector(link.hash);
      if (!target) return;
      event.preventDefault();
      if (location.hash !== link.hash) {
        history.replaceState({ ...history.state, storyY: window.scrollY }, "", location.href);
        history.pushState({ ...history.state, storyY: chapterPosition(target) }, "", link.hash);
      }
      if (target === ending && bookTrigger)
        goToY(bookTrigger.end - 2, false, 1.7);
      else goToY(chapterPosition(target));
    },
    { signal },
  );

  window.addEventListener("popstate", (event) => {
    const target = document.getElementById(location.hash.slice(1) || "welcome");
    const y = event.state?.storyY;
    if (Number.isFinite(y)) goToY(y, true);
    else if (target && root.contains(target)) goToY(chapterPosition(target), true);
    house?.sync();
  }, {signal});

  const motion = gsap.matchMedia(root);
  motion.add(
    {
      animate: "(prefers-reduced-motion: no-preference)",
      wide: "(min-width: 781px) and (pointer: fine)",
      tall: "(min-height: 590px)",
      // Recalculate the letter when its profile panels switch columns.
      compactLetter: "(max-width: 640px)",
    },
    ({ conditions }) => {
      if (!conditions.animate) return;
      desktopTimeline = conditions.wide && conditions.tall;
      let tick;
      if (conditions.wide) {
        lenis = new Lenis({
          autoRaf: false,
          syncTouch: false,
          smoothWheel: true,
          virtualScroll: ({ deltaY, event }) => {
            if (root.hasAttribute("data-album-loading")) return false;
            if (
              event.target instanceof Element &&
              event.target.closest('[role="dialog"]')
            )
              return false;
            if (event.type !== "wheel") return true;
            return !clockScene?.usesNativeWheel(deltaY);
          },
        });
        lenis.on("scroll", ScrollTrigger.update);
        tick = (seconds) => lenis?.raf(seconds * 1000);
        gsap.ticker.add(tick);
      }
      openingScene = conditions.tall
        ? setupOpening(root, gsap, ScrollTrigger, goToY)
        : undefined;
      letterScene = conditions.tall
        ? setupLetterOpening(root, ScrollTrigger, house)
        : undefined;
      const cleanProfiles = letterScene
        ? undefined
        : setupProfileReveals(root, gsap);
      clockScene = conditions.tall ? setupClockScene(root, ScrollTrigger, house) : undefined;
      if (conditions.tall && house?.available) {
        book.classList.add("cinematic");
        book.classList.toggle("desktop-story", desktopTimeline);
        syncHint();
        paper.inert = true;
        ending.inert = true;
        album = setupAlbumEntrance(gsap, stage, paper, timelinePage, house);
        pageCurl = createPageCurl(stage, paper, timelinePage, viewport, ribbon);
        let distance = 0;
        let entrance = 0;
        let turn = 0;
        let lastSlide = -1;
        const playhead = { progress: 0 };
        const moveTrack = gsap.quickSetter(track, "x", "px");
        const easeTurn = gsap.parseEase("sine.inOut");
        function measure() {
          distance = horizontalDistance();
          hasHorizontalTravel = distance > 1;
          lastSlide = -1;
          const intro = Math.max(1500, stage.clientHeight * 2.18);
          const slide =
            desktopTimeline && distance > 1
              ? Math.max(650, distance * 1.12)
              : 0;
          const turnStart = intro + slide + (desktopTimeline ? 215 : 155);
          const turnLength = Math.max(860, stage.clientHeight * 1.15);
          bookTravel = {
            intro,
            slide,
            turnStart,
            turnLength,
            total: turnStart + turnLength + 100,
          };
        }
        measure();
        function renderEntrance(trigger, refresh = false) {
          house.measure({roomStart: trigger.start, roomEnd: trigger.start + bookTravel.intro * album.roomFraction, albumEnd: trigger.start + bookTravel.intro});
          const next = house.position.album;
          if (refresh) album.refresh(next);
          else if (next !== entrance) album.render(next);
          entrance = next;
          paper.inert = entrance < 1 || turn > 0 || paper.hasAttribute("data-house-page-waiting");
        }
        function renderBook(refresh = false) {
          const position = playhead.progress * bookTravel.total;
          if (desktopTimeline) {
            const slide = clamp(
              (position - bookTravel.intro) / (bookTravel.slide || 1),
              0,
              1,
            );
            if (slide !== lastSlide) {
              lastSlide = slide;
              moveTrack(-distance * slide);
              showProgress(slide);
            }
          }
          const nextTurn = clamp(
            (position - bookTravel.turnStart) / bookTravel.turnLength,
            0,
            1,
          );
          if (refresh) pageCurl.invalidate();
          if (nextTurn !== turn || (refresh && nextTurn > 0))
            pageCurl.render(easeTurn(nextTurn));
          pageCurl.prepare((nextTurn === 0 && position >= bookTravel.intro + bookTravel.slide) || nextTurn === 1);
          turn = nextTurn;
          book.toggleAttribute("data-book-turning", turn > 0);
          paper.inert = entrance < 1 || turn > 0 || paper.hasAttribute("data-house-page-waiting");
          ending.inert = turn < 0.94;
        }
        const animation = gsap.to(playhead, {
          progress: 1,
          ease: "none",
          onUpdate: renderBook,
        });
        bookTrigger = ScrollTrigger.create({
          trigger: book,
          pin: stage,
          start: "top top",
          end: () => {
            measure();
            return `+=${bookTravel.total}`;
          },
          animation,
          scrub: 0.84,
          anticipatePin: 1,
          onUpdate: renderEntrance,
          onRefresh(trigger) {
            renderEntrance(trigger, true);
            renderBook(true);
          },
        });
      }

      return () => {
        openingScene?.cleanup();
        openingScene = undefined;
        cleanProfiles?.();
        letterScene?.cleanup();
        clockScene?.cleanup();
        letterScene = undefined;
        clockScene = undefined;
        if (tick) gsap.ticker.remove(tick);
        lenis?.destroy();
        lenis = undefined;
        bookTrigger = undefined;
        album?.cleanup();
        album = undefined;
        pageCurl?.destroy();
        pageCurl = undefined;
        track.style.removeProperty("transform");
        desktopTimeline = false;
        paper.inert = false;
        ending.inert = false;
        book.classList.remove("cinematic", "desktop-story");
        book.removeAttribute("data-book-turning");
        syncHint();
      };
    },
  );

  const index = setupStoryIndex(
    root,
    ScrollTrigger,
    chapterPosition,
    goToY,
  );
  const drift = setupDrift(root, reduce, signal);
  root.addEventListener("house:fallback", () => motion.revert(), { signal });
  const initialFrame = requestAnimationFrame(() => {
    drawRibbon();
    ScrollTrigger.refresh();
    hasHorizontalTravel = horizontalDistance() > 1;
    if (!desktopTimeline) showProgress(0);
  });
  document.fonts?.ready.then(() => {
    if (!signal.aborted) {
      drawRibbon();
      ScrollTrigger.refresh();
    }
  });

  function settleScrubbedScenes() {
    ScrollTrigger.update();
    for (const trigger of ScrollTrigger.getAll()) {
      if (!root.contains(trigger.trigger)) continue;
      const tween = trigger.getTween();
      if (typeof tween?.progress === "function") tween.progress(1);
    }
  }

  return {
    finishStartup() {
      ScrollTrigger.refresh();
      lenis?.resize();
      const restoredY = Number(root.dataset.albumRestoreY);
      delete root.dataset.albumRestoreY;
      if (restoredY > 0) { goToY(restoredY, true); settleScrubbedScenes(); house?.sync(); return; }
      const chapter = document.getElementById(window.location.hash.slice(1));
      if (chapter && root.contains(chapter)) {
        goToY(chapterPosition(chapter), true);
        settleScrubbedScenes();
      }
    },
    capturePosition: index.capturePosition,
    updateLanguage(position, keepWelcome = false, changedLocale = false) {
      syncHint();
      drift.sync();
      ScrollTrigger.refresh();
      lenis?.resize();
      index.restorePosition(position);
      // Bring scrubbed scenes to the restored scroll position in this frame.
      settleScrubbedScenes();
      if (changedLocale) album?.restartWorker();
      if (keepWelcome) openingScene?.retainRestingTitle();
      drawRibbon();
    },
    captureMemoryView() {
      const y = window.scrollY;
      const elapsed = bookTrigger ? y - bookTrigger.start : -1;
      const flat = bookTrigger && isFlatMemoryPosition(elapsed, bookTravel);
      const frame = viewport.getBoundingClientRect();
      const center = (frame.left + frame.right) / 2;
      let nearest = null;
      Array.from(memoryList.children).forEach((node, item) => {
        const card = node.querySelector("[data-edit-memory]");
        if (!card) return;
        const { left, right } = card.getBoundingClientRect();
        if (right <= frame.left || left >= frame.right) return;
        const distance = Math.abs((left + right) / 2 - center);
        if (!nearest || distance < nearest.distance)
          nearest = { id: card.dataset.editMemory, item, left, distance };
      });
      return {
        id: nearest?.id,
        item: nearest?.item ?? activeIndex,
        left: nearest?.left,
        position: index.capturePosition(),
        flat: Boolean(flat),
      };
    },
    revealMemory(id, bringIntoView = true) {
      const item = [...memoryList.children].findIndex((node) => node.querySelector("[data-edit-memory]")?.dataset.editMemory === id);
      if (item < 0) return;
      if (bringIntoView && bookTrigger && !desktopTimeline &&
        (window.scrollY < bookTrigger.start + bookTravel.intro || window.scrollY >= bookTrigger.start + bookTravel.turnStart)) {
        goToY(Math.ceil(bookTrigger.start + bookTravel.intro + 1), true);
      } else if (bringIntoView && !bookTrigger && (book.getBoundingClientRect().top > innerHeight || book.getBoundingClientRect().bottom < 0)) {
        goToY(chapterPosition(book), true);
      }
      revealItem(item, true);
      settleScrubbedScenes();
    },
    updateMemories(previous) {
      memoryCount = memoryList.children.length;
      hasHorizontalTravel = horizontalDistance() > 1;
      if (!previous) viewport.scrollLeft = 0;
      const inside =
        bookTrigger &&
        window.scrollY >= bookTrigger.start + bookTravel.intro &&
        window.scrollY <= bookTrigger.end;
      drawRibbon();
      ScrollTrigger.refresh();
      if (previous) {
        const cards = [...memoryList.querySelectorAll("[data-edit-memory]")];
        const same = cards.findIndex((card) => card.dataset.editMemory === previous.id);
        const item = same >= 0 ? same : Math.min(previous.item, Math.max(0, memoryCount - 1));
        let ratio = item / Math.max(1, memoryCount - 1);
        const card = cards[item];
        const distance = horizontalDistance();
        if (card && previous.left !== undefined && distance > 0) {
          const offset = anchoredMemoryOffset(card.getBoundingClientRect().left, track.getBoundingClientRect().left,
            viewport.getBoundingClientRect().left + viewport.clientLeft, previous.left, distance);
          ratio = offset / distance;
        }
        if (!previous.flat) index.restorePosition(previous.position);
        if (previous.flat && desktopTimeline && bookTrigger) {
          goToY(flatMemoryScroll(bookTrigger.start, bookTravel, ratio), true);
        } else if (!desktopTimeline) {
          if (previous.flat && bookTrigger) {
            goToY(Math.max(Math.ceil(bookTrigger.start + bookTravel.intro + 1),
              Math.min(Math.floor(bookTrigger.start + bookTravel.turnStart - 1), window.scrollY)), true);
          }
          viewport.scrollTo({ left: distance * ratio, behavior: "instant" });
        }
        showProgress(ratio);
        settleScrubbedScenes();
        return;
      }
      if (inside)
        goToY(Math.ceil(bookTrigger.start + bookTravel.intro + 1), true);
      showProgress(0);
    },
    destroy() {
      events.abort();
      cancelAnimationFrame(initialFrame);
      sizes.disconnect();
      drift.destroy();
      index.destroy();
      motion.revert();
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
    toggle.textContent = paused || reduce.matches ? root.dataset.playLabel : root.dataset.pauseLabel;
  }
  toggle.addEventListener("click", () => { paused = !paused; sync(); }, {signal});
  reduce.addEventListener("change", sync, {signal});
  sync();
  return { sync, destroy() { root.removeAttribute("data-background-paused"); } };
}
