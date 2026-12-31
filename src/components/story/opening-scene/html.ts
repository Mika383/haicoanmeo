import type { gsap } from "gsap";
import { setupWelcomeWords } from "../motion/welcome-words.js";
import { clamp, openingCoverMatrix, pullAnchor, smooth, type OpeningSize } from "./path";

export function createOpeningHtml(root: HTMLElement, motion?: typeof gsap) {
  const stage=root.querySelector<HTMLElement>("[data-stage]")!;
  const mark=root.querySelector<HTMLImageElement>("[data-opening-mark]")!;
  const control=root.querySelector<HTMLElement>("[data-pull]")!;
  const pull=root.querySelector<HTMLAnchorElement>("[data-pull-button]")!;
  const section=root.querySelector<HTMLElement>("[data-welcome]")!;
  const title=root.querySelector<HTMLElement>("#welcome-title")!;
  const copy=root.querySelector<HTMLElement>(".os-copy")!;
  const eyebrow=root.querySelector<HTMLElement>("[data-eyebrow]")!;
  const cover=root.querySelector<HTMLElement>("[data-cover]")!;
  void cover.querySelector("img")?.decode().catch(()=>{});
  const album=root.querySelector<HTMLAnchorElement>("[data-album]")!;
  const wordCount=()=>title.querySelectorAll("[data-welcome-word]").length;
  const animator=motion?setupWelcomeWords(title,motion):undefined;
  let previous=-1;
  let progress=0;
  let idle=false;

  function showDetails() {
    const landed=!animator||title.hasAttribute("data-welcome-resting");
    const show=idle||(landed&&progress>=.74&&progress<.865);
    copy.toggleAttribute("data-landed",show);
    cover.toggleAttribute("data-opening-flat", idle || show && progress <= .797);
    album.tabIndex=show?0:-1;
  }
  const settled=new MutationObserver(showDetails);
  settled.observe(title,{attributes:true,attributeFilter:["data-welcome-resting"]});

  return {
    stage,mark,pull,title,album,cover,
    measure(size: OpeningSize) {
      const anchor=pullAnchor(size);
      control.style.left=anchor.x+"px";
      control.style.top=anchor.y+"px";
      if(animator) {
        const hidden=copy.hidden;
        const visibility=copy.style.visibility;
        copy.hidden=false;
        copy.style.visibility="hidden";
        title.removeAttribute("data-welcome-resting");
        const gap=title.getBoundingClientRect().top-eyebrow.getBoundingClientRect().bottom;
        const drop=Math.max(size.mobile?14:24,Math.min(size.mobile?23:40,gap+(size.mobile?9:15)));
        animator.measure(drop);
        copy.hidden=hidden;
        copy.style.visibility=visibility;
      }
      previous=-1;
    },
    pose(p: number,size: OpeningSize,{dragging=false,target=false,tug=0,instant=false}={}) {
      idle=false;
      progress=p;
      mark.toggleAttribute("hidden",p>=.52);
      const lift=smooth(0,.125,p);
      control.style.transform=`translate3d(-50%,${-48*lift+17*tug}px,0)`;
      control.style.opacity=String(1-lift);
      const hidden=p>.112&&!dragging;
      control.classList.toggle("os-inactive",hidden);
      if(!target) pull.tabIndex=hidden?-1:0;

      const departure=smooth(.797,.895,p);
      copy.style.opacity=String(1-departure);
      copy.style.translate=`0 ${-departure*54}px`;
      const sweep=smooth(.47,.548,p);
      const sweeping=sweep>0&&sweep<1;
      eyebrow.toggleAttribute("data-sweeping",sweeping);
      if(sweeping) eyebrow.style.setProperty("--sweep",`${105*sweep}%`);
      eyebrow.style.opacity=String(sweep>0?1:0);
      eyebrow.style.translate=`0 ${7*(1-sweep)}px`;

      const words=wordCount();
      const count=p<.55?0:p>=.74?words:1+Math.floor(clamp((p-.55)/.19)*(words-1));
      if(count!==previous||instant) {
        animator?.update(count,instant);
        previous=count;
      }
      copy.hidden=p<.47||p>=.895;
      if(!animator) title.style.visibility=count===words?"visible":"hidden";
      const matrix=openingCoverMatrix(p,size);
      const transform=matrix??openingCoverMatrix(.79,size);
      if(transform) cover.style.transform=`matrix3d(${transform.join(",")})`;
      cover.style.filter=`brightness(${.62+.38*smooth(.065,.511,p)}) sepia(${.18*(1-smooth(.065,.511,p))})`;
      cover.toggleAttribute("data-paper-in-view",!!matrix);
      cover.setAttribute("aria-hidden",String(!matrix));
      section.inert=p<.51||p>=.895;
      showDetails();
    },
    staticView() {
      idle=true;
      for (const property of ["opacity", "translate"]) { copy.style.removeProperty(property); eyebrow.style.removeProperty(property); }
      for (const property of ["filter", "transform"]) cover.style.removeProperty(property);
      animator?.cleanup();
      title.setAttribute("data-welcome-resting","");
      title.style.removeProperty("visibility");
      copy.hidden=false;
      cover.removeAttribute("aria-hidden");
      cover.setAttribute("data-paper-in-view","");
      section.inert=false;
      pull.tabIndex=-1;
      showDetails();
    },
    retainRestingTitle() {
      animator?.update(wordCount(),true);
      previous=wordCount();
      showDetails();
    },
    wordsLanded() {
      return !animator||title.hasAttribute("data-welcome-resting");
    },
    readyForAlbum() {
      return copy.hasAttribute("data-landed");
    },
    dispose() {
      settled.disconnect();
      animator?.cleanup();
    },
  };
}
