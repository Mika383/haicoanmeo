# House renderer

`connectHouse(host, options)` owns one worker, transferred canvas and WebGLRenderer.
The host needs a positioned box. Keep existing HTML/poster in place until `onPaint`.
Dispose the connection when the owning page unmounts, not between chapters.

```ts
const house = connectHouse(host, {
  onPaint: ({ request, points, pocketLip, pageBounds, clip, sky }) => { /* align HTML */ },
  onProgress: value => { /* preparation, 0..1 */ },
  onWaiting: act => { /* keep previous frame/poster; requested act is preparing */ },
  onFallback: reason => { /* switch to the existing static presentation */ },
});
house.logo("/brand/logo-icon.webp");
await house.show({ act: "letter", progress: 0, dark: false });
house.prefer("clock");
house.priority(isScrolling, document.hidden);
house.print(bitmap); // transfers ownership; the caller must not reuse the bitmap
```

`show` derives width/height/DPR from the host; explicit overrides are useful in tests.
Progress ranges: letter/clock/desk/curl/closing 0..1; night -1..1.
`desk` and `curl` preserve the existing RoomMode meanings; `closing` means `room`.
`opening` is reserved in the type vocabulary and has no adapter.
The latest pending request replaces older ones. `show` resolves with the paint,
or a `{status: "superseded" | "disposed" | "fallback"}` cancellation result.
`onPaint` runs immediately on the worker message, so projected HTML follows the displayed paper. Successful promises wait two animation frames. The dev
`window.house.show` rejects cancellation and only resolves for a painted frame.

The letter projection includes points, pocketLip, approach and exposure.
Night returns pageBounds. Closing returns cover clip while applicable.
Clock returns sky family, cleared/hasSky/rollOut and letterAirCover for the
existing HTML sky/counter layers; the canvas intentionally has transparent sky.
`onStats` supplies shader/texture/geometry counts, CPU submission duration,
per-adapter build+warm durations and total preparation time (milliseconds).

Every adapter gets isolated renderer state and a private warm framebuffer using
the display shader path. Texture views share immutable generated pixel sources
and GPU storage where sampler settings agree; references are released on dispose.
Night and closing use the same Model, room, scene, camera and primary lights.
Snapshots restore material/light/camera state, including hemisphere ground color;
logo resources persist across snapshots. Real shadow maps survive the seam.
Warm-up yields at texture/program/pose/GPU fence boundaries, pauses while hidden,
and yields to scrolling and ready foreground requests. Cross-act warm-up also
visits predecessor light configurations needed by three's shadow depth programs.

## Homepage integration (2A)

`home.ts` owns the homepage connection for its entire React mount. `homepage.tsx`
creates it before preparation and passes letter/clock readiness promises into the
existing nine-second loading deadline. The fixed `.house-host` stays behind the
chapters through theme, language and chapter changes. `onReady` reports adapter
readiness independently of the final all-scenes preparation percentage.

`journey.ts` is the pure scroll table and inverse chapter-anchor mapping. Letter,
clock and book pins report measured bounds again on ScrollTrigger refresh. The
unpin gaps belong to letter afternoon and dusk, with adjacent half-open intervals.
HTML progress for letter, counter, dusk and album entry comes from this table.
There is one existing runtime Lenis and one pin trigger per animated chapter.
`letter-layers.ts` uses the approved projection, folds, foliage and typing;
`clock-scene/counter.ts` shares the approved counter binder with the clock preview.
`album-entrance.js` keeps the paper handoff and rail, reading house `pageBounds`
instead of starting a second night worker. Idle background clouds use CSS only.

Reduced motion, short windows, unsupported Worker/WebGL and runtime renderer
failure use ordinary document flow with letter/clock/dusk/room posters. Context
failure releases loading readiness and disposes the worker. Pending initial
letter/clock rendering can exceed the loading deadline without holding the lock;
the requested scene poster remains until its first paint. Continuous scrolling
allows required warm-up slices after 400ms. Closing and exhaustive cross-act
warming defer to continuous scrolling unless explicitly requested. Hidden
documents pause warming. Oversized profile copy uses static flow to stay readable.

The development-only `/preview/home` renders the real StoryHomepage with fixed
local photos, profiles, six memories and local detail data. Its toolbar changes
language/theme without replacing the host. The parent application layout still
owns its server header; removing its DB reads requires a separately approved
change outside package 2A's original file scope.

Package 2B retains memories, curl, closing, thanks and editor integration. In
particular `home-edit-geometry.ts:67` still probes the retired CSS clock; replace
that probe with journey visibility/paint geometry when doing the editor work.
For the replacement opening, register an opening adapter in this same worker and
extend the table before `letterStart`; keep this host and feed the final opening
pose into letter zero. Do not attach another renderer or Lenis for that seam.
