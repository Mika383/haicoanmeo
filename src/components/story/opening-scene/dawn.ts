import { paint, randomSequence } from "../night-room/textures";

const width = 1920;
const height = 1000;

export function paintDawn() {
  return paint(width, height, ctx => {
    const random = randomSequence(2011);
    const sky = ctx.createLinearGradient(0, 75, 0, 650);
    sky.addColorStop(0, "#a4b9c7");
    sky.addColorStop(.42, "#c5cad0");
    sky.addColorStop(.69, "#e5d4c5");
    sky.addColorStop(.88, "#edc4a5");
    sky.addColorStop(1, "#c5bbae");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    function wash(x: number, y: number, w: number, h: number, core: string, rim: string, angle = 0) {
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(angle);
      ctx.scale(w,h);
      const gradient = ctx.createRadialGradient(0,0,.02,0,0,1);
      gradient.addColorStop(0,core);
      gradient.addColorStop(.32,rim);
      gradient.addColorStop(1,rim.slice(0,7)+"00");
      ctx.fillStyle = gradient;
      ctx.fillRect(-1,-1,2,2);
      ctx.restore();
    }

    const sunX = 535;
    const sunY = 602;
    wash(sunX,sunY,570,256,"#fff0d9d2","#ffdfb458");
    wash(sunX,sunY,220,124,"#fff3cbef","#ffdc9b70");
    wash(sunX,sunY,73,52,"#ffffeefb","#fff0c99c");
    const solarDisc = ctx.createRadialGradient(sunX,sunY,17,sunX,sunY,25);
    solarDisc.addColorStop(0,"#fffff1ed");
    solarDisc.addColorStop(1,"#fff6d200");
    ctx.fillStyle = solarDisc;
    ctx.fillRect(sunX-26,sunY-26,52,52);
    for(let i=0;i<260;i++) {
      const x=random()*width;
      const y=315+random()*310;
      const span=42+random()*198;
      const opacity = .025 + random()*.08;
      ctx.globalAlpha = opacity;
      wash(x,y,span,2+random()*10,
        i%3 ? "#fff0daff" : "#8f8592ac", i%3 ? "#f6d9bc99" : "#908b938b", -.04+random()*.09);
    }
    ctx.globalAlpha = 1;

    const layers = [
      [627,37,3,10,"#adab9d","#b5b09d","#e4d5bc"],
      [673,43,4,15,"#969b8d","#a4a48d","#dbd3bc"],
      [731,48,5,24,"#7e8979","#93947d","#d9d2be"],
      [802,53,7,43,"#677563","#888b70","#d5cdb8"],
      [879,59,11,77,"#4d5d4d","#737d61","#d6cfbb"],
      [954,51,15,126,"#384a3e","#5c6c51","#c7c5ae"],
      [1037,49,22,164,"#29392f","#4c5e48","#b4b8a5"],
    ] as const;

    function fir(x: number, foot: number, tall: number, ink: string, sunlit: string, distance: number) {
      if (foot-tall > height+10) return;
      const top=foot-tall;
      const width=tall*(.24+random()*.19);
      const bend=(random()-.5)*width*.29;
      const spread=(t: number)=>Math.pow(t+.04,.79)*Math.sin((.15+.74*t)*Math.PI);
      const shade=ctx.createLinearGradient(x-width*.41,top,x+width*.48,top+tall*.73);
      shade.addColorStop(0,sunlit);
      shade.addColorStop(.35,ink);
      shade.addColorStop(1,ink);
      ctx.strokeStyle=ink;
      ctx.lineWidth=Math.max(.36,tall*.021);
      ctx.beginPath();
      ctx.moveTo(x+bend,top);
      ctx.quadraticCurveTo(x-bend*.16,top+tall*.58,x,foot+2);
      ctx.stroke();
      ctx.fillStyle=shade;
      ctx.beginPath();
      ctx.moveTo(x+bend,top);
      const tiers=distance<3?15:25;
      for(const side of [1,-1]) {
        for(let j=1;j<=tiers;j++) {
          const tier=side>0?j:tiers+1-j;
          const t=tier/(tiers+1);
          const center=x+bend*(1-t);
          const branch=width*spread(t)*(.43+random()*.52);
          const y=top+t*tall*.91;
          ctx.lineTo(center+side*branch,y-(.005+random()*.022)*tall);
          ctx.lineTo(center+side*branch*(.46+random()*.31),y+.013*side*tall);
        }
      }
      ctx.closePath();
      ctx.fill();
      if(distance<3) return;
      for(let n=1;n<=15;n++) {
        const t=(n+random()*.55)/16;
        const y=top+t*tall*.9;
        const side=n%3===0?1:-1;
        const reach=side*width*spread(t)*(.53+random()*.46);
        ctx.strokeStyle=n%4===0 && side<0 ? sunlit+"8a" : ink;
        ctx.lineWidth=Math.max(.50,tall*(.006+random()*.017));
        ctx.beginPath();
        ctx.moveTo(x,y);
        ctx.quadraticCurveTo(x+reach*.5,y+tall*.035,x+reach,y-tall*.009);
        ctx.stroke();
        for(let twig=0;twig<4;twig++) {
          const u=.45+random()*.62;
          const size=tall*(.016+random()*.033);
          const xx=x+reach*u, yy=y+tall*.023*Math.sin(u*Math.PI);
          ctx.fillStyle=n%6===0 && side<0 ? sunlit+"91" : ink;
          ctx.beginPath();
          ctx.moveTo(xx-size*.25,yy+size*.51);
          ctx.lineTo(xx+side*size*.40,yy-size*.58);
          ctx.lineTo(xx+side*size*.35,yy-size*.09);
          ctx.lineTo(xx+side*size*.80,yy-size*.28);
          ctx.lineTo(xx+side*size*.28,yy+size*.40);
          ctx.closePath();
          ctx.fill();
        }
      }
    }

    for (const [layer,[base,ripple,spacing,stature,ink,rim,mist]] of layers.entries()) {
      const ridge = (x: number) => base +
        ripple*Math.sin(x*(.0031+layer*.00016)+layer*1.83) +
        20*Math.cos(x*.0083+layer*1.06) + 4*Math.sin(x*.024+layer);
      const roughRidge = (x: number) => ridge(x)+stature*.065*Math.sin(x*.16+layer)+
        Math.sin(x*.47+layer)*Math.min(3.2,.12*stature);
      const slope=ctx.createLinearGradient(0,base-ripple-28,10,base+144);
      slope.addColorStop(0,ink);
      slope.addColorStop(.60,ink);
      slope.addColorStop(1,rim);
      ctx.fillStyle=slope;
      ctx.beginPath();
      ctx.moveTo(-12,height+100);
      for(let x=-12;x<=width+12;x+=2) ctx.lineTo(x,roughRidge(x));
      ctx.lineTo(width+12,height+100);
      ctx.closePath();
      ctx.fill();

      // Anchor several staggered stands inside each slope. The near crowns grow together.
      const rows=layer<2?2:3;
      for(let row=rows-1;row>=0;row--) {
        for(let x=-65+random()*spacing; x<width+65; x+=spacing*(.42+random()*1.09)) {
          const tall=stature*(.49+random()*.82);
          const foot=roughRidge(x)+tall*(.42+.38*random())+row*(12+stature*.24);
          if(foot-tall>height+10) continue;
          const shade=layer<3 && row===2 ? rim : ink;
          fir(x,foot,tall,shade,rim,layer);
        }
      }
      if(layer<layers.length-1) {
        // Horizontal banks cross valleys at a fixed altitude, independent of the ridge path.
        const y=base+62+layer*9;
        for(let i=0;i<13;i++) {
          const x=width*random();
          wash(x,y+(random()-.5)*(22+layer*5),108+random()*336,10+random()*33,
            mist+(layer<4?"6d":"51"),mist+"22",.04*(random()-.5));
        }
      }
    }

    for(let i=0;i<6;i++) {
      const x=sunX+65+i*122;
      wash(x,674+i*23,110+i*29,7+i*1.8,"#fff0bd3b","#fff3d118",.14+i*.039);
    }
    const pixels = ctx.getImageData(0,0,width,height);
    for (let i=0;i<pixels.data.length;i+=4) {
      const grain = (random()-.5)*5.8;
      pixels.data[i] += grain;
      pixels.data[i+1] += grain;
      pixels.data[i+2] += grain;
    }
    ctx.putImageData(pixels,0,0);
  });
}

export function paintCoverPrint() {
  const panorama = paintDawn();
  try {
    return paint(690,550,ctx => {
      ctx.filter = "saturate(.73) contrast(1.14) brightness(.91)";
      ctx.drawImage(panorama.image as OffscreenCanvas,370,418,1070,580,0,0,690,550);
      ctx.filter = "none";
      const vignette=ctx.createRadialGradient(317,206,92,339,265,423);
      vignette.addColorStop(0,"#342c2500");
      vignette.addColorStop(.72,"#342c2515");
      vignette.addColorStop(1,"#201c19a0");
      ctx.fillStyle=vignette;
      ctx.fillRect(0,0,690,550);
    });
  } finally {
    panorama.dispose();
  }
}

