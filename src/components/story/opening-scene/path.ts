export type OpeningTheme = "light" | "dark";
export type OpeningSize = { width: number; height: number; mobile: boolean };
type Point = { x: number; y: number; z: number };

export const welcomeStop = .79;
export const tableHeight = -.65;
export const deskCenter = -3.12;
export const bayDepth = .34;
export const shadeZ = -4.06-bayDepth;
export const shadeTop = 1.48;
export const shadeHeight = 2.07;
export const shadeLeft = -1.60;
export const shadeRight = 1.68;

export function clamp(t: number) {
  return Math.max(0, Math.min(1, t));
}

export function smooth(from: number, to: number, progress: number) {
  const t = clamp((progress - from) / (to - from));
  return t * t * (3 - 2 * t);
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const point = (x: number, y: number, z: number): Point => ({ x, y, z });
const minus = (a: Point, b: Point) => point(a.x-b.x,a.y-b.y,a.z-b.z);
const dot = (a: Point, b: Point) => a.x*b.x+a.y*b.y+a.z*b.z;
const cross = (a: Point,b: Point) => point(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x);
function unit(p: Point) {
  const length = Math.hypot(p.x,p.y,p.z);
  return point(p.x/length,p.y/length,p.z/length);
}
function between(a: Point,b: Point,t: number) {
  return point(mix(a.x,b.x,t),mix(a.y,b.y,t),mix(a.z,b.z,t));
}

export function openingCamera(progress: number, size: OpeningSize) {
  const { mobile } = size;
  const shift = smooth(.07,.805,progress);
  const reveal = smooth(.13,.68,progress);
  const eye = between(
    mobile ? point(-1.04,.24,-3.06) : point(-.99,.025,-3.54),
    mobile ? point(.97,-.025,-2.59) : point(.56,-.025,-2.72),
    shift,
  );
  const target = between(
    mobile ? point(-.845,.115,shadeZ) : point(-.865,-.065,shadeZ),
    mobile ? point(.96,-.102,-4.59) : point(.37,-.401,-4.59),
    reveal,
  );
  const exit = smooth(.787,1,progress);
  const aspect = size.width / size.height;
  const distance = Math.max(aspect < .85 ? 2.13 : 2.11, 1.21 / (.666 * aspect));
  return {
    eye: between(eye,point(-.146,tableHeight+.006+distance,deskCenter+.415),exit),
    target: between(target,point(.014,tableHeight+.006,deskCenter-.015),exit),
    up: point(0,1-exit,-exit),
    fov: mix(mix(mobile ? 76 : 65,mobile ? 61 : 49,reveal),37,exit),
    exit,
  };
}

function projector(progress: number,size: OpeningSize) {
  const { eye,target,up,fov } = openingCamera(progress,size);
  const z = unit(minus(eye,target));
  const x = unit(cross(up,z));
  const y = cross(z,x);
  const focal = size.height / (2*Math.tan(fov*Math.PI/360));
  return (world: Point) => {
    const offset = minus(world,eye);
    const w = -dot(offset,z);
    return [size.width*w/2+dot(offset,x)*focal,size.height*w/2-dot(offset,y)*focal,w];
  };
}

export function pullAnchor(size: OpeningSize) {
  const [x,y,w] = projector(0,size)(point(-.84,size.mobile?-.175:-.235,shadeZ+.024));
  return { x:x/w,y:y/w };
}

export function coverPlacement(mobile: boolean) {
  return mobile
    ? { x:.889,z:-3.989,width:.30,height:.273,lean:.16,angle:-.20 }
    : { x:.93,z:-3.866,width:.34,height:.310,lean:.23,angle:-.22 };
}

export function coverPoint(mobile: boolean,u: number,v: number) {
  const { x,z,width,height,lean,angle } = coverPlacement(mobile);
  const across=(u-.5)*width;
  const rise=(1-v)*height;
  return point(x+across*Math.cos(angle),tableHeight+.008+rise,z-across*Math.sin(angle)-rise*lean);
}

// A CSS projective transform puts the editable print on its world-space paper plane.
export function openingCoverMatrix(progress: number,size: OpeningSize) {
  const project = projector(progress,size);
  const o = project(coverPoint(size.mobile,0,0));
  const x = project(coverPoint(size.mobile,1,0));
  const y = project(coverPoint(size.mobile,0,1));
  const bottom = project(coverPoint(size.mobile,1,1));
  if ([o,x,y,bottom].some(c=>c[2]<.05)) return null;
  const axis = (end: number[],pixels: number) => end.map((value,i)=>(value-o[i])/(o[2]*pixels));
  const [xx,xy,xw] = axis(x,320);
  const [yx,yy,yw] = axis(y,288);
  return [xx,xy,0,xw,yx,yy,0,yw,0,0,1,0,o[0]/o[2],o[1]/o[2],0,1];
}
