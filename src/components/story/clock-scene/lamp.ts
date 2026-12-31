import { DoubleSide, Group, LatheGeometry, TorusGeometry, Vector2 } from "three";
import type { Model } from "../night-room/model";
import { contactTexture, coverTexture, shadeLightTexture } from "../night-room/textures";

// The desk lamp from night-room/model.ts, expressed in desk-local coordinates.
export function addDeskLamp(model: Model) {
  const lamp = new Group();
  model.fixed.add(lamp);
  const iron = model.matte("#463841", { roughness: 0.73 });
  const brass = model.matte("#ac8059", { roughness: 0.56, metalness: 0.35 });
  const baseBrass = model.matte("#8e694d", {
    map: model.texture(coverTexture()), roughness: .62, metalness: .48,
  });
  const base = (rings: [number, number][], material: typeof brass) =>
    model.mesh(new LatheGeometry(rings.map(([r, y]) => new Vector2(r, y)), 96),
      material, [-.17, 0, -.041], lamp, false);
  const shadow = model.flat("#2c1a14", {
    map: model.texture(contactTexture()), transparent: true, opacity: 0.53, depthWrite: false,
  });
  model.panel([-.14, .002, -.025], .64, .55, shadow, lamp, false).rotation.x = -Math.PI / 2;
  base([[.208, .003], [.215, .007], [.216, .014], [.212, .027], [.204, .043], [.195, .054], [.185, .058]], iron);
  base([[.190, .053], [.191, .057], [.187, .063], [.177, .070], [.165, .075], [.136, .077], [0, .077]], baseBrass);
  model.rod([-.17, .066, -.041], [-.17, 1.04, -.041], .032, iron, lamp).castShadow = false;
  model.rod([-.17, 1.04, -.041], [0, 1.28, 0], .027, brass, lamp).castShadow = false;
  const shade = model.matte("#d6ae8d", {
    map: model.texture(coverTexture()), roughness: 0.93, side: DoubleSide,
    emissive: "#ffcb9c", emissiveMap: model.texture(shadeLightTexture()), emissiveIntensity: 1.12,
  });
  const lining = model.flat("#ffdf9f", { toneMapped: false });
  const rim = model.matte("#c29c78", { roughness: 0.77, emissive: "#f2bd83", emissiveIntensity: 0.32 });
  const profile = [[.328, 0], [.326, .039], [.305, .12], [.274, .191], [.237, .252], [.201, .287], [.176, .301]];
  const geometry = new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 64);
  const vertices = geometry.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), z = vertices.getZ(i);
    const theta = Math.atan2(x, z);
    const pleat = 1 + 0.016 * (0.5 + Math.cos(theta * 16) / 2);
    vertices.setX(i, x * pleat);
    vertices.setZ(i, z * pleat);
  }
  geometry.computeVertexNormals();
  model.mesh(geometry, shade, [0, 1.016, 0], lamp, false);
  for (const [radius, y] of [profile[0], profile[profile.length - 1]]) {
    model.mesh(new TorusGeometry(radius, .012, 8, 48), rim, [0, 1.016 + y, 0], lamp, false).rotation.x = -Math.PI / 2;
  }
  model.ellipsoid([0, 1.122, 0], [.123, .066, .123], lining, lamp).castShadow = false;
  model.cylinder([0, 1.063, 0], .048, .063, .045, brass, lamp).castShadow = false;
  return lamp;
}
