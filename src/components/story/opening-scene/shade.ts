import { Box3, DoubleSide, PlaneGeometry, Sphere, Vector3, type Object3D } from "three";
import type { Model } from "../night-room/model";
import { fiberTexture, paint } from "../night-room/textures";
import { shadeHeight, shadeLeft, shadeRight, shadeTop, shadeZ, clamp, smooth, type OpeningTheme } from "./path";

const folds = 15;
const subdivisions = 8;
const width = shadeRight-shadeLeft;

export function shadeLift(progress: number) {
  return smooth(.065,.511,progress);
}

export function makeShade(model: Model, parent: Object3D, logo: ImageBitmap, leaves: ImageBitmap) {
  const fiber = fiberTexture("linen");
  const textures = [false,true].map(dark=>model.texture(paint(1536,1040,ctx=>{
    const w=1536,h=1040;
    const glow=ctx.createRadialGradient(dark?350:305,dark?650:575,45,dark?350:315,dark?640:545,dark?690:1100);
    const stops=dark ? ["#9c756e","#76566a","#3c2c49","#211a30"] : ["#f8e5bc","#e6c99c","#b89472","#5f483c"];
    stops.forEach((color,i)=>glow.addColorStop([0,.26,.59,1][i],color));
    ctx.fillStyle=glow;
    ctx.fillRect(0,0,w,h);
    if(!dark){
      const light=ctx.createLinearGradient(240,950,1360,160);
      light.addColorStop(0,"#fff3da41"); light.addColorStop(.56,"#ffe5ac00"); light.addColorStop(1,"#62484952");
      ctx.fillStyle=light;
      ctx.fillRect(0,0,w,h);
    }
    const axis=( -.84 - shadeLeft)/width*w;
    const markWidth=181;
    const markHeight=markWidth*logo.height/logo.width*h/w*width/shadeHeight;
    if(dark) {
      const pigment=new OffscreenCanvas(logo.width,logo.height);
      const stamp=pigment.getContext("2d")!;
      stamp.drawImage(logo,0,0);
      stamp.globalCompositeOperation="source-in";
      stamp.fillStyle="#f2d19f";
      stamp.fillRect(0,0,logo.width,logo.height);
      ctx.globalAlpha=.85;
      ctx.drawImage(pigment,axis-markWidth/2,673-markHeight/2,markWidth,markHeight);
    } else {
      ctx.globalAlpha=.86;
      ctx.drawImage(logo,axis-markWidth/2,673-markHeight/2,markWidth,markHeight);
    }
    ctx.globalAlpha=1;
    const weave=ctx.createPattern(fiber.image as OffscreenCanvas,"repeat");
    if(weave) {
      ctx.globalCompositeOperation="multiply";
      ctx.globalAlpha=dark?.48:.60;
      ctx.fillStyle=weave;
      ctx.fillRect(0,0,w,h);
      ctx.globalCompositeOperation="source-over";
    }
    ctx.globalAlpha=1;
    for(let i=0;i<folds;i++) {
      const y=i*h/folds, depth=h/folds;
      const fold=ctx.createLinearGradient(0,y,0,y+depth);
      fold.addColorStop(0,dark?"#20142392":"#60433165");
      fold.addColorStop(.085,dark?"#e2a49320":"#fff2d081");
      fold.addColorStop(.22,dark?"#dbafad0b":"#fff1d62b");
      fold.addColorStop(.76,"#4b243100");
      fold.addColorStop(1,dark?"#251b3468":"#75543844");
      ctx.fillStyle=fold;
      ctx.fillRect(0,y,w,depth);
    }
    if(!dark) {
      ctx.save();
      ctx.transform(1,-.19,.34,1,-275,150);
      ctx.filter="blur(10px)";
      ctx.fillStyle="#48302360";
      ctx.fillRect(620,-240,29,1680);
      ctx.fillRect(-120,629,1840,27);
      ctx.restore();
    }
    for(const x of [0,w-10]) {
      const hem=ctx.createLinearGradient(x,0,x+10,0);
      hem.addColorStop(0,dark?"#261a2e":"#9d7a56");
      hem.addColorStop(.32,dark?"#ae7d7988":"#ffedbdbb");
      hem.addColorStop(1,"#79533d18");
      ctx.fillStyle=hem;
      ctx.fillRect(x,0,10,h);
      ctx.strokeStyle=dark?"#b78e7e7a":"#8e6d4d9e";
      ctx.lineWidth=.9;
      ctx.setLineDash([3,4]);
      ctx.beginPath(); ctx.moveTo(x+6,0); ctx.lineTo(x+6,h); ctx.stroke();
      ctx.setLineDash([]);
    }
  })));
  const branches=model.texture(paint(1024,694,ctx=>{
    ctx.scale(2/3,2/3);
    ctx.save();
    ctx.translate(36,77);
    ctx.rotate(.20);
    ctx.globalAlpha=.42;
    ctx.drawImage(leaves,0,0,1290,850);
    ctx.restore();
    ctx.save();
    ctx.translate(1230,310);
    ctx.rotate(1.5);
    ctx.filter="blur(9px)";
    ctx.globalAlpha=.40;
    ctx.drawImage(leaves,0,0,1170,790);
    ctx.restore();
  }));
  fiber.dispose();
  const geometry = new PlaneGeometry(width,shadeHeight,52,folds*subdivisions);
  const material = model.flat("#fff",{map:textures[0],side:DoubleSide,toneMapped:false});
  const drift={value:0}, shadow={value:1};
  material.onBeforeCompile=(shader)=>{
    shader.uniforms.leafMap={value:branches};
    shader.uniforms.leafDrift=drift;
    shader.uniforms.leafOpacity=shadow;
    shader.fragmentShader=shader.fragmentShader.replace("#include <map_pars_fragment>",`
      #include <map_pars_fragment>
      uniform sampler2D leafMap;
      uniform float leafDrift;
      uniform float leafOpacity;
    `).replace("#include <map_fragment>",`
      #include <map_fragment>
      vec2 leafUV=vMapUv+vec2(leafDrift*(.55+vMapUv.y),leafDrift*.25);
      float shade=texture2D(leafMap,leafUV).a*leafOpacity;
      diffuseColor.rgb*=1.-shade*vec3(.72,.76,.78);
    `);
  };
  model.mesh(geometry,material,[(shadeLeft+shadeRight)/2,shadeTop,shadeZ],parent,false,false);
  geometry.boundingBox=new Box3(new Vector3(-width/2,-shadeHeight-.08,-.1),new Vector3(width/2,.02,.24));
  geometry.boundingSphere=geometry.boundingBox.getBoundingSphere(new Sphere());
  const positions=geometry.attributes.position, uv=geometry.attributes.uv;
  let previous=-1, previousWaver=-2, previousTug=-1;
  const heights=new Float32Array(folds*subdivisions+1);
  const rolls=new Float32Array(heights.length);
  return (progress: number,theme: OpeningTheme,time: number,tug: number) => {
    const dark=theme==="dark";
    material.map=textures[dark?1:0];
    shadow.value=dark?.09:1;
    drift.value=Math.sin(time*.62)*.010;
    const lift=shadeLift(progress);
    const waver=Math.sin(time*1.7)*(1-smooth(.38,.54,progress));
    if(lift===previous&&waver===previousWaver&&tug===previousTug) return;
    previous=lift;
    previousWaver=waver;
    previousTug=tug;
    const hanging=folds*(1-lift);
    const pitch=shadeHeight/folds;
    // The pickup point runs up the fabric. Compressing rows keep an arc of cloth between seams.
    for(let i=0;i<heights.length;i++) {
      const row=i/subdivisions;
      const packed=smooth(-.45,.7,row-hanging);
      const angle=row*Math.PI*2;
      const end=clamp((row-hanging+.25)/1.8);
      heights[i]=-Math.min(row,hanging)*pitch-Math.max(0,row-hanging)*.011
        +Math.sin(angle)*packed*.003-tug*.026*(row/folds)**2;
      rolls[i]=(1-Math.cos(angle))*(.004+packed*.012)+.014*end*waver;
    }
    for(let i=0;i<positions.count;i++) {
      const x=positions.getX(i);
      const index=Math.round((1-uv.getY(i))*(heights.length-1));
      const row=index/subdivisions;
      const inner=smooth(0,.27,width*.5-Math.abs(x));
      const bow=(.005*Math.sin(x*2.2+row*.33)+.003*Math.sin(x*5.7-row*.48))*inner;
      positions.setY(i,heights[index]+bow*.16);
      positions.setZ(i,bow+rolls[index]*(.16+.84*inner)+.004*waver*inner*(row/folds)**2+tug*.008);
    }
    positions.needsUpdate=true;
  };
}
