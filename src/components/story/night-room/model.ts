import {
  BoxGeometry, BufferGeometry, CatmullRomCurve3, CylinderGeometry, DoubleSide, Group, LatheGeometry,
  Material, Mesh, MeshBasicMaterial, MeshStandardMaterial, MirroredRepeatWrapping, PlaneGeometry,
  RepeatWrapping, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
  type MeshStandardMaterialParameters, type Object3D, type Texture,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  contactTexture, coverTexture, fiberTexture, paperTexture, printTexture, randomSequence,
  rugTexture, shadeLightTexture, skyTexture, solidTexture, woodTexture,
} from "./textures";
import { book, bookHinge, desk, pageGutter, rightPage } from "./camera";

type XYZ = readonly [number, number, number];

const floor = { left: -4.18, back: -3.18, width: 15.6, depth: 23 };
export const windowOpening = { x: -0.32, y: 2.91, width: 2.31, height: 1.88 };

export class Model {
  readonly fixed = new Group();
  readonly moving = new Group();
  readonly geometry = new Set<BufferGeometry>();
  readonly materials = new Set<Material>();
  readonly textures = new Set<Texture>();
  readonly sphere = new SphereGeometry(1, 16, 12);
  readonly plane = new PlaneGeometry(1, 1);
  objectCount = 0;
  readonly white = this.texture(solidTexture("#fff"));

  texture(texture: Texture) {
    this.textures.add(texture);
    return texture;
  }

  matte(color: string, options?: MeshStandardMaterialParameters) {
    const material = new MeshStandardMaterial({ color, map: this.white, roughness: 0.87, ...options });
    this.materials.add(material);
    return material;
  }

  flat(color: string, options?: ConstructorParameters<typeof MeshBasicMaterial>[0]) {
    const material = new MeshBasicMaterial({ color, map: this.white, ...options });
    this.materials.add(material);
    return material;
  }

  mesh(geometry: BufferGeometry, material: Material, pos: XYZ, group: Object3D = this.fixed, cast = true, receive = true) {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(...pos);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    group.add(mesh);
    this.geometry.add(geometry);
    this.objectCount++;
    return mesh;
  }

  box(pos: XYZ, size: XYZ, material: Material, radius = 0.025, group?: Object3D, cast = true) {
    const geometry = radius ? new RoundedBoxGeometry(...size, radius < 0.03 ? 1 : 2, radius) : new BoxGeometry(...size);
    return this.mesh(geometry, material, pos, group, cast);
  }

  cylinder(pos: XYZ, top: number, bottom: number, height: number, material: Material, group?: Object3D, open = false) {
    return this.mesh(new CylinderGeometry(top, bottom, height, 24, 1, open), material, pos, group);
  }

  ellipsoid(pos: XYZ, size: XYZ, material: Material, group?: Object3D) {
    const mesh = this.mesh(this.sphere, material, pos, group);
    mesh.scale.set(...size);
    return mesh;
  }

  panel(pos: XYZ, width: number, height: number, material: Material, group?: Object3D, receive = true) {
    const mesh = this.mesh(this.plane, material, pos, group, false, receive);
    mesh.scale.set(width, height, 1);
    return mesh;
  }

  rod(from: XYZ, to: XYZ, radius: number, material: Material, group?: Object3D) {
    const start = new Vector3(...from);
    const end = new Vector3(...to);
    const axis = end.clone().sub(start);
    const center = start.lerp(end, 0.5);
    const mesh = this.cylinder([center.x, center.y, center.z], radius, radius, axis.length(), material, group);
    mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), axis.normalize());
    return mesh;
  }

  batch() {
    this.fixed.updateMatrixWorld(true);
    const batches = new Map<string, { items: Mesh<BufferGeometry, Material>[]; parts: BufferGeometry[] }>();
    this.fixed.traverse((node) => {
      if (!(node instanceof Mesh) || Array.isArray(node.material)) return;
      const key = `${node.material.id}/${node.castShadow}/${node.receiveShadow}`;
      const part = node.geometry.index ? node.geometry.toNonIndexed() : node.geometry.clone();
      part.applyMatrix4(node.matrixWorld);
      const batch = batches.get(key) ?? { items: [], parts: [] };
      batch.items.push(node);
      batch.parts.push(part);
      batches.set(key, batch);
    });
    for (const { items, parts } of batches.values()) {
      const first = items[0];
      const geometry = items.length > 1 ? mergeGeometries(parts) : null;
      for (const part of parts) part.dispose();
      if (!geometry) continue;
      const mesh = new Mesh(geometry, first.material);
      mesh.castShadow = first.castShadow;
      mesh.receiveShadow = first.receiveShadow;
      this.geometry.add(geometry);
      for (const item of items) item.removeFromParent();
      this.fixed.add(mesh);
    }
  }

  dispose() {
    for (const geometry of this.geometry) geometry.dispose();
    for (const material of this.materials) material.dispose();
    for (const texture of this.textures) texture.dispose();
    this.fixed.clear();
    this.moving.clear();
  }
}

