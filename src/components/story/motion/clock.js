export function setupClockScene(root, gsap, ScrollTrigger, stagePaint) {
  const stage = root.querySelector(".time-stage");
  const scene = stage.querySelector(".clock-scene");
  const counter = stage.querySelector("#counter");
  const clock = scene.querySelector(".keepsake-clock");
  const shadow = scene.querySelector(".clock-shadow");
  const hour = scene.querySelector(".clock-hour");
  const minute = scene.querySelector(".clock-minute");
  const second = scene.querySelector(".clock-second");
  const art = scene.querySelector(".clock-art");
  const ticks = scene.querySelector(".clock-ticks");
  const innerOrbit = scene.querySelector(".clock-orbit-inner");
  const outerOrbit = scene.querySelector(".clock-orbit-outer");
  const hint = scene.querySelector(".clock-hint");
  const dropDuration = 0.82;
  const orbitDuration = 2;
  const slideDuration = 1.24;
  const rollDistance = () => stage.clientWidth / 2 + clock.offsetWidth * 0.65;
  const slide = { duration: slideDuration, ease: "sine.inOut" };
  const rise = { autoAlpha: 0, y: 21 };
  const settle = { autoAlpha: 1, y: 0, duration: 0.3, ease: "power2.out" };

  stage.classList.add("is-clock-animated");
  scene.hidden = false;
  counter.inert = true;
  gsap.set(counter, { xPercent: 100, visibility: "hidden" });
  gsap.set([shadow, innerOrbit, outerOrbit, hint], { opacity: 0 });
  gsap.set(hour, { rotation: -42 });
  gsap.set(minute, { rotation: 57 });
  gsap.set(second, { rotation: 145 });

  const sequence = gsap.timeline();
  sequence
    .addLabel("drop", 0)
    .fromTo(
      clock,
      { y: () => -scene.clientHeight * 0.72, rotation: -17 },
      { y: 0, rotation: 0, duration: dropDuration, ease: "power2.inOut" },
      "drop",
    )
    .fromTo(
      shadow,
      { scale: 0.5 },
      { opacity: 1, scale: 1, duration: 0.48, ease: "power2.out" },
      "drop+=.34",
    )
    .addLabel("turn", dropDuration)
    .to(hint, { opacity: 1, duration: 0.24 }, "turn")
    .to([innerOrbit, outerOrbit], { opacity: 1, duration: 0.42 }, "turn")
    // A fixed angle per unit of scroll keeps the hands reversible and still when scrolling stops.
    .to(hour, { rotation: 48, duration: orbitDuration, ease: "none" }, "turn")
    .to(
      minute,
      { rotation: 1137, duration: orbitDuration, ease: "none" },
      "turn",
    )
    .to(
      second,
      { rotation: 2305, duration: orbitDuration, ease: "none" },
      "turn",
    )
    .to(
      innerOrbit,
      { rotation: 435, duration: orbitDuration, ease: "none" },
      "turn",
    )
    .to(
      outerOrbit,
      { rotation: -310, duration: orbitDuration, ease: "none" },
      "turn",
    )
    .addLabel("out", dropDuration + orbitDuration)
    .set(counter, { visibility: "inherit" }, "out")
    .to(counter, { xPercent: 0, ...slide }, "out")
    .to(
      clock,
      {
        x: () => -rollDistance(),
        rotation: () => (-360 * rollDistance()) / (Math.PI * clock.offsetWidth),
        ...slide,
      },
      "out",
    )
    .to(shadow, { x: () => -rollDistance(), ...slide }, "out")
    .to(
      [innerOrbit, outerOrbit, hint],
      { opacity: 0, duration: 0.34, ease: "power2.out" },
      "out",
    )
    .fromTo("#counter-title", rise, settle, "out+=.08")
    .fromTo(
      ".counter .polaroid",
      { autoAlpha: 0 },
      { autoAlpha: 1, ease: "power2.out", stagger: 0.12, duration: 0.24 },
      "out+=.3",
    )
    .fromTo(
      ".counter-values > div",
      rise,
      { ...settle, stagger: 0.07 },
      "out+=.51",
    )
    .fromTo(
      ".counter-inner > .date-note, .counter-controls",
      rise,
      { ...settle, stagger: 0.1 },
      "out+=.79",
    );

  function syncCounter() {
    counter.inert = sequence.progress() < 0.999;
  }
  sequence.eventCallback("onUpdate", syncCounter);

  const trigger = ScrollTrigger.create({
    trigger: stage,
    pin: true,
    start: "top top",
    end: () => `+=${Math.max(1000, scene.clientHeight * 1.6)}`,
    animation: sequence,
    scrub: true,
    invalidateOnRefresh: true,
    onRefresh: syncCounter,
  });
  const artwork = scene.clientHeight
    ? prepareSceneArtwork(art, "data-clock-raster", [
        { element: clock.querySelector(".clock-shell-paint") },
        { element: clock.querySelector(".clock-dial-paint") },
        { element: clock.querySelector(".clock-glass") },
        { element: clock.querySelector(".clock-crown") },
        { element: ticks },
        { element: outerOrbit },
        { element: innerOrbit },
      ])
    : null;
  const releasePaint =
    artwork &&
    stagePaint(ScrollTrigger, trigger, [
      { lead: 3.6, end: 1, tail: 0.8, setActive: artwork.setActive },
      {
        lead: 1.5,
        end: 1,
        tail: 0.55,
        setActive: (active) => art.toggleAttribute("data-clock-motion", active),
      },
    ]);

  return {
    positionFor(section) {
      if (section === counter) return Math.ceil(trigger.end);
    },
    usesNativeWheel(deltaY) {
      const y = window.scrollY;
      return (
        Math.max(y, y + deltaY) >= trigger.start &&
        Math.min(y, y + deltaY) <= trigger.end
      );
    },
    cleanup() {
      releasePaint?.();
      artwork?.destroy();
      stage.classList.remove("is-clock-animated");
      scene.hidden = true;
      counter.inert = false;
    },
  };
}

