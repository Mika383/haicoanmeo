"use client";

import { useEffect, useRef } from "react";
import { acts, type HouseAct, type HouseStats, type HousePaint } from "./acts";
import { connectHouse, type ShowRequest } from "./client";

declare global {
  interface Window {
    house?: { show(request: ShowRequest): Promise<HousePaint>; stats(): HouseStats | undefined; ready: number; waiting?: HouseAct; error?: string };
  }
}
export function HousePreview() {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!host.current) return;
    let stats: HouseStats | undefined;
    const query = new URLSearchParams(location.search);
    const requested = query.get("act") as HouseAct;
    const initial = { act: acts.includes(requested) ? requested : "letter" as const,
      progress: Number(query.get("p") || 0), dark: query.get("theme") === "dark" };
    const api = connectHouse(host.current, {
      onStats(value) { stats = value; },
      onPaint(paint) { stats = paint.stats; if (window.house) window.house.waiting = undefined; },
      onProgress(value) { if (window.house) window.house.ready = value; },
      onWaiting(act) { if (window.house) window.house.waiting = act; },
      onFallback(reason) { if (window.house) window.house.error = reason; console.error("House preview", reason); },
    });
    window.house = { async show(request) {
      const result = await api.show(request);
      if ("status" in result) throw new DOMException(result.status, "AbortError");
      return result;
    }, stats: () => stats, ready: 0 };
    void api.show(initial);
    return () => { api.dispose(); delete window.house; };
  }, []);
  return <><style>{`body:has([data-house-preview]) nextjs-portal { display: none; }`}</style><div data-house-preview ref={host} style={{ position: "fixed", inset: 0, background: "white", zIndex: 2147483647 }} /></>;
}
