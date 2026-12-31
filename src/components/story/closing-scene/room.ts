import {
  ACESFilmicToneMapping, AdditiveBlending, Color, FogExp2, HemisphereLight, PerspectiveCamera,
  Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PCFShadowMap, PointLight, Scene, SpotLight, Sprite, SpriteMaterial, SRGBColorSpace, TorusGeometry, WebGLRenderer,
} from "three";
import { cameraFov, desk, nightRoomPose, rightPage } from "../night-room/camera.js";
import { ease, mix } from "../night-room/dusk-path.js";
import { createRoom, deskLight, Model, shelfLight } from "../night-room/model";
import { glowTexture, stampTexture } from "../night-room/textures";
import { createDawnWorld } from "./dawn-world";
import { createClosingCurl } from "./page-curl";
import { paperCamera } from "./paper-camera";
import { coverClip, coverLeaf } from "./cover-clip";

export type RoomMode = "curl" | "room" | "desk";
export type RoomFrame = { progress: number; dark: boolean; width: number; height: number; ratio: number; mode?: RoomMode };

type SharedRoom = Awaited<ReturnType<typeof import("../night-room/scene").createNightRoom>>["shared"];

export async function createClosingRoom(canvas: OffscreenCanvas, yieldWork: () => Promise<void>, signal: AbortSignal, shared?: SharedRoom) {
  const context = canvas.getContext("webgl2", { antialias: true, powerPreference: "high-performance", alpha: true });
  if (!context) throw new Error("WebGL 2 unavailable");
  const renderer = shared?.renderer ?? new WebGLRenderer({ canvas, context, antialias: true, alpha: true });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const model = shared?.model ?? new Model();
  const curl = createClosingCurl();
  const scene = shared?.scene ?? new Scene();
  const camera = shared?.camera ?? new PerspectiveCamera(cameraFov, 1, .075, 80);
  camera.near = .075; camera.far = 80;
  camera.updateProjectionMatrix();
  scene.background = new Color("#202e49");
  scene.fog = new FogExp2("#2c221f", .025);
  const room = shared?.room ?? await createRoom(model, yieldWork);
  signal.throwIfAborted();
  room.sky.visible = false;
  const rightPaper = model.fixed.children.find((node) => node instanceof Mesh
    && Math.abs(node.position.x - rightPage.x) < .001 && Math.abs(node.position.y - rightPage.y) < .001) as Mesh | undefined;
  const right = rightPaper?.material;
  const paperFaces = right instanceof MeshBasicMaterial ? [room.leftPaper, right] : [room.leftPaper];
  const nightStart = shared && {
    papers: paperFaces.map(paper => paper.color.clone()),
    shade: room.deskShade.shade.emissiveIntensity,
    rim: room.deskShade.rim.emissiveIntensity,
    glow: shared.linenGlow.opacity,
    coverShadow: room.coverShadow.opacity,
  };
  const brass = model.matte("#795c4d", { roughness: .96 });
  if (!shared) model.fixed.traverse((node) => {
    if (node instanceof Mesh && node.material instanceof MeshStandardMaterial
      && Math.abs(node.position.x + .32) > 1.08 && Math.abs(node.position.x + .32) < 1.27
      && node.position.z < -2.8 && node.position.y > 2.1 && node.position.y < 2.9) node.material = brass;
  });
  await yieldWork();
  try {
    const response = !shared && await fetch("/brand/logo-icon.webp", { signal });
    if (response && response.ok) {
      const image = await createImageBitmap(await response.blob());
      const stamp = stampTexture(image);
      if (stamp) {
        const aspect = image.width / image.height;
        const label = Math.min(.67, .64 * aspect);
        room.stamp.map = model.texture(stamp.texture);
        room.stamp.color.set(stamp.foil ? "#f4d5b9" : "#ffffff");
        room.logo.scale.set(label, label / aspect, 1);
        room.logo.visible = true;
      }
      image.close();
    }
  } catch { signal.throwIfAborted(); }
  await yieldWork();
  const exterior = createDawnWorld(model, camera);
  await yieldWork();
  if (!shared) model.batch();
  const lamp = shared?.lamp ?? new SpotLight("#ffd5aa", 30, 5.1, .74, .98, 1.5);
  lamp.position.set(deskLight.x, deskLight.y - .017, deskLight.z);
  lamp.target.position.set(1.62, desk.top - .03, 1.13);
  const shade = room.deskShade;
  const shelf = shared?.shelf ?? new PointLight("#ffc194", 3.3, 4.3, 2);
  shelf.position.set(shelfLight.x, shelfLight.y + .15, shelfLight.z + .26);
  const moonlight = shared?.moonlight ?? new SpotLight("#a9c6fc", 135, 16, .48, .53, 2);
  moonlight.position.set(.75, 5.84, -4.96);
  moonlight.target.position.set(-1.38, 0, -1.42);
  for (const light of [moonlight, lamp]) {
    light.castShadow = true;
    light.shadow.autoUpdate = false;
    light.shadow.needsUpdate = true;
    light.shadow.bias = -.00021;
    light.shadow.normalBias = light === lamp ? .017 : .024;
    light.shadow.radius = 2.05;
    light.shadow.mapSize.setScalar(light === lamp ? 768 : 1024);
    light.shadow.camera.near = light === lamp ? .065 : .35;
  }
  moonlight.shadow.camera.far = 13;
  const sofaBounce = shared?.sofaBounce ?? new PointLight("#ffd0a6", 1.8, 3.9, 2);
  sofaBounce.position.set(-2.15, 2.10, -1.18);
  const windowBounce = new PointLight("#9dbdf0", .3, 8.3, 1.5);
  windowBounce.position.set(-.55, 2.65, -1.7);
  const bounce = shared?.bounce ?? new HemisphereLight("#e3c9bc", "#715049", 1.32);
  const linenGlow = shared?.linenGlow ?? new SpriteMaterial({
    map: model.texture(glowTexture()), blending: AdditiveBlending, depthWrite: false, opacity: .34,
  });
  model.materials.add(linenGlow);
  const sprite = shared?.sprite ?? new Sprite(linenGlow);
  sprite.position.set(deskLight.x, deskLight.y + (shared ? .10 : .105), deskLight.z);
  sprite.scale.set(1.19, 1.04, 1);
  const warm = new Color("#e3c9bc");
  const cold = new Color("#acb6d4");
  const warmWood = new Color("#715049");
  const coldWood = new Color("#645262");
  const warmBulb = shade.lining.color.clone();
  const coldBulb = new Color("#554942");
  const warmPaper = new Color("#fffbef");
  const darkPaper = new Color("#f1e1c9");
  const moonPaper = new Color("#bfc7d3");
  const shadeDay = shade.shade.color.clone();
  const shadeNight = new Color("#8a7e82");
  const casingMoon = new Color("#34394c");
  const filamentWarm = new Color("#ffe1a1");
  const filamentRed = new Color("#e84916");
  const filamentMaterial = model.flat("#ffbc68", { toneMapped: false, transparent: true, depthWrite: false });
  const filament = model.mesh(new TorusGeometry(.045, .005, 8, 30), filamentMaterial,
    [deskLight.x, deskLight.y + .185, deskLight.z], model.moving, false, false);
  filament.rotation.x = -Math.PI / 2;
  scene.add(model.fixed, model.moving, shelf, moonlight, moonlight.target, lamp, lamp.target, bounce, windowBounce, sprite, sofaBounce);
  const warmGroup = new Group();
  scene.add(warmGroup);
  const warmCamera = new PerspectiveCamera(42, 1, .09, 100);
  warmCamera.position.z = 3;
  warmCamera.layers.set(1);
  for (const light of [shelf, moonlight, lamp, bounce, windowBounce, sofaBounce]) light.layers.enable(1);
  let width = 0;
  let height = 0;
  let ratio = 0;

  function size(w: number, h: number, r: number) {
    if (!shared && width === w && height === h && ratio === r) return;
    width = w;
    height = h;
    ratio = r;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
  }

  function update(progress: number, dark: boolean) {
    const closed = ease(progress, .28, .478);
    const live = 1 - ease(progress, .43, .74);
    const coal = 1 - ease(progress, .61, .755);
    const roomLamp = live;
    room.cover.rotation.z = (1 - closed) * Math.PI * 1.027;
    room.shadow.visible = closed < .43;
    room.coverShadow.opacity = (1 - closed) * .6;
    lamp.intensity = 30 * roomLamp;
    // Freeze the shadow projection through the dolly and pullback.
    moonlight.intensity = mix(135, 74, 1 - live);
    windowBounce.intensity = 7.8 * (1 - live);
    shelf.intensity = 3.3 * (1 - ease(progress, .40, .65));
    sofaBounce.intensity = 1.8 * live;
    room.shelfShade.emissiveIntensity = shelf.intensity * .14;
    shade.shade.emissiveIntensity = 1.12 * roomLamp + .035 * coal;
    shade.shade.color.copy(shadeNight).lerp(shadeDay, live);
    shade.rim.emissiveIntensity = .32 * roomLamp;
    shade.lining.color.copy(coldBulb).lerp(warmBulb, Math.max(roomLamp, .14 * coal));
    for (const paper of paperFaces) paper.color.copy(moonPaper).lerp(dark ? darkPaper : warmPaper, live);
    room.casing.emissive.copy(casingMoon);
    room.casing.emissiveIntensity = .18 * (1 - roomLamp);
    linenGlow.opacity = .41 * roomLamp;
    filamentMaterial.color.copy(filamentRed).lerp(filamentWarm, live);
    filamentMaterial.opacity = .82 * coal;
    filament.visible = coal > .003;
    bounce.color.copy(cold).lerp(warm, roomLamp);
    bounce.groundColor.copy(coldWood).lerp(warmWood, roomLamp);
    bounce.intensity = mix(1.23, 1.49, roomLamp);
    if (nightStart) {
      // Carry the approved night lighting through the desk dolly. Introduce
      // closing-only paper grading and filament continuously before the fold.
      const blend = ease(progress, .02, .28);
      paperFaces.forEach((paper, index) => paper.color.lerp(nightStart.papers[index], 1 - blend));
      shade.shade.emissiveIntensity = mix(nightStart.shade, shade.shade.emissiveIntensity, blend);
      shade.rim.emissiveIntensity = mix(nightStart.rim, shade.rim.emissiveIntensity, blend);
      linenGlow.opacity = mix(nightStart.glow, linenGlow.opacity, blend);
      room.coverShadow.opacity = mix(nightStart.coverShadow, room.coverShadow.opacity, blend);
      filamentMaterial.opacity *= blend;
    }
    exterior.update(progress, dark);
  }

  function render(frame: RoomFrame) {
    size(frame.width, frame.height, frame.ratio);
    if (frame.mode === "curl") {
      curl.render(renderer, frame.progress, frame.dark, camera.aspect);
    } else {
      camera.updateProjectionMatrix();
      update(frame.mode === "desk" ? 0 : frame.progress, frame.dark);
      if (frame.mode === "desk") {
        const frameBox = paperCamera(frame.width, frame.height, frame.progress);
        const original = nightRoomPose(1, camera.aspect);
        const surfaceY = rightPage.y + rightPage.thickness / 2;
        camera.position.y = surfaceY + (original.cameraY - surfaceY) / frameBox.dolly;
        const lens = camera.projectionMatrix.elements;
        lens[0] *= frameBox.sx / frameBox.dolly;
        lens[5] *= frameBox.sy / frameBox.dolly;
        lens[8] -= frameBox.sx - 1 + 2 * frameBox.x / frame.width;
        lens[9] -= 1 - frameBox.sy - 2 * frameBox.y / frame.height;
        camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      }
      renderer.render(scene, camera);
      if (frame.mode !== "desk" && frame.progress < .5) return coverClip(room.cover, camera, frame.width, frame.height);
    }
  }

  async function finishPaint() {
    const fence = context!.fenceSync(context!.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!fence) return;
    context!.flush();
    try {
      while (context!.clientWaitSync(fence, 0, 0) === context!.TIMEOUT_EXPIRED) await yieldWork();
    } finally {
      context!.deleteSync(fence);
    }
    signal.throwIfAborted();
  }

  return {
    render,
    coverLeaf() { return coverLeaf(room.cover, camera, width, height); },
    setPrint(image: ImageBitmap) {
      // Upload when the prepared print arrives, before the first curl frame.
      renderer.initTexture(curl.setPrint(image));
    },
    async warm(frame: RoomFrame, roomOnly = false) {
      size(64, 64, 1);
      for (const texture of model.textures) {
        await yieldWork();
        renderer.initTexture(texture);
        await finishPaint();
      }
      update(0, frame.dark);
      // Compile/draw one program per slice, including shadow variants. A single
      // whole-room compile can stall the shared GPU during a scroll gesture.
      const variants = new Map<string, Mesh | Sprite>();
      const depths = new Map<number, Mesh>();
      scene.traverse(object => {
        if (!(object instanceof Mesh || object instanceof Sprite) || Array.isArray(object.material)) return;
        const m = object.material;
        const key = [m.type, m.side, m.toneMapped, m.transparent, m.alphaTest > 0,
          m instanceof MeshStandardMaterial && Boolean(m.emissiveMap)].join("/");
        if (!variants.has(key)) {
          const sample = object instanceof Sprite ? new Sprite(m) : new Mesh(model.plane, m);
          sample.layers.set(1);
          variants.set(key, sample);
        }
        if (object instanceof Mesh && object.castShadow && !depths.has(m.shadowSide ?? m.side)) {
          const caster = new Mesh(model.plane, m);
          caster.layers.set(2);
          caster.castShadow = true;
          caster.frustumCulled = false;
          depths.set(m.shadowSide ?? m.side, caster);
        }
      });
      renderer.shadowMap.needsUpdate = false;
      for (const sample of variants.values()) {
        await yieldWork();
        warmGroup.add(sample);
        await renderer.compileAsync(warmGroup, warmCamera, scene);
        await yieldWork();
        renderer.render(scene, warmCamera);
        await finishPaint();
        sample.removeFromParent();
      }
      lamp.shadow.needsUpdate = false;
      moonlight.shadow.camera.layers.set(2);
      moonlight.shadow.mapSize.setScalar(24);
      for (const caster of depths.values()) {
        await yieldWork();
        warmGroup.add(caster);
        moonlight.shadow.needsUpdate = renderer.shadowMap.needsUpdate = true;
        renderer.render(scene, warmCamera);
        await finishPaint();
        caster.removeFromParent();
      }
      moonlight.shadow.map?.dispose();
      moonlight.shadow.map = null;
      moonlight.shadow.mapSize.setScalar(1024);
      moonlight.shadow.camera.layers.set(0);
      moonlight.shadow.needsUpdate = renderer.shadowMap.needsUpdate = true;
      await yieldWork();
      renderer.render(scene, warmCamera);
      await finishPaint();
      lamp.shadow.needsUpdate = renderer.shadowMap.needsUpdate = true;
      await yieldWork();
      renderer.render(scene, warmCamera);
      await finishPaint();
      for (const progress of roomOnly ? [] : [.16, .48, .79]) {
        await yieldWork();
        curl.render(renderer, progress, frame.dark, camera.aspect);
        await finishPaint();
      }
      for (const progress of [0, .34, .54, .56, .6, .75, .95]) {
        await yieldWork();
        update(progress, frame.dark);
        renderer.render(scene, camera);
        await finishPaint();
      }
      for (const progress of roomOnly ? [] : [.25, .6, .93]) {
        await yieldWork();
        render({ ...frame, progress, width: 320, height: Math.round(320 * frame.height / frame.width), ratio: 1, mode: "desk" });
        await finishPaint();
      }
      render(frame);
      await finishPaint();
    },
    dispose() {
      curl.dispose();
      if (!shared) { scene.clear(); model.dispose(); renderer.dispose(); }
    },
  };
}
