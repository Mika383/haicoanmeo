import { projectPaper, type PaperCorners, type ScreenPoint } from "../letter-scene/projection";
import { between, enterPaper, folds, handoff, part } from "../letter-scene/timing";
import type { HousePaint } from "./acts";
function makeTypewriter(typing: HTMLElement) {
  const source = typing.querySelector<HTMLElement>("[data-typing-source]")!;
  let text = source.textContent ?? "";
  let graphemes = typeof Intl.Segmenter === "function"
    ? [...new Intl.Segmenter("vi", { granularity: "grapheme" }).segment(text)].map(({ segment }) => segment)
    : Array.from(text);
  const visual = document.createElement("span");
  const pending = document.createElement("span");
  const shown = document.createTextNode("");
  visual.dataset.typingVisual = "";
  visual.setAttribute("aria-hidden", "true");
  pending.dataset.untyped = "";
  visual.append(shown, pending);
  typing.append(visual);
  source.dataset.typingHidden = "";
  let last = -1;
  return {
    render(progress: number) {
      const nextText = source.textContent ?? "";
      if (nextText !== text) {
        text = nextText;
        graphemes = typeof Intl.Segmenter === "function"
          ? [...new Intl.Segmenter("vi", {granularity: "grapheme"}).segment(text)].map(({segment}) => segment)
          : Array.from(text);
        last = -1;
      }
      const visible = Math.round(progress * graphemes.length);
      if (visible === last) return;
      last = visible;
      shown.data = graphemes.slice(0, visible).join("");
      pending.textContent = graphemes.slice(visible).join("");
    },
    destroy() {
      visual.remove();
      delete source.dataset.typingHidden;
    },
  };
}

