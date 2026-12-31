import {
  CircleGeometry, DoubleSide, Group, LatheGeometry, PlaneGeometry, PointLight,
  ShaderMaterial, TorusGeometry, Vector2,
} from "three";
import type { Model } from "../night-room/model";
import { fiberTexture, paint, randomSequence } from "../night-room/textures";

const profile = (points: [number, number][]) =>
  new LatheGeometry(points.map(([r,y])=>new Vector2(r,y)),32);

function pottery(model: Model, color: string) {
  const grain=model.texture(fiberTexture("plaster"));
  return model.matte(color,{bumpMap:grain,bumpScale:.0017,roughness:.65});
}

export function coffeeCup(model: Model, group: Group) {
  const ceramic=pottery(model,"#ead4b5");
  ceramic.emissive.set("#b28a5f");
  ceramic.emissiveIntensity=.28;
  const foot=pottery(model,"#b48962");
  model.mesh(profile([
    [0,.001],[.069,.001],[.077,.004],[.099,.006],[.116,.014],[.121,.020],
    [.117,.024],[.107,.022],[.077,.014],[0,.014],
  ]),ceramic,[0,0,0],group,false);
  model.mesh(profile([[0,.013],[.043,.013],[.048,.016],[.049,.022],[0,.025]]),foot,[0,0,0],group,false);
  model.mesh(profile([
    [0,.023],[.041,.023],[.051,.027],[.063,.038],[.072,.060],[.077,.084],[.078,.106],
    [.076,.112],[.072,.112],[.068,.108],[.068,.091],[.061,.057],[.044,.035],[0,.035],
  ]),ceramic,[0,0,0],group,false);
  const handle=model.mesh(new TorusGeometry(1,.23,9,28),ceramic,[-.086,.069,.003],group,false);
  handle.scale.set(.027,.032,.022);
  handle.rotation.y=.29;
  const crema=model.texture(paint(128,128,ctx=>{
    const brown=ctx.createRadialGradient(61,67,15,64,64,65);
    brown.addColorStop(0,"#402219");
    brown.addColorStop(.72,"#50291a");
    brown.addColorStop(.86,"#764324");
    brown.addColorStop(.93,"#c98f54");
    brown.addColorStop(.978,"#d5a66b");
    brown.addColorStop(1,"#976539");
    ctx.fillStyle=brown;
    ctx.fillRect(0,0,128,128);
    const random=randomSequence(590);
    for(let i=0;i<480;i++){
      const a=random()*Math.PI*2, r=45+random()*18;
      ctx.fillStyle=i%3===0?"#f2c08b3e":"#391e1452";
      ctx.fillRect(64+Math.cos(a)*r,64+Math.sin(a)*r,.6+random()*1.2,.6+random());
    }
  }));
  const surface=model.mesh(new CircleGeometry(.068,34),model.matte("#fff",{map:crema,roughness:.47}),
    [0,.095,0],group,false);
  surface.rotation.x=-Math.PI/2;

  const time={value:0}, night={value:0}, narrow={value:0};
  for(let strand=0;strand<3;strand++){
    const material=new ShaderMaterial({
      transparent:true,depthWrite:false,side:DoubleSide,
      uniforms:{time,night,narrow,strand:{value:strand}},
      vertexShader:`
        uniform float time, strand, narrow;
        varying vec2 ribbon;
        void main() {
          ribbon=uv;
          float h=uv.y;
          float phase=time*(.79+strand*.14)+strand*1.9;
          vec3 p=position;
          p.x*=.34+1.15*h;
          p.x+=.017*sin(phase+h*6.1)*h+.024*sin(h*4.2+strand*1.65)*h+(strand-1.)*.018;
          p.x+=.047*narrow*smoothstep(.02,.69,h);
          p.z+=.022*sin(h*6.4+phase)*h;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
        }
      `,
      fragmentShader:`
        uniform float time, night, strand;
        varying vec2 ribbon;
        void main() {
          float edge=abs(ribbon.x-.5)*2.;
          float h=ribbon.y;
          float envelope=smoothstep(0.,.16,h)*(1.-smoothstep(.43,1.,h));
          float wisps=.71+.29*sin(h*16.-time*1.25+strand*1.8);
          float fade=(1.-smoothstep(.08,1.,edge))*envelope*wisps;
          vec3 day=mix(vec3(.40,.30,.23),vec3(.97,.78,.56),smoothstep(.08,.63,edge));
          vec3 color=mix(day,vec3(.82,.84,.92),night);
          gl_FragColor=vec4(color,fade*mix(.49,.34,night));
          #include <colorspace_fragment>
        }
      `,
    });
    model.materials.add(material);
    const haze=model.mesh(new PlaneGeometry(.032,.205-strand*.025,4,22),material,
      [0,.103+(.205-strand*.025)/2,.001-strand*.008],group,false,false);
    haze.name="steam";
    haze.renderOrder=9;
  }
  return (seconds: number,dark: boolean,mobile: boolean)=>{
    time.value=seconds;
    narrow.value=Number(mobile);
    night.value=Number(dark);
  };
}

