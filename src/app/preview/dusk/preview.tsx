"use client";

import { useEffect, useRef, useState } from "react";
import { mountDuskPreview } from "./scroll";
import { DuskStage } from "./stage";

export function DuskPreview() {
  const root = useRef<HTMLElement>(null);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    if (root.current) return mountDuskPreview(root.current);
  }, []);

  return (
    <main className={`dusk-preview${dark ? " dark" : ""}`} ref={root} data-dusk-theme={dark ? "dark" : "light"}>
      <div className="story-app dusk-preview-story">
        <div className="dusk-scroll-track">
          <DuskStage />
        </div>
        <button className="dusk-theme-button" type="button" aria-pressed={dark} onClick={() => setDark(!dark)}>
          {dark ? "Giao diện sáng" : "Giao diện tối"}
        </button>
      </div>
    </main>
  );
}
