import {
  BoxGeometry, BufferGeometry, Color, DirectionalLight, DoubleSide, Float32BufferAttribute,
  Group, HemisphereLight, PerspectiveCamera, PlaneGeometry, RepeatWrapping,
  ShaderMaterial, SpotLight, Vector2, Vector3, type Scene, type Texture,
} from "three";
import { desk } from "../night-room/camera.js";
import { Model, windowOpening } from "../night-room/model";
import { contactTexture, fiberTexture, paint, woodTexture } from "../night-room/textures";
import { hangingLine, makeLantern } from "./balcony-details";
import { handoffObjects } from "./handoff";
import { paintDawn } from "./dawn";
import { backdropHeight, extendOpeningBackdrop, forestOverscan, paintOpeningSky } from "./landscape";
import { openingCamera, openingPose, slatCount, smooth, welcomeStop, type OpeningSize, type OpeningTheme } from "./path";
import { balconyProps, compact } from "./props";

const {width,height} = windowOpening;
const top = height/2 + .20;
const bottom = -1.30;
const pitch = height/slatCount;
const deck = -.65;
const deskCenter = -3.12;

function blindTexture(logo: ImageBitmap, dark: boolean) {
  const fiber = fiberTexture("linen");
  const texture = paint(1024,832,ctx => {
    const transmit = ctx.createRadialGradient(dark?503:145, dark?410:490, dark?76:26, dark?500:240,465,840);
    transmit.addColorStop(0,dark?"#eed9c5":"#fff2ce");
    transmit.addColorStop(.54,dark?"#c0a99a":"#eddbc1");
    transmit.addColorStop(1,dark?"#86736e":"#d2b79c");
    ctx.fillStyle=transmit;
    ctx.fillRect(0,0,1024,832);
    ctx.drawImage(logo,344,228,336,336*logo.height/logo.width);
    const textile=ctx.createPattern(fiber.image as OffscreenCanvas,"repeat");
    if(textile) {
      ctx.fillStyle=textile;
      ctx.globalCompositeOperation="multiply";
      ctx.globalAlpha=.32;
      ctx.fillRect(0,0,1024,832);
    }
    ctx.globalAlpha=1;
    ctx.globalCompositeOperation="source-over";
    for(let i=0;i<slatCount;i++) {
      const y=i*832/slatCount;
      const bevel=ctx.createLinearGradient(0,y,0,y+832/slatCount);
      bevel.addColorStop(0,dark?"#dac1af45":"#fff8df79");
      bevel.addColorStop(.19,"#fff7ed00");
      bevel.addColorStop(.69,"#59432e00");
      bevel.addColorStop(1,dark?"#34242e38":"#83523960");
      ctx.fillStyle=bevel;
      ctx.fillRect(0,y,1024,832/slatCount);
    }
  });
  fiber.dispose();
  return texture;
}

async function morningTexture() {
  try {
    const response = await fetch("/story/opening/dawn.webp");
    if (!response.ok) throw new Error("Dawn plate missing");
    const bitmap = await createImageBitmap(await response.blob());
    try {
      return extendOpeningBackdrop(bitmap, false);
    } finally {
      bitmap.close();
    }
  } catch {
    const day = paintDawn();
    try {
      return extendOpeningBackdrop(day.image as OffscreenCanvas, false);
    } finally {
      day.dispose();
    }
  }
}

function backdropGeometry() {
  // Keep the original plate in place. Continue its bottom into the slope under the balcony.
  const originalBottom = -13.1;
  const rows = [
    { y: 28.9, z: -42, v: 1 },
    { y: originalBottom + 32, z: -42, v: (1 + forestOverscan) / backdropHeight },
    { y: originalBottom, z: -42, v: forestOverscan / backdropHeight },
    { y: -35, z: -37, v: .105 / backdropHeight },
    { y: -44, z: -4.9, v: 0 },
  ];
  const positions = rows.flatMap(({ y, z }) => [-.5, y, z, .5, y, z]);
  const uvs = rows.flatMap(({ v }) => [0, v, 1, v]);
  const indices = rows.slice(1).flatMap((_, i) => {
    const vertex = 2 * i;
    return [vertex, vertex + 2, vertex + 1, vertex + 1, vertex + 2, vertex + 3];
  });
  return new BufferGeometry()
    .setAttribute("position", new Float32BufferAttribute(positions, 3))
    .setAttribute("uv", new Float32BufferAttribute(uvs, 2))
    .setIndex(indices);
}

