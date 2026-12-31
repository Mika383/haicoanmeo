const paperUrl = "/story/house/paper-right.webp";
const leftPaperUrl = "/story/house/paper-left.webp";
const tapeUrl = "/story/closing/tape.webp";
const flowerUrl = "/story/house/pressed-flower.svg";
const clamp = (value: number, max: number) => Math.max(0, Math.min(max, value));

export function createAlbumPrinter() {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const paper = new Image(), leftPaper = new Image(), tape = new Image(), flower = new Image();
  paper.src = paperUrl; leftPaper.src = leftPaperUrl; tape.src = tapeUrl; flower.src = flowerUrl;
  const ready = Promise.all([paper, leftPaper, tape, flower].map(image => image.decode().catch(() => {})));
  const usable = (image: HTMLImageElement) => image.complete && image.naturalWidth > 0;

  function paint(leaf: HTMLElement) {
    if (!ctx || !leaf.isConnected) return false;
    const width = leaf.offsetWidth, height = leaf.offsetHeight;
    if (!width || !height) return false;
    const scale = Math.min(1.12, 690 / width, 920 / height);
    canvas.width = Math.round(width * scale); canvas.height = Math.round(height * scale);
    ctx.scale(canvas.width / width, canvas.height / height);
    ctx.fillStyle = "#faf0dd";
    ctx.fillRect(0, 0, width, height);
    const sheet = leaf.dataset.albumSide === "left" ? leftPaper : paper;
    if (usable(sheet)) ctx.drawImage(sheet, 0, 0, width, height);
    if (leaf.dataset.albumLeaf === "flower" && usable(flower)) {
      ctx.drawImage(flower, width * .28, (height - width * .44 / .65) / 2, width * .44, width * .44 / .65);
    }
    const box = leaf.getBoundingClientRect();
    const sx = width / box.width, sy = height / box.height;
    const range = document.createRange();
    const walker = document.createTreeWalker(leaf, NodeFilter.SHOW_TEXT);
    // Use the actual DOM line positions, including wrapping, accents and truncation.
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!parent || parent.closest("button[data-add-memory], .sr-only, [data-memory-pencil]")) continue;
      const style = getComputedStyle(parent);
      if (style.display === "none") continue;
      const size = Number.parseFloat(style.fontSize);
      ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      ctx.fillStyle = style.color;
      ctx.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
      const clip = parent.closest(".memory-card-title, .memory-card-summary, .ending-copy p")?.getBoundingClientRect();
      const metrics = ctx.measureText("M");
      const text = node.textContent ?? "";
      let truncated = false;
      for (const word of text.matchAll(/\S+/gu)) {
        range.setStart(node, word.index); range.setEnd(node, word.index + word[0].length);
        const r = range.getBoundingClientRect();
        if (clip && r.top >= clip.bottom - 2) { truncated = true; break; }
        if (r.width < .1) continue;
        const display = style.textTransform === "uppercase" ? word[0].toLocaleUpperCase() : word[0];
        ctx.fillText(display, (r.left - box.left) * sx,
          (r.top - box.top + r.height / 2) * sy + (metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2);
      }
      if (truncated && clip) ctx.fillText("…", (clip.right - box.left) * sx - size, (clip.bottom - box.top) * sy - 3);
    }
    ctx.letterSpacing = "0px";
    const frame = leaf.querySelector<HTMLElement>("[data-print-photo]");
    const img = frame?.querySelector("img");
    const preview = frame?.querySelector<HTMLElement>("[data-home-photo-preview]");
    let photo = img;
    if (preview?.style.backgroundImage) {
      const source = new Image();
      source.src = preview.style.backgroundImage.slice(5, -2);
      // A decoded local preview is usually reused from Chrome's image cache.
      if (usable(source)) photo = source;
    }
    if (frame?.offsetWidth) {
      const r = frame.getBoundingClientRect();
      const style = getComputedStyle(frame);
      const w = frame.offsetWidth, h = frame.offsetHeight;
      const padding = Number.parseFloat(style.paddingLeft) || 0;
      const iw = w - padding * 2, ih = h - padding * 2;
      const rotation = Number.parseFloat(style.rotate) * Math.PI / 180 || 0;
      ctx.save();
      ctx.translate((r.left - box.left + r.width / 2) * sx, (r.top - box.top + r.height / 2) * sy);
      ctx.rotate(rotation); ctx.translate(-w / 2, -h / 2);
      ctx.shadowColor = "#52291845"; ctx.shadowBlur = 12; ctx.shadowOffsetY = 6;
      ctx.fillStyle = "#fff9ea"; ctx.fillRect(0, 0, w, h);
      ctx.shadowColor = "transparent"; ctx.fillStyle = "#decaaf"; ctx.fillRect(padding, padding, iw, ih);
      if (photo && usable(photo) && iw > 0 && ih > 0) {
        const crop = Math.max(iw / photo.naturalWidth, ih / photo.naturalHeight);
        const sw = clamp(iw / crop, photo.naturalWidth), sh = clamp(ih / crop, photo.naturalHeight);
        ctx.drawImage(photo, (photo.naturalWidth - sw) / 2, (photo.naturalHeight - sh) / 2, sw, sh, padding, padding, iw, ih);
      }
      if (photo && usable(tape)) {
        const single = leaf.dataset.memoryLayout === "3";
        for (const side of single ? [0] : [-1, 1]) {
          ctx.save(); ctx.translate(side === 0 ? w / 2 : side < 0 ? 13 : w - 11, single ? 2 : 8);
          ctx.rotate(side === 0 ? -.12 : side * .575); ctx.drawImage(tape, -28, -12, 56, 24); ctx.restore();
        }
      }
      ctx.restore();
    }
    const herb = leaf.querySelector<HTMLElement>(".memory-pressed-flower");
    if (herb && usable(flower)) {
      const r = herb.getBoundingClientRect();
      ctx.save(); ctx.translate((r.left - box.left + r.width / 2) * sx, (r.top - box.top + r.height / 2) * sy);
      ctx.rotate(13 * Math.PI / 180);
      ctx.drawImage(flower, -herb.offsetWidth / 2, -herb.offsetHeight / 2, herb.offsetWidth, herb.offsetHeight); ctx.restore();
    }
    return true;
  }
  return async (leaf: HTMLElement) => {
    await ready;
    const transform = leaf.style.transform;
    try {
      // Measure the same unprojected layout the texture occupies, including
      // the quadrilateral's skew on the left page.
      if (transform) leaf.style.transform = "none";
      if (!paint(leaf)) return;
      return createImageBitmap(canvas, { imageOrientation: "flipY" });
    } finally {
      if (transform) leaf.style.transform = transform;
    }
  };
}
