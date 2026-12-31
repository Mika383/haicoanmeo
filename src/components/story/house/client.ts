"use client";

import { acts, type HouseAct, type HouseMessage, type HousePaint, type HouseReply, type HouseRequest, type HouseStats } from "./acts";

export type ShowRequest = Pick<HouseRequest, "act" | "progress" | "dark"> & Partial<HouseRequest>;
export type ShowResult = HousePaint | { status: "superseded" | "disposed" | "fallback" };
export interface HouseOptions {
  onPaint?(paint: HousePaint): void;
  onProgress?(progress: number): void;
  onReady?(ready: HouseAct[]): void;
  onWaiting?(act: HouseAct): void;
  onStats?(stats: HouseStats): void;
  onFallback?(reason: string): void;
}

export function connectHouse(host: HTMLElement, options: HouseOptions = {}) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;visibility:hidden";
  canvas.setAttribute("aria-hidden", "true");
  host.append(canvas);
  let worker: Worker | undefined;
  let started = false, disposed = false, failed = false, busy = false;
  let revision = 0;
  let flightRevision: number | undefined;
  let pending: { request: HouseRequest; revision: number } | undefined;
  let desired: ShowRequest | undefined;
  let requestedScrolling = false, requestedHidden = false;
  let latest: { revision: number; resolve(result: ShowResult): void } | undefined;
  const low = new Set<HouseAct>();
  const slow = new Map<HouseAct, number>();
  function send(message: HouseMessage, transfer: Transferable[] = []) { worker?.postMessage(message, transfer); }
  function fallback(reason: string) {
    if (failed || disposed) return;
    failed = true; busy = false; flightRevision = undefined;
    worker?.terminate();
    latest?.resolve({ status: "fallback" }); latest = undefined;
    options.onFallback?.(reason);
  }
  function pump() {
    if (busy || !pending || failed || disposed || !worker) return;
    const next = pending; pending = undefined; busy = true; flightRevision = next.revision;
    try {
      if (!started) {
        started = true;
        const surface = canvas.transferControlToOffscreen();
        send({ type: "start", canvas: surface, request: next.request }, [surface]);
      }
      send({ type: "show", ...next });
    } catch (error) { fallback(error instanceof Error ? error.message : String(error)); }
  }
  try {
    if (!canvas.transferControlToOffscreen || typeof Worker === "undefined") throw new Error("OffscreenCanvas unavailable");
    worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.onerror = event => fallback(event.message || "House worker failed");
    worker.onmessageerror = () => fallback("House worker message could not be decoded");
    worker.onmessage = ({ data }: MessageEvent<HouseReply>) => {
      if (disposed || failed) return;
      if (data.type === "fallback") { fallback(data.reason); return; }
      if (data.type === "progress") { options.onProgress?.(data.value); options.onReady?.(data.ready); options.onStats?.(data.stats); return; }
      if (data.type === "waiting") {
        if (data.revision === flightRevision) { busy = false; flightRevision = undefined; }
        options.onWaiting?.(data.act); pump(); return;
      }
      const { paint } = data;
      if (paint.revision === flightRevision) { busy = false; flightRevision = undefined; }
      canvas.style.visibility = "visible";
      options.onPaint?.(paint);
      const count = paint.elapsed > 25 ? (slow.get(paint.request.act) ?? 0) + 1 : 0;
      slow.set(paint.request.act, count);
      if (count >= 4) low.add(paint.request.act);
      // A worker draw precedes this task. Resolve on the following presentation tick.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (disposed || failed) return;
        if (latest?.revision === paint.revision) { latest.resolve(paint); latest = undefined; }
      }));
      pump();
    };
  } catch (error) {
    queueMicrotask(() => fallback(error instanceof Error ? error.message : String(error)));
  }
  function show(request: ShowRequest): Promise<ShowResult> {
    if (disposed || failed) return Promise.resolve({ status: disposed ? "disposed" : "fallback" });
    if (!acts.includes(request.act) || !Number.isFinite(request.progress)) return Promise.reject(new Error("Invalid house pose"));
    desired = request;
    const rect = host.getBoundingClientRect();
    const frame: HouseRequest = { width: Math.max(1, rect.width), height: Math.max(1, rect.height),
      dpr: window.devicePixelRatio || 1, ...request, low: request.low ?? low.has(request.act),
      progress: Math.min(1, Math.max(request.act === "night" ? -1 : 0, request.progress)) };
    latest?.resolve({ status: "superseded" });
    const next = ++revision;
    return new Promise(resolve => {
      latest = { revision: next, resolve }; pending = { request: frame, revision: next }; pump();
    });
  }
  const observer = new ResizeObserver(() => { if (desired) void show(desired); });
  observer.observe(host);
  const visibility = () => send({ type: "priority", scrolling: requestedScrolling, hidden: requestedHidden || document.hidden });
  document.addEventListener("visibilitychange", visibility);
  visibility();
  queueMicrotask(() => { if (!disposed) options.onProgress?.(0); });
  return {
    show,
    prefer(act: HouseAct) { send({ type: "prefer", act }); },
    priority(scrolling: boolean, hidden: boolean) { requestedScrolling = scrolling; requestedHidden = hidden; visibility(); },
    logo(url: string) { send({ type: "logo", url }); },
    print(bitmap: ImageBitmap, key?: string) { if (disposed || failed) bitmap.close(); else send({ type: "print", bitmap, key }, [bitmap]); },
    retainPrints(keys: string[]) { if (!disposed && !failed) send({ type: "retainPrints", keys }); },
    dispose() {
      if (disposed) return;
      disposed = true; observer.disconnect(); document.removeEventListener("visibilitychange", visibility);
      latest?.resolve({ status: "disposed" }); latest = undefined; pending = undefined;
      send({ type: "dispose" });
      const finishedWorker = worker;
      setTimeout(() => finishedWorker?.terminate(), 250);
      canvas.remove();
    },
  };
}
