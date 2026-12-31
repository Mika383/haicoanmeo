import { cameraFov, nightRoomPose } from "./camera.js";

export const duskScrollScreens = 2;
export const duskWindow = { x: -0.32, y: 2.91, z: -3.392, width: 2.33, height: 1.90 };
const pane = { x: 0.19, y: 3.29, z: -3.06 };
export const windowMoon = { x: 500, y: 142, radius: 35, extent: 190 };
const tangent = Math.tan(cameraFov * Math.PI / 360);

export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (value) => Math.min(1, Math.max(0, value));

export function ease(value, start, end) {
  const t = clamp((value - start) / (end - start));
  return t * t * t * (10 + t * (-15 + t * 6));
}

const moonOnGlass = {
  x: duskWindow.x + (windowMoon.x / 768 - 0.5) * duskWindow.width,
  y: duskWindow.y + (0.5 - windowMoon.y / 640) * duskWindow.height,
  z: duskWindow.z + 0.0001,
};

function project(point, position, yaw, pitch, aspect) {
  const dx = point.x - position.x;
  const dy = point.y - position.y;
  const dz = point.z - position.z;
  const horizontal = dx * Math.sin(yaw) - dz * Math.cos(yaw);
  const depth = horizontal * Math.cos(pitch) + dy * Math.sin(pitch);
  const up = dy * Math.cos(pitch) - horizontal * Math.sin(pitch);
  const right = dx * Math.cos(yaw) + dz * Math.sin(yaw);
  return { x: 0.5 + right / (2 * depth * tangent * aspect), y: 0.5 - up / (2 * depth * tangent), depth };
}

export function duskPose(progress, aspect) {
  const q = clamp(progress + 1);
  const end = nightRoomPose(0, aspect);
  const portrait = 1 - ease(aspect, 0.60, 1.23);
  const endPos = { x: end.cameraX, y: end.cameraY, z: end.cameraZ };
  const endYaw = Math.atan2(end.x - endPos.x, endPos.z - end.z);
  const endPitch = Math.atan2(end.y - endPos.y, Math.hypot(end.x - endPos.x, end.z - endPos.z));
  const finalMoon = project(moonOnGlass, endPos, endYaw, endPitch, aspect);

  // Two overlapping moves leave a slower passage around the full window.
  const panePull = ease(q, 0.515, mix(0.754, 0.776, portrait));
  const roomPull = ease(q, 0.729, 1);
  const holdX = mix(-0.22, -0.30, portrait);
  const holdY = mix(3.23, 3.81, portrait);
  const holdZ = mix(0.62, 4.54, portrait);
  const position = {
    x: mix(mix(pane.x, holdX, panePull), endPos.x, roomPull),
    y: mix(mix(pane.y, holdY, panePull), endPos.y, roomPull),
    z: mix(mix(pane.z, holdZ, panePull), endPos.z, roomPull),
  };

  const rise = ease(q, 0.418, 0.592);
  const settledX = mix(0.635, 0.618, portrait);
  const settledY = mix(0.284, 0.344, portrait);
  const settle = ease(q, 0.63, 1);
  const targetX = mix(settledX, finalMoon.x, settle);
  const targetY = mix(mix(0.85, settledY, rise), finalMoon.y, settle);
  const uprightY = mix(settledY, finalMoon.y, settle);
  const rayX = (targetX - 0.5) * 2 * tangent * aspect;
  const rayY = (0.5 - uprightY) * 2 * tangent;
  const glassGap = position.z - moonOnGlass.z;
  const lock = ease(q, 0.54, 0.65);
  const moonX = mix(position.x + rayX * glassGap, moonOnGlass.x, lock);
  const moonY = mix(position.y + rayY * glassGap, moonOnGlass.y, lock);
  const dx = moonX - position.x;
  const dy = moonY - position.y;
  const planeDistance = Math.hypot(dx, glassGap);
  const worldLength = Math.hypot(planeDistance, dy);
  const rayLength = Math.hypot(rayX, rayY, 1);
  const yaw = Math.atan2(dx, glassGap) - Math.asin(rayX * worldLength / (rayLength * planeDistance));
  const pitch = Math.atan2(dy, dx * Math.sin(yaw) + glassGap * Math.cos(yaw)) - Math.atan(rayY);
  const verticalRay = (0.5 - targetY) * 2 * tangent;

  // Intersect the desired pixel ray with the glass. Use the exact anchor once the rise is over.
  const rayForward = Math.cos(pitch) - verticalRay * Math.sin(pitch);
  const rayDepth = rayForward * Math.cos(yaw) - rayX * Math.sin(yaw);
  const moon = rise < 1 ? {
    x: position.x + glassGap * (rayForward * Math.sin(yaw) + rayX * Math.cos(yaw)) / rayDepth,
    y: position.y + glassGap * (verticalRay * Math.cos(pitch) + Math.sin(pitch)) / rayDepth,
    z: moonOnGlass.z,
  } : { x: moonX, y: moonY, z: moonOnGlass.z };

  const wide = Math.max(1.04, aspect * duskWindow.height / duskWindow.width * 1.04);
  const framing = ease(q, 0.54, 0.83);
  const scale = mix(wide * (2 * tangent * glassGap / duskWindow.height), 1, framing);
  const skyX = mix(position.x, duskWindow.x, framing);
  const skyY = mix(position.y - 0.035 * scale, duskWindow.y, framing);
  return {
    ...position, yaw, pitch, moon, targetX, targetY, rise,
    skyX, skyY, scale,
    moonRadius: mix(0.046 * 2 * tangent * glassGap, windowMoon.radius * duskWindow.height / 640, ease(q, 0.54, 0.70)),
    trees: ease(q, 0.29, 0.45),
    deskLamp: ease(q, 0.85, 0.914),
    shelfLamp: ease(q, 0.934, 0.988),
  };
}

function starRandom() {
  let seed = 96;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function windowStars(random = starRandom()) {
  return Array.from({ length: 38 }, () => ({
    x: random() * 760, y: random() * 450,
    alpha: 0.25 + random() * 0.65,
    radius: 0.7 + random() * 1.9,
  }));
}
