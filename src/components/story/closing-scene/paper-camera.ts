import { rightPageBounds } from "../night-room/camera.js";
import { ease, mix } from "../night-room/dusk-path.js";

/** Framing relative to the approved, perpendicular p=1 camera. */
export function paperCamera(width: number, height: number, progress: number) {
  const original = rightPageBounds(width, height);
  const pageWidth = original.right - original.left;
  const pageHeight = original.bottom - original.top;
  const travel = ease(progress, 0, 1);
  // The common part is a pinhole dolly. Change the film gate only after a
  // physical page edge has gone off screen to match the HTML aspect ratio.
  const coverX = (width + 2) / pageWidth;
  const coverY = (height + 2) / pageHeight;
  const dolly = Math.min(coverX, coverY) ** travel;
  const gate = ease(progress, .56, 1);
  const sx = dolly * mix(1, coverX / Math.min(coverX, coverY), gate);
  const sy = dolly * mix(1, coverY / Math.min(coverX, coverY), gate);
  const cx = (original.left + original.right) / 2;
  const cy = (original.top + original.bottom) / 2;
  const x = mix(cx, width / 2, travel) - cx * sx;
  const y = mix(cy, height / 2, travel) - cy * sy;
  return {
    x, y, sx, sy, dolly,
    left: x + original.left * sx,
    top: y + original.top * sy,
    width: pageWidth * sx,
    height: pageHeight * sy,
  };
}
