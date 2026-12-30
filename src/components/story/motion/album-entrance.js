import { prepareSceneRaster } from "./scene-raster.js";

export function setupAlbumEntrance(gsap, stage, paper, page) {
  const scene = stage.querySelector(".album-entrance");
  const world = scene.querySelector(".album-world");
  const spaces = world.querySelectorAll(
    ".album-room-space:not(.album-table-space)",
  );
  const tableSpace = world.querySelector(".album-table-space");
  const tabletop = world.querySelector(".album-table-contents");
  const surface = paper.querySelector(".album-page-surface");
  const rest = tabletop.querySelector(".album-rest");
  const hold = rest.querySelector(".album-hold");
  const cover = hold.querySelector(".album-cover");
  const endpaper = hold.querySelector(".album-endpaper");
  const hint = scene.querySelector(".album-entrance-hint");
  const heading = page.querySelector(".timeline-heading");
  const viewport = page.querySelector(".timeline-viewport");
  const controls = page.querySelector(".timeline-controls");
  const rise = { autoAlpha: 0, y: 21 };
  const settle = { autoAlpha: 1, y: 0, duration: 0.26, ease: "power2.out" };
  let camera;
  let frame;
  let sequence;
  let renderedProgress = 0;
  let lastTransform;
  let lastTableTransform;

  function measure() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    const fit = Math.max(width / 1250, Math.min(height / 960, width / 565));
    const bookWidth = rest.clientWidth;
    const bookHeight = rest.clientHeight;
    const tableBack = Number.parseFloat(
      getComputedStyle(world).getPropertyValue("--album-table-back"),
    );
    const distance = Math.max(1800, width * 1.45);
    const bookScale = Math.min(
      (width * 0.46) / bookWidth,
      (height * 0.63) / bookHeight,
    );
    // The overhead view centers the spine. Project the right page into the flat reading surface.
    const projectedScale = (bookScale * distance) / (distance - 5 * bookScale);
    const pageTop = (height - bookHeight * projectedScale) / 2;
    const pageRight = width / 2 - bookWidth * projectedScale;
    const roomZoom = Math.min(1, height / (850 * fit));
    const tableZoom = Math.min(
      2.12,
      Math.max(1.18, (width * 1.22) / (tabletop.clientWidth * fit)),
    );
    const tableRasterScale = Math.max(
      1,
      roomZoom * fit,
      tableZoom * fit,
      bookScale,
    );
    frame = {
      fit,
      roomX: Math.max(-85, Math.min(112, (width - 390) * 0.3 - 70)),
      roomZoom,
      albumZ: tableBack + rest.offsetTop,
      spreadX: -bookWidth / 2,
      tableZoom,
      bookZoom: bookScale / fit,
      tableRasterScale,
      pageInset: `inset(${pageTop}px ${pageRight}px ${pageTop}px ${width / 2}px round 3px)`,
    };
    // Paint the tabletop at its closest-view size. The camera cancels this layout zoom.
    tableSpace.style.zoom = tableRasterScale;
    scene.style.setProperty("--album-perspective", `${distance}px`);
  }

  function positionCamera() {
    const scale = camera.zoom * frame.fit;
    const pose = `rotateX(${camera.pitch}deg) rotateY(${camera.yaw}deg) translate3d(${-camera.x}px, ${-camera.y}px, ${-camera.z}px)`;
    const transform = `scale3d(${scale}, ${scale}, ${scale}) ${pose}`;
    if (transform !== lastTransform) {
      lastTransform = transform;
      for (const space of spaces) space.style.transform = transform;
    }
    const tableScale = scale / frame.tableRasterScale;
    const tableTransform = `scale3d(${tableScale}, ${tableScale}, ${tableScale}) ${pose}`;
    if (tableTransform !== lastTableTransform) {
      lastTableTransform = tableTransform;
      tableSpace.style.transform = tableTransform;
    }
  }

  function buildSequence() {
    camera = {
      x: frame.roomX,
      y: -77,
      z: 115,
      pitch: -17,
      yaw: -13,
      zoom: frame.roomZoom,
    };
    const titles = Array.from(heading.children);
    const initial = { immediateRender: true };

    return gsap
      .timeline({ paused: true, defaults: { ease: "sine.inOut" } })
      .set([...titles, viewport, controls], { ...rise, ...initial }, 0)
      .set(surface, { opacity: 0, clipPath: frame.pageInset, ...initial }, 0)
      .set([hint, endpaper], { autoAlpha: 1, ...initial }, 0)
      .set(cover, { rotationY: 0, ...initial }, 0)
      .addLabel("approach", 0)
      .to(
        camera,
        {
          x: 0,
          y: 0,
          z: frame.albumZ,
          pitch: -90,
          yaw: 0,
          zoom: frame.tableZoom,
          duration: 1.97,
        },
        "approach",
      )
      .to(hint, { autoAlpha: 0, duration: 0.35 }, "approach+=.18")
      .addLabel("closeup", 1.97)
      .to(camera, { zoom: frame.bookZoom, duration: 0.61 }, "closeup")
      .addLabel("open", 2.58)
      .to(cover, { rotationY: -179, duration: 0.86 }, "open")
      .to(camera, { x: frame.spreadX, duration: 0.72 }, "open+=.04")
      .addLabel("read", 3.44)
      .to(endpaper, { autoAlpha: 0, duration: 0.2 }, "read")
      .to(surface, { opacity: 1, duration: 0.15 }, "read+=.05")
      .to(
        surface,
        { clipPath: "inset(0px 0px 0px 0px round 0px)", duration: 0.53 },
        "read+=.05",
      )
      .to(titles, { ...settle, stagger: 0.05 }, "read+=.50")
      .to(viewport, { ...settle }, "read+=.59")
      .to(controls, { ...settle }, "read+=.66");
  }

  function render(progress) {
    sequence.progress(progress, true);
    positionCamera();
    renderedProgress = progress;
  }

  function refresh(progress = renderedProgress) {
    // Start from the original styles so seeking can skip any future tween.
    sequence?.revert();
    measure();
    sequence = buildSequence();
    render(progress);
  }

  scene.hidden = false;
  refresh();
  const stopRaster = prepareSceneRaster(stage.closest(".story-app"), scene, world, stage);

  return {
    render,
    refresh,
    cleanup() {
      stopRaster();
      sequence.revert();
      for (const space of spaces) space.style.removeProperty("transform");
      tableSpace.style.removeProperty("transform");
      tableSpace.style.removeProperty("zoom");
      scene.style.removeProperty("--album-perspective");
      scene.hidden = true;
    },
  };
}
