import { desk } from "../night-room/camera";
import { coverPoint, deskCenter, tableHeight } from "../opening-scene/path";
import type { PaperCorners } from "../letter-scene/projection";
import { Color, Group, PerspectiveCamera, Scene, Vector3, type Texture } from "three";
import { Model } from "../night-room/model";
import { createOpeningScene } from "../opening-scene/scene";
import { createLetterScene } from "../letter-scene/scene";
import type { Adapter, BuildContext } from "./adapters";
import type { HouseRequest } from "./acts";

/** One backdrop and camera at the opening/letter seam; the envelope enters it. */
export async function buildOpening(context: BuildContext, stamp: ImageBitmap | null) {
  const { renderer, slice, fence } = context;
  const model = new Model();
  const camera = new PerspectiveCamera(40, 1, .045, 95);
  const scene = new Scene();
  const background = new Color();
  scene.background = background;
  const fallback = stamp ? undefined : await fetch("/brand/logo-icon.webp").then(r => r.blob()).then(createImageBitmap);
  const opening = await createOpeningScene(model, camera, { logo: stamp ?? fallback!, slice });
  fallback?.close();
  const origin = new Vector3(desk.x, desk.top - tableHeight, desk.z - deskCenter);
  model.fixed.position.copy(origin);
  const lighting = new Group();
  lighting.position.copy(origin); lighting.add(...opening.lights);
  scene.add(model.fixed, lighting);
  let letter: ReturnType<typeof createLetterScene> | undefined;
  let paper: Model | undefined;
  const initialized = new Set<Texture>();
  const projected = new Vector3();

  function pose(request: HouseRequest) {
    const isLetter = request.act === "letter";
    const originalDesk = isLetter && request.progress >= .32;
    model.fixed.visible = lighting.visible = !originalDesk;
    if (paper) { paper.fixed.visible = originalDesk; paper.moving.visible = isLetter; }
    if (letter) for (const light of letter.lights) light.visible = originalDesk;
    opening.pose({ ...request, progress: isLetter ? 1 : request.progress });
    camera.position.add(origin);
    camera.updateMatrixWorld();
    background.set(originalDesk ? "#37271f" : request.dark ? "#170f1e" : "#38251b");
    return isLetter ? letter?.pose(request) : undefined;
  }
  function render(request: HouseRequest) {
    renderer.setPixelRatio(Math.min(request.dpr, request.low ? .8 : request.act === "letter" && request.width < 600 ? 1.42 : 1.05, 1440 / request.width, 920 / request.height));
    renderer.setSize(request.width, request.height, false);
    renderer.toneMappingExposure = 1.04;
    // The approved opening uses painted contact shadows, rather than real shadow maps.
    renderer.shadowMap.enabled = request.act === "letter" && request.progress >= .32;
    renderer.shadowMap.needsUpdate = true;
    const projection = pose(request);
    renderer.render(scene, camera);
    if (request.act !== "letter" || request.progress >= .32) return projection ?? {};
    const openingCover = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => {
      const point = coverPoint(request.width < 700, u, v);
      projected.set(point.x, point.y, point.z).add(origin).project(camera);
      return [(projected.x + 1) * request.width / 2, (1 - projected.y) * request.height / 2];
    }) as unknown as PaperCorners;
    return { ...projection, openingCover };
  }
  async function warm(request: HouseRequest, marks: number[]) {
    for (const texture of [...model.textures, ...(paper?.textures ?? [])]) {
      if (initialized.has(texture)) continue;
      await slice(); renderer.initTexture(texture); await fence(); initialized.add(texture);
    }
    for (const dark of request.act === "letter" && request.homepage ? [request.dark] : [request.dark, !request.dark]) for (const progress of marks) {
      await slice(); pose({ ...request, dark, progress, moving: true });
      await renderer.compileAsync(scene, camera);
      await slice(); render({ ...request, dark, progress, moving: true }); await fence();
    }
  }
  const adapter: Adapter = {
    render,
    warm: request => warm(request, [0, .36, .79, 1]),
    dispose() { letter?.dispose(); paper?.dispose(); opening.dispose(); model.dispose(); scene.clear(); },
  };
  return {
    adapter,
    buildLetter(): Adapter {
      paper = new Model();
      letter = createLetterScene(paper, camera, stamp, true);
      scene.add(paper.fixed, paper.moving, ...letter.lights);
      return { render, warm: request => warm(request, [0, .19, .30, .97, 1]),
        async logo(image) { letter?.setLogo(image); }, dispose() {} };
    },
  };
}
