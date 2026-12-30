export type EditRect = { left: number; right: number; top: number; bottom: number };

const margin = 12;

export function placeMobileCrop(
  viewportTop: number,
  viewportHeight: number,
  photo: Pick<EditRect, "top" | "bottom"> | undefined,
  visibleFraction: number,
  ending = false,
) {
  const viewportBottom = viewportTop + viewportHeight;
  const top = Math.max(viewportTop, Math.min(viewportBottom, photo?.top ?? viewportTop));
  const bottom = Math.max(top, Math.min(viewportBottom, photo?.bottom ?? viewportTop));
  const spaceAbove = top - viewportTop;
  const spaceBelow = viewportBottom - bottom;
  const above = spaceAbove > spaceBelow;
  const clear = Math.max(spaceAbove, spaceBelow);
  const overlap = (bottom - top) * (1 - visibleFraction);
  // Reserve room for the action row even if the keyboard leaves less room
  // around the image than the normal overlap allowance can provide.
  const height = Math.min(viewportHeight, Math.max(ending ? 300 : 128, clear, Math.min(252, clear + overlap)));
  return { above, height, frameHeight: Math.max(110, height - 142) };
}

export function editPanelRegions(width: number, height: number, dock?: EditRect) {
  const viewport = { left: margin, top: margin, right: width - margin, bottom: height - margin };
  if (!dock) return [viewport];
  return [
    { ...viewport, bottom: Math.min(viewport.bottom, dock.top - margin) },
    { ...viewport, right: Math.min(viewport.right, dock.left - margin) },
  ];
}

function intersection(first: EditRect, second: EditRect) {
  return Math.max(0, Math.min(first.right, second.right) - Math.max(first.left, second.left)) *
    Math.max(0, Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top));
}

export function placeEditPanel(
  regions: EditRect[],
  width: number,
  height: number,
  textRects: EditRect[],
  target: EditRect,
) {
  const gap = 10;
  const centerX = (target.left + target.right - width) / 2;
  const centerY = (target.top + target.bottom - height) / 2;
  const preferred = [
    { x: target.right + gap, y: centerY },
    { x: target.left - width - gap, y: centerY },
    { x: centerX, y: target.bottom + gap },
    { x: centerX, y: target.top - height - gap },
  ];

  let best: { left: number; top: number; overlap: number; distance: number } | undefined;
  for (const region of regions) {
    const maxX = region.right - width;
    const maxY = region.bottom - height;
    if (maxX < region.left || maxY < region.top) continue;

    // Coverage only changes slope at the edge of a text fragment or the panel.
    // Include adjacent positions to retain a gap when the text can stay clear.
    const xs = new Set([region.left, maxX, ...preferred.map(({ x }) => x)]);
    const ys = new Set([region.top, maxY, ...preferred.map(({ y }) => y)]);
    for (const rect of textRects) {
      for (const x of [rect.left, rect.right]) {
        xs.add(x);
        xs.add(x - width);
      }
      for (const y of [rect.top, rect.bottom]) {
        ys.add(y);
        ys.add(y - height);
      }
    }

    for (const left of xs) {
      if (left < region.left || left > maxX) continue;
      for (const top of ys) {
        if (top < region.top || top > maxY) continue;
        const box = { left, top, right: left + width, bottom: top + height };
        const overlap = textRects.reduce((total, rect) => total + intersection(box, rect), 0);
        if (best && overlap > best.overlap) continue;
        const distance = Math.min(...preferred.map(({ x, y }) => (left - x) ** 2 + (top - y) ** 2));
        if (!best || overlap < best.overlap || distance < best.distance) {
          best = { left, top, overlap, distance };
        }
      }
    }
  }
  return best;
}
