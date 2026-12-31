import {
  DirectionalLight, DoubleSide, ExtrudeGeometry, Group, HemisphereLight, PerspectiveCamera,
  PlaneGeometry, Points, PointsMaterial, Float32BufferAttribute, BufferGeometry,
  MirroredRepeatWrapping, RepeatWrapping, Shape, SpotLight, Vector3,
} from "three";
import { desk } from "../night-room/camera.js";
import type { Model } from "../night-room/model";
import { contactTexture, fiberTexture, paint, randomSequence, woodTexture } from "../night-room/textures";
import { makeLantern } from "./lantern";
import { openingForest } from "./forest";
import { handoffObjects } from "./handoff";
import {
  bayDepth, coverPlacement, coverPoint, deskCenter, openingCamera, shadeLeft, shadeRight, shadeZ,
  smooth, tableHeight,
} from "./path";
import { compact, tableProps } from "./props";
import { makeShade, shadeLift } from "./shade";

async function bitmap(name: string) {
  const response=await fetch("/story/opening/"+name);
  if(!response.ok) throw new Error("Opening texture unavailable: "+name);
  return createImageBitmap(await response.blob());
}

function claySurface() {
  return paint(512,256,ctx=>{
    const random=randomSequence(328);
    const stone=ctx.createLinearGradient(0,0,0,256);
    stone.addColorStop(0,"#b67653");
    stone.addColorStop(.18,"#d29a75");
    stone.addColorStop(.27,"#b37451");
    stone.addColorStop(.71,"#a96a4b");
    stone.addColorStop(1,"#764939");
    ctx.fillStyle=stone;
    ctx.fillRect(0,0,512,256);
    for(let i=0;i<8200;i++) {
      ctx.fillStyle=i%3===0?"#613c2d46":"#ffe3be29";
      ctx.fillRect(random()*512,random()*256,.4+random()**2*2.1,.4+random()**2*2);
    }
    for(let i=0;i<38;i++){
      const x=random()*512,y=40+random()*164;
      const streak=ctx.createLinearGradient(x,0,x+12,0);
      streak.addColorStop(0,"#f1cdaa00");
      streak.addColorStop(.4,"#f0cb9c46");
      streak.addColorStop(1,"#f0cb9c00");
      ctx.fillStyle=streak;
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.quadraticCurveTo(x+9,y+30,x+9,y+8+random()*49);
      ctx.lineTo(x+3,y+5);
      ctx.fill();
    }
    for(let i=0;i<7;i++){
      const x=random()*512;
      ctx.fillStyle="#efd4ad90";
      ctx.fillRect(x,23+random()*5,3+random()*9,1.4+random()*2);
    }
  });
}

function makeDrape(model: Model, parent: Group, x: number, side: number) {
  const cloth=model.texture(fiberTexture("linen"));
  cloth.repeat.set(3,5);
  const fabric=model.matte("#632d44",{
    map:cloth,emissiveMap:cloth,emissive:"#793548",emissiveIntensity:.53,bumpMap:cloth,bumpScale:.031,side:DoubleSide,roughness:.97,
  });
  const curtain=new PlaneGeometry(.51,2.6,37,28);
  const { position }=curtain.attributes;
  for(let i=0;i<position.count;i++) {
    const u=position.getX(i),v=position.getY(i);
    const gather=1-.24*Math.exp(-((v+.45)**2)/.11);
    const pleat=.043*Math.cos((u+.255)*86+v*.73)+.018*Math.sin(u*39-v*2.5);
    position.setXYZ(i,u*gather+side*.034*Math.sin(v*2.4),v,pleat+.031*Math.sin(v*3+u*12));
  }
  curtain.computeVertexNormals();
  model.mesh(curtain,fabric,[x,.55,shadeZ+.19],parent,false,false);
}

