import { Model } from "../night-room/model";
import { openLetterRenderer, type Shot } from "./scene";

export type PaintRequest = {
  type: "frame";
  shot: Shot;
  revision: number;
  low: boolean;
};
type Start = { type: "start"; canvas: OffscreenCanvas; shot: Shot; logo: string };
export type PaintResult = Awaited<ReturnType<typeof openLetterRenderer>>["paint"];

const channel = self as unknown as {
  postMessage(message: object): void;
  addEventListener(type: "message", callback: (event: MessageEvent<PaintRequest | Start>) => void): void;
};
let renderer: Awaited<ReturnType<typeof openLetterRenderer>> | undefined;
let failed = false;

function fallback() {
  if (failed) return;
  failed = true;
  channel.postMessage({ type: "fallback" });
}

async function start({ canvas, shot, logo }: Start) {
  canvas.addEventListener("webglcontextlost", fallback, { once: true });
  const stamp = await fetch(logo).then((response) => response.ok ? response.blob() : null)
    .then((blob) => blob && createImageBitmap(blob)).catch(() => null);
  try {
    renderer = await openLetterRenderer(canvas, new Model(), stamp, shot, () => {
      channel.postMessage({ type: "supported" });
    });
    channel.postMessage({ type: "ready" });
  } finally {
    stamp?.close();
  }
}

channel.addEventListener("message", ({ data }) => {
  if (failed) return;
  if (data.type === "start") {
    void start(data).catch(fallback);
    return;
  }
  if (!renderer) return;
  try {
    const startTime = performance.now();
    const projection = renderer.paint(data.shot, data.low);
    channel.postMessage({
      type: "painted", shot: data.shot, revision: data.revision,
      elapsed: performance.now() - startTime, ...projection,
    });
  } catch {
    fallback();
  }
});
