const stagger = 70;
const fallTime = 0.3;
const clearMotion = "transform,willChange";

function measureRebound(target, clearance, inkHeight) {
  // A little compression at the apex lets the bottom lift without lifting ink into the preceding line.
  const compression = Math.min(
    0.2,
    Math.max(0, target - clearance) / Math.max(1, inkHeight),
  );
  return {
    rise: Math.min(target, clearance + inkHeight * compression),
    compression,
  };
}

function measureWords(title, firstDropHeight) {
  const context = document.createElement("canvas").getContext("2d");
  let line;

  const measured = Array.from(
    title.querySelectorAll("[data-welcome-word]"),
    (word) => {
      const { top, height } = word.getBoundingClientRect();
      const { fontStyle, fontWeight, fontSize, fontFamily } =
        getComputedStyle(word);
      if (context)
        context.font = `${fontStyle} ${fontWeight} ${fontSize} ${fontFamily}`;
      const metrics = context?.measureText(word.textContent);
      const fontSizePx = parseFloat(fontSize);
      const ascent = metrics?.fontBoundingBoxAscent ?? fontSizePx;
      const descent = metrics?.fontBoundingBoxDescent ?? fontSizePx * 0.25;
      const baseline = top + (height + ascent - descent) / 2;
      const inkTop =
        baseline - (metrics?.actualBoundingBoxAscent ?? fontSizePx * 0.8);

      // Compare baselines so font changes within one visual line do not create a new line.
      if (!line || baseline - line.baseline > height / 2) {
        line = { baseline, previous: line };
      } else {
        line.baseline = Math.max(line.baseline, baseline);
      }
      return {
        word,
        line,
        inkTop,
        inkHeight: Math.max(0, top + height - inkTop),
      };
    },
  );

  return measured.map(({ word, line, inkTop, inkHeight }) => {
    if (!line.previous) {
      return {
        word,
        line,
        height: firstDropHeight,
        clearance: Infinity,
        rebounds: [
          { rise: firstDropHeight * 0.28, compression: 0 },
          { rise: firstDropHeight * 0.09, compression: 0 },
        ],
      };
    }
    const pitch = line.baseline - line.previous.baseline;
    const clearance = Math.max(0, inkTop - line.previous.baseline - 0.5);
    const height = Math.min(firstDropHeight, pitch * 0.55);
    const firstPeak = Math.max(pitch * 0.23, pitch >= 55 ? 16 : 0);
    const secondPeak = Math.max(pitch * 0.085, pitch >= 55 ? 6 : 0);
    return {
      word,
      line,
      height,
      clearance,
      rebounds: [
        measureRebound(firstPeak, clearance, inkHeight),
        measureRebound(secondPeak, clearance, inkHeight),
      ],
    };
  });
}

export function setupWelcomeWords(title, gsap) {
  let items = [];
  let requested = 0;
  let started = 0;
  let lastStart = -Infinity;
  let timer;
  let firstDropHeight = 0;

  function settleLayout() {
    // Restore normal inline typography when the whole title has finished moving.
    title.toggleAttribute(
      "data-welcome-resting",
      requested === items.length &&
        started === requested &&
        items.every(({ motion }) => !motion),
    );
  }

  function reset(item, visible) {
    item.motion?.kill();
    item.motion = null;
    item.landed = visible;
    gsap.set(item.word, { opacity: Number(visible), clearProps: clearMotion });
  }

  function drop(item) {
    const { word, motion, height, clearance, rebounds } = item;
    const distance = motion
      ? Math.max(0, -Number(gsap.getProperty(word, "y")))
      : height;
    const reboundScale =
      motion && height ? Math.min(1, Math.max(0.25, distance / height)) : 1;
    const [firstPeak, secondPeak] = rebounds.map(({ rise, compression }) => ({
      y: -rise * reboundScale,
      scaleY: 1 - compression * reboundScale,
    }));
    const duration =
      item.line.previous && firstDropHeight
        ? fallTime * Math.sqrt(distance / firstDropHeight)
        : fallTime;
    // The word can start above the previous baseline, but becomes visible below it.
    const fadeAt =
      distance > clearance ? duration * Math.sqrt(1 - clearance / distance) : 0;
    motion?.kill();
    item.landed = false;
    if (!motion) gsap.set(word, { y: -height, opacity: 0 });
    word.style.willChange = "transform, opacity";
    item.motion = gsap
      .timeline({
        onComplete() {
          reset(item, true);
          settleLayout();
        },
      })
      .to(word, { opacity: 1, duration: 0.09, ease: "power1.out" }, fadeAt)
      .to(
        word,
        {
          y: 0,
          scaleX: 1,
          scaleY: 1,
          duration,
          ease: "power1.in",
          onComplete() {
            item.landed = true;
            playNext();
          },
        },
        0,
      )
      .to(word, { scaleX: 1.08, scaleY: 0.86, duration: 0.045 }, duration)
      .to(
        word,
        {
          ...firstPeak,
          scaleX: 1,
          duration: 0.125,
          ease: "power1.out",
        },
        duration + 0.045,
      )
      .to(
        word,
        { y: 0, scaleY: 1, duration: 0.125, ease: "power1.in" },
        duration + 0.17,
      )
      .to(word, { scaleX: 1.03, scaleY: 0.95, duration: 0.035 })
      .to(word, {
        ...secondPeak,
        scaleX: 1,
        duration: 0.075,
        ease: "power1.out",
      })
      .to(word, { y: 0, scaleY: 1, duration: 0.075, ease: "power1.in" });
  }

  function lift(item) {
    item.motion?.kill();
    item.word.style.willChange = "transform, opacity";
    const y = Number(gsap.getProperty(item.word, "y"));
    const target = Math.max(
      -item.clearance,
      Math.min(y, 0) - item.height * 0.3,
    );
    const scaleY =
      y < -item.clearance ? gsap.getProperty(item.word, "scaleY") : 1;
    item.motion = gsap.to(item.word, {
      y: Math.min(y, target),
      opacity: 0,
      scaleX: 1,
      scaleY,
      duration: 0.24,
      ease: "power1.out",
      onComplete: () => reset(item, false),
    });
  }

  function playNext() {
    if (timer || started === requested) return;
    const previous = items[started - 1];
    if (
      started < requested &&
      previous &&
      items[started].line !== previous.line &&
      !previous.landed
    )
      return;
    const delay = lastStart + stagger - performance.now();
    if (delay > 0) {
      timer = window.setTimeout(() => {
        timer = undefined;
        playNext();
      }, delay);
      return;
    }
    lastStart = performance.now();
    if (started < requested) drop(items[started++]);
    else lift(items[--started]);
    playNext();
  }

  function cleanup() {
    title.removeAttribute("data-welcome-resting");
    clearTimeout(timer);
    timer = undefined;
    lastStart = -Infinity;
    started = requested = 0;
    for (const { word, motion } of items) {
      motion?.kill();
      gsap.set(word, { clearProps: `${clearMotion},opacity` });
    }
  }

  return {
    measure(dropHeight) {
      cleanup();
      firstDropHeight = dropHeight;
      items = measureWords(title, dropHeight);
    },
    update(count, immediate = false) {
      requested = count;
      if (count < items.length) title.removeAttribute("data-welcome-resting");
      if (immediate) {
        clearTimeout(timer);
        timer = undefined;
        lastStart = -Infinity;
        started = requested;
        items.forEach((item, index) => reset(item, index < count));
        settleLayout();
      } else {
        playNext();
      }
    },
    cleanup,
  };
}
