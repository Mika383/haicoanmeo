import { asset } from "./fixtures";

function text(context: CanvasRenderingContext2D, node: Element, x: number, y: number, width: number) {
  const style = getComputedStyle(node);
  const size = Number.parseFloat(style.fontSize);
  const line = Number.parseFloat(style.lineHeight) || size * 1.25;
  context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  context.fillStyle = style.color;
  context.textBaseline = "alphabetic";
  context.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
  let top = y + size * .92;
  let row = "";
  const content = node.textContent?.trim() ?? "";
  const label = style.textTransform === "uppercase" ? content.toLocaleUpperCase("vi") : content;
  for (const word of label.split(/\s+/)) {
    const next = row ? `${row} ${word}` : word;
    if (row && context.measureText(next).width > width) {
      context.fillText(row, x, top, width);
      row = word;
      top += line;
    } else row = next;
  }
  if (row) context.fillText(row, x, top, width);
  context.letterSpacing = "0px";
}

function copyHeading(context: CanvasRenderingContext2D, heading: HTMLElement, fit: (rect: DOMRect) => DOMRect) {
  const range = document.createRange();
  const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const style = getComputedStyle(node.parentElement!);
    context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    context.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
    context.fillStyle = style.color;
    const metrics = context.measureText("M");
    const contents = node.textContent ?? "";
    for (const match of contents.matchAll(/\S+/g)) {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const rect = fit(range.getBoundingClientRect());
      context.fillText(match[0], rect.left, rect.top
        + (rect.height - metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2
        + metrics.fontBoundingBoxAscent);
    }
  }
  context.letterSpacing = "0px";
}

