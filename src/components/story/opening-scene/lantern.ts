import { ConeGeometry, Group, PointLight, TorusGeometry, type Material } from "three";
import type { Model } from "../night-room/model";
import { compact } from "./props";

export function makeLantern(model: Model, parent: Group, iron: Material, brass: Material, glass: Material) {
  const body = new Group();
  parent.add(body);
  const soot = model.matte("#5e4736",{roughness:.88});
  const wax = model.matte("#dfbe86",{emissive:"#f4993d",emissiveIntensity:.27});
  const flameMaterial = model.flat("#fff6b7",{toneMapped:false});
  const ember = model.flat("#fcb45e",{toneMapped:false});
  const edge = .052;
  model.box([0,.012,0],[.141,.024,.127],iron,.012,body);
  model.box([0,.032,0],[.112,.015,.102],brass,.004,body);
  const roof = model.mesh(new ConeGeometry(.091,.066,4,1),iron,[0,.205,0],body,false);
  roof.rotation.y=Math.PI*.25;
  model.box([0,.171,0],[.132,.017,.119],soot,.006,body);
  for(const x of [-edge,edge]) for(const z of [-.048,.048]) {
    model.box([x,.103,z],[.009,.14,.009],iron,.002,body);
  }
  for(let side=0;side<4;side++) {
    const angle=side*Math.PI*.5;
    model.panel([Math.sin(angle)*.051,.100,Math.cos(angle)*.049],.099,.133,glass,body,false).rotation.y=angle;
  }
  const handle = model.mesh(new TorusGeometry(.029,.0035,8,24,Math.PI),brass,[0,.23,0],body,false);
  handle.rotation.y=.31;
  model.cylinder([0,.057,0],.024,.026,.038,wax,body);
  model.rod([0,.076,0],[0,.084,0],.0022,soot,body);
  model.ellipsoid([.001,.097,0],[.007,.018,.006],ember,body);
  model.ellipsoid([.0015,.095,.0037],[.0035,.011,.003],flameMaterial,body);
  const light=new PointLight("#ffae64",.52,2,2);
  light.position.set(.015,.115,-.007);
  body.add(light);
  compact(model,body);
  return {body,light};
}
