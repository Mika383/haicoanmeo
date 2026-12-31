export function paintRibbon(canvas: HTMLCanvasElement, track: HTMLElement) {
  const cards = Array.from(track.querySelectorAll<HTMLElement>("[data-memories] > li"));
  if (!cards.length) return;
  const width = track.offsetWidth;
  const height = 220;
  const scale = Math.min(devicePixelRatio, 1.5, 4096 / width);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context) return;
  context.scale(scale, scale);
  const points = cards.map((item, i) => ({
    x: item.offsetLeft + item.offsetWidth * 0.5,
    y: 100 + item.offsetTop + (i % 2 ? 5 : -5),
  }));
  points.unshift({ x: 0, y: 85 });
  points.push({ x: width, y: 120 });
  function trace(offset: number, start: number, end: number) {
    context!.beginPath();
    for (let x = start; x <= end; x += 2) {
      const a = points.findLast((point) => point.x <= x) ?? points[0];
      const b = points[points.indexOf(a) + 1] ?? a;
      const t = Math.min(1, (x - a.x) / Math.max(1, b.x - a.x));
      const y = a.y + (b.y - a.y) * t + 20 * Math.sin(Math.PI * t) ** 2;
      const twist = 0.42 + 0.58 * Math.abs(Math.sin(x * 0.024 + t * 2));
      if (x === start) context!.moveTo(x, y + offset * twist);
      else context!.lineTo(x, y + offset * twist);
    }
    context!.stroke();
  }
  context.lineCap = "round";
  context.save();
  context.translate(4, 6);
  context.shadowColor = "#3f201d99";
  context.shadowBlur = 5;
  context.strokeStyle = "#49272175";
  context.lineWidth = 8;
  trace(0, 0, width);
  context.restore();
  for (let band = -6; band <= 6; band++) {
    const shimmer = context.createLinearGradient(0, 0, width, 0);
    for (let column = 0; column <= 40; column++) {
      const x = column / 40;
      const highlight = Math.sin(x * width * 0.027 + band * 0.36);
      const lightness = 33 + 14 * highlight + (band === -5 || band === 4 ? 12 : 0);
      shimmer.addColorStop(x, `hsl(9 36% ${lightness}%)`);
    }
    context.strokeStyle = shimmer;
    context.lineWidth = 1.3;
    trace(band, 0, width);
  }
}
