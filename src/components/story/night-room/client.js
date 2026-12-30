export function connectNightRoom(stage, initial, onPaint, onFallback) {
  const canvas = document.createElement("canvas");
  canvas.className = "night-room-canvas";
  if (!canvas.transferControlToOffscreen) {
    onFallback();
    return;
  }

  const worker = new Worker(new URL("./room-worker.ts", import.meta.url), { type: "module" });
  const context = new AbortController();
  const { signal } = context;
  let prepared = false;
  let inflight = false;
  let dirty = false;
  let request;
  let inflightRequest;
  let requestedLow = false;
  let slowFrames = 0;
  let sentAt = 0;
  let firstFrameTimer;
  let firstFrame = false;

  function dispose(keepFrame = false) {
    if (signal.aborted) return;
    context.abort();
    clearTimeout(firstFrameTimer);
    worker.terminate();
    if (!keepFrame) canvas.remove();
    return canvas;
  }

  function fallback(event) {
    event?.preventDefault();
    dispose();
    onFallback();
  }

  function submit() {
    if (!prepared || inflight || !dirty || !request || signal.aborted) return;
    dirty = false;
    inflight = true;
    inflightRequest = request;
    sentAt = performance.now();
    worker.postMessage({ type: "frame", ...request, low: requestedLow });
  }

  worker.addEventListener("error", fallback, { signal });
  worker.addEventListener("messageerror", fallback, { signal });
  worker.addEventListener("message", ({ data }) => {
    if (data.type === "fallback") fallback();
    if (data.type === "prepared") {
      prepared = true;
      if (!request || (request.progress === 0 && request.size === initial.size)) {
        onPaint({ ...data, initialSize: initial.size });
      }
      submit();
    }
    if (data.type === "invalidate" && request) {
      dirty = true;
      submit();
    }
    if (data.type === "painted") {
      inflight = false;
      firstFrame = true;
      clearTimeout(firstFrameTimer);
      firstFrameTimer = undefined;
      if (request && inflightRequest.size === request.size) {
        const delay = performance.now() - sentAt;
        if (!requestedLow && dirty) {
          slowFrames = delay > 32 || data.elapsed > 20
            ? slowFrames + 1
            : Math.max(0, slowFrames - 1);
          requestedLow = slowFrames >= 3;
        }
        if (Math.abs(request.progress - data.progress) < 0.025) onPaint(data);
      }
      submit();
    }
  }, { signal });

  try {
    const surface = canvas.transferControlToOffscreen();
    stage.prepend(canvas);
    worker.postMessage({ type: "start", canvas: surface, ...initial }, [surface]);
  } catch {
    fallback();
    return;
  }

  return {
    frame(progress, size) {
      if (request?.progress === progress && request.size === size) return;
      if (!firstFrame && firstFrameTimer === undefined) {
        firstFrameTimer = setTimeout(fallback, 8000);
      }
      request = { progress, size };
      dirty = true;
      submit();
    },
    pause() {
      clearTimeout(firstFrameTimer);
      firstFrameTimer = undefined;
      request = undefined;
      dirty = false;
    },
    priority(scrolling, hidden = document.hidden) {
      if (!signal.aborted) worker.postMessage({ type: "priority", scrolling, hidden });
    },
    logo(logo) {
      if (!signal.aborted) worker.postMessage({ type: "logo", logo });
    },
    dispose,
  };
}
