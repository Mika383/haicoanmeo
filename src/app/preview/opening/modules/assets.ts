import { readFile } from "node:fs/promises";
import { join } from "node:path";
import ts from "typescript";

const story = "src/components/story/";
const modules = new Map<string,string>([
  ...["opening.css","preview.ts","html.ts","surface.ts","path.ts","renderer.worker.ts","scene.ts","forest.ts","props.ts","shade.ts","lantern.ts","handoff.ts","warm-drinks.ts"]
    .map((name): [string,string] => ["opening/"+name,story+"opening-scene/"+name]),
  ...["model.ts","textures.ts","camera.js","dusk-forest.ts","dusk-path.js"]
    .map((name): [string,string] => ["night-room/"+name,story+"night-room/"+name]),
  ["house/texture-pool.ts",story+"house/texture-pool.ts"],
  ["motion/rest-stops.ts",story+"motion/rest-stops.ts"],
  ["motion/welcome-words.js",story+"motion/welcome-words.js"],
  ["fonts.css","src/app/fonts.css"],
  ["lenis.mjs","node_modules/lenis/dist/lenis.mjs"],
  ["gsap.js","node_modules/gsap/dist/gsap.min.js"],
  ...["build/three.module.js","build/three.core.js","examples/jsm/geometries/RoundedBoxGeometry.js","examples/jsm/utils/BufferGeometryUtils.js"]
    .map((name): [string,string] => ["three/"+name,"node_modules/three/"+name]),
]);

export async function openingAsset(name: string) {
  const file = modules.get(name) ?? modules.get(name+".ts") ?? modules.get(name+".js");
  if (!file) return new Response(null,{status:404});
  let source = await readFile(join(process.cwd(),file),"utf8");
  const css = file.endsWith(".css");
  if (file.endsWith(".ts")) {
    source = ts.transpileModule(source, {
      compilerOptions:{ module:ts.ModuleKind.ESNext, target:ts.ScriptTarget.ES2022 },
    }).outputText;
  }
  if (!css && (file.startsWith(story) || file.startsWith("node_modules/three/examples/"))) {
    const base = "/preview/opening/modules/";
    source = source.replace(/from ["']three["']/g, 'from "'+base+'three/build/three.module.js"')
      .replace(/from ["']three\/addons\//g, 'from "'+base+'three/examples/jsm/')
      .replace(/from ["']lenis["']/g, 'from "'+base+'lenis.mjs"');
  }
  return new Response(source,{
    headers:{"Content-Type":css ? "text/css; charset=utf-8" : "text/javascript; charset=utf-8","Cache-Control":"no-store"},
  });
}