async function materials(model: Model, nextSlice: () => Promise<void>) {
  const linen = model.texture(fiberTexture("linen"));
  const paper = model.texture(fiberTexture("paper"));
  const plaster = model.texture(fiberTexture("plaster"));
  const wood = model.texture(woodTexture(false));
  await nextSlice();
  const boards = model.texture(woodTexture(true));
  boards.wrapS = MirroredRepeatWrapping;
  boards.wrapT = RepeatWrapping;
  boards.repeat.set(floor.width / 7.4, floor.depth / 4.7);
  const fabric = model.texture(coverTexture());
  return {
    wall: model.matte("#b99591", { map: plaster }),
    side: model.matte("#b58d87", { map: plaster }),
    trim: model.matte("#775755", { map: plaster }),
    casing: model.matte("#7e625c", { map: wood }),
    boards: model.matte("#b38d79", { map: boards, roughness: 0.82 }),
    walnut: model.matte("#b99b86", { map: wood, roughness: 0.68 }),
    darkWood: model.matte("#7e554c", { map: wood }),
    woodEdge: model.matte("#a67a65", { map: wood }),
    rug: model.matte("#f2dbd3", { map: model.texture(rugTexture()), roughness: 1 }),
    rose: model.matte("#b5798c", { map: linen, roughness: 0.98 }),
    cushion: model.matte("#d098a4", { map: linen, roughness: 0.95 }),
    piping: model.matte("#965869", { map: linen }),
    cream: model.matte("#e5c2a9", { map: linen }),
    curtain: model.matte("#a8758d", { map: linen, roughness: 0.98 }),
    brass: model.matte("#ac8059", { roughness: 0.56, metalness: 0.35 }),
    iron: model.matte("#463841", { roughness: 0.73 }),
    clay: model.matte("#b77561", { map: plaster }),
    leaves: model.matte("#5d745c"),
    shoots: model.matte("#888c66"),
    soil: model.matte("#423033", { map: plaster }),
    pinkBook: model.matte("#c17c88", { map: fabric, roughness: 0.91 }),
    bookEdge: model.matte("#9f5d6c", { map: fabric }),
    endpaper: model.matte("#d6ada2", { map: paper }),
    pages: model.matte("#f5dfbd", { map: model.texture(fiberTexture("edges")) }),
    paper: model.matte("#fff0d2", { map: paper, roughness: 0.98 }),
    ceramic: model.matte("#e8beb7", { roughness: 0.67 }),
    contact: model.flat("#ffffff", {
      map: model.texture(contactTexture()), transparent: true, depthWrite: false, opacity: 0.78,
    }),
  };
}

type Palette = Awaited<ReturnType<typeof materials>>;

function contact(model: Model, m: Palette, x: number, z: number, width: number, depth: number, y = 0.007) {
  model.panel([x, y, z], width, depth, m.contact, undefined, false).rotation.x = -Math.PI / 2;
}

