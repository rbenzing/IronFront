# Module map

Every source file, what it owns, and what it depends on. Sizes are small, so
each module is a single file. The [overview](overview.md) explains how they fit
together at run time.

## Simulation — `src/game/`

| Module | Owns | Depends on |
| ------ | ---- | ---------- |
| `engine.ts` | `GameEngine`: actors, the unit `catalog`, engagement rules (`canEngage`, `weaponMultiplier`), economy and power, build queue and placement, line laying, A* pathfinding, movement, vision and fog queries, harvesting, combat resolution, enemy planner, campaign progression, the seeded random-stream state, the fixed step (`SIM_STEP_MS`), save/restore | every other `game/` module, including `random.ts` |
| `combat.ts` | Weapon profiles, ammunition loadouts, armor ratings, impact zones, penetration, subsystem damage, projectile creation and flight | types from `engine.ts` |
| `physics.ts` | Mobility envelopes (acceleration, turn rate, reverse ratio) per chassis class; `integrateMotion` | types from `engine.ts` |
| `terrain.ts` | Terrain layouts (`IRON_VALLEY`, seeded `randomTerrain`) and the active layout (`setTerrain`); elevation field, slope, terrain classification, chassis traction | types from `engine.ts` |
| `weather.ts` | Rain/wind cycle from simulation time; wet-ground mobility; rain visibility factor | types only |
| `geometry.ts` | Game-scale footprints derived from platform dimensions, oriented-box overlap, terrain line of sight, ride factor | `platforms.ts`, `terrain.ts` |
| `formation.ts` | Group destination slots (`assignFormation`) and group pacing (`formationSpeedCaps`) | `geometry.ts` types |
| `logistics.ts` | Supply-truck and recovery-vehicle stores, service need and service transfer | types from `engine.ts` |
| `progression.ts` | Rank table, rank lookup, career record, medals | types from `engine.ts` |
| `platforms.ts` | Public-reference platform profiles (dimensions, mass, crew, propulsion, weapons, sources) | types from `engine.ts` |
| `priorityQueue.ts` | Stable binary min-heap for A*, and `minBy` for target selection | none |
| `random.ts` | Seeded random stream (mulberry32): `DEFAULT_SEED`, `nextRandomState`, `randomValue`. The stream's state is held and saved by `GameEngine` | none |
| `battleScript.ts` | The scripted blue player for the long-battle harness: a deterministic policy that uses only public engine methods and no randomness of its own | `engine.ts` (`catalog` and types). Imported only by `longBattle.test.ts` |
| `benchScenario.ts` | The two-army scenario on Iron Valley for the engine benchmark: builds it, respawns the dead between steps and counts mobile units | `engine.ts` (`GameEngine`, `catalog` and types). Imported only by `engine.bench.ts` |

`engine.ts` imports types *and* values from the others. The others import only
types from `engine.ts`, except the two harness helpers above, which import values
from it and are imported by no game module. `random.ts` imports nothing, so there
are no runtime import cycles.

## Presentation — `src/ui/`

