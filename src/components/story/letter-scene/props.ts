import {
  CanvasTexture, DoubleSide, ExtrudeGeometry, Group, PlaneGeometry,
  Shape, SRGBColorSpace, Vector3,
} from "three";
import type { Model } from "../night-room/model";
import { coverTexture, fiberTexture } from "../night-room/textures";
import { between, enterPaper, handoff, mix } from "./timing";

const envelopeWidth = 0.94;
const envelopeDepth = 0.59;
export const sheetWidth = 0.846;
export const sheetDepth = 0.505;
const hinge = -envelopeDepth / 2 + 0.005;
const flapLength = 0.405;
const angle = -0.095;

function polygon(points: number[][]) {
  const shape = new Shape();
  points.forEach(([x, y], index) => index ? shape.lineTo(x, y) : shape.moveTo(x, y));
  shape.closePath();
  return shape;
}

export function createEnvelope(model: Model, stamp: ImageBitmap | null) {
  const group = new Group();
  const paper = model.texture(coverTexture());
  const rose = model.matte("#c77c75", { map: paper, bumpMap: paper, bumpScale: 0.009, side: DoubleSide });
  const pocket = model.matte("#b56d65", { map: paper, bumpMap: paper, bumpScale: 0.005 });
  const seam = model.matte("#ca8176", { map: paper });
  const cream = model.matte("#f3e0c3", { map: model.texture(fiberTexture("paper")) });
  const halfW = envelopeWidth / 2, halfD = envelopeDepth / 2;
  const flapGeometry = new PlaneGeometry(1, 1, 16, 18);
  const flap = model.mesh(flapGeometry, rose, [0, 0.028, hinge], group);
  flap.frustumCulled = false;
  model.box([0, 0.012, 0], [envelopeWidth, 0.020, envelopeDepth], rose, 0.008, group);
  const lining = model.matte("#975f5a", { map: paper, bumpMap: paper, bumpScale: 0.004 });
  model.box([0, 0.023, -0.007], [envelopeWidth - 0.015, 0.002, envelopeDepth - 0.019], lining, 0.001, group);
  model.box([0, 0.025, hinge], [envelopeWidth - 0.004, 0.007, 0.014], rose, 0.003, group);
  function envelopePanel(points: number[][], height: number, material: typeof rose) {
    const geometry = new ExtrudeGeometry(polygon(points), {
      depth: 0.0035, bevelEnabled: true, bevelThickness: 0.00095, bevelSize: 0.0012, bevelSegments: 1, steps: 1,
    });
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + 0.5, uv.getY(i) + 0.5);
    model.mesh(geometry, material, [0, height, 0], group).rotation.x = -Math.PI / 2;
  }
  const pocketRim = halfD - 0.030;
  const pocketPoint = -0.065;
  const rimWidth = halfW - 0.003;
  envelopePanel([[-rimWidth, -halfD + 0.003], [rimWidth, -halfD + 0.003], [rimWidth, pocketRim], [0, pocketPoint], [-rimWidth, pocketRim]], 0.034, pocket);
  envelopePanel([[-rimWidth, -halfD + 0.003], [rimWidth, -halfD + 0.003], [0.020, -0.083], [-0.035, -0.081]], 0.038, seam);
  const lip = [
    new Vector3(-rimWidth, 0.038, -pocketRim),
    new Vector3(0, 0.038, -pocketPoint),
    new Vector3(rimWidth, 0.038, -pocketRim),
  ] as const;

  const wax = model.matte("#732d39", { roughness: 0.49, map: paper, bumpMap: paper, bumpScale: 0.014 });
  const stampPieces: Group[] = [];
  const impressions: ((image: ImageBitmap | null) => void)[] = [];
  const radius = 0.071;
  const crack = [[0.006, -radius], [-0.004, -0.032], [0.009, -0.008], [-0.007, 0.023], [0.002, radius]];
  for (let side = 0; side < 2; side++) {
    const fragment = new Group();
    const outline = Array.from({ length: 35 }, (_, i) => {
      const t = Math.PI * i / 34 + side * Math.PI;
      const r = radius * (1 + 0.055 * Math.cos(7 * t) + 0.045 * Math.sin(11 * t + 1) + 0.025 * Math.cos(19 * t));
      return [Math.sin(t) * r, Math.cos(t) * r];
    });
    const waxShape = polygon([...outline, ...(side ? [...crack].reverse() : crack)]);
    const geo = new ExtrudeGeometry(waxShape, { depth: 0.008, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.0028, bevelSegments: 3, steps: 1 });
    model.mesh(geo, wax, [0, 0, 0], fragment).rotation.x = -Math.PI / 2;
    const relief = new OffscreenCanvas(192, 192);
    const ctx = relief.getContext("2d");
    if (ctx) {
      const impression = addImpression(model, fragment, relief);
      const redraw = (image: ImageBitmap | null) => {
        ctx.clearRect(0, 0, 192, 192);
        ctx.globalCompositeOperation = "source-over";
        if (image) {
          const size = 91, logoHeight = size * image.height / image.width;
          ctx.drawImage(image, 96 - size / 2, 96 - logoHeight / 2, size, logoHeight);
          ctx.globalCompositeOperation = "source-in";
          ctx.fillStyle = "#3e141e";
          ctx.fillRect(0, 0, 192, 192);
          ctx.globalCompositeOperation = "destination-in";
          ctx.fillStyle = "#fff";
          ctx.fillRect(side === 0 ? 96 : 0, 0, 96, 192);
        }
        impression.needsUpdate = true;
      };
      redraw(stamp);
      impressions.push(redraw);
    }
    group.add(fragment);
    stampPieces.push(fragment);
  }

  model.moving.add(group);
  const sheet = new Group();
  model.moving.add(sheet);
  model.box([0, 0, 0], [sheetWidth, 0.006, sheetDepth], cream, 0.002, sheet);
  // This backing receives light at the edge and casts the moving paper shadow.
  // The reading side is the projected HTML surface.
  function pose(progress: number, aspect: number, dark: boolean) {
    const opening = between(progress, 0.049, 0.151);
    const splitting = between(progress, 0.032, 0.084);
    const pull = between(progress, enterPaper, 0.222);
    const approach = between(progress, 0.207, handoff);
    const roll = opening * 2.83;
    rose.color.set(dark ? "#be8887" : "#c77c75");
    pocket.color.set(dark ? "#ad7674" : "#b56d65");
    seam.color.set(dark ? "#bd8680" : "#ca8176");
    group.rotation.y = angle;
    const positions = flapGeometry.attributes.position;
    const uv = flapGeometry.attributes.uv;
    for (let i = 0; i < positions.count; i++) {
      const u = uv.getX(i) - 0.5, v = 1 - uv.getY(i);
      const curve = Math.sin(v * Math.PI) * (0.009 + 0.054 * Math.sin(opening * Math.PI));
      const end = 1 - v * 0.989;
      positions.setXYZ(i, u * (envelopeWidth - 0.008) * end,
        Math.sin(roll) * v * flapLength + curve * Math.cos(roll),
        Math.cos(roll) * v * flapLength - curve * Math.sin(roll));
    }
    positions.needsUpdate = true;
    flapGeometry.computeVertexNormals();
    stampPieces[0].position.set(0.023 * splitting, 0.043 + Math.sin(roll) * 0.37, hinge + Math.cos(roll) * 0.37);
    stampPieces[0].rotation.x = -roll;
    stampPieces[1].position.set(-0.036 * splitting, 0.043 - 0.006 * splitting, hinge + 0.37 + 0.048 * splitting);
    stampPieces[1].rotation.y = -0.32 * splitting;
    const exposure = Math.min(1, pull * 1.83 + approach);
    sheet.visible = progress < handoff;
    const lift = between(pull, 0.83, 1);
    const travel = 0.555 * pull;
    const clearance = between(opening, 0.28, 0.55);
    // Pull a physical landscape sheet out first. Its hidden folds then open
    // to the viewport's aspect as the camera aligns with the reading face.
    const targetWidth = sheetDepth * aspect;
    sheet.position.set(mix(Math.sin(angle) * -travel, 0, approach),
      0.018 + 0.008 * clearance + 0.059 * lift + 0.54 * approach,
      mix(Math.cos(angle) * -travel, -0.145, approach));
    sheet.rotation.set(-lift * (1 - approach) * 0.16, angle * (1 - approach), 0);
    sheet.scale.x = mix(1, targetWidth / sheetWidth, approach);
    sheet.updateMatrixWorld(true);
    return { sheet, approach, exposure, obscured: pull < .94 };
  }
  return { pose, lip, group, setLogo(image: ImageBitmap | null) { for (const redraw of impressions) redraw(image); } };
}

function addImpression(model: Model, group: Group, canvas: OffscreenCanvas) {
  const texture = model.texture(new CanvasTexture(canvas));
  texture.colorSpace = SRGBColorSpace;
  const ink = model.matte("#d6a1a0", {
    map: texture, transparent: true, opacity: 0.76, depthWrite: false, roughness: 0.93,
  });
  const panel = model.panel([0, 0.0115, 0], 0.138, 0.138, ink, group);
  panel.rotation.x = -Math.PI / 2;
  return texture;
}

export { addDeskObjects } from "../house/desk-objects";
