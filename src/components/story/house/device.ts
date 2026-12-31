import { ACESFilmicToneMapping, Color, PCFShadowMap, SRGBColorSpace, Vector2, WebGLRenderer, WebGLRenderTarget } from "three";

/** Per-adapter renderer state. Background work never touches the visible framebuffer. */
export function createDevice(renderer: WebGLRenderer) {
  // three applies display tone mapping only to the canvas or display (XR) targets.
  // Use that same shader path on this private framebuffer, never an XR session.
  class DisplayTarget extends WebGLRenderTarget { readonly isXRRenderTarget = true; }
  const target = new DisplayTarget(64, 64, { samples: 4 });
  target.texture.colorSpace = SRGBColorSpace;
  let present = false;
  let presentation: { width: number; height: number; dpr: number } | undefined;
  let width = 64, height = 64, ratio = 1;
  let localTarget: WebGLRenderTarget | null = null;
  const clear = new Color(0);
  let alpha = 0;
  const state = { toneMapping: ACESFilmicToneMapping, toneMappingExposure: 1.03,
    outputColorSpace: SRGBColorSpace, autoClear: true, autoClearColor: true, autoClearDepth: true, autoClearStencil: true };
  const shadow = { enabled: true, type: PCFShadowMap, autoUpdate: false, needsUpdate: true };
  function activate() {
    Object.assign(renderer, state);
    Object.assign(renderer.shadowMap, shadow);
    renderer.setScissorTest(false);
    renderer.setClearColor(clear, alpha);
    if (present) {
      renderer.setRenderTarget(localTarget);
      // Keep one display allocation across acts. Resizing the default MSAA
      // buffer at the first low-quality draw stalls ANGLE even after FBO warm-up.
      const w = presentation?.width ?? width, h = presentation?.height ?? height;
      const scale = presentation ? Math.min(presentation.dpr, 1440 / w, 920 / h) : ratio;
      if (renderer.getPixelRatio() !== scale) renderer.setPixelRatio(scale);
      const size = renderer.getSize(new Vector2());
      if (size.x !== w || size.y !== h) renderer.setSize(w, h, false);
      renderer.setViewport(0, 0, w, h);
    } else {
      renderer.setRenderTarget(localTarget ?? target);
      renderer.setViewport(0, 0, localTarget?.width ?? target.width, localTarget?.height ?? target.height);
    }
  }
  const proxy = new Proxy(renderer, {
    get(object, key) {
      if (key === "shadowMap") return shadow;
      if (key in state) return state[key as keyof typeof state];
      if (key === "setSize") return (w: number, h: number) => { width = w; height = h; };
      if (key === "setPixelRatio") return (r: number) => { ratio = r; };
      if (key === "getPixelRatio") return () => ratio;
      if (key === "setViewport" || key === "setScissorTest") return () => {};
      if (key === "setRenderTarget") return (t: WebGLRenderTarget | null) => { localTarget = t; };
      if (key === "getRenderTarget") return () => localTarget;
      if (key === "setClearAlpha") return (a: number) => { alpha = a; };
      if (key === "setClearColor") return (c: number | string | Color, a = 1) => { clear.set(c); alpha = a; };
      if (key === "render" || key === "compileAsync") return (...args: Parameters<WebGLRenderer["render"]>) => {
        activate();
        try {
          if (key === "compileAsync") return renderer.compileAsync(...args);
          renderer.render(...args);
          shadow.needsUpdate = renderer.shadowMap.needsUpdate;
        } finally { renderer.setRenderTarget(null); }
      };
      const value = Reflect.get(object, key);
      return typeof value === "function" ? value.bind(object) : value;
    },
    set(object, key, value) {
      if (key in state) { Reflect.set(state, key, value); return true; }
      return Reflect.set(object, key, value);
    },
  });
  return { renderer: proxy, presenting(value: boolean, size?: { width: number; height: number; dpr: number }) { present = value; presentation = value ? size : undefined; localTarget = null; }, dispose() { target.dispose(); } };
}