function roomShell(model: Model, m: Palette, dusk: boolean) {
  const { width, depth, back } = floor;
  const { x, y, width: openingWidth, height: openingHeight } = windowOpening;
  const wallHeight = 14;
  const floorZ = back + depth / 2;
  const roomX = floor.left + width / 2;
  const rightWall = floor.left + width;
  model.panel([roomX, 0.001, floorZ], width, depth, m.boards).rotation.x = -Math.PI / 2;
  model.panel([roomX, wallHeight, floorZ], width, depth, m.side).rotation.x = Math.PI / 2;
  for (const wallX of [floor.left, rightWall]) {
    const direction = wallX === floor.left ? 1 : -1;
    model.box([wallX - direction * 0.10, wallHeight / 2, floorZ], [0.20, wallHeight, depth + 0.18], m.side, 0);
    model.box([wallX + direction * 0.03, 0.106, floorZ], [0.073, 0.21, depth], m.trim);
  }
  const left = x - openingWidth / 2;
  const right = x + openingWidth / 2;
  const bottom = y - openingHeight / 2;
  const top = y + openingHeight / 2;
  model.box([(floor.left + left) / 2, wallHeight / 2, back - 0.10], [left - floor.left, wallHeight, 0.20], m.wall, 0);
  model.box([(right + rightWall) / 2, wallHeight / 2, back - 0.10], [rightWall - right, wallHeight, 0.20], m.wall, 0);
  model.box([x, bottom / 2, back - 0.10], [openingWidth, bottom, 0.20], m.wall, 0);
  model.box([x, (top + wallHeight) / 2, back - 0.10], [openingWidth, wallHeight - top, 0.20], m.wall, 0);
  model.box([roomX, 0.106, back + 0.035], [width, 0.21, 0.079], m.trim);

  const sky = model.flat("#ffffff", { map: model.texture(skyTexture()), toneMapped: false });
  const skyPanel = model.panel([x, y, back - 0.212], openingWidth + 0.02, openingHeight + 0.02, sky,
    dusk ? model.moving : undefined, false);
  function casing(pos: XYZ, size: XYZ, vertical: boolean) {
    const piece = model.box(pos, size, m.casing);
    if (!dusk) return;
    const { uv, position, normal } = piece.geometry.attributes;
    const close = uv.clone();
    for (let index = 0; index < uv.count; index++) {
      const depth = Math.abs(normal.getZ(index)) < 0.65;
      const along = vertical ? position.getY(index) : position.getX(index);
      const across = depth ? position.getZ(index) : vertical ? position.getX(index) : position.getY(index);
      close.setXY(index, along * 0.35 + 0.5, across * 0.65 + 0.31);
    }
    piece.geometry.setAttribute("closeGrain", close);
  }

  let grain: { uv: BufferGeometry["attributes"][string]; original: Float32Array; close: Float32Array } | undefined;
  let grainProgress = 1;
  function windowGrain(t: number) {
    if (t === grainProgress || !dusk) return;
    if (!grain) {
      // Both UV sets follow the same static batch and use exactly the original shadow mesh.
      const frame = model.fixed.children.find(
        (object): object is Mesh => object instanceof Mesh && object.material === m.casing,
      );
      if (!frame) return;
      const { uv, closeGrain } = frame.geometry.attributes;
      grain = { uv, original: Float32Array.from(uv.array), close: Float32Array.from(closeGrain.array) };
      frame.geometry.deleteAttribute("closeGrain");
    }
    const { uv, original, close } = grain;
    for (let index = 0; index < original.length; index++) {
      uv.array[index] = t === 1 ? original[index] : close[index] + (original[index] - close[index]) * t;
    }
    uv.needsUpdate = true;
    grainProgress = t;
  }
  for (const px of [left + 0.025, x, right - 0.025]) {
    casing([px, y, back - 0.055], [px === x ? 0.078 : 0.13, openingHeight + 0.075, 0.22], true);
  }
  for (const py of [bottom + 0.025, y, top - 0.025]) {
    casing([x, py, back - 0.052], [openingWidth - 0.055, py === y ? 0.075 : 0.125, 0.21], false);
  }
  model.box([x, bottom - 0.029, back + 0.08], [openingWidth + 0.32, 0.105, 0.39], m.walnut);
  model.rod([left - 0.36, top + 0.16, back + 0.21], [right + 0.36, top + 0.16, back + 0.21], 0.025, m.brass);
  for (const side of [-1, 1]) {
    curtain(model, m, x + side * 1.105, top + 0.115, bottom - 0.16, side);
    model.ellipsoid([x + side * 1.51, top + 0.16, back + 0.21], [0.045, 0.045, 0.045], m.brass);
  }

  model.box([-0.20, 0.019, 0.71], [6.30, 0.036, 4.64], m.rug, 0.018, undefined, false);

  const prints = [];
  for (const [artZ, artY, artWidth, artHeight, variant] of [[-1.88, 2.82, 0.84, 1.06, 0], [-0.93, 2.57, 0.56, 0.76, 1]]) {
    model.box([floor.left + 0.035, artY, artZ], [0.095, artHeight, artWidth], m.darkWood, 0.02);
    const paint = model.flat("#beb0ae", { map: model.texture(printTexture(variant)) });
    prints.push(paint);
    const panel = model.panel([floor.left + 0.084, artY, artZ], artWidth - 0.09, artHeight - 0.09, paint);
    panel.rotation.y = Math.PI / 2;
  }
  return { sky: skyPanel, skyMap: sky.map, prints, casing: m.casing, windowGrain };
}