const paintProperties = [
  "background-image",
  "mask-image",
  "clip-path",
  "border-radius",
  "border-width",
  "border-style",
  "border-color",
  "box-shadow",
];

async function decodeArtwork({
  width,
  height,
  bleed,
  pixelWidth,
  pixelHeight,
  layers,
  filter,
}) {
  // Render the authored styles with the browser's own CSS paint and color interpolation.
  const namespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(namespace, "svg");
  const fullWidth = width + bleed * 2;
  const fullHeight = height + bleed * 2;
  svg.setAttribute("width", pixelWidth);
  svg.setAttribute("height", pixelHeight);
  svg.setAttribute("viewBox", `0 0 ${fullWidth} ${fullHeight}`);
  svg.setAttribute("preserveAspectRatio", "none");
  const container = document.createElementNS(namespace, "foreignObject");
  container.setAttribute("width", fullWidth);
  container.setAttribute("height", fullHeight);
  svg.append(container);
  const html = "http://www.w3.org/1999/xhtml";
  const surface = document.createElementNS(html, "div");
  Object.assign(surface.style, {
    position: "absolute",
    left: `${bleed}px`,
    top: `${bleed}px`,
    width: `${width}px`,
    height: `${height}px`,
    filter,
  });
  for (const layer of layers) {
    const part = document.createElementNS(html, "div");
    part.style.cssText = "position:absolute;inset:0;box-sizing:border-box";
    for (const [name, value] of layer) part.style.setProperty(name, value);
    surface.append(part);
  }
  container.append(surface);
  const image = document.createElement("img");
  image.src = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  await image.decode();
  return image;
}

function waitForPaintSlot(signal) {
  if (signal.aborted) return Promise.resolve(false);
  return new Promise((resolve) => {
    let idle = 0;
    const frame = requestAnimationFrame(() => {
      if (typeof window.requestIdleCallback === "function") {
        idle = window.requestIdleCallback(finish, { timeout: 160 });
      } else {
        finish();
      }
    });
    function finish() {
      signal.removeEventListener("abort", cancel);
      resolve(!signal.aborted);
    }
    function cancel() {
      cancelAnimationFrame(frame);
      if (idle) window.cancelIdleCallback(idle);
      finish();
    }
    signal.addEventListener("abort", cancel, { once: true });
  });
}

