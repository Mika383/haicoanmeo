import {
  CylinderGeometry, DoubleSide, Float32BufferAttribute, Group, LatheGeometry, Mesh, PlaneGeometry, ShaderMaterial, TorusGeometry,
  SphereGeometry, Vector2, Vector3, type Material, type Object3D,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Model } from "../night-room/model";
import { contactTexture, paint, randomSequence } from "../night-room/textures";
import { bayDepth, clamp, tableHeight } from "./path";

type Flower = "rose" | "daisy" | "lavender";
const wideLayout = [
  [.65,-3.98,1.39], [1.14,-3.99,1.60], [.415,-4.06,1.14], [1.34,-3.81,1.26], [1.46,-3.97,1.45],
] as const;
const tallLayout = [
  [.66,-3.94,1.38], [1.19,-4,1.35], [.70,-3.79,1.13], [1.22,-3.73,1.08], [1.46,-4.02,1.25],
] as const;

function blade(isLeaf: boolean, seed: number) {
  const geometry=new PlaneGeometry(2,2,isLeaf?8:12,isLeaf?10:14);
  const positions=geometry.attributes.position;
  const colors=[];
  for(let i=0;i<positions.count;i++) {
    const u=positions.getX(i), t=(positions.getY(i)+1)/2;
    const width=(Math.sin(Math.PI*t)**(isLeaf?.85:.31))*(isLeaf?1:.70+t*.53);
    const ripple=Math.sin(t*18+u*5+seed)*.026+t*Math.sin(u*5+seed)*.027;
    const lift=t*t*(isLeaf?.47:.88)+u*u*width*.31+ripple;
    positions.setXYZ(i,2*t-1,lift,u*width*(1+ripple));
    const vein=isLeaf&&Math.abs(u)<.01 ? .18 : 0;
    const light=.56+.49*t+vein+.036*Math.sin(u*13+t*21+seed);
    colors.push(light,light*.99,light*.96);
  }
  geometry.setAttribute("color",new Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return geometry;
}

export function compact(model: Model, group: Object3D, mergeTransparent = false) {
  group.updateMatrixWorld(true);
  const parts = new Map<Material, Mesh[]>();
  for (const object of group.children) {
    if (!(object instanceof Mesh) || Array.isArray(object.material) || (object.material.transparent&&!mergeTransparent)) continue;
    const meshes = parts.get(object.material) ?? [];
    meshes.push(object);
    parts.set(object.material, meshes);
  }
  for (const [material, meshes] of parts) {
    if (meshes.length < 2) continue;
    const baked = meshes.map(mesh => {
      const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      return geometry.applyMatrix4(mesh.matrix);
    });
    const geometry = mergeGeometries(baked);
    baked.forEach(part => part.dispose());
    if (!geometry) continue;
    group.remove(...meshes);
    model.mesh(geometry, material, [0, 0, 0], group, false).renderOrder=meshes[0].renderOrder;
  }
}

export function tableProps(model: Model, root: Group, clay: Material, soil: Material) {
  const smallSphere = new SphereGeometry(1, 8, 5);
  const stemGeo = new CylinderGeometry(1, 1, 1, 5);
  const leafGeo=blade(true,4);
  const petalGeo=Array.from({length:5},(_,i)=>blade(false,i*2));
  const night={value:0};
  function foliage(color: string, glow: string, vertexColors = true) {
    const material=model.matte(color,{side:DoubleSide,vertexColors,roughness:.87,emissive:glow,emissiveIntensity:.12});
    material.onBeforeCompile=(shader)=>{
      shader.uniforms.preDawn=night;
      shader.fragmentShader="uniform float preDawn;\n"+shader.fragmentShader;
      shader.fragmentShader=shader.fragmentShader.replace("#include <lights_fragment_end>",`
        #include <lights_fragment_end>
        float rimLight = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.2);
        vec3 key=normalize((viewMatrix*vec4(-.38,.24,-.89,0.)).xyz);
        float forward=pow(max(dot(-normalize(vViewPosition),key),0.),2.);
        float thin=pow(1.-abs(dot(normal,key)),2.);
        vec3 transmission=mix(vec3(1.,.64,.37),vec3(.48,.62,1.),preDawn);
        totalEmissiveRadiance+=diffuseColor.rgb*transmission*(.19+.47*forward+.50*thin)*rimLight;
        totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.,.78,.62)*forward*.22*(1.-preDawn);
      `);
    };
    return material;
  }
  const green = ["#515338","#656449","#7f784a"].map(tint=>foliage(tint,"#918652"));
  const stems=["#75824d","#697547","#80915a"].map(tone=>model.matte(tone,{emissive:"#6c792e",emissiveIntensity:.18}));
  const rose = ["#ad515b","#c56368","#e18a82","#a04652"].map(tint=>foliage(tint,"#bd6c71"));
  const white = ["#dacba4","#e8d9b6","#f8eacb"].map(tint=>foliage(tint,"#ead2aa"));
  const gold = model.matte("#b58337");
  const violets = ["#725776","#986d9a","#ae86a8"].map(tint=>foliage(tint,"#796990",false));
  const glass = new ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{preDawn:night},
    vertexShader:`
      varying vec3 n;
      varying vec3 eye;
      void main(){
        vec4 positionInView=modelViewMatrix*vec4(position,1.);
        n=normalize(normalMatrix*normal);
        eye=-positionInView.xyz;
        gl_Position=projectionMatrix*positionInView;
      }
    `,
    fragmentShader:`
      uniform float preDawn;
      varying vec3 n;
      varying vec3 eye;
      void main(){
        vec3 normal=normalize(n);
        vec3 view=normalize(eye);
        float fresnel=pow(1.-max(dot(normal,view),0.),2.8);
        float glint=pow(max(dot(reflect(-view,normal),normalize(vec3(-.57,.39,.73))),0.),16.);
        float streak=pow(max(0.,sin(normal.x*6.4+.5)),22.)*.17;
        vec3 edge=mix(vec3(.71,.59,.40),vec3(.42,.54,.83),preDawn);
        vec3 color=mix(edge,vec3(.98,.69,.41),clamp(glint*2.+streak,0.,1.));
        fresnel+=streak;
        gl_FragColor=vec4(color,.018+.28*fresnel+.21*glint);
        #include <colorspace_fragment>
      }
    `,
  });
  model.materials.add(glass);
  const glassEdge = model.matte("#d6dabd",{
    roughness:.28,metalness:.12,transparent:true,opacity:.52,depthWrite:false,
  });

  const ice = model.matte("#eee4c8",{
    roughness:.46,emissive:"#d5c4a0",emissiveIntensity:.24,transparent:true,opacity:.57,depthWrite:false,
  });
  const iceGlint = model.flat("#f1ead5",{transparent:true,opacity:.21,depthWrite:false});
  const dew = model.matte("#d8e2cb",{
    roughness:.26,transparent:true,opacity:.49,depthWrite:false,
  });
  const cream = model.texture(paint(384,192,ctx=>{
    const random=randomSequence(991);
    const waves=Array.from({length:5},()=>random()*6.28);
    const palette=[[55,37,26],[106,77,54],[180,142,106],[222,193,156],[230,201,166]];
    const image=ctx.createImageData(384,192);
    for(let y=0;y<192;y++) for(let x=0;x<384;x++) {
      const u=x/384*Math.PI*2, v=y/191;
      const drift=Math.sin(u*3+v*7+waves[0])*.076+Math.sin(u*5-v*10+waves[1])*.032;
      const flow=Math.sin(u*2+v*6+waves[2])*.055;
      const wet=clamp((v-.12+drift*Math.sin(Math.PI*v))/.88);
      const marble=Math.exp(-((v-.57)**2)/.084)*Math.sin((v+flow)*32+2*Math.sin(u*4+v*9+waves[3]))*.059;
      const tone=clamp(wet+marble)*4;
      const at=Math.min(3,Math.floor(tone)), t=tone-at;
      const pixel=(y*384+x)*4;
      const grain=(random()-.5)*2.9;
      for(let c=0;c<3;c++) image.data[pixel+c]=palette[at][c]*(1-t)+palette[at+1][c]*t+grain;
      image.data[pixel+3]=255;
    }
    ctx.putImageData(image,0,0);
  }));
  const coffee = model.matte("#fffaf0",{map:cream,roughness:.35});
  const tea=new ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{preDawn:night},
    vertexShader:`
      varying vec3 n;
      varying vec3 eye;
      varying vec2 drinkUv;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        n=normalize(normalMatrix*normal);
        eye=-p.xyz;
        drinkUv=uv;
        gl_Position=projectionMatrix*p;
      }
    `,
    fragmentShader:`
      uniform float preDawn;
      varying vec3 n;
      varying vec3 eye;
      varying vec2 drinkUv;
      void main(){
        vec3 view=normalize(eye);
        float middle=max(0.,dot(normalize(n),view));
        float depth=length(eye);
        vec3 olive=mix(vec3(.38,.51,.075),vec3(.24,.31,.068),preDawn);
        vec3 pale=mix(vec3(.74,.80,.22),vec3(.48,.46,.16),preDawn);
        vec3 color=mix(olive,pale,pow(1.-middle,1.6)*.64+drinkUv.y*.25);
        float edge=smoothstep(.84,.99,drinkUv.y);
        gl_FragColor=vec4(color,mix(.34,.51,middle)+.04*edge-min(.06,depth*.025));
        #include <colorspace_fragment>
      }
    `,
  });
  model.materials.add(tea);
  const coffeeTop = model.matte("#69513c",{roughness:.27});
  const teaTop = model.matte("#cfb272",{
    roughness:.26,opacity:.13,transparent:true,depthWrite:false,emissive:"#c8a655",emissiveIntensity:.20,
  });
  const straw = model.matte("#d3c3a2");
  const iceGeo = new RoundedBoxGeometry(1, 1, 1, 1, 0.13);
  const contact = model.texture(contactTexture());

  const profile = (points: number[][]) =>
    new LatheGeometry(points.map(([r, y]) => new Vector2(r, y)), 32);

  function oval(group: Group, xyz: [number, number, number], dims: [number, number, number], material: Material) {
    const mesh = model.mesh(smallSphere, material, xyz, group, false);
    mesh.scale.set(...dims);
    return mesh;
  }

  function flowerPot(group: Group, kind: Flower, seed: number) {
    const random = randomSequence(seed);
    const body = profile([[0,0],[.096,0],[.102,.011],[.128,.155],[.142,.174],[.142,.194],
      [.137,.2],[.121,.2],[.118,.19],[.117,.171],[.089,.024],[0,.024]]);
    model.mesh(body, clay, [0,0,0], group, false);
    model.mesh(new CylinderGeometry(.118,.116,.014,27), soil, [0,.169,0], group, false);
    for (let j = 0; j < 23; j++) {
      const angle = random() * Math.PI * 2, r = .115 * Math.sqrt(random());
      oval(group, [Math.sin(angle)*r,.178,Math.cos(angle)*r], [.009,.004,.006], j % 3 ? soil : clay);
    }
    const pot=group;
    group=new Group();
    pot.add(group);
    const count = kind === "daisy" ? 9 : kind === "rose" ? 7 : 13;
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + random() * .9;
      const r = i ? .03 + random() * .115 : .009;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const y = .30 + random() * (kind === "lavender" ? .21 : .14);
      const baseX=x*.23, baseZ=z*.23;
      const growth=new Vector3(x-baseX,y-.173,z-baseZ);
      const stalk=model.mesh(stemGeo,stems[i%3],[(x+baseX)*.5,(.173+y)*.5,(z+baseZ)*.5],group,false);
      stalk.scale.set(.0019,growth.length(),.00215);
      stalk.quaternion.setFromUnitVectors(new Vector3(0,1,0),growth.normalize());
      for (let leaf = 0; leaf < 4; leaf++) {
        const t = .22 + leaf * .16, direction = a + leaf * 2.4;
        const length = (kind === "lavender" ? .021 : .032) + random() * .017;
        const leafMesh = model.mesh(leafGeo,green[(i+leaf)%3],[
          baseX+(x-baseX)*t+Math.cos(direction)*length*.76, .17+(y-.17)*t, baseZ+(z-baseZ)*t+Math.sin(direction)*length*.76,
        ],group,false);
        leafMesh.scale.set(length,.014,length*(kind==="lavender"?.16:.38));
        leafMesh.rotation.set(random()*.69-.35,-direction,.19+random()*.48);
      }
      if (kind === "lavender") {
        for (let bud = 0; bud < 26; bud++) {
          const direction = bud * 2.37;
          const taper = .011 * (1 - bud / 33);
          const tip = oval(group, [x+Math.cos(direction)*taper,y+bud*.0023,z+Math.sin(direction)*taper],
            [.0038,.0050,.0033], violets[(bud+i)%3]);
          tip.rotation.set(.38, direction, .4);
        }
        continue;
      }
      const bloom = new Group();
      const tilt = (random() - .5) * .67;
      for (let petal = 0; petal < (kind === "rose" ? 19 : 12); petal++) {
        const ring = kind === "rose" ? Math.floor(petal / 7) : 0;
        const angle = petal * (kind === "rose" ? .91 : Math.PI / 6);
        const distance = kind === "rose" ? .023 - ring * .007 : .025;
        const palette=kind==="rose"?rose:white;
        const mesh=model.mesh(petalGeo[(i+petal)%petalGeo.length],palette[(petal+i)%palette.length],[
          Math.cos(angle)*distance,ring*.006,Math.sin(angle)*distance,
        ],bloom,false);
        if(kind==="rose") mesh.scale.set(.019-ring*.003,.023-ring*.002,.013-ring*.002);
        else mesh.scale.set(.023,.012,.0085);
        mesh.rotation.set(0,-angle,kind==="rose"? .44+ring*.13 : (random()-.4)*.40);
      }
      if (kind === "daisy") {
        oval(bloom, [0,.006,0], [.014,.008,.014], gold);
        for (let seed = 0; seed < 6; seed++) {
          const angle = seed * 2.38;
          oval(bloom, [Math.cos(angle)*.008,.012,Math.sin(angle)*.008], [.003,.003,.003], gold);
        }
      }
      // Bake the head's tilt into each petal so the whole plant can share its draw batches.
      bloom.position.set(x,y,z);
      bloom.rotation.set(.41 + tilt, a, tilt);
      bloom.updateMatrix();
      for (const mesh of [...bloom.children]) {
        mesh.applyMatrix4(bloom.matrix);
        group.add(mesh);
      }
    }
    for(const shoot of group.children) shoot.position.y-=.173;
    group.position.y=.173;
    compact(model,group);
    return group;
  }

  function tumbler(group: Group, matcha: boolean) {
    const shell=model.mesh(profile([[.078,.009],[.084,.015],[.091,.264],[.091,.274]]),glass,[0,0,0],group,false);
    shell.renderOrder=6;
    const foot=model.mesh(profile([[0,0],[.073,0],[.084,.005],[.084,.014],[.077,.017],[0,.017]]),
      glass,[0,0,0],group,false);
    foot.renderOrder=6;
    const lip=model.mesh(new TorusGeometry(.090,.0019,8,36),glassEdge,[0,.272,0],group,false);
    lip.rotation.x=Math.PI/2;
    lip.renderOrder=7;
    const volume=profile([[0,.024],[.078,.024],[.084,.213],[.082,.221],[0,.22]]);
    const {position,uv}=volume.attributes;
    for(let i=0;i<uv.count;i++) uv.setY(i,clamp((position.getY(i)-.024)/(.221-.024)));
    const liquid=model.mesh(volume,matcha?tea:coffee,[0,0,0],group,false);
    liquid.renderOrder=2;
    const surface=oval(group,[0,.218,0],[.083,.003,.083],matcha?teaTop:coffeeTop);
    surface.renderOrder=3;
    const random=randomSequence(matcha?37:24);
    for(let i=0;i<5;i++) {
      const angle=i*2.399;
      const x=Math.cos(angle)*.043, z=Math.sin(angle)*.042;
      const y=.210+random()*.035;
      const cube=model.mesh(iceGeo,ice,[x,y,z],group,false);
      cube.scale.set(.038+random()*.013,.029+random()*.016,.042);
      cube.rotation.set(random()*.81,angle,random()*.74);
      cube.renderOrder=4;
      const fracture=oval(group,[x-.005,y+.011,z+.006],[.010,.0017,.0065],iceGlint);
      fracture.rotation.set(.38,angle,.29);
      fracture.renderOrder=4;
    }
    for(let i=0;i<29;i++) {
      const angle=(random()-.5)*Math.PI*1.40;
      const y=.048+random()*.185;
      const radius=.085+y*.026;
      const r=.0007+random()**2*.003;
      const drop=oval(group,[Math.sin(angle)*radius,y,Math.cos(angle)*radius],[r,r*(1+random()*.53),r*.70],dew);
      drop.renderOrder=8;
    }
    const tube=model.mesh(new CylinderGeometry(.0065,.0065,.30,12),straw,[.007,.239,-.027],group,false);
    tube.rotation.z=-.105;
    const opening=oval(group,[.023,.388,-.027],[.0039,.0009,.0039],soil);
    opening.rotation.z=-.105;
  }

  const caustic=model.texture(paint(160,100,ctx=>{
    ctx.save();
    ctx.translate(83,48);
    ctx.scale(76,44);
    const light=ctx.createRadialGradient(0,0,0,0,0,1);
    light.addColorStop(0,"#fff6ac9c");
    light.addColorStop(.37,"#f9d88069");
    light.addColorStop(1,"#f9d88000");
    ctx.fillStyle=light;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
    ctx.filter="blur(2px)";
    ctx.strokeStyle="#fff7c477";
    ctx.lineWidth=2.2;
    ctx.beginPath();
    ctx.ellipse(71,49,31,18,-.09,.16,4.4);
    ctx.stroke();
  }));
  const items = (["rose", "daisy", "coffee", "matcha", "lavender"] as const).map((kind, index) => {
    const group=new Group();
    const isGlass=kind==="coffee"||kind==="matcha";
    const plant=isGlass?undefined:flowerPot(group,kind,176+index*491);
    if(isGlass) tumbler(group,kind==="matcha");
    compact(model,group,true);
    const shadow=model.flat("#fff",{map:contact,transparent:true,depthWrite:false});
    const footprint=model.panel([0,tableHeight+.002,0],1,1,shadow,root,false);
    footprint.rotation.x=-Math.PI/2;
    const cast=model.flat("#755243",{map:contact,transparent:true,depthWrite:false});
    const trail=model.panel([0,tableHeight+.003,0],1,1,cast,root,false);
    trail.rotation.set(-Math.PI/2,0,-.37);
    const glint=isGlass?model.flat(kind==="matcha"?"#e7ce83":"#eec088",{
      map:caustic,transparent:true,depthWrite:false,toneMapped:false,
    }):undefined;
    const reflection=glint?model.panel([0,tableHeight+.005,0],1,1,glint,root,false):undefined;
    reflection?.rotation.set(-Math.PI/2,0,-.49);
    root.add(group);
    return { group,plant,footprint,trail,cast,reflection,glint };
  });

  return (mobile: boolean,dark: boolean,daylight: number,time: number,sway: number) => {
    night.value=Number(dark);
    const layout=mobile?tallLayout:wideLayout;
    for(const [index,{group,plant,footprint,trail,cast,reflection,glint}] of items.entries()) {
      const [x,depth,scale]=layout[index];
      const z=depth-bayDepth;
      group.position.set(x,tableHeight,z);
      group.scale.setScalar(scale);
      plant?.rotation.set(.023*sway*Math.sin(time*1.64+index),0,.031*sway*Math.sin(time*1.24+index*.6));
      footprint.position.set(x,tableHeight+.002,z);
      footprint.scale.set(.38*scale,.31*scale,1);
      trail.position.set(x+.13,tableHeight+.003,z+.31);
      trail.scale.set(.30*scale,.95*scale,1);
      cast.opacity=dark?.27:.62*daylight;
      reflection?.position.set(x+.12,tableHeight+.005,z+.27);
      reflection?.scale.set(.20,.51,1);
      if(glint) glint.opacity=dark?.19:.81*daylight;
    }
  };
}
