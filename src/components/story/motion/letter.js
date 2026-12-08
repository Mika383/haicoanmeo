import { addProfileReveal } from "./opening.js";

export function setupLetterOpening(root, gsap, ScrollTrigger) {
  const chapter = root.querySelector("#about-us");
  const stage = chapter.querySelector(".letter-stage");
  const envelope = stage.querySelector(".letter-object");
  const seal = envelope.querySelector(".envelope-seal");
  const flap = envelope.querySelector(".envelope-flap");
  const sheet = envelope.querySelector(".letter-sheet");
  const pages = stage.querySelector(".letter-pages");
  const paperRun = pages.querySelector(".letter-paper-run");
  const joints = [...paperRun.querySelectorAll(".letter-joint")];
  const faces = [...paperRun.querySelectorAll(".letter-face")];
  const title = pages.querySelector("#about-us-title");
  const han = pages.querySelector("#introductions");
  const hai = pages.querySelector("#hai");
  const nextHint = stage.querySelector(".letter-next-hint");
  const unfoldStarts = [1.45, 3.55, 6.22];
  const foldLead = 0.12;
  const foldDuration = 0.96;
  const frameDuration = 0.37;
  const reads = unfoldStarts.map(
    (start) => start + foldLead + foldDuration + frameDuration,
  );
  let activeFace = -1;

  chapter.classList.add("is-letter-animated");
  gsap.set(pages, { autoAlpha: 0 });
  gsap.set(title.children, { autoAlpha: 0, y: 18 });
  const sequence = gsap.timeline({ defaults: { ease: "sine.inOut" } });
  sequence
    .addLabel("unseal", 0)
    .to(
      seal,
      { autoAlpha: 0, y: -14, scale: 0.92, duration: 0.18 },
      "unseal+=.04",
    )
    .to(
      stage.querySelector(".letter-hint"),
      { autoAlpha: 0, duration: 0.16 },
      "unseal+=.07",
    )
    .fromTo(
      flap,
      { rotationX: 0 },
      { rotationX: -168, duration: 0.3 },
      "unseal+=.13",
    )
    .addLabel("pull", 0.34)
    .fromTo(
      sheet,
      { autoAlpha: 0, y: 12 },
      { autoAlpha: 1, y: 0, duration: 0.11 },
      "pull",
    )
    .set(flap, { zIndex: 1 }, "pull")
    .to(
      sheet,
      { y: () => -Math.min(202, envelope.clientHeight * 0.62), duration: 0.33 },
      "pull+=.07",
    )
    .addLabel("expand", 0.75)
    .to(
      envelope.querySelectorAll(
        ".envelope-back, .envelope-pocket, .envelope-flap",
      ),
      {
        autoAlpha: 0,
        y: 28,
        duration: 0.32,
      },
      "expand",
    )
    .to(
      sheet,
      {
        y: () =>
          (envelope.clientHeight - sheet.clientHeight) / 2 - sheet.offsetTop,
        duration: 0.39,
      },
      "expand",
    )
    .to(
      sheet,
      {
        scaleX: () => (stage.clientWidth + 2) / sheet.clientWidth,
        scaleY: () => (stage.clientHeight + 2) / sheet.clientHeight,
        transformOrigin: "50% 50%",
        duration: 0.5,
      },
      "expand+=.20",
    )
    .set(pages, { autoAlpha: 1 }, unfoldStarts[0])
    .set(envelope, { autoAlpha: 0 }, unfoldStarts[0]);

  // Bring the attached crease into view, open it, and only then frame its contents.
  joints.forEach((joint, index) => {
    const start = unfoldStarts[index];
    const panel = joint.querySelector(":scope > .letter-face");
    gsap.set(joint, { visibility: "hidden", "--crease-shadow": 0.42 });
    gsap.set(panel, { rotationX: -90 });
    sequence.set(joint, { visibility: "inherit" }, start);
    sequence.to(
      paperRun,
      { y: () => -stage.clientHeight * (index + 0.27), duration: 0.53 },
      start,
    );
    sequence.to(
      panel,
      { rotationX: 0, duration: foldDuration },
      start + foldLead,
    );
    sequence.to(
      joint,
      { "--crease-shadow": 0.12, duration: foldDuration },
      start + foldLead,
    );
    sequence.set(
      joint,
      { overflow: "visible" },
      start + foldLead + foldDuration,
    );
    sequence.to(
      paperRun,
      { y: () => -stage.clientHeight * (index + 1), duration: frameDuration },
      start + foldLead + foldDuration,
    );
  });

  sequence.to(
    title.children,
    { autoAlpha: 1, y: 0, stagger: 0.12, duration: 0.35, ease: "power2.out" },
    reads[0],
  );
  const restoreHan = addProfileReveal(gsap, sequence, han, reads[1]);
  const restoreHai = addProfileReveal(gsap, sequence, hai, reads[2]);
  const readyAt = [reads[0] + 0.48, reads[1] + 1.2, sequence.duration()];

  sequence.eventCallback("onUpdate", () => {
    const time = sequence.time();
    const visibleFace = reads.findLastIndex((start) => time >= start) + 1;
    if (visibleFace !== activeFace) {
      faces.forEach((face, index) => {
        face.inert = index !== visibleFace;
      });
      activeFace = visibleFace;
    }
    nextHint.hidden = !(
      (time >= readyAt[0] - 0.02 && time < unfoldStarts[1]) ||
      (time >= readyAt[1] - 0.02 && time < unfoldStarts[2])
    );
  });

  const trigger = ScrollTrigger.create({
    trigger: chapter,
    pin: stage,
    start: "top top",
    end: () => `+=${Math.max(3560, stage.clientHeight * 5.45)}`,
    animation: sequence,
    scrub: true,
    anticipatePin: 1,
    invalidateOnRefresh: true,
  });

  const positionAt = (time) =>
    trigger.start +
    ((trigger.end - trigger.start) * time) / sequence.duration();
  return {
    usesNativeWheel(deltaY) {
      const y = window.scrollY;
      return (
        Math.max(y, y + deltaY) >= trigger.start &&
        Math.min(y, y + deltaY) <= trigger.end
      );
    },
    positionFor(section) {
      if (section === han) return positionAt(readyAt[1]);
      if (section === hai) return positionAt(readyAt[2]);
      return undefined;
    },
    cleanup() {
      chapter.classList.remove("is-letter-animated");
      nextHint.hidden = true;
      faces.forEach((face) => {
        face.inert = false;
      });
      restoreHan?.();
      restoreHai?.();
    },
  };
}
