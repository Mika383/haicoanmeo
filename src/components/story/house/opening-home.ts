import type { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { createOpeningHtml } from "../opening-scene/html";
import { smooth, welcomeStop } from "../opening-scene/path";
import { projectPaper } from "../letter-scene/projection";
import { openingRange } from "./journey";
import type { HomepageHouse } from "./home";

export function setupHouseOpening(root: HTMLElement, motion: typeof gsap, house: HomepageHouse,
  goTo: (y: number, immediate?: boolean, duration?: number) => void) {
  const section = root.querySelector<HTMLElement>("[data-opening]")!;
  const html = createOpeningHtml(section, motion);
  const events = new AbortController();
  const { signal } = events;
  const coverParent = html.cover.parentElement!;
  const coverNext = html.cover.nextSibling;
  root.querySelector(".house-host")!.append(html.cover);
  let lastAct = "opening";
  let range = openingRange(innerHeight);
  let size = { width: innerWidth, height: innerHeight, mobile: innerWidth < 700 };
  let start = 0;
  let progress = 0, retained: number | undefined;
  let drag: { y: number; from: number; moved: boolean } | undefined;
  let ignoreClick = false, keyboard = false, release = 0;
  section.setAttribute("data-mounted", "");
  section.setAttribute("data-title-motion", "");
  function pose(p = progress, instant = false) {
    progress = p;
    section.toggleAttribute("data-opening-revealed", p >= .3);
    const resting = scrollY >= start + range.start && scrollY <= start + range.end;
    html.pose(p, size, { dragging: !!drag, instant: instant || resting && !html.wordsLanded() });
    if (retained !== undefined && Math.abs(scrollY - retained) < 2) html.retainRestingTitle();
    section.toggleAttribute("data-welcome-stop", scrollY >= start + range.start && scrollY <= start + range.end);
    if (keyboard && html.readyForAlbum()) { html.title.focus({ preventScroll: true }); keyboard = false; }
  }
  section.style.height = range.total + "px";
  section.style.minHeight = "0";
  html.measure(size);
  const trigger = ScrollTrigger.create({
    trigger: section, pin: html.stage, pinSpacing: false, start: "top top", end: () => `+=${range.total}`,
    onRefreshInit() {
      size = { width: innerWidth, height: innerHeight, mobile: innerWidth < 700 };
      range = openingRange(size.height);
      section.style.height = range.total + "px";
      html.measure(size);
    },
    onRefresh(self) {
      start = Math.max(0, self.start);
      html.measure(size);
      house.measure({ openingStart: start, openingEnd: self.end, openingHeight: size.height });
      pose(range.progress(scrollY - start), true);
    },
    onUpdate(self) { pose(range.progress(self.scroll() - start)); },
  });
  const blocked = () => root.hasAttribute("data-album-loading");
  const yAt = (p: number) => trigger.start + range.offset(p);
  function open(focus = false) {
    if (blocked()) return;
    keyboard = focus;
    cancelAnimationFrame(release);
    const finish = () => goTo(yAt(welcomeStop), false, 1.82);
    if (progress > .08) { finish(); return; }
    const began = performance.now();
    function tug(now: number) {
      const phase = Math.min(1, (now - began) / 240);
      house.tugOpening(phase < 1 ? Math.sin(Math.PI * phase) ** 2 : 0);
      if (phase < 1) release = requestAnimationFrame(tug); else finish();
    }
    release = requestAnimationFrame(tug);
  }
  html.pull.addEventListener("click", event => {
    event.preventDefault();
    if (!ignoreClick || event.detail === 0) open(event.detail === 0);
    ignoreClick = false;
  }, { signal });
  html.pull.addEventListener("pointerdown", event => {
    if (blocked() || !event.isPrimary || event.button !== 0) return;
    drag = { y: event.clientY, from: scrollY, moved: false };
    html.pull.setPointerCapture(event.pointerId);
  }, { signal });
  html.pull.addEventListener("pointermove", event => {
    if (!drag) return;
    const distance = drag.y - event.clientY;
    if (!drag.moved && Math.abs(distance) < 7) return;
    drag.moved = true;
    const from = range.progress(drag.from - trigger.start);
    goTo(yAt(Math.max(0, Math.min(.27, from + distance * .28 / (size.height * .42)))), true);
  }, { signal });
  html.pull.addEventListener("pointerup", event => {
    const gesture = drag; drag = undefined;
    if (!gesture?.moved) return;
    ignoreClick = true;
    release = requestAnimationFrame(() => {
      if (gesture.y - event.clientY > 24) open(); else goTo(gesture.from, false, .4);
    });
  }, { signal });
  html.pull.addEventListener("pointercancel", () => { drag = undefined; }, { signal });
  root.addEventListener("house:paint", () => {
    const paint = house.lastPaint;
    if (paint) section.setAttribute("data-painted", "");
    if (paint?.openingCover && house.position.act === "letter")
      html.cover.style.transform = projectPaper(paint.openingCover, 320, 288);
  }, { signal });
  root.addEventListener("house:position", () => {
    const position = house.position;
    if (position.act === "opening") html.cover.style.removeProperty("opacity");
    else {
      if (lastAct === "opening") html.pose(1, size, { instant: true });
      // The letter's own paper slides over the photo before this last fade.
      const alpha = position.act === "letter" ? 1 - smooth(.28, .315, position.letter) : 0;
      html.cover.style.opacity = String(alpha);
      html.cover.setAttribute("aria-hidden", String(alpha === 0));
    }
    lastAct = position.act;
  }, { signal });
  const settled = new MutationObserver(() => {
    if (keyboard && html.readyForAlbum()) { html.title.focus({ preventScroll: true }); keyboard = false; }
  });
  settled.observe(html.title, { attributes: true, attributeFilter: ["data-welcome-resting"] });
  html.measure(size); pose(range.progress(scrollY - trigger.start), true);
  return {
    retainRestingTitle() { retained = scrollY; html.retainRestingTitle(); },
    syncPosition(y: number) { retained = undefined; pose(range.progress(y - trigger.start), true); },
    cleanup() {
      events.abort(); settled.disconnect(); cancelAnimationFrame(release); trigger.kill(); coverParent.insertBefore(html.cover, coverNext); html.cover.style.removeProperty("opacity"); html.staticView(); html.dispose();
      section.style.removeProperty("height"); section.style.removeProperty("min-height");
      for (const attr of ["data-mounted", "data-title-motion", "data-painted", "data-welcome-stop", "data-opening-revealed"]) section.removeAttribute(attr);
    },
  };
}
