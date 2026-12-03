# Roadmap

Where IRONFRONT stands, what is known to be wrong, and what is still to do. This
is the only document that carries status. Delivered work is in the
[changelog](history/CHANGELOG.md); how the game behaves today is in
[game design](game-design/README.md).

IRONFRONT is an actively developed prototype, not a finished RTS. Aircraft,
cargo, mining and power-grid rules are foundational implementations that still
need extensive playtesting.

## GA target

Stated by the project owner on 2026-12-01. This is the destination the
outstanding work below is ordered toward; none of it describes the game today.

> Production quality comparable to *Bellwright*, with modern (2020+) warfare
> vehicles, ships and aircraft, on large landscape maps where even cities can be
> built with roads, and where the player builds bases to fight a computer
> opponent.

*Bellwright* is named only as a quality bar. IRONFRONT stays an original game.

The owner settled three questions about this target on 2026-12-01:

- **Presentation** moves to a full 3D engine written by hand in this
  repository. It stays on native WebGL 2 with no rendering library.
- **Art** comes from free models with a licence that permits their use, and
  from models that agents build from reference images and existing models.
- **Cities** are generated into the landscape, not built by the player. Units
  can move through them and their buildings can be destroyed.

| GA needs | Today | Distance |
|---|---|---|
| A large landscape map | One 1240 × 900 map; the world size is a constant shared by camera, terrain and renderer; perspective orbit camera | World size as data, terrain and rendering in chunks, a spatial index, pathfinding that scales, fog at scale |
| A computer opponent worth fighting | A fixed build order that sends vehicles at the HQ | A strategic economy, a tactical planner, difficulty levels |
| Cities and roads | Roads, walls and conduits as line infrastructure; no civilian structures. A city generator exists (`src/game/city.ts`) but the game does not use it yet | A road network the simulation routes on; seeded generation of cities into the landscape; destructible city buildings |
| A modern 2020+ roster | 48 types, many modelled on named platforms; carrier and submarine roles incomplete | Roster audit by era; the missing roles |
| Visual quality of a current 3D title | Procedural geometry ([ADR-0005](adr/0005-equipment-meshes-are-procedural-game-scale-geometry-from-public-dimensions.md)) in a hand-written WebGL 2 renderer ([ADR-0004](adr/0004-the-battlefield-renders-only-in-native-webgl2.md)). The asset pipeline (GLB parser, manifest, gate, budgets) is built; no model is drawn in the game yet | The largest gap: the rest of the 3D engine (camera, terrain, model loading into the renderer, materials, lighting) and the licence-cleared models that will fill it |
| Release-grade stability | A prototype: the live loop runs a fixed-step, seeded simulation that is reproducible on one build and one JavaScript engine; a long-battle harness, an engine benchmark and performance budgets exist; the 200-unit step budget is not met; browser checks are ad hoc; no CI | The engineering items below |

Multiplayer is not part of this target; the opponent is the computer.

The milestone order and the questions that still need the owner's decision are kept in
[orchestration/backlog.md](../orchestration/backlog.md).

## Status — 2026-12-03

