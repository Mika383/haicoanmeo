import {
  PerspectiveCamera, PlaneGeometry, Quaternion, ShaderMaterial, Vector3,
} from "three";
import { nightRoomPose } from "../night-room/camera.js";
import { duskForestTexture } from "../night-room/dusk-forest";
import { duskMoonTexture } from "../night-room/dusk-moon";
import { duskPose, ease, mix } from "../night-room/dusk-path.js";
import type { Model } from "../night-room/model";
import { skyTexture } from "../night-room/textures";
import { dawnForest } from "./dawn-forest";

export function createDawnWorld(model: Model, camera: PerspectiveCamera) {
  const material = new ShaderMaterial({
    depthWrite: true,
    uniforms: {
      night: { value: model.texture(skyTexture(1.5, "sky")) },
      pines: { value: model.texture(duskForestTexture()) },
      valley: { value: model.texture(dawnForest()) },
      moon: { value: model.texture(duskMoonTexture()) },
      light: { value: 0 },
      orbit: { value: 0 },
      dawn: { value: 1 },
    },
    vertexShader: `
      varying vec2 uvSky;
      void main() {
        uvSky = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D night, pines, moon, valley;
      uniform float light, orbit, dawn;
      varying vec2 uvSky;
      float grain(vec2 p) {
        return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(grain(i),grain(i+vec2(1,0)),f.x),
          mix(grain(i+vec2(0,1)),grain(i+1.),f.x),f.y);
      }
      void main() {
        vec2 uv = uvSky;
        float y = 1. - uv.y;
        vec3 nightColor = texture2D(night, uv).rgb;
        float rim = exp(-pow((y-.644)*11.0,2.));
        float left = exp(-pow((uv.x-.35)*4.6,2.));
        vec3 mid = mix(vec3(.105,.158,.263), vec3(.29,.40,.50), smoothstep(.32,.72,y));
        mid += vec3(.08,.16,.151)*rim*(.35+.65*left);
        float violet = exp(-pow((y-.58)*10.,2.));
        mid = mix(mid,vec3(.49,.449,.61),.38*violet*(1.-.61*left));
        vec3 morning = mix(vec3(.58,.69,.77),vec3(.83,.83,.81),smoothstep(.30,.63,y));
        morning = mix(morning,vec3(.99,.74,.63),rim*.82);
        morning = mix(morning,vec3(1.,.92,.71),left*rim*.84);
        float flare = exp(-pow((uv.x-.35)*12.0,2.)-pow((y-.673)*24.,2.));
        morning = mix(morning,vec3(1.0,.967,.86),flare*.88);
        float cloud = noise(vec2(uv.x*11.0 + y*4.,y*87.))
          * .60 + noise(vec2(uv.x*30.,y*165.))*.26 + noise(vec2(uv.x*63.,y*302.))*.14;
        float ribbons = smoothstep(.43,.68,cloud) * smoothstep(.39,.61,y) * (1.-smoothstep(.68,.83,y));
        morning = mix(morning,vec3(.94,.87,.83),ribbons*.48);
        vec3 sky = mix(nightColor, mid, smoothstep(0.,.73,light));
        sky = mix(sky, morning, dawn*smoothstep(.30,.93,light));
        sky += (1.-dawn) * vec3(.045,.022,.040) * rim * smoothstep(.25,.75,light);
        vec2 moonUV = (uv-vec2(.587+.56*orbit,.665+.105*orbit))*vec2(3.53,2.87) + .5;
        vec4 moonColor = texture2D(moon, clamp(moonUV,0.,1.));
        sky = mix(sky, moonColor.rgb, moonColor.a *
          step(0.,moonUV.x)*step(moonUV.x,1.)*step(0.,moonUV.y)*step(moonUV.y,1.));
        // The near stand stays in front of the valley. Move its silhouette
        // below the frame instead of dissolving trunks into the distant hills.
        float drop = .57 * smoothstep(.16,.78,light);
        vec2 treeUV = uv + vec2(0.,drop);
        vec4 tree = texture2D(pines,clamp(treeUV,0.,1.));
        float treeMask = smoothstep(.47,.53,tree.a) * step(treeUV.y,1.);
        vec4 haze = texture2D(valley, uv);
        vec3 coolValley = mix(vec3(.075,.17,.196),vec3(.38,.52,.57),haze.g);
        vec3 grade = mix(coolValley,haze.rgb,dawn);
        float dayForest = smoothstep(.18,.87,light);
        vec3 background = mix(sky,grade,haze.a*dayForest);
        vec3 treeInk = mix(tree.rgb,tree.rgb*vec3(1.08,1.12,.91)+vec3(.055,.07,.045),dayForest*dawn);
        vec3 scene = mix(background,treeInk,treeMask);
        scene += (grain(gl_FragCoord.xy)-.5) * .011;
        gl_FragColor = vec4(scene,1.);
      }`,
  });
  model.materials.add(material);
  const landscape = model.mesh(new PlaneGeometry(1, 1), material, [-.35, 2.94, -9.1], model.moving, false, false);
  const target = new Vector3();
  const upper = new Vector3();
  const pane = new Vector3();
  const level = new Vector3();
  const top = new Quaternion();

  return {
    update(progress: number, dark: boolean) {
      const aspect = camera.aspect;
      const vertical = 1 - ease(aspect, .55, 1.2);
      const original = nightRoomPose(1, aspect);
      const closed = nightRoomPose(.75, aspect);
      const reframe = ease(progress, .47, .54);
      const pull = ease(progress, .51, .69);
      const rise = ease(progress, .52, .70);
      const approach = ease(progress, .65, .90);
      const exterior = ease(progress, .77, 1);
      const path = duskPose(-.29 - .535 * approach, aspect);
      upper.set(
        mix(mix(original.cameraX,closed.cameraX,reframe), path.x + .30 * (1 - approach), pull),
        mix(mix(original.cameraY,closed.cameraY + .26,reframe), 3.46 - .21 * exterior, pull),
        mix(mix(original.cameraZ,closed.cameraZ,reframe), mix(2.95 + .55 * vertical, -3.79, approach), pull),
      );
      pane.set(.13, 3.29, -3.44);
      target.copy(pane);
      level.set(-.23, 3.20 + .10 * vertical, -9.1);
      target.lerp(level, ease(progress, .58, .86));
      camera.position.set(original.cameraX, original.cameraY, original.cameraZ);
      camera.lookAt(original.x, original.y, original.z);
      top.copy(camera.quaternion);
      camera.position.copy(upper);
      camera.lookAt(target);
      camera.quaternion.slerp(top, 1 - rise);
      landscape.scale.set(11.6, mix(7.5, 7.15, vertical), 1);
      landscape.position.x = -.53;
      landscape.position.y = mix(2.80, 2.61, vertical);
      material.uniforms.light.value = (dark ? .79 : 1) * ease(progress, .58, .98);
      material.uniforms.orbit.value = ease(progress, .68, .9);
      material.uniforms.dawn.value = Number(!dark);
    },
  };
}