function curtain(model: Model, m: Palette, x: number, top: number, bottom: number, side: number) {
  const geometry = new PlaneGeometry(1, 1, 26, 24);
  const vertices = geometry.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const t = 0.5 - vertices.getY(i);
    const u = vertices.getX(i) + 0.5;
    const tie = Math.exp(-(((t - 0.58) / 0.19) ** 2));
    const width = 0.53 - 0.23 * tie + t * 0.047;
    const pleat = Math.sin(u * Math.PI * 9) * (0.060 - 0.021 * tie) + Math.cos(u * Math.PI * 4) * 0.014;
    vertices.setXYZ(i, side * (u * width - 0.19 + tie * 0.11), -t * (top - bottom) + t ** 5 * Math.cos(u * 22) * 0.022, pleat);
  }
  geometry.computeVertexNormals();
  if (side < 0 && geometry.index) {
    const indices = geometry.index;
    for (let i = 0; i < indices.count; i += 3) {
      const next = indices.getX(i + 1);
      indices.setX(i + 1, indices.getX(i + 2));
      indices.setX(i + 2, next);
    }
    geometry.computeVertexNormals();
  }
  model.mesh(geometry, m.curtain, [x, top, floor.back + 0.227]);
  const y = top - (top - bottom) * 0.58;
  model.box([x + side * 0.078, y, floor.back + 0.268], [0.31, 0.041, 0.116], m.brass, 0.012);
}

function plant(model: Model, m: Palette, x: number, y: number, z: number, size: number) {
  const random = randomSequence(763);
  model.cylinder([x, y + size * 0.40, z], size * 0.52, size * 0.37, size * 0.80, m.clay);
  model.cylinder([x, y + size * 0.77, z], size * 0.54, size * 0.53, size * 0.085, m.woodEdge);
  model.cylinder([x, y + size * 0.82, z], size * 0.475, size * 0.46, size * 0.025, m.soil);
  for (let i = 0; i < 8; i++) {
    const angle = i * 2.4;
    const spread = size * (0.38 + random() * 0.38);
    const tipX = x + Math.cos(angle) * spread;
    const tipZ = z + Math.sin(angle) * spread;
    const tipY = y + size * (1.2 + random() * 1.03);
    model.rod([x, y + size * 0.79, z], [tipX, tipY, tipZ], size * 0.022, m.shoots);
    const leaf = model.ellipsoid([tipX, tipY - size * 0.075, tipZ], [size * 0.19, size * 0.43, size * 0.055], i % 3 ? m.leaves : m.shoots);
    leaf.rotation.set(0.52, angle, 0.44 + random() * 0.75);
  }
}

export async function createRoom(model: Model, nextSlice: () => Promise<void>, dusk = false) {
  const m = await materials(model, nextSlice);
  await nextSlice();
  const shell = roomShell(model, m, dusk);
  await nextSlice();
  sofa(model, m);
  const shelfShade = bookcase(model, m);
  await nextSlice();
  const deskShade = worktable(model, m);
  chair(model, m);
  plant(model, m, -3.58, 0.038, -1.21, 0.47);
  contact(model, m, -3.58, -1.21, 0.82, 0.65, 0.047);
  return { ...album(model, m), ...shell, shelfShade, deskShade };
}

