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
`onPaint` and successful promises follow a browser presentation tick. The dev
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

The main page, motion orchestration and editor remain integration work for package 2.
