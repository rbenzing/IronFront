# Testing strategy

## What is tested, and how

All automated tests are [Vitest](https://vitest.dev/) unit and integration
tests in Node, run with `npm test` (`vitest run`). They sit beside the code they
cover as `*.test.ts`. There is no browser, GPU or end-to-end test harness. See
[ADR-0011](../adr/0011-vitest-unit-tests-cover-the-simulation-and-pure-render-maths.md).

The suite tests two kinds of thing:

1. **Simulation behaviour**, by constructing a real `GameEngine`, arranging
   actors, calling `step()` and asserting on state. This is possible because the
   simulation has no React, DOM or WebGL dependency
   ([ADR-0001](../adr/0001-simulation-is-plain-typescript-independent-of-react-and-rendering.md)).
2. **Pure renderer maths**, by calling the functions that the renderer and
   picking share: camera projection and its inverse, mesh part generation,
   component omission, picking, lighting, the shadow matrix, particles,
   suspension and running gear. Shader code and GPU output are not tested.

## Coverage map

| Area | Test file | What it pins down |
| ---- | --------- | ----------------- |
| Combined-arms operations | `src/game/operations.test.ts` | embark/disembark; aircraft state and transport manifests in saves; ground A* waypoints and water-only naval orders; engineer capture and depot repair; drag selection and formation destinations; fog of war and radar; weapon effectiveness by target class; ore mining, refinery delivery, brownout; save migration |
| Construction | `src/game/placement.test.ts` | line laying (prepaid first segment, skipped obstructions, unfunded remainder), single placement, refunds, invalid-site messages, area selection |
| Combat | `src/game/combat.test.ts` | ammunition profiles, impact zones, penetration, subsystem damage by aspect, guided projectile flight, rear hit damaging the engine in a live engine |
| Production | `src/game/production.test.ts` | orders refused with "Requires …" when the producing building is missing (no credits taken); queue head cancelled and refunded when its producer is lost, including during a brownout; "ready for deployment" only when a unit spawns; sandbox ordering unchanged; corrupt queue entries dropped on load |
| Determinism | `src/game/determinism.test.ts` | same seed and same calls give identical saves at every checkpoint; different seeds give different game state; a save with a projectile in flight, restored into another seed, continues as the uninterrupted run; medic healing and battles draw only from the stream, and `Math.random` is never called; schema 11 → 12 migration; schema 10 saves without an explored grid; `step()` defaults to `SIM_STEP_MS` |
| Random stream | `src/game/random.test.ts` | reference sequences for seeds 0 and 1; default seed is 1; state stays an unsigned 32-bit integer and values stay in [0, 1) |
| Regressions | `src/game/completion.test.ts` | enemy construction funds reserved and persisted; victory recorded once and next battle allowed; passengers removed with a destroyed carrier |
| Careers | `src/game/career.test.ts` | full rank ladder, attribute growth, medals |
| Physics | `src/game/physics.test.ts` | mobility envelopes, acceleration and turn limit |
| Terrain | `src/game/terrain.test.ts` | terrain zones, chassis mud response, amphibious water access, slope cost, aircraft independence |
| Weather | `src/game/weather.test.ts` | wet-ground mobility by chassis and surface; weather follows the persisted simulation clock |
| Geometry | `src/game/geometry.test.ts` | relative dimensions, overlap, ridge line of sight, aircraft ride |
| Formations | `src/game/formation.test.ts` | distinct reachable endpoints, unreachable slots, group pacing, congestion slowing |
| Logistics | `src/game/logistics.test.ts` | finite stores, hostile exclusion, subsystem restoration, stores persisted |
| Platform data | `src/game/platforms.test.ts` | reference profiles present and distinct; generic units not given false profiles; mission compatibility (F-16, A-10, Virginia, Apache) |
| Model scale | `src/game/modelScale.test.ts` | Abrams length-to-beam ratio; carrier flight-deck width; generic fallback |
| Pathfinding heap | `src/game/priorityQueue.test.ts` | stable ordering under ties; `minBy` |
| Camera | `src/ui/Camera.test.ts` | projection round trips at several rotations and zooms; screen-space pan; zoom about cursor; clamping; view-fit zoom-out limit and centring |
| Fog memory | `src/game/fog.test.ts` | explored cells revealed at start, kept after units leave, hostiles still hidden, off-map positions |
| Sandbox and terrain layouts | `src/game/sandbox.test.ts` | Iron Valley matches the original formulas; seeded layouts are reproducible; sandbox is empty, free, unlocked, repeat-placing, terrain-valid, hostile-capable and never ends |
| Onboarding | `src/ui/guide.test.ts` | mission-guide steps complete from progress flags and engine state |
| Persistence | `src/ui/storage.test.ts` | save/load round trip with metadata, missing vs corrupt saves, storage failure, explored grid persisted, options validation |
| Meshes | `src/ui/EquipmentParts.test.ts`, `src/ui/MeshPicking.test.ts`, `src/ui/MeshLOD.test.ts` | immutable local geometry across animation states for every kind; finite triangles for every kind; picking a rotated aircraft; detail reuse and selected-actor detail |
| Visual systems | `src/ui/Lighting.test.ts`, `src/ui/Shadow.test.ts`, `src/ui/Particles.test.ts`, `src/ui/Environment.test.ts`, `src/ui/Suspension.test.ts`, `src/ui/RunningGear.test.ts` | normalized light, repeating cycle, shadow bounds and depth order, one burst per impact, particle capacity and visibility, deterministic vegetation, bounded weather and suspension, wheel rotation without drift |

The current count and the date it was taken live in the [roadmap](../roadmap.md),
so this page does not go stale.

## What is not tested

- Anything that needs a browser: WebGL 2 context creation, shader compilation,
  what the battlefield looks like, frame rate.
- React components (`App.tsx`, `World.tsx`) and pointer/keyboard handling.
- Long battles: balance, AI behaviour over time, performance at scale.
- The live game loop: `App.tsx` still passes the browser's variable frame time
  to `step()`, so no test covers a live session, and live sessions cannot be
  replayed yet ([roadmap](../roadmap.md)).
- Reproducibility across browsers or JavaScript engines. The determinism tests
  run in one Node engine; see the [overview](overview.md#determinism-honestly) and
  [ADR-0021](../adr/0021-the-simulation-advances-in-fixed-50-ms-steps-with-a-saved-seeded-random-stream.md).

## Writing a new test

- Prefer driving a real `GameEngine` over mocking, as the existing tests do:
  construct one (it starts with both bases), find or `spawn(...)` the actors the
  scenario needs, then call `step()` repeatedly. With no argument it advances by
  the fixed 50 ms step (`SIM_STEP_MS`).
- Where a behaviour depends on randomness, pass `{seed}` to the constructor and
  assert exact results. The simulation draws only from its seeded stream
  (`src/game/random.ts`); `Math.random` is not used there. Lint bans
  `Math.random`, `Date`, `performance` and `crypto` under `src/game/`, so
  wall-clock time and unseeded randomness cannot enter a test through the
  simulation. A change that adds a random draw or new saved state extends
  `determinism.test.ts`.
- For renderer maths, test the shared function that both drawing and picking
  call, so the two cannot drift apart.

## Quality gates

Before finishing a change, run:

```bash
npm run check     # lint, Vitest suite, strict type check, production build
```

`npm run check` is `npm run lint && npm test && npm run build`. Lint is
`eslint . --max-warnings 0` with the configuration in `eslint.config.js`; it includes the
[ADR-0001](../adr/0001-simulation-is-plain-typescript-independent-of-react-and-rendering.md)
import rule for `src/game/`. The React Compiler purity rules are not yet enabled
([roadmap](../roadmap.md)).
