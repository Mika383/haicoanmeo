import { rightPageBounds } from "../night-room/camera.js";
import { createNightRail } from "./night-rail.js";

const read = 3.44;
const range = (value) => Math.max(0, Math.min(1, value));
const ease = (value) => (1 - Math.cos(Math.PI * range(value))) / 2;

export function setupAlbumEntrance(gsap, stage, paper, page) {
  const root = stage.closest(".story-app");
  const scene = stage.querySelector(".album-entrance");
  const poster = scene.querySelector(".night-room-poster");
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

  let size, bounds, client, startJob, idleJob, quietTimer, retiredCanvas;
  let progress = 0;
  let renderedProgress = 0;
  let visible = false;
  let near = false;
  let covered = false;
  let failed = false;
  let loadRevision = 0;
  let loading = false;
  let hasPoster = false;
  let paintedProgress;
  let readingPage = null;

  function workReady() {
    return !signal.aborted && !root.hasAttribute("data-album-loading");
  }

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

  function discardRetiredFrame() {
    retiredCanvas?.remove();
    retiredCanvas = undefined;
  }

  function syncCanvas() {
    const active = visible && !covered && !document.hidden;
    root.toggleAttribute("data-night-entrance", active);
    rail.update(active, readingPage);
    scene.toggleAttribute("data-night-covered", covered);
    if (retiredCanvas && (!active || Math.abs(progress - paintedProgress) >= 0.025)) {
      discardRetiredFrame();
    }
    if (active) client?.frame(progress, size);
    else client?.pause();
  }

  function render(value) {
    renderedProgress = value;
    sequence.progress(value, true);
    const time = sequence.time();
    progress = range(time / read);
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
      const opacity = ease((time - read - 0.05) / 0.08);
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

  function preloadPoster() {
    if (hasPoster) return;
    hasPoster = true;
    const picture = document.createElement("picture");
    const portrait = document.createElement("source");
    portrait.media = "(orientation: portrait)";
    portrait.srcset = "/story/night-room/room-portrait.webp";
    const image = document.createElement("img");
    image.alt = "";
    image.fetchPriority = "low";
    image.decoding = "async";
    picture.append(portrait, image);
    image.src = "/story/night-room/room-wide.webp";
    poster.append(picture);
    void image.decode().catch(() => {});
  }

  function fallback() {
    failed = true;
    loading = false;
    loadingWatch.disconnect();
    scene.removeAttribute("data-night-painted");
    discardRetiredFrame();
    client?.dispose();
    client = undefined;
  }

  function cancelStart() {
    if (idleJob !== undefined) window.cancelIdleCallback(idleJob);
    if (startJob !== undefined) window.clearTimeout(startJob);
    idleJob = startJob = undefined;
  }

  function start() {
    cancelStart();
    if (!workReady() || client || loading || failed || document.hidden) return;
    loading = true;
    const revision = ++loadRevision;
    void import("../night-room/client.js").then(({ connectNightRoom }) => {
      if (signal.aborted || revision !== loadRevision) return;
      if (document.hidden) {
        loading = false;
        return;
      }
      client = connectNightRoom(scene, { size, logo: scene.dataset.nightLogo }, (frame) => {
        if (covered || (frame.initialSize
          ? progress !== 0 || frame.initialSize !== size
          : !visible)) return;
        paintedProgress = frame.progress;
        bounds = frame.bounds;
        if (!scene.hasAttribute("data-night-painted")) {
          scene.toggleAttribute("data-night-fade", progress > 0.02 && !retiredCanvas);
          discardRetiredFrame();
          scene.setAttribute("data-night-painted", "");
        }
      }, fallback);
      if (quietTimer !== undefined) client?.priority(true);
      syncCanvas();
    }).catch(() => {
      if (!signal.aborted && revision === loadRevision) fallback();
    });
  }

  function queueStart() {
    if (!workReady()) return;
    preloadPoster();
    if (client || loading || failed || document.hidden) return;
    if (near) start();
    else if (idleJob === undefined && startJob === undefined) {
      if (typeof window.requestIdleCallback === "function") {
        idleJob = window.requestIdleCallback(start, { timeout: 250 });
      } else {
        startJob = window.setTimeout(start, 250);
      }
    }
  }

  function noteScroll() {
    rail.update(visible && !covered && !document.hidden, readingPage);
    // Pace background GPU submissions while another chapter is moving.
    if (quietTimer === undefined) client?.priority(true);
    window.clearTimeout(quietTimer);
    quietTimer = window.setTimeout(() => {
      quietTimer = undefined;
      client?.priority(false);
    }, 130);
  }

  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting && entry.intersectionRatio > 0;
    syncCanvas();
  }, { threshold: [0, 0.001] });
  const proximity = new IntersectionObserver(([entry]) => {
    near = entry.isIntersecting;
    if (near) {
      queueStart();
    }
  }, { rootMargin: "1400px 0px" });
  const loadingWatch = new MutationObserver(queueStart);
  const logoWatch = new MutationObserver(() => client?.logo(scene.dataset.nightLogo));
  visibility.observe(stage);
  proximity.observe(stage);
  loadingWatch.observe(root, { attributeFilter: ["data-album-loading"] });
  logoWatch.observe(scene, { attributeFilter: ["data-night-logo"] });
  window.addEventListener("scroll", noteScroll, { passive: true, signal });
  document.addEventListener("visibilitychange", () => {
    syncCanvas();
    client?.priority(quietTimer !== undefined);
    queueStart();
  }, { signal });

  scene.hidden = false;
  refresh();
  queueStart();
  return {
    render,
    refresh,
    restartWorker() {
      if (failed || (!loading && !client)) return;
      loadRevision++;
      loading = false;
      if (client) {
        const keepFrame = visible && !covered && scene.hasAttribute("data-night-painted");
        const previous = client.dispose(keepFrame);
        if (keepFrame) {
          discardRetiredFrame();
          retiredCanvas = previous;
          retiredCanvas.dataset.nightRetired = "";
        }
        client = undefined;
      }
      scene.removeAttribute("data-night-painted");
      queueStart();
    },
    cleanup() {
      scope.abort();
      visibility.disconnect();
      proximity.disconnect();
      loadingWatch.disconnect();
      logoWatch.disconnect();
      cancelStart();
      window.clearTimeout(quietTimer);
      client?.dispose();
      discardRetiredFrame();
      rail.dispose();
      paperShadow.remove();
      sequence.revert();
      poster.replaceChildren();
      scene.removeAttribute("data-night-painted");
      scene.removeAttribute("data-night-fade");
      scene.removeAttribute("data-night-covered");
      root.removeAttribute("data-night-entrance");
      surface.style.removeProperty("opacity");
      surface.style.removeProperty("clip-path");
      surface.style.removeProperty("--album-paper-tint");
      surface.style.removeProperty("--album-paper-warmth");
      surface.removeAttribute("data-album-paper-visible");
      scene.hidden = true;
    },
  };
}
