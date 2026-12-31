import type { PerspectiveCamera } from "three";
import { book, bookHinge, desk, nightRoomPose, rightPageCorners } from "../night-room/camera";
import { smooth, unit } from "./journey";

export type AlbumPoint = [number, number];
export type AlbumCorners = [AlbumPoint, AlbumPoint, AlbumPoint, AlbumPoint];
export type AlbumProjection = { left: AlbumCorners; right: AlbumCorners };
export type AlbumPose = { zoom: number; spread: number; total: number; turn: number; prints?: [string, string, string, string] };

const right = rightPageCorners();
const coverWidth = book.width - .037;
const angle = Math.PI * 1.027;
function leftPoint(x: number, z: number) {
  return { x: bookHinge + x * Math.cos(angle) + .021 * Math.sin(angle),
    y: desk.top + .139 + x * Math.sin(angle) - .021 * Math.cos(angle), z };
}
export const albumWorld = {
  left: [leftPoint(coverWidth - .031, book.z - (book.depth - .06) / 2),
    leftPoint(.031, book.z - (book.depth - .06) / 2),
    leftPoint(.031, book.z + (book.depth - .06) / 2),
    leftPoint(coverWidth - .031, book.z + (book.depth - .06) / 2)],
  right: [right[0], right[1], right[3], right[2]],
};

function albumView(width: number, height: number, zoom: number) {
  const original = nightRoomPose(1, width / height);
  const aspect = width / height;
  const portrait = aspect < .8;
  const paperWidth = right[1].x - right[0].x;
  const paperY = right[0].y;
  const preferred = portrait ? paperWidth / (.93 * aspect) : (book.depth - .06) / .88;
  const spreadWidth = albumWorld.right[1].x - albumWorld.left[0].x;
  const framed = portrait ? preferred : Math.max(preferred, spreadWidth / (.93 * aspect));
  const distance = framed / (2 * original.tangent);
  const center = portrait ? (right[0].x + right[1].x) / 2 - .014 : (albumWorld.left[0].x + right[1].x) / 2 + .066;
  const t = smooth(unit(zoom));
  const blend = (a: number, b: number) => a + (b - a) * t;
  return {
    x: blend(original.cameraX, center), y: blend(original.cameraY, paperY + distance), z: blend(original.cameraZ, book.z),
    targetY: blend(original.y, paperY), targetZ: blend(original.z, book.z), tangent: original.tangent,
  };
}

export function staticAlbumProjection(width: number, height: number, zoom: number): AlbumProjection {
  const view = albumView(width, height, zoom);
  const pixels = height / (2 * view.tangent);
  const pitch = Math.atan2(view.z - view.targetZ, view.y - view.targetY);
  const cos = Math.cos(pitch), sin = Math.sin(pitch);
  return Object.fromEntries(Object.entries(albumWorld).map(([side, points]) => [side, points.map(({ x, y, z }) => {
    const dy = y - view.y, dz = z - view.z;
    const scale = pixels / (-dy * cos - dz * sin);
    return [width / 2 + (x - view.x) * scale, height / 2 - (dy * sin - dz * cos) * scale];
  })])) as AlbumProjection;
}

export function moveAlbumCamera(camera: PerspectiveCamera, width: number, height: number, zoom: number) {
  const view = albumView(width, height, zoom);
  camera.position.set(view.x, view.y, view.z);
  camera.lookAt(view.x, view.targetY, view.targetZ);
  camera.updateMatrixWorld();
}

