import type { OpeningTheme } from "../../../components/story/opening-scene/path";

type OpeningCopy = {
  heading(key: "welcome" | "welcomeAccent"): string;
  names: [string,string];
  cover?: { url:string; alt:string };
};

const escaped = (text: string) => text.replace(/[&<>"']/g, char =>
  ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" })[char] ?? char);

function words(text: string) {
  return text.split(/(\s+)/u).map(part => /\S/u.test(part)
    ? `<span data-welcome-word>${escaped(part)}</span>` : escaped(part)).join("");
}

export function previewDocument(url: URL) {
  const theme: OpeningTheme = url.searchParams.get("theme") === "dark" ? "dark" : "light";
  const extended = url.searchParams.has("long");
  const data: OpeningCopy = {
    heading: key => key === "welcome"
      ? extended ? "Một buổi sớm dịu dàng ở nơi câu chuyện của chúng ta bắt đầu." : "Thế giới của"
      : extended ? "" : "hai chúng mình.",
    names: extended ? ["Nguyễn Hoàng Ngọc Hân Thư Phương Lam Mai","Trần Duy Hải Minh Anh Khánh Nguyên Hoàng"] : ["Hân Thư","Hải"],
    cover: url.searchParams.has("empty") ? undefined : { url:"/story/opening/cover-print.webp", alt:"Rừng thông lúc rạng sáng" },
  };
  const first = data.heading("welcome");
  const accent = data.heading("welcomeAccent");
  const headingBlock = escaped(first)+(accent ? `<br><em data-edit-copy="welcomeAccent">${escaped(accent)}</em>` : "");
  const headingMotion = words(first)+(accent ? `<br><em>${words(accent)}</em>` : "");
  const asset = "/preview/opening/modules";
  return `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Cảnh mở đầu · Hai Con Mèo</title>
<link rel="preload" as="image" href="/story/opening/closed-wide-${theme}.webp" media="(min-width:700px)">
<link rel="preload" as="image" href="/story/opening/closed-tall-${theme}.webp" media="(max-width:699px)">
<link rel="stylesheet" href="${asset}/fonts.css"><link rel="stylesheet" href="${asset}/opening/opening.css">
<script src="${asset}/gsap.js" defer></script></head>
<body><main class="os" data-opening data-theme="${theme}" ${extended ? "data-long" : ""}>
<div class="os-stage" data-stage>
  <img class="os-mark" data-opening-mark src="/story/opening/mark.webp" alt="Hai Con Mèo · Hân và Hải" width="375" height="335">
  <div class="os-poster" aria-hidden="true"></div>
  <div class="os-pull" data-pull>
    <a href="#welcome-title" role="button" draggable="false" class="os-button os-pull-button" data-pull-button>Kéo rèm lên <span aria-hidden="true">↑</span></a>
    <p>Nhấn hoặc cuộn xuống</p>
  </div>
  <section aria-labelledby="welcome-title" class="os-welcome" data-welcome>
    <div class="os-copy">
      <p class="os-eyebrow" data-eyebrow>Chào mừng bạn đến với</p>
      <h1 id="welcome-title" tabindex="-1" aria-label="${escaped(first+" "+accent)}">
        <span class="os-title-rest" data-edit-copy="welcome" aria-hidden="true">${headingBlock}</span>
        <span class="os-title-motion" aria-hidden="true">${headingMotion}</span>
      </h1>
      <p class="os-byline" data-byline><span data-profile-name="FIRST">${escaped(data.names[0])}</span><span aria-hidden="true">&amp;</span><span data-profile-name="SECOND">${escaped(data.names[1])}</span></p>
      <a href="#about-us" class="os-button os-album" data-album>Mở album <span aria-hidden="true">↓</span></a>
    </div>
    <figure class="os-cover cover-photo" data-cover data-edit-image="cover">
      <div class="os-print cover-frame">${data.cover ? `<img src="${data.cover.url}" alt="${escaped(data.cover.alt)}" decoding="async" fetchpriority="low">` :
        '<span class="os-blank" role="img" aria-label="Chưa có ảnh bìa">Chưa có ảnh bìa</span>'}</div>
      ${data.cover ? `<figcaption>${escaped(data.cover.alt)}</figcaption>` : ""}
    </figure>
  </section>
</div>
<div id="about-us" tabindex="-1" class="os-end" aria-label="Điểm nối sang cảnh phong thư"></div>
<button class="os-theme" type="button" data-theme-toggle aria-label="Đổi giao diện sáng hoặc tối" aria-pressed="${theme === "dark"}" title="Đổi sáng / tối">${theme === "dark" ? "☀" : "☾"}</button>
</main>
<script type="module">
  import { mountPreview } from "${asset}/opening/preview.ts";
  const controller = mountPreview(document.querySelector("[data-opening]"), { fallback: new URLSearchParams(location.search).has("fallback"), onStatus: detail => window.dispatchEvent(new CustomEvent("opening-frame", { detail })) });
  window.dispatchEvent(new CustomEvent("opening-mounted", { detail: controller }));
</script></body></html>`;
}

