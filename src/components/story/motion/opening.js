export function setupOpening(root, gsap, ScrollTrigger, goToY) {
  const opening = root.querySelector(".opening");
  const stage = opening.querySelector(".opening-stage");
  const blind = opening.querySelector(".opening-blind");
  const slatLayer = blind.querySelector(".blind-slats");
  const control = blind.querySelector(".blind-control");
  const pullButton = control.querySelector("button");
  const title = opening.querySelector("#welcome-title");
  const eventScope = new AbortController();
  const slatCount = 20;
  const stackPitch = 3;
  const curtainLength = 0.29;
  const slats = [];
  let blindHeight = 0;
  let slatHeight = 0;
  let focusTitle = false;
  let gesture;
  let cancelClick = false;

  const fragment = document.createDocumentFragment();
  for (let index = 0; index < slatCount; index += 1) {
    const slat = document.createElement("div");
    slat.className = "blind-slat";
    const mark = document.createElement("div");
    mark.className = "blind-mark";
    slat.append(mark);
    fragment.append(slat);
    slats.push(slat);
  }
  slatLayer.append(fragment);
  opening.classList.add("is-animated");

  function measure() {
    blindHeight = stage.clientHeight;
    slatHeight = blindHeight / slatCount;
    blind.style.setProperty("--blind-height", `${blindHeight}px`);
    blind.style.setProperty("--slat-height", `${slatHeight + 0.7}px`);
    slats.forEach((slat, index) =>
      slat.style.setProperty("--mark-offset", `${-slatHeight * index}px`),
    );
  }

  const pull = { progress: 0 };
  function renderBlind() {
    const lift = pull.progress;
    if (lift >= 0.9995) {
      blind.hidden = true;
      return;
    }
    blind.hidden = false;
    const railTop = blindHeight - slatHeight - (blindHeight + 3) * lift;
    const slatTop = (index) =>
      Math.min(
        index * slatHeight,
        railTop - (slatCount - index - 1) * stackPitch,
      );
    for (let index = 0; index < slatCount; index += 1) {
      const top = slatTop(index);
      const next =
        index === slatCount - 1 ? railTop + slatHeight : slatTop(index + 1);
      const visibleHeight = Math.max(stackPitch, next - top);
      slats[index].style.transform =
        `translate3d(0,${top}px,0) scaleY(${(visibleHeight + 0.7) / (slatHeight + 0.7)})`;
    }
    control.hidden = lift > 0.32 && !gesture;
    control.style.transform = `translateY(${-lift * Math.min(blindHeight * 0.55, 280)}px)`;
    control.style.opacity = `${Math.max(0, 1 - lift * 3.1)}`;
  }

  measure();
  renderBlind();
  const sequence = gsap.timeline();
  sequence.to(
    pull,
    {
      progress: 1,
      duration: curtainLength,
      ease: "sine.inOut",
      onUpdate: renderBlind,
    },
    0,
  );
  sequence.fromTo(
    opening.querySelector(".balcony"),
    { autoAlpha: 0 },
    { autoAlpha: 1, duration: 0.12 },
    0.13,
  );
  sequence.fromTo(
    opening.querySelectorAll(".balcony-pane"),
    { xPercent: 0 },
    {
      xPercent: (index) => (index === 0 ? -103 : 103),
      duration: 0.17,
      ease: "sine.inOut",
    },
    0.29,
  );
  opening.querySelectorAll(".balcony-prop").forEach((prop, index) => {
    const arrival = 0.39 + index * 0.04;
    sequence.fromTo(
      prop,
      { autoAlpha: 0 },
      { autoAlpha: 1, duration: 0.036, ease: "power1.out" },
      arrival,
    );
    sequence.fromTo(
      prop,
      { y: () => -Math.min(blindHeight * 0.39, 340) },
      { y: 0, duration: 0.1, ease: "power2.in" },
      arrival,
    );
    sequence.fromTo(
      prop,
      { scaleX: 1.04, scaleY: 0.91 },
      {
        scaleX: 1,
        scaleY: 1,
        duration: 0.045,
        ease: "sine.out",
        immediateRender: false,
      },
      arrival + 0.1,
    );
  });
  const reveal = (selector, at, duration = 0.14, distance = 19) => {
    sequence.fromTo(
      opening.querySelector(selector),
      { autoAlpha: 0, y: distance },
      { autoAlpha: 1, y: 0, duration, ease: "power2.out" },
      at,
    );
  };
  reveal(".site-bar", 0.7, 0.09, -12);
  reveal(".welcome-copy .eyebrow", 0.7, 0.08);
  reveal("#welcome-title", 0.76, 0.09);
  reveal(".cover-photo", 0.83, 0.12, 25);
  reveal(".hero-byline", 0.89, 0.07);
  reveal(".welcome-copy .button", 0.935, 0.065);
  sequence.eventCallback("onUpdate", () => {
    if (focusTitle && sequence.time() > 0.81) {
      title.focus({ preventScroll: true });
      focusTitle = false;
    }
  });

  const trigger = ScrollTrigger.create({
    trigger: opening,
    pin: stage,
    start: "top top",
    end: () => `+=${Math.max(1740, blindHeight * 2.12)}`,
    animation: sequence,
    scrub: 0.82,
    anticipatePin: 1,
    invalidateOnRefresh: true,
    onRefreshInit: measure,
    onRefresh: renderBlind,
  });

  function openBalcony(focus = false) {
    focusTitle = focus;
    const progress = focus ? 0.82 : 0.7;
    goToY(
      trigger.start + (trigger.end - trigger.start) * progress,
      false,
      1.85,
    );
  }

  pullButton.addEventListener(
    "click",
    (event) => {
      if (!cancelClick || event.detail === 0) openBalcony(event.detail === 0);
      cancelClick = false;
    },
    { signal: eventScope.signal },
  );
  pullButton.addEventListener(
    "pointerdown",
    (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      cancelClick = false;
      gesture = {
        pointer: event.pointerId,
        startY: event.clientY,
        scrollY: window.scrollY,
        dragged: false,
      };
      pullButton.setPointerCapture(event.pointerId);
    },
    { signal: eventScope.signal },
  );
  pullButton.addEventListener(
    "pointermove",
    (event) => {
      if (gesture?.pointer !== event.pointerId) return;
      const distance = gesture.startY - event.clientY;
      if (Math.abs(distance) < 7 && !gesture.dragged) return;
      gesture.dragged = true;
      const curtainTravel = (trigger.end - trigger.start) * curtainLength;
      const next =
        gesture.scrollY + (distance * curtainTravel) / (blindHeight * 0.45);
      goToY(
        Math.min(
          trigger.start + curtainTravel * 0.98,
          Math.max(trigger.start, next),
        ),
        true,
      );
    },
    { signal: eventScope.signal },
  );
  pullButton.addEventListener(
    "pointerup",
    (event) => {
      if (gesture?.pointer !== event.pointerId) return;
      const { dragged, startY, scrollY } = gesture;
      gesture = undefined;
      if (!dragged) return;
      cancelClick = true;
      if (startY - event.clientY > 24) openBalcony();
      else goToY(scrollY);
    },
    { signal: eventScope.signal },
  );
  pullButton.addEventListener(
    "pointercancel",
    () => {
      gesture = undefined;
    },
    { signal: eventScope.signal },
  );

  return () => {
    eventScope.abort();
    slatLayer.replaceChildren();
    opening.classList.remove("is-animated");
    blind.hidden = false;
    control.hidden = false;
  };
}

