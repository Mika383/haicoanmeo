import { buildOpening } from "./opening";
import { WebGLRenderer } from "three";
import { acts, type HouseAct, type HouseMessage, type HouseReply, type HouseRequest, type HouseStats } from "./acts";
import { adapterKey, buildDesk, buildNight, type Adapter, type BuildContext } from "./adapters";
import { createDevice } from "./device";
import { disposeTexturePool, enableTexturePool } from "./texture-pool";

const scope = new AbortController();
const adapters = new Map<HouseAct, { adapter: Adapter; device: ReturnType<typeof createDevice> }>();
const devices = new Set<ReturnType<typeof createDevice>>();
let renderer: WebGLRenderer;
let canvas: OffscreenCanvas;
let pending: { request: HouseRequest; revision: number } | undefined;
let current: HouseRequest;
let preferred: HouseAct = "letter";
let scrolling = false, hidden = false, failed = false, warming = false;
let scrollStarted = 0;
let optionalWork = false;
let captureShared: (() => () => void) | undefined;
let openingBuild: Awaited<ReturnType<typeof buildOpening>> | undefined;
let nightBuild: Awaited<ReturnType<typeof buildNight>> | undefined;
let stamp: ImageBitmap | null = null;
let print: ImageBitmap | undefined;
const albumPrints = new Map<string, ImageBitmap>();
let logoRevision = 0;
let logoUrl = "/brand/logo-icon.webp";
const retiredStamps: ImageBitmap[] = [];
const buildMs: HouseStats["buildMs"] = {};
let lastPaintMs = 0, preparationMs = 0;
const started = performance.now();
const reply = (message: HouseReply) => self.postMessage(message);
const turns: (() => void)[] = [];
const channel = new MessageChannel();
channel.port1.onmessage = () => turns.shift()?.();
/** A bare yield skips the 4 ms floor that browsers put on nested timers. */
const pause = (ms = 0) => new Promise<void>(resolve => {
  if (ms) setTimeout(resolve, ms);
  else { turns.push(resolve); channel.port2.postMessage(0); }
});
function fail(error: unknown) {
  if (failed || scope.signal.aborted) return;
  failed = true;
  reply({ type: "fallback", reason: error instanceof Error ? error.message : String(error) });
  scope.abort();
}
function stats(): HouseStats {
  return { programs: renderer.info.programs?.length ?? 0, textures: renderer.info.memory.textures,
    geometries: renderer.info.memory.geometries, buildMs: { ...buildMs }, lastPaintMs, preparationMs };
}
const displayKey = (request: HouseRequest) => request.album ? "night" : adapterKey(request.act);
function readyActs() { return acts.filter(act => adapters.has(adapterKey(act))); }
function paintPending() {
  if (!pending || hidden || failed) return;
  const boundary = pending.request.act === "clock" && pending.request.progress === 0;
  const entry = adapters.get(boundary ? "letter" : displayKey(pending.request));
  if (!entry) return;
  const { request, revision } = pending;
  pending = undefined;
  // A ready room may paint between closing warm-up slices. Put the draft pose back afterwards.
  const restoreDraft = warming ? captureShared?.() : undefined;
  entry.device.presenting(true, request);
  try {
    const start = performance.now();
    const projection = entry.adapter.render(boundary ? { ...request, act: "letter", progress: 1 } : request);
    if (boundary) projection.sky = { family: "desk", visible: false, dark: request.dark,
      cleared: false, hasSky: false, rollOut: false, letterAirCover: 1 };
    lastPaintMs = performance.now() - start;
    current = request;
    reply({ type: "paint", paint: { request, revision, elapsed: lastPaintMs,
      ratio: renderer.getPixelRatio(), ...projection, stats: stats() } });
  } catch (error) { fail(error); }
  finally { entry.device.presenting(false); restoreDraft?.(); }
}
async function slice() {
  await pause();
  scope.signal.throwIfAborted();
  paintPending();
  const defer = () => {
    if (!scrolling) return false;
    const waitingForScene = pending && displayKey(pending.request);
    return !waitingForScene || adapters.has(waitingForScene) || performance.now() - scrollStarted < 500 ||
      (optionalWork && waitingForScene !== "closing");
  };
  while (hidden || defer()) {
    await pause(hidden ? 80 : 24);
    scope.signal.throwIfAborted();
    paintPending();
  }
}
async function fence() {
  const gl = renderer.getContext();
  if (!("fenceSync" in gl)) throw new Error("WebGL 2 required");
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!sync) { if (gl.isContextLost()) throw new Error("WebGL context lost"); return; }
  gl.flush();
  try {
    let status = gl.clientWaitSync(sync, 0, 0);
    while (status === gl.TIMEOUT_EXPIRED) { await pause(1); await slice(); status = gl.clientWaitSync(sync, 0, 0); }
    if (status === gl.WAIT_FAILED || gl.isContextLost()) throw new Error("GPU fence failed");
  } finally { gl.deleteSync(sync); }
}
async function warmTransitions() {
  // Shadow depth programs also depend on the previous render's light state.
  // Exercise real cross-act changes, not just poses within one light family.
  const poses: [HouseAct, number][] = [["opening", .79], ["letter", 0], ["clock", .2], ["night", 1],
    ["night", -.4], ["desk", .5], ["curl", .6], ["closing", .545]];
  warming = true;
  for (const before of poses) {
    for (const after of poses) {
      for (const [act, progress] of [before, after]) {
        await slice();
        const entry = adapters.get(adapterKey(act))!;
        entry.device.presenting(false);
        entry.adapter.render({ ...current, act, progress });
        await fence();
      }
    }
  }
  warming = false;
}

