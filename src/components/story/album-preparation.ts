import { setStoryScrollRestoration } from "./motion/runtime";

type Preparation = { percent: number; curtain: boolean } | null;
type EssentialTask = () => Promise<unknown>;

const curtainMedia =
  "(min-height: 590px) and (prefers-reduced-motion: no-preference)";

function imageCopy(image: HTMLImageElement, maxSize: number) {
  const canvas = document.createElement("canvas");
  const scale = Math.min(
    1,
    maxSize / Math.max(image.naturalWidth, image.naturalHeight),
  );
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) return Promise.resolve(null);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
}

async function decodeImage(image: HTMLImageElement, signal: AbortSignal) {
  try {
    await image.decode();
  } catch {
    return false;
  }
  if (signal.aborted) return false;
  image.dataset.albumDecoded = "";
  image.dispatchEvent(new Event("album:decoded", { bubbles: true }));
  return true;
}

export function prepareAlbum(
  root: HTMLDivElement,
  onProgress: (preparation: Preparation) => void,
  onReady: () => void,
  extraTasks: EssentialTask[] = [],
  settle: EssentialTask = async () => {},
) {
  const events = new AbortController();
  const { signal } = events;
  const html = document.documentElement;
  const main = root.querySelector<HTMLElement>("main");
  const index = root.querySelector<HTMLElement>(".story-index");
  const media = matchMedia(curtainMedia);
  const navigation = performance.getEntriesByType("navigation")[0] as
    PerformanceNavigationTiming | undefined;
  const positionKey = `story-position:${location.pathname}`;
  let restoreY = 0;
  if (navigation?.type === "reload" || navigation?.type === "back_forward") {
    try { restoreY = Math.max(0, Number(sessionStorage.getItem(positionKey)) || window.scrollY); } catch { restoreY = window.scrollY; }
  }
  if (restoreY > 0) root.dataset.albumRestoreY = String(restoreY);
  const hasHash = Boolean(location.hash) && restoreY === 0;
  const restoreMode = history.scrollRestoration;
  let holdingRestoration = restoreY > 0;
  if (holdingRestoration) setStoryScrollRestoration("manual");
  function restoreHistoryMode() {
    if (!holdingRestoration) return;
    holdingRestoration = false;
    setStoryScrollRestoration(restoreMode);
  }
  window.addEventListener("pagehide", () => {
    try { sessionStorage.setItem(positionKey, String(window.scrollY)); } catch { /* Optional per-tab restoration. */ }
  }, {signal});
  if (hasHash) window.scrollTo({ top: 0, behavior: "instant" });

  root.dataset.albumLoading = "";
  html.classList.add("is-preparing-album");
  if (main) main.inert = true;
  if (index) index.inert = true;

  const copies = new Map<HTMLImageElement, string>();
  const pending = new Map<HTMLImageElement, AbortController>();
  const started = new WeakSet<HTMLImageElement>();
  const lock = new AbortController();
  let ready = false;
  let showing = false;
  let complete = 0;

  function preventScroll(event: Event) {
    if (event instanceof WheelEvent && event.ctrlKey) return;
    if ("touches" in event && (event as TouchEvent).touches.length > 1) return;
    event.preventDefault();
  }
  const input = { passive: false, capture: true, signal: lock.signal };
  window.addEventListener("wheel", preventScroll, input);
  window.addEventListener("touchmove", preventScroll, input);
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (
        [
          " ",
          "PageUp",
          "PageDown",
          "Home",
          "End",
          "ArrowUp",
          "ArrowDown",
        ].includes(event.key)
      )
        event.preventDefault();
    },
    input,
  );

  if (hasHash) {
    window.addEventListener(
      "scroll",
      () => {
        if (window.scrollY) window.scrollTo({ top: 0, behavior: "instant" });
      },
      { signal: lock.signal },
    );
  }

  function unlock() {
    lock.abort();
    html.classList.remove("is-preparing-album");
    delete root.dataset.albumLoading;
    if (main) main.inert = false;
    if (index) index.inert = false;
  }

  async function copyForPaint(image: HTMLImageElement, maxWidth: number) {
    const blob = await imageCopy(image, maxWidth);
    if (!blob || signal.aborted || !root.contains(image)) return;
    const url = URL.createObjectURL(blob);
    copies.set(image, url);
    return url;
  }

  const nearAlbum = (image: HTMLImageElement) => !image.closest("[data-volume-motion] .album-leaf") ||
    Boolean(image.closest("[data-album-near]"));
  function loadBackground() {
    if (signal.aborted) return;
    for (const [image, request] of pending) {
      if (root.contains(image) && nearAlbum(image)) continue;
      request.abort();
      started.delete(image);
      image.removeAttribute("src");
      pending.delete(image);
    }
    for (const [image, url] of copies) {
      if (root.contains(image)) continue;
      URL.revokeObjectURL(url);
      copies.delete(image);
    }
    for (const image of root.querySelectorAll<HTMLImageElement>(
      "img[data-album-src]",
    )) {
      if (!ready && !image.closest("[data-album-near]")) continue;
      if (!nearAlbum(image)) {
        if (image.hasAttribute("src")) image.removeAttribute("src");
        delete image.dataset.albumDecoded;
        delete image.dataset.albumFailed;
        started.delete(image);
        continue;
      }
      if (started.has(image)) continue;
      if (!image.closest("[data-volume-motion]") && image.closest(".album-leaf")) {
        image.loading = "lazy";
        image.src = image.dataset.albumSrc!;
        started.add(image);
        continue;
      }
      if (pending.size >= 3) continue;
      const source = image.dataset.albumSrc;
      if (!source) continue;
      started.add(image);
      const request = new AbortController();
      pending.set(image, request);
      image.loading = "eager";
      image.fetchPriority = "low";
      image.src = source;
      void decodeImage(image, request.signal).then((decoded) => {
        if (pending.get(image) !== request) return;
        pending.delete(image);
        if (!decoded && !request.signal.aborted) {
          image.dataset.albumFailed = "";
          image.dispatchEvent(new Event("album:decoded", { bubbles: true }));
        }
        loadBackground();
      });
    }
  }

  root.addEventListener("album:vicinity", loadBackground, { signal });

  const essential: EssentialTask[] = [
    async () => {
      const text = root.textContent ?? "";
      await Promise.allSettled([
        document.fonts.load("500 1em Literata", text),
        document.fonts.load("italic 500 1em Literata", text),
      ]);
      await document.fonts.ready;
    },
    ...Array.from(
      root.querySelectorAll("[data-album-essential]"),
      (element) => async () => {
        if (
          !(element instanceof HTMLImageElement) ||
          !(await decodeImage(element, signal))
        )
          return;
        const mirror = element.dataset.albumMirror;
        if (mirror !== "logo" && mirror !== "motif") return;
        const url = await copyForPaint(element, 1060);
        if (!url) return;
        root.style.setProperty(
          mirror === "logo" ? "--story-logo" : "--story-motif",
          `url("${url}")`,
        );
        root.style.setProperty(`--album-${mirror}-visibility`, "1");
      },
    ),
    ...extraTasks,
  ];
  const essentialImages = new WeakSet(root.querySelectorAll<HTMLImageElement>("img[data-album-essential]"));

  function loadEditedPhotos() {
    if (!ready || signal.aborted) return;
    for (const image of root.querySelectorAll<HTMLImageElement>("img[data-album-essential]")) {
      if (essentialImages.has(image)) continue;
      essentialImages.add(image);
      void Promise.resolve().then(() => {
        if (root.contains(image)) return decodeImage(image, signal);
      });
    }
    loadBackground();
  }

  function publish() {
    if (ready || !showing) return;
    onProgress({
      percent: Math.floor((100 * complete) / essential.length),
      curtain:
        !hasHash && !location.hash && media.matches && window.scrollY <= 1,
    });
  }

  function finish() {
    if (ready || signal.aborted) return;
    ready = true;
    clearTimeout(deadline);
    clearTimeout(reveal);
    unlock();
    try {
      onProgress(null);
      onReady();
      restoreHistoryMode();
    } finally {
      loadBackground();
    }
  }

  const deadline = window.setTimeout(finish, 9000);
  const reveal = window.setTimeout(() => {
    showing = true;
    publish();
  }, 150);
  media.addEventListener("change", publish, { signal: lock.signal });
  window.addEventListener("scroll", publish, {
    passive: true,
    signal: lock.signal,
  });
  window.addEventListener(
    "pagehide",
    (event) => {
      if (event.persisted) finish();
    },
    { signal: lock.signal },
  );
  window.addEventListener(
    "pageshow",
    (event) => {
      if (event.persisted) finish();
    },
    { signal: lock.signal },
  );

  for (const task of essential) {
    void Promise.resolve()
      .then(task)
      .catch(() => {})
      .then(() => {
        complete += 1;
        if (complete === essential.length && !ready && !signal.aborted) {
          void settle().catch(() => {}).then(finish);
        } else publish();
      });
  }

  return {
    loadBackground,
    loadEditedPhotos,
    destroy() {
      events.abort();
      clearTimeout(deadline);
      clearTimeout(reveal);
      if (!ready) unlock();
      restoreHistoryMode();
      for (const request of pending.values()) request.abort();
      for (const url of copies.values()) URL.revokeObjectURL(url);
    },
  };
}
