import Lenis from "lenis";
import type { gsap } from "gsap";
import { setupWelcomeWords } from "../motion/welcome-words.js";
import { clamp, openingOverlayMatrix, openingPin, smooth, welcomeStop, type OpeningSize, type OpeningTheme } from "./path";
import { mountOpeningSurface } from "./surface";

type Options = {
  fallback?: boolean;
  onStatus?: Parameters<typeof mountOpeningSurface>[3];
};

export function mountPreview(root: HTMLElement, options: Options = {}) {
  const stage = root.querySelector<HTMLElement>("[data-stage]")!;
  const control = root.querySelector<HTMLElement>("[data-pull]")!;
  const pull = root.querySelector<HTMLAnchorElement>("[data-pull-button]")!;
  const pullCord = control.querySelector<HTMLElement>(".os-cord")!;
  const hint = control.querySelector<HTMLElement>("p")!;
  const section = root.querySelector<HTMLElement>("[data-welcome]")!;
  const copy = root.querySelector<HTMLElement>(".os-copy")!;
  const eyebrow = root.querySelector<HTMLElement>("[data-eyebrow]")!;
  const title = root.querySelector<HTMLElement>("#welcome-title")!;
  const byline = root.querySelector<HTMLElement>("[data-byline]")!;
  const album = root.querySelector<HTMLAnchorElement>("[data-album]")!;
  const cover = root.querySelector<HTMLElement>("[data-cover]")!;
  const toggle = root.querySelector<HTMLButtonElement>("[data-theme-toggle]")!;
  const end = root.querySelector<HTMLElement>("#about-us")!;
  const motion = (window as Window & { gsap?: typeof gsap }).gsap;
  const reduce = matchMedia("(prefers-reduced-motion: reduce), (max-height: 589px)");
  const handlers = new AbortController();
  const {signal} = handlers;
  const glyphs = [...title.querySelectorAll<HTMLElement>("[data-welcome-word]")];
  const count = glyphs.length;
  const glyphOpacity = new MutationObserver(entries => {
    for (const {target} of entries) {
      if (target instanceof HTMLElement) target.toggleAttribute("data-ink",Number(target.style.opacity) >= .80);
    }
  });
  let animation: ReturnType<typeof setupWelcomeWords> | undefined;
  let lenis: Lenis | undefined;
  let surface: ReturnType<typeof mountOpeningSurface>;
  let progress = -1;
  let travel = 1;
  let rootTop = 0;
  let base = 1;
  let size: OpeningSize;
  let theme: OpeningTheme = root.dataset.theme === "dark" ? "dark" : "light";
  let previousCount = -1;
  let pinOffset = {x:0,y:0};
  let dragging: { y: number; from: number; moved: boolean } | undefined;
  let ignoreClick = false;
  let openingTarget = false;
  let deferredStart = 0;
  let resizeFrame = 0;
  let releaseFrame = 0;

  function currentY() {
    return window.scrollY-rootTop;
  }

  function paint(next: number, immediate = false) {
    const p = clamp(next);
    if (progress === p && !immediate) return;
    const previousProgress=progress;
    progress = p;
    stage.style.setProperty("--blind-opacity",String(.996*(1-smooth(.035,.30,p))));
    stage.style.setProperty("--blind-lift",`${-101*smooth(0,.31,p)}%`);
    stage.style.setProperty("--wood",String(Math.max(.004,smooth(.85,1,p))));
    if (p>=.90 || previousProgress>=.90) {
      stage.style.setProperty("--desk-light",String(Math.max(.001,smooth(.926,1,p))));
    }
    const pullProgress = smooth(0,.125,p);
    control.style.transform = `translate3d(0,${-72*pullProgress}px,0)`;
    const pullOpacity = String(Math.max(.001,1-pullProgress));
    pull.style.opacity = pullOpacity;
    pullCord.style.opacity = pullOpacity;
    hint.style.visibility = p < .047 ? "visible" : "hidden";
    const controlHidden = p > .112 && !dragging;
    control.classList.toggle("os-inactive",controlHidden);
    if (!openingTarget) pull.tabIndex = controlHidden ? -1 : 0;
    const copyExit = smooth(.828,.866,p);
    const overlay = openingOverlayMatrix(p,size);
    const copyY = -size.height*.07*copyExit;
    const copyActive = p >= .544 && p < .866;
    const restingEnd = p === 1;
    section.style.opacity = p >= .544 && !restingEnd ? "1" : ".001";
    if (restingEnd || !overlay) {
      section.style.removeProperty("transform");
      section.style.removeProperty("transform-origin");
    } else {
      section.style.transformOrigin = "0 0";
      section.style.transform = `matrix3d(${overlay.join(",")})`;
    }
    if (p <= .80 || restingEnd) copy.style.removeProperty("transform");
    else copy.style.transform = `translate3d(0,${copyY}px,0)`;
    // Lift the ink a little and let it fade out before the hanging lights reach it.
    copy.style.opacity = p < .544 || restingEnd ? "1" : copyActive ? String(1-copyExit) : "0";
    // Clip the eyebrow in instead of fading its glyphs through the sky.
    const eyebrowReveal = smooth(.544,.576,p);
    eyebrow.style.clipPath = `inset(-6px ${(1-eyebrowReveal)*100}% -6px -4px)`;
    const first = base*.742;
    const spacing = Math.min(size.height*66/900,size.height*.4/Math.max(1,count-1));
    const visibleCount = p >= welcomeStop ? count :
      p*travel < first ? 0 : Math.min(count,Math.floor((p*travel-first)/spacing)+1);
    if (animation && (immediate || visibleCount !== previousCount)) {
      animation.update(visibleCount, immediate || p >= welcomeStop);
      previousCount = visibleCount;
    }
    const coverReveal = smooth(.647,.752,p);
    cover.style.opacity = coverReveal > .09 || !copyActive ? "1" : ".001";
    const swing = Math.sin(coverReveal * Math.PI * 2.6) * (1 - coverReveal) * 1.75;
    cover.style.setProperty("--paper-angle",`${-3 + swing}deg`);
    const attachment = restingEnd ? 0 : smooth(.80,.84,p);
    cover.style.transform = `translate3d(${pinOffset.x*attachment}px,${25*(1-coverReveal)+pinOffset.y*attachment}px,0)`;
    const bylineReveal = smooth(.702,.766,p);
    byline.style.opacity = bylineReveal > .12 || !copyActive ? "1" : ".001";
    byline.style.transform = `translate3d(0,${10*(1-bylineReveal)}px,0)`;
    const albumReveal = smooth(.735,.787,p);
    album.style.opacity = albumReveal > .12 || !copyActive ? "1" : ".001";
    album.style.transform = `translate3d(0,${10*(1-albumReveal)}px,0)`;
    section.inert = !copyActive;
    const albumVisible = p >= .768 && copyActive;
    album.tabIndex = albumVisible ? 0 : -1;
    album.style.pointerEvents = albumVisible ? "auto" : "none";
    surface?.frame(p,size,theme);
  }

  function scheduleSurface(delay: number) {
    if (surface || options.fallback || reduce.matches) return;
    clearTimeout(deferredStart);
    deferredStart = window.setTimeout(startSurface,delay);
  }

  function sync() {
    const next = clamp(currentY()/travel);
    if (next !== progress) scheduleSurface(480);
    paint(next);
  }

  function measureTitle() {
    if (!motion) return;
    title.removeAttribute("data-welcome-resting");
    animation ??= setupWelcomeWords(title,motion);
    animation.measure(Math.min(120,size.height*.125,size.width*.16));
    previousCount = -1;
  }

  function startSurface() {
    if (options.fallback || reduce.matches || surface) return;
    surface = mountOpeningSurface(stage,size,theme,options.onStatus);
    surface?.frame(Math.max(0,progress),size,theme);
  }

  function sizeLayout() {
    rootTop = window.scrollY+root.getBoundingClientRect().top;
    size = { width:stage.clientWidth, height:stage.clientHeight, mobile:stage.clientWidth < 700 };
    // Measure only on resize, with the resting sheet restored. The attachment
    // is near the clip tip, 3px below its top, including both CSS rotations.
    section.style.transform = "none";
    cover.style.transform = "none";
    cover.style.setProperty("--paper-angle","-3deg");
    const clip = cover.querySelector<HTMLElement>(".os-clip")!;
    const box = clip.getBoundingClientRect(), viewport = stage.getBoundingClientRect();
    const angle = 4*Math.PI/180;
    const pin = openingPin(welcomeStop,size);
    pinOffset = {
      x:pin.x-(box.x+box.width/2-viewport.x+Math.sin(angle)*13),
      y:pin.y-(box.y+box.height/2-viewport.y-Math.cos(angle)*13),
    };
    base = Math.max(1740,size.height*2.12);
    travel = Math.ceil(base+size.height*.55);
    root.style.setProperty("--travel",travel+"px");
    measureTitle();
    paint(currentY()/travel,true);
  }

  function mode() {
    lenis?.destroy();
    lenis = undefined;
    surface?.dispose();
    surface = undefined;
    clearTimeout(deferredStart);
    root.toggleAttribute("data-static",reduce.matches);
    if (reduce.matches) {
      animation?.cleanup();
      title.setAttribute("data-welcome-resting","");
      section.inert = false;
      pull.tabIndex = 0;
      album.tabIndex = 0;
      return;
    }
    lenis = new Lenis({autoRaf:true, smoothWheel:true, anchors:false});
    lenis.on("scroll",sync);
    sizeLayout();
    scheduleSurface(1020);
  }

  function finishPull(keyboard: boolean) {
    const done = () => {
      paint(welcomeStop,true);
      openingTarget = false;
      pull.tabIndex = -1;
      if (keyboard) title.focus({preventScroll:true});
    };
    if (reduce.matches) {
      title.scrollIntoView({block:"center",behavior:"instant"});
      if (keyboard) title.focus({preventScroll:true});
      return;
    }
    openingTarget = true;
    lenis?.scrollTo(window.scrollY-currentY()+Math.ceil(travel*welcomeStop),{
      duration:1.85, easing: t => t*t*(3-2*t), onComplete:done,
    });
  }

  root.setAttribute("data-mounted","");
  if (motion) {
    root.setAttribute("data-title-motion","");
    for (const glyph of glyphs) glyphOpacity.observe(glyph,{attributeFilter:["style"]});
  }
  mode();
  document.fonts.ready.then(() => {
    if (!signal.aborted && !reduce.matches) {
      measureTitle();
      paint(Math.max(0,progress),true);
    }
  });
  reduce.addEventListener("change",mode,{signal});
  window.addEventListener("wheel",() => scheduleSurface(480),{capture:true,passive:true,signal});
  window.addEventListener("scroll",() => { if (!reduce.matches) sync(); },{passive:true,signal});
  window.addEventListener("resize",() => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      if (reduce.matches) return;
      sizeLayout();
      lenis?.resize();
    });
  },{signal});
  pull.addEventListener("click",event => {
    event.preventDefault();
    if (!ignoreClick || event.detail === 0) finishPull(event.detail === 0);
    ignoreClick = false;
  },{signal});
  pull.addEventListener("keydown",event => {
    if (event.key !== " ") return;
    event.preventDefault();
    finishPull(true);
  },{signal});
  pull.addEventListener("pointerdown",event => {
    if (reduce.matches || !event.isPrimary || event.button !== 0) return;
    ignoreClick = false;
    dragging = {y:event.clientY,from:window.scrollY,moved:false};
    pull.setPointerCapture(event.pointerId);
  },{signal});
  pull.addEventListener("pointermove",event => {
    if (!dragging) return;
    const drag = dragging.y-event.clientY;
    if (!dragging.moved && Math.abs(drag) < 7) return;
    dragging.moved = true;
    lenis?.scrollTo(Math.max(0,Math.min(travel*.27,dragging.from+drag*travel*.28/(size.height*.42))),{immediate:true});
  },{signal});
  pull.addEventListener("pointerup",event => {
    const gesture = dragging;
    dragging = undefined;
    if (!gesture?.moved) return;
    ignoreClick = true;
    const continueOpening = gesture.y-event.clientY > 24;
    // Lenis processes the native touchend after pointerup on touch devices.
    releaseFrame = requestAnimationFrame(() => {
      if (continueOpening) finishPull(false);
      else lenis?.scrollTo(gesture.from,{duration:.4});
    });
  },{signal});
  pull.addEventListener("pointercancel",() => { dragging = undefined; },{signal});
  album.addEventListener("click",event => {
    if (reduce.matches) return;
    event.preventDefault();
    lenis?.scrollTo(end,{duration:1.55,onComplete:() => end.focus({preventScroll:true})});
  },{signal});
  toggle.addEventListener("click",() => {
    theme = theme === "light" ? "dark" : "light";
    root.dataset.theme = theme;
    toggle.setAttribute("aria-pressed",String(theme === "dark"));
    toggle.textContent = theme === "dark" ? "☀" : "☾";
    surface?.frame(Math.max(0,progress),size,theme);
  },{signal});
  return {
    seek(p: number) {
      if (reduce.matches) return;
      lenis?.scrollTo(window.scrollY-currentY()+travel*clamp(p),{immediate:true,force:true});
      paint(p,true);
    },
    dispose() {
      handlers.abort();
      cancelAnimationFrame(resizeFrame);
      cancelAnimationFrame(releaseFrame);
      clearTimeout(deferredStart);
      animation?.cleanup();
      glyphOpacity.disconnect();
      surface?.dispose();
      lenis?.destroy();
    },
  };
}

