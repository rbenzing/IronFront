# ADR-0025: The battlefield is viewed through a perspective orbit camera

- **Status:** Accepted
- **Date:** 2026-12-03
- **Build:** WP-047 (commit to be recorded by the orchestrator)

## Context

The overhead view was an oblique orthographic projection with a zoom factor and
a rotation (see [ADR-0016](0016-view-bounded-eased-camera-zoom.md)). Zoom-out
was limited by the window size, and the camera centre was clamped to the map,
so the view could show empty space or lose the map edge. Picking and depth
used a fixed rule of thumb, `-z/200` ([ADR-0007](0007-picking-intersects-the-same-cpu-geometry-the-renderer-draws.md)).
The owner wants an elevated, angled view of the
battlefield (P6 in [the backlog](../../orchestration/backlog.md)). That is not a
camera behind one unit and not a horizon view.

The renderer is native WebGL 2 today ([ADR-0004](0004-the-battlefield-renders-only-in-native-webgl2.md)),
and the owner has decided to move it to WebGPU only (P5 in the backlog). Any
projection choice therefore has to survive a change of clip-space depth range.

Alternatives considered:

- **Keep the orthographic, tilted top-down camera** (ADR-0016's). Simple, but
  it cannot show height and it keeps the zoom and clamp problems.
- **A free-flying or unit-following third-person camera.** Rejected: the owner
  asked for an overview of the battlefield, not a view from one unit.
- **A camera from a rendering library.** Ruled out by [ADR-0004](0004-the-battlefield-renders-only-in-native-webgl2.md)
  and [ADR-0023](0023-the-renderer-is-a-hand-written-3d-engine-a-pure-frame-plan-executed-by-a-thin-webgl2-layer.md).

## Decision

**We view the battlefield through a perspective orbit camera.** The pose is
`{x, y, distance, yaw, pitch}`: a target on the ground plane z = 0, an eye at
`distance` from it, and the view angled by `yaw` and `pitch`.

1. The limits are module constants in `src/render/cameraLimits.ts`, the only
   place they are written. Their values and the arguments for them are in that
   file. The figures, which are argued and not measured, are:
   - vertical field of view 35°;
   - pitch from 35° (flattest) to 80° (nearly straight down);
   - distance from 200 to 2000 world units;
   - near plane 40 and far plane 5000, as distances along the view axis;
   - default pose: distance 1200, pitch 55°, facing north.
   - terrain height range ±35 for ray marching (`GROUND_MIN`, `GROUND_MAX`).
2. Every screen-to-world and world-to-screen mapping uses `viewProjection`
   (`src/render/math.ts`) or its inverse. Ray casts use `screenRay` and
   `rayTerrain` (`src/render/Camera.ts`). No second projection is written.
   The ground a ray meets is the surface the renderer draws: analytic land
   north of y = 640, the drawn terrain mesh from y = 660 south, and a blend
   between them (`rayHeight`). The coast line is `COAST_Y` in
   `src/game/terrain.ts`, and the camera reads it from there.
3. The pose is presentation state. It is never saved and never read by `src/game/`.
4. Overlays (health bars, placement markers, and similar) are screen-space quads
   anchored at projected world points. They are not occluded by terrain and are
   limited only by fog. `screenProjection` maps those pixels; it is not a second
   world projection.
5. Picking compares depth along the view axis, and the nearest hit wins. It uses
   the camera, view and time of the frame that was drawn (`PresentedScene.pick`),
   not the current pose.
6. Controls, as built in `src/ui/worldInput.ts` and listed in `src/ui/Menu.tsx`:
   - arrow keys and on-screen buttons pan, and middle-drag pans with the grabbed
     ground kept under the cursor;
   - the wheel zooms toward the cursor, eased over 90 ms when the Smooth Zoom
     option is on;
   - Q and E rotate the view by 15°, and Page Up and Page Down tilt it by 5°,
     flatter and steeper;
   - Shift with middle-drag orbits;
   - Home resets the pose.
7. Box selection selects what is drawn. A unit is in the box when its marquee
   point projects inside the box. The marquee point is the centroid of the
   vertices drawn for the unit (`marqueePoint` in `src/ui/worldInput.ts`, from
   `drawnParts` in `src/render/MeshLOD.ts`), so it lies inside the picture at
   any pose and heading. It is not the health-bar anchor: that stays
   `anchorHeight` in `src/render/plan.ts`, and is used for the bar only. This
   applies to aircraft too.

**Relations to other records:**

- **Supersedes [ADR-0016](0016-view-bounded-eased-camera-zoom.md) whole.**
  `minZoomFor`, the view-bounded `clampCamera(camera, view)` and the
  window-dependent zoom-out are gone. What survives is restated here: the zoom
  anchored at the cursor, the 90 ms eased zoom, and the Smooth Zoom option.
- **Extends [ADR-0015](0015-pointer-driven-input-with-screen-space-selection-and-engine-validated-placement.md).**
  It adds orbit drag and the tilt keys. Its "what you see is what you select"
  now holds for aircraft, through the marquee point, which is the centroid of
  the vertices drawn for the unit.
- **Does not yet replace [ADR-0007](0007-picking-intersects-the-same-cpu-geometry-the-renderer-draws.md).**
  Its "highest world Z" rule and its `-worldZ/200` depth no longer describe
  picking: the nearest hit along the view axis wins. ADR-0007 stays Accepted
  until loaded models ([WP-049](../../orchestration/backlog.md)) replace its
  picking, because the rule that picking and drawing share the transform still holds.
- **Unchanged: [ADR-0013](0013-shadows-use-a-depth-texture-shadow-map.md).**
  The shadow map is still one fixed map. Close up, its texels cover more screen
  pixels, so shadows look coarser.
- **Adds to [ADR-0022](0022-the-battlefield-is-drawn-from-interpolated-poses-of-one-presented-scene.md).**
  Decision 5 stands. Picking also uses the camera and view of the drawn frame.

## Consequences

- **Good:** zoom and the camera bounds no longer depend on the window size.
- **Good:** height reads on screen. Aircraft and terrain separate in the picture.
- **Good:** one projection serves the shader, the overlays and picking, so the
  three cannot disagree.
- **Good:** the limits are argued in one file, and every module reads them from there.
- **Cost:** picking is nearest-along-the-view-axis, not the old highest-Z rule.
  The ground under a click is found by marching along the ray in 8-unit steps
  and bisecting the first crossing (`rayTerrain`). Tests pin that the first
  crossing is found on ridges 45 units wide and on the coast, and that the
  surface stays inside `GROUND_MIN`..`GROUND_MAX` for Iron Valley and for seeded
  maps. A new layout must keep that height band.
- **Cost:** the near and far planes are limited by depth precision. The argument
  for NEAR = 40 is in `cameraLimits.ts`; it has not been measured on hardware.
- **Rules out:** a camera whose bounds depend on the window size, and a second
  projection for overlays or picking.
- **Future, owner decision P5 (WebGPU only):** WebGPU uses clip depth 0..1, not
  WebGL's -1..1. This changes `viewProjection` and `frustumPlanes`, and the test
  that checks the near plane. Projection, picking and the detail scale use
  view-axis distance and need no change.
- **Future, reversed-Z depth (WP-063):** could allow a nearer near plane and a
  flatter pitch. Low priority under P6.
- **Limit:** the bounds are module constants until world size becomes data
  (WP-020). Then they become a function of the layout.
- **Open detail, not decided here:** the opening angle is north-up at 55°. The
  owner may ask for a classic isometric opening (turned 45°, lower tilt). That
  is a change to the default pose, not to this decision.
