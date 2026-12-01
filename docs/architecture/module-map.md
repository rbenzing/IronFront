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

`engine.ts` imports types *and* values from the others; the others import only
types from `engine.ts`, and `random.ts` imports nothing, so there are no runtime
import cycles.

## Presentation — `src/ui/`

| Module | Owns | Depends on |
| ------ | ---- | ---------- |
| `App.tsx` | The shell: title/game/menu screens, holds the current `GameEngine` (new campaign, load, sandbox) and activates its terrain, runs the simulation loop at the chosen game speed, keyboard shortcuts, HUD (resource bar, mission guide or sandbox card, build menu and info strip, production queue, inspector, tactical orders, outcome banner) | `World.tsx`, `Menu.tsx`, `UnitCard.tsx`, `guide.ts`, `storage.ts`, `game/engine.ts`, `game/terrain.ts` |
| `Menu.tsx` | Title screen and pause menu (one component, two modes), Options page, How to Play page and the controls table | `storage.ts` |
| `UnitCard.tsx` | Inspector card for one selected actor: health, career, platform reference data, live systems | `game/` read-only |
| `guide.ts` | Mission-guide steps derived from engine state plus UI progress flags | `game/engine.ts` |
| `storage.ts` | Campaign save slot with metadata, and validated player options, over an injectable `Storage` | `game/engine.ts` types |
| `World.tsx` | The battlefield `<canvas>`, the render loop, pointer/wheel/arrow-key input, selection marquee and placement preview (SVG overlay), camera buttons, the "WebGL 2 required" error | `MeshWorld.ts`, `Camera.ts`, `MeshPicking.ts` |
| `MeshWorld.ts` | The WebGL 2 renderer: shaders, static terrain and vegetation buffer, instanced equipment batches, dynamic geometry, fog cells, shadow map, particles, tactical overlays, GPU resource disposal | `MeshLOD` (and through it `EquipmentMeshes`), `Particles`, `Lighting`, `Shadow`, `Environment`, `Camera`, `game/` read-only |
| `Camera.ts` | Orthographic overhead camera: project, inverse-project to ground (elevation-aware), pan, zoom-about-cursor, clamping; world size 1240 × 900 | `game/terrain.ts` |
| `EquipmentMeshes.ts` | Procedural triangle meshes for every catalog kind, split into parts with local transforms; per-kind/team geometry cache | `Suspension.ts`, `game/geometry.ts` |
| `MeshLOD.ts` | Screen-space component omission: drops parts smaller than ~1.5 px, keeps everything on selected actors | `EquipmentMeshes.ts` |
| `MeshPicking.ts` | CPU picking against the same visible parts the renderer draws; highest surface wins | `MeshLOD.ts`, `EquipmentMeshes.ts`, `Camera.ts` |
| `Particles.ts` | Bounded (4096) seeded particle system: smoke, fire, dust, flash, debris; visual only | `Environment.ts`, `Camera.ts` |
| `Lighting.ts` | Render-only sun cycle (240 s) | none |
| `Shadow.ts` | Orthographic light-space matrix enclosing the map | none |
| `Environment.ts` | Deterministic decorative vegetation; re-exports `weatherAt` | `game/terrain.ts`, `game/weather.ts` |
| `Suspension.ts` | Visual running-gear travel from terrain height plus speed vibration | `Camera.ts` |
| `PlatformModels.ts` | `platformModelScale`: dimension-derived model proportions, used by the test `game/modelScale.test.ts` | `game/platforms.ts` |

How these pieces behave for the player is described in the
[UI design](../ui/README.md).

## Tests

Tests sit beside the code as `*.test.ts`. See the
[testing strategy](testing.md).

## Build and tooling

| File | Purpose |
| ---- | ------- |
| `package.json` | Scripts `dev`, `build` (`tsc -b && vite build`), `preview`, `test` (`vitest run`), `lint` (`eslint .`), `check` (lint, test, build); React 19, Vite 6, Vitest 3, ESLint 9, TypeScript 5.8 |
| `eslint.config.js` | ESLint 9 flat config: JS and TypeScript recommended rules, two react-hooks rules, and the ADR-0001 import boundary for `src/game/` (one exempt test file) |
| `vite.config.ts` | Vite with the React plugin; no other configuration |
| `tsconfig.json` | Strict TypeScript, ES2022, bundler resolution, `noEmit` |
| `index.html` | Page shell with `#root` |
| `src/style.css` | All styling for the shell |

There is no CI and no git remote in this working copy. Lint status is in the
[roadmap](../roadmap.md).
