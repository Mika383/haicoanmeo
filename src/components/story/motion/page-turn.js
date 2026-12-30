export function createPageCurl(stage, paper, page, viewport, ribbon) {
  const layer = document.createElement("div");
  layer.className = "page-curl";
  layer.setAttribute("aria-hidden", "true");
  layer.inert = true;
  layer.hidden = true;
  const shadow = document.createElement("div");
  shadow.className = "page-curl-shadow";
  shadow.setAttribute("aria-hidden", "true");
  stage.append(shadow, layer);

  const track = ribbon.parentElement;
  const list = track.querySelector("ol");
  const heading = page.querySelector(".timeline-heading");
  const controls = page.querySelector(".timeline-controls");
  let scene;
  let progress = 0;
  let idle;
  let redraw = 0;
  let expiry = 0;
  let dirty = true;

  // Parse only cards that actually intersect the visible strips. Keep any remote
  // sources inert until they can be replaced with their local painted copies.
  function captureCard(item) {
    const template = document.createElement("template");
    template.innerHTML = item.element.outerHTML;
    const card = template.content.firstElementChild;
    card.querySelectorAll("noscript").forEach((node) => node.remove());
    card.querySelector("button").style.rotate = item.rotation;
    Object.assign(card.style, {
      position: "absolute", left: item.left + "px", top: item.top + "px",
      width: item.width + "px", margin: "0",
    });
    item.source = card;
    item.images = [...item.element.querySelectorAll("img[data-album-image]")];
    for (const image of card.querySelectorAll("img[data-album-image]")) {
      image.removeAttribute("src");
      image.removeAttribute("data-album-src");
      image.removeAttribute("data-album-snapshot");
      image.removeAttribute("data-album-decoded");
    }
  }

  function paintImage(original, copy) {
    let src = original.dataset.albumSnapshot;
    if (!src && original.hasAttribute("data-album-decoded") && original.naturalWidth) {
      src = scene.fallbacks.get(original);
      if (!src) {
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 480 / original.naturalWidth);
        canvas.width = Math.round(original.naturalWidth * scale);
        canvas.height = Math.max(1, Math.round(original.naturalHeight * scale));
        const context = canvas.getContext("2d");
        if (context) {
          context.drawImage(original, 0, 0, canvas.width, canvas.height);
          src = canvas.toDataURL("image/jpeg", 0.9);
          scene.fallbacks.set(original, src);
        }
      }
    }
    if (!src) return;
    if (copy.getAttribute("src") !== src) copy.src = src;
    copy.dataset.albumDecoded = "";
  }

  function syncImage(event) {
    const image = event.target;
    if (!scene || !(image instanceof HTMLImageElement)) return;
    for (const copy of scene.images.get(image) ?? []) paintImage(image, copy);
  }
  page.addEventListener("album:decoded", syncImage);
  page.addEventListener("album:snapshot", syncImage);

  function capturePage() {
    const bounds = stage.getBoundingClientRect();
    const width = stage.clientWidth;
    const count = Math.max(24, Math.min(52, Math.ceil(width / 27)));
    const frame = viewport.getBoundingClientRect();
    const trackBounds = track.getBoundingClientRect();
    const trackWidth = trackBounds.width;
    const face = page.cloneNode(false);
    face.style.width = width + "px";
    const view = viewport.cloneNode(false);
    Object.assign(view.style, { overflow: "clip", height: frame.height + "px", flex: "none" });
    const rail = track.cloneNode(false);
    Object.assign(rail.style, {
      width: trackWidth + "px", height: trackBounds.height + "px",
      transform: "translateX(" + (trackBounds.left - frame.left - viewport.clientLeft) + "px)",
    });
    rail.append(list.cloneNode(false));
    view.append(rail);
    face.append(heading.cloneNode(true), view, controls.cloneNode(true));
    face.querySelectorAll("[id], [data-add-memory]").forEach((node) => {
      if (node.hasAttribute("data-add-memory")) node.remove();
      else node.removeAttribute("id");
    });
    const cards = Array.from(list.children, (element) => {
      const box = element.getBoundingClientRect();
      const button = element.querySelector("button");
      const paint = button.getBoundingClientRect();
      return {
        element, source: null, images: [],
        left: box.left - trackBounds.left, top: box.top - trackBounds.top, width: box.width,
        rotation: getComputedStyle(button).rotate,
        // Include the rotated card, its outline and soft shadow.
        min: paint.left - bounds.left - 40, max: paint.right - bounds.left + 40,
      };
    });
    dirty = false;
    return {
      width, height: stage.clientHeight, count, stripWidth: width / count, strips: [],
      cameraDistance: Number.parseFloat(getComputedStyle(stage).perspective) || 2100,
      scrollLeft: viewport.scrollLeft, trackLeft: trackBounds.left - bounds.left,
      viewLeft: frame.left - bounds.left, viewRight: frame.right - bounds.left,
      trackWidth, face, cards, images: new Map(), fallbacks: new WeakMap(),
      fragment: document.createDocumentFragment(),
    };
  }

  function copyRibbon(left, right) {
    const { trackLeft, trackWidth, viewLeft, viewRight } = scene;
    if (ribbon.hidden || !ribbon.width || !ribbon.height || !trackWidth) return;
    const scale = ribbon.width / trackWidth;
    const start = Math.max(0, Math.floor((Math.max(left, viewLeft) - trackLeft) * scale) - 1);
    const end = Math.min(ribbon.width, Math.ceil((Math.min(right, viewRight) - trackLeft) * scale) + 1);
    if (end <= start || right <= viewLeft || left >= viewRight) return;
    const copy = document.createElement("canvas");
    copy.className = "ribbon";
    copy.width = end - start;
    copy.height = ribbon.height;
    copy.style.left = start / scale + "px";
    copy.style.width = copy.width / scale + "px";
    copy.getContext("2d")?.drawImage(ribbon, start, 0, copy.width, copy.height, 0, 0, copy.width, copy.height);
    return copy;
  }

  function addShade(face) {
    const base = document.createElement("div");
    base.className = "page-curl-shade page-curl-shade-base";
    const ramp = document.createElement("div");
    ramp.className = "page-curl-shade page-curl-shade-ramp";
    face.append(base, ramp);
    return { base, ramp, left: 0, right: 0 };
  }

  function shadeFace(shade, left, right) {
    if (left === shade.left && right === shade.right) return;
    const low = Math.min(left, right);
    // With source-over compositing, the uniform layer absorbs part of the ramp.
    // Correct for that so the two layers give the original linear alpha gradient.
    shade.base.style.opacity = low;
    shade.ramp.style.opacity = Math.abs(left - right) / (1 - low);
    if ((left > right) !== (shade.left > shade.right))
      shade.ramp.style.transform = left > right ? "scaleX(-1)" : "";
    shade.left = left;
    shade.right = right;
  }

  function buildStrip() {
    const { strips, count, stripWidth, face, cards, fragment } = scene;
    const index = strips.length;
    const left = index * stripWidth;
    const strip = document.createElement("div");
    strip.className = "page-curl-strip";
    if (index === count - 1) strip.classList.add("page-curl-edge");
    // A fraction of a pixel hides seams caused by antialiasing adjacent edges.
    const size = stripWidth + (index === count - 1 ? 0 : 0.8);
    const right = left + size;
    strip.style.width = size + "px";
    const front = document.createElement("div");
    front.className = "page-curl-face";
    const back = document.createElement("div");
    back.className = "page-curl-face page-curl-back";
    const content = face.cloneNode(true);
    content.style.left = -left + "px";
    const view = content.querySelector(".timeline-viewport");
    // Only the strips crossing the fade need the full-width viewport mask.
    if (right <= scene.viewRight - 14 || left >= scene.viewRight) view.style.maskImage = "none";
    const rail = view.querySelector(".timeline-track");
    const row = rail.querySelector("ol");
    const paintedRibbon = copyRibbon(left, right);
    if (paintedRibbon) rail.prepend(paintedRibbon);
    for (const card of cards) {
      if (right <= Math.max(card.min, scene.viewLeft) || left >= Math.min(card.max, scene.viewRight)) continue;
      if (!card.source) captureCard(card);
      const clone = card.source.cloneNode(true);
      clone.querySelectorAll("img[data-album-image]").forEach((image, index) => {
        const original = card.images[index];
        if (!scene.images.has(original)) scene.images.set(original, []);
        scene.images.get(original).push(image);
        paintImage(original, image);
      });
      row.append(clone);
    }
    front.append(content);
    const frontShade = addShade(front);
    const backShade = addShade(back);
    strip.append(front, back);
    fragment.append(strip);
    strips.push({ strip, frontShade, backShade });
  }

  const requestWork = window.requestIdleCallback?.bind(window) ?? ((work) =>
    window.setTimeout(() => work({ timeRemaining: () => 0 }), 16));
  const cancelWork = window.cancelIdleCallback?.bind(window) ?? window.clearTimeout.bind(window);

  function release() {
    cancelWork(idle);
    idle = undefined;
    if (layer.childElementCount) layer.replaceChildren();
    scene = undefined;
  }

  function invalidate() {
    dirty = true;
    if (progress > 0 && progress < 1 && !redraw)
      redraw = requestAnimationFrame(() => {
        redraw = 0;
        render(progress);
      });
  }

  function contentChanged(records) {
    return records.some(({ target, attributeName }) =>
      target !== track && target !== ribbon &&
      !(target instanceof HTMLImageElement && target.hasAttribute("data-album-image") &&
        ["loading", "fetchpriority", "src", "data-album-decoded", "data-album-snapshot"].includes(attributeName)));
  }

  const changes = new MutationObserver((records) => {
    if (contentChanged(records)) invalidate();
  });
  changes.observe(page, { subtree: true, childList: true, characterData: true, attributes: true });
  changes.observe(document.documentElement, { attributeFilter: ["class", "data-theme"] });

  function currentScene() {
    if (contentChanged(changes.takeRecords())) dirty = true;
    if (!scene || dirty || scene.width !== stage.clientWidth ||
      scene.height !== stage.clientHeight || scene.scrollLeft !== viewport.scrollLeft) scene = capturePage();
    return scene;
  }

  function prepare(near = true) {
    if (!near) {
      if (layer.hidden && (scene || idle !== undefined)) release();
      return;
    }
    if (idle !== undefined || !layer.hidden || (scene && !dirty && scene.strips.length === scene.count &&
      scene.scrollLeft === viewport.scrollLeft)) return;
    idle = requestWork((budget) => {
      idle = undefined;
      const next = currentScene();
      let batch = 0;
      while (next.strips.length < next.count && batch < 6 && (!batch || budget.timeRemaining() > 3)) {
        buildStrip();
        batch += 1;
      }
      if (next.strips.length < next.count) prepare();
    });
    if (!expiry) expiry = window.setTimeout(() => {
      expiry = 0;
      if (layer.hidden) release();
    }, 2500);
  }

  viewport.addEventListener("scroll", invalidate, { passive: true });

  function render(value) {
    progress = value;
    const curling = progress > 0 && progress < 1;
    if (!curling) {
      layer.hidden = true;
      paper.classList.toggle("is-folded", progress === 1);
      if (layer.childElementCount) release();
      shadow.style.removeProperty("opacity");
      return;
    }
    cancelWork(idle);
    idle = undefined;
    const { strips, width, count, stripWidth, cameraDistance, fragment } = currentScene();
    while (strips.length < count) buildStrip();
    if (fragment.childElementCount) layer.replaceChildren(fragment);
    layer.hidden = false;
    paper.classList.add("is-folded");


    // Integrate the tangent of the paper from the spine to its free edge.
    // The bending region travels from beyond the right edge to beyond the spine.
    const bendWidth = 0.47;
    const foldCenter = 1 + bendWidth / 2 - (1 + bendWidth) * progress;
    const angleAt = (position) => {
      const bend = Math.min(
        1,
        Math.max(0, (position - foldCenter) / bendWidth + 0.5),
      );
      return Math.PI * bend * bend * (3 - 2 * bend);
    };
    const shape = Math.sin(Math.PI * progress);
    const lean = shape * 3;
    layer.style.transform = `skewY(${-lean}deg)`;
    let x = 0;
    let depth = 0;
    let rightEdge = 0;
    let leftLight = Math.sin(angleAt(0));
    for (let index = 0; index < strips.length; index += 1) {
      const angle = angleAt((index + 0.5) / strips.length);
      const rightLight = Math.sin(angleAt((index + 1) / strips.length));
      const { strip, frontShade, backShade } = strips[index];
      strip.style.transform = `translate3d(${x}px,0,${depth}px) rotateY(${-angle}rad)`;
      shadeFace(frontShade, leftLight * 0.12, rightLight * 0.12);
      shadeFace(backShade, rightLight * 0.17 + 0.025, leftLight * 0.17 + 0.025);
      x += Math.cos(angle) * stripWidth;
      depth += Math.sin(angle) * stripWidth;
      leftLight = rightLight;
      const perspective =
        cameraDistance / Math.max(cameraDistance * 0.4, cameraDistance - depth);
      rightEdge = Math.max(
        rightEdge,
        width / 2 + (x - width / 2) * perspective,
      );
    }
    shadow.style.transform = `translateX(${rightEdge - 10}px) skewX(${lean}deg)`;
    shadow.style.opacity = shape * 0.28;
  }

  return {
    render,
    prepare,
    invalidate,
    destroy() {
      changes.disconnect();
      cancelAnimationFrame(redraw);
      window.clearTimeout(expiry);
      release();
      page.removeEventListener("album:decoded", syncImage);
      page.removeEventListener("album:snapshot", syncImage);
      viewport.removeEventListener("scroll", invalidate);
      layer.remove();
      shadow.remove();
      paper.classList.remove("is-folded");
    },
  };
}
