function railGradient(intervals, height, part) {
  const day = `var(--night-${part}-day)`;
  const night = `var(--night-${part}-ink)`;
  const stops = [`${day} 0px`];
  for (const [top, bottom] of intervals) {
    stops.push(
      `${day} ${top}px`, `${night} ${top}px`, `${night} ${bottom}px`, `${day} ${bottom}px`,
    );
  }
  stops.push(`${day} ${height}px`);
  return `linear-gradient(to bottom, ${stops.join(", ")})`;
}

export function createNightRail(root, stage) {
  const rail = root.querySelector(".story-index");
  const links = [...rail.querySelectorAll(".story-index-list a")];
  const track = rail.querySelector(".story-scrollbar-track");
  const thumb = rail.querySelector(".story-scrollbar-thumb");
  let frame = 0;
  let active = false;
  let paper = null;
  let applied = false;
  let gradient;

  function clear() {
    if (!applied) return;
    applied = false;
    for (const element of [...links, thumb, track]) {
      element.removeAttribute("data-night-ink");
      element.removeAttribute("data-night-paper");
    }
    track.style.removeProperty("--night-rail-fill");
    track.style.removeProperty("--night-progress-fill");
    gradient = undefined;
  }

  function paint() {
    frame = 0;
    const scene = stage.getBoundingClientRect();
    if (!active || scene.bottom <= 0 || scene.top >= innerHeight) {
      clear();
      return;
    }
    const readingPage = paper && {
      left: scene.left + paper.left, top: scene.top + paper.top,
      right: scene.right - paper.right, bottom: scene.bottom - paper.bottom,
    };
    const intervalsAt = (x) => {
      if (x < scene.left || x > scene.right) return [];
      if (readingPage && x >= readingPage.left && x <= readingPage.right) {
        return [[scene.top, readingPage.top], [readingPage.bottom, scene.bottom]];
      }
      return [[scene.top, scene.bottom]];
    };
    const linkModes = [...links, thumb].map((element) => {
      const box = element.getBoundingClientRect();
      const x = (box.left + box.right) / 2;
      const y = (box.top + box.bottom) / 2;
      const night = intervalsAt(x).some(([top, bottom]) => y >= top && y < bottom);
      const tone = readingPage && x >= readingPage.left && x <= readingPage.right &&
        y >= readingPage.top && y < readingPage.bottom ? paper.tone : "";
      return [element, night, tone];
    });
    const bounds = track.getBoundingClientRect();
    const intervals = intervalsAt((bounds.left + bounds.right) / 2)
      .map(([top, bottom]) => [Math.max(0, top - bounds.top), Math.min(bounds.height, bottom - bounds.top)])
      .filter(([top, bottom]) => bottom > top);
    const fill = intervals.length ? railGradient(intervals, bounds.height, "rail") : undefined;
    for (const [element, night, tone] of linkModes) {
      element.toggleAttribute("data-night-ink", night);
      if (!tone) element.removeAttribute("data-night-paper");
      else if (element.dataset.nightPaper !== tone) element.dataset.nightPaper = tone;
    }
    track.toggleAttribute("data-night-ink", Boolean(fill));
    if (fill !== gradient) {
      if (fill) {
        track.style.setProperty("--night-rail-fill", fill);
        track.style.setProperty("--night-progress-fill", railGradient(intervals, bounds.height, "progress"));
      } else {
        track.style.removeProperty("--night-rail-fill");
        track.style.removeProperty("--night-progress-fill");
      }
      gradient = fill;
    }
    applied = true;
  }

  return {
    update(nextActive, nextPaper) {
      active = nextActive;
      paper = nextPaper;
      if (active || applied) {
        if (!frame) frame = requestAnimationFrame(paint);
      }
    },
    dispose() {
      cancelAnimationFrame(frame);
      clear();
    },
  };
}