| Check | Result |
|---|---|
| `npm run check` (2026-12-03) | exits 0. Runs `npm run lint`, `npm test`, `npm run test:long`, the strict type check and the production bundle |
| `npm test` (Vitest 3, fast suite) | **1,177 tests in 62 files, all passing**, about 8–11 s depending on machine load. Excludes the long suite (`*.long.test.*`). Includes the asset gate, which `npm run check` runs through `tools/assets/manifest.test.mjs` |
| `npm run test:long` (long suite: the long-battle harness `src/game/longBattle.test.ts` plus the exhaustive arrival, economy and parser-fuzz proofs in `*.long.test.*`) | **96 tests in 6 files, all passing**, about 70 s |
| `npm run bench` (engine step benchmark, not part of the gate) | runs, about 70 s. Measurements are in the [performance log](../orchestration/performance.md) |
| Strict type check (`tsc -b`) | passes |
| Production bundle (`vite build`) | builds |
| Lint (`npm run lint`, ESLint 9 flat config) | passes, 0 problems. Enforces JS and TypeScript recommended rules, the two classic react-hooks rules, and the [ADR-0001](adr/0001-simulation-is-plain-typescript-independent-of-react-and-rendering.md) import boundary for `src/game/` (one exempt test file). The React Compiler purity rules are not adopted. |
| Browser / GPU play-test | Playwright against the dev server, 2026-12-03 (perspective camera): sandbox with spawned fighter, bomber, helicopter and tank — box select and click pick match the drawn units at the opening pose and at distance 200 / pitch 35° (aircraft at several headings), Page Up / Page Down tilt, wheel zoom toward the cursor, middle-drag pan keeps the grabbed ground, Home resets; no console errors. Earlier, 2026-12-01: new campaign starts, WebGL 2 battlefield draws, Ctrl+S saves, wheel zoom and arrow-key pan work, no console errors. No long play-test. Earlier interface checks at 1280×1024 and 1920×1080 are in [UI verification](ui/README.md#verification). On 2026-12-01 the fixed-step loop was checked in a real browser on a 120 Hz display: drawn positions changed on every frame while the engine moved on 32 of 180 of them, pause froze the picture and resume carried it on with no backward jump, and a save wrote schema 12 with load restoring the same seed, clock and unit count. |
| Git remote | `origin` on GitHub; the working branch is pushed there |
| Licence | GNU General Public License, version 3 ([LICENSE](../LICENSE)) |
| CI, releases | none |

Most build notes in the changelog say the official test run and production build
could not be performed at the time. As of this date all of the above run locally.

## Known issues

Found in the code while writing these docs. Each is current behaviour, not a
plan.

| Issue | Where |
|---|---|
| **The enemy builds an army too slowly to threaten.** Its economy now works (it owns a refinery and harvester by about 42 simulated seconds and earns roughly 200 credits per 35 s), but its build order buys a repair depot, supply truck and recovery vehicle before any combat unit, so its first new fighting vehicle is queued about 7.6 minutes in. With the player's units no longer jammed, the player's army now destroys the enemy's tank and factory early in long battles (seed 1: tank dead by step 2,250, factory gone by step 2,500), and the enemy ends those battles with 0 or 1 units. If it loses its harvester while holding 620–849 credits it spends them on one Stryker and never rebuilds income. A planner worth fighting is outstanding work, not a small fix. | `engine.ts` `planEnemy` |
| **Blocked units can loop or clip structures.** A harvester enclosed by idle units gives up its order, re-issues it, and gives up again, with no message. A straight path leg can graze a structure's exclusion circle, because the path search tests cell centres only; back-off gets the unit out of that contact. | `engine.ts` `refused`, `findPath` |
| **Ships overshoot near the shore.** A ship ordered at full speed to a point close to the shore overshoots, is re-planned, and stops at a path-grid node instead of the exact point. | `engine.ts` movement, `findPath` |
| **Re-pathing performance cliff.** When units jam, blocked-unit re-pathing (dynamic A*, whose per-cell blocked test scans all actors) makes 1,000 steps cost about 37 s, against about 0.5 s without the jam, at roughly 29 actors on seed 7 of the long-battle harness. | `engine.ts` `findPath` and the blocked-cell test |
| **A save taken while a structure is awaiting placement loses its credits. Reproduced.** `buy('power')` leaves 2,850 credits and a pending placement; after save and restore the placement is gone and the credits are not refunded. | `engine.ts` `serialize`, `restore`, placement |
| **Pontoon bridges do nothing.** They can be built, but ground units still cannot enter water. Engineers are described as repairing bridges; that does not exist either. | `engine.ts` `cellBlocked`, catalog |
| **Landing craft unload onto water.** There are no beaching rules; passengers appear beside the craft wherever it is. | `engine.ts` `unloadSelected` |
| **Ships can never reach the shoreline.** Naval traction defines a shoreline value, but ships are hard-blocked north of `y = 710`, below the shore band. | `engine.ts`, `terrain.ts` |
| **Carrier and submarine flavour text over-promises.** The carrier has no air operations; the submarine has no stealth. | catalog |
| **Single shared production queue.** The build menu is split by domain, but one queue serves all four, so a slow ship blocks infantry. | `engine.ts` `step` |
| **Engineers can capture the enemy HQ**, which wins the battle instantly. Intentional or not is undecided. | `engine.ts` `step` |
| **Career fields never updated:** `deployments` is always 1, `assists` always 0. Discipline is awarded to blue units only. | `progression.ts`, `engine.ts` |
| **Fog and explored-ground marking ignore line of sight**, so the screen can look clearer than detection near ridges. | `engine.ts`, `MeshWorld.ts` |
| **Unused paths:** the harvester's weapon profile is never fired (catalog range 0), yet the unit card shows it through `weaponProfile`; `reverseRatio` is defined but units never reverse; `platformModelScale` is referenced only by `modelScale.test.ts`. | `combat.ts`, `UnitCard.tsx`, `physics.ts`, `PlatformModels.ts` |
| **The enemy build queue can stall.** `advanceEnemyQueue` returns without removing the job when `enemySite` finds no free site. Found by reading the code; not reproduced. | `engine.ts` `advanceEnemyQueue` |
| **One message slot.** The engine holds a single `message`, so a production notice can be overwritten by combat messages in the same step. | `engine.ts` `message` |
| **Build cards stay enabled without their producer.** A card is locked only for prerequisites and credits, so clicking one when its producing building is missing yields the "Requires …" message instead of being disabled. | `App.tsx` build grid |
| **Vulnerable development toolchain.** `npm audit` reports 3 advisories (1 moderate, 2 critical) in `@vitest/mocker` and `tinypool`, part of the Vitest 3 toolchain. Fixing needs a Vitest major upgrade. Development only; not shipped. | `package.json` |

## Outstanding work

Carried forward from the "remaining work" and "remain outstanding" notes across
the build history, grouped by area. Not prioritised or scheduled.

### Simulation

- Continuous unit collision avoidance (today: overlap blocking, back-off and
  replanning after ~1.2 s, and a give-up after four such windows), and a convoy / traffic reservation solver beyond formation
  pacing.
- Formation refinement; rigid formation control.
- Full amphibious terrain transitions; landing-craft beaching rules.
- Naval production placement and shipyard launch lanes.
- Richer per-platform ammunition loadout variants.
- More complete armor geometry and crew/subsystem modelling: per-surface armor
  from defensible public sources, projectile impact angle, ammunition-specific
  penetration.
- Functional road-based supply and logistics networks; sustained logistics
  routing; recovery towing.
- A geographically distributed power network (today: all-or-nothing grid).
- A dimmed fog layer for explored-but-unobserved ground (explored-ground memory
  exists, but explored ground currently looks the same as observed ground).
- Faction asymmetry.
- A strategic AI economy and tactical planner (today: a fixed build-order
  planner that sends vehicles at the HQ).
- A campaign mission framework.
- Replay recording and multiplayer synchronisation. The engine is deterministic
  under the fixed step, and the live loop runs it with a seed per campaign
  ([ADR-0021](adr/0021-the-simulation-advances-in-fixed-50-ms-steps-with-a-saved-seeded-random-stream.md)).
  No replay recorder exists: no command log is written, so no session can be
  replayed from the game yet.
- Simulation step cost. The 200-unit step budget is not met, and visibility and
  pathfinding are the largest costs. The measurements and budgets are in the
  [performance log](../orchestration/performance.md).
- Persistent soil moisture; vegetation as physical obstacles.
- Balancing.

### Rendering and presentation

The 3D engine is decided in [ADR-0023](adr/0023-the-renderer-is-a-hand-written-3d-engine-a-pure-frame-plan-executed-by-a-thin-webgl2-layer.md)
and the models in [ADR-0024](adr/0024-models-are-gltf-2-0-binaries-from-licence-cleared-sources-or-project-scripts-each-listed-in-a-checked-manifest.md),
toward the [GA target](#ga-target). Three steps are built: the projection is one
matrix, shared by the shader, the screen projection and picking; each frame is
planned as pure data with draw, triangle and instance counts, then run by a thin
WebGL 2 layer; and the battlefield is seen through a perspective orbit camera
([ADR-0025](adr/0025-the-battlefield-is-viewed-through-a-perspective-orbit-camera.md)),
with selection, placement and the marquee on the ground the player sees. The asset
pipeline is also built, ahead of model loading: the GLB parser, the manifest and its
gate, and the budgets ([how to add a model](architecture/assets.md)).
Nothing reads those models for drawing yet. The rest of the engine work, in order,
none of it built:

1. Terrain is a sampled height grid, drawn in chunks with culling, with materials blended from a per-map weight texture.
2. Binary glTF models are loaded into the renderer from the manifest. The parser, manifest, gate and budgets are built; the loading is not. It is the next step in order.
3. Loaded models with named parts, picked by ray; one tank comes first, and the other kinds keep their procedural geometry.
4. Textured materials, tone mapping and water.
5. Cascaded shadows fitted to the camera, replacing the single map. Its record will supersede [ADR-0013](adr/0013-shadows-use-a-depth-texture-shadow-map.md).
6. Fog as a texture, one texel per fog cell, sampled by the shaders.
7. Billboard particles, decals, and wreck and rubble variants of destroyed equipment.
8. Vegetation and city buildings placed as props by chunk, with buildings in intact, damaged and destroyed states.
9. Skinned infantry.
10. The roster converted domain by domain. Each procedural kind is deleted when its model replaces it, and [ADR-0005](adr/0005-equipment-meshes-are-procedural-game-scale-geometry-from-public-dimensions.md) is superseded when the first loaded model ships.

Also outstanding:

- Batching by primitive and material. A full roster in view (48 kinds for both teams, selected) plans 1,541 draw calls against the 600 budget, so roster-sized and city scenes need it.
- Construction animations.
- Continuous track belts and chassis roll; sprung-mass suspension physics.
- Decimated mesh LOD (today: component omission only).
- Per-particle opacity and depth-sorted transparency.
- Draw-call and GPU benchmarking; browser and GPU validation generally.
- Accessibility options.
- UI work is tracked by its owner in the [UI documentation](ui/README.md).

### Engineering

- Gameplay balance and enemy behaviour over time. The long-battle harness checks
  invariants and liveness; it does not judge balance.
- A browser smoke test that at least creates the WebGL 2 context and draws a
  frame.
- CI.
- Adopting the React Compiler purity rules of `eslint-plugin-react-hooks` (not yet enabled: about 45 findings, mostly ref access during render in `App.tsx` and `World.tsx`).
- Upgrading Vitest to a major version that clears the `npm audit` advisories listed under known issues.
- Continue splitting `engine.ts` (economy, AI, pathfinding, campaign and
  persistence still live in it).

## Ideas — not committed

Raised in build notes as possible next steps, never scheduled:

- Reverse driving using each chassis's defined reverse ratio.
- Sensor limits and maintenance drawn from platform profiles.
- Resource deposits that regenerate (today they are finite).