function sofa(model: Model, m: Palette) {
  const x = -2.65;
  const z = -2.38;
  contact(model, m, x, z, 3.55, 1.70);
  for (const dx of [-1.15, 1.15]) {
    for (const dz of [-0.43, 0.43]) {
      model.cylinder([x + dx, 0.115, z + dz], 0.084, 0.064, 0.23, m.darkWood);
    }
  }
  model.box([x, 0.44, z], [2.89, 0.49, 1.32], m.rose, 0.14);
  model.box([x, 0.50, z + 0.612], [2.68, 0.115, 0.070], m.piping, 0.032);
  const back = model.box([x, 1.05, z - 0.48], [2.80, 0.80, 0.32], m.rose, 0.142);
  back.rotation.x = -0.12;
  for (const dx of [-1.31, 1.31]) {
    model.box([x + dx, 0.76, z + 0.01], [0.33, 0.55, 1.27], m.rose, 0.139);
    model.box([x + dx, 0.91, z + 0.604], [0.24, 0.10, 0.092], m.piping, 0.042);
  }
  for (const dx of [-0.577, 0.577]) {
    model.box([x + dx, 0.702, z + 0.144], [1.139, 0.203, 0.967], m.cushion, 0.093);
    model.box([x + dx, 0.694, z + 0.601], [1.039, 0.019, 0.035], m.piping, 0.009);
    const pillow = model.box([x + dx, 1.112, z - 0.303], [1.125, 0.61, 0.22], m.cushion, 0.105);
    pillow.rotation.x = -0.13;
  }
  const left = model.box([x - 0.88, 1.047, z + 0.002], [0.48, 0.48, 0.18], m.cream, 0.087);
  left.rotation.set(-0.24, -0.28, 0.29);
  const right = model.box([x + 0.88, 1.061, z + 0.025], [0.46, 0.48, 0.20], m.piping, 0.084);
  right.rotation.set(-0.29, 0.20, -0.30);

  const ginger = model.matte("#e1ad75", { roughness: 0.99, emissive: "#9b6446", emissiveIntensity: 0.12 });
  const gingerMarks = model.matte("#955d49");
  const cream = model.matte("#e6c9ab");
  const gray = model.matte("#a0949b", { emissive: "#80585a", emissiveIntensity: 0.12 });
  const grayMarks = model.matte("#493c4b");
  const earInside = model.matte("#c48377");
  for (const [dx, color, marks, flip] of [[-0.385, ginger, gingerMarks, 1], [0.365, gray, grayMarks, -1]] as const) {
    const cat = new Group();
    cat.position.set(x + dx, 0.802, z + 0.29);
    cat.scale.setScalar(1.23);
    cat.rotation.y = flip * 0.13;
    model.fixed.add(cat);
    const body = model.ellipsoid([-flip * 0.039, 0.097, -0.025], [0.244, 0.111, 0.163], color, cat);
    body.rotation.y = flip * 0.19;
    const head = flip * 0.154;
    model.ellipsoid([head, 0.109, 0.078], [0.116, 0.091, 0.098], color, cat);
    model.ellipsoid([head, 0.080, 0.150], [0.066, 0.041, 0.047], cream, cat);
    model.ellipsoid([head, 0.091, 0.190], [0.019, 0.012, 0.012], marks, cat);
    for (const ear of [-1, 1]) {
      const earX = head + ear * 0.066;
      model.mesh(new CylinderGeometry(0.004, 0.053, 0.110, 4), color,
        [earX, 0.197, 0.061], cat).rotation.set(-0.20, Math.PI / 4, -ear * 0.25);
      model.mesh(new CylinderGeometry(0.004, 0.031, 0.069, 3), earInside,
        [earX + ear * 0.007, 0.203, 0.091], cat).rotation.set(0.16, 0, -ear * 0.25);
      model.ellipsoid([head + ear * 0.046, 0.119, 0.160], [0.022, 0.005, 0.010], marks, cat).rotation.z = ear * 0.18;
    }
    const tailPath = new CatmullRomCurve3([
      new Vector3(-flip * 0.212, 0.091, -0.091),
      new Vector3(-flip * 0.274, 0.066, 0.016),
      new Vector3(-flip * 0.212, 0.047, 0.137),
      new Vector3(-flip * 0.077, 0.042, 0.171),
      new Vector3(flip * 0.052, 0.047, 0.137),
    ]);
    model.mesh(new TubeGeometry(tailPath, 18, 0.033, 8, false), marks, [0, 0, 0], cat);
    model.ellipsoid([flip * 0.052, 0.047, 0.137], [0.036, 0.032, 0.033], marks, cat);
  }
}

export const shelfLight = { x: 3.08, y: 2.15, z: -2.57 };
export const deskLight = { x: -0.30, y: 2.19, z: 0.080 };

