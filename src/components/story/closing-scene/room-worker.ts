import { createClosingRoom, type RoomFrame } from "./room";

type Message = { canvas: OffscreenCanvas; frame: RoomFrame } | { frame: RoomFrame } | { print: ImageBitmap };
const scope = new AbortController();
let room: Awaited<ReturnType<typeof createClosingRoom>> | undefined;
let ready = false;
let print: ImageBitmap | undefined;

function yieldWork() {
  return new Promise<void>((resolve) => setTimeout(resolve, 18));
}

function fail() {
  scope.abort();
  print?.close();
  room?.dispose();
  self.postMessage({ type: "fallback" });
}

self.onmessage = async ({ data }: MessageEvent<Message>) => {
  if (scope.signal.aborted) return;
  try {
    if ("print" in data) {
      if (room) room.setPrint(data.print);
      else {
        print?.close();
        print = data.print;
      }
    } else if ("canvas" in data) {
      data.canvas.addEventListener("webglcontextlost", fail, { once: true });
      room = await createClosingRoom(data.canvas, yieldWork, scope.signal);
      if (print) {
        room.setPrint(print);
        print = undefined;
      }
      await room.warm(data.frame);
      ready = true;
      self.postMessage({ type: "ready" });
    } else if (ready && room) {
      const start = performance.now();
      const clip = room.render(data.frame);
      self.postMessage({ type: "paint", mode: data.frame.mode, progress: data.frame.progress, clip, elapsed: performance.now() - start });
    }
  } catch {
    fail();
  }
};
