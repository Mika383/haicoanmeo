"use client";

import { useLayoutEffect, useRef } from "react";
import { useScreenLoading } from "./loading-screen";

export default function RouteLoading() {
  const marker = useRef<HTMLSpanElement>(null);
  useScreenLoading(true);
  useLayoutEffect(() => {
    marker.current?.removeAttribute("data-route-loading");
  }, []);

  return <span ref={marker} data-route-loading="" hidden />;
}
