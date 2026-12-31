import { useLayoutEffect, type RefObject } from "react";
import { editGroups, groupNames, isPhotoField, isProfileGroup, type EditGroup } from "./home-edit-model";
import { editPanelRegions, placeEditPanel, placeMobileCrop, type EditRect } from "./home-edit-placement";

const scenes = ".os-welcome, .letter-title-panel, .profile, .counter, .book-paper, .album-room, #ending, #thanks";

export function homePhotoButton(event: MouseEvent, root: HTMLDivElement, layer: HTMLDivElement) {
  if (!(event.target instanceof Element) || event.defaultPrevented) return;
  const hit = event.target.closest(".cover-photo, .polaroid");
  // The center Polaroid is painted above its siblings. A visible counter can
  // still be inert during its entrance, so use the rotated frame in that case.
  const order = ["photo_polaroid2", "photo_polaroid3", "photo_polaroid1", "photo_cover"] as const;
  for (const group of order) {
    const selector = editGroups[group].selectors[0];
    const button = layer.querySelector<HTMLButtonElement>(`[data-edit-group="${group}"]:not([hidden])`);
    if (!button) continue;
    if (hit?.matches(selector)) return button;
    if (hit || !event.target.closest(".time-stage")) continue;
    const element = root.querySelector<HTMLElement>(selector);
    if (!element?.closest(".counter[inert]")) continue;
    const bounds = element.getBoundingClientRect();
    const transform = getComputedStyle(element).transform;
    const matrix = transform === "none" ? new DOMMatrixReadOnly() : new DOMMatrixReadOnly(transform);
    const offset = new DOMPoint(
      event.clientX - (bounds.left + bounds.right) / 2,
      event.clientY - (bounds.top + bounds.bottom) / 2,
      0, 0,
    ).matrixTransform(matrix.inverse());
    if (Math.abs(offset.x) <= element.offsetWidth / 2 && Math.abs(offset.y) <= element.offsetHeight / 2)
      return button;
  }
}

function visible(element: HTMLElement, root: HTMLElement) {
  let opacity = 1;
  for (let node: HTMLElement | null = element; node && node !== root; node = node.parentElement) {
    const style = getComputedStyle(node);
    if (style.visibility !== "visible" || style.display === "none") return false;
    opacity *= Number(style.opacity);
    if (opacity < 0.85) return false;
  }
  return true;
}

function editRect(elements: HTMLElement[], root: HTMLElement, layer: HTMLElement) {
  const first = elements[0];
  if (!first || first.closest("#ending[inert], .book-paper.is-folded")) return null;
  if (first.matches(".os-cover") && root.hasAttribute("data-house-motion") && !first.hasAttribute("data-opening-flat")) return null;
  const profile = first.closest("[data-own-profile]");
  if (profile && (profile.hasAttribute("inert") ||
    (profile.closest(".is-letter-animated") && !profile.hasAttribute("data-profile-flat")))) return null;
  if (first.closest("#ending")?.parentElement?.querySelector(".page-curl:not([hidden])")) return null;
  if (first.matches("#welcome-title") && first.closest(".os[data-title-motion]") &&
    !first.hasAttribute("data-welcome-resting")) return null;
  if (first.closest(".os[data-title-motion]") && (first.closest("[inert]") || !first.closest(".os")?.querySelector(".os-copy[data-landed]"))) return null;
  const rects = elements.map((element) => element.getBoundingClientRect()).filter((rect) => rect.width && rect.height);
  if (!rects.length) return null;
  const left = Math.max(8, Math.min(...rects.map((rect) => rect.left)) - 7);
  const right = Math.min(innerWidth - 12, Math.max(...rects.map((rect) => rect.right)) + 7);
  const top = Math.max(8, Math.min(...rects.map((rect) => rect.top)) - 6);
  const bottom = Math.min(innerHeight - 8, Math.max(...rects.map((rect) => rect.bottom)) + 6);
  if (right - left < 24 || bottom - top < 24 || elements.some((element) => !visible(element, root))) return null;
  for (const child of first.querySelectorAll<HTMLElement>(":scope.counter-values > div")) {
    if (!visible(child, root)) return null;
  }

  const scene = first.closest(scenes);
  const clock = first.closest(".time-stage.is-clock-animated")
    ?.querySelector(".clock-scene:not([hidden]) .keepsake-clock")?.getBoundingClientRect();
  const y = (top + bottom) / 2;
  for (const x of [left + (right - left) * 0.3, left + (right - left) * 0.7]) {
    if (clock && x > clock.left && x < clock.right && y > clock.top && y < clock.bottom) return null;
    const hit = document.elementsFromPoint(x, y).find((element) => !layer.contains(element));
    if (hit?.closest(".site-bar, .story-index, [data-slot=dialog-content], [data-slot=dialog-overlay]")) return null;
    // An inert face can be painted even though it does not participate in hit testing.
    if (hit && !hit.contains(first) && !scene?.contains(hit) && hit.closest(scenes)) return null;
  }
  return { left, right, top, bottom };
}

