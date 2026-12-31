import {
  DoubleSide, Group, MeshStandardMaterial, PlaneGeometry, ShaderChunk, Vector3, Vector4,
  type Texture,
} from "three";
import { desk } from "../night-room/camera.js";
import type { Model } from "../night-room/model";
import { fiberTexture, paint, randomSequence, woodTexture } from "../night-room/textures";
import { addDeskObjects } from "./desk-objects";
import { addDeskLamp } from "./lamp";

function foliageTexture() {
  return paint(512, 512, (ctx) => {
    const rng = randomSequence(3491);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = "#808080";
    ctx.lineCap = "round";
    for (let stem = 0; stem < 8; stem++) {
      const originX = 76 + (rng() - 0.33) * 270;
      const originY = 106 + rng() * 332;
      const side = rng() - 0.32;
      const length = 102 + rng() * 180;
      const bend = (rng() - 0.45) * 78;
      ctx.strokeStyle = `rgba(0,0,0,${0.30 + rng() * 0.34})`;
      ctx.lineWidth = 1.3 + rng() * 3.1;
      ctx.beginPath();
      ctx.moveTo(originX, originY);
      ctx.quadraticCurveTo(originX + length * 0.44, originY + bend, originX + length, originY + side * length);
      ctx.stroke();
      for (let j = 0; j < 13; j++) {
        const t = 0.12 + j / 14;
        const sign = j % 2 ? -1 : 1;
        const r = 5 + rng() * 14;
        const angle = side + sign * (0.5 + rng() * 0.7);
        ctx.save();
        ctx.translate(originX + length * t, originY + side * length * t ** 2 + 2 * bend * t * (1 - t));
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(r * 0.41, -r * 0.49, r * 1.0, -r * 0.47, r * 1.65, 0);
        ctx.bezierCurveTo(r * 1.1, r * 0.42, r * 0.4, r * 0.57, 0, 0);
        ctx.fillStyle = `rgba(0,0,0,${0.30 + rng() * 0.42})`;
        ctx.fill();
        ctx.restore();
      }
    }
  });
}

export interface DeskLightProjection {
  leaves: { value: Texture };
  direction: { value: Vector3 };
  turn: { value: number };
  night: { value: number };
  dusk: { value: number };
  raisedWatch: { value: Vector4 };
}

function windowProjection(material: MeshStandardMaterial, light: DeskLightProjection) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, light);
    shader.vertexShader = shader.vertexShader.replace("#include <common>",
      "#include <common>\nvarying vec3 clockWorld;").replace("#include <worldpos_vertex>",
      "#include <worldpos_vertex>\nclockWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", /* glsl */ `
      #include <common>
      uniform sampler2D leaves;
      uniform vec3 direction;
      uniform float turn;
      uniform float night;
      uniform float dusk;
      uniform vec4 raisedWatch;
      varying vec3 clockWorld;

      float windowLight(vec3 p) {
        // Project onto the plane of the window, using the same angle as the lamp/sun.
        float travel = (-1.46 - p.z) / direction.z;
        vec2 frame = p.xy + direction.xy * travel;
        frame.x += mix(.93, 3.99, turn);
        frame.y += mix(.10, .14, turn);
        float soft = .023 + turn * .025;
        float edge = min(min(frame.x + 1.10, 1.10 - frame.x), min(frame.y - .23, 2.06 - frame.y));
        float cased = smoothstep(-soft * 1.6, soft * 1.6, edge);
        float sash = smoothstep(.016 - soft, .043 + soft, abs(frame.x + .23))
          * smoothstep(.012 - soft, .037 + soft, abs(frame.y - .81));
        vec2 branch = vec2((frame.x + 1.00) * .46, (frame.y - .12) * .67);
        float shade = texture2D(leaves, branch, 2.7 + turn * .8).r;
        float sun = .31 + .69 * cased * sash * shade;
        float lamp = .32 + .68 * exp(-1.18 * dot(p.xz + vec2(.43, .41), p.xz + vec2(.43, .41)));
        return mix(sun, lamp, night);
      }
    `).replace("#include <lights_fragment_begin>", /* glsl */ `
      float watchPenumbra = 0.0;
      float watchShadowCut = 0.0;
      if (raisedWatch.w > 0.0) {
        vec2 offset = (clockWorld.xz - raisedWatch.xy) / raisedWatch.z;
        float distanceToCenter = dot(offset, offset);
        watchShadowCut = raisedWatch.w * (1.0 - smoothstep(0.52, 1.05, distanceToCenter));
        watchPenumbra = raisedWatch.w * exp(-2.8 * distanceToCenter);
      }
      ${ShaderChunk.lights_fragment_begin.replace(
        "directionalLightShadow.shadowIntensity,",
        "(directionalLightShadow.shadowIntensity * (1.0 - watchShadowCut)),",
      ).replace(
        "directionalLightShadow.shadowRadius,",
        "(directionalLightShadow.shadowRadius + 4.0 * watchShadowCut),",
      )}
    `).replace("#include <lights_fragment_end>", /* glsl */ `
      #include <lights_fragment_end>
      float projection = mix(1.0, windowLight(clockWorld), dusk) * (1.0 - 0.13 * watchPenumbra);
      reflectedLight.directDiffuse *= projection;
      reflectedLight.directSpecular *= projection;
    `);
  };
  material.customProgramCacheKey = () => "clock-window-projection";
}

