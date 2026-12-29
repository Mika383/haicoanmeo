export function createPageCurl(stage, paper, page, viewport, ribbon) {
  const layer = document.createElement("div");
  layer.className = "page-curl";
  layer.setAttribute("aria-hidden", "true");
  layer.inert = true;
  layer.hidden = true;
  stage.append(layer);

  let strips = [];
  let width = 0;
  let height = 0;
  let stripWidth = 0;
  let cameraDistance = 2100;
  let scrollLeft = 0;

  function capturePage() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    cameraDistance =
      Number.parseFloat(getComputedStyle(stage).perspective) || cameraDistance;
    scrollLeft = viewport.scrollLeft;
    const count = Math.max(24, Math.min(52, Math.ceil(width / 27)));
    stripWidth = width / count;
    // Keep remote sources inert while preparing the repeated page faces.
    const template = document.createElement("template");
    template.innerHTML = page.outerHTML;
    const source = template.content.firstElementChild;
    const ribbonImage = source.ownerDocument.createElement("img");
    ribbonImage.className = "ribbon";
    ribbonImage.alt = "";
    ribbonImage.src = ribbon.toDataURL();
    source.querySelector("canvas").replaceWith(ribbonImage);
    source
      .querySelectorAll("[id]")
      .forEach((node) => node.removeAttribute("id"));
    source.querySelectorAll("noscript").forEach((fallback) => fallback.remove());
    source.querySelectorAll("img[data-album-image]").forEach((image) => {
      const snapshot = image.dataset.albumSnapshot;
      image.removeAttribute("data-album-src");
      if (snapshot) image.src = snapshot;
      else {
        image.removeAttribute("src");
        image.removeAttribute("data-album-decoded");
      }
    });
    source.style.width = `${width}px`;
    const sourceViewport = source.querySelector(".timeline-viewport");
    sourceViewport.style.overflow = "clip";
    sourceViewport.style.paddingBottom = `${viewport.offsetHeight - viewport.clientHeight}px`;
    if (scrollLeft) {
      sourceViewport.querySelector(".timeline-track").style.transform =
        `translateX(${-scrollLeft}px)`;
    }

    const fragment = document.createDocumentFragment();
    strips = Array.from({ length: count }, (_, index) => {
      const strip = document.createElement("div");
      strip.className = "page-curl-strip";
      if (index === count - 1) strip.classList.add("page-curl-edge");
      // A fraction of a pixel hides seams caused by antialiasing adjacent edges.
      strip.style.width = `${stripWidth + (index === count - 1 ? 0 : 0.8)}px`;
      const front = document.createElement("div");
      front.className = "page-curl-face";
      const back = document.createElement("div");
      back.className = "page-curl-face page-curl-back";
      const content = source.cloneNode(true);
      content.style.left = `${-index * stripWidth}px`;
      front.append(content);
      strip.append(front, back);
      fragment.append(strip);
      return { strip, track: content.querySelector(".timeline-track") };
    });

    layer.replaceChildren(fragment);
    layer.hidden = false;
  }

  function render(progress) {
    const curling = progress > 0 && progress < 1;
    if (!curling) {
      layer.hidden = true;
      paper.classList.toggle("is-folded", progress === 1);
      if (strips.length) {
        strips = [];
        layer.replaceChildren();
        stage.style.removeProperty("--curl-shadow");
      }
      return;
    }

    if (
      !strips.length ||
      stage.clientWidth !== width ||
      stage.clientHeight !== height
    )
      capturePage();
    if (viewport.scrollLeft !== scrollLeft) {
      scrollLeft = viewport.scrollLeft;
      for (const { track } of strips)
        track.style.transform = `translateX(${-scrollLeft}px)`;
    }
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
      const { strip } = strips[index];
      strip.style.transform = `translate3d(${x}px,0,${depth}px) rotateY(${-angle}rad)`;
      strip.style.setProperty("--left-light", leftLight);
      strip.style.setProperty("--right-light", rightLight);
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
    stage.style.setProperty("--curl-edge", `${rightEdge}px`);
    stage.style.setProperty("--curl-shadow", shape * 0.28);
    stage.style.setProperty("--curl-lean", `${lean}deg`);
  }

  return {
    render,
    destroy() {
      layer.remove();
      paper.classList.remove("is-folded");
      stage.style.removeProperty("--curl-shadow");
    },
  };
}
