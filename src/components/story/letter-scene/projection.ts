export type ScreenPoint = readonly [number, number];
export type PaperCorners = readonly [ScreenPoint, ScreenPoint, ScreenPoint, ScreenPoint];

// Homography maps the HTML box to the exact plane of the physical sheet.
// Corners are top-left, top-right, bottom-right, bottom-left.
export function projectPaper([a, b, c, d]: PaperCorners, width: number, height: number) {
  const dx1 = b[0] - c[0], dx2 = d[0] - c[0];
  const dy1 = b[1] - c[1], dy2 = d[1] - c[1];
  const sx = a[0] - b[0] + c[0] - d[0], sy = a[1] - b[1] + c[1] - d[1];
  const denominator = dx1 * dy2 - dx2 * dy1;
  if (Math.abs(denominator) < 1e-6) return "";
  const g = (sx * dy2 - dx2 * sy) / denominator;
  const h = (dx1 * sy - sx * dy1) / denominator;
  return `matrix3d(${[
    (b[0] - a[0] + g * b[0]) / width, (b[1] - a[1] + g * b[1]) / width, 0, g / width,
    (d[0] - a[0] + h * d[0]) / height, (d[1] - a[1] + h * d[1]) / height, 0, h / height,
    0, 0, 1, 0, a[0], a[1], 0, 1,
  ].join(",")})`;
}