async function prepare() {
  while (adapters.size < 5 && !failed) {
    await slice();
    const nearest = ["opening", "letter", "clock", "night", "closing"] as const;
    const target = nearest.indexOf(adapterKey(preferred) as typeof nearest[number]);
    let key = [...nearest].sort((a, b) => Math.abs(nearest.indexOf(a) - target) - Math.abs(nearest.indexOf(b) - target))
      .find(act => !adapters.has(act))!;
    if (key === "closing" && !adapters.has("night")) key = "night";
    if (key === "clock" && !adapters.has("letter")) key = "letter";
    if (key === "letter" && !adapters.has("opening")) key = "opening";
    optionalWork = key === "closing";
    const start = performance.now();
    const assetVersion = logoRevision;
    const device = key === "closing" ? adapters.get("night")!.device : key === "letter" ? adapters.get("opening")!.device : createDevice(renderer);
    devices.add(device);
    const context: BuildContext = { canvas, renderer: device.renderer, signal: scope.signal, slice, fence,
      shared(capture) { captureShared = capture; } };
    const initial = { ...current, act: key };
    warming = true;
    let adapter: Adapter;
    if (key === "opening") {
      openingBuild = await buildOpening(context, stamp); adapter = openingBuild.adapter;
    } else if (key === "letter") adapter = openingBuild!.buildLetter();
    else if (key === "night") {
      nightBuild = await buildNight(context, initial, stamp);
      adapter = nightBuild.night;
    } else if (key === "closing") adapter = await nightBuild!.buildClosing();
    else adapter = await buildDesk(key, context, stamp);
    await adapter.warm(initial);
    optionalWork = false;
    if (assetVersion !== logoRevision) {
      const applyVersion = logoRevision;
      await adapter.logo?.(stamp, () => applyVersion === logoRevision);
    }
    warming = false;
    for (const retired of retiredStamps.splice(0)) retired.close();
    adapters.set(key, { adapter, device });
    if (key === "night") {
      for (const [id, bitmap] of albumPrints) adapter.print?.(bitmap, id);
      albumPrints.clear();
    }
    if (key === "closing" && print) { adapter.print?.(print); print = undefined; }
    buildMs[key] = performance.now() - start;
    if (key === "closing") buildMs.desk = buildMs.curl = buildMs[key];
    if (adapters.size === 5) {
      optionalWork = true;
      await warmTransitions();
      optionalWork = false;
      preparationMs = performance.now() - started;
    }
    reply({ type: "progress", value: readyActs().length / acts.length, ready: readyActs(), stats: stats() });
    paintPending();
  }
}
async function logo(url: string) {
  const revision = ++logoRevision;
  const image = await fetch(url, { signal: scope.signal }).then(response => response.ok ? response.blob() : null)
    .then(blob => blob ? createImageBitmap(blob) : null).catch(() => null);
  if (revision !== logoRevision || scope.signal.aborted) { image?.close(); return; }
  const previous = stamp; stamp = image;
  if (previous) { if (warming) retiredStamps.push(previous); else previous.close(); }
  await adapters.get("letter")?.adapter.logo?.(image, () => revision === logoRevision);
  await adapters.get("night")?.adapter.logo?.(image, () => revision === logoRevision);
  if (current) { pending ??= { request: current, revision: 0 }; paintPending(); }
}
self.onmessage = ({ data }: MessageEvent<HouseMessage>) => {
  if (scope.signal.aborted) { if (data.type === "print") data.bitmap.close(); return; }
  try {
    if (data.type === "start") {
      canvas = data.canvas; current = data.request; preferred = current.act;
      canvas.addEventListener("webglcontextlost", () => fail(new Error("WebGL context lost")), { once: true });
      const context = canvas.getContext("webgl2", { alpha: true, antialias: true, powerPreference: "high-performance" });
      if (!context) throw new Error("WebGL 2 unavailable");
      renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
      enableTexturePool();
      const initialLogoRevision = logoRevision;
      void fetch(logoUrl, { signal: scope.signal }).then(r => r.ok ? r.blob() : null)
        .then(blob => blob ? createImageBitmap(blob) : null).catch(() => null)
        .then(image => { if (initialLogoRevision === logoRevision) { stamp?.close(); stamp = image; } else image?.close(); return prepare(); }).catch(fail);
    } else if (data.type === "show") {
      pending = data; preferred = data.request.act;
      if (hidden || !adapters.has(displayKey(data.request))) reply({ type: "waiting", act: data.request.act, revision: data.revision });
      paintPending();
    } else if (data.type === "prefer") preferred = data.act;
    else if (data.type === "priority") {
      if (data.scrolling && !scrolling) scrollStarted = performance.now();
      scrolling = data.scrolling; hidden = data.hidden; paintPending();
    }
    else if (data.type === "logo") { logoUrl = data.url; if (renderer) void logo(data.url).catch(fail); }
    else if (data.type === "print") {
      const entry = adapters.get(data.key ? "night" : "closing");
      if (entry) entry.adapter.print?.(data.bitmap, data.key);
      else if (data.key) { albumPrints.get(data.key)?.close(); albumPrints.set(data.key, data.bitmap); }
      else { print?.close(); print = data.bitmap; }
    } else if (data.type === "retainPrints") {
      adapters.get("night")?.adapter.retainPrints?.(data.keys);
      for (const [id, bitmap] of albumPrints) if (!data.keys.includes(id)) { bitmap.close(); albumPrints.delete(id); }
    } else if (data.type === "dispose") {
      scope.abort();
      for (const { adapter } of adapters.values()) adapter.dispose();
      for (const device of devices) device.dispose();
      for (const bitmap of albumPrints.values()) bitmap.close();
      albumPrints.clear();
      stamp?.close(); for (const retired of retiredStamps) retired.close(); print?.close(); disposeTexturePool(); renderer?.dispose(); self.close();
    }
  } catch (error) { fail(error); }
};
