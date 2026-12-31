export type LetterPerson = { name: string; intro: string; portrait?: { url: string; alt: string } };
type Heading = (key: "about" | "aboutAccent") => string;

export const samplePeople: [LetterPerson, LetterPerson] = [
  { name: "Hân Thư", intro: "Tớ thích những buổi trưa có nắng, những trang sách còn mở và những tấm ảnh chụp lúc chẳng ai kịp tạo dáng. Hải thường là người đứng sau máy ảnh.", portrait: { url: "./assets/han.webp", alt: "Bóng người nhỏ trước nắng chiều" } },
  { name: "Hải", intro: "Tớ hay giữ lại những chuyện rất nhỏ. Một chiếc vé cũ, một quán quen, hay lần Hân kéo tớ dừng lại chỉ để nhìn nắng rơi qua tán lá.", portrait: { url: "./assets/hai.webp", alt: "Bóng người đứng bên bờ cỏ trong sương" } },
];
const sampleHeading: Heading = (key) => key === "about" ? "Một chút" : "về bọn tớ.";

function escape(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);
}

function headingLength(name: string) {
  const length = Array.from(name).length;
  return length > 27 ? "long" : length > 16 ? "medium" : "short";
}

function profileChapter(person: LetterPerson, first: boolean, own: boolean, editing: boolean, preview?: string) {
  const { portrait, name, intro } = person;
  const id = first ? "han-title" : "hai-title";
  const photo = portrait ? `<img src="${escape(portrait.url)}" alt="${escape(portrait.alt)}" width="500" height="660" decoding="async">`
    : `<span class="photo-placeholder" aria-hidden="true"><svg viewBox="0 0 38 38" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.05"><path d="M8 28v-7l5-5 6 6 5-4 6 6v4z"/><circle cx="24" cy="12" r="2.6"/><rect x="5" y="6" width="28" height="25" rx="1.4"/></svg></span>`;
  const image = `<figure class="portrait portrait-${first ? "han" : "hai"}">
    <button class="profile-image-button" type="button" aria-haspopup="dialog" aria-label="Xem giới thiệu · ${escape(name)}">
      ${first ? '<div class="portrait-film">' : ""}<div class="profile-portrait-media" data-profile-portrait>${photo}${preview ? `<img class="letter-edit-preview" src="${escape(preview)}" alt="">` : ""}</div>${first ? "</div>" : ""}
    </button>
  </figure>`;
  return `<section class="letter-face profile chapter${first ? "" : " profile-hai"}" id="${first ? "introductions" : "hai"}" aria-labelledby="${id}"${own ? " data-own-profile" : ""}${editing ? " data-profile-editing" : ""}>
    <div class="profile-sheet"><div class="profile-inner content-width">
      ${first ? image : ""}
      <div class="profile-copy">
        <p class="eyebrow">${first ? "Tớ tên là…" : "Và đây là…"}</p>
        <h2 id="${id}" data-name-length="${headingLength(name)}">${escape(name)}<span aria-hidden="true">.</span></h2>
        <p${first ? " data-profile-typing" : ""}>${first ? `<span data-typing-source>${escape(intro)}</span>` : escape(intro)}</p>
      </div>
      ${first ? "" : image}
    </div></div>
  </section>`;
}

export function letterDocument({
  people = samplePeople,
  heading = sampleHeading,
  base = "/preview/letter/",
  fonts = "/fonts/",
  theme = "light",
  ownerSlot,
  profileEditing = false,
  portraitPreview,
}: {
  people?: [LetterPerson, LetterPerson];
  heading?: Heading;
  base?: string;
  fonts?: string;
  theme?: "light" | "dark";
  ownerSlot?: "FIRST" | "SECOND";
  profileEditing?: boolean;
  portraitPreview?: string;
} = {}) {
  const names = people.map(({ name }) => escape(name));
  const fontFaces = ["normal", "italic"].flatMap((style) => (
    [
      ["latin", "U+0000-00FF,U+2000-206F,U+2191,U+2193"],
      ["vietnamese", "U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB"],
      ["latin-ext", "U+0100-02BA,U+1E00-1E9F"],
    ].map(([subset, range]) => `@font-face{font-family:Literata;font-style:${style};font-weight:500;font-display:swap;src:url("${fonts}literata-v40-${style}-${subset}.woff2") format("woff2");unicode-range:${range}}`)
  )).join("");
  return `<!doctype html>
<html lang="vi" data-letter-theme="${theme}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <base href="${escape(base)}">
  <title>Một chút về bọn tớ · Hai Con Mèo</title>
  <link rel="stylesheet" href="./assets/letter/letter.css">
  <link rel="preload" as="font" type="font/ttf" href="./assets/BeVietnamPro-Regular.ttf" crossorigin>
  <link rel="preload" as="image" href="./assets/paper-${theme === "dark" ? "lamp" : "day"}.webp">
  <style>${fontFaces}</style>
</head>
<body>
  <button type="button" class="letter-theme" aria-label="Đổi chế độ sáng tối" aria-pressed="${theme === "dark"}" hidden>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path class="letter-moon" d="M20.4 16.2A9 9 0 0 1 8 3.6 8.7 8.7 0 1 0 20.4 16.2Z"/><g class="letter-sun"><circle cx="12" cy="12" r="4.3"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2"/></g></svg>
  </button>
  <main class="letter-preview">
    <section class="about-us chapter" id="about-us" aria-labelledby="about-us-title">
      <div class="letter-stage">
        <div class="letter-desk" aria-hidden="true">
          <div class="letter-poster"></div>
          <div class="letter-canvas"></div>
          <p class="letter-hint">Cuộn để mở thư <span>↓</span></p>
        </div>
        <div class="letter-pages">
          <div class="letter-fold-shadow" aria-hidden="true"></div>
          <div class="letter-paper-run">
            <div class="letter-cover-clip">
              <div class="letter-face letter-cover">
                <p class="letter-names"><span>${names[0]}</span><i aria-hidden="true">&amp;</i><span>${names[1]}</span></p>
              </div>
            </div>
            <div class="letter-joint">
              <div class="letter-face letter-title-panel">
                <div class="content-width">
                  <h1 id="about-us-title"><span>${escape(heading("about"))}</span><em>${escape(heading("aboutAccent"))}</em></h1>
                </div>
              </div>
            </div>
            <div class="letter-joint">${profileChapter(people[0], true, ownerSlot === "FIRST", ownerSlot === "FIRST" && profileEditing, ownerSlot === "FIRST" ? portraitPreview : undefined)}</div>
            <div class="letter-joint">${profileChapter(people[1], false, ownerSlot === "SECOND", ownerSlot === "SECOND" && profileEditing, ownerSlot === "SECOND" ? portraitPreview : undefined)}</div>
          </div>
        </div>
        <div class="letter-window" aria-hidden="true"><div class="window-pattern"></div><div class="letter-foliage"></div></div>
      </div>
    </section>
  </main>
  <dialog class="letter-profile-dialog"><form method="dialog"><button aria-label="Đóng" autofocus>×</button></form><div class="letter-dialog-copy"></div></dialog>
  <script type="module" src="./assets/letter/client.js"></script>
</body>
</html>`;
}
