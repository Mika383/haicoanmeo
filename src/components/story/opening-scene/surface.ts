import type { OpeningFrame } from "./renderer.worker";
import type { OpeningSize, OpeningTheme } from "./path";

type Paint = { progress: number; theme: OpeningTheme };
type Status = { type: string; reason?: string } & Partial<Paint>;

export function mountOpeningSurface(
  stage: HTMLElement,
  size: OpeningSize,
  theme: OpeningTheme,
  logo: string,
  onStatus?: (status: Status) => void,
) {
  const canvas = document.createElement("canvas");
  if (!canvas.transferControlToOffscreen || typeof Worker !== "function") {
    onStatus?.({type:"fallback",reason:"OffscreenCanvas or Worker unavailable"});
    return;
  }
  let worker: Worker;
  try {
    worker = new Worker(new URL("./renderer.worker.ts", import.meta.url), { type:"module" });
  } catch (error) {
    onStatus?.({type:"fallback",reason:String(error)});
    return;
  }
  canvas.className = "os-canvas";
  canvas.setAttribute("aria-hidden","true");
  stage.prepend(canvas);
  let progress = 0;
  let sample={time:0,moving:false,tug:0,poster:false};
  const payload=(): OpeningFrame=>({type:"frame",progress,width:size.width,height:size.height,dpr:1,theme,dark:theme==="dark",...sample});
  let busy = false;
  let ready = false;
  let dirty = true;
  let closed = false;
  let deadline = window.setTimeout(() => fail("Worker preparation timed out"), 24000);
  function stop() {
    if (closed) return;
    closed = true;
    clearTimeout(deadline);
    worker.terminate();
    stage.removeAttribute("data-painted");
    canvas.remove();
  }
  function fail(reason: string) {
    stop();
    onStatus?.({type:"fallback",reason});
  }
  function submit() {
    if (!ready || !dirty || busy || closed) return;
    busy = true;
    dirty = false;
    deadline = window.setTimeout(() => fail("Worker frame timed out"), 3000);
    worker.postMessage(payload());
  }
  worker.addEventListener("error", event => {
    event.preventDefault();
    fail(event.message || "Opening worker failed to load");
  });
  worker.addEventListener("messageerror", () => fail("Worker message failed"));
  worker.addEventListener("message", ({data}: MessageEvent<Status>) => {
    onStatus?.(data);
    if (data.type === "fallback") {
      stop();
      return;
    }
    if (data.type === "ready") {
      clearTimeout(deadline);
      ready = true;
      submit();
    }
    if (data.type === "painted") {
      clearTimeout(deadline);
      busy = false;
      if (data.theme === theme && Math.abs((data.progress ?? 0)-progress) < .045) {
        stage.setAttribute("data-painted","");
      }
      submit();
    }
  });
  try {
    const surface = canvas.transferControlToOffscreen();
    worker.postMessage({type:"start",canvas:surface,first:payload(),logo},[surface]);
  } catch (error) {
    fail(String(error));
  }
  return {
    frame(next: number, dimensions: OpeningSize, palette: OpeningTheme, state: typeof sample) {
      if (closed||(next===progress&&dimensions===size&&palette===theme&&sample.time===state.time&&sample.moving===state.moving&&sample.tug===state.tug&&sample.poster===state.poster)) return;
      if (palette !== theme) stage.removeAttribute("data-painted");
      progress = next;
      size = dimensions;
      theme = palette;
      sample = state;
      dirty = true;
      submit();
    },
    dispose:stop,
  };
}

