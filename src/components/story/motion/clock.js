export function setupClockScene(root, gsap, ScrollTrigger) {
  const stage = root.querySelector(".time-stage");
  const scene = stage.querySelector(".clock-scene");
  const counter = stage.querySelector("#counter");
  const clock = scene.querySelector(".keepsake-clock");
  const shadow = scene.querySelector(".clock-shadow");
  const hour = scene.querySelector(".clock-hour");
  const minute = scene.querySelector(".clock-minute");
  const second = scene.querySelector(".clock-second");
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
  gsap.set([shadow, innerOrbit, outerOrbit, hint], { autoAlpha: 0 });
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
      { autoAlpha: 1, scale: 1, duration: 0.48, ease: "power2.out" },
      "drop+=.34",
    )
    .addLabel("turn", dropDuration)
    .to(hint, { autoAlpha: 1, duration: 0.24 }, "turn")
    .to([innerOrbit, outerOrbit], { autoAlpha: 1, duration: 0.42 }, "turn")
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
      { autoAlpha: 0, duration: 0.34, ease: "power2.out" },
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

  sequence.eventCallback("onUpdate", () => {
    counter.inert = sequence.progress() < 0.999;
  });

  const trigger = ScrollTrigger.create({
    trigger: stage,
    pin: true,
    start: "top top",
    end: () => `+=${Math.max(1000, scene.clientHeight * 1.6)}`,
    animation: sequence,
    scrub: true,
    invalidateOnRefresh: true,
  });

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
      stage.classList.remove("is-clock-animated");
      scene.hidden = true;
      counter.inert = false;
    },
  };
}
