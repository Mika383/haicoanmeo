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