function bookcase(model: Model, m: Palette) {
  const x = 2.69;
  const z = -2.69;
  const front = z + 0.37;
  const boards = [0.18, 0.81, 1.43, 2.05];
  contact(model, m, x, z, 2.25, 1);
  model.box([x, 1.10, z - 0.315], [1.78, 2.0, 0.09], m.darkWood);
  for (const side of [-1, 1]) {
    model.box([x + side * 0.91, 1.13, z], [0.107, 2.01, 0.69], m.walnut);
    for (const dz of [-0.24, 0.24]) {
      model.box([x + side * 0.74, 0.08, z + dz], [0.17, 0.16, 0.16], m.darkWood);
    }
  }
  for (const y of boards) model.box([x, y, z], [1.97, 0.121, 0.75], m.walnut);
  for (const side of [-1, 1]) {
    const doorX = x + side * 0.423;
    model.box([doorX, 0.486, front - 0.033], [0.815, 0.483, 0.09], m.woodEdge);
    model.box([doorX, 0.486, front + 0.014], [0.68, 0.365, 0.024], m.walnut);
    model.ellipsoid([x + side * 0.105, 0.515, front + 0.049], [0.035, 0.03, 0.032], m.brass);
  }
  const ink = ["#916176", "#657685", "#99806b", "#746b83", "#987575"].map((color) => model.matte(color));
  const random = randomSequence(119);
  for (let row = 0; row < 2; row++) {
    const bottom = boards[row + 1] + 0.0605;
    let cursor = x - 0.74 + row * 0.14;
    for (let i = 0; i < (row ? 7 : 5); i++) {
      const w = 0.105 + random() * 0.068;
      const h = 0.26 + random() * 0.185;
      const spine = z + 0.15 - random() * 0.06;
      model.box([cursor + w / 2, bottom + h / 2, spine - 0.14], [w, h, 0.31], ink[(i + row) % ink.length], 0.015);
      model.box([cursor + w / 2, bottom + h * 0.78, spine + 0.016], [w - 0.022, 0.018, 0.015], m.brass, 0.004);
      cursor += w + 0.025;
    }
  }
  model.box([x + 0.46, 0.996, z - 0.012], [0.48, 0.25, 0.46], m.curtain);
  model.box([x + 0.46, 1.128, z - 0.012], [0.50, 0.047, 0.48], m.piping);
  plant(model, m, x - 0.55, 2.111, z, 0.33);
  const shelfShade = model.matte("#f0bd92", { emissive: "#f0a465", emissiveIntensity: 0.5 });
  const lx = shelfLight.x;
  model.cylinder([lx, 2.145, z], 0.16, 0.185, 0.070, m.darkWood);
  model.cylinder([lx, 2.266, z], 0.038, 0.046, 0.21, m.brass);
  model.cylinder([lx, 2.429, z], 0.115, 0.216, 0.26, shelfShade);
  model.cylinder([lx, 2.296, z], 0.205, 0.21, 0.012, m.cream);
  return shelfShade;
}

