import {
  BufferGeometry, CanvasTexture, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial,
  SRGBColorSpace, type PerspectiveCamera, type Scene, type WebGLRenderer,
} from "three";
import { albumWorld, type AlbumPose } from "./album-camera";

const capacity = 10;

export function createAlbumLeaves(scene: Scene, renderer: WebGLRenderer) {
  const group = new Group();
  scene.add(group);
  const geometry = new PlaneGeometry(1, 1, 64, 8);
  const positions = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  const textures = new Map<string, CanvasTexture<ImageBitmap>>();
  const material = () => new ShaderMaterial({
    side: DoubleSide,
    uniforms: { front: { value: null }, back: { value: null }, phase: { value: 0 }, shade: { value: 0 }, leaf: { value: 0 } },
    vertexShader: `varying vec2 paper;
      void main() { paper = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform sampler2D front, back;
      uniform float phase, shade, leaf;
      varying vec2 paper;
      void main() {
        vec2 reverse = vec2(1.-paper.x,paper.y);
        vec3 color = texture2D(front,paper).rgb;
        if (leaf > .5) {
          vec3 other = texture2D(back,reverse).rgb;
          if (!gl_FrontFacing) { vec3 swap = color; color = other; other = swap; }
          float bend = sin(phase * 3.141593);
          color = mix(color, other, .065 * bend) * (1. - .20 * bend * paper.x);
          color += .027 * bend * exp(-pow((paper.x-.57)*5.,2.));
        } else {
          float edge = shade > 0. ? 1.-paper.x : paper.x;
          color *= 1. - abs(shade) * exp(-pow((edge-phase)*2.8,2.));
        }
        gl_FragColor = vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  });
  const sheets = Array.from({ length: 3 }, () => {
    const mesh = new Mesh(geometry.clone(), material());
    mesh.frustumCulled = false;
    mesh.visible = false;
    group.add(mesh);
    return mesh;
  });
  geometry.dispose();
  // A few narrow edges just below the reading plane suggest the growing pile.
  const edges = [albumWorld.left, albumWorld.right].map(side => Array.from({ length: 3 }, (_, index) => {
    const stack = new BufferGeometry();
    stack.setAttribute("position", new Float32BufferAttribute(new Float32Array(12), 3));
    stack.setIndex([0, 1, 2, 0, 2, 3]);
    const stripe = new Mesh(stack, new MeshBasicMaterial({ color: index % 2 ? "#a58161" : "#e3c7a6", side: DoubleSide, toneMapped: false }));
    stripe.userData.edge = side;
    stripe.frustumCulled = false;
    stripe.visible = false;
    group.add(stripe);
    return stripe;
  }));

  function hide() {
    for (const mesh of sheets) mesh.visible = false;
    for (const pile of edges) for (const stripe of pile) stripe.visible = false;
  }
  function retain(keys: string[]) {
    for (const [key, texture] of textures) if (!keys.includes(key)) {
      texture.image.close(); texture.dispose(); textures.delete(key);
    }
  }
  function upload(key: string, image: ImageBitmap) {
    const previous = textures.get(key);
    if (previous) { previous.image.close(); previous.dispose(); textures.delete(key); }
    const texture = new CanvasTexture(image);
    texture.colorSpace = SRGBColorSpace;
    texture.flipY = false;
    texture.generateMipmaps = true;
    textures.set(key, texture);
    if (textures.size > capacity) retain([...textures.keys()].slice(-capacity));
    renderer.initTexture(texture);
  }
  function render(pose: AlbumPose, portrait: boolean) {
    hide();
    const fraction = (pose.spread + pose.turn) / Math.max(1, pose.total - 1);
    for (const [side, pile] of edges.entries()) for (const [index, stripe] of pile.entries()) {
      const depth = ((side === 0 ? fraction : 1 - fraction) * .012 + .002) / pile.length;
      const border = (stripe.userData.edge as typeof albumWorld.left);
      const [a, b] = [border[3], border[2]];
      const attributes = stripe.geometry.attributes.position;
      const y = index * depth;
      attributes.setXYZ(0, a.x, a.y - y, a.z + .0022);
      attributes.setXYZ(1, b.x, b.y - y, b.z + .0022);
      attributes.setXYZ(2, b.x, b.y - y - depth, b.z + .0022);
      attributes.setXYZ(3, a.x, a.y - y - depth, a.z + .0022);
      attributes.needsUpdate = true;
      stripe.visible = pose.zoom > .2;
    }
    const images = pose.prints?.map(key => textures.get(key));
    if (!images || images.some(image => !image)) return false;
    const [left, front, back, right] = images;
    const turn = pose.turn;
    const amplitude = Math.sin(Math.PI * turn);
    for (const [index, mesh] of sheets.entries()) {
      const attr = mesh.geometry.attributes.position;
      const side = index === 0 ? albumWorld.left : albumWorld.right;
      const ink = mesh.material.uniforms;
      ink.front.value = index === 0 ? left : index === 1 ? right : front;
      ink.back.value = back;
      ink.leaf.value = Number(index === 2);
      ink.phase.value = index === 2 ? turn : .15 + .65 * Math.abs(turn - .5) * 2;
      ink.shade.value = index === 2 ? 0 : amplitude * (index === 0 ? .27 : -.33);
      for (let i = 0; i < positions.count; i++) {
        const u = uv.getX(i), v = 1 - uv.getY(i);
        const top = side[0], outer = side[1];
        let x = top.x + (outer.x - top.x) * u;
        let y = top.y + (outer.y - top.y) * u + .0006;
        let z = top.z + (side[3].z - top.z) * v;
        if (index === 2) {
          const leftTip = albumWorld.left[0];
          const leftSpine = albumWorld.left[1];
          const endX = leftSpine.x + (leftTip.x - leftSpine.x) * u;
          const endY = leftSpine.y + (leftTip.y - leftSpine.y) * u;
          const theta = Math.PI * (portrait ? turn ** 1.55 : turn);
          const bend = amplitude * (portrait ? .25 : .59) * u;
          const swing = (1 - Math.cos(theta + bend)) / 2;
          x += (endX - x) * swing;
          y += (endY - y) * swing + u * ((portrait ? .41 : .49) + (1-u) * .36) * Math.sin(theta + bend);
          const endZ = leftTip.z + (albumWorld.left[3].z - leftTip.z) * v;
          z += (endZ - z) * turn + amplitude * u * (v - .55) * .09;
          y += .001;
        }
        attr.setXYZ(i, x, y, z);
      }
      attr.needsUpdate = true;
      mesh.visible = true;
    }
    return true;
  }
  async function warm(camera: PerspectiveCamera, fence: () => Promise<void>) {
    const blank = new OffscreenCanvas(2, 2);
    blank.getContext("2d")?.fillRect(0, 0, 2, 2);
    const key = "album:warm";
    upload(key, blank.transferToImageBitmap());
    render({ zoom: 1, spread: 0, total: 2, turn: .34, prints: [key, key, key, key] }, false);
    try {
      await renderer.compileAsync(group, camera, scene);
      renderer.shadowMap.needsUpdate = false;
      renderer.render(scene, camera);
      await fence();
    } finally {
      hide(); retain([]);
    }
  }
  return { render, hide, upload, retain, warm, dispose() {
    retain([]);
    scene.remove(group);
    for (const mesh of [...sheets, ...edges.flat()]) { mesh.geometry.dispose(); mesh.material.dispose(); }
  } };
}
