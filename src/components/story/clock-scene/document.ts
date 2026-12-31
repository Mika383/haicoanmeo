type Print = { src?: string; alt: string; caption: string };

export interface ClockPreviewData {
  title: string;
  accent: string;
  prints: readonly Print[];
  values: readonly [string, string, string];
  date: string;
  dateLabel: string;
}

const sample: ClockPreviewData = {
  title: "Chúng mình đã bên nhau",
  accent: "được…",
  prints: [
    { src: "/story/clock/print-fog.webp", alt: "Thông và sương trên triền núi", caption: "Một chiều đi dạo" },
    { src: "/story/clock/print-lake.webp", alt: "Mặt hồ lúc trời ngả hồng", caption: "Ngày trời dịu" },
    { src: "/story/clock/print-path.webp", alt: "Lối mòn qua rừng thông", caption: "Trên đường về" },
  ],
  values: ["1", "10", "21"],
  date: "2025-02-09",
  dateLabel: "9 tháng 2, 2025",
};

const escape = (value: string) => value.replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[character] ?? character);

function printMarkup(print: Print, index: number) {
  const empty = `<span class="photo-placeholder" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.15"><rect x="3" y="4" width="18" height="16" rx="1.5"/><path d="m4 17 5-6 4 4 2.5-3 4.5 5"/><circle cx="15.5" cy="8.5" r="1"/></svg></span>`;
  const image = print.src ? `<img src="${escape(print.src)}" alt="${escape(print.alt)}" width="600" height="535" decoding="async">` : empty;
  return `<figure class="polaroid polaroid-${index + 1}">
    <span class="clock-peg" aria-hidden="true"></span>
    <div class="polaroid-image">${image}</div>
    ${print.caption ? `<figcaption>${escape(print.caption)}</figcaption>` : ""}
  </figure>`;
}

export function clockDocument(data = sample, assets = "/preview/clock/assets") {
  return `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>Bản mẫu cảnh đồng hồ</title>
  <link rel="stylesheet" href="${assets}/fonts.css">
  <link rel="stylesheet" href="${assets}/clock/clock.css">
  <script>
    if (matchMedia("(min-height: 590px) and (prefers-reduced-motion: no-preference)").matches
      && "transferControlToOffscreen" in HTMLCanvasElement.prototype
      && "WebGL2RenderingContext" in window) {
      document.documentElement.classList.add("clock-eligible");
      setTimeout(() => document.documentElement.classList.remove("clock-eligible"), 1800);
    }
  </script>
</head>
<body>
  <main class="clock-preview" lang="vi" data-clock-preview data-theme="light">
    <div class="clock-track" data-clock-track>
      <div class="clock-view" data-clock-view>
        <div class="clock-atmosphere" aria-hidden="true"></div>
        <div class="clock-motif" aria-hidden="true"></div>
        <div class="clock-render" data-clock-render aria-hidden="true"></div>
        <p class="clock-hint" data-clock-hint data-clock-hide>Cuộn để tua thời gian <span aria-hidden="true">↓</span></p>
        <section class="clock-counter counter chapter" id="counter" aria-labelledby="counter-title">
          <div class="counter-inner content-width">
            <h2 id="counter-title" tabindex="-1">${escape(data.title)}<br><em>${escape(data.accent)}</em></h2>
            <div class="polaroids">${data.prints.map(printMarkup).join("")}</div>
            <dl class="counter-values">
              ${data.values.map((value, index) => `<div${value.length >= 5 ? " data-long-value" : ""}><dt>${["Năm", "Tháng", "Ngày"][index]}</dt><dd>${escape(value)}</dd></div>`).join("")}
            </dl>
            <p class="date-note">Bên nhau từ <time datetime="${escape(data.date)}">${escape(data.dateLabel)}</time></p>
            <div class="counter-controls"><button type="button" aria-pressed="false" data-motion-toggle>Tạm dừng nền</button></div>
          </div>
        </section>
      </div>
    </div>
    <button class="clock-theme" type="button" aria-label="Giao diện tối" title="Giao diện tối" aria-pressed="false" data-clock-theme>
      <svg data-theme-icon="light" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" aria-hidden="true"><path d="M20 15.1A8.8 8.8 0 0 1 8.9 4 8.7 8.7 0 1 0 20 15.1Z"/></svg>
      <svg data-theme-icon="dark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19m-14 0 1.4-1.4M17.6 6.4 19 5"/></svg>
    </button>
  </main>
  <script type="module" src="${assets}/clock/client.js"></script>
</body>
</html>`;
}