export async function createClockRoom(model: Model, slice: () => Promise<void>) {
  const wood = model.texture(woodTexture(false));
  const walnut = model.matte("#bd9b81", { map: wood, roughness: 0.73, bumpMap: wood, bumpScale: 0.0018 });
  const projection: DeskLightProjection = {
    leaves: { value: model.texture(foliageTexture()) },
    direction: { value: new Vector3() },
    turn: { value: 0 },
    night: { value: 0 },
    dusk: { value: 0 },
    raisedWatch: { value: new Vector4(0, 0, 1, 0) },
  };
  windowProjection(walnut, projection);
  const fixed = new Group();
  model.fixed.add(fixed);
  model.box([0, -0.086, 0], [desk.width, 0.172, desk.depth], walnut, 0.075, fixed, false);
  const floor = model.matte("#573c31", { map: model.texture(woodTexture(true)) });
  const floorExtends = model.box([0, -1.192, 0], [10, 0.09, 12], floor, 0, model.fixed, false);
  const rug = model.matte("#8d6258", { map: model.texture(fiberTexture("linen")), roughness: 1 });
  model.box([-0.15, -1.131, 0.04], [4.42, 0.031, 3.28], rug, 0.012, model.fixed, false);
  const { linen, drape } = addDeskObjects(model);
  model.batch();
  await slice();
  const plaster = model.texture(fiberTexture("plaster"));
  const wall = model.matte("#8d6a60", { map: plaster, roughness: 0.96, emissiveMap: plaster, emissiveIntensity: 0.075 });
  const trim = model.matte("#72432d", { map: wood, roughness: 0.66, emissiveMap: wood, emissiveIntensity: 0.26 });
  const sill = model.matte("#9c6c50", { map: wood, roughness: 0.70, emissiveMap: wood, emissiveIntensity: 0.53 });
  const frame = -1.47;
  const window = new Group();
  model.fixed.add(window);
  // The letter's overhead floor extends behind the desk. For the window shot
  // use only the indoor portion, keeping the original board UV scale.
  const depth = 6 - (frame - .10);
  const indoorFloor = model.box([0, -1.192, 6 - depth / 2], [10, 0.09, depth], floor, 0, window, false);
  const floorUV = indoorFloor.geometry.attributes.uv;
  const floorNormal = indoorFloor.geometry.attributes.normal;
  for (let i = 0; i < floorUV.count; i++) {
    if (floorNormal.getY(i) > .5) floorUV.setY(i, floorUV.getY(i) * depth / 12);
  }
  model.box([0, -0.43, frame], [10, 2.03, 0.17], wall, 0, window, false);
  model.box([0, 3.30, frame], [10, 1.10, 0.17], wall, 0, window, false);
  for (const side of [-1, 1]) {
    model.box([side * 3.00, 1.65, frame], [3.66, 2.22, 0.17], wall, 0, window, false);
    model.box([side * 1.16, 1.66, frame + 0.06], [0.118, 2.19, 0.19], trim, 0.010, window, false);
  }
  model.box([0, 0.585, frame + 0.13], [2.61, 0.116, 0.41], sill, 0.018, window, false);
  model.box([0, 0.525, frame + 0.069], [2.52, 0.060, 0.24], trim, 0.008, window, false);
  model.box([0, 2.74, frame + 0.08], [2.47, 0.108, 0.22], trim, 0.009, window, false);
  model.box([-0.56, 1.65, frame + 0.075], [0.046, 2.09, 0.105], trim, 0.007, window, false);
  model.box([0, 1.146, frame + 0.079], [2.29, 0.058, 0.106], sill, 0.008, window, false);
  const weave = model.texture(fiberTexture("linen"));
  const curtain = model.matte("#704e4c", {
    map: weave, bumpMap: weave, bumpScale: .007, side: DoubleSide,
    emissiveMap: weave, emissiveIntensity: 0.15,
  });
  const sheer = new PlaneGeometry(.52, 2.14, 36, 12);
  const points = sheer.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i), y = points.getY(i);
    const fold = 0.022 * Math.sin(x * 98 + y * 2.8) + 0.011 * Math.cos(x * 53 - y * 1.5);
    const tuck = 0.12 * Math.exp(-((y + .1) * (y + .1)) / .21);
    points.setXYZ(i, x + (.12 - tuck) * (x + .26), y + fold * (1 - Math.abs(y) * .8), fold);
  }
  sheer.computeVertexNormals();
  model.mesh(sheer, curtain, [-0.85, 1.67, frame + 0.168], window, false);
  const lamp = addDeskLamp(model);
  return { lamp, linen, drape, projection, walnut, window, floorExtends, windowMaterials: [wall, trim, sill, curtain] };
}
