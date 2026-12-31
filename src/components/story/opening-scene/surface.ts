import type { OpeningSize, OpeningTheme } from "./path";

type Paint = { progress: number; theme: OpeningTheme; elapsed: number; calls: number; programs: number };
type Status = { type: string; reason?: string; gpu?: string; software?: boolean; warm?: number } & Partial<Paint>;

export function mountOpeningSurface(
  stage: HTMLElement,
  size: OpeningSize,
  theme: OpeningTheme,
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
  let busy = false;
  let ready = false;
  let dirty = true;
  let closed = false;
  let low = false;
  let slow = 0;
  let sentAt = 0;
  let currentlyActive = false;
  let idleTimer = 0;
  let deadline = window.setTimeout(() => fail("Worker preparation timed out"), 18000);
  function stop() {
    if (closed) return;
    closed = true;
    clearTimeout(deadline);
    clearTimeout(idleTimer);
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
    sentAt = performance.now();
    deadline = window.setTimeout(() => fail("Worker frame timed out"), 3000);
    worker.postMessage({type:"frame",progress,size,theme,low});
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
      slow = performance.now()-sentAt > 38 && dirty ? slow+1 : Math.max(0,slow-1);
      low ||= slow >= 3;
      if (data.theme === theme && Math.abs((data.progress ?? 0)-progress) < .045) {
        stage.setAttribute("data-painted","");
      }
      submit();
    }
  });
  try {
    const surface = canvas.transferControlToOffscreen();
    worker.postMessage({type:"start",canvas:surface,size,theme,logo:"/story/opening/mark.webp"},[surface]);
  } catch (error) {
    fail(String(error));
  }
  return {
    frame(next: number, dimensions: OpeningSize, palette: OpeningTheme) {
      if (closed || (next === progress && dimensions === size && palette === theme)) return;
      if (palette !== theme) stage.removeAttribute("data-painted");
      if (!ready && !closed && next !== progress) {
        if (!currentlyActive) {
          worker.postMessage({type:"priority",active:true});
          currentlyActive = true;
        }
        clearTimeout(idleTimer);
        idleTimer = window.setTimeout(() => {
          currentlyActive = false;
          worker.postMessage({type:"priority",active:false});
        },210);
      }
      progress = next;
      size = dimensions;
      theme = palette;
      dirty = true;
      submit();
    },
    dispose:stop,
  };
}

