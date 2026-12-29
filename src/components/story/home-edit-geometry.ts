import { useLayoutEffect, type RefObject } from "react";
import { editGroups, groupNames, type EditGroup } from "./home-edit-model";
import { editPanelRegions, placeEditPanel, type EditRect } from "./home-edit-placement";

const scenes = ".opening-blind, .hero, .letter-title-panel, .profile, .counter, .book-paper, .album-room, #ending, #thanks";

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
  if (first.closest("#ending")?.parentElement?.querySelector(".page-curl:not([hidden])")) return null;
  if (first.closest(".opening.is-animated") && !first.hasAttribute("data-welcome-resting")) return null;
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

export function useEditGeometry(
  root: RefObject<HTMLDivElement | null>,
  layer: RefObject<HTMLDivElement | null>,
  panel: RefObject<HTMLElement | null>,
  dock: RefObject<HTMLDivElement | null>,
  enabled: boolean,
  selected: EditGroup | null,
) {
  useLayoutEffect(() => {
    const story = root.current;
    const overlay = layer.current;
    if (!enabled || !story || !overlay) return;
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
    let frame = 0;

    const measure = () => {
      const measurements = spots.map((spot) => ({
        spot,
        rect: editRect(spot.elements.filter((element) => !element.hidden), story, overlay),
      }));
      const active = measurements.find(({ spot }) => spot.group === selected);
      lastAnchor = active?.rect ?? lastAnchor;
      const box = panel.current;
      const keyboardHeight = window.visualViewport?.height ?? innerHeight;
      const mobile = innerWidth <= 640;
      const boxWidth = box?.offsetWidth ?? 0;
      const boxHeight = box?.offsetHeight ?? 0;
      const dockRect = !mobile && box ? dock.current?.getBoundingClientRect() : undefined;
      const text = !mobile && box && active?.rect ? visibleTextRects(active.spot.elements) : [];

      for (const { spot, rect } of measurements) {
        const { button } = spot;
        if (button.hidden !== !rect) button.hidden = !rect;
        if (!rect) continue;
        const bounds = [rect.left, rect.top, rect.right - rect.left, rect.bottom - rect.top]
          .map(Math.round).join(",");
        if (bounds === spot.bounds) continue;
        spot.bounds = bounds;
        button.style.transform = `translate(${rect.left}px, ${rect.top}px)`;
        button.style.width = `${rect.right - rect.left}px`;
        button.style.height = `${rect.bottom - rect.top}px`;
      }

      if (box) {
        const y = lastAnchor ? (lastAnchor.top + lastAnchor.bottom) / 2 : 0;
        if (mobile) {
          lastPlacement = "";
          const above = y > keyboardHeight / 2;
          const viewportTop = window.visualViewport?.offsetTop ?? 0;
          const space = lastAnchor
            ? (above ? lastAnchor.top - viewportTop : viewportTop + keyboardHeight - lastAnchor.bottom)
            : keyboardHeight / 2;
          box.style.left = "0";
          box.style.maxHeight = `${Math.max(Math.min(150, keyboardHeight / 2), space)}px`;
          box.style.top = above
            ? `${viewportTop}px`
            : `${Math.max(viewportTop, viewportTop + keyboardHeight - boxHeight)}px`;
          box.dataset.above = String(above);
        } else {
          const regions = editPanelRegions(innerWidth, innerHeight, dockRect?.height ? dockRect : undefined);
          const maxHeight = Math.max(0, ...regions.filter((region) => region.right - region.left >= boxWidth)
            .map((region) => region.bottom - region.top));
          const target = text.length ? {
            left: Math.min(...text.map((rect) => rect.left)),
            top: Math.min(...text.map((rect) => rect.top)),
            right: Math.max(...text.map((rect) => rect.right)),
            bottom: Math.max(...text.map((rect) => rect.bottom)),
          } : lastAnchor ?? { left: innerWidth, right: innerWidth, top: innerHeight, bottom: innerHeight };
          const placement = JSON.stringify([regions, boxWidth, boxHeight, text, target]);
          if (lastPlacement !== placement) {
            lastPlacement = placement;
            const position = placeEditPanel(regions, boxWidth, Math.min(boxHeight, maxHeight), text, target);
            if (position) {
              box.style.left = `${position.left}px`;
              box.style.top = `${position.top}px`;
            }
            box.style.maxHeight = `${maxHeight}px`;
          }
        }
      }
      frame = requestAnimationFrame(measure);
    };

    measure();
    return () => cancelAnimationFrame(frame);
  }, [dock, enabled, layer, panel, root, selected]);
}
