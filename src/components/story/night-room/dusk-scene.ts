import { Color, type HemisphereLight, type PerspectiveCamera, type PointLight, type SpotLight, type SpriteMaterial } from "three";
import { duskPose, duskWindow, ease, windowMoon } from "./dusk-path";
import type { createRoom, Model } from "./model";
import { skyPadding, skyTexture } from "./textures";
import { duskForestTexture } from "./dusk-forest";
import { duskMoonTexture, haloExtent } from "./dusk-moon";

interface DuskLights {
  bounce: HemisphereLight;
  lamp: SpotLight;
  shelf: PointLight;
  sofaBounce: PointLight;
  glowMaterial: SpriteMaterial;
}

export async function createDuskScene(model: Model, room: Awaited<ReturnType<typeof createRoom>>,
  camera: PerspectiveCamera, lights: DuskLights, yieldWork: () => Promise<void>) {
  const surround = 2.5;
  async function layer(part: "sky" | "moon" | "forest", order: number) {
    await yieldWork();
    const texture = model.texture(part === "forest" ? duskForestTexture() : part === "moon" ? duskMoonTexture() : skyTexture(1.5, "sky"));
    if (part !== "moon") {
      // Continue the padded sky and ground colors to the edge of the glass.
      texture.repeat.setScalar(surround);
      texture.offset.setScalar((1 - surround) / 2);
    }
    const material = model.flat("#ffffff", {
      map: texture,
      toneMapped: false, transparent: part !== "sky", depthWrite: part === "sky",
    });
    const mesh = model.panel([0, 0, 0], duskWindow.width, duskWindow.height, material, model.moving, false);
    mesh.renderOrder = order;
    mesh.visible = false;
    return { mesh, material };
  }

  const sky = await layer("sky", 0);
  const moon = await layer("moon", 1);
  const forest = await layer("forest", 2);
  const alignedMaterial = model.flat("#ffffff", {
    map: room.skyMap, toneMapped: false, transparent: true, depthWrite: false,
  });
  const aligned = model.panel([duskWindow.x, duskWindow.y, duskWindow.z + 0.0005],
    duskWindow.width, duskWindow.height, alignedMaterial, model.moving, false);
  aligned.renderOrder = 3;
  aligned.visible = false;
  const layers = [sky, moon, forest];
  const { bounce, lamp, shelf, sofaBounce, glowMaterial } = lights;
  const { shade, rim, lining } = room.deskShade;
  const liningDay = lining.color.clone();
  const liningNight = new Color("#252329");
  const bounceDay = bounce.color.clone();
  const bounceNight = new Color("#9fbbe7");
  const groundDay = bounce.groundColor.clone();
  const groundNight = new Color("#474e60");
  const sofaDay = sofaBounce.color.clone();
  const sofaNight = new Color("#a4c3fe");
  const sofaPosition = sofaBounce.position.clone();
  const casingNight = new Color("#656780");
  const moonWarm = new Color("#ffd0a0");
  const moonIvory = new Color("#ffffff");
  const printDay = room.prints.map(({ color }) => color.clone());
  const printNight = new Color("#4b4252");
  const lightLevels = {
    bounce: bounce.intensity, lamp: lamp.intensity, shelf: shelf.intensity,
    sofa: sofaBounce.intensity, glow: glowMaterial.opacity,
    shade: shade.emissiveIntensity, rim: rim.emissiveIntensity, shelfShade: room.shelfShade.emissiveIntensity,
  };
  let changed = false;

  function lighting(desk: number, bookcase: number) {
    lamp.intensity = lightLevels.lamp * desk;
    shelf.intensity = lightLevels.shelf * bookcase;
    bounce.intensity = 0.97 + (lightLevels.bounce - 0.97) * desk;
    bounce.color.copy(bounceNight).lerp(bounceDay, desk);
    bounce.groundColor.copy(groundNight).lerp(groundDay, desk);
    sofaBounce.intensity = 1.7 + (lightLevels.sofa - 1.7) * desk;
    sofaBounce.color.copy(sofaNight).lerp(sofaDay, desk);
    sofaBounce.position.set(0, 3.10, -2.65).lerp(sofaPosition, desk);
    room.casing.emissive.copy(casingNight).multiplyScalar(1 - desk);
    room.casing.emissiveIntensity = 0.15;
    glowMaterial.opacity = lightLevels.glow * desk;
    shade.emissiveIntensity = lightLevels.shade * desk;
    rim.emissiveIntensity = lightLevels.rim * desk;
    lining.color.copy(liningNight).lerp(liningDay, desk);
    room.shelfShade.emissiveIntensity = lightLevels.shelfShade * bookcase;
    room.prints.forEach(({ color }, index) => color.copy(printNight).lerp(printDay[index], desk));
  }

  return {
    render(progress: number) {
      changed = true;
      const pose = duskPose(progress, camera.aspect);
      camera.position.set(pose.x, pose.y, pose.z);
      camera.rotation.set(pose.pitch, -pose.yaw, 0, "YXZ");
      const { scale, skyX, skyY } = pose;
      const artworkBlend = ease(progress + 1, 0.867, 0.96);
      room.sky.visible = artworkBlend >= 1;
      aligned.visible = artworkBlend > 0 && artworkBlend < 1;
      alignedMaterial.opacity = artworkBlend;
      for (const [index, { mesh }] of layers.entries()) {
        mesh.visible = !room.sky.visible;
        mesh.scale.set(
          duskWindow.width * scale * surround * (1 + 2 * skyPadding.x / 768),
          duskWindow.height * scale * surround * (1 + 2 * skyPadding.y / 640), 1,
        );
        mesh.position.set(skyX, skyY, duskWindow.z + index * 0.0001);
      }
      const moonSize = pose.moonRadius * 2 * haloExtent / windowMoon.radius;
      moon.mesh.position.set(pose.moon.x, pose.moon.y, pose.moon.z);
      moon.mesh.scale.set(moonSize * (1 - artworkBlend * 0.018), moonSize, 1);
      moon.material.color.copy(moonWarm).lerp(moonIvory, ease(pose.rise, 0.25, 0.99));
      moon.mesh.visible &&= progress >= -0.582;
      forest.material.opacity = pose.trees;
      room.windowGrain(ease(progress + 1, 0.785, 0.875));
      lighting(pose.deskLamp, pose.shelfLamp);
    },
    restore() {
      if (!changed) return;
      changed = false;
      room.sky.visible = true;
      aligned.visible = false;
      for (const { mesh } of layers) mesh.visible = false;
      room.windowGrain(1);
      lighting(1, 1);
    },
  };
}
