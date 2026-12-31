import {
  BufferGeometry, Color, DirectionalLight, Float32BufferAttribute, HemisphereLight,
  PerspectiveCamera, PointLight, Points, ShaderMaterial, SpotLight, Vector3,
} from "three";
import type { Model } from "../night-room/model";
import { randomSequence } from "../night-room/textures";
import { createClockRoom } from "./room";
import { createWatch } from "./watch";
import { between, clockDuration, clockExit, clockTurn, letterAirEnd, mix, smooth, type ClockShot } from "./timing";

function addDust(model: Model) {
  const random = randomSequence(137);
  const positions = Array.from({ length: 31 }, () => [
    mix(-1.26, 0.52, random()), mix(0.12, 0.77, random()), mix(-0.89, 0.53, random()),
  ]).flat();
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { clock: { value: 0 }, glow: { value: 0.25 } },
    vertexShader: /* glsl */ `
      uniform float clock;
      varying float shade;
      void main() {
        vec3 p = position + vec3(.019 * clock, .017 * sin(clock + position.x * 12.0), 0.012 * clock);
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (1.25 + fract(position.y * 81.5) * 2.2) / max(1.0, length(view.xyz) * .59);
        shade = sin(p.z * 13.0 + .8) * .22 + .43;
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float glow;
      varying float shade;
      void main() {
        float spot = 1.0 - smoothstep(0.09, 0.47, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(.97, .87, .67, spot * glow * shade);
      }
    `,
  });
  const dust = new Points(geometry, material);
  model.geometry.add(geometry);
  model.materials.add(material);
  model.moving.add(dust);
  return { dust, material };
}

