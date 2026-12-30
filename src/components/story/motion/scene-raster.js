// Computed gradients and shadows can contain commas inside color functions.
function paintLayers(list) {
  if (list === "none") return [];
  const layers = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i += 1) {
    const char = list[i];
    if (char === "(") depth += 1;
    else if (char === ")") depth -= 1;
    else if (char === "," && depth === 0) {
      layers.push(list.slice(start, i).trim());
      start = i + 1;
    }
  }
  layers.push(list.slice(start).trim());
  return layers.filter((layer) => layer !== "none" && !layer.includes("url("));
}

// Keep the probe inside the live theme, but outside the document's flow and motion.
export function prepareSceneRaster(root, scene, artwork, stage) {
  const events = new AbortController();
  const { signal } = events;
  const html = document.documentElement;
  const key = () => [stage.clientWidth, stage.clientHeight, devicePixelRatio,
    html.lang, html.dataset.siteTheme, html.classList.contains("dark")].join("/");
  let signature = key();
  let host;
  let surface;
  let steps;
  let sampledLayers;
  let clearSample;
  let builder;
  let index = 0;
  let frame = 0;
  let idle = 0;
  let timer = 0;
  let quietAt = 0;
  let suspended = false;
  let lastPaint = 0;
  let clippedPart;

  function removeProbe() {
    host?.remove();
    host = undefined;
    surface = undefined;
    steps = undefined;
    builder = undefined;
    clearSample = undefined;
    sampledLayers = undefined;
    lastPaint = 0;
    clippedPart = undefined;
  }

  function cancel() {
    if (frame) cancelAnimationFrame(frame);
    if (idle) window.cancelIdleCallback(idle);
    clearTimeout(timer);
    frame = idle = timer = 0;
  }

  const locked = () => root.hasAttribute("data-album-loading");

  function awayFromScene() {
    return stage.getBoundingClientRect().top > innerHeight * 2;
  }

  function canWork() {
    return !suspended && !document.hidden && awayFromScene();
  }

  function resume() {
    if (signal.aborted || frame || idle || timer || index === -1 || !canWork()) return;
    const delay = quietAt - performance.now();
    if (delay > 0) {
      timer = window.setTimeout(() => {
        timer = 0;
        resume();
      }, delay);
    } else if (window.requestIdleCallback) {
      idle = window.requestIdleCallback((deadline) => {
        idle = 0;
        if (!canWork()) return;
        if ((!host || builder) && deadline.timeRemaining() >= 3) {
          if (!host) makeProbe();
          buildSlice();
          if (builder) {
            resume();
            return;
          }
        }
        frame = requestAnimationFrame(advance);
      });
    } else {
      frame = requestAnimationFrame(advance);
    }
  }

  function pause() {
    if (index === -1) return;
    cancel();
    removeProbe();
    quietAt = performance.now() + 260;
    resume();
  }

  function reset() {
    const next = key();
    if (signature === next) return;
    signature = next;
    index = 0;
    pause();
  }

  function makeProbe() {
    const probe = document.createElement("div");
    probe.className = "story-raster-probe";
    probe.inert = true;
    probe.setAttribute("aria-hidden", "true");
    probe.style.width = stage.clientWidth + "px";
    probe.style.height = stage.clientHeight + "px";

    surface = document.createElement("div");
    surface.className = scene.className;
    surface.style.cssText = scene.style.cssText;
    surface.style.background = "none";
    Object.assign(surface.style, { inset: "0 auto auto 0", width: probe.style.width, height: probe.style.height });
    probe.append(surface);
    host = probe;
    steps = [];
    sampledLayers = new Set();
    builder = mirror(artwork, surface);
  }

  // Mirror only layout and paint. Copying a live img can start a second request.
  function* mirror(original, parent) {
    if (original.matches("img, picture, source, video, audio, svg, canvas, iframe, script, link, object, embed")) return;
    const copy = document.createElement(original.localName);
    copy.className = original.className;
    copy.style.cssText = original.style.cssText;
    copy.style.visibility = "hidden";
    parent.append(copy);
    collectPaint(original, copy);
    yield;
    for (const node of original.childNodes) {
      if (node instanceof HTMLElement) yield* mirror(node, copy);
      else if (node.nodeType === Node.TEXT_NODE) copy.append(document.createTextNode(node.textContent));
    }
  }

  function collectPaint(original, copy) {
    const style = getComputedStyle(original);
    // Give the loading interval to complex 3D surfaces and gradient stacks.
    const priority = (style.transform !== "none" ? 2 : 0) +
      (style.transformStyle === "preserve-3d" ? 3 : 0) +
      (style.backgroundImage.match(/gradient\(/g)?.length ?? 0) + (style.boxShadow !== "none" ? 3 : 0);
    if (style.backgroundImage.includes("url(")) copy.style.backgroundImage = "none";
    if (style.maskImage.includes("url(")) copy.style.maskImage = "none";
    addPaint(original, copy, style, priority, "element");
    for (const face of ["before", "after"]) {
      const faceStyle = getComputedStyle(original, "::" + face);
      if (faceStyle.content === "none" || faceStyle.content === "normal") continue;
      if ([faceStyle.content, faceStyle.backgroundImage, faceStyle.maskImage].some((value) => value.includes("url("))) {
        copy.setAttribute("data-raster-skip-" + face, "");
        continue;
      }
      const facePriority = priority + (faceStyle.transform !== "none" ? 2 : 0);
      addPaint(original, copy, faceStyle, facePriority, face);
    }
  }

  function addPaint(original, copy, style, priority, face) {
    const reveal = () => {
      if (face === "element") copy.style.visibility = "visible";
      else copy.setAttribute("data-raster-" + face, "");
    };
    const layers = [
      ...paintLayers(style.backgroundImage).map((value) => ["background", value]),
      ...paintLayers(style.boxShadow).map((value) => ["shadow", value]),
      ...paintLayers(style.maskImage).map((value) => ["mask", value]),
    ];
    const hasBorder = parseFloat(style.borderTopWidth) || parseFloat(style.borderRightWidth) ||
      parseFloat(style.borderBottomWidth) || parseFloat(style.borderLeftWidth);
    if (hasBorder) layers.push(["border", style.borderColor]);
    if (face === "element" && !layers.length && style.backgroundColor === "rgba(0, 0, 0, 0)" &&
      !Array.from(original.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim())) return;

    // Prime one drawing operation at a time on the same projected surface.
    // The full paint still runs because isolated layers cannot prime every combination.
    if (layers.length > 2) {
      for (const [property, value] of layers) {
        const layerKey = property + ":" + value;
        if (sampledLayers.has(layerKey)) continue;
        sampledLayers.add(layerKey);
        steps.push({ original, priority, sample: true, paint: () => {
          const css = copy.style.cssText;
          copy.setAttribute("data-raster-layer", face);
          copy.style.setProperty("--raster-" + property, value);
          if (property === "mask") copy.style.setProperty("--raster-fill", "black");
          reveal();
          clearSample = () => {
            copy.removeAttribute("data-raster-layer");
            if (face !== "element") copy.removeAttribute("data-raster-" + face);
            copy.style.cssText = css;
          };
        } });
      }
    }
    steps.push({ original, priority, paint: reveal });
  }

  function buildSlice() {
    const end = performance.now() + 3;
    do {
      if (builder.next().done) {
        builder = undefined;
        steps.sort((a, b) => b.priority - a.priority);
        return;
      }
    } while (performance.now() < end);
  }

  function clipToPart(original) {
    const source = scene.getBoundingClientRect();
    const part = original.getBoundingClientRect();
    const size = Math.max(1, Math.floor(256 / (devicePixelRatio || 1)));
    const width = Math.min(size, source.width);
    const height = Math.min(size, source.height);
    const x = Math.max(0, Math.min(source.width - width, part.left - source.left + (part.width - width) / 2));
    const y = Math.max(0, Math.min(source.height - height, part.top - source.top + (part.height - height) / 2));
    host.style.width = width + "px";
    host.style.height = height + "px";
    surface.style.left = -x + "px";
    surface.style.top = -y + "px";
  }

  function advance(now) {
    frame = 0;
    if (document.hidden || suspended || !awayFromScene()) {
      removeProbe();
      return;
    }
    const duringLoading = locked();
    if (lastPaint) {
      const elapsed = now - lastPaint;
      lastPaint = 0;
      if (elapsed > (duringLoading ? 48 : 38)) {
        // A late frame is a reason to yield, including while album assets are loading.
        quietAt = now + (duringLoading ? 24 : 65);
        resume();
        return;
      }
    }
    if (!host) makeProbe();
    if (builder) {
      buildSlice();
      resume();
      return;
    }
    if (index >= steps.length) {
      index = -1;
      removeProbe();
      return;
    }
    if (!host.isConnected) {
      // Give the hidden tree its own layout frame before the first paint.
      root.append(host);
      resume();
      return;
    }
    // The curtain covers full paints while locked. Complete as many surfaces as
    // the observed cadence permits so a visitor can scroll as soon as it opens.
    while (duringLoading && steps[index]?.sample) index += 1;
    const step = steps[index];
    clearSample?.();
    clearSample = undefined;
    if (!duringLoading && clippedPart !== step.original) {
      // Shifting the crop can repaint prior parts. Move it one frame before revealing this part.
      clipToPart(step.original);
      clippedPart = step.original;
      resume();
      return;
    }
    index += 1;
    step.paint();
    lastPaint = now;
    resume();
  }

  const sizes = new ResizeObserver(reset);
  sizes.observe(stage);
  const theme = new MutationObserver(reset);
  theme.observe(html, { attributeFilter: ["class", "data-site-theme", "lang"] });
  const loading = new MutationObserver(resume);
  loading.observe(root, { attributeFilter: ["data-album-loading"] });
  const options = { capture: true, passive: true, signal };
  for (const event of ["wheel", "touchstart", "touchmove", "keydown", "scroll"]) {
    window.addEventListener(event, pause, options);
  }
  window.addEventListener("resize", reset, { passive: true, signal });
  window.addEventListener("pagehide", () => {
    suspended = true;
    pause();
  }, { signal });
  window.addEventListener("pageshow", () => {
    suspended = false;
    resume();
  }, { signal });
  document.addEventListener("visibilitychange", pause, { signal });

  resume();
  return () => {
    events.abort();
    sizes.disconnect();
    theme.disconnect();
    loading.disconnect();
    cancel();
    removeProbe();
  };
}
