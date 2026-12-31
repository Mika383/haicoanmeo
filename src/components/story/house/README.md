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
Progress ranges: opening/letter/clock/desk/curl/closing 0..1; night -1..1.
`desk` and `curl` preserve the existing RoomMode meanings; `closing` means `room`.
`opening` uses `createOpeningScene` on this same device, worker and canvas.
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

## Homepage integration

`home.ts` owns the homepage connection for its entire React mount. `homepage.tsx`
creates it before preparation and passes opening/letter/clock readiness promises into the
existing nine-second loading deadline. The fixed `.house-host` stays behind the
chapters through theme, language and chapter changes. `onReady` reports adapter
readiness independently of the final all-scenes preparation percentage.

`journey.ts` owns the scroll table and inverse chapter/album anchors. Letter,
clock and album pins publish measured bounds again on ScrollTrigger refresh.
The letter and counter use flat holds after the copy is complete. The gaps
between pins are letter afternoon and dusk, with adjacent half-open intervals.
There is one runtime Lenis and one pin per animated chapter.
`letter-layers.ts` uses the letter projection, folds and typing.
`clock-scene/counter.ts` shares the counter binder with the clock preview.

`album-volume.ts` lays out spreads, owns the window of nearby pages and maps
HTML onto the paper corners returned by the night adapter. Reading and turns
share the night room camera and lights. `album-print.ts` paints the real leaves
from DOM layout and hands the resulting bitmaps to `house.print(bitmap, key)`.
The worker holds at most ten printed faces, separate from the legacy closing
preview's print. At the end of the volume, the closing adapter takes over
from the open camera, supplies the cover projection and carries on to dawn.

Reduced motion, short windows, unsupported Worker/WebGL and runtime renderer
failure use ordinary document flow with letter/clock/dusk/room posters. Context
failure releases loading readiness and disposes the worker. Pending initial
letter/clock rendering can exceed the loading deadline without holding the lock;
the requested scene poster remains until its first paint. Continuous scrolling
allows required warm-up slices after 500ms for the currently requested scene.
Background preparation otherwise yields until scrolling stops. Hidden
documents pause warming. Oversized profile copy uses static flow to stay readable.

The development-only `/preview/home` renders the real homepage with local
photos, profiles and detail data. `?memories=0|1|5|6|40` selects a fixture.
Its toolbar changes language and theme without replacing the house host.

For the editor, keep `captureMemoryView`, `revealMemory` and `updateMemories`
keyed by memory ID. A selectable sheet has `data-album-flat` and a stable
`data-album-leaf`; `data-album-shown` also includes projected, non-interactive
faces. Use `data-profile-flat` and `data-counter-flat` for the other holds.
New copy, decoded media and page structure invalidate the affected album print.
Placement should check the actual projected element and ancestor `inert`.

`opening.ts` shares the approved opening backdrop/camera/lights with the entering
letter. Opening-local coordinates are translated into the existing desk origin.
The envelope and its separate sheet enter together. Once paper fills the screen
at .32, the original letter desk/lights resume under the opaque HTML; its late
letter-to-clock handoff stays unchanged. HTML desk shadows fade in at this cover.
`opening-home.ts` binds `createOpeningHtml`, the pin and pull/keyboard/drag input.
The wrapper owns exactly its measured travel (`pinSpacing: false`), so letter
starts at opening end without another viewport of empty desk. Its editable cover
print lives in the fixed host until the envelope enters, then returns to normal
flow on cleanup/fallback. The opening's .79 plateau remains in `journey.ts`.
No preview surface, extra worker, canvas, Lenis, or permanent idle rAF is mounted.
The closed poster is present before the first paint. After the unchanged nine
second preparation deadline, the open poster follows input until a worker paint.
Reduced motion, short viewports and renderer failure show ordinary static HTML.

`openingRange` inserts the .79 introduction plateau before `letterStart`.
`journeyRestStops` derives five measured stops: introduction, both profiles,
completed counter and ending. `runtime.js` attaches one rest controller to its
existing optional Lenis. Native touch momentum works without Lenis; programmatic
navigation cancels the controller. Album reading holds remain independent.
`returnToOpening` jumps to zero beneath the mist and resets the closed curtain.

Album HTML and printed faces use `paper-left/right.webp`, exported from the
original 3D paper generator including its material tint. Copy budgets use actual
page, photo and heading heights. Print work waits for a quiet scroll interval;
all four layout endpoint comparisons are in the package-4 evidence directory.
