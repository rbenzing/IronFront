---
paths:
  - "src/game/**"
---

# Simulation rules (`src/game/`)

- No import from `src/ui/`, React, the DOM or WebGL (ADR-0001). The one known
  exception is the test `modelScale.test.ts`.
- Modules that `engine.ts` imports take only **types** from it; `engine.ts`
  imports values from them. Do not create runtime import cycles. Test-support
  modules that the engine never imports (`benchScenario.ts`, `battleScript.ts`)
  may import its values.
- Terrain and weather are pure functions of position, layout and simulation
  time — never store them in a save (ADR-0003, ADR-0020).
- Changing what `serialize()` writes means bumping the schema version and
  making `restore()` accept every earlier version (ADR-0010). Add a migration
  test.
- The engine is deterministic under its fixed step (ADR-0021): the same seed
  and the same ordered calls give an identical `serialize()`, and
  save → restore → continue equals an uninterrupted run. Keep it so:
  - No wall-clock time and no `Math.random`, `Date`, `performance` or `crypto`
    (lint enforces this). Draw randomness from the engine's seeded stream in
    `engine.ts` and pass the value in.
  - Any new state that affects the simulation is written by `serialize()` and
    read by `restore()`, or a restored game diverges.
  - `src/game/determinism.test.ts` is the regression net. A change that adds a
    random draw or new saved state extends it.
- Test by driving a real `GameEngine`: construct it (pass `{seed}` when the
  outcome depends on randomness), `spawn(...)` what the scenario needs, call
  `step()` — it defaults to the 50 ms step — and assert on state. Do not mock
  the engine. Cover the failure path, not only the happy path.
- Gameplay numbers are disclosed abstractions (ADR-0002). If you change one,
  the design page that quotes it changes in the same package.
- `step()` runs every frame for every actor: no per-frame allocation in loops
  you add, and no new O(n²) scans without a measurement.
