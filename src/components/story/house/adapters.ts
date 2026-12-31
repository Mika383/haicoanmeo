import { Color, PerspectiveCamera, Scene, type WebGLRenderer } from "three";
import { Model } from "../night-room/model";
import { createNightRoom } from "../night-room/scene";
import { createClosingRoom } from "../closing-scene/room";
import { createLetterScene } from "../letter-scene/scene";
import { createClockScene } from "../clock-scene/scene";
import { clockDuration, clockExit, clockHandoff, smooth } from "../clock-scene/timing";
import type { HouseAct, HousePaint, HouseRequest } from "./acts";
import { captureRoom } from "./room-state";

type Projection = Partial<Pick<HousePaint, "points" | "pocketLip" | "approach" | "pageBounds" | "clip" | "sky">>;
export type Adapter = {
  warm(request: HouseRequest): Promise<void>;
  render(request: HouseRequest): Projection;
  dispose(): void;
  logo?(image: ImageBitmap | null, isCurrent?: () => boolean): Promise<void>;
  print?(image: ImageBitmap): void;
};
export type BuildContext = {
  canvas: OffscreenCanvas; renderer: WebGLRenderer; signal: AbortSignal;
  slice(): Promise<void>; fence(): Promise<void>;
  shared?(capture: () => () => void): void;
};

export async function buildDesk(act: "letter" | "clock", context: BuildContext, stamp: ImageBitmap | null): Promise<Adapter> {
  const { renderer, slice, fence } = context;
  const model = new Model();
  const camera = new PerspectiveCamera(act === "letter" ? 37 : 39, 1, act === "letter" ? .06 : .075, act === "letter" ? 20 : 25);
  const scene = new Scene();
  if (act === "letter") scene.background = new Color("#37271f");
  const content = act === "letter" ? createLetterScene(model, camera, stamp) : await createClockScene(model, camera, slice);
  scene.add(model.fixed, model.moving, ...content.lights);
  function render(request: HouseRequest): Projection {
    const { width, height, dpr, low } = request;
    const cap = act === "letter" ? (low ? .73 : width < 600 ? 1.42 : 1.05) : (width < 600 ? 1.32 : 1) * (low ? .77 : 1);
    renderer.setPixelRatio(Math.min(dpr, cap));
    renderer.setSize(width, height, false);
    renderer.setClearColor(0, 0);
    const projection = content.pose(request);
    renderer.toneMappingExposure = typeof projection === "number" ? projection : 1.04;
    renderer.shadowMap.needsUpdate = true;
    renderer.render(scene, camera);
    if (typeof projection !== "number") return projection;
    return { sky: { family: request.progress > clockExit / clockDuration ? "sky" : request.progress > .65 ? "travel" : "desk",
      visible: request.progress * clockDuration >= clockExit + .46, dark: request.dark,
      cleared: request.progress >= clockHandoff, hasSky: request.progress * clockDuration >= clockExit + .46,
      rollOut: request.progress * clockDuration > clockExit + .46,
      letterAirCover: 1 - smooth(request.progress * clockDuration, .018, .18) } };
  }
  return {
    render,
    async warm(request) {
      for (const texture of model.textures) { await slice(); renderer.initTexture(texture); await fence(); }
      for (const dark of [request.dark, !request.dark]) {
        for (const progress of act === "letter" ? [0, .19, .30, .97, 1] : [0, .03, .2, .45, .75, .88, 1]) {
          await slice();
          content.pose({ ...request, dark, progress });
          await renderer.compileAsync(scene, camera);
          await slice(); render({ ...request, dark, progress }); await fence();
        }
      }
    },
    async logo(image, isCurrent = () => true) { if (isCurrent() && "setLogo" in content) content.setLogo(image); },
    dispose() { content.dispose(); model.dispose(); scene.clear(); },
  };
}

export async function buildNight(context: BuildContext, request: HouseRequest, stamp: ImageBitmap | null) {
  const { canvas, renderer, signal, slice } = context;
  const room = await createNightRoom(canvas, { renderer, signal, dusk: true, yieldWork: slice,
    size: { ...request, mobile: request.width < 600 } });
  // Dusk warm-up can finish with dimmed lights. Capture the actual restored night.
  await room.setLogo(stamp, () => !signal.aborted);
  room.shared.room.logo.userData.housePersistent = true;
  room.shared.room.stamp.userData.housePersistent = true;
  room.render(1);
  const restoreNight = captureRoom(room.shared.scene, room.shared.camera);
  let restoreClosing: (() => void) | undefined;
  let closing: Awaited<ReturnType<typeof createClosingRoom>> | undefined;
  context.shared?.(() => captureRoom(room.shared.scene, room.shared.camera));
  const base = () => {
    room.shared.renderer.toneMappingExposure = 1.03;
    room.shared.renderer.setClearColor(0, 0);
    room.shared.moonlight.shadow.needsUpdate = true;
    room.shared.lamp.shadow.needsUpdate = true;
    room.shared.renderer.shadowMap.needsUpdate = true;
  };
  const night: Adapter = {
    async warm() {},
    render(frame) {
      restoreNight();
      base();
      room.invalidate();
      room.resize({ ...frame, mobile: frame.width < 600 });
      // Closing warm-up shares this device and may leave its private 64px size.
      // Reassert presentation dimensions even when room.resize's own cache matches.
      const cap = frame.low ? (frame.width < 600 ? .8 : .95) : (frame.width < 600 ? 1.75 : 1.5);
      renderer.setPixelRatio(Math.min(frame.dpr, cap, Math.sqrt(2_050_000 / (frame.width * frame.height))));
      renderer.setSize(frame.width, frame.height, false);
      room.render(frame.progress);
      return { pageBounds: room.pageBounds() };
    },
    async logo(image, isCurrent = () => true) { await room.setLogo(image, () => !signal.aborted && isCurrent()); },
    dispose() { closing?.dispose(); room.dispose(); },
  };
  async function buildClosing(): Promise<Adapter> {
    restoreNight(); room.invalidate(); room.render(1);
    closing = await createClosingRoom(canvas, slice, signal, room.shared);
    restoreClosing = captureRoom(room.shared.scene, room.shared.camera);
    const adapter: Adapter = {
      async warm(frame) {
        await closing!.warm({ ...frame, ratio: Math.min(frame.dpr, 1.25), mode: "room" });
        for (const dark of [false, true]) {
          for (const act of ["desk", "curl", "closing"] as const) {
            for (const progress of act === "closing" ? [.35, .545, .6, .95] : [.25, .6, .93]) {
              await context.slice();
              adapter.render({ ...frame, act, progress, dark });
              await context.fence();
            }
          }
        }
        restoreNight(); room.invalidate();
      },
      render(frame) {
        // At the album seam use exactly the final night pose and lighting.
        if (frame.act === "desk" && frame.progress === 0) return night.render({ ...frame, progress: 1 });
        if (room.shared.dusk) room.shared.dusk.restore(); restoreClosing!();
        base();
        const ratio = Math.min(frame.dpr, frame.low ? .76 : 1.5, Math.sqrt((frame.low ? 380000 : 1250000) / (frame.width * frame.height)));
        const clip = closing!.render({ ...frame, ratio, mode: frame.act === "closing" ? "room" : frame.act as "desk" | "curl" });
        return { clip };
      },
      print(image) { closing!.setPrint(image); },
      dispose() {},
    };
    return adapter;
  }
  return { night, buildClosing };
}
export const adapterKey = (act: HouseAct): HouseAct => act === "desk" || act === "curl" ? "closing" : act;
