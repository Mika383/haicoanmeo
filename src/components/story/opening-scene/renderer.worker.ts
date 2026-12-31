import { ACESFilmicToneMapping, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { Model } from "../night-room/model";
import { createOpeningScene } from "./scene";
import type { OpeningSize, OpeningTheme } from "./path";

type Frame = { type: "frame"; progress: number; size: OpeningSize; theme: OpeningTheme; low: boolean };
type Priority = { type:"priority"; active:boolean };
type Start = { type: "start"; canvas: OffscreenCanvas; size: OpeningSize; theme: OpeningTheme; logo: string };

function slice() {
  return new Promise<void>(resolve => setTimeout(resolve, 0));
}

function connect() {
  let active = false;
  async function idleSlice() {
    await slice();
    while (active) await new Promise<void>(resolve => setTimeout(resolve,35));
  }
  let draw: ((frame: Frame) => void) | undefined;
  const fail = (error: unknown) => {
    self.postMessage({ type: "fallback", reason: error instanceof Error ? error.message : String(error) });
  };
  async function start({ canvas, size, theme, logo }: Start) {
    await idleSlice();
    const context = canvas.getContext("webgl2", { alpha:false, antialias:true, powerPreference:"high-performance" });
    if (!context) throw new Error("WebGL 2 unavailable");
    const adapter = context.getExtension("WEBGL_debug_renderer_info");
    const gpu = adapter ? String(context.getParameter(adapter.UNMASKED_RENDERER_WEBGL)) : "unknown";
    const software = /swiftshader|llvmpipe|software|warp/i.test(gpu);
    const renderer = new WebGLRenderer({ canvas, context });
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    canvas.addEventListener("webglcontextlost", () => fail("WebGL context lost"), { once:true });
    const scene = new Scene();
    const camera = new PerspectiveCamera(40, 1, .045, 95);
    const model = new Model();
    const response = await fetch(logo);
    if (!response.ok) throw new Error("Opening logo unavailable");
    const bitmap = await createImageBitmap(await response.blob());
    const opening = await createOpeningScene(model,scene,bitmap,idleSlice).finally(() => bitmap.close());
    let resolution = "";
    function render(progress: number, size: OpeningSize, theme: OpeningTheme, low: boolean) {
      const limit = size.mobile ? (software ? 420 : 780) : (software ? 920 : 1560);
      const scale = Math.min(low ? .64 : 1.38, limit/size.width, (software ? 720 : 1080)/size.height);
      const width = Math.round(size.width*scale);
      const height = Math.round(size.height*scale);
      const key = width+"x"+height;
      if (key !== resolution) {
        renderer.setSize(width,height,false);
        resolution = key;
      }
      opening.update(camera,progress,size,theme);
      renderer.render(scene,camera);
    }
    // Compile and draw the actual panels, both lighting states, glass, each arrival and the deck exit.
    // The worker never swaps in while these poses are still preparing.
    const warm = [0,.086,.20,.29,.38,.44,.49,.54,.59,.65,.78,.90,.965,1];
    for (const palette of [theme, theme === "light" ? "dark" : "light"] as const) {
      for (const progress of warm) {
        await idleSlice();
        opening.update(camera,progress,size,palette);
        if (progress === 0 || progress === .38 || progress === .65) await renderer.compileAsync(scene,camera);
        render(progress,size,palette,false);
        const fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE,0);
        context.flush();
        if (fence) {
          let status: number;
          do {
            await slice();
            status = context.clientWaitSync(fence,0,0);
          } while (status === context.TIMEOUT_EXPIRED);
          context.deleteSync(fence);
          if (status === context.WAIT_FAILED) throw new Error("GPU warm-up failed");
        }
      }
    }
    render(0,size,theme,false);
    draw = ({ progress, size, theme, low }) => {
      const started = performance.now();
      render(progress,size,theme,low);
      self.postMessage({ type:"painted", progress, theme, elapsed:performance.now()-started,
        calls: renderer.info.render.calls, programs: renderer.info.programs?.length });
    };
    self.postMessage({ type:"ready", gpu, software, warm: warm.length*2, programs:renderer.info.programs?.length, samples:context.getParameter(context.SAMPLES) });
  }
  self.addEventListener("message", ({data}: MessageEvent<Start | Frame | Priority>) => {
    if (data.type === "start") void start(data).catch(fail);
    else if (data.type === "priority") active = data.active;
    else {
      try { draw?.(data); }
      catch (error) { fail(error); }
    }
  });
}
connect();

