import { readFile } from "node:fs/promises";
import { posix, resolve } from "node:path";
import ts from "typescript";
import { drawnPortraits, paperGrain, windowArtwork } from "./artwork";

const scenePath = "src/components/story/letter-scene/";
const roomPath = "src/components/story/night-room/";
const sourceFiles = new Map<string, string>([
  ["house/desk-objects.js", "src/components/story/house/desk-objects.ts"],
  ["house/texture-pool.js", "src/components/story/house/texture-pool.ts"],
  ["clock-scene/timing.js", "src/components/story/clock-scene/timing.ts"],
  ...["client", "projection", "props", "scene", "timing", "worker"].map((name): [string, string] => [`letter/${name}.js`, `${scenePath}${name}.ts`]),
  ...["model", "textures"].map((name): [string, string] => [`night-room/${name}.js`, `${roomPath}${name}.ts`]),
  ["night-room/camera.js", `${roomPath}camera.js`],
  ["night-room/dusk-path.js", `${roomPath}dusk-path.js`],
  ["letter/letter.css", `${scenePath}letter.css`],
  ["logo.webp", "public/brand/logo-icon.webp"],
  ...["window", "leaves", "grain", "han", "hai", "paper-day", "paper-lamp", "fold-shadow"].map((name): [string, string] => [`${name}.webp`, `${scenePath}${name}.webp`]),
  ...["Regular", "SemiBold"].map((weight): [string, string] => [
    `BeVietnamPro-${weight}.ttf`, `${scenePath}BeVietnamPro-${weight}.ttf`,
  ]),
  ...["light-wide", "dark-wide", "light-portrait", "dark-portrait"].map((name): [string, string] => [
    `poster-${name}.webp`, `${scenePath}poster-${name}.webp`,
  ]),
  ...["index", "gsap-core", "CSSPlugin", "Observer", "ScrollTrigger"].map((name): [string, string] => [
    `vendor/gsap/${name}.js`, `node_modules/gsap/${name}.js`,
  ]),
  ["vendor/lenis.mjs", "node_modules/lenis/dist/lenis.mjs"],
  ["vendor/three/three.module.js", "node_modules/three/build/three.module.js"],
  ["vendor/three/three.core.js", "node_modules/three/build/three.core.js"],
  ["vendor/three/RoundedBoxGeometry.js", "node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js"],
  ["vendor/three/BufferGeometryUtils.js", "node_modules/three/examples/jsm/utils/BufferGeometryUtils.js"],
]);

const vendorImports: Record<string, string> = {
  gsap: "vendor/gsap/index.js",
  "gsap/ScrollTrigger": "vendor/gsap/ScrollTrigger.js",
  lenis: "vendor/lenis.mjs",
  three: "vendor/three/three.module.js",
  "three/addons/geometries/RoundedBoxGeometry.js": "vendor/three/RoundedBoxGeometry.js",
  "three/addons/utils/BufferGeometryUtils.js": "vendor/three/BufferGeometryUtils.js",
};

function browserImports(content: string, name: string) {
  return content.replace(/(\bfrom\s*["'])([^"']+)(["'])/g, (match, before: string, specifier: string, after: string) => {
    const path = vendorImports[specifier];
    if (path) {
      const relative = posix.relative(posix.dirname(name), path);
      return before + (relative.startsWith(".") ? relative : `./${relative}`) + after;
    }
    if (specifier.startsWith(".") && !posix.extname(specifier)) return before + specifier + ".js" + after;
    return match;
  });
}

export function previewAssetNames() {
  return [...sourceFiles.keys(), ...vectors.keys()];
}

const vectors = new Map(Object.entries({ "grain.svg": paperGrain, ...drawnPortraits, ...windowArtwork }));

export async function previewAsset(name: string) {
  const vector = vectors.get(name);
  if (vector) return { content: vector, type: "image/svg+xml" };
  const path = sourceFiles.get(name);
  if (!path) return null;
  if (name.endsWith(".webp") || name.endsWith(".ttf")) {
    const bytes = await readFile(resolve(path));
    return { content: Uint8Array.from(bytes), type: name.endsWith(".ttf") ? "font/ttf" : "image/webp" };
  }
  const source = await readFile(resolve(path), "utf8");
  if (name.endsWith(".css")) return { content: source, type: "text/css; charset=utf-8" };
  const content = path.endsWith(".ts") ? ts.transpileModule(source, {
    fileName: path,
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText : source;
  return { content: browserImports(content, name), type: "text/javascript; charset=utf-8" };
}
