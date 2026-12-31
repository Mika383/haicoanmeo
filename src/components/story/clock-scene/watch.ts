import {
  DynamicDrawUsage, ExtrudeGeometry, Group, InstancedMesh, LatheGeometry,
  Object3D, ShaderMaterial, Shape, TorusGeometry, Vector2, Vector3,
} from "three";
import type { Model } from "../night-room/model";
import { paint, randomSequence } from "../night-room/textures";
import { between, clockExit, clockTurn, mix, smooth } from "./timing";

const radius = 0.318;
const tau = 2 * Math.PI;
const radians = Math.PI / 180;

function enamel() {
  const edge = 1024;
  return paint(edge, edge, (ctx) => {
    const rng = randomSequence(98);
    const wash = ctx.createRadialGradient(395, 275, 110, 515, 520, 524);
    wash.addColorStop(0, "#fff3d9");
    wash.addColorStop(0.73, "#efe0c4");
    wash.addColorStop(1, "#c9b092");
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, edge, edge);
    const pixels = ctx.getImageData(0, 0, edge, edge);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const n = (rng() - 0.5) * (rng() < 0.016 ? 43 : 7);
      for (let channel = 0; channel < 3; channel++) pixels.data[i + channel] += n;
    }
    ctx.putImageData(pixels, 0, 0);
    ctx.translate(512, 512);
    ctx.strokeStyle = "#3d3128";
    for (const [r, width] of [[447, 2.4], [420, 1.8], [339, 0.85]]) {
      ctx.beginPath();
      ctx.lineWidth = width;
      ctx.arc(0, 0, r, 0, tau);
      ctx.stroke();
    }
    for (let i = 0; i < 60; i++) {
      ctx.save();
      ctx.rotate(i * tau / 60);
      ctx.lineWidth = i % 5 === 0 ? 5.5 : 2.15;
      ctx.beginPath();
      ctx.moveTo(0, -444);
      ctx.lineTo(0, i % 5 === 0 ? -395 : -422);
      ctx.stroke();
      ctx.restore();
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '126px "Times New Roman", serif';
    ctx.fillStyle = "#302720";
    for (const [label, x, y] of [
      ["12", 0, -281], ["3", 283, 3], ["6", 0, 292], ["9", -285, 3],
    ] as const) ctx.fillText(label, x, y);
    // Blind-stamped lozenge below the numeral, with a thin printed rule.
    ctx.strokeStyle = "#88745b";
    ctx.lineWidth = 2.25;
    ctx.beginPath();
    ctx.moveTo(-71, -137);
    ctx.lineTo(-13, -137);
    ctx.lineTo(0, -146);
    ctx.lineTo(13, -137);
    ctx.lineTo(71, -137);
    ctx.moveTo(-13, -137);
    ctx.lineTo(0, -128);
    ctx.lineTo(13, -137);
    ctx.stroke();
  });
}

export function brushedBrass() {
  return paint(512, 256, (ctx) => {
    const rng = randomSequence(963);
    const marks = ctx.createImageData(512, 256);
    for (let y = 0; y < 256; y++) {
      const streak = (rng() - 0.5) * 33;
      for (let x = 0; x < 512; x++) {
        const n = (rng() - 0.5) * 19 + streak * (0.57 + 0.43 * Math.sin(x / 59 + y * 0.19));
        const patina = Math.max(0, Math.sin(x / 38 + y / 14) + Math.cos(y / 16 - x / 74) - 0.87) * 27;
        const i = (512 * y + x) * 4;
        marks.data.set([232 + n - patina, 206 + n - patina * 0.8, 163 + n - patina * 0.57, 255], i);
      }
    }
    ctx.putImageData(marks, 0, 0);
    for (let i = 0; i < 420; i++) {
      const x = rng() * 512;
      const y = rng() * 256;
      ctx.strokeStyle = i % 3 ? "#39251b25" : "#fff2d44d";
      ctx.lineWidth = 0.32 + rng() * 0.68;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 2 + rng() * 38, y + (rng() - 0.5) * 3.2);
      ctx.stroke();
    }
  });
}

function lathe(profile: [number, number][], segments = 96) {
  return new LatheGeometry(profile.map(([r, z]) => new Vector2(r, z)), segments);
}

function crownProfile() {
  return lathe([[0, -0.017], [0.028, -0.017], [0.038, -0.010], [0.039, 0.011],
    [0.035, 0.019], [0.027, 0.022], [0.014, 0.025], [0, 0.025]], 52);
}

