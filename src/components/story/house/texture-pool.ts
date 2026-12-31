import type { CanvasTexture } from "three";

// Views have independent UV transforms, but share a Source and GPU storage.
let enabled = false;
const entries = new Map<string, { texture: CanvasTexture<OffscreenCanvas>; refs: number }>();
export function enableTexturePool() { enabled = true; }
export function pooledTexture(key: string, create: () => CanvasTexture<OffscreenCanvas>): CanvasTexture<OffscreenCanvas> {
  if (!enabled) return create();
  let entry = entries.get(key);
  if (!entry) { entry = { texture: create(), refs: 0 }; entries.set(key, entry); }
  const version = entry.texture.source.version;
  const view = entry.texture.clone();
  // clone marks the shared source dirty although its pixels did not change.
  Reflect.set(entry.texture.source, "version", version);
  entry.refs++;
  const owner = entry;
  let released = false;
  view.addEventListener("dispose", () => { if (!released) { released = true; owner.refs--; } });
  return view;
}
export function texturePoolStats() {
  return [...entries].map(([key, { refs }]) => ({ key, refs }));
}
export function disposeTexturePool() {
  for (const { texture } of entries.values()) texture.dispose();
  entries.clear(); enabled = false;
}
