import {
  CylinderGeometry, Group, LatheGeometry, Mesh, ShaderMaterial, TorusGeometry,
  SphereGeometry, Vector2, type Material, type Object3D,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { Model } from "../night-room/model";
import { contactTexture, paint, randomSequence } from "../night-room/textures";
import { clamp, smooth } from "./path";

type Flower = "rose" | "daisy" | "lavender";
const deck = -0.65;

export function compact(model: Model, group: Object3D) {
  group.updateMatrixWorld(true);
  const parts = new Map<Material, Mesh[]>();
  for (const object of group.children) {
    if (!(object instanceof Mesh) || Array.isArray(object.material) || object.material.transparent) continue;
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
    model.mesh(geometry, material, [0, 0, 0], group, false);
  }
}

export function balconyProps(model: Model, root: Group, clay: Material, soil: Material) {
  const smallSphere = new SphereGeometry(1, 8, 5);
  const stemGeo = new CylinderGeometry(1, 1, 1, 5);
  const green = ["#536043", "#696f44", "#3e5337"].map(tint => model.matte(tint));
  const rose = ["#ad5f64", "#c87678", "#dc9491", "#a3535a"].map(tint => model.matte(tint));
  const white = ["#ddd5bc", "#f8e8cf", "#fff0d9"].map(tint => model.matte(tint));
  const gold = model.matte("#b58337");
  const violets = ["#766186", "#9a789f", "#a891ad"].map(tint => model.matte(tint));
  const glass = new ShaderMaterial({
    transparent:true,depthWrite:false,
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
      varying vec3 n;
      varying vec3 eye;
      void main(){
        vec3 normal=normalize(n);
        vec3 view=normalize(eye);
        float fresnel=pow(1.-max(dot(normal,view),0.),2.8);
        float glint=pow(max(dot(reflect(-view,normal),normalize(vec3(-.57,.39,.73))),0.),16.);
        vec3 color=mix(vec3(.21,.246,.233),vec3(.91,.80,.57),glint);
        gl_FragColor=vec4(color,.026+.34*fresnel+.26*glint);
        #include <colorspace_fragment>
      }
    `,
  });
  model.materials.add(glass);
  const glassEdge = model.matte("#d6dabd",{
    roughness:.28,metalness:.12,transparent:true,opacity:.52,depthWrite:false,
  });
  const denseBase = model.matte("#b7c4a7",{
    roughness:.32,transparent:true,opacity:.32,depthWrite:false,
  });
  const ice = model.matte("#bcc6ac",{
    roughness:.22,metalness:.05,transparent:true,opacity:.45,flatShading:true,depthWrite:false,
  });
  const iceGlint = model.flat("#f1ead5",{transparent:true,opacity:.30,depthWrite:false});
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
  const tea = model.matte("#a4b967",{
    roughness:.27,opacity:.51,transparent:true,depthWrite:false,emissive:"#829746",emissiveIntensity:.16,
  });
  const coffeeTop = model.matte("#69513c",{roughness:.27});
  const teaTop = model.matte("#b3be66",{
    roughness:.26,opacity:.28,transparent:true,depthWrite:false,emissive:"#91a349",emissiveIntensity:.14,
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
    const count = kind === "daisy" ? 9 : kind === "rose" ? 7 : 13;
    for (let i = 0; i < count; i++) {
      const a = i * 2.4 + random() * .9;
      const r = i ? .03 + random() * .115 : .009;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const y = .30 + random() * (kind === "lavender" ? .21 : .14);
      const stalk = model.mesh(stemGeo, green[i % 3], [x*.66,(.17+y)/2,z*.66], group, false);
      stalk.scale.set(.003, Math.hypot(y-.17, r*.67), .003);
      stalk.rotation.set(z*2.8, 0, -x*2.8);
      for (let leaf = 0; leaf < 4; leaf++) {
        const t = .22 + leaf * .16, direction = a + leaf * 2.4;
        const length = (kind === "lavender" ? .021 : .032) + random() * .017;
        const blade = oval(group, [
          x*t+Math.cos(direction)*length*.7, .17+(y-.17)*t, z*t+Math.sin(direction)*length*.7,
        ], [length, .004, length*(kind === "lavender" ? .19 : .40)], green[(i+leaf)%3]);
        blade.rotation.set(random()*.8-.4, -direction, .33+random()*.44);
      }
      if (kind === "lavender") {
        for (let bud = 0; bud < 12; bud++) {
          const direction = bud * 2.37;
          const taper = .012 * (1 - bud / 20);
          const tip = oval(group, [x+Math.cos(direction)*taper,y+bud*.005,z+Math.sin(direction)*taper],
            [.007,.0085,.005], violets[(bud+i)%3]);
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
        const mesh = oval(bloom, [Math.cos(angle)*distance, ring*.006, Math.sin(angle)*distance],
          kind === "rose" ? [.015-ring*.002,.0055,.012-ring*.002] : [.019,.0028,.006],
          kind === "rose" ? rose[(petal+i)%4] : white[(petal+i)%3]);
        mesh.rotation.set(0, -angle, kind === "rose" ? .55 - ring * .21 : random() * .34);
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
  }

  function tumbler(group: Group, matcha: boolean) {
    const shell=model.mesh(profile([[.078,.009],[.084,.015],[.091,.264],[.091,.274]]),glass,[0,0,0],group,false);
    shell.renderOrder=6;
    const foot=model.mesh(profile([[0,0],[.073,0],[.084,.005],[.084,.020],[.077,.024],[0,.024]]),
      denseBase,[0,0,0],group,false);
    foot.renderOrder=5;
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

  const items = (["rose", "daisy", "coffee", "matcha", "lavender"] as const).map((kind, index) => {
    const group = new Group();
    if (kind === "coffee" || kind === "matcha") tumbler(group, kind === "matcha");
    else flowerPot(group, kind, 176 + index * 491);
    compact(model, group);
    const shadow = model.flat(kind === "coffee" ? "#c69067" : kind === "matcha" ? "#9da279" : "#ffffff",
      { map: contact, transparent: true, depthWrite: false });
    const shape = model.panel([0,deck+.008,0],1,1,shadow,root,false);
    shape.rotation.x = -Math.PI/2;
    root.add(group);
    return { group, shape, shadow };
  });

  return (progress: number, mobile: boolean, dark: boolean) => {
    for (const [index, { group, shape, shadow }] of items.entries()) {
      const start = .385 + index*.042;
      const t = clamp((progress-start)/.105);
      const distance = mobile ? .183 : .57;
      const x = (index - 2)*distance + (mobile ? .13 : .16);
      const z = -4.88 + [0.06,-.025,.07,.02,-.09][index];
      const scale = mobile ? .56 : 1.06;
      group.visible = progress >= start;
      group.position.set(x, deck + .48 * (1-t*t), z);
      group.scale.setScalar(scale);
      group.rotation.z = (.12-index*.05)*(1-t);
      shape.visible = progress >= start;
      shape.position.set(x + .035 + .11*(1-t), deck+.008, z + .09);
      shape.scale.set(scale*(.38+.16*(1-t)),scale*(.43+.12*(1-t)),1);
      shadow.opacity = (dark ? .60 : .79)*smooth(0,.98,t);
    }
  };
}

