import {
  ACESFilmicToneMapping, AdditiveBlending, FogExp2, HemisphereLight, MathUtils, PCFShadowMap,
  Group, Mesh, MeshStandardMaterial, PerspectiveCamera, PointLight, Scene, SpotLight, SRGBColorSpace,
  Sprite, SpriteMaterial, Vector3, WebGLRenderer, WebGLRenderTarget,
} from "three";
import { createRoom, deskLight, Model, shelfLight } from "./model";
import { cameraFov, desk, nightRoomPose, rectangleOf, rightPageCorners } from "./camera";
import { glowTexture, stampTexture } from "./textures";


type Quality = "low" | "auto";

export interface RoomSize {
  width: number;
  height: number;
  dpr: number;
  mobile: boolean;
}

interface NightRoomOptions {
  renderer?: WebGLRenderer;
  size: RoomSize;
  dusk?: boolean;
  signal: AbortSignal;
  yieldWork(): Promise<void>;
}

function spotlight(position: Vector3, aim: Vector3, color: string, intensity: number, angle: number, reach: number) {
  const light = new SpotLight(color, intensity, reach, angle, 0.53, 2);
  light.position.copy(position);
  light.target.position.copy(aim);
  light.castShadow = true;
  light.shadow.autoUpdate = false;
  light.shadow.needsUpdate = true;
  light.shadow.bias = -0.00021;
  light.shadow.normalBias = 0.013;
  light.shadow.radius = 2.05;
  return light;
}

function pointCamera(camera: PerspectiveCamera, progress: number) {
  const pose = nightRoomPose(progress, camera.aspect);
  camera.position.set(pose.cameraX, pose.cameraY, pose.cameraZ);
  camera.lookAt(pose.x, pose.y, pose.z);
  return pose.opening;
}

function updateCamera(camera: PerspectiveCamera, album: Awaited<ReturnType<typeof createRoom>>, progress: number) {
  const opening = pointCamera(camera, progress);
  album.cover.rotation.z = opening * Math.PI * 1.027;
  album.leftPaper.color.setScalar(MathUtils.lerp(0.78, 0.975, opening));
  album.shadow.visible = opening > 0.70;
  album.coverShadow.opacity = MathUtils.smoothstep(opening, 0.70, 1) * 0.66;
}

