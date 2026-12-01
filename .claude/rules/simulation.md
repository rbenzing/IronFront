---
paths:
  - "src/game/**"
---

# Simulation rules (`src/game/`)

- No import from `src/ui/`, React, the DOM or WebGL (ADR-0001). The one known
  exception is the test `modelScale.test.ts`.
- Other `game/` modules import only **types** from `engine.ts`; `engine.ts`
  imports values from them. Do not create runtime import cycles.
- Terrain and weather are pure functions of position, layout and simulation
  time — never store them in a save (ADR-0003, ADR-0020).
- Changing what `serialize()` writes means bumping the schema version and
  making `restore()` accept every earlier version (ADR-0010). Add a migration
  test.
- No wall-clock time in the simulation. Anything random must be reproducible
  from saved state.
- Test by driving a real `GameEngine`: construct it, `spawn(...)` what the
  scenario needs, call `step()` with a fixed `dt` of 50 ms, assert on state.
  Do not mock the engine. Cover the failure path, not only the happy path.
- Gameplay numbers are disclosed abstractions (ADR-0002). If you change one,
  the design page that quotes it changes in the same package.
- `step()` runs every frame for every actor: no per-frame allocation in loops
  you add, and no new O(n²) scans without a measurement.