function worktable(model: Model, m: Palette) {
  const { x, z, top, width, depth } = desk;
  const surface = top - 0.086;
  const ground = 0.036;
  contact(model, m, x, z, 4.02, 2.79, 0.04);
  model.box([x, surface, z], [width, 0.172, depth], m.walnut, 0.075);
  model.box([x, top - 0.205, z], [width - 0.13, 0.098, depth - 0.105], m.darkWood, 0.026);
  model.box([x, top - 0.265, z + depth / 2 - 0.15], [width - 0.23, 0.22, 0.092], m.woodEdge);
  model.box([x - 0.77, top - 0.257, z + depth / 2 - 0.095], [1.33, 0.147, 0.035], m.walnut, 0.020);
  model.box([x + 0.73, top - 0.257, z + depth / 2 - 0.095], [1.46, 0.147, 0.035], m.walnut, 0.020);
  for (const dx of [-0.77, 0.73]) {
    model.rod([x + dx - 0.104, top - 0.254, z + depth / 2 - 0.063],
      [x + dx + 0.104, top - 0.254, z + depth / 2 - 0.063], 0.017, m.brass);
  }
  for (const dx of [-1.52, 1.52]) {
    for (const dz of [-0.82, 0.82]) {
      model.box([x + dx, (ground + surface) / 2, z + dz], [0.16, surface - ground, 0.164], m.darkWood, 0.037);
      contact(model, m, x + dx, z + dz, 0.35, 0.26, 0.042);
    }
    model.box([x + dx, 0.296, z], [0.082, 0.095, 1.63], m.darkWood);
  }

  const lampX = deskLight.x;
  const lampZ = deskLight.z;
  contact(model, m, lampX, lampZ, 0.64, 0.55, top + 0.002);
  model.cylinder([lampX - 0.17, top + 0.029, lampZ - 0.041], 0.196, 0.216, 0.058, m.iron);
  model.cylinder([lampX - 0.17, top + 0.063, lampZ - 0.041], 0.17, 0.19, 0.024, m.brass);
  model.rod([lampX - 0.17, top + 0.066, lampZ - 0.041],
    [lampX - 0.17, 2.22, lampZ - 0.041], 0.032, m.iron);
  model.rod([lampX - 0.17, 2.22, lampZ - 0.041], [lampX, 2.46, lampZ], 0.027, m.brass);
  const shade = model.matte("#d6ae8d", {
    map: model.texture(coverTexture()), roughness: 0.93, side: DoubleSide,
    emissive: "#ffcb9c", emissiveMap: model.texture(shadeLightTexture()), emissiveIntensity: 1.12,
  });
  const lining = model.flat("#ffdf9f", { toneMapped: false });
  const rim = model.matte("#c29c78", { roughness: 0.77, emissive: "#f2bd83", emissiveIntensity: 0.32 });
  const profile = [[0.328, 0], [0.326, 0.039], [0.305, 0.12], [0.274, 0.191], [0.237, 0.252], [0.201, 0.287], [0.176, 0.301]];
  const shadeGeometry = new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 64);
  const shadeVertices = shadeGeometry.attributes.position;
  for (let i = 0; i < shadeVertices.count; i++) {
    const sx = shadeVertices.getX(i);
    const sz = shadeVertices.getZ(i);
    const theta = Math.atan2(sx, sz);
    const pleat = 1 + 0.016 * (0.5 + Math.cos(theta * 16) / 2);
    shadeVertices.setX(i, sx * pleat);
    shadeVertices.setZ(i, sz * pleat);
  }
  shadeGeometry.computeVertexNormals();
  const lampShade = model.mesh(shadeGeometry, shade, [lampX, 2.196, lampZ]);
  lampShade.castShadow = false;
  for (const [radius, y] of [profile[0], profile[profile.length - 1]]) {
    model.mesh(new TorusGeometry(radius, 0.012, 8, 48), rim, [lampX, 2.196 + y, lampZ]).rotation.x = -Math.PI / 2;
  }
  model.ellipsoid([lampX, 2.302, lampZ], [0.123, 0.066, 0.123], lining).castShadow = false;
  model.cylinder([lampX, 2.243, lampZ], 0.048, 0.063, 0.045, m.brass);

  const notebook = new Group();
  notebook.position.set(-0.789, top, 1.25);
  notebook.rotation.y = -0.09;
  model.fixed.add(notebook);
  model.box([0, 0.0175, 0], [0.345, 0.035, 0.62], m.paper, 0.017, notebook);
  model.box([0, 0.042, 0], [0.371, 0.021, 0.65], m.curtain, 0.008, notebook);
  model.box([-0.154, 0.034, 0], [0.018, 0.052, 0.637], m.piping, 0.008, notebook);
  model.box([0.111, 0.055, 0], [0.022, 0.007, 0.656], m.cream, 0.003, notebook);
  contact(model, m, -0.789, 1.25, 0.49, 0.73, top + 0.003);

  const pencil = model.matte("#d6a46c", { roughness: 0.74 });
  model.rod([-0.875, top + 0.022, 1.766], [-0.439, top + 0.022, 1.910], 0.020, pencil);
  model.rod([-0.438, top + 0.022, 1.910], [-0.403, top + 0.021, 1.921], 0.012, m.iron);
  model.rod([-0.908, top + 0.022, 1.755], [-0.875, top + 0.022, 1.766], 0.020, m.piping);

  const mugX = 1.99;
  const mugZ = 0.38;
  model.cylinder([mugX, top + 0.029, mugZ], 0.139, 0.112, 0.058, m.ceramic);
  const openMug = model.matte("#e8beb7", { roughness: 0.64, side: DoubleSide });
  model.cylinder([mugX, top + 0.145, mugZ], 0.156, 0.128, 0.248, openMug, undefined, true);
  const lip = model.mesh(new TorusGeometry(0.149, 0.012, 8, 32), m.ceramic, [mugX, top + 0.270, mugZ]);
  lip.rotation.x = -Math.PI / 2;
  const tea = model.matte("#76402a", { roughness: 0.38 });
  model.cylinder([mugX, top + 0.160, mugZ], 0.139, 0.137, 0.012, tea);
  model.mesh(new TorusGeometry(0.10, 0.020, 10, 28, Math.PI * 1.12), m.ceramic,
    [mugX + 0.157, top + 0.142, mugZ]).rotation.z = -Math.PI * 0.56;
  contact(model, m, mugX, mugZ, 0.46, 0.36, top + 0.004);
  contact(model, m, book.x, book.z, 1.48, 1.77, top + 0.005);
  return { shade, rim, lining };
}

