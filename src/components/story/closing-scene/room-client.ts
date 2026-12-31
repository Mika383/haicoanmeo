import type { RoomFrame, RoomMode } from "./room";

export function makeRoomClient(host: HTMLElement, onPaint: (mode: RoomMode, progress: number, clip?: string) => void, onFailure: () => void) {
  if (!("transferControlToOffscreen" in HTMLCanvasElement.prototype) || !("Worker" in window)) return;
  const canvas = document.createElement("canvas");
  let worker: Worker | undefined;
  let size = { width: 0, height: 0 };
  let pending: RoomFrame | undefined;
  let sent: RoomFrame | undefined;
  let wanted: { progress: number; dark: boolean; mode: RoomMode } = { progress: 0, dark: false, mode: "desk" };
  let busy = true;
  let low = false;
  let disposed = false;
  let painted: RoomMode | undefined;
  const delay = window.setTimeout(fail, 18000);

  function dispose() {
    disposed = true;
    clearTimeout(delay);
    worker?.terminate();
    canvas.remove();
  }
  function fail() {
    if (disposed) return;
    dispose();
    onFailure();
  }
  function schedule() {
    if (disposed || !size.width || !size.height) return;
    const ratio = Math.min(devicePixelRatio, low ? .76 : 1.5, Math.sqrt((low ? 380000 : 1250000) / (size.width * size.height)));
    pending = { ...size, ...wanted, ratio };
    if (busy || JSON.stringify(pending) === JSON.stringify(sent)) return;
    sent = pending;
    busy = true;
    worker?.postMessage({ frame: sent });
  }
  return {
    resize(width: number, height: number) {
      size = { width, height };
      schedule();
    },
    frame(progress: number, dark: boolean, mode: RoomMode = "room") {
      wanted = { progress, dark, mode };
      schedule();
      if (worker || disposed || !pending) return;
      try {
        worker = new Worker(new URL("./room-worker.ts", import.meta.url), { type: "module" });
        worker.onerror = fail;
        worker.onmessage = ({ data }) => {
          if (data.type === "fallback") { fail(); return; }
          clearTimeout(delay);
          busy = false;
          if (data.type === "paint") {
            host.dataset.renderMs = String(Math.round(data.elapsed));
            if (data.elapsed > 25) low = true;
            if (painted !== data.mode || data.mode !== "room" || data.progress < .5) {
              painted = data.mode;
              onPaint(data.mode, data.progress, data.clip);
            }
          }
          schedule();
        };
        const surface = canvas.transferControlToOffscreen();
        host.append(canvas);
        worker.postMessage({ canvas: surface, frame: pending }, [surface]);
      } catch {
        fail();
      }
    },
    print(image: ImageBitmap) {
      if (!worker || disposed) image.close();
      else worker.postMessage({ print: image }, [image]);
    },
    dispose,
  };
}