export function candleJar(model: Model, group: Group) {
  const ceramic=pottery(model,"#a66d48");
  const wax=pottery(model,"#e9c99c");
  const melt=model.matte("#edb56c",{roughness:.34,emissive:"#f19b3b",emissiveIntensity:.42});
  const paper=model.matte("#e8cfab",{map:model.texture(fiberTexture("paper")),roughness:.97,emissive:"#b2936e",emissiveIntensity:.27});
  const char=model.matte("#442b21",{roughness:.97});
  model.mesh(profile([
    [0,.001],[.056,.001],[.065,.006],[.07,.015],[.071,.085],[.068,.099],
    [.064,.102],[.059,.099],[.058,.091],[.058,.021],[0,.018],
  ]),ceramic,[0,0,0],group,false);
  model.mesh(profile([[0,.081],[.040,.081],[.052,.085],[.059,.086],[.059,.079],[0,.079]]),
    wax,[0,0,0],group,false);
  model.ellipsoid([0,.083,0],[.027,.002,.023],melt,group);
  model.rod([0,.084,0],[.002,.101,.001],.0022,char,group);
  const tag=model.box([-.005,.048,.070],[.053,.036,.002],paper,.002,group,false);
  tag.rotation.y=-.071;

  const flame=new Group();
  flame.name="flame";
  group.add(flame);
  flame.position.set(.002,.101,.001);
  const gold=model.flat("#ffb859",{toneMapped:false});
  const heart=model.flat("#fff1b9",{toneMapped:false});
  model.mesh(profile([[0,0],[.005,.003],[.009,.009],[.008,.018],[.004,.028],[0,.04]]),
    gold,[0,0,0],flame,false);
  const bright=model.ellipsoid([0,.013,.004],[.0048,.013,.004],heart,flame);
  bright.castShadow=false;

  const halo=model.texture(paint(64,64,ctx=>{
    const fill=ctx.createRadialGradient(32,32,0,32,32,31);
    fill.addColorStop(0,"#ffb565b0");
    fill.addColorStop(.32,"#ffac4f5e");
    fill.addColorStop(1,"#ff952900");
    ctx.fillStyle=fill;
    ctx.fillRect(0,0,64,64);
  }));
  const spill=model.flat("#fff",{map:halo,transparent:true,depthWrite:false,toneMapped:false});
  const pool=model.panel([0,.006,0],.51,.47,spill,group,false);
  pool.name="candle-pool";
  pool.rotation.x=-Math.PI/2;
  const lamp=new PointLight("#ffc085",.035,.48,2);
  lamp.position.set(0,.132,.029);
  group.add(lamp);
  return (time: number,dark: boolean)=>{
    const sway=Math.sin(time*4.2)*.085+Math.sin(time*6.8+.7)*.06;
    const pulse=.95+.047*Math.sin(time*7.2)+.038*Math.sin(time*3.1);
    flame.rotation.set(sway*.46,0,sway);
    flame.scale.set(1,pulse,1);
    spill.opacity=(dark?.39:.13)*pulse;
    melt.emissiveIntensity=(dark?.68:.25)*pulse;
    lamp.intensity=(dark?.045:.017)*pulse;
  };
}
