import { CylinderGeometry, DoubleSide, Group, PlaneGeometry, SphereGeometry, Vector3, type Object3D } from "three";
import type { Model } from "../night-room/model";
import { contactTexture, fiberTexture, randomSequence } from "../night-room/textures";
import { compact } from "./props";

// Keep the desk objects in letter-scene coordinates so both scenes can share them when integrated.
export function handoffObjects(model: Model, group: Group) {
  const brass = model.matte("#ae855b", { metalness: 0.53, roughness: 0.35 });
  const lacquer = model.matte("#332522", { roughness: 0.30, map: model.texture(fiberTexture("paper")) });
  const nib = model.matte("#695043", { metalness: 0.62, roughness: 0.43 });
  const pen = new Group();
  pen.position.set(-0.343, 0.021, 0.451);
  pen.rotation.y = 0.54;
  group.add(pen);
  const along = (from: number, to: number, radius: number, material: typeof brass, end = radius) => {
    const cylinder = model.cylinder([(from + to) / 2, 0, 0], end, radius, to - from, material, pen);
    cylinder.rotation.z = -Math.PI / 2;
  };
  along(-0.248, -0.225, 0.007, lacquer, 0.015);
  along(-0.225, -0.044, 0.015, lacquer, 0.016);
  along(-0.048, -0.026, 0.017, brass);
  along(-0.026, 0.059, 0.016, lacquer, 0.013);
  along(0.054, 0.067, 0.013, brass);
  along(0.067, 0.109, 0.012, nib, 0.001);
  model.rod([-0.211, 0.016, 0], [-0.125, 0.02, 0], 0.003, brass, pen);

  const cloth = model.texture(fiberTexture("linen"));
  cloth.repeat.set(2, 2);
  const linen = model.matte("#c9b69f", { map: cloth, bumpMap: cloth, bumpScale: 0.018, side: DoubleSide });
  const clothGeo = new PlaneGeometry(0.69, 0.55, 25, 23);
  const vertices = clothGeo.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i);
    vertices.setXYZ(i, x + Math.sin(y * 23) * 0.005, y, 0.023 + 0.011 * Math.sin(x * 29 + y * 7) + 0.006 * Math.sin(y * 27 - x * 17));
  }
  clothGeo.computeVertexNormals();
  const drape = model.mesh(clothGeo, linen, [-0.88, 0, -0.61], group);
  drape.rotation.set(-Math.PI / 2, 0, -0.27);
  const thread = model.matte("#9e8b75");
  const stalk = model.matte("#776237");
  const filament = new CylinderGeometry(1, 1, 1, 5, 1);
  const budGeometry = new SphereGeometry(1, 7, 5);
  const axis = new Vector3(0, 1, 0);
  function strand(root: Vector3, tip: Vector3, radius: number, material: typeof thread, parent: Object3D = group) {
    const direction = tip.clone().sub(root);
    const center = root.clone().lerp(tip, 0.5);
    const mesh = model.mesh(filament, material, [center.x, center.y, center.z], parent);
    mesh.scale.set(radius, direction.length(), radius);
    mesh.quaternion.setFromUnitVectors(axis, direction.normalize());
  }
  for (let i = 0; i < 54; i++) {
    const t = i / 53;
    const x = -0.337 + t * 0.674, y = -0.271;
    const root = new Vector3(x, y, 0.023 + 0.011 * Math.sin(x * 29 + y * 7) + 0.006 * Math.sin(y * 27 - x * 17));
    const tip = root.clone().add(new Vector3(Math.sin(i) * 0.003, -0.013 - 0.007 * Math.sin(i * 5), -0.004));
    strand(root, tip, 0.00057, thread, drape);
  }

  const random = randomSequence(303);
  const petals = ["#a38c60", "#c3a574", "#9f705d", "#d4b891"].map((tone) => model.matte(tone));
  const origin = new Vector3(0.482, 0.014, 0.52);
  const end = new Vector3(0.624, 0.039, -0.19);
  strand(origin, end, 0.003, stalk);
  for (let i = 0; i < 13; i++) {
    const root = origin.clone().lerp(end, 0.29 + i * 0.054);
    const side = i % 2 ? 1 : -1;
    const branch = root.clone().add(new Vector3(side * (0.016 + random() * 0.094), random() * 0.038, -0.025 - random() * 0.09));
    strand(root, branch, 0.00115, stalk);
    for (let j = 0; j < 5; j++) {
      const bud = branch.clone().add(new Vector3((random() - 0.5) * 0.031, random() * 0.012, (random() - 0.5) * 0.042));
      strand(branch, bud, 0.00054, stalk);
      const flower = model.mesh(budGeometry, petals[(i + j) % petals.length], [bud.x, bud.y, bud.z], group);
      flower.scale.set(0.003 + random() * 0.003, 0.004 + random() * 0.003, 0.005 + random() * 0.004);
      flower.rotation.set(random(), random() * 5, random());
    }
  }
  compact(model,pen);
  compact(model,drape);
  compact(model,group);
  const shade=model.flat("#fff",{
    map:model.texture(contactTexture()),opacity:.38,transparent:true,depthWrite:false,
  });
  model.panel([-.88,.003,-.61],.78,.62,shade,group,false).rotation.set(-Math.PI/2,0,-.27);
  model.panel([-.419,.004,.47],.43,.09,shade,group,false).rotation.set(-Math.PI/2,.007,-.54);
  model.panel([.52,.004,.16],.25,.73,shade,group,false).rotation.set(-Math.PI/2,0,-.19);
  return { linen };
}
