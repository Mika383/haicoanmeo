"use client";

import Lenis from "lenis";
import { useEffect, useRef } from "react";
import type { NightRoom } from "@/components/story/night-room/scene";
import styles from "./preview.module.css";

function getCaptureProgress(query: URLSearchParams) {
  const value = query.get("p")?.trim();
  if (!value) return null;
  const progress = Number(value);
  return Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : null;
}

export function NightRoomPreview() {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const pageElement = root.current;
    const stageElement = stage.current;
    const canvasElement = canvas.current;
    if (!pageElement || !stageElement || !canvasElement) return;
    const page = pageElement;
    const frame = stageElement;
    const surface = canvasElement;

    const query = new URLSearchParams(window.location.search);
    const capture = getCaptureProgress(query);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const desktop = window.matchMedia("(min-width: 781px) and (pointer: fine)");
    const scope = new AbortController();
    const { signal } = scope;
    const requestedLow = query.get("quality") === "low";
    let scene: NightRoom | undefined;
    let lenis: Lenis | undefined;
    let animation = 0;
    let resized = true;
    let lastFrame = 0;
    let lastProgress = Number.NaN;
    let slowFrames = 0;
    let low = requestedLow;
    let failed = false;

    function schedule() {
      if (!animation && !signal.aborted && !document.hidden && !failed) {
        animation = requestAnimationFrame(drawFrame);
      }
    }

    function drawFrame(time: number) {
      animation = 0;
      if (document.hidden || failed || signal.aborted) return;
      try {
        lenis?.raf(time);
        const bounds = page.getBoundingClientRect();
        const distance = bounds.height - frame.clientHeight;
        const progress = capture ?? (reduced.matches || distance < 1
          ? 0
          : Math.max(0, Math.min(1, -bounds.top / distance)));
        const moved = progress !== lastProgress;
        const ready = page.hasAttribute("data-night-ready");
        if (scene && (moved || resized || !ready)) {
          const start = performance.now();
          if (resized) scene.resize();
          scene.render(progress);
          const elapsed = performance.now() - start;
          const resizedThisFrame = resized;
          resized = false;
          if (ready && moved && !resizedThisFrame && !low) {
            const gap = time - lastFrame;
            if (elapsed > 20 || (lastFrame && gap > 31 && gap < 110)) slowFrames++;
            else slowFrames = Math.max(0, slowFrames - 1);
            if (slowFrames >= 3) {
              scene.lowerQuality();
              resized = true;
              low = true;
              schedule();
            }
          }
          lastFrame = time;
          lastProgress = progress;
          if (!ready && surface.getContext("webgl2")?.isContextLost() === false) {
            page.setAttribute("data-night-ready", "");
          }
        }
        if (lenis?.isScrolling === "smooth") schedule();
      } catch {
        showFallback();
      }
    }

    function syncMotion() {
      page.toggleAttribute("data-night-still", capture !== null || reduced.matches);
      const smoothWheel = capture === null && !reduced.matches && desktop.matches && !failed;
      if (smoothWheel && !lenis) {
        lenis = new Lenis({ autoRaf: false, syncTouch: false, smoothWheel: true });
        lenis.on("virtual-scroll", schedule);
        lenis.on("scroll", schedule);
      } else if (!smoothWheel && lenis) {
        lenis.destroy();
        lenis = undefined;
      }
      resized = true;
      schedule();
    }

    function visibilityChanged() {
      lastFrame = 0;
      if (document.hidden) {
        if (animation) cancelAnimationFrame(animation);
        animation = 0;
        lenis?.stop();
      } else {
        lenis?.start();
        resized = true;
        schedule();
      }
    }

    function showFallback() {
      failed = true;
      page.removeAttribute("data-night-ready");
      page.setAttribute("data-night-fallback", "");
      lenis?.destroy();
      lenis = undefined;
      scene?.dispose();
      scene = undefined;
      scope.abort();
      observer.disconnect();
      if (animation) cancelAnimationFrame(animation);
    }

    function loseContext(event: Event) {
      event.preventDefault();
      showFallback();
    }

    const observer = new ResizeObserver(() => {
      resized = true;
      schedule();
    });
    observer.observe(frame);
    window.addEventListener("scroll", schedule, { passive: true, signal });
    window.addEventListener("resize", () => {
      resized = true;
      schedule();
    }, { passive: true, signal });
    document.addEventListener("visibilitychange", visibilityChanged, { signal });
    desktop.addEventListener("change", syncMotion, { signal });
    reduced.addEventListener("change", syncMotion, { signal });
    surface.addEventListener("webglcontextlost", loseContext, { signal });
    syncMotion();

    const deadline = window.setTimeout(() => {
      if (!scene && !signal.aborted) showFallback();
    }, 7000);

    void import("@/components/story/night-room/scene")
      .then(async ({ createNightRoom }) => {
        if (signal.aborted) return;
        const next = await createNightRoom(surface, { low: requestedLow, signal });
        if (signal.aborted) {
          next.dispose();
          return;
        }
        scene = next;
        schedule();
      })
      .catch(() => {
        if (!signal.aborted) showFallback();
      })
      .finally(() => window.clearTimeout(deadline));

    return () => {
      window.clearTimeout(deadline);
      scope.abort();
      observer.disconnect();
      if (animation) cancelAnimationFrame(animation);
      lenis?.destroy();
      scene?.dispose();
      page.removeAttribute("data-night-ready");
      page.removeAttribute("data-night-fallback");
      page.removeAttribute("data-night-still");
    };
  }, []);

  return (
    <main ref={root} className={styles.preview} data-night-preview>
      <div ref={stage} className={styles.stage} aria-hidden="true">
        <div className={styles.poster} />
        <canvas ref={canvas} className={styles.canvas} />
      </div>
    </main>
  );
}