function createTypewriter(paragraph) {
  const source = paragraph.querySelector("[data-typing-source]");
  const message = source.textContent.normalize("NFC");
  const visual = document.createElement("span");
  visual.setAttribute("aria-hidden", "true");
  const segmenter =
    typeof Intl.Segmenter === "function"
      ? new Intl.Segmenter("vi", { granularity: "grapheme" })
      : undefined;
  const graphemes = segmenter
    ? Array.from(segmenter.segment(message), ({ segment }) => segment)
    : [...message];
  const letters = [];

  for (const grapheme of graphemes) {
    if (/^\s+$/u.test(grapheme)) {
      visual.append(grapheme);
      continue;
    }
    const letter = document.createElement("span");
    letter.className = "typing-glyph";
    letter.textContent = grapheme;
    letters.push(letter);
    visual.append(letter);
  }

  source.classList.add("typing-source");
  paragraph.append(visual);
  let previousCount = -1;
  function render(progress) {
    const count = Math.round(progress * letters.length);
    if (count === previousCount) return;
    letters[previousCount]?.classList.remove("is-caret");
    const start = Math.max(0, Math.min(previousCount, count));
    const end = Math.max(previousCount, count);
    for (let index = start; index < end; index += 1)
      letters[index].classList.toggle("is-typed", index < count);
    letters[count]?.classList.add("is-caret");
    previousCount = count;
  }
  render(0);

  return {
    render,
    destroy: () => {
      visual.remove();
      source.classList.remove("typing-source");
    },
  };
}

