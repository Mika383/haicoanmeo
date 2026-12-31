import {
  CatmullRomCurve3, ConeGeometry, Group, PointLight, SphereGeometry, TorusGeometry,
  TubeGeometry, Vector3, type Material, type PerspectiveCamera,
} from "three";
import type { Model } from "../night-room/model";
import { paint, randomSequence } from "../night-room/textures";
import type { OpeningSize } from "./path";
import { compact } from "./props";

export function hangingLine(model: Model, parent: Group, timber: Material, floor: number) {
  const fixture = new Group();
  parent.add(fixture);
  const string = model.matte("#9f835d", {
    map: model.texture(paint(160,32, ctx => {
      ctx.fillStyle="#c5ac80";
      ctx.fillRect(0,0,160,32);
      const random = randomSequence(77);
      for(let i=0;i<290;i++) {
        ctx.strokeStyle = i%4 ? "#45332267" : "#f6d4a180";
        const x = random()*160, y=random()*32;
        ctx.beginPath();
        ctx.moveTo(x,y);
        ctx.lineTo(x+4+random()*12,y+3+random()*7);
        ctx.stroke();
      }
    })),
    roughness:1,
  });
  const poles = [-1,1].map(() => model.box([0,0,0],[.064,1,.064],timber,.009,fixture));
  const dummy = new TubeGeometry(new CatmullRomCurve3([new Vector3(), new Vector3(.1,0,0)]),32,.0045,6);
  const rope = model.mesh(dummy,string,[0,0,0],fixture,false);
  const drop = model.cylinder([0,0,0],.0025,.0025,1,string,fixture);
  const socketInk = model.matte("#3c322d",{roughness:.8});
  const bulbGlass = model.matte("#c0ae90",{
    roughness:.29,emissive:"#ffbd71",emissiveIntensity:0,
  });
  const envelope=new SphereGeometry(1,12,9);
  const lamps = Array.from({length:7},()=>{
    const pendant=new Group();
    fixture.add(pendant);
    model.cylinder([0,-.024,0],.0022,.0022,.048,socketInk,pendant);
    model.cylinder([0,-.048,0],.007,.0075,.014,socketInk,pendant);
    const bulb=model.mesh(envelope,bulbGlass,[0,-.062,0],pendant,false);
    bulb.scale.set(.011,.017,.011);
    return pendant;
  });
  const halo = model.flat("#fff",{
    transparent:true,depthWrite:false,opacity:0,toneMapped:false,
    map:model.texture(paint(64,64,ctx=>{
      const glow=ctx.createRadialGradient(32,32,0,32,32,31);
      glow.addColorStop(0,"#ffb35b88");
      glow.addColorStop(.42,"#ffc17023");
      glow.addColorStop(1,"#ffb35b00");
      ctx.fillStyle=glow;
      ctx.fillRect(0,0,64,64);
    })),
  });
  const halos=lamps.map(lamp=>model.panel([0,-.062,.012],.11,.11,halo,lamp,false));

  function layout(camera: PerspectiveCamera, size: OpeningSize) {
    const mobile=size.mobile;
    const compact=mobile && size.height<=710;
    const photoX=mobile?.504:.754;
    const photoY=mobile?(compact?.502:.474):.287;
    const z=-5.204;
    const left=mobile?.066:-.013;
    const right=mobile?.936:.979;
    const sag=mobile?.048:.030;
    function lineY(u: number) {
      return (mobile?photoY-sag:.080)+4*u*(1-u)*sag;
    }
    function at(x: number,y: number) {
      const direction=new Vector3(2*x-1,1-2*y,.35).unproject(camera).sub(camera.position);
      return camera.position.clone().addScaledVector(direction,(z-camera.position.z)/direction.z);
    }
    function anchor(u: number) {
      return at(left+(right-left)*u,lineY(u));
    }
    const points=Array.from({length:25},(_,i)=>anchor(i/24));
    for(const [index,pole] of poles.entries()) {
      const tie=points[index?points.length-1:0];
      pole.position.set(tie.x,(tie.y+floor)/2+.015,tie.z);
      pole.scale.set(mobile?.58:1,tie.y-floor+.045,mobile?.58:1);
    }
    const tube=new TubeGeometry(new CatmullRomCurve3(points),44,mobile?.00265:.00315,7);
    model.geometry.delete(rope.geometry);
    rope.geometry.dispose();
    rope.geometry=tube;
    model.geometry.add(tube);
    drop.visible=!mobile;
    if(!mobile) {
      const top=anchor((photoX-left)/(right-left));
      const bottom=at(photoX,photoY);
      drop.position.copy(top).lerp(bottom,.5);
      drop.quaternion.setFromUnitVectors(new Vector3(0,-1,0),bottom.clone().sub(top).normalize());
      drop.scale.y=top.distanceTo(bottom);
    }
    const places=mobile?[.10,.23,.34,.67,.83,.93]:[.10,.23,.36,.49,.61,.85,.94];
    lamps.forEach((lamp,i)=>{
      lamp.visible=i<places.length;
      if(!lamp.visible) return;
      lamp.position.copy(anchor(places[i]));
      lamp.scale.setScalar(mobile?.50:(i%3===1?.78:.89));
    });
  }

  return {
    layout,
    light(dark: boolean) {
      bulbGlass.emissiveIntensity=dark?1.7:0;
      halo.opacity=dark?.72:0;
      for(const glow of halos) glow.visible=dark;
    },
  };
}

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