function makeWindow(model: Model, mount: Group) {
  const casing=new Group();
  casing.name="casing";
  mount.add(casing);
  const wood=model.texture(woodTexture(false));
  const frame=model.matte("#896651",{map:wood,emissiveMap:wood,emissive:"#ad6d4a",emissiveIntensity:.48,bumpMap:wood,bumpScale:.008,roughness:.84});
  const trim=model.matte("#7d5542",{map:wood,emissiveMap:wood,emissive:"#bf805e",emissiveIntensity:.58,roughness:.86});
  const jambWood=model.texture(paint(256,512,ctx=>{
    const random=randomSequence(39);
    ctx.fillStyle="#a77d63";
    ctx.fillRect(0,0,256,512);
    for(let i=0;i<540;i++){
      const x=random()*256, bend=random()*2.2-1.1;
      ctx.strokeStyle=i%3===0?"#efc59831":"#56362024";
      ctx.lineWidth=.31+random()**2*1.37;
      ctx.beginPath();
      ctx.moveTo(x,-4);
      ctx.bezierCurveTo(x+bend,124,x-bend,361,x+bend*.6,516);
      ctx.stroke();
    }
  }));
  const jamb=model.matte("#aa8b77",{
    map:jambWood,bumpMap:jambWood,bumpScale:.0032,roughness:.83,
    emissiveMap:jambWood,emissive:"#b48361",emissiveIntensity:.45,
  });
  const metal=model.matte("#ab7b53",{roughness:.47,metalness:.32});
  const plaster=model.matte("#80584d",{map:model.texture(fiberTexture("plaster")),roughness:.99});
  const halfWidth=(shadeRight-shadeLeft)/2;
  const middle=(shadeLeft+shadeRight)/2;
  for(const side of [-1,1]) {
    const x=middle+side*(halfWidth+.05);
    model.box([x,.37,shadeZ-.07],[.21,2.38,.27],side<0?jamb:frame,.019,casing,false);
    model.box([x-side*.071,.37,shadeZ+.072],[.034,2.36,.060],side<0?jamb:trim,.008,casing,false);
    if(side<0) model.box([x+side*1.26,.43,shadeZ-.17],[2.42,3.05,.24],plaster,.009,casing,false);
    makeDrape(model,casing,x+side*.16,side);
  }
  model.box([middle,1.53,shadeZ-.075],[halfWidth*2+.22,.155,.25],frame,.014,casing,false);
  model.box([middle,-.673,shadeZ-.12],[halfWidth*2+.29,.086,.31],frame,.014,casing,false);
  model.box([middle,-.80,shadeZ-.25],[halfWidth*2+.26,.21,.145],plaster,.009,casing,false);
  compact(model,casing);
  const glass=model.flat("#abb2a4",{transparent:true,opacity:.09,depthWrite:false,side:DoubleSide});
  const sunEdge=model.flat("#e5c79f",{transparent:true,opacity:.12,depthWrite:false});
  const doors=[-1,1].map(side=>{
    const hinge=new Group();
    hinge.position.set(middle+side*(halfWidth-.035),.405,shadeZ-.199);
    mount.add(hinge);
    const span=halfWidth-.038, height=1.985;
    const inner=span*.5*(-side);
    for(const x of [0,-side*span]) model.box([x,0,0],[.067,height,.074],frame,.009,hinge,false);
    for(const y of [-height*.5,-.16,height*.5]) model.box([inner,y,0],[span,.066,.071],frame,.008,hinge,false);
    model.panel([inner,0,0],span-.04,height-.04,glass,hinge,false);
    model.panel([inner,-.86,.038],span-.1,.014,sunEdge,hinge,false);
    model.box([-side*(span-.039),-.21,.068],[.101,.025,.040],metal,.009,hinge,false);
    compact(model,hinge);
    return {side,hinge};
  });
  return (progress: number)=> {
    for(const {side,hinge} of doors) {
      const opening=side<0?smooth(.145,.515,progress):smooth(.205,.57,progress);
      hinge.rotation.y=-side*2.08*opening;
    }
  };
}

