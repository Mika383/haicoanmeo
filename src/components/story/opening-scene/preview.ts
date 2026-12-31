import Lenis from "lenis";
import type { gsap } from "gsap";
import { createOpeningHtml } from "./html";
import { clamp, welcomeStop, type OpeningSize, type OpeningTheme } from "./path";
import { mountOpeningSurface } from "./surface";

type Options = { fallback?: boolean; onStatus?: Parameters<typeof mountOpeningSurface>[4] };

export function mountPreview(root: HTMLElement, options: Options = {}) {
  const motion=(window as Window & {gsap?: typeof gsap}).gsap;
  const html=createOpeningHtml(root,motion);
  const {stage,mark,pull,album,title}=html;
  const toggle=root.querySelector<HTMLButtonElement>("[data-theme-toggle]")!;
  const end=root.querySelector<HTMLElement>("#about-us")!;
  const reduce=matchMedia("(prefers-reduced-motion: reduce), (max-height: 589px)");
  const handlers=new AbortController();
  const {signal}=handlers;

  let lenis: Lenis | undefined;
  let surface: ReturnType<typeof mountOpeningSurface>;
  let progress=0,travel=1,rootTop=0;
  let size: OpeningSize;
  let theme: OpeningTheme=root.dataset.theme==="dark"?"dark":"light";
  let dragging: { y:number; from:number; moved:boolean } | undefined;
  let ignoreClick=false, openingTarget=false, keyboardTarget=false;
  let start=0, resize=0, release=0, frame=0, delayPull=0;
  let lastDraw=0, lastScroll=-Infinity, tugStart=-Infinity;
  let stable=false, dustActive=false, poster=false;
  let waitingForWords=false, seekFrame=0, pendingProgress=0;

  const currentY=()=>window.scrollY-rootTop;
  const staticView=()=>options.fallback||reduce.matches||root.hasAttribute("data-render-failed");

  function post(now: number) {
    const age=(now-tugStart)/245;
    const tug=age>=0&&age<1?Math.sin(Math.PI*age)**2:0;
    const moving=!stable&&now-lastScroll<185;
    const dust=(progress>.20&&progress<.82)&&moving;
    surface?.frame(progress,size,theme,{time:stable?0:now/1000,moving:dust,tug,poster});
    dustActive=dust;
    lastDraw=now;
    return tug;
  }

  function animate(now: number) {
    frame=0;
    if(staticView()||stable) return;
    const scrolling=now-lastScroll<185;
    if(now-lastDraw>=(scrolling?15.5:40)) {
      const tug=post(now);
      if(tug>0) html.pose(progress,size,{target:openingTarget,tug});
    }
    if(scrolling||dustActive||progress<.085||(progress>.49&&progress<.825)||now-tugStart<250) requestTick();
  }

  function requestTick() {
    if(!frame&&!stable&&!staticView()&&surface) frame=requestAnimationFrame(animate);
  }

  function paint(next: number,instant=false) {
    const p=clamp(next);
    if(progress===p&&!instant) return;
    progress=p;
    lastScroll=performance.now();
    html.pose(p,size,{dragging:!!dragging,target:openingTarget,instant});
    if(stable||lastScroll-lastDraw>=15.5) post(lastScroll);
    requestTick();
  }

  function sync() {
    pendingProgress=clamp(currentY()/travel);
    if(pendingProgress<progress) {
      waitingForWords=false;
      cancelAnimationFrame(seekFrame);
      seekFrame=0;
    }
    if(seekFrame) return;
    if(!stable&&motion&&pendingProgress>.805&&pendingProgress>progress&&!html.wordsLanded()) {
      waitingForWords=true;
      paint(.805);
      return;
    }
    paint(pendingProgress);
  }

  function continueAfterWords() {
    if(!waitingForWords||!html.wordsLanded()) return;
    waitingForWords=false;
    let previous=performance.now();
    function catchUp(now: number) {
      const next=progress+Math.min(45,now-previous)*.00061;
      previous=now;
      paint(Math.min(pendingProgress,next));
      seekFrame=next>=pendingProgress?0:requestAnimationFrame(catchUp);
    }
    seekFrame=requestAnimationFrame(catchUp);
  }

  function startSurface() {
    if(staticView()||surface) return;
    surface=mountOpeningSurface(stage,size,theme,mark.currentSrc||mark.src,status=>{
      if(status.type==="fallback"){
        root.setAttribute("data-render-failed","");
        mode();
      }
      options.onStatus?.(status);
    });
    post(performance.now());
    requestTick();
  }

  function layout() {
    rootTop=window.scrollY+root.getBoundingClientRect().top;
    size={width:stage.clientWidth,height:stage.clientHeight,mobile:stage.clientWidth<700};
    travel=Math.ceil(Math.max(1740,size.height*2.12)+size.height*.55);
    root.style.setProperty("--travel",travel+"px");
    html.measure(size);
    paint(currentY()/travel,true);
  }

  function mode() {
    lenis?.destroy();
    lenis=undefined;
    surface?.dispose();
    surface=undefined;
    clearTimeout(start);
    clearTimeout(delayPull);
    delayPull=0;
    cancelAnimationFrame(frame);
    cancelAnimationFrame(seekFrame);
    seekFrame=0;
    waitingForWords=false;
    frame=0;
    root.toggleAttribute("data-static",reduce.matches);
    if(staticView()) {
      html.staticView();
      return;
    }
    lenis=new Lenis({autoRaf:true,smoothWheel:true,anchors:false});
    lenis.on("scroll",sync);
    layout();
    start=window.setTimeout(startSurface,180);
  }

  function finishPull(keyboard: boolean) {
    if(staticView()||openingTarget) return;
    openingTarget=true;
    keyboardTarget=keyboard;
    const release=()=>{
      delayPull=0;
      lenis?.scrollTo(window.scrollY-currentY()+Math.ceil(travel*welcomeStop),{
        duration:1.82,easing:t=>t*t*(3-2*t),
        onComplete:()=>{
          paint(welcomeStop);
          openingTarget=false;
          pull.tabIndex=-1;
          if(keyboardTarget&&html.readyForAlbum()) {
            title.focus({preventScroll:true});
            keyboardTarget=false;
          }
        },
      });
    };
    if(progress>.08) release();
    else {
      tugStart=performance.now();
      requestTick();
      delayPull=window.setTimeout(release,240);
    }
  }

  root.setAttribute("data-mounted","");
  if(options.fallback) root.setAttribute("data-render-failed","");
  if(motion) root.setAttribute("data-title-motion","");
  const titleSettled=new MutationObserver(()=>{
    continueAfterWords();
    if(keyboardTarget&&!openingTarget&&html.readyForAlbum()) {
      title.focus({preventScroll:true});
      keyboardTarget=false;
    }
  });
  titleSettled.observe(title,{attributes:true,attributeFilter:["data-welcome-resting"]});
  mode();
  document.fonts.ready.then(()=>{
    if(!signal.aborted&&!staticView()) {
      html.measure(size);
      html.pose(progress,size,{instant:progress>=welcomeStop});
    }
  });
  reduce.addEventListener("change",mode,{signal});
  window.addEventListener("scroll",()=>{if(!staticView()) sync();},{passive:true,signal});
  window.addEventListener("resize",()=>{
    cancelAnimationFrame(resize);
    resize=requestAnimationFrame(()=>{
      if(staticView()) return;
      layout();
      lenis?.resize();
    });
  },{signal});
  pull.addEventListener("click",event=>{
    event.preventDefault();
    if(!ignoreClick||event.detail===0) finishPull(event.detail===0);
    ignoreClick=false;
  },{signal});
  pull.addEventListener("keydown",event=>{
    if(event.key!==" ") return;
    event.preventDefault();
    finishPull(true);
  },{signal});
  pull.addEventListener("pointerdown",event=>{
    if(staticView()||!event.isPrimary||event.button!==0) return;
    ignoreClick=false;
    dragging={y:event.clientY,from:window.scrollY,moved:false};
    pull.setPointerCapture(event.pointerId);
  },{signal});
  pull.addEventListener("pointermove",event=>{
    if(!dragging) return;
    const distance=dragging.y-event.clientY;
    if(!dragging.moved&&Math.abs(distance)<7) return;
    dragging.moved=true;
    lenis?.scrollTo(Math.max(rootTop,Math.min(rootTop+travel*.27,dragging.from+distance*travel*.28/(size.height*.42))),{immediate:true});
  },{signal});
  pull.addEventListener("pointerup",event=>{
    const gesture=dragging;
    dragging=undefined;
    if(!gesture?.moved) return;
    ignoreClick=true;
    const proceed=gesture.y-event.clientY>24;
    release=requestAnimationFrame(()=>{
      if(proceed) finishPull(false);
      else lenis?.scrollTo(gesture.from,{duration:.4});
    });
  },{signal});
  pull.addEventListener("pointercancel",()=>{dragging=undefined;},{signal});
  album.addEventListener("click",event=>{
    if(staticView()) return;
    event.preventDefault();
    lenis?.scrollTo(end,{duration:1.55,onComplete:()=>end.focus({preventScroll:true})});
  },{signal});
  toggle.addEventListener("click",()=>{
    theme=theme==="light"?"dark":"light";
    root.dataset.theme=theme;
    toggle.setAttribute("aria-pressed",String(theme==="dark"));
    toggle.textContent=theme==="dark"?"☀":"☾";
    if(!staticView()) post(performance.now());
  },{signal});
  return {
    seek(p: number,{animate=false,freeze=false,bake=false}={}) {
      if(staticView()) return;
      stable=freeze;
      poster=bake;
      waitingForWords=false;
      cancelAnimationFrame(seekFrame);
      seekFrame=0;
      lenis?.scrollTo(rootTop+travel*clamp(p),{immediate:true,force:true});
      if(animate) paint(p);
      else paint(p,true);
    },
    dispose() {
      handlers.abort();
      cancelAnimationFrame(resize);
      cancelAnimationFrame(release);
      cancelAnimationFrame(frame);
      cancelAnimationFrame(seekFrame);
      clearTimeout(start);
      clearTimeout(delayPull);
      titleSettled.disconnect();
      html.dispose();
      surface?.dispose();
      lenis?.destroy();
    },
  };
}
