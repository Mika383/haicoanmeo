export function setupStoryIndex(
  root,
  ScrollTrigger,
  getChapterPosition,
  goToY,
) {
  const clamp = (x, min, max) => Math.min(Math.max(x, min), max);
  const events = new AbortController();
  const signal = events.signal;
  const index = root.querySelector(".story-index");
  const scrollbar = index.querySelector(".story-scrollbar");
  const thumb = index.querySelector(".story-scrollbar-thumb");
  const links = [...index.querySelectorAll(".story-index-list a")];
  const chapters = links.map((link) => root.querySelector(link.hash));
  let positions = [];
  let activeChapter = -1;
  let frame = 0;
  let maxScroll = 0;
  let thumbHeight = 0;
  let thumbTravel = 0;
  let drag;

  function render() {
    frame = 0;
    const scroll = window.scrollY;
    const ratio = clamp(scroll / (maxScroll || 1), 0, 1);
    const cursor = scroll + Math.min(window.innerHeight * 0.26, 225, scroll);
    const atBottom = maxScroll > 0 && maxScroll - scroll < 2;
    const active = atBottom
      ? chapters.length - 1
      : Math.max(
          0,
          positions.findLastIndex((start) => cursor >= start),
        );

    if (active !== activeChapter) {
      links[activeChapter]?.removeAttribute("aria-current");
      links[active].setAttribute("aria-current", "location");
      activeChapter = active;
    }

    const percent = Math.round(100 * ratio);
    const valueText = `${percent}% · ${links[active].textContent.trim()}`;
    if (scrollbar.getAttribute("aria-valuetext") !== valueText) {
      scrollbar.setAttribute("aria-valuenow", String(percent));
      scrollbar.setAttribute("aria-valuetext", valueText);
    }
    thumb.style.transform = `translate3d(0,${ratio * thumbTravel}px,0)`;
    index.style.setProperty("--scroll-progress", ratio);
  }

  function requestRender() {
    if (!frame) frame = requestAnimationFrame(render);
  }

  function measure() {
    const documentHeight = document.documentElement.scrollHeight;
    const trackHeight = scrollbar.clientHeight;
    maxScroll = Math.max(0, documentHeight - window.innerHeight);
    thumbHeight = clamp(
      (trackHeight * window.innerHeight) / (documentHeight || 1),
      38,
      Math.max(38, trackHeight),
    );
    thumbTravel = Math.max(0, trackHeight - thumbHeight);
    thumb.style.height = `${thumbHeight}px`;
    positions = chapters.map(getChapterPosition);
    links.forEach((link, entry) => {
      const progress = clamp(positions[entry] / (maxScroll || 1), 0, 1);
      link.parentElement.style.setProperty(
        "--chapter-start",
        `${thumbHeight / 2 + progress * thumbTravel}px`,
      );
    });
    requestRender();
  }

  function scrollToPointer(clientY) {
    const ratio = clamp(
      (clientY - scrollbar.getBoundingClientRect().top - drag.offset) /
        (thumbTravel || 1),
      0,
      1,
    );
    goToY(ratio * maxScroll, true);
  }

  scrollbar.addEventListener(
    "pointerdown",
    (event) => {
      if (!event.isPrimary || event.button !== 0 || !maxScroll) return;
      const bounds = thumb.getBoundingClientRect();
      const grabbedThumb =
        event.clientY >= bounds.top && event.clientY <= bounds.bottom;
      drag = {
        pointer: event.pointerId,
        offset: grabbedThumb ? event.clientY - bounds.top : thumbHeight / 2,
      };
      scrollbar.focus({ preventScroll: true });
      scrollbar.setPointerCapture(event.pointerId);
      scrollbar.classList.add("is-dragging");
      if (!grabbedThumb) scrollToPointer(event.clientY);
    },
    { signal },
  );
  scrollbar.addEventListener(
    "pointermove",
    (event) => {
      if (drag?.pointer === event.pointerId) scrollToPointer(event.clientY);
    },
    { signal },
  );
  scrollbar.addEventListener(
    "lostpointercapture",
    () => {
      drag = undefined;
      scrollbar.classList.remove("is-dragging");
    },
    { signal },
  );
  scrollbar.addEventListener(
    "keydown",
    (event) => {
      const page = window.innerHeight * 0.87;
      const keys = {
        ArrowUp: -45,
        ArrowDown: 45,
        PageUp: -page,
        PageDown: page,
      };
      if (event.key === "Home") goToY(0, true);
      else if (event.key === "End") goToY(maxScroll, true);
      else if (Object.hasOwn(keys, event.key))
        goToY(clamp(window.scrollY + keys[event.key], 0, maxScroll), true);
      else return;
      event.preventDefault();
    },
    { signal },
  );

  window.addEventListener("scroll", requestRender, { passive: true, signal });
  window.addEventListener("resize", measure, { passive: true, signal });
  ScrollTrigger.addEventListener("refresh", measure);
  const observer = new ResizeObserver(measure);
  observer.observe(root);
  document.fonts?.ready.then(() => {
    if (!signal.aborted) measure();
  });

  index.classList.add("is-ready");
  document.documentElement.classList.add("has-story-scrollbar");
  measure();

  function boundsFor(chapter) {
    const start = chapter === 0 ? 0 : clamp(positions[chapter], 0, maxScroll);
    const end = clamp(positions[chapter + 1] ?? maxScroll, start, maxScroll);
    return { start, end };
  }

  return {
    capturePosition() {
      const y = window.scrollY;
      const chapter = Math.max(0, positions.findLastIndex((start) => y >= start));
      const { start, end } = boundsFor(chapter);
      return { chapter, progress: clamp((y - start) / (end - start || 1), 0, 1) };
    },
    restorePosition(position) {
      if (position) {
        const { start, end } = boundsFor(position.chapter);
        goToY(start + (end - start) * position.progress, true);
      }
      cancelAnimationFrame(frame);
      render();
    },
    destroy() {
      events.abort();
      observer.disconnect();
      cancelAnimationFrame(frame);
      ScrollTrigger.removeEventListener("refresh", measure);
      document.documentElement.classList.remove("has-story-scrollbar");
      index.classList.remove("is-ready");
    },
  };
}