function handShape(length: number, width: number, tail: number) {
  const shape = new Shape();
  shape.moveTo(0, length);
  shape.lineTo(-width * 0.48, length * 0.75);
  shape.quadraticCurveTo(-width, length * 0.65, -width * 0.63, length * 0.32);
  shape.lineTo(-width * 0.59, 0.014);
  shape.lineTo(-width * 0.66, -tail * 0.65);
  shape.quadraticCurveTo(0, -tail * 1.35, width * 0.66, -tail * 0.65);
  shape.lineTo(width * 0.59, 0.014);
  shape.lineTo(width * 0.63, length * 0.32);
  shape.quadraticCurveTo(width, length * 0.65, width * 0.48, length * 0.75);
  shape.closePath();
  return new ExtrudeGeometry(shape, {
    depth: 0.0017, bevelSize: width * 0.115, bevelThickness: 0.0008,
    bevelSegments: 1, steps: 1, curveSegments: 5,
  });
}

function crystal(model: Model, face: Group) {
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { warmth: { value: 0 }, dark: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 plane;
      varying vec3 ray;
      varying vec3 facing;
      void main() {
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        plane = vec2(position.x, -position.z);
        ray = normalize(-view.xyz);
        facing = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float warmth;
      uniform float dark;
      varying vec2 plane;
      varying vec3 ray;
      varying vec3 facing;

      float pane(vec2 p, vec2 corner, vec2 span) {
        vec2 edge = abs(p - corner) - span;
        return 1.0 - smoothstep(-0.006, 0.014, max(edge.x, edge.y));
      }

      void main() {
        float grazing = pow(1.0 - max(0.0, dot(normalize(ray), normalize(facing))), 2.4);
        vec2 r = plane + vec2(ray.x * .09, ray.y * .14);
        vec2 p = mat2(.83, -.56, .56, .83) * r;
        p.y += p.x * p.x * 1.1;
        float window = pane(p, vec2(-.15, .120), vec2(.080, .075))
          + pane(p, vec2(.025, .120), vec2(.080, .075))
          + pane(p, vec2(-.15, .277), vec2(.080, .068))
          + pane(p, vec2(.025, .277), vec2(.080, .068));
        float lamp = exp(-22.0 * length((p - vec2(-.137, .20)) * vec2(.70, 1.4)));
        float shine = .013 + grazing * .25 + mix(window * .105, lamp * .22, dark);
        vec3 tint = mix(vec3(.92, .95, 1.0), vec3(1.0, .82, .67), warmth * .56 + dark * .27);
        gl_FragColor = vec4(tint, shine);
      }
    `,
  });
  model.materials.add(material);
  const lens = model.mesh(lathe([[0.279, 0.030], [0.268, 0.036], [0.244, 0.043],
    [0.195, 0.050], [0.105, 0.055], [0, 0.057]]), material, [0, 0, 0], face, false, false);
  lens.rotation.x = Math.PI / 2;
  lens.renderOrder = 4;
  return material.uniforms;
}

export function createWatch(model: Model) {
  const face = new Group();
  model.moving.add(face);
  const metal = model.texture(brushedBrass());
  const brass = model.matte("#bc9a69", { map: metal, roughness: 0.49, metalness: 0.60, bumpMap: metal, bumpScale: 0.0007 });
  const rim = model.matte("#e2bd88", { map: metal, roughness: 0.43, metalness: 0.66 });
  const seam = model.matte("#473226", { roughness: 0.65, metalness: 0.38 });
  const steel = model.matte("#263845", { roughness: 0.34, metalness: 0.57 });
  const bluedEdge = model.matte("#4f697b", { roughness: 0.4, metalness: 0.54 });
  const secondSteel = model.matte("#665247", { roughness: 0.45, metalness: 0.50 });
  const dial = model.matte("#fff8e7", { map: model.texture(enamel()), roughness: 0.68 });
  const body = model.mesh(lathe([
    [0, -0.056], [0.238, -0.056], [0.280, -0.050], [0.306, -0.038],
    [radius, -0.020], [radius, 0.002], [0.314, 0.018], [0.307, 0.027],
    [0.293, 0.034], [0.282, 0.031], [0.276, 0.020],
  ]), brass, [0, 0, 0], face);
  body.rotation.x = Math.PI / 2;
  // The turning axis of a lathe becomes the optical axis of the watch.
  for (const [r, z, thickness, material] of [
    [0.316, -0.015, 0.0022, seam],
    [0.309, 0.021, 0.0035, rim],
    [0.282, 0.031, 0.0043, rim],
    [0.276, 0.016, 0.0018, seam],
  ] as const) {
    model.mesh(new TorusGeometry(r, thickness, 8, 96), material, [0, 0, z], face, false);
  }
  // Only the disk remains visible around the beveled edge.
  const dialDisk = lathe([[0.279, 0], [0, 0]], 96);
  dialDisk.rotateX(Math.PI / 2);
  const uv = dialDisk.getAttribute("uv");
  const pos = dialDisk.getAttribute("position");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / 0.558 + 0.5, pos.getY(i) / 0.558 + 0.5);
  dialDisk.computeVertexNormals();
  model.mesh(dialDisk, dial, [0, 0, 0.010], face, false, true);

  model.cylinder([0, 0.327, -0.006], 0.013, 0.017, 0.034, seam, face);
  model.mesh(crownProfile(), rim, [0, 0.356, -0.006], face);
  const grooves = new InstancedMesh(model.sphere, brass, 24);
  grooves.castShadow = true;
  const dummy = new Object3D();
  for (let i = 0; i < grooves.count; i++) {
    const a = i * tau / grooves.count;
    dummy.position.set(0.038 * Math.cos(a), 0.354, -0.006 + 0.038 * Math.sin(a));
    dummy.scale.set(0.0027, 0.013, 0.0027);
    dummy.updateMatrix();
    grooves.setMatrixAt(i, dummy.matrix);
  }
  face.add(grooves);
  const bow = model.mesh(new TorusGeometry(0.045, 0.006, 9, 36), rim, [0, 0.402, -0.010], face);
  bow.scale.x = 1.13;
  bow.scale.y = 0.82;

  const hands = [
    model.mesh(handShape(0.139, 0.0124, 0.027), steel, [0, 0, 0.023], face),
    model.mesh(handShape(0.213, 0.0090, 0.040), bluedEdge, [0, 0, 0.032], face),
    model.mesh(handShape(0.239, 0.0019, 0.048), secondSteel, [0, 0, 0.041], face),
  ];
  const pin = model.cylinder([0, 0, 0.043], 0.011, 0.013, 0.008, rim, face);
  pin.rotation.x = Math.PI / 2;
  const glass = crystal(model, face);

  const linkGeometry = new TorusGeometry(1, 0.205, 7, 16);
  model.geometry.add(linkGeometry);
  const links = new InstancedMesh(linkGeometry, brass, 43);
  links.instanceMatrix.setUsage(DynamicDrawUsage);
  links.frustumCulled = false;
  links.castShadow = true;
  links.receiveShadow = true;
  model.moving.add(links);
  const p = new Vector3();
  const link = new Object3D();
  const bowTop = new Vector3(0, 0.435, -0.008);

  function pose(time: number, travel: number, dark: boolean, portrait: boolean) {
    const appear = smooth(time, 0.12, 0.77);
    const drop = (1 - appear) ** 1.75;
    const tap = 0.014 * Math.sin(Math.PI * between(time, 0.73, 0.82));
    const tuck = smooth(time, clockExit, clockExit + 0.24);
    const tilt = mix(-1.23, -1.53, tuck);
    const elevation = radius * Math.cos(tilt) + 0.054 * -Math.sin(tilt);
    const run = travel * (portrait ? 1.77 : 2.63);
    face.visible = links.visible = time > 0.09 && travel < 0.96;
    if (!face.visible) return null;
    face.rotation.set(tilt + drop * 0.10 + tap * 3, 0, mix(-0.19, -0.11, appear) - 0.18 * tuck, "XYZ");
    face.position.set((portrait ? -0.045 : 0.005) - run + 0.027 * drop, elevation + 1.22 * drop + tap, 0.10 - 0.94 * drop);
    const turn = between(time, clockTurn, clockExit);
    const minutes = 2 * 60 + 50 + 180 * turn;
    hands[0].rotation.z = -minutes * 0.5 * radians;
    hands[1].rotation.z = -minutes * 6 * radians;
    // The seconds hand retains the six turns of the original scroll beat.
    hands[2].rotation.z = -2160 * turn * radians;
    glass.warmth.value = turn;
    glass.dark.value = Number(dark);
    face.updateMatrix();
    p.copy(bowTop).applyMatrix4(face.matrix);
    const pitch = 0.0215;
    for (let i = 0; i < links.count; i++) {
      const s = i / (links.count - 1);
      // Equal arc steps keep links meshed as the slack straightens behind the case.
      const rest = portrait ? -0.32 + 5.21 * smooth(s, 0.045, 0.92)
        : 0.26 + 1.05 * Math.sin(s * 2.65) - 2.39 * smooth(s, 0.38, 0.91);
      const angle = mix(rest, 0.14 + 0.32 * Math.sin(s * 4), smooth(run, 0.01 + s * 0.42, 0.62 + s * 1.16));
      const zFall = 0.35 * drop * s;
      p.x += Math.cos(angle) * pitch;
      p.z += Math.sin(angle) * pitch + zFall * pitch;
      const height = mix(p.y, 0.009 + (i % 2) * 0.0055, smooth(s, 0, 0.29 + drop * 0.34));
      link.rotation.set(-Math.PI / 2 + (i % 2 ? 1.13 : 0.19), 0, -angle, "YXZ");
      link.position.set(p.x, height, p.z);
      link.scale.set(0.0148, 0.0094, 0.010);
      link.updateMatrix();
      links.setMatrixAt(i, link.matrix);
    }
    links.instanceMatrix.needsUpdate = true;
    return drop * 1.22;
  }

  return { pose, center: face.position };
}
