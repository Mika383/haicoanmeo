import { projectPaper } from "../letter-scene/projection";
import { createNightRail } from "../motion/night-rail";
import { createAlbumPrinter } from "./album-print";
import { smooth, unit, type journeyAt } from "./journey";
import { staticAlbumProjection, type AlbumCorners, type AlbumPose } from "./album-camera";
import type { HousePaint } from "./acts";
import type { HomepageHouse } from "./home";

type Pages = [HTMLElement, HTMLElement];

export function mountAlbumVolume(root: HTMLElement, house: HomepageHouse, changed: () => void) {
  const find = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  const book = find("#timeline");
  const stage = find(".book-stage");
  const thanks = find("#thanks");
  const ending = find("#ending");
  const entrance = find(".album-entrance");
  entrance.hidden = false;
  const poster = find(".house-poster");
  const hint = find(".album-entrance-hint");
  const intro = find('[data-album-leaf="intro"]');
  const flower = find('[data-album-leaf="flower"]');
  const controls = find(".timeline-controls");
  const rail = createNightRail(root, stage);
  const printer = createAlbumPrinter();
  const printing = new Set<string>();
  const uploaded = new Set<string>();
  const revisions = new WeakMap<HTMLElement, number>();
  const layer = new Map<HTMLElement, string>();
  const events = new AbortController();
  const requestIdle = window.requestIdleCallback?.bind(window) ?? ((task: () => void) => window.setTimeout(task, 16));
  const cancelIdle = window.cancelIdleCallback?.bind(window) ?? window.clearTimeout.bind(window);
  let sides: Pages[] = [];
  let portrait = false, active = -1, wheelDirection = 1;
  let idle = 0, width = 0, height = 0, dark = false;
  let keep: HTMLElement[] = [];
  let busy = false, generation = 0, lastScroll = -Infinity, resumePrint = 0;
  window.addEventListener("scroll", () => { lastScroll = performance.now(); }, { passive: true, signal: events.signal });
  const memoryPages = () => [...book.querySelectorAll<HTMLElement>("[data-memories] > li")];
  function refresh() {
    width = stage.clientWidth; height = stage.clientHeight;
    const nextPortrait = width / height < .8;
    const memories = memoryPages();
    const pages = [intro, ...memories];
    if (!nextPortrait && pages.length % 2 === 0) pages.push(flower);
    pages.push(ending);
    sides = nextPortrait ? pages.map(page => [flower, page]) : pages.reduce<Pages[]>((result, page, index) => {
      if (index % 2 === 0) result.push([page, pages[index+1]]);
      return result;
    }, []);
    portrait = nextPortrait;
    stage.toggleAttribute("data-album-portrait", portrait);
    const h = portrait ? Math.min(height * .88, width * .93 * 1.30) : Math.min(height * .88, width * .93 * .64);
    stage.style.setProperty("--leaf-height", `${Math.round(h)}px`);
    stage.style.setProperty("--leaf-width", `${Math.round(h * .767)}px`);
    for (const [left, right] of sides) {
      left.dataset.albumSide = "left"; right.dataset.albumSide = "right";
    }
    for (const page of [intro, ...memories, flower, ending]) {
      if (!layer.has(page)) page.inert = true;
      fitCopy(page);
    }
    ++generation;
    return sides.length;
  }
  function fitCopy(page: HTMLElement) {
    const summary = page.querySelector<HTMLElement>(".memory-card-summary, .ending-copy p");
    if (!summary) return;
    const body = summary.parentElement!;
    const style = getComputedStyle(page);
    const card = page.querySelector<HTMLElement>(".memory-card");
    const photo = page.querySelector<HTMLElement>("[data-print-photo]");
    const herb = page.querySelector<HTMLElement>(".memory-pressed-flower");
    const gap = card ? parseFloat(getComputedStyle(card).rowGap) || 0 : 20;
    const columns = card && getComputedStyle(card).display === "grid";
    const imageHeight = photo && getComputedStyle(photo).display !== "none" ? photo.offsetHeight : 0;
    const room = page.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
      - (columns ? 0 : imageHeight + (imageHeight ? gap : 0)) - (herb ? herb.offsetHeight + gap : 0);
    const other = [...body.children].filter(child => child !== summary).reduce((total, child) => total + (child as HTMLElement).offsetHeight, 0);
    const line = parseFloat(getComputedStyle(summary).lineHeight);
    const lines = Math.max(1, Math.floor((room - other - line * .9 - 12) / line));
    summary.style.setProperty("--summary-lines", String(lines));
  }
  const keyFor = (page: HTMLElement) => `${generation}/${Number(dark)}/${page.dataset.albumLeaf}/${revisions.get(page) ?? 0}`;
  function schedulePrint() {
    if (busy || idle || events.signal.aborted) return;
    idle = requestIdle(printNext, { timeout: 125 });
  }
  function photosReady(page: HTMLElement) {
    const image = page.querySelector<HTMLImageElement>("img[data-album-src]");
    return !image || image.hasAttribute("data-album-decoded") || image.hasAttribute("data-album-failed");
  }
  function printNext() {
    idle = 0;
    if (performance.now() - lastScroll < 180) {
      clearTimeout(resumePrint); resumePrint = window.setTimeout(schedulePrint, 190); return;
    }
    const page = keep.find(item => photosReady(item) && !uploaded.has(keyFor(item)) && !printing.has(keyFor(item)));
    if (!page || events.signal.aborted) return;
    const key = keyFor(page);
    busy = true; printing.add(key);
    void printer(page).then(bitmap => {
      if (bitmap && !events.signal.aborted && keep.includes(page) && key === keyFor(page)) {
        uploaded.add(key); house.print(bitmap, key); changed();
      } else bitmap?.close();
    }).catch(() => {
      // Keep the real page visible if a photo cannot be read into a bitmap.
    }).finally(() => {
      busy = false;
      if (uploaded.has(key) || key !== keyFor(page) || !keep.includes(page)) {
        printing.delete(key);
      }
      schedulePrint();
    });
  }
  function queuePrint(spread: number, onscreen: boolean) {
    if (!onscreen) {
      if (keep.length) {
        for (const page of keep) page.removeAttribute("data-album-near");
        keep = []; uploaded.clear(); printing.clear(); house.retainPrints([]);
        root.dispatchEvent(new Event("album:vicinity"));
      }
      return;
    }
    const vicinity = [spread, spread + wheelDirection, spread - wheelDirection, spread + 2 * wheelDirection, spread - 2 * wheelDirection];
    const next = [...new Set(vicinity.flatMap(index => sides[index] ?? []))];
    if (next.length === keep.length && next.every((page, index) => page === keep[index]) &&
      [...uploaded].every(key => next.some(page => keyFor(page) === key))) return;
    const moved = next.some(page => !keep.includes(page)) || keep.some(page => !next.includes(page));
    if (moved) for (const page of keep) if (!next.includes(page)) page.removeAttribute("data-album-near");
    keep = next;
    if (moved) {
      for (const page of keep) page.setAttribute("data-album-near", "");
      // Decoding may read layout. Queue outside the worker paint message.
      queueMicrotask(() => { if (!events.signal.aborted) root.dispatchEvent(new Event("album:vicinity")); });
    }
    const keys = keep.map(keyFor);
    for (const key of uploaded) if (!keys.includes(key)) uploaded.delete(key);
    for (const key of printing) if (!keys.includes(key)) printing.delete(key);
    house.retainPrints(keys);
    schedulePrint();
  }
  function updatePhoto(image: HTMLImageElement) {
    const print = image.closest<HTMLElement>("[data-print-photo]");
    print?.toggleAttribute("data-tall-print", image.naturalWidth > 0 && image.naturalWidth < image.naturalHeight * .92);
  }
  function invalidate(page: HTMLElement) {
    revisions.set(page, (revisions.get(page) ?? 0) + 1);
    changed(); schedulePrint();
  }
  stage.addEventListener("album:decoded", event => {
    if (!(event.target instanceof HTMLImageElement)) return;
    updatePhoto(event.target);
    const page = event.target.closest<HTMLElement>(".album-leaf");
    if (page) { fitCopy(page); invalidate(page); }
  }, { signal: events.signal });
  const mutation = new MutationObserver(records => {
    const changedPages = new Set<HTMLElement>();
    for (const record of records) {
      const element = record.target instanceof Element ? record.target : record.target.parentElement;
      const page = element?.closest<HTMLElement>(".album-leaf");
      if (page) changedPages.add(page);
    }
    for (const page of changedPages) { fitCopy(page); invalidate(page); }
  });
  mutation.observe(book, { subtree: true, childList: true, characterData: true, attributes: true,
    attributeFilter: ["data-album-src", "src", "data-tall-print"] });
  book.querySelectorAll<HTMLImageElement>("[data-print-photo] img").forEach(updatePhoto);

  function show(page: HTMLElement, points: AlbumCorners, flat: boolean, opacity = 1, clip = "") {
    const transform = projectPaper(points, page.offsetWidth, page.offsetHeight);
    const signature = `${transform}/${flat}/${opacity}/${clip}`;
    if (layer.get(page) === signature) return;
    layer.set(page, signature);
    page.style.transform = transform;
    page.style.opacity = String(opacity);
    page.style.clipPath = clip;
    page.toggleAttribute("data-album-shown", true);
    page.toggleAttribute("data-album-flat", flat);
    page.inert = !flat;
  }
  function hide(page: HTMLElement) {
    page.inert = true;
    page.removeAttribute("data-album-shown");
    page.removeAttribute("data-album-flat");
    page.style.removeProperty("transform");
    page.style.removeProperty("opacity");
    page.style.removeProperty("clip-path");
    layer.delete(page);
  }
  function render(position: ReturnType<typeof journeyAt>, frame?: HousePaint): AlbumPose | undefined {
    if (events.signal.aborted || !sides.length) return;
    const { act, unfold, close, spread, turn, memoriesFlat, thanksFlat } = position;
    const zoom = close > 0 ? 1 - close / .28 : unfold;
    const reading = act === "desk" || act === "curl";
    if (active !== spread && active >= 0) wheelDirection = Math.sign(spread - active);
    active = spread;
    dark = root.dataset.theme === "dark";
    const albumFrame = frame?.album && frame.request.album;
    const compatible = albumFrame && (!frame.printed || albumFrame.spread === spread);
    const projection = compatible ? frame.album : reading ? staticAlbumProjection(width, height, zoom) : undefined;
    if (reading && !compatible && projection) {
      const original = staticAlbumProjection(width, height, 0).right;
      const right = projection.right;
      const scale = (right[1][0] - right[0][0]) / (original[1][0] - original[0][0]);
      poster.style.transform = `translate(${right[0][0] - original[0][0]*scale}px,${right[0][1] - original[0][1]*scale}px) scale(${scale})`;
    } else if (poster.style.transform) poster.style.removeProperty("transform");
    queuePrint(spread, close < .475);

    const pair = sides[spread];
    const next = sides[spread + 1];
    const prints = turn > 0 && next ? [...pair, ...next].map(keyFor) as NonNullable<AlbumPose["prints"]> : undefined;
    const prepared = prints?.every(key => uploaded.has(key)) ? prints : undefined;
    // When a gesture jumps to a cold spread, leave its correct HTML open while
    // those sheets are printed. Never admit a curl carrying an older spread.
    const showFlat = close === 0 && projection && !(compatible && frame.printed);
    const shown = new Set<HTMLElement>();
    if (showFlat) {
      const visible = turn >= .5 && next ? next : pair;
      const alpha = smooth(unit(((compatible ? albumFrame.zoom : zoom) - .07) / .37));
      if (alpha > 0) {
        if (!portrait) { show(visible[0], projection.left, memoriesFlat, alpha); shown.add(visible[0]); }
        show(visible[1], projection.right, memoriesFlat, alpha); shown.add(visible[1]);
      }
    } else if (close > 0 && close < .475) {
      if (frame?.album && !frame.printed) {
        show(ending, frame.album.right, false); shown.add(ending);
        if (!portrait && close < .36) {
          const left = sides.at(-1)![0]; show(left, frame.album.left, false); shown.add(left);
        }
      } else if (frame?.request.act === "closing" && frame.clip && lastRight) {
        show(ending, lastRight, false, 1, frame.clip); shown.add(ending);
        if (!portrait && frame.coverLeaf) {
          const left = sides.at(-1)![0]; show(left, frame.coverLeaf, false); shown.add(left);
        }
      }
    }
    if (frame?.album) lastRight = frame.album.right;
    for (const page of layer.keys()) if (!shown.has(page)) hide(page);
    const landed = close === 0 && unfold >= 1;
    controls.toggleAttribute("data-album-shown", landed);
    controls.inert = !landed;
    const behindThanks = frame?.request.act === "closing" ? frame.request.progress : 0;
    const posterAtDawn = Math.abs(close - behindThanks) > .18;
    thanks.toggleAttribute("data-album-shown", thanksFlat && (posterAtDawn || behindThanks >= .88));
    thanks.inert = !thanks.hasAttribute("data-album-shown");
    hint.style.opacity = String(1 - smooth(unit((position.album - .04) / .18)));
    rail.update(position.album > 0 && close < .88);
    root.toggleAttribute("data-night-entrance", position.album > 0 && close < .88);
    entrance.toggleAttribute("data-album-arrived", unfold >= 1);
    if (reading) return { zoom, spread, total: sides.length, turn, prints: prepared };
  }
  let lastRight: AlbumCorners | undefined;
  book.setAttribute("data-volume-motion", "");
  const disconnect = house.onAlbumRender(render);
  return {
    refresh,
    pageFor(element: Element) { return sides.findIndex(pair => pair.includes(element.closest<HTMLElement>(".album-leaf")!)); },
    get sides() { return sides; },
    get active() { return active; },
    get flat() { return [...layer.keys()].some(page => page.hasAttribute("data-album-flat")); },
    dispose() {
      events.abort(); clearTimeout(resumePrint); mutation.disconnect(); disconnect(); cancelIdle(idle); rail.dispose();
      house.retainPrints([]);
      for (const page of keep) page.removeAttribute("data-album-near");
      for (const page of [...layer.keys()]) hide(page);
      for (const page of [intro, ...memoryPages(), flower, ending]) page.inert = false;
      thanks.inert = controls.inert = false;
      thanks.removeAttribute("data-album-shown"); controls.removeAttribute("data-album-shown");
      for (const attr of ["--leaf-width", "--leaf-height"]) stage.style.removeProperty(attr);
      stage.removeAttribute("data-album-portrait"); hint.style.removeProperty("opacity");
      poster.style.removeProperty("transform");
      entrance.hidden = house.available;
      entrance.removeAttribute("data-album-arrived");
      book.removeAttribute("data-volume-motion"); root.removeAttribute("data-night-entrance");
      if (!house.available) root.dispatchEvent(new Event("album:vicinity"));
    },
  };
}