export function prepareSceneArtwork(art, attribute, parts) {
  const targets = parts.map((part) => ({
    bleed: 0,
    faces: ["::before"],
    ...part,
    canvas: null,
    key: null,
  }));
  const events = new AbortController();
  const html = document.documentElement;
  const themeName = () =>
    `${html.dataset.siteTheme}/${html.classList.contains("dark")}`;
  let density = window.devicePixelRatio;
  let currentTheme;
  let active = false;
  let work;

  function measure() {
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 3);
    const colorSpace = matchMedia("(color-gamut: p3)").matches
      ? "display-p3"
      : "srgb";
    return targets.flatMap((target) => {
      const {
        width: cssWidth,
        height: cssHeight,
        filter,
      } = getComputedStyle(target.element);
      const width = parseFloat(cssWidth);
      const height = parseFloat(cssHeight);
      if (!(width > 0 && height > 0)) return [];
      const { bleed } = target;
      const pixelWidth = Math.ceil((width + bleed * 2) * pixelRatio);
      const pixelHeight = Math.ceil((height + bleed * 2) * pixelRatio);
      const layers = target.faces.map((face) => {
        const style = getComputedStyle(target.element, face);
        return paintProperties.map((name) => [
          name,
          style.getPropertyValue(name),
        ]);
      });
      const key = JSON.stringify([
        width,
        height,
        pixelWidth,
        pixelHeight,
        colorSpace,
        filter,
        layers,
      ]);
      if (target.canvas && target.key === key) {
        target.canvas.hidden = false;
        target.element.setAttribute(attribute, "");
        return [];
      }
      return [
        {
          target,
          key,
          width,
          height,
          bleed,
          pixelWidth,
          pixelHeight,
          colorSpace,
          layers,
          filter,
        },
      ];
    });
  }

  function paint(
    { target, key, width, height, bleed, pixelWidth, pixelHeight, colorSpace },
    image,
  ) {
    const canvas = document.createElement("canvas");
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
    const context = canvas.getContext("2d", {
      colorSpace,
      willReadFrequently: true,
    });
    if (!context) return;
    try {
      context.drawImage(image, 0, 0, pixelWidth, pixelHeight);
    } catch {
      return;
    }
    Object.assign(canvas.style, {
      left: `${-bleed}px`,
      top: `${-bleed}px`,
      width: `${width + bleed * 2}px`,
      height: `${height + bleed * 2}px`,
    });
    target.canvas?.remove();
    target.element.append(canvas);
    target.element.setAttribute(attribute, "");
    target.canvas = canvas;
    target.key = key;
  }

  async function prepare(signal) {
    if (!(await waitForPaintSlot(signal))) return;
    for (const job of measure()) {
      const image = await decodeArtwork(job).catch(() => null);
      if (!(await waitForPaintSlot(signal))) return;
      if (image) paint(job, image);
    }
  }

  function update() {
    if (!active) return;
    work?.abort();
    work = new AbortController();
    // Show the live CSS during a theme or size change until its replacement is ready.
    for (const target of targets) {
      if (!target.canvas) continue;
      target.canvas.hidden = true;
      target.element.removeAttribute(attribute);
    }
    void prepare(work.signal);
  }

  const sizes = new ResizeObserver(update);
  const theme = new MutationObserver(() => {
    const next = themeName();
    if (next === currentTheme) return;
    currentTheme = next;
    update();
  });
  function setActive(enabled) {
    if (active === enabled) return;
    active = enabled;
    if (enabled) {
      currentTheme = themeName();
      sizes.observe(art);
      theme.observe(html, {
        attributes: true,
        attributeFilter: ["class", "data-site-theme"],
      });
      update();
      return;
    }
    sizes.disconnect();
    theme.disconnect();
    work?.abort();
    work = null;
    for (const target of targets) {
      target.canvas?.remove();
      target.element.removeAttribute(attribute);
      target.canvas = null;
      target.key = null;
    }
  }
  window.addEventListener(
    "resize",
    () => {
      if (density === window.devicePixelRatio) return;
      density = window.devicePixelRatio;
      update();
    },
    { passive: true, signal: events.signal },
  );
  return {
    setActive,
    destroy() {
      setActive(false);
      events.abort();
    },
  };
}
