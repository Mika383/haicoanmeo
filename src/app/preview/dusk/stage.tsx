import Image from "next/image";

const photos = [
  { caption: "Một chiều đi dạo", sky: "#c3b8a4", light: "#f0d5ac", far: "#898b7a", near: "#4c6558", horizon: 83, sun: 101 },
  { caption: "Ngày trời dịu", sky: "#df9e9d", light: "#ffdbb5", far: "#996d83", near: "#644d68", horizon: 94, sun: 64 },
  { caption: "Trên đường về", sky: "#939bb5", light: "#e4c8c5", far: "#67738e", near: "#404f68", horizon: 74, sun: 131 },
];

export function DuskStage() {
  return (
    <div data-dusk-stage className="dusk-stage">
      <div data-dusk-surface aria-hidden="true">
        <picture data-dusk-poster>
          <source media="(orientation: portrait)" srcSet="/story/night-room/room-portrait.webp" />
          <Image src="/story/night-room/room-wide.webp" alt="" width={1440} height={900} unoptimized />
        </picture>
      </div>
      <div data-dusk-veil aria-hidden="true" />
      <div data-dusk-glyphs aria-hidden="true" />
      <div data-dusk-fallback-stars aria-hidden="true"><b /></div>
      <section data-dusk-clock className="counter chapter" aria-labelledby="dusk-counter-title">
        <div className="counter-inner content-width">
          <h2 id="dusk-counter-title">Chúng mình đã bên nhau<br /><em>được…</em></h2>
          <div className="polaroids">
            {photos.map(({ caption, sky, light, far, near, horizon, sun }, index) => (
              <figure className={`polaroid polaroid-${index + 1}`} key={caption}>
                <div className="polaroid-image">
                  <svg viewBox="0 0 170 151" aria-hidden="true">
                    <defs>
                      <linearGradient id={`dusk-print-${index}`} x2="0" y2="1">
                        <stop stopColor={sky} /><stop offset="1" stopColor={light} />
                      </linearGradient>
                    </defs>
                    <rect width="170" height="151" fill={`url(#dusk-print-${index})`} />
                    <circle cx={sun} cy={horizon - 32} r="13" fill={light} />
                    <path d={`M0 ${horizon + 12} 42 ${horizon - 16} 83 ${horizon + 7} 126 ${horizon - 11} 170 ${horizon + 2}V151H0Z`} fill={far} />
                    <path d={`M0 ${horizon + 22} Q37 ${horizon + 2} 72 ${horizon + 24}T170 ${horizon + 13}V151H0Z`} fill={near} />
                    <path d="M78 151c8-17 20-23 35-33-6 12-21 26-16 33Z" fill={light} opacity=".23" />
                  </svg>
                </div>
                <figcaption>{caption}</figcaption>
              </figure>
            ))}
          </div>
          <dl className="counter-values">
            <div><dt>Năm</dt><dd>1</dd></div>
            <div><dt>Tháng</dt><dd>10</dd></div>
            <div><dt>Ngày</dt><dd>21</dd></div>
          </dl>
          <p className="date-note">Bên nhau từ 9 tháng 2, 2025</p>
        </div>
      </section>
    </div>
  );
}
