import {
  CanvasTexture, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, PlaneGeometry,
  Shape, SphereGeometry, SRGBColorSpace, Vector3, type Object3D,
} from "three";
import type { Model } from "../night-room/model";
import { coverTexture, fiberTexture, randomSequence } from "../night-room/textures";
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
    if (stamp) {
      const relief = new OffscreenCanvas(192, 192);
      const ctx = relief.getContext("2d");
      if (ctx) {
        const size = 91, logoHeight = size * stamp.height / stamp.width;
        ctx.drawImage(stamp, 96 - size / 2, 96 - logoHeight / 2, size, logoHeight);
        ctx.globalCompositeOperation = "source-in";
        ctx.fillStyle = "#3e141e";
        ctx.fillRect(0, 0, 192, 192);
        ctx.globalCompositeOperation = "destination-in";
        ctx.fillStyle = "#fff";
        ctx.fillRect(side === 0 ? 96 : 0, 0, 96, 192);
        addImpression(model, fragment, relief);
      }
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
  return { pose, lip, group };
}

function addImpression(model: Model, group: Group, canvas: OffscreenCanvas) {
  const texture = model.texture(new CanvasTexture(canvas));
  texture.colorSpace = SRGBColorSpace;
  const ink = model.matte("#d6a1a0", {
    map: texture, transparent: true, opacity: 0.76, depthWrite: false, roughness: 0.93,
  });
  const panel = model.panel([0, 0.0115, 0], 0.138, 0.138, ink, group);
  panel.rotation.x = -Math.PI / 2;
}

export function addDeskObjects(model: Model) {
  const brass = model.matte("#ae855b", { metalness: 0.53, roughness: 0.35 });
  const lacquer = model.matte("#332522", { roughness: 0.30, map: model.texture(fiberTexture("paper")) });
  const nib = model.matte("#695043", { metalness: 0.62, roughness: 0.43 });
  const pen = new Group();
  pen.position.set(-0.343, 0.021, 0.451);
  pen.rotation.y = 0.54;
  model.fixed.add(pen);
  const along = (from: number, to: number, radius: number, material: typeof brass, end = radius) => {
    const cylinder = model.cylinder([(from + to) / 2, 0, 0], end, radius, to - from, material, pen);
    cylinder.rotation.z = -Math.PI / 2;
  };
  along(-0.248, -0.225, 0.007, lacquer, 0.015);
  along(-0.225, -0.044, 0.015, lacquer, 0.016);
  along(-0.048, -0.026, 0.017, brass);
  along(-0.026, 0.059, 0.016, lacquer, 0.013);
  along(0.054, 0.067, 0.013, brass);
  along(0.067, 0.109, 0.012, nib, 0.001);
  model.rod([-0.211, 0.016, 0], [-0.125, 0.02, 0], 0.003, brass, pen);

  const cloth = model.texture(fiberTexture("linen"));
  cloth.repeat.set(2, 2);
  const linen = model.matte("#c9b69f", { map: cloth, bumpMap: cloth, bumpScale: 0.018, side: DoubleSide });
  const clothGeo = new PlaneGeometry(0.69, 0.55, 25, 23);
  const vertices = clothGeo.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i);
    vertices.setXYZ(i, x + Math.sin(y * 23) * 0.005, y, 0.023 + 0.011 * Math.sin(x * 29 + y * 7) + 0.006 * Math.sin(y * 27 - x * 17));
  }
  clothGeo.computeVertexNormals();
  const drape = model.mesh(clothGeo, linen, [-0.88, 0, -0.61]);
  drape.rotation.set(-Math.PI / 2, 0, -0.27);
  const thread = model.matte("#9e8b75");
  const stalk = model.matte("#776237");
  const filament = new CylinderGeometry(1, 1, 1, 5, 1);
  const budGeometry = new SphereGeometry(1, 7, 5);
  const axis = new Vector3(0, 1, 0);
  function strand(root: Vector3, tip: Vector3, radius: number, material: typeof thread, parent?: Object3D) {
    const direction = tip.clone().sub(root);
    const center = root.clone().lerp(tip, 0.5);
    const mesh = model.mesh(filament, material, [center.x, center.y, center.z], parent);
    mesh.scale.set(radius, direction.length(), radius);
    mesh.quaternion.setFromUnitVectors(axis, direction.normalize());
  }
  for (let i = 0; i < 54; i++) {
    const t = i / 53;
    const x = -0.337 + t * 0.674, y = -0.271;
    const root = new Vector3(x, y, 0.023 + 0.011 * Math.sin(x * 29 + y * 7) + 0.006 * Math.sin(y * 27 - x * 17));
    const tip = root.clone().add(new Vector3(Math.sin(i) * 0.003, -0.013 - 0.007 * Math.sin(i * 5), -0.004));
    strand(root, tip, 0.00057, thread, drape);
  }

  const random = randomSequence(303);
  const petals = ["#a38c60", "#c3a574", "#9f705d", "#d4b891"].map((tone) => model.matte(tone));
  const origin = new Vector3(0.482, 0.014, 0.52);
  const end = new Vector3(0.624, 0.039, -0.19);
  strand(origin, end, 0.003, stalk);
  for (let i = 0; i < 13; i++) {
    const root = origin.clone().lerp(end, 0.29 + i * 0.054);
    const side = i % 2 ? 1 : -1;
    const branch = root.clone().add(new Vector3(side * (0.016 + random() * 0.094), random() * 0.038, -0.025 - random() * 0.09));
    strand(root, branch, 0.00115, stalk);
    for (let j = 0; j < 5; j++) {
      const bud = branch.clone().add(new Vector3((random() - 0.5) * 0.031, random() * 0.012, (random() - 0.5) * 0.042));
      strand(branch, bud, 0.00054, stalk);
      const flower = model.mesh(budGeometry, petals[(i + j) % petals.length], [bud.x, bud.y, bud.z]);
      flower.scale.set(0.003 + random() * 0.003, 0.004 + random() * 0.003, 0.005 + random() * 0.004);
      flower.rotation.set(random(), random() * 5, random());
    }
  }
  return { linen };
}
