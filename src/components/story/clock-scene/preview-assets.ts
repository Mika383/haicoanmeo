import { readFile } from "node:fs/promises";
import { posix, resolve } from "node:path";
import ts from "typescript";

const clock = "src/components/story/clock-scene/";
const room = "src/components/story/night-room/";
const typescript = (directory: string, names: string[], prefix: string) => names.map((name): [string, string] => [
  `${prefix}/${name}.js`, `${directory}${name}.ts`,
]);

const assets = new Map<string, string>([
  ["house/desk-objects.js", "src/components/story/house/desk-objects.ts"],
  ["house/texture-pool.js", "src/components/story/house/texture-pool.ts"],
  ["clock-scene/timing.js", "src/components/story/clock-scene/timing.ts"],
  ...typescript(clock, ["client", "counter", "desk-objects", "lamp", "prints", "room", "scene", "timing", "watch", "worker"], "clock"),
  ...typescript(room, ["model", "textures"], "night-room"),
  ["night-room/camera.js", room + "camera.js"],
  ["night-room/dusk-path.js", room + "dusk-path.js"],
  ["clock/clock.css", clock + "clock.css"],
  ["clock/dusk-cloud.webp", room + "dusk-cloud.webp"],
  ["clock/dusk-grain.webp", room + "dusk-grain.webp"],
  ["fonts.css", "src/app/fonts.css"],
  ["vendor/lenis.mjs", "node_modules/lenis/dist/lenis.mjs"],
  ["vendor/three/three.module.js", "node_modules/three/build/three.module.js"],
  ["vendor/three/three.core.js", "node_modules/three/build/three.core.js"],
  ["vendor/three/RoundedBoxGeometry.js", "node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js"],
  ["vendor/three/BufferGeometryUtils.js", "node_modules/three/examples/jsm/utils/BufferGeometryUtils.js"],
]);

const vendor: Record<string, string> = {
  lenis: "vendor/lenis.mjs",
  three: "vendor/three/three.module.js",
  "three/addons/geometries/RoundedBoxGeometry.js": "vendor/three/RoundedBoxGeometry.js",
  "three/addons/utils/BufferGeometryUtils.js": "vendor/three/BufferGeometryUtils.js",
};

export function clockPreviewAssetNames() { return [...assets.keys()]; }

export async function clockPreviewAsset(name: string) {
  const file = assets.get(name);
  if (!file) return null;
  const path = resolve(file);
  if (name.endsWith(".webp")) return { content: Uint8Array.from(await readFile(path)), type: "image/webp" };
  const source = await readFile(path, "utf8");
  if (name.endsWith(".css")) return { content: source, type: "text/css; charset=utf-8" };
  const compiled = file.endsWith(".ts") ? ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
    fileName: file,
  }).outputText : source;
  // Workers do not inherit the importing document's import map.
  const content = compiled.replace(/(\bfrom\s*["'])([^"']+)(["'])/g, (match, before: string, specifier: string, after: string) => {
    const dependency = vendor[specifier];
    if (dependency) {
      const local = posix.relative(posix.dirname(name), dependency);
      return before + (local.startsWith(".") ? local : `./${local}`) + after;
    }
    return specifier.startsWith(".") && !posix.extname(specifier) ? before + specifier + ".js" + after : match;
  });
  return { content, type: "text/javascript; charset=utf-8" };
}
