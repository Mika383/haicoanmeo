import { CanvasTexture, DoubleSide, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, type WebGLRenderer } from "three";

export function createClosingCurl() {
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 4);
  camera.position.z = 1;
  const material = new ShaderMaterial({
    side: DoubleSide,
    uniforms: { progress: { value: 0 }, front: { value: null }, dark: { value: 0 }, ready: { value: 0 }, aspect: { value: 1 } },
    vertexShader: `
      uniform float progress, aspect;
      varying vec2 paperUV;
      varying float slope, start;
      float angle(float x, float head) {
        return 3.141593 * smoothstep(head-.29,head+.29,x);
      }
      void main() {
        paperUV = uv;
        float tilt = .15 * sin(3.141593 * progress);
        float head = mix(1.29,-.29,progress) + (uv.y - .5) * tilt;
        float curvedFrom = max(0.,head-.29);
        float run = max(0.,uv.x-curvedFrom);
        vec2 p = vec2(min(uv.x,curvedFrom),0.);
        for (int i=0; i<16; i++) {
          float a = angle(curvedFrom+(float(i)+.5)*run/16.,head);
          p += vec2(cos(a), sin(a)) * run / 16.;
        }
        slope = angle(uv.x,head);
        start = curvedFrom;
        float z = p.y * .59;
        float x = 2.*p.x-1.;
        float y = position.y + z*.23*(uv.x-.27)*aspect - .10*z*(1.-uv.y);
        gl_Position = vec4(x,y,.2-z,1.-z*.62);
      }`,
    fragmentShader: `
      uniform sampler2D front;
      uniform float dark, ready;
      varying vec2 paperUV;
      varying float slope, start;
      void main() {
        if (paperUV.x < start - .002) discard;
        vec3 cream = mix(vec3(.961,.855,.708),vec3(.876,.768,.605),dark);
        float grain = fract(sin(dot(gl_FragCoord.xy,vec2(91.57,12.89)))*43758.5453)-.5;
        vec3 printInk = texture2D(front,paperUV).rgb;
        vec3 paper = mix(cream,printInk,ready);
        float gutter = exp(-paperUV.x * 22.);
        float shifting = sin(slope);
        if (!gl_FrontFacing) {
          float passing = .058 * ready;
          float transmitted = dot(printInk,vec3(.27,.55,.18));
          paper = cream * (.91+.09*paperUV.y) - vec3(.16,.12,.09)*gutter;
          paper *= .78 + .28 * pow(max(0., cos(slope-2.38)),6.) + .06 * shifting;
          paper = mix(paper,vec3(.57,.365,.215),.13*(1.-abs(cos(slope))));
          paper -= (1.-transmitted) * passing * vec3(.65,.85,1.);
        } else {
          paper *= 1. - .20 * shifting + .05 * pow(max(0.,cos(slope-.68)),6.);
        }
        paper += grain * .031;
        paper -= vec3(.17,.12,.08)*smoothstep(.996,1.,paperUV.x);
        gl_FragColor = vec4(paper,1.);
      }`,
  });
  const geometry = new PlaneGeometry(2, 2, 108, 16);
  const sheet = new Mesh(geometry, material);
  sheet.frustumCulled = false;
  scene.add(sheet);
  const shadowGeometry = new PlaneGeometry(2, 2);
  const shadowMaterial = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: material.uniforms,
    vertexShader: `
      varying vec2 pixel;
      void main(){ pixel=uv; gl_Position=vec4(position.xy,.80,1.); }`,
    fragmentShader: `
      uniform float progress;
      varying vec2 pixel;
      void main(){
        float phase=sin(3.141593*progress);
        float head=mix(1.29,-.29,progress)+(pixel.y-.5)*.15*phase;
        float edge=max(0.,head-.29)+.225*phase;
        float penumbra=mix(.008,.14,phase);
        float dist=pixel.x-edge;
        float wash=exp(-abs(dist)/penumbra)*.26;
        float contact=exp(-abs(dist)/.021)*.19;
        gl_FragColor=vec4(.204,.111,.075,(wash+contact)*phase);
      }`,
  });
  const shadow = new Mesh(shadowGeometry,shadowMaterial);
  shadow.frustumCulled = false;
  scene.add(shadow);
  let texture: CanvasTexture<ImageBitmap> | undefined;
  let source: ImageBitmap | undefined;

  return {
    setPrint(image: ImageBitmap) {
      texture?.dispose();
      source?.close();
      source = image;
      texture = new CanvasTexture(image);
      material.uniforms.ready.value = 1;
      material.uniforms.front.value = texture;
      return texture;
    },
    render(renderer: WebGLRenderer, progress: number, dark: boolean, aspect: number) {
      material.uniforms.progress.value = progress;
      material.uniforms.dark.value = Number(dark);
      material.uniforms.aspect.value = aspect;
      renderer.setClearAlpha(0);
      renderer.render(scene, camera);
    },
    dispose() {
      source?.close();
      texture?.dispose();
      geometry.dispose();
      material.dispose();
      shadowGeometry.dispose();
      shadowMaterial.dispose();
    },
  };
}
