import { setupWelcomeWords } from "./welcome-words.js";

export function setupOpening(root, gsap, ScrollTrigger, goToY) {
  const opening = root.querySelector(".opening");
  const stage = opening.querySelector(".opening-stage");
  const blind = opening.querySelector(".opening-blind");
  const slatLayer = blind.querySelector(".blind-slats");
  const control = blind.querySelector(".blind-control");
  const pullButton = control.querySelector("button");
  const title = opening.querySelector("#welcome-title");
  const eyebrow = opening.querySelector(".welcome-eyebrow");
  const bar = opening.querySelector(".site-bar");
  const words = setupWelcomeWords(title, gsap);
  const eventScope = new AbortController();
  const slatCount = 20;
  const stackPitch = 3;
  const curtainLength = 0.29;
  const slats = [];
  let blindHeight = 0;
  let slatHeight = 0;
  let focusTitle = false;
  let keyboardReveal = false;
  let retainTitleAt;
  let titleOffset = 0;
  let settleTitle = true;
  let titleCovered = true;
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
    const wasHidden = blind.hidden;
    if (lift >= 0.9995) {
      blind.hidden = true;
      if (!wasHidden && !ScrollTrigger.isRefreshing)
        updateTitle(titleOffset, settleTitle);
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
    if (wasHidden && !ScrollTrigger.isRefreshing)
      updateTitle(titleOffset, settleTitle);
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
  const reveal = (timeline, selector, at, duration = 0.14, distance = 19) => {
    timeline.fromTo(
      opening.querySelector(selector),
      { autoAlpha: 0, y: distance },
      { autoAlpha: 1, y: 0, duration, ease: "power2.out" },
      at,
    );
  };
  reveal(sequence, ".site-bar", 0.7, 0.09, -12);
  const tail = gsap.timeline();
  reveal(tail, ".cover-photo", 0, 0.12, 25);
  reveal(tail, ".hero-byline", 0.06, 0.07);
  reveal(tail, ".welcome-copy .button", 0.105, 0.065);
  const hold = gsap.to({}, { duration: 1 });
  sequence.add(tail, 0.83).add(hold, 0);

  let baseTravel, extraTravel, firstWord, spacing, wordCount, dropHeight;
  let lastEyebrow;
  const keyboardStop = () => Math.round(baseTravel * 0.82);

  function measureTitle() {
    baseTravel = Math.max(1740, blindHeight * 2.12);
    const viewportHeight = Math.min(blindHeight, window.innerHeight);
    extraTravel = Math.floor(viewportHeight * 0.55);
    const clearance =
      title.getBoundingClientRect().top - bar.getBoundingClientRect().bottom;
    dropHeight = Math.max(
      0,
      Math.min(
        120,
        viewportHeight * 0.125,
        stage.clientWidth * 0.16,
        clearance - 18,
      ),
    );
    wordCount = title.querySelectorAll("[data-welcome-word]").length;
    firstWord = Math.ceil(baseTravel * 0.742);
    spacing = Math.min(
      viewportHeight * (66 / 900),
      (viewportHeight * 0.4) / Math.max(1, wordCount - 1),
    );
    const lastWord = firstWord + spacing * Math.max(0, wordCount - 1);
    tail.startTime(Math.max(0.83, (lastWord + 12) / baseTravel));
    hold.duration(1 + extraTravel / baseTravel);
  }
  measureTitle();
  words.measure(dropHeight);

  const clamp = (value) => Math.min(1, Math.max(0, value));

  function updateTitle(offset, immediate = false) {
    titleOffset = offset;
    settleTitle = immediate;
    const covered = !blind.hidden || root.hasAttribute("data-album-loading");
    const progress = covered ? 0 : clamp((offset / baseTravel - 0.7) / 0.038);
    if (progress !== lastEyebrow) {
      eyebrow.style.opacity = progress ? "1" : "0";
      eyebrow.style.clipPath =
        progress === 1
          ? "none"
          : `inset(-.6em ${100 * (1 - progress)}% -.6em -.15em)`;
      eyebrow.style.transform =
        progress === 1 ? "" : `translateY(${5 * (1 - progress)}px)`;
      lastEyebrow = progress;
    }
    if (covered) {
      retainTitleAt = undefined;
      if (!titleCovered) words.update(0, true);
      titleCovered = true;
      keyboardReveal = false;
      return;
    }
    titleCovered = false;
    const count =
      offset < firstWord
        ? 0
        : Math.min(wordCount, Math.floor((offset - firstWord) / spacing) + 1);
    if (offset < keyboardStop() - 1 || count === wordCount)
      keyboardReveal = false;
    if (retainTitleAt !== undefined && (offset < retainTitleAt - 1 || count === wordCount))
      retainTitleAt = undefined;
    if (!immediate && focusTitle && offset >= keyboardStop() - 1) {
      // Keep the original keyboard scroll destination and reveal the whole heading for focus.
      focusTitle = false;
      keyboardReveal = true;
      words.update(wordCount, true);
      title.focus({ preventScroll: true });
      return;
    }
    words.update(keyboardReveal || retainTitleAt !== undefined ? wordCount : count, immediate);
  }

  const trigger = ScrollTrigger.create({
    trigger: opening,
    pin: stage,
    start: "top top",
    end: () => `+=${baseTravel + extraTravel}`,
    animation: sequence,
    scrub: 0.82,
    anticipatePin: 1,
    invalidateOnRefresh: true,
    onRefreshInit() {
      measure();
      measureTitle();
    },
    onRefresh(self) {
      // The pin has its refreshed width, so measure the final word wrapping.
      words.measure(dropHeight);
      renderBlind();
      updateTitle(self.scroll() - self.start, true);
    },
    onUpdate(self) {
      if (!ScrollTrigger.isRefreshing) updateTitle(self.scroll() - self.start);
    },
  });

  function openBalcony(focus = false) {
    focusTitle = focus;
    keyboardReveal = false;
    goToY(
      trigger.start + (focus ? keyboardStop() : baseTravel * 0.7),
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
      const curtainTravel = baseTravel * curtainLength;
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

  return {
    retainRestingTitle() {
      const offset = trigger.scroll() - trigger.start;
      if (offset < firstWord - 1 || offset > trigger.end - trigger.start) return;
      // The owner was reading the settled title when the new word count changed its marks.
      retainTitleAt = offset;
      updateTitle(offset, true);
    },
    syncPosition(y) {
      focusTitle = false;
      keyboardReveal = false;
      const offset = y - trigger.start;
      titleOffset = offset;
      settleTitle = true;
      if (offset >= baseTravel * 0.7 && offset <= trigger.end - trigger.start) {
        sequence.progress(clamp(offset / (trigger.end - trigger.start)), true);
        renderBlind();
      }
      updateTitle(offset, true);
    },
    cleanup() {
      eventScope.abort();
      words.cleanup();
      for (const property of ["opacity", "clip-path", "transform"])
        eyebrow.style.removeProperty(property);
      slatLayer.replaceChildren();
      opening.classList.remove("is-animated");
      blind.hidden = false;
      control.hidden = false;
      blind.style.removeProperty("--blind-height");
      blind.style.removeProperty("--slat-height");
      control.style.removeProperty("transform");
      control.style.removeProperty("opacity");
    },
  };
}

function createTypewriter(paragraph) {
  const source = paragraph.querySelector("[data-typing-source]");
  const profile = paragraph.closest("[data-own-profile]");
  const visual = document.createElement("span");
  visual.setAttribute("aria-hidden", "true");
  if (profile) visual.dataset.typingVisual = "";
  const segmenter =
    typeof Intl.Segmenter === "function"
      ? new Intl.Segmenter("vi", { granularity: "grapheme" })
      : undefined;
  let letters = [];
  let message;
  let progress = 0;
  let previousCount = -1;
  function refresh() {
    const next = source.textContent.normalize("NFC");
    if (message === next) return;
    message = next;
    const graphemes = segmenter
      ? Array.from(segmenter.segment(message), ({ segment }) => segment)
      : [...message];
    const fragment = document.createDocumentFragment();
    letters = [];
    for (const grapheme of graphemes) {
      if (/^\s+$/u.test(grapheme)) {
        fragment.append(grapheme);
        continue;
      }
      const letter = document.createElement("span");
      letter.className = "typing-glyph";
      letter.textContent = grapheme;
      letters.push(letter);
      fragment.append(letter);
    }
    visual.replaceChildren(fragment);
    previousCount = -1;
  }

  source.classList.add("typing-source");
  paragraph.append(visual);
  function render(value) {
    progress = value;
    if (profile?.hasAttribute("data-profile-editing")) return;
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
  const observer = profile && new MutationObserver(() => {
    if (profile.hasAttribute("data-profile-editing")) return;
    refresh();
    render(progress);
  });
  observer?.observe(source, { childList: true, characterData: true, subtree: true });
  if (profile) observer.observe(profile, { attributeFilter: ["data-profile-editing"] });
  if (!profile?.hasAttribute("data-profile-editing")) refresh();
  render(0);

  return {
    render,
    destroy: () => {
      observer?.disconnect();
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
  return { sync: () => typewriter.render(progress.value), destroy: typewriter.destroy };
}

export function setupProfileReveals(root, gsap) {
  const cleanup = [...root.querySelectorAll(".profile")].map((profile) => {
    const sheet = profile.querySelector(".profile-sheet");
    let reveal;
    const sequence = gsap.timeline({
      scrollTrigger: {
        trigger: profile,
        start: "top bottom",
        end: "top top",
        scrub: 0.84,
        onRefresh: () => reveal?.sync(),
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
    reveal = addProfileReveal(gsap, sequence, profile, 0.54);
    return reveal;
  });
  return () => cleanup.forEach((reveal) => reveal?.destroy());
}
