import { ACESFilmicToneMapping, Color, PerspectiveCamera, Scene, WebGLRenderer } from "three";
import { Model } from "../night-room/model";
import { createOpeningScene, type OpeningPose } from "./scene";
import type { OpeningTheme } from "./path";

export type OpeningFrame = OpeningPose & { type: "frame"; theme: OpeningTheme };
type Start = { type: "start"; canvas: OffscreenCanvas; logo: string; first: OpeningFrame };

function slice() {
  return new Promise<void>(resolve=>setTimeout(resolve,0));
}

async function fence(gl: WebGL2RenderingContext) {
  const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  if(!sync) return;
  gl.flush();
  try {
    let status=gl.clientWaitSync(sync,0,0);
    while(status===gl.TIMEOUT_EXPIRED) {
      await slice();
      status=gl.clientWaitSync(sync,0,0);
    }
    if(status===gl.WAIT_FAILED||gl.isContextLost()) throw new Error("Opening GPU fence failed");
  } finally {
    gl.deleteSync(sync);
  }
}

function connect() {
  let draw: ((frame: OpeningFrame) => Promise<void>) | undefined;
  const fail = (error: unknown) => {
    self.postMessage({type:"fallback",reason:error instanceof Error?error.message:String(error)});
  };
  async function start({canvas,first,logo}: Start) {
    const context=canvas.getContext("webgl2",{alpha:false,antialias:true,powerPreference:"high-performance"});
    if(!context) throw new Error("WebGL 2 unavailable");
    const renderer=new WebGLRenderer({canvas,context});
    renderer.toneMapping=ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.04;
    canvas.addEventListener("webglcontextlost",()=>fail("WebGL context lost"),{once:true});

    const scene=new Scene();
    const room=new Color();
    scene.background=room;
    const camera=new PerspectiveCamera(40,1,.045,95);
    const response=await fetch(logo);
    if(!response.ok) throw new Error("Opening logo unavailable");
    const bitmap=await createImageBitmap(await response.blob());
    const model=new Model();
    const opening=await createOpeningScene(model,camera,{logo:bitmap,slice}).finally(()=>bitmap.close());
    scene.add(model.fixed,...opening.lights);
    for(const texture of opening.textures) {
      renderer.initTexture(texture);
      await fence(context);
      await slice();
    }
    renderer.setSize(80,64,false);
    for(const dark of [first.dark,!first.dark]) {
      for(const progress of [0,.36,.79,1]) {
        opening.pose({...first,dark,progress,moving:true});
        await renderer.compileAsync(scene,camera);
        renderer.render(scene,camera);
        await fence(context);
        await slice();
      }
    }
    let resolution="";
    draw=async(frame)=>{
      const { progress, width, height, theme }=frame;
      const scale=Math.min(frame.dpr,1440/width,920/height);
      const w=Math.round(width*scale),h=Math.round(height*scale);
      const key=w+"x"+h;
      if(key!==resolution) {
        renderer.setSize(w,h,false);
        resolution=key;
      }
      opening.pose(frame);
      room.set(frame.dark?"#170f1e":"#38251b");
      renderer.render(scene,camera);
      await fence(context);
      self.postMessage({type:"painted",progress,theme});
    };
    self.postMessage({type:"ready"});
  }
  self.addEventListener("message",({data}: MessageEvent<Start|OpeningFrame>)=>{
    if(data.type==="start") void start(data).catch(fail);
    else void draw?.(data).catch(fail);
  });
}
connect();
