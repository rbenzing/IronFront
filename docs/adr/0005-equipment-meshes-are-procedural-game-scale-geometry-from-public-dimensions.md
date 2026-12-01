# ADR-0005: Equipment meshes are procedural, game-scale geometry proportioned from public dimensions

- **Status:** Accepted
- **Date:** 2026-11-30 (recorded retroactively)
- **Build:** proportions from 1.2.0; procedural meshes from 1.6.0 completion passes 3–4

## Context

Units need to be recognisable — an Abrams should not look like a Bradley, an
F-16 not like an A-10 — but the project has no artists, no asset pipeline and
no licensed models. Using real CAD or photogrammetry would raise licensing and
accuracy questions and contradict the project's originality. At the same time,
real sizes span two orders of magnitude (a 25 m patrol boat to a 333 m carrier),
so true scale on one battlefield would make ships enormous or tanks invisible.

The first approach (0.9.0) was hand-drawn Canvas 2D silhouettes. Build 1.2.0
started proportioning them by each reference platform's published length-to-beam
ratio. When the renderer moved to WebGL (see
[ADR-0004](0004-the-battlefield-renders-only-in-native-webgl2.md)), the meshes
had to become 3D.

## Decision

Every catalog kind has an original, procedurally generated triangle mesh built
in code (`src/ui/EquipmentMeshes.ts`) from prisms, boxes and cylinders. Footprint
size comes from `footprint()` in `src/game/geometry.ts`: the reference length
times a per-domain legibility scale (3.1 for ground, 2.1 for air, 0.32 for sea,
clamped to 16–95 world units), with width set by the published length-to-beam
ratio (flight-deck width for the carrier). Kinds without a reference profile use
fixed generic footprints.

The same footprint drives collision, line-of-sight eye height and the mesh, so
what you see is what the simulation collides.

## Consequences

- No external assets, licences or loaders; every model is original and
  reviewable as code.
- Relative proportions within a domain are defensible; the inspector still shows
  true dimensions as the authoritative reference.
- Meshes are stylised approximations, not CAD — the docs and code say so.
- Each domain has its own scale, so a ship and a tank side by side are not to
  scale with each other. This is deliberate.
- Adding a unit means writing its geometry by hand in `EquipmentMeshes.ts`.