function visibleTextRects(elements: HTMLElement[]): EditRect[] {
  const rects: EditRect[] = [];
  const range = document.createRange();
  for (const element of elements) {
    const text = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = text.nextNode(); node; node = text.nextNode()) {
      if (!node.textContent?.trim()) continue;
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) {
        const left = Math.max(0, rect.left);
        const top = Math.max(0, rect.top);
        const right = Math.min(innerWidth, rect.right);
        const bottom = Math.min(innerHeight, rect.bottom);
        if (right > left && bottom > top) rects.push({ left, top, right, bottom });
      }
    }
  }
  return rects;
}

export function placeProfilePencil(rect: EditRect, obstacles: EditRect[], width: number, height: number) {
  const size = 40;
  const right = Math.min(width - size - 4, rect.right - size);
  const above = rect.top - size - 3;
  const left = Math.max(4, rect.left);
  const bottom = Math.min(height - size - 4, rect.bottom + 3);
  const candidates = [
    { left: right, top: above }, { left, top: above },
    { left: rect.right + 4, top: rect.top }, { left: rect.left - size - 4, top: rect.top },
    { left: right, top: bottom }, { left, top: bottom },
    { left: right, top: rect.top + 2 },
  ];
  const free = (point: { left: number; top: number }) => point.left >= 4 && point.top >= 4 &&
    point.left + size <= width - 4 && point.top + size <= height - 4 &&
    obstacles.every((item) => point.left + size <= item.left - 2 || point.left >= item.right + 2 ||
      point.top + size <= item.top - 2 || point.top >= item.bottom + 2);
  const preferred = candidates.find(free);
  if (preferred) return preferred;
  // Long text can leave its only clear space alongside a shorter line.
  for (const item of obstacles) {
    const top = Math.max(rect.top, item.top);
    for (const x of [right, item.right + 2, item.left - size - 2, left]) {
      const point = { left: x, top };
      if (free(point)) return point;
    }
  }
}

export function placeMobileProfilePanel(top: number, height: number, cue?: EditRect) {
  const bottom = top + height;
  const cueTop = Math.max(top, Math.min(bottom - 1, cue?.top ?? top + height / 2));
  const cueBottom = Math.min(bottom, Math.max(cueTop + 1, Math.min(cue?.bottom ?? cueTop + 40, cueTop + 40)));
  const above = cueTop - top > bottom - cueBottom;
  const room = above ? cueTop - top : bottom - cueBottom;
  return { above, maxHeight: Math.min(height, Math.max(0, Math.min(232, height - 40), room - 6)) };
}

function fitAddMemoryButton(
  button: HTMLButtonElement, viewport: HTMLElement, dock: HTMLDivElement | null,
  title?: EditRect | null,
) {
  const bounds = button.getBoundingClientRect();
  const previous = Number.parseFloat(button.style.getPropertyValue("--add-memory-offset")) || 0;
  const top = bounds.top - previous;
  const bottom = bounds.bottom - previous;
  const crossesButton = (rect: { left: number; right: number }) =>
    bounds.left < rect.right && bounds.right > rect.left;
  const dockBounds = dock?.getBoundingClientRect();
  let limit = dockBounds && crossesButton(dockBounds) ? dockBounds.top : innerHeight;
  const frame = viewport.getBoundingClientRect();
  if (bottom > frame.top && bounds.right > frame.left && bounds.left < frame.right) {
    for (const element of viewport.querySelectorAll("[data-edit-memory]")) {
      const card = element.getBoundingClientRect();
      if (crossesButton(card) && card.bottom > frame.top && card.top < frame.bottom)
        limit = Math.min(limit, card.top);
    }
  }
  const offset = Math.min(0, Math.floor(limit - bottom - 2));
  if (previous !== offset) button.style.setProperty("--add-memory-offset", `${offset}px`);
  // When there is too little room, give the add button the overlapping part of the title's hit area.
  return title && crossesButton(title) && top + offset + bounds.height > title.top
    ? Math.max(0, Math.ceil(title.bottom + 1 - top - offset)) : 0;
}

