# ADR-0004: The battlefield renders only in native WebGL 2, with no Canvas 2D fallback

- **Status:** Accepted
- **Date:** 2026-11-30 (recorded retroactively)
- **Build:** 1.6.0 completion pass 6 (preview introduced in 1.4.0)

## Context

Until Build 1.4.0 the battlefield was drawn with the HTML5 Canvas 2D API:
top-down vector silhouettes, layered 2.5D-style shadows, and HUD elements such
as health bars, route lines and cargo labels. Canvas 2D has no depth buffer, no
real lighting, and redraws every shape on the CPU each frame — limits that got
in the way of the elevation, slope and 3D equipment work under way.

Build 1.4.0 added an experimental WebGL "3D preview" beside the Canvas view, with
a toggle. For several builds both renderers existed, and every visual feature
(camera pan, zoom and rotation, picking, projectiles) had to be built twice and
kept consistent. Through 1.6.0 completion pass 5 the WebGL path gained procedural
meshes for all catalog entries, mesh picking, caching and contact shadows, and
the Canvas view became the one holding progress back.

## Decision

The battlefield is a single interactive `<canvas>` rendered with a native
WebGL 2 context (`canvas.getContext('webgl2')`) and hand-written GLSL ES 3.00
shaders. There is no Canvas 2D renderer and no toggle. If WebGL 2 is
unavailable, initialisation fails and the UI shows an explicit error
("3D renderer unavailable … Enable WebGL 2 and reload") rather than degrading.
No rendering library is used.

## Consequences

- One renderer to build, test and reason about; instancing, shadow maps and
  depth-tested transparency became possible (see
  [ADR-0006](0006-static-equipment-geometry-is-gpu-instanced-per-kind-and-faction.md)
  and [ADR-0013](0013-shadows-use-a-depth-texture-shadow-map.md)).
- Browsers or devices without WebGL 2 cannot play at all.
- Health bars, route indicators and cargo labels from the Canvas view had to be
  rebuilt as WebGL overlays (done in completion pass 7).
- Writing raw WebGL means owning buffer management, shader compilation and
  resource disposal by hand, in `MeshWorld.ts`.
- `src/ui/PlatformModels.ts` still contains the old Canvas 2D silhouette painter;
  only its proportion helper is referenced, by a test.