export async function createNightRoom(canvas: OffscreenCanvas, options: NightRoomOptions) {
  const { signal } = options;
  async function nextSlice() {
    await options.yieldWork();
    signal.throwIfAborted();
  }
  await nextSlice();
  const webGL2 = canvas.getContext("webgl2", { antialias: true, alpha: true, powerPreference: "high-performance" });
  if (!webGL2) throw new Error("WebGL 2 unavailable");
  const context = webGL2;
  const model = new Model();
  const scene = new Scene();
  const camera = new PerspectiveCamera(cameraFov, 1, 0.09, 100);
  const readingCamera = camera.clone();
  const warmCamera = new PerspectiveCamera(42, 1, 0.09, 100);
  warmCamera.position.z = 3;
  warmCamera.layers.set(1);
  const warmGroup = new Group();
  const moon = spotlight(new Vector3(0.75, 5.84, -4.96), new Vector3(-1.38, 0, -1.42), "#a9c6fc", 135, 0.48, 16);
  const lamp = spotlight(new Vector3(deskLight.x, deskLight.y - 0.017, deskLight.z),
    new Vector3(1.62, desk.top - 0.03, 1.13), "#ffd5aa", 30, 0.74, 5.1);
  lamp.penumbra = 0.98;
  lamp.decay = 1.50;
  moon.shadow.camera.near = 0.35;
  moon.shadow.camera.far = 13;
  lamp.shadow.camera.near = 0.065;
  lamp.shadow.normalBias = 0.017;
  const shelf = new PointLight("#ffc194", 3.3, 4.3, 2);
  shelf.position.set(shelfLight.x, shelfLight.y + 0.15, shelfLight.z + 0.26);
  const bounce = new HemisphereLight("#e3c9bc", "#715049", 1.49);
  const sofaBounce = new PointLight("#ffd0a6", 1.8, 3.9, 2);
  sofaBounce.position.set(-2.15, 2.10, -1.18);
  const glowMaterial = new SpriteMaterial({
    map: model.texture(glowTexture()), blending: AdditiveBlending, depthWrite: false, opacity: 0.41,
  });
  model.materials.add(glowMaterial);
  const glow = new Sprite(glowMaterial);
  glow.position.set(deskLight.x, deskLight.y + 0.10, deskLight.z);
  glow.scale.set(1.19, 1.04, 1);
  scene.fog = new FogExp2("#2c221f", 0.025);
  const lights = [bounce, moon, lamp, shelf, sofaBounce];
  for (const light of lights) light.layers.enable(1);
  // The warm-up camera can omit color meshes while each spotlight builds its real shadow map.
  moon.shadow.camera.layers.enable(2);
  lamp.shadow.camera.layers.enable(2);
  scene.add(model.fixed, model.moving, ...lights, moon.target, lamp.target, glow, warmGroup);

  let renderer: WebGLRenderer | undefined;
  let logoTarget: WebGLRenderTarget | undefined;
  let disposed = false;
  let low = false;
  let currentQuality: Quality | undefined;
  let width = 0;
  let height = 0;
  let lastProgress = Number.NaN;
  let pageBounds: ReturnType<typeof rectangleOf>;
  let size = options.size;

  function dispose() {
    if (disposed) return;
    disposed = true;
    signal.removeEventListener("abort", dispose);
    moon.shadow.dispose();
    lamp.shadow.dispose();
    logoTarget?.dispose();
    model.dispose();
    scene.clear();
    if (!options.renderer) {
      renderer?.dispose();
      if (!context.isContextLost()) renderer?.forceContextLoss();
    }
  }

  signal.addEventListener("abort", dispose, { once: true });

  async function finishGpuSlice() {
    const fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (fence === null) {
      signal.throwIfAborted();
      if (context.isContextLost()) throw new Error("WebGL context lost");
      await nextSlice();
      return;
    }
    context.flush();
    try {
      let status: number;
      do {
        await new Promise((resolve) => setTimeout(resolve, 4));
        signal.throwIfAborted();
        status = context.clientWaitSync(fence, 0, 0);
      } while (status === context.TIMEOUT_EXPIRED);
      if (status === context.WAIT_FAILED) throw new Error("WebGL warm-up failed");
    } finally {
      context.deleteSync(fence);
    }
  }

  function resize(next = size) {
    size = next;
    if (!renderer || disposed) return;
    const nextWidth = Math.max(1, size.width);
    const nextHeight = Math.max(1, size.height);
    const maxRatio = low ? (size.mobile ? 0.8 : 0.95) : (size.mobile ? 1.75 : 1.5);
    const ratio = Math.min(size.dpr, maxRatio, Math.sqrt(2_050_000 / (nextWidth * nextHeight)));
    if (width === nextWidth && height === nextHeight && renderer.getPixelRatio() === ratio
      && camera.aspect === nextWidth / nextHeight) return;
    width = nextWidth;
    height = nextHeight;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    readingCamera.aspect = camera.aspect;
    readingCamera.updateProjectionMatrix();
    pointCamera(readingCamera, 1);
    readingCamera.updateMatrixWorld();
    pageBounds = rectangleOf(rightPageCorners().map(({ x, y, z }) => {
      const point = new Vector3(x, y, z).project(readingCamera);
      return { x: (1 + point.x) * width / 2, y: (1 - point.y) * height / 2 };
    }));
    lastProgress = Number.NaN;
  }

  function shadows() {
    const quality = low ? "low" : "auto";
    if (!renderer || currentQuality === quality) return;
    currentQuality = quality;
    moon.shadow.mapSize.setScalar(low ? 512 : 1024);
    lamp.shadow.mapSize.setScalar(low ? 384 : 768);
    moon.shadow.normalBias = low ? 0.051 : 0.024;
    lamp.shadow.normalBias = low ? 0.035 : 0.017;
    moon.shadow.bias = low ? -0.00052 : -0.00021;
    lamp.shadow.bias = low ? -0.00060 : -0.00025;
    moon.shadow.needsUpdate = true;
    lamp.shadow.needsUpdate = true;
    renderer.shadowMap.needsUpdate = true;
    lastProgress = Number.NaN;
  }

  try {
    renderer = options.renderer ?? new WebGLRenderer({ canvas, context });
    renderer.setClearAlpha(0);
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.03;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;

    const album = await createRoom(model, nextSlice, options.dusk);
    const dusk = options.dusk && await (await import("./dusk-scene")).createDuskScene(model, album, camera, {
      bounce, lamp, shelf, sofaBounce, glowMaterial,
    }, nextSlice);
    await nextSlice();
    model.batch();
    shadows();
    resize();

    function draw(progress: number) {
      if (disposed || !renderer || context.isContextLost()) return;
      if (dusk && progress < 0) {
        updateCamera(camera, album, 0);
        dusk.render(progress);
      } else {
        if (dusk) dusk.restore();
        updateCamera(camera, album, progress);
      }
      renderer.render(scene, camera);
    }

    for (const texture of model.textures) {
      await nextSlice();
      renderer.initTexture(texture);
      if (dusk) await finishGpuSlice();
    }
    await finishGpuSlice();

    const variants = new Map<string, Mesh | Sprite>();
    const depthVariants = new Map<number, Mesh>();
    scene.traverse((object) => {
      if (!(object instanceof Mesh || object instanceof Sprite) || Array.isArray(object.material)) return;
      const { material } = object;
      if (object instanceof Mesh && object.castShadow) {
        const side = material.shadowSide ?? material.side;
        if (!depthVariants.has(side)) {
          const caster = new Mesh(model.plane, material);
          caster.layers.set(2);
          caster.castShadow = true;
          caster.frustumCulled = false;
          depthVariants.set(side, caster);
        }
      }
      // The scene only uses mapped materials on geometry with normals and UVs.
      const key = [material.type, material.side, material.toneMapped, material.transparent,
        material.alphaTest > 0, material instanceof MeshStandardMaterial && Boolean(material.emissiveMap)].join("/");
      if (variants.has(key)) return;
      const sample = object instanceof Sprite ? new Sprite(object.material) : new Mesh(model.plane, material);
      sample.layers.set(1);
      variants.set(key, sample);
    });
    const renderDevice = renderer;
    function compileVariant(sample: Mesh | Sprite, target: WebGLRenderTarget | null = null) {
      warmGroup.add(sample);
      renderDevice.setRenderTarget(target);
      try {
        return renderDevice.compileAsync(warmGroup, warmCamera, scene);
      } finally {
        sample.removeFromParent();
        renderDevice.setRenderTarget(null);
      }
    }

    function drawVariant(sample: Mesh | Sprite, target: WebGLRenderTarget | null = null) {
      warmGroup.add(sample);
      renderDevice.setRenderTarget(target);
      if (!target) renderDevice.setViewport(0, 0, 24, 24);
      try {
        renderDevice.render(scene, warmCamera);
      } finally {
        sample.removeFromParent();
        renderDevice.setRenderTarget(null);
        renderDevice.setViewport(0, 0, width, height);
      }
    }

    renderer.shadowMap.needsUpdate = false;
    for (const sample of variants.values()) {
      await nextSlice();
      await compileVariant(sample);
      await nextSlice();
      drawVariant(sample);
      await finishGpuSlice();
    }
    const logoSample = new Mesh(model.plane, album.stamp.clone());
    model.materials.add(logoSample.material);
    logoSample.layers.set(1);
    logoTarget = new WebGLRenderTarget(24, 24, { depthBuffer: false });
    await nextSlice();
    await compileVariant(logoSample, logoTarget);
    await nextSlice();
    drawVariant(logoSample, logoTarget);
    await finishGpuSlice();

    lamp.shadow.needsUpdate = false;
    const shadowSize = moon.shadow.mapSize.x;
    moon.shadow.camera.layers.set(2);
    moon.shadow.mapSize.setScalar(24);
    for (const caster of depthVariants.values()) {
      await nextSlice();
      warmGroup.add(caster);
      moon.shadow.needsUpdate = true;
      renderer.shadowMap.needsUpdate = true;
      renderer.render(scene, warmCamera);
      warmGroup.remove(caster);
      await finishGpuSlice();
    }
    moon.shadow.camera.layers.enable(0);
    moon.shadow.mapSize.setScalar(shadowSize);
    await nextSlice();
    moon.shadow.needsUpdate = true;
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, warmCamera);
    await finishGpuSlice();
    await nextSlice();
    lamp.shadow.needsUpdate = true;
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, warmCamera);
    await finishGpuSlice();
    await nextSlice();
    draw(1);
    await finishGpuSlice();
    if (dusk) {
      for (const progress of [-0.665, -0.56, -0.41, -0.21, -0.075]) {
        await nextSlice();
        draw(progress);
        await finishGpuSlice();
      }
    }

    return {
      shared: { model, scene, camera, room: album, lamp, moonlight: moon, shelf, bounce, sofaBounce,
        linenGlow: glowMaterial, sprite: glow, dusk, renderer },
      invalidate() { lastProgress = Number.NaN; },
      async warmFirstFrame() {
        await nextSlice();
        draw(0);
        lastProgress = 0;
        await finishGpuSlice();
      },
      render(progress: number) {
        if (disposed || lastProgress === progress) return;
        lastProgress = progress;
        draw(progress);
      },
      resize,
      dispose,
      pageBounds: () => pageBounds,
      async setLogo(image: ImageBitmap | null, isCurrent: () => boolean) {
        await nextSlice();
        if (disposed || !isCurrent()) return false;
        const next = image && stampTexture(image);
        if (next && logoTarget) {
          try {
            // Only the sampler value changes. The cover uses the same linked program even when blank.
            renderDevice.initTexture(next.texture);
            const staged = logoSample.material;
            const map = staged.map;
            staged.map = next.texture;
            try {
              drawVariant(logoSample, logoTarget);
            } finally {
              staged.map = map;
            }
            await finishGpuSlice();
          } catch (error) {
            next.texture.dispose();
            throw error;
          }
        }
        if (disposed || !isCurrent()) {
          next?.texture.dispose();
          return false;
        }
        const previous = album.stamp.map;
        album.stamp.map = next ? model.texture(next.texture) : album.emptyStamp;
        if (image && next) {
          const ratio = image.width / image.height;
          const labelWidth = Math.min(0.67, 0.64 * ratio);
          album.stamp.color.set(next.foil ? "#f4d5b9" : "#ffffff");
          album.logo.scale.set(labelWidth, labelWidth / ratio, 1);
        }
        if (previous && previous !== album.emptyStamp) {
          model.textures.delete(previous);
          previous.dispose();
        }
        album.logo.visible = Boolean(image);
        lastProgress = Number.NaN;
        return true;
      },
      lowerQuality() {
        if (low || disposed) return;
        low = true;
        resize();
        shadows();
      },
      stats() {
        return {
          objects: model.objectCount,
          drawCalls: renderer?.info.render.calls ?? 0,
          triangles: renderer?.info.render.triangles ?? 0,
          pixelRatio: renderer?.getPixelRatio() ?? 0,
          shadowSize: moon.shadow.mapSize.x,
          programs: renderer?.info.programs?.length ?? 0,
        };
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