export function useEditGeometry(
  root: RefObject<HTMLDivElement | null>,
  layer: RefObject<HTMLDivElement | null>,
  panel: RefObject<HTMLElement | null>,
  dock: RefObject<HTMLDivElement | null>,
  enabled: boolean,
  selected: EditGroup | null,
  memoryId?: string | null,
) {
  useLayoutEffect(() => {
    const story = root.current;
    const overlay = layer.current;
    if (!enabled || !story || !overlay) return;
    const timelinePaper = story.querySelector<HTMLElement>(".book-paper");
    const timelineHint = timelinePaper?.querySelector(".timeline-hint");
    const timelineViewport = timelinePaper?.querySelector<HTMLElement>(".timeline-viewport");
    const spots = groupNames.flatMap((group) => {
      const button = overlay.querySelector<HTMLButtonElement>(`[data-edit-group="${group}"]`);
      const elements = editGroups[group].selectors.flatMap((selector) => {
        const element = story.querySelector<HTMLElement>(selector);
        return element ? [element] : [];
      });
      return button ? [{ group, button, elements, bounds: "" }] : [];
    });
    let lastAnchor: ReturnType<typeof editRect> = null;
    let lastPlacement = "";
    let lastProfileField: Element | null = null;
    let lastProfileHeight = 0;
    let profileInkKey = "";
    let profileInk: EditRect[] = [];
    let eyebrowInk: EditRect[] = [];
    let frame = 0;

    const measure = () => {
      const measurements = spots.map((spot) => ({
        spot,
        rect: editRect(spot.elements.filter((element) => !element.hidden), story, overlay),
      }));
      const active = measurements.find(({ spot }) => spot.group === selected);
      const memory = memoryId ? story.querySelector(`[data-edit-memory="${memoryId}"]`)?.getBoundingClientRect() : undefined;
      lastAnchor = memory ?? active?.rect ?? lastAnchor;
      const box = panel.current;
      const keyboardHeight = window.visualViewport?.height ?? innerHeight;
      const mobile = innerWidth <= 640;
      const crop = mobile && box?.querySelector("[data-inline-photo-crop]");
      const photoBounds = crop ? active?.spot.elements[0]
        ?.querySelector(".cover-frame, .polaroid-image, .profile-portrait-media")?.getBoundingClientRect() : undefined;
      const boxWidth = box?.offsetWidth ?? 0;
      const boxHeight = box?.offsetHeight ?? 0;
      const memoryFields = memory && !mobile ? box?.querySelector("[data-lenis-prevent]") : null;
      const memoryHeight = boxHeight + (memoryFields ? Math.max(0, memoryFields.scrollHeight - memoryFields.clientHeight) : 0);
      const dockRect = !mobile && box ? dock.current?.getBoundingClientRect() : undefined;
      const text = !mobile && box && active?.rect && !isPhotoField(active.spot.group)
        ? visibleTextRects(active.spot.elements) : [];
      const endingVisible = measurements.some(({ spot, rect }) => spot.group === "photo_ending" && rect);
      const rail = endingVisible ? story.querySelector(".story-index")?.getBoundingClientRect() : undefined;
      const endingTitle = endingVisible
        ? story.querySelector(".ending-copy")?.getBoundingClientRect() : undefined;
      const profileSpots = measurements.some(({ spot, rect }) => rect && isProfileGroup(spot.group));
      const profileDock = profileSpots ? dock.current?.getBoundingClientRect() : undefined;
      const profileIndex = profileSpots ? [...story.querySelectorAll(".story-index.is-ready :is(.story-index-list a, .story-scrollbar)")]
        .map((target) => target.getBoundingClientRect()).filter((rect) => rect.width && rect.height) : [];
      const profileCopy = measurements.find(({ spot }) => spot.group === "profile");
      const eyebrow = profileCopy?.spot.elements[0]?.previousElementSibling;
      const inkKey = profileCopy?.rect ? JSON.stringify([profileCopy.rect, innerWidth, innerHeight,
        eyebrow?.textContent, ...profileCopy.spot.elements.map((element) => element.textContent)]) : "";
      if (inkKey !== profileInkKey) {
        profileInkKey = inkKey;
        profileInk = profileCopy?.rect ? visibleTextRects(profileCopy.spot.elements) : [];
        eyebrowInk = eyebrow instanceof HTMLElement && profileCopy?.rect ? visibleTextRects([eyebrow]) : [];
      }
      const ink = profileInk;
      const portraitRect = measurements.find(({ spot }) => spot.group === "portrait")?.rect;
      const profileObstacles = [...profileIndex, ...(profileDock?.height ? [profileDock] : []), ...eyebrowInk, ...ink];
      const pencils: EditRect[] = [];

      for (const { spot, rect } of measurements) {
        const { button } = spot;
        if (button.hidden !== !rect) button.hidden = !rect;
        let trim = 0;
        if (spot.group === "timeline") {
          const add = timelineHint?.querySelector<HTMLButtonElement>("[data-add-memory]");
          const paper = add && !timelinePaper?.inert ? timelinePaper?.getBoundingClientRect() : undefined;
          trim = add && timelineViewport && paper && paper.top < innerHeight && paper.bottom > 0
            ? fitAddMemoryButton(add, timelineViewport, dock.current, rect) : 0;
        }
        if (!rect) continue;
        let pencil;
        if (isProfileGroup(spot.group)) {
          if (spot.group === "profile" && ink.length) {
            const lines = [...ink, ...eyebrowInk];
            rect.left = Math.max(2, Math.min(...lines.map((line) => line.left)) - 5);
            rect.right = Math.min(innerWidth - 2, Math.max(...lines.map((line) => line.right)) + 5);
            rect.top = Math.max(0, Math.min(rect.top, ...lines.map((line) => line.top - 4)));
            rect.bottom = Math.min(innerHeight, Math.max(rect.bottom, ...lines.map((line) => line.bottom + 4)));
          }
          const obstacles = [...profileObstacles, ...pencils];
          if (spot.group === "profile" && portraitRect) obstacles.push(portraitRect);
          pencil = placeProfilePencil(rect, obstacles, innerWidth, innerHeight);
          if (pencil) pencils.push({ ...pencil, right: pencil.left + 40, bottom: pencil.top + 40 });
          button.toggleAttribute("data-pencil-hidden", !pencil);
        }
        const ending = spot.group === "photo_ending";
        const width = ending ? button.firstElementChild?.getBoundingClientRect().width || 100 : rect.right - rect.left;
        const right = ending ? Math.min(rect.right - 12, rail?.width ? rail.left - 8 : innerWidth - 16) : rect.right;
        const left = ending ? Math.max(14, right - width) : rect.left;
        const top = ending ? rect.top + 12 : rect.top;
        const height = ending ? 36 : Math.max(0, rect.bottom - rect.top - trim);
        if (ending && endingTitle && top < endingTitle.bottom && top + height > endingTitle.top &&
          left < endingTitle.right && left + width > endingTitle.left) {
          button.hidden = true;
          continue;
        }
        const bounds = [left, top, width, height, trim, pencil?.left ?? 0, pencil?.top ?? 0]
          .map(Math.round).join(",");
        if (bounds === spot.bounds) continue;
        spot.bounds = bounds;
        button.style.transform = `translate(${left}px, ${top}px)`;
        button.style.width = `${width}px`;
        button.style.height = `${height}px`;
        if (spot.group === "timeline") button.style.setProperty("--timeline-spot-trim", `${trim}px`);
        if (pencil) {
          button.style.setProperty("--profile-pencil-x", `${pencil.left - left}px`);
          button.style.setProperty("--profile-pencil-y", `${pencil.top - top}px`);
        }
      }

      if (box) {
        const anchor = selected === "photo_ending" ? endingTitle ?? lastAnchor : lastAnchor;
        const y = anchor ? (anchor.top + anchor.bottom) / 2 : 0;
        box.toggleAttribute("data-crop-tight", Boolean(crop) && keyboardHeight < 128);
        if (mobile && crop) {
          lastPlacement = "";
          const viewportTop = window.visualViewport?.offsetTop ?? 0;
          const { above, height, frameHeight } = placeMobileCrop(
            viewportTop, keyboardHeight,
            selected === "photo_ending" ? endingTitle : photoBounds ?? lastAnchor ?? undefined,
            selected === "photo_cover" ? 0.6 : 0.85,
            selected === "photo_ending",
          );
          box.toggleAttribute("data-ending-crop", selected === "photo_ending");
          box.style.left = "0";
          box.style.top = above ? `${viewportTop}px` : "auto";
          box.style.bottom = above ? "auto" : `${innerHeight - viewportTop - keyboardHeight}px`;
          box.style.maxHeight = `${height}px`;
          box.style.setProperty("--home-crop-frame-height", `${frameHeight}px`);
          box.dataset.above = String(above);
        } else if (mobile) {
          box.removeAttribute("data-ending-crop");
          lastPlacement = "";
          const viewportTop = window.visualViewport?.offsetTop ?? 0;
          box.style.removeProperty("bottom");
          box.style.removeProperty("--home-crop-frame-height");
          const profilePanel = selected === "profile";
          const cue = profilePanel ? active?.spot.elements[0]?.getBoundingClientRect() : undefined;
          const placement = profilePanel ? placeMobileProfilePanel(viewportTop, keyboardHeight, cue ?? anchor ?? undefined) : null;
          const above = placement?.above ?? y > keyboardHeight / 2;
          const space = anchor
            ? (above ? anchor.top - viewportTop : viewportTop + keyboardHeight - anchor.bottom)
            : keyboardHeight / 2;
          const minimum = selected && (isPhotoField(selected) || selected === "portrait") ? keyboardHeight * 0.57 : Math.min(150, keyboardHeight / 2);
          box.style.left = "0";
          box.style.maxHeight = `${placement?.maxHeight ?? Math.max(minimum, space)}px`;
          box.style.top = above
            ? `${viewportTop}px`
            : `${Math.max(viewportTop, viewportTop + keyboardHeight - boxHeight)}px`;
          box.dataset.above = String(above);
          const focused = document.activeElement;
          if (profilePanel && focused && box.contains(focused) && focused.matches("input, textarea") &&
            (lastProfileField !== focused || lastProfileHeight !== keyboardHeight)) {
            lastProfileField = focused;
            lastProfileHeight = keyboardHeight;
            const body = focused.closest<HTMLElement>("[data-lenis-prevent]");
            if (body && body !== box) {
              const field = focused.getBoundingClientRect();
              const area = body.getBoundingClientRect();
              if (field.height > area.height - 8 || field.top < area.top + 4) body.scrollTop += field.top - area.top - 4;
              else if (field.bottom > area.bottom - 4) body.scrollTop += field.bottom - area.bottom + 4;
            }
          }
        } else {
          box.removeAttribute("data-ending-crop");
          box.style.removeProperty("bottom");
          box.style.removeProperty("--home-crop-frame-height");
          const regions = editPanelRegions(innerWidth, innerHeight, dockRect?.height ? dockRect : undefined);
          const maxHeight = Math.max(0, ...regions.filter((region) => region.right - region.left >= boxWidth)
            .map((region) => region.bottom - region.top));
          const target = selected === "photo_ending" && endingTitle ? endingTitle : text.length ? {
            left: Math.min(...text.map((rect) => rect.left)),
            top: Math.min(...text.map((rect) => rect.top)),
            right: Math.max(...text.map((rect) => rect.right)),
            bottom: Math.max(...text.map((rect) => rect.bottom)),
          } : lastAnchor ?? { left: innerWidth, right: innerWidth, top: innerHeight, bottom: innerHeight };
          const protectedRects = memory ? [memory] : selected && isPhotoField(selected)
            ? selected === "photo_ending" && endingTitle ? [endingTitle] : active?.rect ? [active.rect] : []
            : text;
          const placement = JSON.stringify([regions, boxWidth, memory ? memoryHeight : boxHeight, protectedRects, target]);
          if (lastPlacement !== placement) {
            lastPlacement = placement;
            const beside = memory ? regions.flatMap((region) => {
              const limit = region.bottom - region.top;
              const height = Math.min(limit, memoryHeight);
              const position = height > 0 && placeEditPanel([region], boxWidth, height, [memory], target);
              return position ? [{ position, limit, height }] : [];
            }).sort((a, b) => a.position.overlap - b.position.overlap || b.height - a.height ||
              a.position.distance - b.position.distance)[0] : undefined;
            const position = beside?.position ?? placeEditPanel(regions, boxWidth, Math.min(boxHeight, maxHeight), protectedRects, target);
            if (position) {
              box.style.left = `${position.left}px`;
              box.style.top = `${position.top}px`;
            }
            box.style.maxHeight = `${beside?.limit ?? maxHeight}px`;
          }
        }
      }
      frame = requestAnimationFrame(measure);
    };

    measure();
    return () => cancelAnimationFrame(frame);
  }, [dock, enabled, layer, memoryId, panel, root, selected]);
}