| Module | Owns | Depends on |
| ------ | ---- | ---------- |
| `App.tsx` | The shell: title/game/menu screens, holds the current `GameEngine` and its presentation (new campaign, load, sandbox) and activates its terrain, runs the simulation loop through `advanceFrame` at the chosen game speed, keyboard shortcuts, HUD (resource bar, mission guide or sandbox card, build menu and info strip, production queue, inspector, tactical orders, outcome banner) | `World.tsx`, `Menu.tsx`, `UnitCard.tsx`, `guide.ts`, `storage.ts`, `presentation.ts`, `newGame.ts`, `game/engine.ts`, `game/terrain.ts` |
| `Menu.tsx` | Title screen and pause menu (one component, two modes), Options page, How to Play page and the controls table | `storage.ts` |
| `UnitCard.tsx` | Inspector card for one selected actor: health, career, platform reference data, live systems | `game/` read-only |
| `guide.ts` | Mission-guide steps derived from engine state plus UI progress flags | `game/engine.ts` |
| `storage.ts` | Campaign save slot with metadata, and validated player options, over an injectable `Storage` | `game/engine.ts` types |
| `World.tsx` | The battlefield `<canvas>`, the render loop, pointer/wheel/arrow-key input, selection marquee and placement preview (SVG overlay), camera buttons, the "WebGL 2 required" error. Draws and picks only through the `PresentedScene` | `presentation.ts`, `Camera.ts`, `game/engine.ts` and `game/combat.ts` types |
| `presentation.ts` | The presented scene of one game (ADR-0022): `advanceFrame` runs a frame's whole steps and captures every pose before each; `PresentedScene` owns the posed lists that the renderer draws and picking reads; the per-game presentation state (banked time and `alpha`) | `interpolation.ts`, `simPacing.ts`, `MeshWorld.ts`, `MeshPicking.ts`, `game/engine.ts` (`SIM_STEP_MS`, `GameEngine`), `game/combat.ts` types |
| `interpolation.ts` | `PosePresenter`: remembers each actor's and shot's pose before a step and presents plain posed copies at `alpha`; shortest-arc angles; snap distances (24 units for actors, 150 for shots) | `game/engine.ts` and `game/combat.ts` types |
| `simPacing.ts` | `pace`: banks `clamp(elapsed, 0, 50 ms) × game speed` and spends whole 50 ms steps; pure | `game/engine.ts` (`SIM_STEP_MS`) |
| `newGame.ts` | Draws the seed of a new campaign or sandbox (`freshSeed`), the only use of `Math.random` in `src/ui/` | `game/engine.ts` |
| `MeshWorld.ts` | The WebGL 2 renderer: shaders, static terrain and vegetation buffer, instanced equipment batches, dynamic geometry, fog cells, shadow map, particles, tactical overlays, GPU resource disposal | `MeshLOD` (and through it `EquipmentMeshes`), `Particles`, `Lighting`, `Shadow`, `Environment`, `Camera`, `game/` read-only |
| `Camera.ts` | Orthographic overhead camera: project (through the engine's one matrix), inverse-project to ground (elevation-aware), pan, zoom-about-cursor, clamping; world size 1240 × 900 | `render/math.ts`, `game/terrain.ts` |
| `EquipmentMeshes.ts` | Procedural triangle meshes for every catalog kind, split into parts with local transforms; per-kind/team geometry cache | `Suspension.ts`, `game/geometry.ts` |
| `MeshLOD.ts` | Screen-space component omission: drops parts smaller than ~1.5 px, keeps everything on selected actors | `EquipmentMeshes.ts` |
| `MeshPicking.ts` | CPU picking against the same visible parts the renderer draws, projected by the same matrix; highest surface wins, and the first-listed unit wins a tie | `MeshLOD.ts`, `EquipmentMeshes.ts`, `Camera.ts`, `render/math.ts` |
| `Particles.ts` | Bounded (4096) seeded particle system: smoke, fire, dust, flash, debris; visual only | `Environment.ts`, `Camera.ts` |
| `Lighting.ts` | Render-only sun cycle (240 s) | none |
| `Shadow.ts` | Orthographic light-space matrix enclosing the map | none |
| `Environment.ts` | Deterministic decorative vegetation; re-exports `weatherAt` | `game/terrain.ts`, `game/weather.ts` |
| `Suspension.ts` | Visual running-gear travel from terrain height plus speed vibration | `Camera.ts` |
| `PlatformModels.ts` | `platformModelScale`: dimension-derived model proportions, used by the test `game/modelScale.test.ts` | `game/platforms.ts` |

How these pieces behave for the player is described in the
[UI design](../ui/README.md).

## 3D engine — `src/render/`

The engine of [ADR-0023](../adr/0023-the-renderer-is-a-hand-written-3d-engine-a-pure-frame-plan-executed-by-a-thin-webgl2-layer.md), built in steps. It reads `src/game/`, is used by `src/ui/`, and imports neither `src/ui/` nor React (lint enforces both).

| Module | Responsibility | Depends on |
|---|---|---|
| `math.ts` | `viewProjection`: the one view-projection matrix (today the oblique orthographic projection) used by the vertex shader, `projectPoint` and picking; `transformPoint` | — |

## Tests

Tests sit beside the code as `*.test.ts`. See the
[testing strategy](testing.md).

## Build and tooling

| File | Purpose |
| ---- | ------- |
| `package.json` | Scripts `dev`, `build` (`tsc -b && vite build`), `preview`, `test` (`vitest run`, excluding `longBattle.test.ts`), `test:long` (`vitest run src/game/longBattle.test.ts`), `bench` (`vitest bench --run`), `lint` (`eslint . --max-warnings 0`), `check` (lint, test, test:long, build); React 19, Vite 6, Vitest 3, ESLint 9, TypeScript 5.8 |
| `eslint.config.js` | ESLint 9 flat config: JS and TypeScript recommended rules, two react-hooks rules, and the ADR-0001 import boundary for `src/game/` (one exempt test file) |
| `vite.config.ts` | Vite with the React plugin; no other configuration |
| `tsconfig.json` | Strict TypeScript, ES2022, bundler resolution, `noEmit` |
| `index.html` | Page shell with `#root` |
| `src/style.css` | All styling for the shell |

There is no CI and no git remote in this working copy. Lint status is in the
[roadmap](../roadmap.md).