export function addProfileReveal(gsap, sequence, profile, start, revealDuration) {
  const copy = profile.querySelector(".profile-copy");
  const portrait = profile.querySelector(".portrait");
  const typing = copy.querySelector("[data-profile-typing]");
  const headings = typing
    ? [...copy.children].filter((element) => element !== typing)
    : copy.children;
  const defaultDuration = 1.19;
  const pinned = revealDuration !== undefined;
  const timeScale = (revealDuration ?? defaultDuration) / defaultDuration;
  const at = (offset) => start + offset * timeScale;
  const portraitOffset = pinned ? 0.12 : 0.49;
  gsap.set(headings, { autoAlpha: 0, y: 22 });
  gsap.set(portrait, { autoAlpha: 0, y: 33 });
  sequence.to(
    headings,
    {
      autoAlpha: 1,
      y: 0,
      stagger: 0.19 * timeScale,
      duration: 0.32 * timeScale,
      ease: "power2.out",
    },
    start,
  );
  sequence.to(
    portrait,
    {
      autoAlpha: 1,
      y: 0,
      duration: pinned ? revealDuration - portraitOffset * timeScale : 0.44,
      ease: "power2.out",
    },
    at(portraitOffset),
  );
  if (!typing) return;

  const typewriter = createTypewriter(typing);
  const progress = { value: 0 };
  const film = portrait.querySelector(".portrait-film");
  gsap.set(typing, { autoAlpha: 0 });
  sequence.to(typing, { autoAlpha: 1, duration: 0.13 * timeScale }, at(0.36));
  sequence.to(
    progress,
    {
      value: 1,
      duration: 0.68 * timeScale,
      ease: "none",
      onUpdate: () => typewriter.render(progress.value),
    },
    at(0.38),
  );
  const filmOffset = 0.53;
  const filmDuration = (defaultDuration - filmOffset) * timeScale;
  sequence.fromTo(
    film.firstElementChild,
    { filter: "grayscale(1) sepia(.28) contrast(1.08)" },
    {
      filter: "grayscale(0) sepia(0) contrast(1)",
      duration: filmDuration,
      ease: "sine.inOut",
    },
    at(filmOffset),
  );
  sequence.fromTo(
    film,
    { "--film-veil": 0.46 },
    { "--film-veil": 0, duration: filmDuration, ease: "sine.inOut" },
    at(filmOffset),
  );
  return typewriter.destroy;
}

export function setupProfileReveals(root, gsap) {
  const cleanup = [...root.querySelectorAll(".profile")].map((profile) => {
    const sheet = profile.querySelector(".profile-sheet");
    const sequence = gsap.timeline({
      scrollTrigger: {
        trigger: profile,
        start: "top bottom",
        end: "top top",
        scrub: 0.84,
      },
    });
    sequence.fromTo(
      sheet,
      { rotationX: -43, scaleY: 0.45, "--paper-fold-shade": 0.88 },
      {
        rotationX: 0,
        scaleY: 1,
        "--paper-fold-shade": 0,
        duration: 0.53,
        ease: "sine.inOut",
      },
    );
    return addProfileReveal(gsap, sequence, profile, 0.54);
  });
  return () => cleanup.forEach((finish) => finish?.());
}