function tableLight(model: Model, parent: Group, leaves: ImageBitmap, window: ImageBitmap) {
  const cast=model.texture(paint(960,600,ctx=>{
    ctx.filter="blur(5px)";
    ctx.fillStyle="#2a1b196b";
    for(const x of [-280,70,410,760,1100]) {
      ctx.beginPath();
      ctx.moveTo(x,0); ctx.lineTo(x+25,0); ctx.lineTo(x+267,600); ctx.lineTo(x+205,600);
      ctx.fill();
    }
    ctx.filter="none";
    ctx.globalAlpha=.58;
    ctx.drawImage(window,0,0,960,600);
    ctx.globalAlpha=.72;
    ctx.drawImage(leaves,-90,-96,880,620);
  }));
  const light=model.texture(paint(930,560,ctx=>{
    ctx.save();
    ctx.translate(380,155);
    ctx.scale(555,575);
    const glow=ctx.createRadialGradient(0,0,0,0,0,1);
    glow.addColorStop(0,"#ffe4a0a5");
    glow.addColorStop(.44,"#ffcd835e");
    glow.addColorStop(1,"#eac18d00");
    ctx.fillStyle=glow;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }));
  const streak=model.texture(paint(440,330,ctx=>{
    ctx.filter="blur(11px)";
    const glow=ctx.createLinearGradient(0,0,450,305);
    glow.addColorStop(0,"#fff0bbf0");
    glow.addColorStop(.41,"#ffc97291");
    glow.addColorStop(1,"#ffd59700");
    ctx.fillStyle=glow;
    ctx.beginPath();
    ctx.moveTo(67,-14);ctx.lineTo(130,-12);ctx.lineTo(448,312);ctx.lineTo(402,350);
    ctx.fill();
    ctx.filter="blur(2px)";
    ctx.fillStyle="#fff0bd9e";
    ctx.fillRect(68,1,59,9);
  }));
  function decal(map: typeof light,y: number) {
    const matte=model.flat("#fff",{map,transparent:true,depthWrite:false,toneMapped:false});
    const mesh=model.panel([0,y,deskCenter-bayDepth/2],desk.width-.12,desk.depth+bayDepth-.11,matte,parent,false);
    mesh.rotation.x=-Math.PI/2;
    mesh.renderOrder=-2;
    return {matte,mesh};
  }
  const pool=decal(light,tableHeight+.0007);
  const slit=decal(streak,tableHeight+.0011);
  const shadow=decal(cast,tableHeight+.0018);
  return (progress: number,dark: boolean,exit: number)=>{
    const open=shadeLift(progress);
    slit.mesh.position.x=-.16+.50*open;
    pool.mesh.position.x=-.42+.47*open;
    pool.mesh.scale.x=(desk.width-.12)*(.60+.40*open);
    pool.matte.color.set(dark?"#b78583":"#ffffff");
    pool.matte.opacity=(dark?.20:.52)*(.23+.77*open)*(1-exit);
    slit.matte.opacity=dark?0:(1-smooth(.04,.39,progress))*.85;
    shadow.matte.opacity=(dark?.18:.68)*(.27+.73*open)*(1-.64*exit);
  };
}

function printBack(model: Model, mount: Group) {
  const shape=new Shape();
  shape.moveTo(0,1);
  shape.lineTo(0,.30);
  shape.bezierCurveTo(0,.134,.225,0,.5,0);
  shape.bezierCurveTo(.775,0,1,.134,1,.30);
  shape.lineTo(1,1);
  shape.closePath();
  const material=model.matte("#d3b591",{roughness:.91,side:DoubleSide});
  const make=(mobile: boolean)=>{
    const geometry=new ExtrudeGeometry(shape,{curveSegments:16,depth:.003,bevelEnabled:false});
    const vertices=geometry.attributes.position;
    for(let i=0;i<vertices.count;i++) {
      const p=coverPoint(mobile,vertices.getX(i),vertices.getY(i));
      vertices.setXYZ(i,p.x,p.y,p.z-.007+vertices.getZ(i));
    }
    geometry.computeVertexNormals();
    const paper=model.mesh(geometry,material,[0,0,0],mount,false);
    paper.name="cover";
    return paper;
  };
  const wide=make(false), tall=make(true);
  return (mobile: boolean,visible: boolean)=>{
    wide.visible=!mobile&&visible;
    tall.visible=mobile&&visible;
  };
}

export type OpeningPose = {
  progress: number; width: number; height: number; dpr: number; dark: boolean;
  time?: number; moving?: boolean; tug?: number; poster?: boolean;
};

