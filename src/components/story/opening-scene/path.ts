export type OpeningTheme = "light" | "dark";
export type OpeningSize = { width: number; height: number; mobile: boolean };

export const slatCount = 20;
export const welcomeStop = 0.79;

export function clamp(t: number) {
  return Math.max(0, Math.min(1, t));
}

export function smooth(from: number, to: number, progress: number) {
  const t = clamp((progress - from) / (to - from));
  return t * t * (3 - 2 * t);
}

export function openingPose(progress: number, mobile: boolean) {
  const advance = smooth(0.23, 0.54, progress);
  return {
    x: -0.045 + 0.12 * advance,
    y: -0.12 + 0.18 * advance,
    z: (mobile ? 4.58 : 4.42) - (mobile ? 6.25 : 6.09) * advance,
    pitch: .025 + .060 * advance,
    yaw: -0.013 - 0.016 * advance,
    fov: (mobile ? 41 : 36) + advance * (mobile ? 2 : 5),
  };
}

type Point = { x: number; y: number; z: number };

// Local balcony coordinates, shared synchronously by the worker and HTML layer.
export function openingCamera(progress: number, size: OpeningSize) {
  const pose = openingPose(progress, size.mobile);
  const exit = smooth(.852, 1, progress);
  const aspect = size.width / size.height;
  const distance = Math.max(aspect < .85 ? 2.13 : 2.11, 1.21 / (.666 * aspect));
  const dx = pose.x - .014, dy = pose.y - (-.65 + distance), dz = pose.z - (-3.12 + .415);
  const scale = Math.sqrt(dx*dx+dy*dy+dz*dz) * .77;
  const eye = { x: pose.x, y: pose.y, z: pose.z };
  const target = {
    x: (pose.x - Math.sin(pose.yaw) - eye.x) * scale + eye.x,
    y: (pose.y + Math.tan(pose.pitch) - eye.y) * scale + eye.y,
    z: (pose.z - Math.cos(pose.yaw) - eye.z) * scale + eye.z,
  };
  eye.x += (-.146 - eye.x) * exit;
  eye.y += (-.65 + .006 + distance - eye.y) * exit;
  eye.z += (-3.12 + .415 - eye.z) * exit;
  target.x += (.014 - target.x) * exit;
  target.y += (-.65 + .006 - target.y) * exit;
  target.z += (-3.12 - .015 - target.z) * exit;
  return { eye, target, up: { x: 0, y: 1-exit, z: -exit }, fov: pose.fov + (37-pose.fov)*exit, exit };
}

function unit(p: Point): Point {
  const length = Math.hypot(p.x,p.y,p.z);
  return { x:p.x/length, y:p.y/length, z:p.z/length };
}
function cross(a: Point,b: Point): Point {
  return { x:a.y*b.z-a.z*b.y, y:a.z*b.x-a.x*b.z, z:a.x*b.y-a.y*b.x };
}
function dot(a: Point,b: Point) { return a.x*b.x+a.y*b.y+a.z*b.z; }
function basis(camera: ReturnType<typeof openingCamera>) {
  const {eye,target,up} = camera;
  const z=unit({x:eye.x-target.x,y:eye.y-target.y,z:eye.z-target.z});
  const x=unit(cross(up,z));
  return {x,y:cross(z,x),z};
}

export function openingPin(progress: number, size: OpeningSize) {
  const hold=openingPose(welcomeStop,size.mobile);
  const u=size.mobile ? .504 : .754;
  const v=size.mobile ? (size.height<=710 ? .502 : .474) : .287;
  const tan=Math.tan(hold.fov*Math.PI/360), aspect=size.width/size.height;
  const sx=(2*u-1)*tan*aspect, sy=(1-2*v)*tan;
  const cy=Math.cos(hold.yaw), sn=Math.sin(hold.yaw), cp=Math.cos(hold.pitch), sp=Math.sin(hold.pitch);
  const ray={x:cy*sx+sn*sp*sy-sn*cp,y:cp*sy+sp,z:-sn*sx+cy*sp*sy-cy*cp};
  const distance=(-5.204-hold.z)/ray.z;
  const camera=openingCamera(progress,size), axes=basis(camera);
  const delta={x:hold.x+ray.x*distance-camera.eye.x,y:hold.y+ray.y*distance-camera.eye.y,z:-5.204-camera.eye.z};
  const depth=-dot(delta,axes.z), focal=Math.tan(camera.fov*Math.PI/360);
  return {x:size.width*.5*(1+dot(delta,axes.x)/(depth*focal*aspect)),y:size.height*.5*(1-dot(delta,axes.y)/(depth*focal))};
}

// Homography of the rope's world-Z plane: preserves perspective across the paper
// and its clip, without a Three.js import or a worker round trip on the main thread.
export function openingOverlayMatrix(progress: number,size: OpeningSize) {
  if (progress <= .852) return null;
  const hold=openingCamera(welcomeStop,size), camera=openingCamera(progress,size);
  const a=basis(hold), b=basis(camera);
  const aspect=size.width/size.height;
  const oldTan=Math.tan(hold.fov*Math.PI/360), tan=Math.tan(camera.fov*Math.PI/360);
  const depth=-5.204-hold.eye.z;
  function project(u: number,v: number) {
    const sx=(2*u/size.width-1)*oldTan*aspect, sy=(1-2*v/size.height)*oldTan;
    const ray={x:-a.z.x+a.x.x*sx+a.y.x*sy,y:-a.z.y+a.x.y*sx+a.y.y*sy,z:-a.z.z+a.x.z*sx+a.y.z*sy};
    const delta={x:(hold.eye.x-camera.eye.x)*ray.z+depth*ray.x,y:(hold.eye.y-camera.eye.y)*ray.z+depth*ray.y,z:(hold.eye.z-camera.eye.z)*ray.z+depth*ray.z};
    const w=-dot(delta,b.z);
    return [size.width*.5*(w+dot(delta,b.x)/(tan*aspect)),size.height*.5*(w-dot(delta,b.y)/tan),w];
  }
  const o=project(0,0), x=project(1,0), y=project(0,1);
  const h=[(x[0]-o[0])/o[2],(x[1]-o[1])/o[2],0,(x[2]-o[2])/o[2],
    (y[0]-o[0])/o[2],(y[1]-o[1])/o[2],0,(y[2]-o[2])/o[2],
    0,0,1,0,o[0]/o[2],o[1]/o[2],0,1];
  return h;
}
