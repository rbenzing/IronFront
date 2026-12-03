# ADR-0016: View-bounded, eased camera zoom

- **Status:** Superseded by ADR-0025
- **Date:** 2026-11-30

## Context

Zooming out felt janky. The zoom floor was a fixed 0.35, so on a typical view the 1240×900 battlefield shrank to a small box floating in empty space. The camera centre was clamped to the map rectangle regardless of view size, so the map drifted off-centre, and the clamp fought the cursor-anchored zoom, making the view jump. Each wheel notch applied instantly. Rendering performance was not the cause (about 8 ms per frame).

## Decision

- `minZoomFor(view)`: the zoom-out limit depends on the canvas size and stops when the whole battlefield just fits.
- `clampCamera(camera, view)`: keep the visible extent (rotation-aware bounding box) inside the map, and centre the map on any axis where it is smaller than the view. Run it every frame so resizes and rotations stay valid.
- `zoomCamera` keeps the ground under the cursor fixed until the map edge is reached, then the clamp takes over. `panCamera` works in screen space.
- Wheel input sets a **zoom target** that is eased over ~90 ms in the render loop (log-space interpolation, cursor anchor kept). This can be turned off in Options (Smooth Zoom). Line-based wheel deltas are normalised.

## Consequences

- Positive: zoom-out ends at a whole-map view instead of empty space; zoom and pan feel continuous.
- Positive: camera maths are pure functions with unit tests (`Camera.test.ts`).
- Negative: camera bounds use a rotation-aware bounding box, which is conservative at diagonal rotations (you cannot pan quite to the corners).
- Negative: the zoom-out limit depends on window size, so a smaller window can't zoom out as far in absolute terms, by design.
