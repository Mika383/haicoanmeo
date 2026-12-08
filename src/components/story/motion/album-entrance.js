export function setupAlbumEntrance(gsap, stage, page) {
  const scene = stage.querySelector(".album-entrance");
  const readingSurface = stage.querySelector(".album-reading-surface");
  const world = scene.querySelector(".album-world");
  const tabletop = world.querySelector(".album-table-contents");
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
  const camera = { x: 28, y: -77, z: 115, pitch: -17, yaw: -13, zoom: 1 };
  let frame;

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
    frame = {
      fit,
      roomX: Math.max(-85, Math.min(112, (width - 390) * 0.3 - 70)),
      roomZoom: Math.min(1, height / (850 * fit)),
      albumZ: tableBack + rest.offsetTop,
      spreadX: -bookWidth / 2,
      tableZoom: Math.min(
        2.12,
        Math.max(1.18, (width * 1.22) / (tabletop.clientWidth * fit)),
      ),
      bookZoom: bookScale / fit,
      pageInset: `inset(${pageTop}px ${pageRight}px ${pageTop}px ${width / 2}px round 3px)`,
    };
    scene.style.setProperty("--album-perspective", `${distance}px`);
    readingSurface.style.setProperty("--album-page-inset", frame.pageInset);
  }

  function positionCamera() {
    const scale = camera.zoom * frame.fit;
    world.style.setProperty(
      "--album-camera",
      `scale3d(${scale}, ${scale}, ${scale}) rotateX(${camera.pitch}deg) rotateY(${camera.yaw}deg) translate3d(${-camera.x}px, ${-camera.y}px, ${-camera.z}px)`,
    );
  }

  scene.hidden = false;
  readingSurface.hidden = false;
  measure();
  const sequence = gsap.timeline({
    paused: true,
    defaults: { ease: "sine.inOut" },
  });
  sequence
    .addLabel("approach", 0)
    .fromTo(
      camera,
      { ...camera, x: () => frame.roomX, zoom: () => frame.roomZoom },
      {
        x: 0,
        y: 0,
        z: () => frame.albumZ,
        pitch: -90,
        yaw: 0,
        zoom: () => frame.tableZoom,
        duration: 1.97,
      },
      "approach",
    )
    .fromTo(
      hint,
      { autoAlpha: 1 },
      { autoAlpha: 0, duration: 0.35 },
      "approach+=.18",
    )
    .addLabel("closeup", 1.97)
    .to(camera, { zoom: () => frame.bookZoom, duration: 0.61 }, "closeup")
    .addLabel("open", 2.58)
    .fromTo(
      cover,
      { rotationY: 0 },
      { rotationY: -179, duration: 0.86 },
      "open",
    )
    .to(camera, { x: () => frame.spreadX, duration: 0.72 }, "open+=.04")
    .addLabel("read", 3.44)
    .fromTo(endpaper, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.2 }, "read")
    .fromTo(
      readingSurface,
      { autoAlpha: 0 },
      { autoAlpha: 1, duration: 0.15 },
      "read+=.05",
    )
    .fromTo(
      readingSurface,
      { clipPath: () => frame.pageInset },
      {
        clipPath: "inset(0px 0px 0px 0px round 0px)",
        duration: 0.53,
        immediateRender: false,
      },
      "read+=.18",
    )
    .set(scene, { visibility: "hidden" }, "read+=.71")
    .to(readingSurface, { autoAlpha: 0, duration: 0.26 }, "read+=.71")
    .fromTo(heading.children, rise, { ...settle, stagger: 0.09 }, "read+=.73")
    .fromTo(viewport, rise, settle, "read+=.82")
    .fromTo(controls, rise, settle, "read+=.94");

  return {
    render(progress) {
      sequence.progress(progress, true);
      positionCamera();
    },
    refresh() {
      measure();
      sequence.invalidate();
    },
    cleanup() {
      world.style.removeProperty("--album-camera");
      scene.style.removeProperty("--album-perspective");
      readingSurface.style.removeProperty("--album-page-inset");
      scene.hidden = true;
      readingSurface.hidden = true;
    },
  };
}
