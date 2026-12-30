import {
  ACESFilmicToneMapping, AdditiveBlending, FogExp2, HemisphereLight, MathUtils, PCFShadowMap,
  PerspectiveCamera, PointLight, Scene, SpotLight, SRGBColorSpace, TextureLoader,
  Sprite, SpriteMaterial, Vector3, WebGLRenderer,
} from "three";
import { book, bookHinge, createRoom, desk, deskLight, Model, shelfLight } from "./model";
import { glowTexture } from "./textures";

type Quality = "low" | "auto";

export interface NightRoomOptions {
  low?: boolean;
  signal?: AbortSignal;
  logoUrl?: string;
}

export interface NightRoom {
  render(progress: number): void;
  resize(): void;
  dispose(): void;
  lowerQuality(): void;
  stats(): { objects: number; drawCalls: number; triangles: number; pixelRatio: number; shadowSize: number };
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

function updateCamera(camera: PerspectiveCamera, album: ReturnType<typeof createRoom>, progress: number) {
  const p = MathUtils.clamp(progress, 0, 1);
  const approach = MathUtils.smootherstep(p, 0, 0.57);
  const closer = MathUtils.smootherstep(p, 0.57, 0.75);
  const opening = MathUtils.smootherstep(p, 0.75, 1);
  const aspect = camera.aspect;
  const tangent = Math.tan(MathUtils.degToRad(camera.fov) / 2);
  const portrait = 1 - MathUtils.smoothstep(aspect, 0.62, 1);
  const roomDistance = Math.max(12.65 + 2.1 * portrait, 2.98 / (aspect * tangent));
  const tabletopDistance = Math.max(3.48, 2.35 / (aspect * tangent));
  const bookHeightFit = book.depth / (1.36 * tangent);
  const focusDistance = Math.max(bookHeightFit, book.width / (1.20 * aspect * tangent));
  const openDistance = Math.max(bookHeightFit + 0.10, (book.width - 0.042) / (0.92 * aspect * tangent));
  const inclination = MathUtils.lerp(1.07, 0.00001, approach);
  const azimuth = MathUtils.lerp(0.41, 0, approach);
  const portraitRoomMargin = portrait * Math.sin(Math.PI * approach) ** 2;
  const distance = MathUtils.lerp(roomDistance, tabletopDistance, approach) +
    (focusDistance - tabletopDistance) * closer + (openDistance - focusDistance) * opening +
    Math.sin(Math.PI * opening) * MathUtils.lerp(0.78, 0.22, portrait) + 1.85 * portraitRoomMargin;
  const coverCenter = book.x + 0.0135;
  const x = MathUtils.lerp(-0.31 + portrait * 0.08, desk.x, approach) +
    (coverCenter - desk.x) * closer + (bookHinge - coverCenter) * opening - 0.42 * portraitRoomMargin;
  const y = MathUtils.lerp(1.67, desk.top + 0.07, approach) + 0.103 * closer - 0.045 * opening;
  const z = MathUtils.lerp(0.08, desk.z, approach) + (book.z - desk.z) * closer;
  const radius = Math.sin(inclination) * distance;
  camera.position.set(x + Math.sin(azimuth) * radius, y + Math.cos(inclination) * distance, z + Math.cos(azimuth) * radius);
  camera.lookAt(x, y, z);
  album.cover.rotation.z = opening * Math.PI * 1.027;
  album.leftPaper.color.setScalar(MathUtils.lerp(0.78, 0.975, opening));
  album.shadow.visible = opening > 0.70;
  album.coverShadow.opacity = MathUtils.smoothstep(opening, 0.70, 1) * 0.66;
}

export async function createNightRoom(canvas: HTMLCanvasElement, options: NightRoomOptions = {}): Promise<NightRoom> {
  const { signal, logoUrl = "/brand/logo-icon.webp" } = options;
  signal?.throwIfAborted();
  const webGL2 = canvas.getContext("webgl2", { antialias: true, alpha: true, powerPreference: "high-performance" });
  if (!webGL2) throw new Error("WebGL 2 unavailable");
  const context = webGL2;
  const model = new Model();
  const scene = new Scene();
  const camera = new PerspectiveCamera(42, 1, 0.09, 100);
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
  scene.add(model.fixed, model.moving, bounce, moon, moon.target, lamp, lamp.target, shelf, sofaBounce, glow);

  let renderer: WebGLRenderer | undefined;
  let disposed = false;
  let low = options.low ?? false;
  let currentQuality: Quality | undefined;
  let width = 0;
  let height = 0;
  let lastProgress = Number.NaN;
  const mobile = window.matchMedia("(pointer: coarse), (max-width: 600px)");

  function dispose() {
    if (disposed) return;
    disposed = true;
    signal?.removeEventListener("abort", dispose);
    moon.shadow.dispose();
    lamp.shadow.dispose();
    model.dispose();
    scene.clear();
    renderer?.dispose();
  }

  signal?.addEventListener("abort", dispose, { once: true });

  function resize() {
    if (!renderer || disposed) return;
    const nextWidth = Math.max(1, canvas.clientWidth);
    const nextHeight = Math.max(1, canvas.clientHeight);
    const maxRatio = low ? (mobile.matches ? 0.8 : 0.95) : (mobile.matches ? 1.75 : 1.5);
    const ratio = Math.min(window.devicePixelRatio || 1, maxRatio, Math.sqrt(2_050_000 / (nextWidth * nextHeight)));
    if (width === nextWidth && height === nextHeight && renderer.getPixelRatio() === ratio) return;
    width = nextWidth;
    height = nextHeight;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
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
    renderer = new WebGLRenderer({ canvas, context });
    renderer.setClearAlpha(0);
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.03;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;

    const logo = await new TextureLoader().loadAsync(logoUrl);
    if (signal?.aborted) {
      logo.dispose();
      signal.throwIfAborted();
    }
    model.texture(logo);
    logo.colorSpace = SRGBColorSpace;
    const album = createRoom(model, logo);
    model.batch();
    shadows();
    resize();

    function draw(progress: number) {
      if (disposed || !renderer || context.isContextLost()) return;
      updateCamera(camera, album, progress);
      renderer.render(scene, camera);
    }

    updateCamera(camera, album, 0);
    for (const texture of model.textures) renderer.initTexture(texture);
    await renderer.compileAsync(scene, camera);
    signal?.throwIfAborted();
    // Draw the extremities while the static poster is still showing.
    draw(0);
    draw(1);

    return {
      render(progress) {
        if (disposed || lastProgress === progress) return;
        lastProgress = progress;
        draw(progress);
      },
      resize,
      dispose,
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
        };
      },
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
