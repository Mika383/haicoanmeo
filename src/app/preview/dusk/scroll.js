import Lenis from "lenis";
import { createDuskTransition, duskScrollScreens } from "../../../components/story/night-room/dusk-transition.js";

export function mountDuskPreview(root, options = {}) {
  const stage = root.querySelector("[data-dusk-stage]");
  const track = root.querySelector(".dusk-scroll-track");
  const animate = matchMedia("(min-height: 590px) and (prefers-reduced-motion: no-preference)");
  const room = createDuskTransition(stage, { logo: "/brand/logo-icon.webp", ...options });
  const clockHold = 0.22;
  const albumTravel = 2.24;
  track.style.setProperty("--dusk-total", clockHold + duskScrollScreens + albumTravel + 1);
  let lenis;
  let timer;
  let frame = 0;
  let start = 0;
  let height = 1;

  function read() {
    frame = 0;
    const screens = (scrollY - start) / height - clockHold;
    const progress = screens < 0 ? -1
      : screens < duskScrollScreens ? screens / duskScrollScreens - 1
      : Math.min(1, (screens - duskScrollScreens) / albumTravel);
    room.render(progress, root.dataset.duskTheme === "dark");
  }
  function request() {
    if (!frame) frame = requestAnimationFrame(read);
  }
  function measure() {
    start = track.getBoundingClientRect().top + scrollY;
    height = stage.clientHeight || 1;
    request();
  }
  function scroll() {
    if (timer === undefined) room.visibility(true);
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      room.visibility(false);
    }, 140);
    request();
  }
  function updateMotion() {
    lenis?.destroy();
    lenis = animate.matches && new Lenis({ autoRaf: true, syncTouch: false, smoothWheel: true });
    measure();
  }
  const observer = new ResizeObserver(measure);
  observer.observe(stage);
  const theme = new MutationObserver(request);
  theme.observe(root, { attributeFilter: ["data-dusk-theme"] });
  window.addEventListener("scroll", scroll, { passive: true });
  animate.addEventListener("change", updateMotion);
  updateMotion();

  return () => {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    window.removeEventListener("scroll", scroll);
    animate.removeEventListener("change", updateMotion);
    observer.disconnect();
    theme.disconnect();
    lenis?.destroy();
    room.dispose();
  };
}
