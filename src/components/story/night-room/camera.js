export const desk = { x: 0.73, z: 0.92, top: 1.18, width: 3.48, depth: 2.12 };
export const book = { x: 1.16, z: 1.11, width: 1.19, depth: 1.46 };
export const bookHinge = book.x - book.width / 2 + 0.032;
export const cameraFov = 42;
export const rightPage = {
  x: book.x + 0.014, y: desk.top + 0.123, z: book.z,
  width: book.width - 0.076, depth: book.depth - 0.08, thickness: 0.011,
};
export const pageGutter = { x: bookHinge + 0.049, width: 0.025 };
const clamp = (x, low, high) => Math.max(low, Math.min(x, high));
const lerp = (a, b, t) => (1 - t) * a + t * b;
const smoothstep = (x, low, high) => {
  const t = clamp((x - low) / (high - low), 0, 1);
  return t * t * (3 - 2 * t);
};
const smootherstep = (x, low, high) => {
  const t = clamp((x - low) / (high - low), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

export function nightRoomPose(progress, aspect) {
  const p = clamp(progress, 0, 1);
  const approach = smootherstep(p, 0, 0.57);
  const closer = smootherstep(p, 0.57, 0.75);
  const opening = smootherstep(p, 0.75, 1);
  const tangent = Math.tan(cameraFov * Math.PI / 360);
  const portrait = 1 - smoothstep(aspect, 0.62, 1);
  const roomDistance = Math.max(12.65 + 2.1 * portrait, 2.98 / (aspect * tangent));
  const tabletopDistance = Math.max(3.48, 2.35 / (aspect * tangent));
  const bookHeightFit = book.depth / (1.36 * tangent);
  const focusDistance = Math.max(bookHeightFit, book.width / (1.20 * aspect * tangent));
  const openDistance = Math.max(bookHeightFit + 0.10, (book.width - 0.042) / (0.92 * aspect * tangent));
  const inclination = lerp(1.07, 0.00001, approach);
  const azimuth = lerp(0.41, 0, approach);
  const portraitRoomMargin = portrait * Math.sin(Math.PI * approach) ** 2;
  const distance = lerp(roomDistance, tabletopDistance, approach) +
    (focusDistance - tabletopDistance) * closer + (openDistance - focusDistance) * opening +
    Math.sin(Math.PI * opening) * lerp(0.78, 0.22, portrait) + 1.85 * portraitRoomMargin;
  const coverCenter = book.x + 0.0135;
  const x = lerp(-0.31 + portrait * 0.08, desk.x, approach) +
    (coverCenter - desk.x) * closer + (bookHinge - coverCenter) * opening - 0.42 * portraitRoomMargin;
  const y = lerp(1.67, desk.top + 0.07, approach) + 0.103 * closer - 0.045 * opening;
  const z = lerp(0.08, desk.z, approach) + (book.z - desk.z) * closer;
  const radius = Math.sin(inclination) * distance;
  return {
    x, y, z, opening, inclination, tangent,
    cameraX: x + Math.sin(azimuth) * radius,
    cameraY: y + Math.cos(inclination) * distance,
    cameraZ: z + Math.cos(azimuth) * radius,
  };
}

export function rightPageCorners() {
  const y = rightPage.y + rightPage.thickness / 2;
  const left = Math.max(rightPage.x - rightPage.width / 2, pageGutter.x + pageGutter.width / 2);
  const right = rightPage.x + rightPage.width / 2;
  return [rightPage.z - rightPage.depth / 2, rightPage.z + rightPage.depth / 2]
    .flatMap((z) => [left, right].map((x) => ({ x, y, z })));
}

export function rectangleOf(points) {
  return {
    left: Math.min(...points.map((p) => p.x)),
    right: Math.max(...points.map((p) => p.x)),
    top: Math.min(...points.map((p) => p.y)),
    bottom: Math.max(...points.map((p) => p.y)),
  };
}

export function rightPageBounds(width, height) {
  const { x, cameraY, cameraZ, inclination, tangent } = nightRoomPose(1, width / height);
  const sin = Math.sin(inclination);
  const cos = Math.cos(inclination);
  const pixels = height / (2 * tangent);
  return rectangleOf(rightPageCorners().map((corner) => {
    const dy = corner.y - cameraY;
    const dz = corner.z - cameraZ;
    const depth = -dy * cos - dz * sin;
    return {
      x: width / 2 + (corner.x - x) * pixels / depth,
      y: height / 2 - (dy * sin - dz * cos) * pixels / depth,
    };
  }));
}
