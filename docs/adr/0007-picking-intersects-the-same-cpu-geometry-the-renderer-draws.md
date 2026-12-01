# ADR-0007: Selection picking intersects the same CPU geometry the renderer draws

- **Status:** Accepted
- **Date:** 2026-11-30 (recorded retroactively)
- **Build:** 1.6.0 completion pass 4, extended in passes 10, 11 and 13

## Context

Clicking a unit has to select the thing under the cursor. Early on, selection
used a ground-plane inverse transform and a distance radius around each actor.
With elevated terrain, tall structures and aircraft drawn above the ground, a
click often landed on the visible model but outside the radius, or selected
something behind it. Projecting unit centres (pass 1) was better but still
approximate.

## Decision

`pickMesh` in `src/ui/MeshPicking.ts` projects each candidate actor's visible
mesh parts with the same camera projection the renderer uses, tests the cursor
against every projected triangle with barycentric coordinates, and keeps the
hit with the highest world Z — matching the renderer's depth convention
(`depth = -worldZ / 200`). It uses `visibleParts` from `MeshLOD.ts`, so it sees
exactly the parts that were drawn, including suspension and running-gear
offsets. A hit selects by actor ID.

A click that hits no friendly mesh selects nothing (clearing the selection
unless Shift is held). The engine's older ground-radius `selectAt` still exists
but the canvas no longer calls it.

## Consequences

- What you see is what you click, at any zoom and rotation.
- Picking cost is linear in actors × triangles, on the CPU, per click. Fine for
  current battle sizes; untested at scale.
- Any change to mesh transforms must be made in the shared code path, or
  picking and drawing drift apart. Tests (`MeshPicking.test.ts`,
  `EquipmentParts.test.ts`) guard the shared geometry.
- GPU ID-buffer picking was not adopted; it would avoid the CPU cost but add a
  render pass.
