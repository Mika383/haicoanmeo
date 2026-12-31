import type { createNightRoom, RoomSize } from "./scene";

type Incoming =
  | { type: "start"; canvas: OffscreenCanvas; size: RoomSize; logo: string; dusk?: boolean }
  | { type: "frame"; progress: number; size: RoomSize; low: boolean }
  | { type: "priority"; scrolling: boolean; hidden: boolean }
  | { type: "logo"; logo: string };

const scope = new AbortController();
const channel = self;
let scene: Awaited<ReturnType<typeof createNightRoom>> | undefined;
let scrolling = false;
let hidden = false;
let logoRequest: AbortController | undefined;
let logoJob: Promise<ImageBitmap | null | undefined> | undefined;
let prepared = false;

function yieldTask() {
  const { port1, port2 } = new MessageChannel();
  return new Promise<void>((resolve) => {
    port1.onmessage = () => {
      port1.close();
      port2.close();
      resolve();
    };
    port2.postMessage(null);
  });
}

function publish(message: object) {
  channel.postMessage(message);
}

function stop() {
  scope.abort();
  logoRequest?.abort();
  scene?.dispose();
}

function fail() {
  if (scope.signal.aborted) return;
  publish({ type: "fallback" });
  stop();
}

function loadLogo(url: string) {
  logoRequest?.abort();
  const request = new AbortController();
  logoRequest = request;
  logoJob = (async () => {
    try {
      const response = await fetch(url, { signal: request.signal });
      if (!response.ok) return null;
      const blob = await response.blob();
      const bitmap = await createImageBitmap(blob);
      if (!request.signal.aborted) return bitmap;
      bitmap.close();
    } catch {
      if (!request.signal.aborted) return null;
    }
  })();
}

async function applyLogo(job: typeof logoJob) {
  const image = await job;
  if (image === undefined) return;
  const isCurrent = () => logoJob === job && !scope.signal.aborted;
  try {
    if (!scene || !isCurrent()) return;
    let changed: boolean;
    try {
      changed = await scene.setLogo(image, isCurrent);
    } catch {
      changed = isCurrent() && await scene.setLogo(null, isCurrent);
    }
    if (changed && prepared) publish({ type: "invalidate" });
  } finally {
    image?.close();
  }
}

async function start(message: Extract<Incoming, { type: "start" }>) {
  message.canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    fail();
  }, { signal: scope.signal });
  loadLogo(message.logo);
  const { createNightRoom } = await import("./scene");
  scene = await createNightRoom(message.canvas, {
    size: message.size,
    dusk: message.dusk,
    signal: scope.signal,
    async yieldWork() {
      await yieldTask();
      while (hidden && !scope.signal.aborted) {
        await new Promise((resolve) => setTimeout(resolve, 48));
      }
      if (scrolling && !scope.signal.aborted) {
        await new Promise((resolve) => setTimeout(resolve, 8));
      }
    },
  });
  if (scope.signal.aborted) return;
  const initialJob = logoJob;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const decoded = await Promise.race([initialJob?.then(() => true), new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), 120);
  })]);
  clearTimeout(timer);
  if (decoded && initialJob === logoJob) await applyLogo(initialJob);
  await scene.warmFirstFrame();
  if (scope.signal.aborted) return;
  prepared = true;
  publish({ type: "prepared", progress: 0, bounds: scene.pageBounds(), stats: scene.stats() });
  if (!decoded || initialJob !== logoJob) void applyLogo(logoJob).catch(fail);
}

channel.addEventListener("message", ({ data }: MessageEvent<Incoming>) => {
  if (scope.signal.aborted) return;
  try {
    switch (data.type) {
      case "start":
        void start(data).catch(fail);
        break;
      case "frame": {
        if (!scene || !prepared) break;
        const startTime = performance.now();
        scene.resize(data.size);
        if (data.low) scene.lowerQuality();
        scene.render(data.progress);
        publish({
          type: "painted", progress: data.progress, bounds: scene.pageBounds(),
          elapsed: performance.now() - startTime, stats: scene.stats(),
        });
        break;
      }
      case "priority":
        scrolling = data.scrolling;
        hidden = data.hidden;
        break;
      case "logo": {
        const previous = logoJob;
        loadLogo(data.logo);
        if (prepared) void applyLogo(logoJob).catch(fail);
        else if (previous) void previous.then((image) => image?.close());
        break;
      }
    }
  } catch {
    fail();
  }
});
