function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// A single window pattern lies over both the desk and the continuous paper run.
export function windowShadows(leaves: boolean) {
  const random = seeded(257);
  const twigs = [
    [0, 139, 309, 118, 482, -63, 677, 34],
    [169, 120, 353, 119, 420, 292, 699, 315],
    [343, 173, 526, 214, 566, 144, 805, 179],
    [81, 126, 124, 211, 291, 251, 400, 356],
    [548, 284, 662, 348, 759, 279, 1010, 367],
    [688, 175, 801, 163, 862, 67, 1041, 82],
    [824, 294, 967, 279, 1030, 111, 1250, 126],
    [333, 291, 531, 391, 462, 493, 565, 650],
  ];
  const foliage = twigs.map(([x, y, a, b, c, d, e, f], index) => {
    let branch = `<path d="M${x} ${y} C${a} ${b} ${c} ${d} ${e} ${f}" fill="none" stroke="currentColor" stroke-width="${index < 2 ? 7 : 3}"/>`;
    for (let i = 0; i < 12; i++) {
      const t = 0.12 + (i + 0.72 * random()) / 14, inv = 1 - t;
      const px = inv ** 3 * x + 3 * inv ** 2 * t * a + 3 * inv * t ** 2 * c + t ** 3 * e;
      const py = inv ** 3 * y + 3 * inv ** 2 * t * b + 3 * inv * t ** 2 * d + t ** 3 * f;
      const lean = (i % 2 ? 1 : -1) * (29 + random() * 78);
      const size = 0.43 + random() * 0.89;
      branch += `<path opacity="${0.48 + random() * 0.49}" transform="translate(${px} ${py}) rotate(${lean - 8}) scale(${size})" d="M0 0 Q15 -3 23 -2 C38 -18 62 -15 75 -10 C64 -4 57 16 24 5 Q11 4 0 1Z"/>`;
    }
    return branch;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" color="#443039" width="1440" height="900" viewBox="0 0 1440 900">
    <defs>
      <filter id="letter-penumbra" x="-30%" y="-50%" width="160%" height="200%"><feGaussianBlur stdDeviation="11"/></filter>
      <filter id="letter-leaf-blur" x="-40%" y="-60%" width="180%" height="220%"><feGaussianBlur stdDeviation="5.4"/></filter>
      <linearGradient id="letter-window-falloff" x1="0" y1="1" x2="1" y2="0">
        <stop offset=".05" stop-color="black"/><stop offset=".43" stop-color="white"/><stop offset=".83" stop-color="white"/><stop offset="1" stop-color="black"/>
      </linearGradient>
      <mask id="letter-window-mask"><rect width="1440" height="900" fill="url(#letter-window-falloff)"/></mask>
    </defs>
    ${leaves ? `<g fill="currentColor" filter="url(#letter-leaf-blur)" mask="url(#letter-window-mask)">
        <g transform="translate(95 29) rotate(9 700 450)">${foliage}</g>
        <g transform="translate(1054 867) rotate(155) scale(.68)" opacity=".45">${foliage}</g>
      </g>` : `<g fill="currentColor" opacity=".65" filter="url(#letter-penumbra)">
        <path d="M-190 0 H1455 V60 L-100 686Z M570 946 L1520 481 V965Z" opacity=".68"/>
        <path d="M145 -180 L168 -194 L1020 1030 L984 1060Z" opacity=".69"/>
        <path d="M-80 602 L1498 19 L1498 52 L-80 640Z" opacity=".53"/>
      </g>`}
  </svg>`;
}

export const paperGrain = `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="280" viewBox="0 0 280 280">
  <filter id="n"><feTurbulence baseFrequency=".59 .86" numOctaves="3" seed="19" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
  <rect width="280" height="280" filter="url(#n)" opacity=".43"/>
  <path d="M9 58l7 1m49-15 5-1m24 48 8 1m34-61 5 1m33 110 8-1m41 49 8 2m-71 55 7-1m-95-8 9 1m-57-42 5-1m49-35 8 2m131-46 9 1m37-56 8-1m19 187 6 1m-39 26 4-1m-208-9 9-1m165-238 6 1" stroke="#684b38" stroke-opacity=".23" stroke-width=".72"/>
</svg>`;

function portrait(first: boolean) {
  const random = seeded(first ? 103 : 259);
  const background = Array.from({ length: 205 }, () => {
    const x = random() * 500, y = random() * 660, r = 5 + random() * 41;
    const color = (first ? ["#adb89f", "#64705a", "#303f35", "#d0b28c"] : ["#af9d82", "#795f4d", "#393b35", "#dfc7a0"])[Math.floor(random() * 4)];
    return `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * (0.7 + random())}" fill="${color}" opacity="${0.08 + random() * 0.28}"/>`;
  }).join("");
  const silhouette = first ? `
    <path fill="url(#coat)" d="M68 660 C97 608 115 540 155 514 C189 489 218 492 250 462 L320 467 C350 505 416 507 454 578 L488 660Z"/>
    <path fill="url(#skin)" d="M233 389 C251 445 241 482 226 504 C267 558 317 547 348 502 C315 474 325 439 328 403Z"/>
    <path fill="url(#hair)" d="M188 464 C164 441 143 383 149 303 C150 207 196 154 268 142 C365 119 391 187 392 257 C383 314 374 396 392 467 C419 537 463 560 434 620 C399 588 383 573 363 579 C367 536 336 511 324 492 C296 451 311 416 301 387 L234 396 Q247 488 176 538 Q164 500 188 464Z"/>
    <path fill="url(#skin)" d="M237 229 C282 201 328 217 353 252 C368 276 365 302 373 316 L388 341 Q389 351 372 355 C367 366 377 372 369 380 C370 397 360 414 341 418 C312 418 268 399 245 374 C226 347 216 258 237 229Z"/>
    <path fill="url(#hair)" d="M175 398 C147 382 149 315 155 281 C163 185 224 135 297 146 C334 147 354 164 374 193 C397 227 387 260 365 281 C365 239 337 226 317 215 C299 249 269 269 236 280 Q245 311 229 352 C227 368 229 392 220 410 C202 423 180 419 175 398Z"/>
    <path d="M195 394 C164 531 232 547 169 614 M202 376 C192 464 209 510 174 553 M338 219 Q368 234 368 269" fill="none" stroke="#b57f60" stroke-opacity=".28" stroke-width="3"/>
    <path d="M344 310 q10 -4 17 2 M357 376 q7 1 12 -2" stroke="#643d39" stroke-width="2" fill="none" opacity=".66"/>
    <path d="M229 509 Q289 569 346 510 L358 523 Q298 589 214 527Z" fill="#b9aa95" opacity=".57"/>
  ` : `
    <path fill="url(#coat)" d="M23 660 Q43 560 128 525 L219 488 L300 484 Q376 518 434 558 L486 660Z"/>
    <path fill="url(#skin)" d="M205 383 Q204 461 181 509 Q252 550 327 503 Q291 464 295 400Z"/>
    <path fill="url(#skin)" d="M165 244 C187 204 301 189 329 248 Q347 302 329 348 Q323 414 283 437 Q255 454 221 434 Q184 419 175 375 L153 362 Q147 355 153 340 L173 308Z"/>
    <path fill="url(#hair)" d="M165 240 C157 225 156 204 162 183 Q177 152 218 149 Q285 132 331 171 Q374 208 353 281 L338 344 Q325 382 302 401 Q306 377 305 350 C323 331 315 301 298 310 L287 331 Q272 309 267 271 Q237 265 211 246 Q184 268 174 281 Q160 265 165 240Z"/>
    <path d="M168 312 Q177 306 187 309 M162 377 L176 378" stroke="#633f39" stroke-width="2" fill="none" opacity=".61"/>
    <path d="M182 507 Q217 553 257 556 L219 513 L192 486Z M297 489 L324 507 Q290 545 257 556 L281 512Z" fill="#bab3a0" opacity=".65"/>
    <path d="M256 557 Q254 600 251 660 M127 561 Q87 596 80 660 M385 557 Q420 607 423 660" fill="none" stroke="#181c1a" stroke-opacity=".6" stroke-width="4"/>
  `;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 660">
    <defs>
      <linearGradient id="bg" x2=".9" y2="1"><stop stop-color="${first ? "#909884" : "#a49480"}"/><stop offset="1" stop-color="${first ? "#383f35" : "#43392f"}"/></linearGradient>
      <linearGradient id="skin" x2="1" y2=".36"><stop stop-color="#68473e"/><stop offset=".57" stop-color="#ac8067"/><stop offset="1" stop-color="#d1aa89"/></linearGradient>
      <linearGradient id="hair" x2=".8" y2="1"><stop stop-color="#584338"/><stop offset=".48" stop-color="#302523"/><stop offset="1" stop-color="#191918"/></linearGradient>
      <linearGradient id="coat" x2=".7" y2="1"><stop stop-color="${first ? "#ad9c88" : "#6c756b"}"/><stop offset="1" stop-color="${first ? "#4b4740" : "#303b36"}"/></linearGradient>
      <radialGradient id="vignette"><stop offset=".25" stop-color="#29201b" stop-opacity="0"/><stop offset="1" stop-color="#282019" stop-opacity=".52"/></radialGradient>
      <filter id="blur"><feGaussianBlur stdDeviation="14"/></filter><filter id="soft"><feGaussianBlur stdDeviation="1.8"/></filter>
      <filter id="grain"><feTurbulence seed="7" numOctaves="3" baseFrequency=".52"/><feColorMatrix type="saturate" values="0"/></filter>
    </defs>
    <path fill="url(#bg)" d="M0 0h500v660H0z"/>
    <g filter="url(#blur)">${background}</g>
    <g filter="url(#soft)">${silhouette}</g>
    <path fill="url(#vignette)" d="M0 0h500v660H0z"/>
    <path filter="url(#grain)" opacity=".22" style="mix-blend-mode:soft-light" d="M0 0h500v660H0z"/>
  </svg>`;
}

export const drawnPortraits = { "han.svg": portrait(true), "hai.svg": portrait(false) };
export const windowArtwork = { "window.svg": windowShadows(false), "leaves.svg": windowShadows(true) };