function reflectingGlass(plate: Texture) {
  return new ShaderMaterial({
    uniforms:{plate:{value:plate},night:{value:0},verticalFit:{value:new Vector2(1/backdropHeight,forestOverscan/backdropHeight)}},
    transparent:true,depthWrite:false,side:DoubleSide,
    vertexShader:`
      varying vec3 surface;
      varying vec3 perpendicular;
      void main() {
        surface=(modelMatrix*vec4(position,1.)).xyz;
        perpendicular=normalize(mat3(modelMatrix)*normal);
        gl_Position=projectionMatrix*viewMatrix*vec4(surface,1.);
      }
    `,
    fragmentShader:`
      uniform sampler2D plate;
      uniform float night;
      uniform vec2 verticalFit;
      varying vec3 surface;
      varying vec3 perpendicular;
      void main(){
        vec3 eye=normalize(cameraPosition-surface);
        vec3 n=normalize(perpendicular);
        vec3 ray=reflect(-eye,n);
        vec2 uv=clamp(vec2(.50-ray.x*.27,.36+ray.y*.68),.02,.98);
        uv.y=uv.y*verticalFit.x+verticalFit.y;
        vec3 color=texture2D(plate,uv).rgb;
        float fresnel=pow(1.-abs(dot(eye,n)),2.2);
        gl_FragColor=vec4(mix(color,vec3(.18,.225,.24),.21),mix(.067,.083,night)+.12*fresnel);
        #include <colorspace_fragment>
      }
    `,
  });
}

