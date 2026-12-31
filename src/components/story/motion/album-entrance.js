import { rightPageBounds } from "../night-room/camera.js";
import { createNightRail } from "./night-rail.js";

const read = 3.44;
const range = (value) => Math.max(0, Math.min(1, value));
const ease = (value) => (1 - Math.cos(Math.PI * range(value))) / 2;

export function setupAlbumEntrance(gsap, stage, paper, page, house) {
  const root = stage.closest(".story-app");
  const scene = stage.querySelector(".album-entrance");
  const hint = scene.querySelector(".album-entrance-hint");
  const surface = paper.querySelector(".album-page-surface");
  const paperShadow = document.createElement("div");
  paperShadow.className = "album-page-shadow";
  paperShadow.setAttribute("aria-hidden", "true");
  surface.before(paperShadow);
  const rail = createNightRail(root, stage);
  const heading = page.querySelector(".timeline-heading");
  const viewport = page.querySelector(".timeline-viewport");
  const controls = page.querySelector(".timeline-controls");
  const scope = new AbortController();
  const { signal } = scope;
  const coarse = matchMedia("(pointer: coarse), (max-width: 600px)");
  const initial = { immediateRender: true };
  const settle = { autoAlpha: 1, y: 0, duration: 0.26, ease: "power2.out" };
  const sequence = gsap.timeline({ paused: true, defaults: { ease: "sine.inOut" } })
    .set([...heading.children, viewport, controls], { autoAlpha: 0, y: 21, ...initial }, 0)
    .set(hint, { autoAlpha: 1, ...initial }, 0)
    .to(hint, { autoAlpha: 0, duration: 0.35 }, 0.18)
    .addLabel("read", read)
    .to([...heading.children], { ...settle, stagger: 0.05 }, "read+=.50")
    .to(viewport, { ...settle }, "read+=.59")
    .to(controls, { ...settle }, "read+=.66");

  let size, bounds;
  let renderedProgress = 0, covered = false, readingPage = null;
  function measure() {
    const next = {
      width: Math.max(1, stage.clientWidth),
      height: Math.max(1, stage.clientHeight),
      dpr: window.devicePixelRatio || 1,
      mobile: coarse.matches,
    };
    if (size && Object.keys(next).every((key) => size[key] === next[key])) return;
    size = next;
    bounds = rightPageBounds(size.width, size.height);
  }

  function syncCanvas() {
    const active = !covered && window.scrollY >= house.geometry.duskEnd && window.scrollY <= house.geometry.roomEnd + innerHeight;
    root.toggleAttribute("data-night-entrance", active);
    rail.update(active, readingPage);
    scene.toggleAttribute("data-night-covered", covered);
  }
  function render(value) {
    renderedProgress = value;
    sequence.progress(value, true);
    const time = sequence.time();
    const waitingForPaper = time >= read && !(house.lastPaint?.request.act === "night" && house.lastPaint.request.progress >= .999);
    paper.toggleAttribute("data-house-page-waiting", waitingForPaper);
    const unfold = ease((time - read - 0.13) / 0.45);
    covered = unfold >= 1;
    if (time >= read) {
      const fraction = 1 - unfold;
      // A fractional pixel overlap covers the antialiasing at the paper edge.
      const inset = [
        bounds.top - 0.5,
        size.width - bounds.right - 0.5,
        size.height - bounds.bottom - 0.5,
        bounds.left - 0.5,
      ].map((edge) => edge * fraction >= 1 ? edge * fraction : 0);
      covered = inset.every((edge) => edge === 0);
      const edges = inset.join("px ") + "px";
      const opacity = house.lastPaint?.request.act === "night" && house.lastPaint.request.progress >= .999
        ? ease((time - read - 0.05) / 0.08) : 0;
      surface.toggleAttribute("data-album-paper-visible", opacity > 0);
      surface.style.clipPath = "inset(" + edges + ")";
      surface.style.opacity = opacity;
      surface.style.setProperty("--album-paper-tint", 1 - ease((time - read - 0.13) / 0.42));
      surface.style.setProperty("--album-paper-warmth", `${100 * ease((time - read - 0.13) / 0.21)}%`);
      paperShadow.hidden = covered || unfold <= 0;
      if (!paperShadow.hidden) {
        paperShadow.style.inset = edges;
        paperShadow.style.opacity = ease(unfold / 0.14) * (1 - ease((unfold - 0.83) / 0.17));
      }
      const [top, right, bottom, left] = inset;
      const tone = time < read + 0.27 ? "lit" : time < read + 0.50 ? "shaded" : "";
      readingPage = opacity > 0.5 ? { top, right, bottom, left, tone } : null;
    } else {
      surface.style.opacity = "0";
      surface.removeAttribute("data-album-paper-visible");
      paperShadow.hidden = true;
      readingPage = null;
    }
    syncCanvas();
  }

  function refresh(value = renderedProgress) {
    measure();
    render(value);
  }

  const unpaint = house.onRoomPaint((frame) => {
    if (frame.pageBounds) bounds = frame.pageBounds;
    render(renderedProgress);
    paper.inert = renderedProgress < 1 || paper.hasAttribute("data-house-page-waiting") || stage.closest(".book").hasAttribute("data-book-turning");
  });
  const visibility = () => syncCanvas();
  window.addEventListener("scroll", visibility, {passive: true, signal});
  scene.hidden = false;
  refresh();
  return {
    render, refresh, roomFraction: read / sequence.duration(),
    restartWorker() { house.sync(); },
    cleanup() {
      scope.abort(); unpaint(); rail.dispose(); paperShadow.remove(); sequence.revert();
      root.removeAttribute("data-night-entrance");
      scene.removeAttribute("data-night-covered"); scene.hidden = true;
      for (const property of ["opacity", "clip-path", "--album-paper-tint", "--album-paper-warmth"]) surface.style.removeProperty(property);
      surface.removeAttribute("data-album-paper-visible");
      paper.removeAttribute("data-house-page-waiting");
    },
  };
}
