# ADR-0003: Terrain and weather are pure functions of position and simulation time, not saved state

- **Status:** Superseded by [ADR-0020](0020-sandbox-mode-with-seeded-terrain-layouts.md) for terrain; the weather decision stands
- **Date:** 2026-11-30 (recorded retroactively)
- **Build:** terrain in 1.2.0; weather moved into the simulation in 1.6.0 completion pass 15

## Context

Build 1.2.0 introduced terrain classes, an elevation field and slope. Movement,
A* path costs, line of sight and the renderer all need the same answer for
"what is the ground here?", and it must not drift between them. Storing a
terrain grid would mean serialising it in saves and keeping several consumers in
sync with one copy.

Weather arrived in completion pass 14 as a render-only cycle. In pass 15 it
began to affect mobility and detection, at which point renderer and simulation
had to agree on the weather at any moment, including after a save is loaded.

## Decision

Terrain (`terrain.ts`) and weather (`weather.ts`) are pure functions:

- `elevationAt(x, y)`, `terrainSlope(x, y)` and `terrainAt(x, y)` are closed
  formulas over world position — a fictional "Iron Valley" with no stored grid.
- `weatherAt(time)` derives rain and wind from the simulation clock (`tick`),
  which *is* saved, so weather resumes exactly where it was.

The simulation and the renderer call the same functions. Nothing about terrain
is serialised.

## Consequences

- Movement, routing, line of sight, the rendered terrain mesh, vegetation and
  camera ground-picking all agree by construction.
- Save schema 6 dropped any need to store the map; older saves needed no terrain
  migration.
- When the decision was taken there was exactly one map. Editable terrain,
  craters or persistent soil moisture would need stored state and a new
  decision. (On the day this record was written, `terrain.ts` was gaining
  parameterised layouts and seeded random terrain for a sandbox mode; if that
  changes this decision it should be recorded in a new ADR that supersedes this
  one.)
- These functions are deterministic, but the engine step that consumes them is
  not (see [ADR-0001](0001-simulation-is-plain-typescript-independent-of-react-and-rendering.md)).