export async function createOpeningScene(
  model: Model, scene: Scene, logo: ImageBitmap, slice: () => Promise<void>,
) {
  const mount = new Group();
  mount.position.set(windowOpening.x,windowOpening.y,-3.18);
  scene.add(mount);
  const wood=model.texture(woodTexture(false));
  const boards=model.texture(woodTexture(true));
  const plaster=model.texture(fiberTexture("plaster"));
  const textile=model.texture(fiberTexture("linen"));
  await slice();
  const walnut=model.matte("#b99b86",{map:wood,roughness:.82});
  const trim=model.matte("#8f6e61",{map:wood,roughness:.79});
  const tabletop=model.matte("#b99b86",{map:wood,bumpMap:wood,bumpScale:.022,roughness:.68});
  const board=model.matte("#a28470",{map:boards,roughness:.90});
  const wall=model.matte("#b99591",{map:plaster,roughness:.97});
  const drape=model.matte("#92667f",{map:textile,roughness:1,side:DoubleSide});
  const brass=model.matte("#bc9360",{roughness:.48,metalness:.24});
  const iron=model.matte("#49403b",{roughness:.84});
  const clay=model.matte("#c28767",{map:plaster,roughness:.94});
  const soil=model.matte("#493a28",{map:plaster});
  const linenMaps={
    light:model.texture(blindTexture(logo,false)),
    dark:model.texture(blindTexture(logo,true)),
  };
  const linen=model.flat("#fff",{map:linenMaps.light,toneMapped:false,vertexColors:true});
  const thread=model.matte("#937f61",{map:textile,roughness:1});
  const brightGap=model.flat("#fff2cb",{
    toneMapped:false,
    map:model.texture(paint(192,32,ctx=>{
      const gradient=ctx.createLinearGradient(0,0,192,0);
      gradient.addColorStop(0,"#e6d9bd");
      gradient.addColorStop(.24,"#fff0d1");
      gradient.addColorStop(1,"#c6beb7");
      ctx.fillStyle=gradient;
      ctx.fillRect(0,0,192,32);
    })),
  });
  const morning=morningTexture().then(texture=>model.texture(texture));
  await slice();

  const portal = new Group();
  mount.add(portal);
  const midpointY=(top+bottom)/2;
  const innerHeight=top-bottom;
  const sideMaterials = model.flat("#51312d",{
    map:model.texture(contactTexture()),opacity:.27,transparent:true,depthWrite:false,
  });
  for(const side of [-1,1]) {
    const x=side*width/2;
    model.box([side*(width/2+3.35),1.56,-.18],[6.7,5.72,.34],wall,0,portal);
    model.box([x,midpointY,.026],[.159,innerHeight+.16,.28],trim,.012,portal);
    model.box([x+side*.076,midpointY,.154],[.045,innerHeight+.13,.043],walnut,.008,portal);
    model.box([side*(width/2+3.33),bottom+.053,.013],[6.71,.107,.048],trim,.009,portal);
    model.panel([x+side*.13,midpointY,.001],.43,innerHeight+.40,sideMaterials,portal,false);
    const curtain = new PlaneGeometry(.30,innerHeight+.14,56,24);
    const positions=curtain.attributes.position;
    for(let i=0;i<positions.count;i++) {
      const u=positions.getX(i)/.30+.5;
      const v=positions.getY(i)/(innerHeight+.14)+.5;
      const gather=1-.43*Math.exp(-((v-.35)**2)/.024);
      positions.setX(i,(u-.5)*.30*gather+side*.037*Math.sin(v*Math.PI));
      positions.setZ(i,.013*Math.cos(u*Math.PI*13+v*.59)*gather+.012*Math.sin(v*5+u*9));
      positions.setY(i,positions.getY(i)+.024*Math.sin(u*13)*(1-v));
    }
    curtain.computeVertexNormals();
    const lining=curtain.clone();
    const back=lining.attributes.position;
    for(let i=0;i<back.count;i++) back.setXYZ(i,back.getX(i)*.98,back.getY(i),back.getZ(i)*.38-.044);
    lining.computeVertexNormals();
    model.mesh(lining,drape,[x+side*.235,midpointY+.015,.195],portal,false);
    model.mesh(curtain,drape,[x+side*.235,midpointY+.015,.195],portal,false);
    for(let i=0;i<5;i++) {
      const tab=x+side*.235+(i-2)*.047;
      model.rod([tab,top+.071,.190],[tab,top+.174,.190],.0065,drape,portal);
    }
    model.rod([x+side*.134,bottom+.84,.20],[x+side*.32,bottom+.84,.20],.009,brass,portal);
  }
  model.box([0,top+1.67,-.18],[width,3.32,.34],wall,0,portal);
  model.box([0,top+.054,.031],[width+.19,.158,.28],trim,.012,portal);
  model.box([0,top+.115,.169],[width+.21,.045,.036],walnut,.009,portal);
  model.box([0,top-.026,.165],[width-.065,.078,.101],walnut,.012,portal);
  model.box([0,bottom+.018,-.031],[width+.135,.045,.62],trim,.007,portal);
  model.rod([-width/2-.41,top+.171,.191],[width/2+.41,top+.171,.191],.017,brass,portal);
  compact(model,portal);

  const nightPlate = paintOpeningSky("dark");
  const night = extendOpeningBackdrop(nightPlate.image as OffscreenCanvas, true);
  nightPlate.dispose();
  const sky = {light:await morning, dark:model.texture(night)};
  const glass=reflectingGlass(sky.light);
  model.materials.add(glass);
  const hinges = [-1,1].map(side=>{
    const hinge=new Group();
    const leafWidth=width/2-.073;
    const doorHeight=innerHeight-.07;
    hinge.position.set(side*(width/2-.060),midpointY,-.136);
    portal.add(hinge);
    const center=-side*leafWidth/2;
    for(const x of [0,-side*leafWidth]) {
      model.box([x,0,0],[.066,doorHeight,.066],walnut,.008,hinge);
    }
    for(const y of [-doorHeight/2+.036,-.098,doorHeight/2-.033]) {
      model.box([center,y,0],[leafWidth,.061,.066],trim,.009,hinge);
    }
    const kickY=-doorHeight/2+.233;
    model.box([center,kickY,-.003],[leafWidth-.051,.409,.037],trim,.004,hinge);
    model.box([center,kickY,.019],[leafWidth-.124,.328,.014],walnut,.010,hinge);
    model.box([center,kickY+.215,.001],[leafWidth,.029,.067],trim,.006,hinge);
    model.panel([center,.203,.003],leafWidth,doorHeight-.468,glass,hinge,false);
    for(const y of [-doorHeight*.35,doorHeight*.35]) {
      model.cylinder([side*.026,y,0],.014,.014,.096,brass,hinge);
    }
    const lockX=-side*(leafWidth-.018);
    model.box([lockX,-.057,.053],[.034,.137,.014],brass,.007,hinge);
    model.rod([lockX,-.051,.079],[lockX+side*.084,-.051,.084],.009,brass,hinge);
    compact(model,hinge);
    return hinge;
  });
  await slice();

  const slats=new Group();
  portal.add(slats);
  const head=top-.068-pitch/2;
  const ladderCords=[-.78,.78].map(x=>model.rod([x,head-height+.103,.205],[x,head+.038,.205],.004,thread,slats));
  const leaves=Array.from({length:slatCount},(_,i)=>{
    const geometry=new BoxGeometry(width-.145,pitch-.0047,.023,16,1,1);
    const {position,uv,normal}=geometry.attributes;
    const tint=new Float32Array(position.count*3);
    for(let vertex=0;vertex<position.count;vertex++) {
      const x=position.getX(vertex);
      const y=position.getY(vertex);
      position.setZ(vertex,position.getZ(vertex)+.008*Math.cos(x*Math.PI/width)+.004*y/pitch);
      uv.setXY(vertex,x/width+.5,(slatCount-i-.5+y/pitch)/slatCount);
      tint.fill(normal.getZ(vertex)>.9?1:.69,vertex*3,vertex*3+3);
    }
    geometry.computeVertexNormals();
    geometry.setAttribute("color",new Float32BufferAttribute(tint,3));
    geometry.clearGroups();
    return model.mesh(geometry,linen,[0,head-i*pitch,.172],slats);
  });
  // A continuous illuminated layer fills the narrow slots and travels with the bottom rail.
  const gapBacking=model.panel([0,head-height/2,.138],width-.133,height,brightGap,slats,false);
  const weight=model.box([0,head-(slatCount-1)*pitch-.055,.172],[width-.127,.033,.055],trim,.006,slats);
  const sillWash=model.flat("#fff6e4",{
    map:model.texture(paint(192,192,ctx=>{
      ctx.translate(97,96);
      ctx.scale(85,67);
      const glow=ctx.createRadialGradient(0,0,0,0,0,1);
      glow.addColorStop(0,"#ffe5a8be");
      glow.addColorStop(.36,"#fac58761");
      glow.addColorStop(1,"#e7a26a00");
      ctx.fillStyle=glow;
      ctx.fillRect(-1,-1,2,2);
    })),transparent:true,opacity:.80,depthWrite:false,toneMapped:false,
  });
  for(const side of [-1,1]) {
    model.panel([side*(width/2+.27),bottom+.65,-.002],1.03,2.49,sillWash,portal,false);
  }
  const rays=model.flat("#fff2cb",{transparent:true,depthWrite:false,opacity:.65,toneMapped:false,
    map:model.texture(paint(352,232,ctx=>{
      const bleed=ctx.createLinearGradient(0,0,352,232);
      bleed.addColorStop(0,"#ffdda600");
      bleed.addColorStop(.25,"#ffe2af62");
      bleed.addColorStop(.62,"#ffdf9d38");
      bleed.addColorStop(1,"#ffcb8f00");
      ctx.fillStyle=bleed;
      ctx.shadowColor="#ffbf7a";
      ctx.shadowBlur=6;
      for(let i=0;i<16;i++) {
        ctx.beginPath();
        ctx.moveTo(22+i*8,0);
        ctx.lineTo(26+i*9,0);
        ctx.lineTo(285+i*7,232);
        ctx.lineTo(273+i*7,232);
        ctx.fill();
      }
    })),
  });
  const floorRays=model.panel([.16,bottom+.008,1.26],width+.29,3.17,rays,mount,false);
  floorRays.rotation.x=-Math.PI/2;
  await slice();

  boards.wrapS=boards.wrapT=RepeatWrapping;
  boards.repeat.set(2.3,2.4);
  // Both floor slabs extend into the threshold. Their top faces never overlap.
  model.box([0,bottom-.078,3.92],[12.4,.156,8.08],board,0,mount,false);
  model.box([0,bottom-.091,-2.80],[12.4,.178,5.36],board,0,mount,false);

  const rail=new Group();
  mount.add(rail);
  const railHeight=deck+.30;
  model.box([0,railHeight,-5.21],[11,.066,.106],walnut,.013,rail);
  model.box([0,bottom+.158,-5.21],[11,.033,.052],iron,.007,rail);
  for(let i=-17;i<=17;i++) {
    const major=i%5===0;
    model.box([i*.285,(bottom+railHeight)/2,-5.21],[major?.044:.016,railHeight-bottom,major?.043:.018],iron,.004,rail);
  }
  compact(model,rail);
  model.box([0,deck-.031,-4.916],[9.8,.067,.625],walnut,.011,mount,false);
  model.box([0,deck-.081,-4.633],[9.8,.091,.061],trim,.009,mount,false);
  model.box([0,(deck+bottom)/2-.028,-4.655],[9.8,deck-bottom-.055,.090],walnut,.006,mount,false);
  model.box([0,deck-.086,deskCenter],[desk.width,.172,desk.depth],tabletop,.075,mount,false);
  for(const x of [-1.50,1.50]) {
    for(const z of [deskCenter-.83,deskCenter+.83]) model.box([x,(deck+bottom)/2-.037,z],[.100,deck-bottom,.099],trim,.01,mount);
  }
  const deskRug=model.matte("#8d6258",{map:textile,roughness:1});
  model.box([-.15,bottom+.015,deskCenter+.04],[4.42,.031,3.28],deskRug,.012,mount,false);
  const cast=model.flat("#3a2920",{transparent:true,depthWrite:false,opacity:.49,
    map:model.texture(paint(512,176,ctx=>{
      ctx.shadowColor="#2b1d15aa";
      ctx.shadowBlur=9;
      ctx.fillStyle="#392a24a9";
      for(let i=-8;i<29;i++) {
        ctx.beginPath();
        ctx.moveTo(i*28,0); ctx.lineTo(i*28+4,0);
        ctx.lineTo(i*28+82,176); ctx.lineTo(i*28+72,176); ctx.fill();
      }
      ctx.fillRect(0,1,512,11);
    })),
  });
  // Crop the painted shadow to the ledge's flat face, preserving its original UV scale.
  const shadowDepth = .59;
  const shadowCenter = -4.916;
  if (cast.map) {
    cast.map.repeat.y = shadowDepth / 1.16;
    cast.map.offset.y = .5 + (-5.08 - shadowCenter) / 1.16 - cast.map.repeat.y / 2;
  }
  model.panel([0,deck+.004,shadowCenter],5.55,shadowDepth,cast,mount,false).rotation.x=-Math.PI/2;
  const props=balconyProps(model,mount,clay,soil);
  const handoff = new Group();
  handoff.position.set(0,deck,deskCenter);
  mount.add(handoff);
  const {linen:cloth}=handoffObjects(model,handoff);
  const lantern=makeLantern(model,mount,iron,brass,model.flat("#eacda5",{transparent:true,depthWrite:false,side:DoubleSide,opacity:.15}));
  const setLine=hangingLine(model,mount,walnut,railHeight);
  const skyMaterial=model.flat("#fff",{toneMapped:false,map:sky.light});
  const backdrop=model.mesh(backdropGeometry(),skyMaterial,[0,0,0],mount,false,false);
  const fill=new HemisphereLight("#fff0db","#755448",1.14);
  const sun=new DirectionalLight("#ffe0bb",1.79);
  const bounce=new DirectionalLight("#efbba4",.49);
  const deskLamp=new SpotLight("#ffd0aa",0,6,.63,.94,1.6);
  const deskSun=new SpotLight("#ffe2bd",0,7.5,.69,.89,1.64);
  const deskOrigin=new Vector3(0,deck,deskCenter).add(mount.position);
  deskLamp.position.set(-.76,1.31,-.82).add(deskOrigin);
  deskLamp.target.position.set(.27,0,.18).add(deskOrigin);
  deskSun.position.set(-.95,1.45,-.68).add(deskOrigin);
  deskSun.target.position.set(.06,0,.09).add(deskOrigin);
  bounce.position.set(-4,2.3,5);
  scene.add(fill,sun,sun.target,bounce,deskLamp,deskLamp.target,deskSun,deskSun.target);
  const formerBackground=scene.background;
  const background=new Color("#6f5648");
  scene.background=background;

  const fixtureCamera=new PerspectiveCamera();
  const finalLook=new Vector3();
  const handoffGround=new Color("#755448");
  let previousAspect=0;

  return {
    detach() {
      mount.removeFromParent();
      if (scene.background===background) scene.background=formerBackground;
      scene.remove(fill,sun,sun.target,bounce,deskLamp,deskLamp.target,deskSun,deskSun.target);
    },
    update(camera: PerspectiveCamera, progress: number, size: OpeningSize, theme: OpeningTheme) {
      const dark=theme==="dark";
      const {mobile}=size;
      const aspect=size.width/size.height;
      const view=openingCamera(progress,size);
      const {exit}=view;
      camera.aspect=aspect;
      camera.fov=view.fov;
      camera.position.set(view.eye.x,view.eye.y,view.eye.z).add(mount.position);
      camera.up.set(view.up.x,view.up.y,view.up.z);
      camera.lookAt(finalLook.set(view.target.x,view.target.y,view.target.z).add(mount.position));
      camera.updateProjectionMatrix();

      portal.scale.x=mobile?.54:1;
      linen.map=linenMaps[theme];
      if(previousAspect!==aspect) {
        const hold=openingPose(welcomeStop,mobile);
        fixtureCamera.position.set(hold.x,hold.y,hold.z);
        fixtureCamera.rotation.set(hold.pitch,hold.yaw,0,"YXZ");
        fixtureCamera.aspect=aspect;
        fixtureCamera.fov=hold.fov;
        fixtureCamera.updateProjectionMatrix();
        fixtureCamera.updateMatrixWorld(true);
        setLine.layout(fixtureCamera,size);
        for(const leaf of leaves) {
          const {uv,position}=leaf.geometry.attributes;
          for(let vertex=0;vertex<uv.count;vertex++) uv.setX(vertex,.5+position.getX(vertex)/width*(mobile?.54:1));
          uv.needsUpdate=true;
        }
        previousAspect=aspect;
      }

      const lift=smooth(.014,.285,progress);
      const rise=(height-pitch)*lift;
      for(const [i,leaf] of leaves.entries()) {
        const rest=head-i*pitch;
        const stacked=head-(slatCount-1)*pitch+rise+(slatCount-1-i)*.0095;
        leaf.position.y=Math.max(rest,stacked);
        leaf.position.z=.172+.0015*i*lift;
        leaf.rotation.x=-.56*smooth(0,.083,stacked-rest);
      }
      for(const cord of ladderCords) {
        cord.position.y=(head-height/2+.049)+rise*.5;
        cord.scale.y=Math.max(.035,1-rise/height);
      }
      weight.position.y=head-(slatCount-1)*pitch-.055+rise;
      gapBacking.scale.y=Math.max(.08,height-rise-.050);
      gapBacking.position.y=head+.033-gapBacking.scale.y*.5;
      brightGap.color.set(dark?"#aaa6b0":"#ffebbb");
      slats.visible=progress<.52;
      sillWash.opacity=(dark?.11:.62)*(1-.60*lift);
      rays.opacity=(dark?.10:.65)*(1-lift);
      const angle=smooth(.237,.448,progress)*1.73;
      hinges.forEach((hinge,index)=>{hinge.rotation.y=(index?-1:1)*angle;});
      backdrop.scale.x=mobile?47:74;
      sky.light.offset.x=mobile?-.106:0;
      skyMaterial.map=sky[theme];
      glass.uniforms.plate.value=sky[theme];
      glass.uniforms.night.value=Number(dark);
      fill.color.set(dark?"#b9c2df":"#fff1df");
      fill.groundColor.set(dark?"#3e3344":"#755448").lerp(handoffGround,exit);
      fill.intensity=(dark?.79:1.13)*(1-exit)+(dark?.49:.67)*exit;
      const deskKey=finalLook.set(dark?-1.52:-2.55,dark?2.81:2.43,-2.77).add(deskOrigin);
      sun.position.set(dark?-3.2:-4.0,2.42,-7.8).lerp(deskKey,exit);
      sun.target.position.copy(deskOrigin).multiplyScalar(exit);
      sun.color.set(dark?"#a3bcea":"#ffe2bd");
      sun.intensity=(dark?.51:1.91)*(1-exit)+(dark?.96:1.94)*exit;
      bounce.intensity=(dark?.72:.50)*(1-exit);
      bounce.color.set(dark?"#f6b67e":"#f0bd9f");
      cloth.color.set(dark?"#d9b58e":"#c9b69f");
      cloth.emissive.set(dark?"#836244":"#000");
      cloth.emissiveIntensity=dark?.13:0;
      deskLamp.intensity=dark?5.5*exit:0;
      deskSun.intensity=dark?0:4.4*exit;
      cast.opacity=(dark?.10:.24)*(1-exit);
      lantern.body.position.set(mobile?-.285:-.78,railHeight+.034,-5.21);
      lantern.body.scale.setScalar(mobile?.80:1.01);
      lantern.body.visible=dark;
      setLine.light(dark);
      lantern.light.intensity=dark?.67*(1-exit):0;
      props(progress,mobile,dark);
    },
  };
}