export async function createClockScene(
  model: Model, camera: PerspectiveCamera, slice: () => Promise<void>,
) {
  const room = await createClockRoom(model, slice);
  await slice();
  const watch = createWatch(model);
  const { dust, material: dustMaterial } = addDust(model);
  const ambient = new HemisphereLight("#d9c4be", "#93614a", 1);
  const key = new DirectionalLight("#ffe0ae", 2.4);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -1.7, right: 1.7, top: 1.35, bottom: -1.35, near: 0.5, far: 11 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 1.55;
  key.shadow.bias = -0.00012;
  key.shadow.normalBias = 0.0015;
  const lampSpill = new PointLight("#ffbe81", 0, 2.8, 2);
  const windowSpill = new PointLight("#a5b3cb", 1.4, 3.1, 2);
  windowSpill.position.set(0.57, 1.51, -1.60);
  const letterLamp = new SpotLight("#ffd0aa", 0, 6, 0.63, 0.94, 1.6);
  letterLamp.position.set(-0.76, 1.31, -0.82);
  letterLamp.target.position.set(0.27, 0, 0.18);
  const letterBounce = new SpotLight("#ffc181", 0, 7.5, 0.69, 0.89, 1.64);
  letterBounce.position.set(-0.95, 1.45, -0.68);
  letterBounce.target.position.set(0.06, 0, 0.09);
  const day = new Color("#ffe4b7");
  const amber = new Color("#ffb384");
  const lamp = new Color("#ffc28a");
  const evening = new Color("#a6afc1");
  const ground = new Color("#63564f");
  const scatter = new Color("#dfbeb2");
  const walnut = new Color("#936447");
  const dayOak = new Color("#ba9d87");
  const nightOak = new Color("#a5948a");
  const letterOak = new Color("#b99b86");
  const letterMoon = new Color("#a3bcea");
  const letterSun = new Color("#ffc181");
  const letterDayFill = new Color("#fff1df");
  const letterNightFill = new Color("#b9c2df");
  const letterGround = new Color("#755448");
  const windowAfterglow = new Color("#ffccab");
  const windowBlueHour = new Color("#9eb3d6");
  const letterLight = new Vector3();
  const letterCamera = new Vector3();
  const letterLook = new Vector3(0.16, -2.11, -0.23);
  const target = new Vector3();
  let projectionSpan = 0;

  function pose(shot: ClockShot) {
    const t = clockDuration * shot.progress;
    const tSun = between(t, clockTurn, clockExit);
    const pan = smooth(t, clockExit + 0.03, clockExit + 0.76);
    const push = smooth(t, clockExit + 0.09, clockExit + 0.96);
    const travel = smooth(t, clockExit, clockExit + 0.72);
    const approach = smooth(t, 0.03, clockTurn);
    const cameraApproach = approach * smooth(t, letterAirEnd, 0.48);
    const afternoon = smooth(t, 0.015, clockTurn * 0.94);
    const aspect = shot.width / shot.height;
    const portrait = aspect < 0.8;
    camera.aspect = aspect;
    camera.fov = mix(mix(37, portrait ? 36.6 : 40, cameraApproach), 43, pan);
    const startY = (portrait ? 3.00 : 2.12) - 0.12 * cameraApproach;
    const startZ = portrait ? 0.36 + 0.08 * cameraApproach : 0.41 + 0.17 * cameraApproach;
    // Exact letter-exit camera in desk-local space, including the physical
    // table edge and rug when the viewport is tall.
    const letterDistance = Math.max(aspect < 0.85 ? 2.13 : 2.11, 1.21 / (0.666 * aspect));
    letterCamera.set(0.004, 0.006 + letterDistance, 0.415);
    letterLook.set(0.16, -letterDistance, -0.23).normalize();
    const jamb = portrait ? smooth(t, clockExit + .21, clockExit + .40)
      * (1 - smooth(t, clockExit + .43, clockExit + .67)) : 0;
    camera.position.set(
      mix(portrait ? 0.01 : -0.07, 0.24, push) - .52 * jamb,
      mix(startY, 1.68, push),
      mix(startZ, -1.79, push),
    ).lerp(letterCamera, 1 - cameraApproach);
    const pitch = mix(Math.atan2(-startY, startZ - 0.028), 0.118, pan);
    target.set(
      mix(portrait ? -0.022 : 0.028, 0.04, pan), Math.sin(pitch), -Math.cos(pitch),
    ).lerp(letterLook, 1 - cameraApproach).add(camera.position);
    camera.up.set(0, cameraApproach, cameraApproach - 1);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();

    key.target.position.set(-0.15 * afternoon, 0, 0);
    key.position.set(
      shot.dark ? mix(-2.8, -3.8, tSun) : mix(-3.50, -4.20, tSun),
      shot.dark ? mix(3.05, 1.13, tSun) : mix(3.45, 1.35, tSun),
      shot.dark ? mix(-2.65, -1.10, tSun) : mix(-3.55, -1.40, tSun),
    ).lerp(letterLight.set(shot.dark ? -1.52 : -4.45, shot.dark ? 2.81 : 1.60, -2.77), 1 - afternoon);
    key.color.copy(shot.dark ? lamp : day).lerp(shot.dark ? lamp : amber, tSun)
      .lerp(shot.dark ? letterMoon : letterSun, 1 - afternoon);
    key.intensity = shot.dark ? mix(0.96, mix(1.86, 1.68, tSun), afternoon)
      : mix(1.62, mix(3.28, 3.03, tSun), afternoon);
    const span = mix(1.44, 1.70, afternoon);
    if (span !== projectionSpan) {
      projectionSpan = span;
      const rise = mix(1.33, 1.35, afternoon);
      Object.assign(key.shadow.camera, { left: -span, right: span, top: rise, bottom: -rise });
      key.shadow.camera.updateProjectionMatrix();
    }
    key.shadow.radius = mix(2.6, 1.55, afternoon);
    key.shadow.bias = mix(-0.00018, -0.00012, afternoon);
    key.shadow.normalBias = mix(0.002, 0.0015, afternoon);
    ambient.color.copy(shot.dark ? evening : scatter).lerp(shot.dark ? letterNightFill : letterDayFill, 1 - afternoon);
    ambient.groundColor.copy(shot.dark ? ground : walnut).lerp(letterGround, 1 - afternoon);
    ambient.intensity = shot.dark ? mix(0.49, 0.98, afternoon) : mix(0.67, 1.06, afternoon);
    room.lamp.position.set(portrait ? -0.57 : -1.12, 0, -0.75);
    room.lamp.visible = shot.dark && approach > 0.7;
    lampSpill.position.copy(room.lamp.position).add(letterLight.set(0, 0.94, 0));
    lampSpill.intensity = shot.dark ? 5.6 * afternoon : 0;
    letterLamp.intensity = shot.dark ? 5.5 * (1 - afternoon) : 0;
    letterBounce.intensity = shot.dark ? 0 : 6.5 * (1 - afternoon);
    windowSpill.intensity = (shot.dark ? 1.78 : 0.60) * afternoon;
    room.walnut.color.copy(letterOak).lerp(shot.dark ? nightOak : dayOak, afternoon);
    room.walnut.bumpScale = mix(0.022, 0.0018, afternoon);
    room.walnut.roughness = mix(0.68, 0.73, afternoon);
    room.linen.color.set(shot.dark ? "#d9b58e" : "#c9b69f");
    room.linen.emissive.set(shot.dark ? "#836244" : "#000000");
    room.linen.emissiveIntensity = shot.dark ? .13 : 0;
    room.linen.bumpScale = mix(.018, .006, smooth(t, letterAirEnd, .47));
    if (room.drape.morphTargetInfluences) {
      room.drape.morphTargetInfluences[0] = smooth(t, letterAirEnd, .47);
    }
    const projector = room.projection;
    projector.turn.value = tSun;
    projector.night.value = Number(shot.dark);
    projector.dusk.value = afternoon;
    projector.direction.value.copy(key.position).sub(key.target.position).normalize();
    room.window.visible = push > 0;
    room.floorExtends.visible = !room.window.visible;
    if (room.window.visible) {
      for (const material of room.windowMaterials) {
        material.emissive.copy(shot.dark ? windowBlueHour : windowAfterglow);
      }
    }
    const gap = watch.pose(t, travel, shot.dark, portrait);
    if (gap === null || gap <= .015) {
      projector.raisedWatch.value.w = 0;
    } else {
      const { direction, raisedWatch } = projector;
      const distance = watch.center.y / direction.value.y;
      raisedWatch.value.set(
        watch.center.x - direction.value.x * distance,
        watch.center.z - direction.value.z * distance,
        .56 + .39 * gap,
        smooth(gap, .015, .29),
      );
    }
    dust.visible = pan < 0.95;
    dustMaterial.uniforms.clock.value = t;
    dustMaterial.uniforms.glow.value = mix((shot.dark ? 0.16 : 0.30) * afternoon, 0, pan);
    return mix(1.04, 1.09, afternoon);
  }

  return {
    lights: [ambient, key, key.target, lampSpill, windowSpill, letterLamp, letterLamp.target, letterBounce, letterBounce.target],
    key,
    pose,
    dispose() { key.shadow.dispose(); },
  };
}
