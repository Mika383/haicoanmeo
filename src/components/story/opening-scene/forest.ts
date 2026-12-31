import { duskForestTexture } from "../night-room/dusk-forest";
import { paint, randomSequence } from "../night-room/textures";

function sourceCanvas(width: number,height: number) {
  const canvas = new OffscreenCanvas(width,height);
  return { canvas, brush: canvas.getContext("2d",{willReadFrequently:true})! };
}

const width = 1680, height = 960;

function bloom(ctx: OffscreenCanvasRenderingContext2D,x: number,y: number,rx: number,ry: number,colors: string[]) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(rx,ry);
  const glow = ctx.createRadialGradient(0,0,0,0,0,1);
  colors.forEach((color,i)=>glow.addColorStop(i/(colors.length-1),color));
  ctx.fillStyle=glow;
  ctx.fillRect(-1,-1,2,2);
  ctx.restore();
}

export function openingForest() {
  const dusk = duskForestTexture();
  const pines = dusk.image as OffscreenCanvas;
  const { canvas,brush } = sourceCanvas(pines.width,pines.height);
  brush.drawImage(pines,0,0);
  const pixels = brush.getImageData(0,0,canvas.width,canvas.height);
  for(let i=0;i<pixels.data.length;i+=4) {
    const l=pixels.data[i+1];
    pixels.data[i]=Math.min(254,66+l*1.52);
    pixels.data[i+1]=Math.min(220,58+l*1.31);
    pixels.data[i+2]=Math.min(166,42+l*.98);
  }
  brush.putImageData(pixels,0,0);
  const textures = [false,true].map(dark=>paint(width,height,ctx=>{
    const sky=ctx.createLinearGradient(0,0,0,height);
    const colors=dark ? ["#111934","#1b2b49","#3b5069","#51516b"] : ["#c3b9a6","#e6d3b7","#f3d9ab","#d7b274"];
    colors.forEach((color,i)=>sky.addColorStop([0,.35,.64,1][i],color));
    ctx.fillStyle=sky;
    ctx.fillRect(0,0,width,height);
    const random=randomSequence(82);
    for(let i=0;i<(dark?55:15);i++){
      const x=random()*width,y=random()*height*.66;
      if(dark) {
        const r=.4+random()*1.31;
        const behindCopy=x>width*.15&&x<width*.66&&y<height*.54;
        const glow=behindCopy ? ["#9eb4d021","#a0b6d311","#ccdcee00"] : ["#dddfedb0","#d5dae754","#ccdcee00"];
        bloom(ctx,x,y,r*2.1,r*2.1,glow);
      } else {
        bloom(ctx,x,y,130+random()*540,10+random()*36,["#ffeac24d","#fff2d519","#fef4dc00"]);
      }
    }
    if(!dark) {
      bloom(ctx,width*.435,height*.55,640,240,["#fff1c5","#ffe5a2d2","#ffe4ad66","#ffe4ad00"]);
      bloom(ctx,width*.435,height*.55,235,128,["#fff5d9","#ffeabecc","#ffd89358","#ffe4ad00"]);
      bloom(ctx,width*.435,height*.55,24,25,["#fffdeb","#fff9e0","#fff7d9d0","#ffe3ab00"]);
    }
    // Approved dusk silhouettes, defocused in depth and recolored by the morning mist.
    ctx.globalAlpha=dark?.95:.82;
    const source=dark?pines:canvas;
    ctx.filter=dark?"blur(1.8px)":"blur(3px)";
    ctx.drawImage(source,0,4,width,920);
    if(!dark) {
      ctx.globalAlpha=.54;
      ctx.filter="blur(1.4px)";
      ctx.drawImage(source,-133,167,width+131,774);
    }
    ctx.filter="none";
    ctx.globalAlpha=1;
    if(!dark) {
      bloom(ctx,width*.44,height*.82,850,195,["#ffe5a57f","#edcf8c4a","#ead39400"]);
      bloom(ctx,width*.29,height*.88,510,33,["#fae7b8a0","#fbeaaf3d","#fbeaaf00"]);
    } else {
      bloom(ctx,width*.53,height*.85,830,140,["#8493bd36","#6e84ba20","#5a79b100"]);
    }
  }));
  dusk.dispose();
  return { light:textures[0],dark:textures[1] };
}

