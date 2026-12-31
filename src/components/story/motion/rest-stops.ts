import type Lenis from "lenis";

/** The inverse of the plateau chooses its start by default. */
export function scrollPlateau(travel: number, fraction: number, length: number) {
  const start=Math.round(travel*fraction), end=start+length, total=travel+length;
  return {
    start,end,total,
    progress(y: number) {
      if(y<=start) return fraction*Math.max(0,y)/start;
      if(y<=end) return fraction;
      return fraction+(1-fraction)*Math.min(1,(y-end)/(total-end));
    },
    offset(progress: number, edge: "start" | "end" = "start") {
      if(progress===fraction) return edge==="start"?start:end;
      if(progress<fraction) return start*Math.max(0,progress)/fraction;
      return end+(total-end)*(Math.min(progress,1)-fraction)/(1-fraction);
    },
  };
}

type VirtualInput = { deltaX: number; deltaY: number; event: WheelEvent | TouchEvent };
const quiet=125, maxHold=960;

/** One controller per Lenis. Supply absolute document offsets in ascending order. */
export function createRestStops(lenis: Lenis | undefined, offsets: () => readonly number[]) {
  const listeners=new AbortController();
  const passive={passive:true,capture:true,signal:listeners.signal};
  let previousWheel=-Infinity, previousDelta=0, wheelFrom=0;
  let held: { y: number; since: number } | undefined;
  let wheelBypassed=false;
  let touch: { from: number; y: number; down: boolean; until: number } | undefined;

  function cancel() {
    previousWheel=-Infinity;
    held=undefined;
    wheelBypassed=false;
    touch=undefined;
  }

  function yieldToNative() {
    cancel();
    if(lenis?.isScrolling==="smooth"&&!lenis.isStopped) {
      lenis.stop();
      lenis.start();
    }
  }

  const nextStop=(from: number)=>offsets().find(y=>y>from+1);

  function wheel({deltaX,deltaY,event}: VirtualInput) {
    if(event.type!=="wheel"||event.ctrlKey||Math.abs(deltaX)>Math.abs(deltaY)||!event.cancelable) return;
    if(event.composedPath().some(node=>node instanceof HTMLElement&&
      node.matches("[data-lenis-prevent],[data-lenis-prevent-wheel],[data-lenis-prevent-vertical]"))) return;
    touch=undefined;
    const now=performance.now(), y=window.scrollY;
    const fresh=now-previousWheel>quiet;
    const stronger=held&&y>=held.y-1&&deltaY>=Math.max(24,previousDelta*1.85);
    previousWheel=now;
    previousDelta=deltaY;
    if(deltaY<=0||fresh||stronger) {
      held=undefined;
      wheelFrom=y;
      wheelBypassed=false;
    }
    if(!lenis||deltaY<=0||lenis.isLocked||lenis.isStopped||wheelBypassed) return;
    if(held&&now-held.since>=maxHold) {
      held=undefined;
      wheelBypassed=true;
      return;
    }
    if(held) {
      event.preventDefault();
      return false;
    }
    const stop=nextStop(wheelFrom);
    if(stop===undefined||Math.max(y,lenis.targetScroll)+deltaY<stop||y>=stop) return;
    event.preventDefault();
    held={y:stop,since:now};
    lenis.scrollTo(stop,{
      programmatic:false,lerp:0,duration:.29,easing:t=>1-(1-t)**3,
      userData:{restStop:true},
    });
    return false;
  }

  window.addEventListener("touchstart",event=>{
    yieldToNative();
    if(event.touches.length!==1||event.target instanceof Element&&
      event.target.closest("a,button,[data-lenis-prevent],[data-lenis-prevent-touch]")) return;
    touch={from:window.scrollY,y:window.scrollY,down:true,until:0};
  },passive);
  window.addEventListener("touchend",event=>{
    if(!touch||event.touches.length) return;
    touch.down=false;
    touch.until=performance.now()+maxHold;
  },passive);
  window.addEventListener("touchcancel",()=>{ touch=undefined; },passive);
  window.addEventListener("scroll",()=>{
    if(!touch||lenis?.isScrolling==="smooth") return;
    const y=window.scrollY, previous=touch.y;
    touch.y=y;
    const stop=nextStop(touch.from);
    if(stop===undefined||y<=previous||y<stop) return;
    if(touch.down||performance.now()>touch.until) {
      touch=undefined;
      return;
    }
    // Cancel native momentum before painting the next frame. The guard also
    // covers a final compositor scroll update already in flight.
    touch.y=stop-1;
    if(y!==stop) window.scrollTo({top:stop,behavior:"instant"});
  },passive);
  window.addEventListener("keydown",event=>{
    if(["Home","End","PageUp","PageDown","ArrowUp","ArrowDown"," "].includes(event.key)) yieldToNative();
  },passive);
  window.addEventListener("pointerdown",event=>{if(event.pointerType!=="touch") yieldToNative();},passive);
  window.addEventListener("click",event=>{
    if(event.target instanceof Element&&event.target.closest("a,button")) cancel();
  },passive);
  window.addEventListener("pagehide",cancel,passive);
  return { wheel,cancel,dispose:()=>listeners.abort() };
}