export function preparePrintPage(stage: HTMLElement, timeline: HTMLElement, track: HTMLElement, ribbon: HTMLCanvasElement) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const paperLight = new Image();
  const tape = new Image();
  paperLight.src = asset("paper-light");
  tape.src = asset("tape");
  for (const image of [paperLight, tape]) void image.decode().catch(() => {});

  return async (dark: boolean, targetOffset: number) => {
    if (!context) return;
    const bounds = stage.getBoundingClientRect();
    const viewport = timeline.getBoundingClientRect();
    const stretchX = viewport.width / timeline.offsetWidth || 1;
    const stretchY = viewport.height / timeline.offsetHeight || 1;
    const fit = (r: DOMRect) => new DOMRect((r.left - viewport.left) / stretchX,
      (r.top - viewport.top) / stretchY, r.width / stretchX, r.height / stretchY);
    const scale = Math.min(1, 1080 / bounds.width);
    const { width, height } = bounds;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.scale(scale, scale);
    const paper = paperLight;
    context.fillStyle = dark ? "#dfc69f" : "#e4caa5";
    context.fillRect(0, 0, width, height);
    if (paper.complete && paper.naturalWidth) context.drawImage(paper, 0, 0, width, height);
    if (dark) {
      context.fillStyle = "#6c481b16";
      context.fillRect(0, 0, width, height);
    }
    const trackY = fit(track.getBoundingClientRect()).top;
    if (!ribbon.hidden && ribbon.width > 0) context.drawImage(ribbon, -targetOffset, trackY, track.offsetWidth, 220);
    for (const el of timeline.querySelectorAll(".eyebrow, .timeline-hint, .memory-empty")) {
      const rect = fit(el.getBoundingClientRect());
      text(context, el, rect.left, rect.top, rect.width + 4);
    }
    const title = timeline.querySelector("h2");
    if (title) copyHeading(context, title, fit);
    const count = track.querySelectorAll("[data-memory]").length;
    const offsetRatio = targetOffset / Math.max(1, track.offsetWidth - timeline.offsetWidth);
    const selected = count ? Math.round(Math.min(1, offsetRatio) * (count - 1)) + 1 : 0;
    for (const control of timeline.querySelectorAll<HTMLElement>(".timeline-controls :is(button, a, .progress-group > span, .timeline-progress)")) {
      const rect = fit(control.getBoundingClientRect());
      const style = getComputedStyle(control);
      if (control.matches(".timeline-progress")) {
        context.fillStyle = style.backgroundColor;
        context.beginPath();
        context.roundRect(rect.x, rect.y, rect.width, rect.height, 2);
        context.fill();
        if (selected) {
          context.fillStyle = getComputedStyle(control.firstElementChild!).backgroundColor;
          context.fillRect(rect.x, rect.y, rect.width * selected / count, rect.height);
        }
        continue;
      }
      if (control.matches("button, a")) {
        context.globalAlpha = (control.hasAttribute("data-previous") && selected <= 1)
          || (control.hasAttribute("data-next") && selected === count) ? .48 : 1;
        context.beginPath();
        context.roundRect(rect.left, rect.top, rect.width, rect.height, 22);
        context.fillStyle = style.backgroundColor;
        context.fill();
        context.strokeStyle = style.borderTopColor;
        context.stroke();
        context.textAlign = "center";
        text(context, control, rect.left + rect.width / 2, rect.top + (rect.height - 13) / 2, rect.width - 8);
        context.textAlign = "start";
        context.globalAlpha = 1;
      } else if (control.hasAttribute("data-current")) {
        context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        context.fillStyle = style.color;
        context.fillText(String(selected).padStart(2, "0"), rect.x, rect.y + Number.parseFloat(style.fontSize) * .92);
      } else {
        text(context, control, rect.left, rect.top, rect.width + 2);
      }
    }
    for (const li of track.querySelectorAll<HTMLElement>("[data-memories] > li")) {
      const x = li.offsetLeft - targetOffset;
      const w = li.offsetWidth;
      if (x > width || x + w < 0) continue;
      const card = li.querySelector<HTMLButtonElement>(".memory-card")!;
      const h = card.offsetHeight;
      context.save();
      context.translate(x + w / 2, trackY + li.offsetTop + h / 2);
      context.rotate(Number.parseFloat(getComputedStyle(card).rotate) * Math.PI / 180 || 0);
      context.translate(-w / 2, -h / 2);
      context.fillStyle = dark ? "#d7b993" : "#f1e3c9";
      context.shadowColor = "#41251bab";
      context.shadowBlur = 13;
      context.shadowOffsetX = 5;
      context.shadowOffsetY = 9;
      context.fillRect(0, 0, w, h);
      context.shadowColor = "transparent";
      const img = card.querySelector("img");
      const frame = card.querySelector<HTMLElement>("[data-memory-image]") ?? img;
      const iw = w - 18;
      const ih = frame?.offsetHeight ?? 135;
      context.fillStyle = "#bda78e";
      context.fillRect(9, 9, iw, ih);
      if (img?.complete && img.naturalWidth) {
        const fit = Math.max(iw/img.naturalWidth, ih/img.naturalHeight);
        const sourceW = iw/fit;
        const sourceH = ih/fit;
        context.drawImage(img, (img.naturalWidth-sourceW)/2, (img.naturalHeight-sourceH)/2, sourceW, sourceH, 9, 9, iw, ih);
      }
      if (tape.complete && tape.naturalWidth) {
        const single = (Number(card.dataset.memory) + 1) % 2 === 0;
        for (const side of single ? [0] : [-1, 1]) {
          context.save();
          context.translate(side === 0 ? w * .49 : side < 0 ? 19 : w - 19, side === 0 ? 3 : 11);
          context.rotate(side === 0 ? -.14 : side * .646);
          context.drawImage(tape, -32.5, -13.5, 65, 27);
          context.restore();
        }
      }
      const body = card.querySelector(".memory-card-body");
      if (body) {
        const bodyTop = body.getBoundingClientRect().top;
        for (const line of body.children) {
          text(context, line, 14, 9 + ih + 8 + (line.getBoundingClientRect().top - bodyTop) / stretchY, w - 28);
        }
      }
      context.restore();
    }
    return createImageBitmap(canvas, { imageOrientation: "flipY" });
  };
}
