import { Vector3, type Object3D, type PerspectiveCamera } from "three";
import { book } from "../night-room/camera.js";
import type { AlbumCorners } from "../house/album-camera";
import { paperCamera } from "./paper-camera";

/** Hole in the HTML page, projected from the cover drawn in this worker frame. */
export function coverClip(cover: Object3D, camera: PerspectiveCamera, width: number, height: number) {
  const page = paperCamera(width, height, 0);
  const points: { x: number; y: number }[] = [];
  for (const x of [0, book.width - .037]) {
    for (const y of [-.021, .034]) {
      for (const z of [-book.depth / 2, book.depth / 2]) {
        const p = new Vector3(x, y, z).applyMatrix4(cover.matrixWorld).project(camera);
        points.push({ x: ((p.x + 1) * width / 2 - page.left) / page.width * 100,
          y: ((1 - p.y) * height / 2 - page.top) / page.height * 100 });
      }
    }
  }
  points.sort((a, b) => a.x - b.x || a.y - b.y);
  type Point = (typeof points)[number];
  const cross = (a: Point, b: Point, c: Point) => (b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  const hull: Point[] = [];
  for (const p of points) {
    while (hull.length > 1 && cross(hull[hull.length-2], hull[hull.length-1], p) <= 0) hull.pop();
    hull.push(p);
  }
  const lower = hull.length;
  for (const p of points.slice(0, -1).reverse()) {
    while (hull.length > lower && cross(hull[hull.length-2], hull[hull.length-1], p) <= 0) hull.pop();
    hull.push(p);
  }
  const hole = hull.map(p => `${p.x.toFixed(3)}% ${p.y.toFixed(3)}%`).join(",");
  return `polygon(evenodd,0% 0%,100% 0%,100% 100%,0% 100%,0% 0%,${hole},0% 0%)`;
}

/** The reading surface on the inside of the cover, only while facing us. */
export function coverLeaf(cover: Object3D, camera: PerspectiveCamera, width: number, height: number) {
  const normal = new Vector3(0, -1, 0).transformDirection(cover.matrixWorld);
  const center = new Vector3((book.width - .037) / 2, -.021, 0).applyMatrix4(cover.matrixWorld);
  if (camera.position.clone().sub(center).dot(normal) <= .001) return;
  const left = book.width - .037 - .031;
  const right = .031;
  const edge = (book.depth - .060) / 2;
  return [[left, -edge], [right, -edge], [right, edge], [left, edge]].map(([x, z]) => {
    const point = new Vector3(x, -.021, z).applyMatrix4(cover.matrixWorld).project(camera);
    return [(point.x + 1) * width / 2, (1 - point.y) * height / 2];
  }) as AlbumCorners;
}
