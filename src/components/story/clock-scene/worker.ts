import { ACESFilmicToneMapping, PCFShadowMap, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { Model } from "../night-room/model";
import { createClockScene } from "./scene";
import type { ClockShot } from "./timing";

export type ClockRequest =
  | { type: "open"; surface: OffscreenCanvas; shot: ClockShot }
  | { type: "paint"; shot: ClockShot; low: boolean };

export type ClockReply =
  | { type: "ready"; shot: ClockShot; gpu: string }
  | { type: "painted"; shot: ClockShot; cpuMs: number; pixelRatio: number }
  | { type: "fallback" };

function openSession() {
  let paintFrame: Awaited<ReturnType<typeof prepare>> | undefined;
  let failed = false;
  const reply = (message: ClockReply) => self.postMessage(message);
  function fallback() {
    failed = true;
    reply({ type: "fallback" });
  }
  self.addEventListener("message", async (event: MessageEvent<ClockRequest>) => {
    if (failed) return;
    try {
      const request = event.data;
      if (request.type === "open") {
        request.surface.addEventListener("webglcontextlost", fallback, { once: true });
        paintFrame = await prepare(request.surface, request.shot);
        if (!failed) reply({ type: "ready", shot: request.shot, gpu: paintFrame.gpu });
      } else if (paintFrame) {
        const start = performance.now();
        const pixelRatio = paintFrame.paint(request.shot, request.low);
        reply({ type: "painted", shot: request.shot, pixelRatio, cpuMs: performance.now() - start });
      }
    } catch (error) {
      console.error("Clock renderer", error);
      fallback();
    }
  });
}

const slice = (delay = 0) => new Promise<void>((resolve) => setTimeout(resolve, delay));

async function prepare(surface: OffscreenCanvas, initial: ClockShot) {
  const context = surface.getContext("webgl2", {
    alpha: true, antialias: true, powerPreference: "high-performance",
  });
  if (!context) throw new Error("WebGL 2 unavailable");
  await slice();
  const model = new Model();
  const camera = new PerspectiveCamera(39, 1, 0.075, 25);
  const scene = new Scene();
  const clock = await createClockScene(model, camera, slice);
  scene.add(model.fixed, model.moving, ...clock.lights);
  const renderer = new WebGLRenderer({ canvas: surface, context, alpha: true, antialias: true });
  renderer.setClearColor(0, 0);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.09;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  let width = 0;
  let height = 0;
  let ratio = 0;

  function draw(shot: ClockShot) {
    renderer.toneMappingExposure = clock.pose(shot);
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
  }

  function paint(shot: ClockShot, low: boolean) {
    const cap = shot.width < 600 ? 1.32 : 1;
    const dpr = Math.min(shot.dpr, low ? cap * 0.77 : cap);
    if (width !== shot.width || height !== shot.height || ratio !== dpr) {
      ({ width, height } = shot);
      ratio = dpr;
      renderer.setPixelRatio(dpr);
      renderer.setSize(width, height, false);
    }
    draw(shot);
    return ratio;
  }

  async function fence() {
    const sync = context?.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (!context || !sync) return;
    context.flush();
    try {
      let status = context.clientWaitSync(sync, 0, 0);
      while (status === context.TIMEOUT_EXPIRED) {
        await slice(5);
        status = context.clientWaitSync(sync, 0, 0);
      }
      if (status === context.WAIT_FAILED || context.isContextLost()) throw new Error("GPU warm-up failed");
    } finally {
      context.deleteSync(sync);
    }
  }

  renderer.setSize(32, 32, false);
  for (const texture of model.textures) {
    renderer.initTexture(texture);
    await fence();
    await slice();
  }
  const angles = [0, 0.08, 0.2, 0.68, 0.79, 0.88, 0.95];
  // Visit every shot family and both lighting setups, including the glass and
  // links first entering shot, and the window frame crossing the camera.
  for (const dark of [initial.dark, !initial.dark]) {
    for (const progress of angles) {
      const shot = { ...initial, progress, dark };
      clock.pose(shot);
      await renderer.compileAsync(scene, camera);
      draw(shot);
      await fence();
      await slice();
    }
  }
  // The watch crossing the upper edge exercises full-size clipping, contact
  // shadows and the glass while only a portion of the case is on screen.
  for (const progress of [0.05, 0.08, 0.14, 0.27, 0.80, 0.92, initial.progress]) {
    paint({ ...initial, progress }, false);
    await fence();
    await slice();
  }
  const debugInfo = context.getExtension("WEBGL_debug_renderer_info");
  const gpu = String(context.getParameter(debugInfo ? debugInfo.UNMASKED_RENDERER_WEBGL : context.RENDERER));
  return { paint, gpu };
}

openSession();
