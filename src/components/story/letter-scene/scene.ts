import {
  ACESFilmicToneMapping, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial,
  PCFShadowMap, PerspectiveCamera, Scene, SpotLight, Vector3, WebGLRenderer,
} from "three";
import { desk } from "../night-room/camera.js";
import type { Model } from "../night-room/model";
import { fiberTexture, woodTexture } from "../night-room/textures";
import { addDeskObjects, createEnvelope, sheetDepth, sheetWidth } from "./props";
import type { PaperCorners, ScreenPoint } from "./projection";
import { between, exitStart, handoff, mix } from "./timing";

export type Shot = {
  progress: number;
  width: number;
  height: number;
  dpr: number;
  dark: boolean;
};

export function createLetterScene(model: Model, camera: PerspectiveCamera, stamp: ImageBitmap | null, arriving = false) {
  model.fixed.position.set(desk.x, desk.top, desk.z);
  model.moving.position.copy(model.fixed.position);
  const grain = model.texture(woodTexture(false));
  const walnut = model.matte("#b99b86", { map: grain, bumpMap: grain, bumpScale: 0.022, roughness: 0.68 });
  model.box([0, -0.086, 0], [desk.width, 0.172, desk.depth], walnut, 0.075, model.fixed, false);
  const floor = model.matte("#573c31", { map: model.texture(woodTexture(true)) });
  model.box([0, -1.192, 0], [10, 0.09, 12], floor, 0, model.fixed, false);
  const rug = model.matte("#8d6258", { map: model.texture(fiberTexture("linen")), roughness: 1 });
  model.box([-0.15, -1.131, 0.04], [4.42, 0.031, 3.28], rug, 0.012, model.fixed, false);
  const { linen } = addDeskObjects(model);
  // Batch in desk-local space. The night-room helper bakes world matrices.
  const deskPosition = model.fixed.position.clone();
  model.fixed.position.set(0, 0, 0);
  model.batch();
  model.fixed.position.copy(deskPosition);
  const envelope = createEnvelope(model, stamp);
  const fill = new HemisphereLight("#fff0de", "#755448", 0.94);
  const key = new DirectionalLight("#ffe1b5", 2.35);
  key.castShadow = true;
  key.shadow.camera.left = -1.44;
  key.shadow.camera.right = 1.44;
  key.shadow.camera.top = 1.33;
  key.shadow.camera.bottom = -1.33;
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 10;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.002;
  key.shadow.bias = -0.00018;
  key.shadow.radius = 2.6;
  const lamp = new SpotLight("#ffd0aa", 4.9, 6, 0.63, 0.94, 1.6);
  lamp.position.set(desk.x - 0.76, desk.top + 1.31, desk.z - 0.82);
  lamp.target.position.set(desk.x + 0.27, desk.top, desk.z + 0.18);
  const sunBounce = new SpotLight("#ffe5bc", 4.4, 7.5, 0.69, 0.89, 1.64);
  sunBounce.position.set(desk.x - 0.95, desk.top + 1.45, desk.z - 0.68);
  sunBounce.target.position.set(desk.x + 0.06, desk.top, desk.z + 0.09);
  const lights = [fill, key, key.target, lamp, lamp.target, sunBounce, sunBounce.target];
  const day = new Color("#ffe2bd");
  const late = new Color("#ffc181");
  const moon = new Color("#a3bcea");
  const daySky = new Color("#fff1df");
  const nightSky = new Color("#b9c2df");
  const target = new Vector3();
  const sheetCenter = new Vector3();
  const projected = new Vector3();
  const corners = [
    [-sheetWidth / 2, -sheetDepth / 2], [sheetWidth / 2, -sheetDepth / 2],
    [sheetWidth / 2, sheetDepth / 2], [-sheetWidth / 2, sheetDepth / 2],
  ] as const;

  function pose({ progress, width, height, dark }: Shot) {
    const aspect = width / height;
    const portrait = aspect < 0.85;
    const exit = between(progress, exitStart, 1);
    const deskProgress = progress >= handoff ? 0 : progress;
    model.moving.visible = progress < handoff;
    const { sheet, approach, exposure, obscured } = envelope.pose(deskProgress, aspect, dark);
    if (arriving) {
      const arrival = between(deskProgress, 0, .032);
      model.moving.position.set(desk.x - 3.2 * (1 - arrival), desk.top + .028 * Math.sin(arrival * Math.PI), desk.z);
    }
    const travel = between(deskProgress, 0.13, 0.252);
    // The final top-down camera makes all four paper corners land on the
    // viewport simultaneously. CSS can then drop the matrix without a cut.
    camera.fov = 37;
    camera.aspect = aspect;
    camera.up.set(0, 0, -1);
    const fittingDistance = Math.max(portrait ? 2.13 : 2.11, 1.21 / (0.666 * aspect));
    const finalDistance = (sheetDepth / 2) / Math.tan(camera.fov * Math.PI / 360) * 0.998;
    sheet.getWorldPosition(sheetCenter);
    target.set(desk.x + 0.014 + exit * 0.15, desk.top + 0.006, desk.z - 0.015 - travel * 0.13 + exit * 0.20);
    target.lerp(sheetCenter, approach);
    camera.position.copy(target).add(new Vector3(
      mix(-0.16, 0, approach), mix(fittingDistance, finalDistance, approach), mix(0.43 - exit * 0.20, 0, approach),
    ));
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    key.target.position.set(desk.x, desk.top, desk.z);
    key.position.set(desk.x - (dark ? 1.52 : 2.55 + 1.9 * exit),
      desk.top + (dark ? 2.81 : 2.43 - 0.83 * exit), desk.z - 2.77);
    key.color.copy(dark ? moon : day).lerp(dark ? moon : late, exit);
    key.intensity = dark ? 0.96 : 1.94 - 0.32 * exit;
    fill.color.copy(dark ? nightSky : daySky);
    fill.intensity = dark ? 0.49 : 0.67;
    lamp.intensity = dark ? 5.5 : 0;
    linen.color.set(dark ? "#d9b58e" : "#c9b69f");
    linen.emissive.set(dark ? "#836244" : "#000000");
    linen.emissiveIntensity = dark ? 0.13 : 0;
    sunBounce.intensity = dark ? 0 : 4.4 + 2.1 * exit;
    sunBounce.color.copy(day).lerp(late, exit);
    const points = corners.map(([x, z]): ScreenPoint => {
      sheet.localToWorld(projected.set(x, 0.0031, z)).project(camera);
      return [(projected.x + 1) * width / 2, (1 - projected.y) * height / 2];
    }) as unknown as PaperCorners;
    const pocketLip = obscured && deskProgress > 0 ? envelope.lip.map((point): ScreenPoint => {
      envelope.group.localToWorld(projected.copy(point)).project(camera);
      return [(projected.x + 1) * width / 2, (1 - projected.y) * height / 2];
    }) : null;
    return { points, exposure, approach, pocketLip };
  }
  return { lights, pose, setLogo: envelope.setLogo, dispose: () => key.shadow.dispose(), key };
}