export function createLetterLayers(root: HTMLElement) {
  const stage = root.querySelector<HTMLElement>(".letter-stage")!;
  const pages = stage.querySelector<HTMLElement>(".letter-pages")!;
  const coverClip = stage.querySelector<HTMLElement>(".letter-cover-clip")!;
  const shadow = stage.querySelector<HTMLElement>(".letter-fold-shadow")!;
  const faces = [...stage.querySelectorAll<HTMLElement>(".letter-face")];
  const joints = [...stage.querySelectorAll<HTMLElement>(".letter-joint")];
  const leaves = stage.querySelector<HTMLElement>(".letter-foliage")!;
  const windowPattern = stage.querySelector<HTMLElement>(".window-pattern")!;
  const hint = stage.querySelector<HTMLElement>(".letter-hint")!;
  const typing = makeTypewriter(stage.querySelector<HTMLElement>("[data-profile-typing]")!);
  let painted: {shot: {width: number; height: number; progress: number}; points: PaperCorners; pocketLip?: ScreenPoint[] | null; approach: number; exposure: number} | undefined;
  let width = innerWidth, height = innerHeight, dark = false, activeFace = -2;
  const primed = joints.length;
  function poseLetter(value: number) {
    const pose = painted;
    const aligned = value >= handoff;
    if (!aligned) {
      const compatible = pose && pose.shot.width === width && pose.shot.height === height && pose.shot.progress >= enterPaper && pose.shot.progress < handoff;
      coverClip.style.opacity = compatible ? String(between(pose.shot.progress, enterPaper, .141)) : "0";
      if (compatible) {
        faces[0].style.transform = projectPaper(pose.points, width, height);
        const lip = pose.pocketLip;
        coverClip.style.clipPath = lip
          ? `polygon(0 0, 100% 0, 100% ${lip[2][1]}px, ${[...lip].reverse().map(([x, y]) => `${x}px ${y}px`).join(", ")}, 0 ${lip[0][1]}px)`
          : "";
        faces[0].style.setProperty("--fold-shade", String(0.39 * (1 - pose.approach)));
        faces[0].style.setProperty("--letter-ink", String(between(pose.exposure, 0.52, 0.84)));
        const [a, b, , d] = pose.points;
        const across = Math.hypot(b[0] - a[0], b[1] - a[1]) / width;
        const down = Math.hypot(d[0] - a[0], d[1] - a[1]) / height;
        // Preserve the proportions of printed type on the landscape sheet,
        // then ease into the actual reading layout as the four edges align.
        faces[0].style.setProperty("--letter-type-stretch", String(Math.min(3.1, across / down)));
      }
    } else {
      coverClip.style.opacity = value < folds[0].end ? "1" : "0";
      faces[0].style.transform = "";
      coverClip.style.clipPath = "";
      faces[0].style.setProperty("--fold-shade", "0");
      faces[0].style.setProperty("--letter-ink", "1");
      faces[0].style.setProperty("--letter-type-stretch", "1");
    }
    leaves.parentElement!.style.opacity = String(between(value, .30, .32));
    const drift = Math.sin(value * 19) * 1.4;
    const arc = between(value, 0.04, 1);
    const exit = between(value, .92, .955);
    const sweep = arc * Math.min(width * .095, 113);
    leaves.style.transform = `translate(${sweep + drift * 2}px, ${arc * 39 - drift * 2}px) rotate(${arc * 8 + drift * .42}deg) scale(${1 + arc * 192 / width}, ${1 + arc * 110 / height})`;
    windowPattern.style.transform = `translate(${sweep * .63}px, ${arc * 30}px) skewX(${arc * 7}deg) scale(${1 + arc * 220 / width}, ${1 + arc * 100 / height})`;
    const overCopy = between(value, 0.56, 0.66) * (1 - between(value, .96, 1));
    leaves.parentElement!.style.setProperty("--shadow-density", String((dark ? .25 : .31) - overCopy * .16));
    hint.style.opacity = String(between(value, .008, .03) * (1 - between(value, .05, .1)));

    let currentFace = 0;
    let cast = 0;
    let castAt = 0;
    let castWidth = 1;
    for (let index = 0; index < folds.length; index++) {
      const fold = folds[index];
      const amount = between(value, fold.start, fold.end);
      const joint = joints[index];
      const face = faces[index + 1];
      const show = value > fold.start && value < (folds[index + 1]?.end ?? 1);
      joint.style.opacity = show ? "1" : index < primed ? ".006" : "0";
      const nextAmount = folds[index + 1] ? between(value, folds[index + 1].start, folds[index + 1].end) : exit;
      const hingeY = (1 - Math.sin(amount * Math.PI / 2)) * height - Math.sin(nextAmount * Math.PI / 2) * height;
      joint.style.transform = show ? `translateY(${hingeY}px)` : "";
      face.style.transform = show ? `rotateX(${-89.7 * (1 - amount)}deg)` : "";
      if (index === folds.length - 1 && exit > 0) {
        joint.style.transform = `translate3d(${exit * width * .18}px,${-exit * height * 1.45}px,${Math.sin(exit * Math.PI / 2) * 180}px) rotate(${-exit * 12}deg)`;
        face.style.transform = `rotateX(${exit * 13}deg)`;
      }
      face.style.setProperty("--fold-shade", String(Math.sin((1 - amount) * Math.PI / 2) * 0.78));
      if (amount > 0 && amount < 1) {
        const angle = (1 - amount) * Math.PI / 2;
        const perspective = 1 + Math.sin(angle) * height / 1300;
        cast = Math.sin(Math.PI * amount);
        castAt = hingeY + Math.cos(angle) * height / perspective - height * .075;
        castWidth = Math.min(1, 1 / perspective + .13);
      }
      if (amount >= 1) currentFace = index + 1;
    }
    shadow.style.opacity = String(Math.max(.004, cast * .92, Math.sin(exit * Math.PI) * .75));
    const shadowY = exit > 0 ? height * (.83 - exit * 1.25) : castAt;
    shadow.style.transform = `translate(${exit * width * .16}px,${shadowY}px) scaleX(${castWidth * (1 - .24 * exit)})`;
    shadow.style.filter = exit > 0 ? `blur(${2 + exit * 12}px)` : "";
    faces[0].style.translate = `0 ${-Math.sin(between(value, folds[0].start, folds[0].end) * Math.PI / 2) * height}px`;
    if (value < handoff || value >= .92) currentFace = -1;
    if (activeFace !== currentFace) {
      faces.forEach((face, index) => { face.inert = index !== currentFace; });
      activeFace = currentFace;
    }
    faces[2].toggleAttribute("data-profile-flat", currentFace === 2 && value >= .727 && value < folds[2].start);
    faces[3].toggleAttribute("data-profile-flat", currentFace === 3 && value < .92);
    const amber = dark ? 0 : between(value, .32, 1) * .16;
    pages.style.setProperty("--letter-evening", String(amber));
    typing.render(part(value, 0.625, 0.727));
  }

  return {
    render(value: number, isDark: boolean, frame?: HousePaint) {
      dark = isDark; width = stage.clientWidth || innerWidth; height = stage.clientHeight || innerHeight;
      if (frame?.points) painted = {...frame, shot: frame.request, points: frame.points, approach: frame.approach ?? 1, exposure: frame.exposure ?? 1};
      poseLetter(value);
    },
    dispose() {
      leaves.parentElement!.style.removeProperty("opacity");
      typing.destroy();
      for (const node of [...faces, ...joints, pages, coverClip, shadow, leaves, leaves.parentElement!, windowPattern, hint]) node.removeAttribute("style");
      for (const face of faces) { face.inert = false; face.removeAttribute("data-profile-flat"); }
    },
  };
}