export async function createOpeningScene(
  model: Model, camera: PerspectiveCamera,
  { logo, slice }: { logo: ImageBitmap; slice: () => Promise<void> },
) {
  const [leaves,window]=await Promise.all([bitmap("leaves.webp"),bitmap("window.webp")]);
  const previousGeometry=new Set(model.geometry);
  const previousMaterials=new Set(model.materials);
  const previousTextures=new Set(model.textures);
  const mount=new Group();
  model.fixed.add(mount);
  const forest=openingForest();
  const sky=model.flat("#fff",{toneMapped:false,map:model.texture(forest.light)});
  model.texture(forest.dark);
  forest.light.wrapS=forest.dark.wrapS=MirroredRepeatWrapping;
  const landscape=model.panel([0,1.2,-36],94,48,sky,mount,false);
  const skyUvs=landscape.geometry.attributes.uv.clone();
  for(let i=0;i<skyUvs.count;i++) skyUvs.setXY(i,.5+(skyUvs.getX(i)-.5)*94/67,skyUvs.getY(i)*1.2);
  // This panel has its own UVs so the shared Model plane stays available to props.
  landscape.geometry=landscape.geometry.clone();
  landscape.geometry.setAttribute("uv",skyUvs);
  model.geometry.add(landscape.geometry);
  await slice();

  const updateWindow=makeWindow(model,mount);
  const updateShade=makeShade(model,mount,logo,leaves);
  const updateTableLight=tableLight(model,mount,leaves,window);
  leaves.close();
  window.close();
  const wood=model.texture(woodTexture(false));
  wood.anisotropy=8;
  wood.wrapT=RepeatWrapping;
  const walnut=model.matte("#bb9b85",{map:wood,bumpMap:wood,bumpScale:.017,roughness:.73});
  const railWood=model.matte("#84634d",{map:wood,roughness:.88});
  // Extend the far edge into the bay while retaining the original walnut UVs at the letter end.
  const table=model.box([0,tableHeight-.086,deskCenter-bayDepth/2],[desk.width,.172,desk.depth+bayDepth],walnut,.075,mount,false);
  const {uv,normal}=table.geometry.attributes;
  const arc=Math.PI*.075/2;
  const extension=bayDepth/(desk.depth-.15+arc);
  for(let i=0;i<uv.count;i++) {
    if(normal.getY(i)>.1) uv.setY(i,uv.getY(i)*(1+extension));
  }
  for(const x of [-1.43,1.43]) for(const z of [deskCenter-.82,deskCenter+.82]) {
    model.box([x,tableHeight-.38,z],[.105,.65,.105],walnut,.011,mount,false);
  }
  const railing=new Group();
  mount.add(railing);
  railing.rotation.y=-.055;
  railing.position.z=-bayDepth;
  model.box([0,-.75,-5.64],[7.2,.066,.14],railWood,.013,railing,false);
  model.box([0,-1.43,-5.64],[7.2,.070,.115],railWood,.007,railing,false);
  for(let i=-9;i<=9;i++) {
    model.box([i*.56,-1.09,-5.64],[i%4===0?.054:.032,.65,.068],railWood,.006,railing,false);
  }
  model.box([0,-1.47,-4.9],[7.2,.08,1.5],railWood,.006,railing,false);
  compact(model,railing);
  await slice();

  const earth=model.texture(claySurface());
  const clay=model.matte("#ceada0",{map:earth,emissiveMap:earth,emissive:"#bb6e4d",emissiveIntensity:.25,bumpMap:earth,bumpScale:.013,roughness:.92});
  const soil=model.matte("#483526",{map:model.texture(fiberTexture("plaster")),roughness:.98});
  const props=tableProps(model,mount,clay,soil);
  const updatePrint=printBack(model,mount);
  const handoff=new Group();
  handoff.position.set(0,tableHeight,deskCenter);
  mount.add(handoff);
  const {linen}=handoffObjects(model,handoff);
  const brass=model.matte("#ab8055",{roughness:.47,metalness:.36});
  const lantern=makeLantern(model,mount,model.matte("#3b2b29"),brass,
    model.flat("#eacda5",{transparent:true,depthWrite:false,side:DoubleSide,opacity:.13}));
  lantern.body.name="lantern";
  const shade=model.flat("#fff",{
    map:model.texture(contactTexture()),transparent:true,opacity:.80,depthWrite:false,
  });
  const cast=model.panel([0,tableHeight+.004,0],1,1,shade,mount,false);
  cast.rotation.x=-Math.PI/2;

  const dustGeometry=new BufferGeometry();
  const random=randomSequence(125);
  const particles=Array.from({length:32},()=>[-1.05+random()*1.6,-.53+random()*.65,-4.33+random()*1.22]).flat();
  dustGeometry.setAttribute("position",new Float32BufferAttribute(particles,3));
  model.geometry.add(dustGeometry);
  const motes=model.texture(paint(32,32,ctx=>{
    const glow=ctx.createRadialGradient(16,16,0,16,16,16);
    glow.addColorStop(0,"#fff5dc");
    glow.addColorStop(.27,"#fff5dcab");
    glow.addColorStop(1,"#fff5dc00");
    ctx.fillStyle=glow;
    ctx.fillRect(0,0,32,32);
  }));
  const dustMaterial=new PointsMaterial({map:motes,size:.013,transparent:true,depthWrite:false,opacity:.35});
  model.materials.add(dustMaterial);
  const dust=new Points(dustGeometry,dustMaterial);
  mount.add(dust);

  const fill=new HemisphereLight("#fff0dc","#9d6752",1.15);
  const sun=new DirectionalLight("#ffe1b4",2.25);
  sun.position.set(-3.6,1.65,-6.8);
  const bounce=new DirectionalLight("#ffcb9d",.44);
  bounce.position.set(-2.2,1.5,-1.47);
  const deskLamp=new SpotLight("#ffd0aa",0,6,.63,.94,1.6);
  const deskSun=new SpotLight("#ffe2bd",0,7.5,.69,.89,1.64);
  const deskOrigin=new Vector3(0,tableHeight,deskCenter);
  deskLamp.position.set(-.76,1.31,-.82).add(deskOrigin);
  deskLamp.target.position.set(.27,0,.18).add(deskOrigin);
  deskSun.position.set(-.95,1.45,-.68).add(deskOrigin);
  deskSun.target.position.set(.06,0,.09).add(deskOrigin);
  const lights=[fill,sun,sun.target,bounce,deskLamp,deskLamp.target,deskSun,deskSun.target];

  const look=new Vector3();

  const geometry=[...model.geometry].filter(item=>!previousGeometry.has(item)&&item!==model.plane&&item!==model.sphere);
  const materials=[...model.materials].filter(item=>!previousMaterials.has(item));
  const textures=[...model.textures].filter(item=>!previousTextures.has(item));
  return {
    lights,
    textures,
    dispose() {
      mount.removeFromParent();
      for(const light of lights) light.removeFromParent();
      for(const item of geometry) { item.dispose(); model.geometry.delete(item); }
      for(const item of materials) { item.dispose(); model.materials.delete(item); }
      for(const item of textures) { item.dispose(); model.textures.delete(item); }
    },
    pose({progress,width,height,dark,time=0,moving=false,tug=0,poster=false}: OpeningPose) {
      const theme=dark?"dark":"light", mobile=width<700;
      const size={width,height,mobile};
      const {eye,target,up,fov,exit}=openingCamera(progress,size);
      camera.aspect=size.width/size.height;
      camera.fov=fov;
      camera.position.set(eye.x,eye.y,eye.z);
      camera.up.set(up.x,up.y,up.z);
      camera.lookAt(look.set(target.x,target.y,target.z));
      camera.updateProjectionMatrix();
      const lift=shadeLift(progress);
      updateWindow(progress);
      updateShade(progress,theme,time,tug);
      updateTableLight(progress,dark,exit);
      props(mobile,dark,lift,time,smooth(.45,.63,progress)*(1-smooth(.79,.89,progress)));
      updatePrint(mobile,!poster);
      sky.map=forest[theme];
      const paper=coverPlacement(mobile);
      cast.position.set(paper.x,tableHeight+.004,paper.z-.035);
      cast.scale.set(paper.width*1.17,.18,1);
      cast.visible=true;
      lantern.body.position.set(mobile?.77:.15,tableHeight,mobile?-3.66:-4.18);
      lantern.body.scale.setScalar(mobile?1.09:1.07);
      lantern.body.visible=dark;
      lantern.light.intensity=dark&&exit<.8?.44:0;
      dust.visible=!dark&&moving&&progress>.20&&progress<.82;
      dustMaterial.opacity=.62*smooth(.20,.45,progress)*(1-smooth(.72,.82,progress));
      dust.position.set(Math.sin(time*.53)*.11,Math.sin(time*.71)*.08,.092*Math.sin(time*.39));
      fill.color.set(dark?"#9fb5e2":"#fff0dc");
      fill.groundColor.set(dark?"#463348":"#8e5e46");
      fill.intensity=(dark?.65:.51+.76*lift)*(1-exit)+(dark?.56:1.12)*exit;
      sun.color.set(dark?"#9eb5e6":"#ffe0b5");
      sun.position.set(dark?-2.5:-3.6,1.65,-6.8);
      sun.position.lerp(look.set(dark?-1.52:-2.55,dark?2.81:2.43,-2.77).add(deskOrigin),exit);
      sun.target.position.copy(deskOrigin).multiplyScalar(exit);
      sun.intensity=(dark?.75:.29+2.05*lift)*(1-exit)+(dark?.96:1.94)*exit;
      bounce.intensity=(dark?.47:.34+.24*lift)*(1-exit)+.30*exit;
      deskLamp.intensity=dark?5.5*exit:0;
      deskSun.intensity=dark?0:4.4*exit;
      linen.color.set(dark?"#9d8c80":"#c9b69f");
    },
  };
}
