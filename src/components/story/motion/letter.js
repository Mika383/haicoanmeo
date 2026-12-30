import { addProfileReveal } from "./opening.js";
import { prepareSceneArtwork } from "./clock.js";

export function setupLetterOpening(
  root, gsap, ScrollTrigger, hasLenis, stagePaint,
) {
  const chapter = root.querySelector("#about-us");
  const stage = chapter.querySelector(".letter-stage");
  const envelope = stage.querySelector(".letter-object");
  const seal = envelope.querySelector(".envelope-seal");
  const flap = envelope.querySelector(".envelope-flap");
  const sheet = envelope.querySelector(".letter-sheet");
  const sheetCaption = sheet.querySelector("p");
  const pages = stage.querySelector(".letter-pages");
  const paperRun = pages.querySelector(".letter-paper-run");
  const joints = [...paperRun.querySelectorAll(".letter-joint")];
  const faces = [...paperRun.querySelectorAll(".letter-face")];
  const title = pages.querySelector("#about-us-title");
  const han = pages.querySelector("#introductions");
  const hai = pages.querySelector("#hai");
  const nextHint = stage.querySelector(".letter-next-hint");
  const readingPause = 0.21;
  const revealTail = 0.09;
  const foldDurations = [0.84, 0.94, 0.82];
  const stages = [];
  let activeFace = -1;
  const editableProfile = [han, hai].find((profile) => profile.hasAttribute("data-own-profile"));
  const editableStage = editableProfile === han ? 1 : 2;

  chapter.classList.add("is-letter-animated");
  const enoughSpace = [han, hai].every((profile) => {
    const { paddingTop, paddingBottom } = getComputedStyle(profile);
    const content = profile.querySelector(".profile-sheet");
    const usedHeight =
      content.scrollHeight + parseFloat(paddingTop) + parseFloat(paddingBottom);
    return usedHeight <= stage.clientHeight;
  });
  if (!enoughSpace || title.scrollHeight > stage.clientHeight - 64) {
    chapter.classList.remove("is-letter-animated");
    return undefined;
  }

  gsap.set(pages, { autoAlpha: 0 });
  gsap.set(title.children, { autoAlpha: 0, y: 18 });
  const sequence = gsap.timeline({ defaults: { ease: "sine.inOut" } });
  const pullStart = 0.31;
  const pullDuration = 0.46;
  const pullEnd = pullStart + pullDuration;
  const expandStart = pullEnd - 0.07;
  const expandDuration = 0.65;
  const handoffDuration = 0.17;
  // The captions match before the cover becomes visible.
  const handoffStart = expandStart + expandDuration - 0.12;
  sequence
    .addLabel("unseal", 0)
    .to(
      seal,
      { opacity: 0, y: -14, scale: 0.92, duration: 0.22 },
      "unseal",
    )
    .to(
      stage.querySelector(".letter-hint"),
      { autoAlpha: 0, duration: 0.16 },
      "unseal+=.04",
    )
    .fromTo(
      flap,
      { rotationX: 0 },
      { rotationX: -168, duration: 0.33 },
      "unseal+=.12",
    )
    .addLabel("pull", pullStart)
    .fromTo(
      sheet,
      { opacity: 0 },
      { opacity: 1, duration: 0.16 },
      "pull",
    )
    .set(flap, { zIndex: 1 }, "pull")
    .to(
      sheet,
      {
        y: () => -Math.min(202, envelope.clientHeight * 0.62),
        duration: pullDuration,
      },
      "pull",
    )
    .addLabel("expand", expandStart)
    .to(
      envelope.querySelectorAll(
        ".envelope-back, .envelope-pocket, .envelope-flap",
      ),
      {
        opacity: 0,
        y: 28,
        duration: 0.3,
      },
      "expand",
    )
    .to(
      sheet,
      {
        y: () => {
          const { height, top } = getComputedStyle(sheet);
          const envelopeHeight = parseFloat(getComputedStyle(envelope).height);
          return (envelopeHeight - parseFloat(height)) / 2 - parseFloat(top);
        },
        duration: handoffStart - pullEnd,
      },
      pullEnd,
    )
    .to(
      sheet,
      {
        "--letter-sheet-scale": () =>
          Math.max(
            (stage.clientWidth + 2) / sheet.clientWidth,
            (stage.clientHeight + 2) / sheet.clientHeight,
          ),
        duration: expandDuration,
      },
      "expand",
    )
    .fromTo(
      sheetCaption,
      {
        "--letter-caption-scale": () =>
          parseFloat(getComputedStyle(sheet).fontSize) /
          parseFloat(getComputedStyle(sheetCaption).fontSize),
      },
      { "--letter-caption-scale": 1, duration: handoffStart - expandStart },
      "expand",
    )
    .to(pages, { autoAlpha: 1, duration: handoffDuration }, handoffStart)
    .set(envelope, { opacity: 0 }, ">");

  const easeFold = gsap.parseEase("sine.inOut");
  // Move the hinge by the projected height of the fold without perspective.
  // Perspective shortens the visible face further, keeping it inside the stage.
  const easeTravel = (progress) => Math.sin(easeFold(progress) * Math.PI / 2);
  const profiles = [han, hai];
  const profileReveals = [];
  let start = handoffStart + handoffDuration;
  joints.forEach((joint, index) => {
    const duration = foldDurations[index];
    const flatAt = start + duration;
    const revealAt = start + duration / 2;
    const revealDuration = duration / 2 + revealTail;
    const readyAt = flatAt + revealTail;
    const panel = joint.querySelector(":scope > .letter-face");
    stages.push({ start, flatAt, readyAt });
    gsap.set(joint, { visibility: "hidden" });
    gsap.set(panel, { rotationX: -90, "--crease-shadow": 0.42 });
    sequence
      .set(joint, { visibility: "inherit" }, start)
      .to(
        paperRun,
        {
          y: () => -stage.clientHeight * (index + 1),
          duration,
          ease: easeTravel,
        },
        start,
      )
      .to(
        panel,
        { rotationX: 0, "--crease-shadow": 0.12, duration },
        start,
      )
      .set(joint, { overflow: "visible" }, ">");
    if (index === 0) {
      const stagger = 0.10;
      sequence.to(
        title.children,
        {
          autoAlpha: 1,
          y: 0,
          stagger,
          duration: revealDuration - stagger * (title.children.length - 1),
          ease: "power2.out",
        },
        revealAt,
      );
    } else {
      profileReveals.push(
        addProfileReveal(
          gsap,
          sequence,
          profiles[index - 1],
          revealAt,
          revealDuration,
        ),
      );
    }
    start = readyAt + readingPause;
  });

  // Keep the last page readable for the same scroll distance before unpinning.
  sequence.to({}, { duration: readingPause }, stages.at(-1).readyAt);

  function syncPage() {
    const time = sequence.time();
    const visibleFace =
      stages.findLastIndex(({ flatAt }) => time >= flatAt) + 1;
    if (visibleFace !== activeFace) {
      faces.forEach((face, index) => {
        face.inert = index !== visibleFace;
      });
      activeFace = visibleFace;
    }
    const hideHint = !stages.some(
      ({ readyAt }, index) =>
        time >= readyAt && time < (stages[index + 1]?.start ?? 0),
    );
    if (editableProfile) {
      const flat = time >= stages[editableStage].flatAt && time < (stages[editableStage + 1]?.start ?? Infinity);
      if (editableProfile.hasAttribute("data-profile-flat") !== flat)
        editableProfile.toggleAttribute("data-profile-flat", flat);
    }
    if (nextHint.hidden !== hideHint) nextHint.hidden = hideHint;
  }
  sequence.eventCallback("onUpdate", syncPage);
  syncPage();

  const trigger = ScrollTrigger.create({
    trigger: chapter,
    pin: stage,
    start: "top top",
    end: () => `+=${Math.round(stage.clientHeight * sequence.duration())}`,
    animation: sequence,
    scrub: hasLenis ? true : 0.12,
    anticipatePin: 1,
    invalidateOnRefresh: true,
    onRefresh() {
      syncPage();
      for (const reveal of profileReveals) reveal?.sync();
    },
  });
  const artwork = prepareSceneArtwork(envelope, "data-envelope-raster", [
    { element: envelope.querySelector(".envelope-back") },
    {
      element: envelope.querySelector(".envelope-pocket"),
      faces: ["::before", "::after"],
    },
    { element: flap.querySelector(".envelope-flap-face"), bleed: 12 },
  ]);
  const releasePaint = stagePaint(ScrollTrigger, trigger, [
    { lead: 3.4, end: 0.35, tail: 0.8, setActive: artwork.setActive },
    {
      lead: 2.2,
      end: 0.35,
      tail: 0.8,
      setActive: (active) => stage.toggleAttribute("data-envelope-shell", active),
    },
    {
      lead: 1.55,
      end: 0.35,
      tail: 0.65,
      setActive: (active) => stage.toggleAttribute("data-envelope-sheet", active),
    },
  ]);

  const positionAt = (time) =>
    Math.min(
      trigger.end - 1,
      Math.ceil(
        trigger.start + ((trigger.end - trigger.start) * time) / sequence.duration(),
      ),
    );
  return {
    positionFor(section) {
      if (section === han) return positionAt(stages[1].readyAt);
      if (section === hai) return positionAt(stages[2].readyAt);
      return undefined;
    },
    cleanup() {
      releasePaint();
      artwork.destroy();
      chapter.classList.remove("is-letter-animated");
      nextHint.hidden = true;
      faces.forEach((face) => {
        face.inert = false;
      });
      editableProfile?.removeAttribute("data-profile-flat");
      profileReveals.forEach((reveal) => reveal?.destroy());
    },
  };
}
