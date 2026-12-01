# ADR-0013: Shadows use a single depth-texture shadow map over the whole battlefield

- **Status:** Accepted
- **Date:** 2026-11-30 (recorded retroactively)
- **Build:** 1.6.0 completion pass 9 (replacing contact shadows from passes 5 and 8)

## Context

Earlier shadows were approximations: layered 2.5D shadows in the Canvas era,
then terrain-conforming elliptical "contact shadows" in pass 5 whose offset
followed the light direction from pass 8. They could not shade one object onto
another or onto sloping terrain correctly, and they had to be generated as
extra geometry for every actor.

## Decision

A depth-only pass renders terrain and all equipment (including instanced
meshes) from the sun's direction into a **2048 × 2048** `DEPTH_COMPONENT24`
texture. The main lighting shader samples it through a `sampler2DShadow` for a
filtered lookup. The light-space matrix (`shadowMatrix` in `Shadow.ts`) is an
orthographic projection centred on the map that encloses the whole battlefield;
the sun direction comes from the render-only cycle in `Lighting.ts`. Shadow
resources are explicitly deleted on dispose.

## Consequences

- Correct shadows between objects and on terrain, using the same instanced
  geometry as the main pass.
- One fixed-resolution map spread over 1240 × 900 units: shadow detail does not
  improve when zoomed in. Cascaded or camera-fitted maps would be the next step.
- An extra geometry pass every frame; its GPU cost has not been measured.
- Tests cover only the matrix (map enclosed, depth ordered toward the light),
  not the rendered result.