function chair(model: Model, m: Palette) {
  const group = new Group();
  group.position.set(1.79, 0.037, 2.46);
  group.rotation.y = 0.23;
  model.fixed.add(group);
  contact(model, m, 1.79, 2.52, 1.23, 1.15, 0.046);
  for (const side of [-1, 1]) {
    model.rod([side * 0.43, 0, -0.39], [side * 0.387, 0.63, -0.34], 0.059, m.darkWood, group);
    model.rod([side * 0.43, 0, 0.44], [side * 0.392, 1.34, 0.34], 0.064, m.darkWood, group);
  }
  model.box([0, 0.57, 0.005], [0.99, 0.127, 0.86], m.walnut, 0.048, group);
  model.box([0, 0.656, 0.003], [0.876, 0.081, 0.76], m.rose, 0.041, group);
  model.box([0, 1.22, 0.354], [0.97, 0.28, 0.126], m.walnut, 0.063, group);
  model.box([0, 1.023, 0.363], [0.86, 0.070, 0.078], m.darkWood, 0.029, group);
}

function album(model: Model, m: Palette) {
  const { x, z, width, depth } = book;
  const top = desk.top;
  const hingeX = bookHinge;
  const hingeY = top + 0.139;
  const rightPaperMaterial = model.flat("#fffdf9", { map: model.texture(paperTexture(false)), toneMapped: false });
  const leftPaper = model.flat("#fffdf9", { map: model.texture(paperTexture(true)), toneMapped: false });
  model.box([x, top + 0.020, z], [width, 0.037, depth], m.bookEdge, 0.013);
  model.box([x + 0.013, top + 0.077, z], [width - 0.071, 0.094, depth - 0.082], m.pages, 0.013);
  model.box([rightPage.x, rightPage.y, rightPage.z], [rightPage.width, rightPage.thickness, rightPage.depth], rightPaperMaterial, 0.005, undefined, false);
  model.box([hingeX - 0.006, top + 0.077, z], [0.076, 0.144, depth], m.bookEdge, 0.033);
  for (const end of [-1, 1]) {
    model.box([hingeX + 0.001, top + 0.091, z + end * (depth / 2 - 0.049)], [0.071, 0.103, 0.035], m.endpaper, 0.014);
  }
  const gutterMaterial = model.matte("#c7a38b", { map: model.texture(fiberTexture("paper")) });
  model.box([pageGutter.x, top + 0.129, z], [pageGutter.width, 0.010, depth - 0.105], gutterMaterial, 0.004);
  const cover = new Group();
  cover.position.set(hingeX, hingeY, z);
  model.moving.add(cover);
  const coverWidth = width - 0.037;
  model.box([coverWidth / 2, 0.013, 0], [coverWidth, 0.041, depth], m.pinkBook, 0.013, cover, false);
  model.box([coverWidth / 2, -0.010, 0], [coverWidth - 0.019, 0.012, depth - 0.021], m.endpaper, 0.006, cover, false);
  const inside = model.box([coverWidth / 2, -0.018, 0], [coverWidth - 0.062, 0.006, depth - 0.060], leftPaper, 0.003, cover, false);
  inside.rotation.y = Math.PI;
  const emptyStamp = model.texture(solidTexture("transparent"));
  const stamp = model.matte("#f4d5b9", {
    map: emptyStamp, transparent: true, depthWrite: false, alphaTest: 0.015, roughness: 0.82,
  });
  const logo = model.panel([coverWidth / 2, 0.0345, -0.025], 1, 1, stamp, cover);
  logo.rotation.x = -Math.PI / 2;
  logo.visible = false;
  const stitch = model.matte("#d797a0");
  for (const side of [-1, 1]) {
    const horizontal = model.box([coverWidth / 2, 0.034, side * (depth / 2 - 0.082)],
      [coverWidth - 0.137, 0.004, 0.008], stitch, 0, cover, false);
    horizontal.receiveShadow = false;
    const vertical = model.box([coverWidth / 2 + side * (coverWidth / 2 - 0.07), 0.034, 0],
      [0.008, 0.004, depth - 0.167], stitch, 0, cover, false);
    vertical.receiveShadow = false;
  }
  const coverShadow = model.flat("#ffffff", {
    map: m.contact.map, transparent: true, opacity: 0, depthWrite: false,
  });
  const shadow = model.panel([hingeX - coverWidth * 0.47, top + 0.006, z],
    coverWidth + 0.22, depth + 0.16, coverShadow, model.moving, false);
  shadow.rotation.x = -Math.PI / 2;
  return { cover, shadow, coverShadow, leftPaper, logo, stamp, emptyStamp };
}