export async function openLetterRenderer(
  canvas: OffscreenCanvas, model: Model, stamp: ImageBitmap | null, initial: Shot, onSupported: () => void,
) {
  const webGL2 = canvas.getContext("webgl2", { alpha: false, antialias: true, powerPreference: "high-performance" });
  if (!webGL2) throw new Error("WebGL 2 is unavailable");
  const context = webGL2;
  onSupported();
  const renderer = new WebGLRenderer({ canvas, context });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const stage = new Scene();
  stage.background = new Color("#37271f");
  const camera = new PerspectiveCamera(37, 1, 0.06, 20);
  const scene = createLetterScene(model, camera, stamp);
  stage.add(model.fixed, model.moving, ...scene.lights);
  let width = 0, height = 0, ratio = 0;

  function paint(shot: Shot, low: boolean) {
    const dpr = Math.min(shot.dpr, low ? 0.73 : shot.width < 600 ? 1.42 : 1.05);
    if (width !== shot.width || height !== shot.height || ratio !== dpr) {
      width = shot.width;
      height = shot.height;
      ratio = dpr;
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
    }
    if (low && scene.key.shadow.mapSize.width > 512) {
      scene.key.shadow.map?.dispose();
      scene.key.shadow.map = null;
      scene.key.shadow.mapSize.set(512, 512);
      // PCFShadowMap uses this second target if it was previously allocated.
      scene.key.shadow.mapPass?.dispose();
      scene.key.shadow.mapPass = null;
    }
    const projection = scene.pose(shot);
    renderer.shadowMap.needsUpdate = true;
    renderer.render(stage, camera);
    return { ...projection, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, ratio };
  }

  const yieldWork = (delay = 0) => new Promise((resolve) => setTimeout(resolve, delay));
  async function finishGpuSlice() {
    const fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) {
      await yieldWork();
      return;
    }
    context.flush();
    try {
      let status = context.clientWaitSync(fence, 0, 0);
      while (status === context.TIMEOUT_EXPIRED && !context.isContextLost()) {
        await yieldWork(4);
        status = context.clientWaitSync(fence, 0, 0);
      }
      if (status === context.WAIT_FAILED || context.isContextLost()) throw new Error("Letter warm-up failed");
    } finally {
      context.deleteSync(fence);
    }
  }

  // Upload and exercise each program in a small viewport while the poster is showing.
  for (const texture of model.textures) {
    await yieldWork();
    renderer.initTexture(texture);
  }
  await finishGpuSlice();
  const warmCamera = new PerspectiveCamera(37, 1, 0.06, 20);
  warmCamera.position.z = 3;
  warmCamera.layers.set(1);
  const samples = new Group();
  stage.add(samples);
  for (const light of scene.lights) light.layers.enable(1);
  const colorVariants = new Map<string, MeshStandardMaterial>();
  const depthVariants = new Map<number, MeshStandardMaterial>();
  stage.traverse((node) => {
    if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return;
    const material = node.material;
    const variant = [material.side, material.transparent, !!material.map, !!material.bumpMap].join("/");
    if (!colorVariants.has(variant)) colorVariants.set(variant, material);
    const shadowSide = material.shadowSide ?? material.side;
    if (node.castShadow && !depthVariants.has(shadowSide)) depthVariants.set(shadowSide, material);
  });
  scene.pose(initial);
  renderer.setSize(24, 24, false);
  for (const material of colorVariants.values()) {
    await yieldWork();
    const sample = new Mesh(model.plane, material);
    sample.layers.set(1);
    sample.receiveShadow = true;
    samples.add(sample);
    await renderer.compileAsync(samples, warmCamera, stage);
    renderer.render(stage, warmCamera);
    sample.removeFromParent();
    await finishGpuSlice();
  }
  scene.key.shadow.camera.layers.set(2);
  for (const material of depthVariants.values()) {
    await yieldWork();
    const sample = new Mesh(model.plane, material);
    sample.layers.set(2);
    sample.castShadow = true;
    sample.frustumCulled = false;
    samples.add(sample);
    renderer.shadowMap.needsUpdate = true;
    renderer.render(stage, warmCamera);
    sample.removeFromParent();
    await finishGpuSlice();
  }
  scene.key.shadow.camera.layers.set(0);
  samples.removeFromParent();
  // A real draw visits each geometry in its first visible pose. The viewport
  // is still 24×24, and the canvas is still covered by the poster.
  for (const progress of [0, 0.194, exitStart]) {
    await yieldWork();
    scene.pose({ ...initial, progress });
    renderer.shadowMap.needsUpdate = true;
    renderer.render(stage, camera);
    await finishGpuSlice();
  }
  return { paint };
}
