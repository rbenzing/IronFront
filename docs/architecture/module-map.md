# Module map

Every source file, what it owns, and what it depends on. Sizes are small, so
each module is a single file. The [overview](overview.md) explains how they fit
together at run time.

## Simulation — `src/game/`

| Module | Owns | Depends on |
| ------ | ---- | ---------- |
| `engine.ts` | `GameEngine`: actors, the unit `catalog`, engagement rules (`canEngage`, `weaponMultiplier`), economy and power, build queue and placement, line laying, A* pathfinding, movement, vision and fog queries, harvesting, combat resolution, enemy planner, campaign progression, the seeded random-stream state, the fixed step (`SIM_STEP_MS`), save/restore. The world's size and coast come from its terrain layout: `new GameEngine({sandboxSeed, size})` builds a Medium, Large or X-Large sandbox (the campaign is Iron Valley at Medium); bounds, coast offsets, order clamps, fog grid (`fog`), path grid, sandbox ore and vision follow the size | every other `game/` module, including `random.ts` |
| `combat.ts` | Weapon profiles, ammunition loadouts, armor ratings, impact zones, penetration, subsystem damage, projectile creation and flight | types from `engine.ts` |
| `physics.ts` | Mobility envelopes (acceleration, turn rate, reverse ratio) per chassis class; `integrateMotion` | types from `engine.ts` |
| `terrain.ts` | Terrain layouts (`IRON_VALLEY`, seeded `randomTerrain`) and the active layout (`setTerrain`); elevation field, slope, terrain classification, chassis traction; `groundHeight`, the drawn ground (land, and 0 from the active layout's water line south), which the camera and renderer read | types from `engine.ts` |
| `world.ts` | World size as data: `MapSize` (medium, large, xlarge) and `SIZE_SCALE`, Medium's size, the fog and path cells and the edge margin, `fogGrid` / `pathGrid` derived from a layout's size, and `sizedCoast` — the one place the coast rule for larger maps lives (owner question D13) | none |
| `city.ts` | City generator (not yet used by the game): `generateCities(seed, world)` turns a seed and injected terrain samplers into buildings on lots, streets on the path lattice, an occupancy grid of building ids and `buildingAt`; pure, own random stream, refuses parameters that cannot build; joins every city it can reach into one street network. Interface: [brief WP-043](../../orchestration/briefs/WP-043.md) | `terrain.ts` (type only), `random.ts` |
| `weather.ts` | Rain/wind cycle from simulation time; wet-ground mobility; rain visibility factor | types only |
| `geometry.ts` | Game-scale footprints derived from platform dimensions, oriented-box overlap (`overlaps`, and `overlapsAt` without allocating), terrain line of sight, ride factor | `platforms.ts`, `terrain.ts` |
| `blockers.ts` | `blockerIndex`: the moving units one route search must go around, bucketed by position so each path node tests only nearby units with the exact box test; same answers as testing every unit | `geometry.ts` |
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
| `World.tsx` | The battlefield `<canvas>`, the render loop, pointer/wheel/arrow-key input, selection marquee and placement preview (SVG overlay), camera buttons, the "WebGL 2 required" error. Draws and picks only through the `PresentedScene` | `presentation.ts`, `render/Camera.ts`, `game/engine.ts` and `game/combat.ts` types |
| `presentation.ts` | The presented scene of one game (ADR-0022): `advanceFrame` runs a frame's whole steps and captures every pose before each; `PresentedScene` owns the posed lists that the renderer draws and picking reads; the per-game presentation state (banked time and `alpha`) | `interpolation.ts`, `simPacing.ts`, `MeshWorld.ts`, `MeshPicking.ts`, `game/engine.ts` (`SIM_STEP_MS`, `GameEngine`), `game/combat.ts` types |
| `moveOrders.ts` | Move-order lines: `MoveOrders` records the player's orders as groups and turns them into fading lines each frame (one per group, 3 s, re-shown on re-selection); render-only, allocation-free per frame. `issueMove` in `presentation.ts` is the one way the shell issues a move | `game/engine.ts` (types), `render/plan.ts` (`MoveLine`) |
| `interpolation.ts` | `PosePresenter`: remembers each actor's and shot's pose before a step and presents plain posed copies at `alpha`; shortest-arc angles; snap distances (24 units for actors, 150 for shots) | `game/engine.ts` and `game/combat.ts` types |
| `simPacing.ts` | `pace`: banks `clamp(elapsed, 0, 50 ms) × game speed` and spends whole 50 ms steps; pure | `game/engine.ts` (`SIM_STEP_MS`) |
| `newGame.ts` | Draws the seed of a new campaign or sandbox (`freshSeed`), the only use of `Math.random` in `src/ui/` | `game/engine.ts` |
| `MeshWorld.ts` | The shell's side of the renderer. `meshRenderer(canvas, world)` is asynchronous: it awaits the backend's executor (`openGl` today), sizes the canvas to its displayed size, advances the particles, and builds the terrain once per renderer. Each `draw` calls `planFrame` and then the GL layer's `execute`; `dispose` releases the GL resources. It holds no drawing logic of its own | `Particles`, `render/plan.ts`, `render/gl.ts`, `render/Camera.ts` (`defaultCamera`), `game/` types |
| `openWhileMounted.ts` | Opens an asynchronous resource for a mounted component: if the component unmounts first, the resource is disposed exactly once and never used; a failure reaches the error state; a double mount leaves one live renderer. Pure, no React | none |
| `Particles.ts` | Bounded (4096) seeded particle system: smoke, fire, dust, flash, debris; visual only | `render/Environment.ts`, `render/Camera.ts`, `render/plan.ts` (`ParticleKind` type) |
| `MeshPicking.ts` | CPU picking against the same visible parts the renderer draws, projected by the same matrix; the nearest hit along the view axis wins, and the first-listed unit wins a tie | `render/MeshLOD.ts`, `render/EquipmentMeshes.ts`, `render/Camera.ts`, `render/math.ts` |
| `worldInput.ts` | Pointer and key maths for the battlefield: canvas pixel to ground (`groundAt`), the marquee point (the centroid of a unit's drawn vertices) and marquee containment, footprint outlines, line sites, and the camera key tables (`panKeys`, `orbitKeys`, `HOME_KEY`) | `render/Camera.ts`, `render/MeshLOD.ts`, `render/math.ts`, `render/plan.ts` |
| `PlatformModels.ts` | `platformModelScale`: dimension-derived model proportions, used by the test `game/modelScale.test.ts` | `game/platforms.ts` |

How these pieces behave for the player is described in the
[UI design](../ui/README.md).

## 3D engine — `src/render/`

The engine of [ADR-0023](../adr/0023-the-renderer-is-a-hand-written-3d-engine-a-pure-frame-plan-executed-by-a-thin-webgl2-layer.md), built in steps. It reads `src/game/`, is used by `src/ui/`, and imports neither `src/ui/` nor React (lint enforces both).

| Module | Responsibility | Depends on |
|---|---|---|
| `cameraLimits.ts` | The orbit camera's limits and projection constants (field of view, pitch and distance limits, near and far planes, default pose, terrain height band `GROUND_MIN`/`GROUND_MAX`): the only place they are written | — |
| `math.ts` | `viewProjection`: the one perspective view-projection matrix, from the camera pose, used by the vertex shader, `projectToScreen` and picking; `cameraBasis`; `frustumPlanes`; `transformPoint` | `cameraLimits.ts` |
| `plan.ts` | `planFrame`: a pure function from the presented scene and camera to the draw batches of every pass (shadow, colour, particles, rain, overlay), the reused instance and vertex data, and the `FrameStats` counters (draw calls, triangles, instances). `buildTerrainVertices` builds the static ground each time it is called. Overlay anchors use `anchorHeight` for the health bar. Touches no DOM and no WebGL | `game/` types and pure functions, `Camera.ts`, `cameraLimits.ts`, `Environment.ts`, `Lighting.ts`, `Shadow.ts`, `MeshLOD.ts`, `EquipmentMeshes.ts` (type), `math.ts` |
| `gl.ts` | `openGl(canvas, terrain)` acquires the WebGL 2 context (rejecting with "WebGL 2 is required…" if there is none) and `createGlRenderer(gl, terrain)` compiles the shaders, uploads the terrain, and returns a `FrameExecutor` (`execute(plan, width, height)`, `dispose()`). The only code that calls `gl` for the battlefield. It decides nothing about what is drawn | `plan.ts` (types and constants), `EquipmentMeshes.ts` (type) |
| `backend.ts` | `FrameExecutor`, the interface a GPU backend implements to execute a frame plan; WebGL 2 today, WebGPU from the migration (brief WP-058) | `plan.ts` (types) |
| `frameBudgets.ts` | `FRAME_BUDGET`: 600 draw calls and 1,500,000 triangles per frame over every pass; `frameBudgetViolations` lists each limit a `FrameStats` exceeds | `plan.ts` (type) |
| `Camera.ts` | Orbit camera (`Camera` pose): `screenRay` through a pixel, `rayTerrain` and `rayHeight` for the ground a ray meets, `drawnHeight` for the drawn mesh, `worldToScreen`, `panCamera` (grabbed ground stays under the cursor), `zoomCamera` (about the cursor), `orbitCamera` (turn and tilt), `clampCamera`, `defaultCamera(world)` at the map centre; bounds from `cameraLimitsFor(world)` in `cameraLimits.ts`, so Large and X-Large maps pan to their edges | `math.ts`, `cameraLimits.ts`, `game/terrain.ts` |
| `EquipmentMeshes.ts` | Procedural triangle meshes for every catalog kind, split into parts with local transforms; per-kind/team geometry cache | `Suspension.ts`, `game/geometry.ts` |
| `MeshLOD.ts` | Screen-space component omission: drops parts smaller than ~1.5 px, keeps everything on selected actors. `drawnParts` is the one list of parts drawn for a unit at a pose, shared by the plan, picking and the marquee point | `EquipmentMeshes.ts` |
| `Lighting.ts` | Render-only sun cycle (240 s) | none |
| `Shadow.ts` | Orthographic light-space matrix enclosing the map | none |
| `Environment.ts` | Deterministic decorative vegetation; re-exports `weatherAt` | `game/terrain.ts`, `game/weather.ts` |
| `Suspension.ts` | Visual running-gear travel from terrain height plus speed vibration | `Camera.ts` |
| `glb.ts` | Pure reader for the restricted glTF 2.0 binary profile (`parseGlb`, `GlbError`, `GLB_LIMITS`) and helpers over a parsed model. Parses only; nothing draws a model yet. Profile in the file header | none |
| `assetBudgets.ts` | Per-class asset budgets (`ASSET_BUDGETS`, `budgetProblems`); read by the asset gate | none |
| `glRecorder.ts` | Test double, not production: a WebGL 2 context stand-in that snapshots the state behind every draw call | none |
| `legacyFrame.ts` | Test oracle, not production: the previous renderer's per-frame output, restated; `planFrame` must reproduce it | `game/` and the modules above |
| `testScenes.ts` | Test helper, not production: seeded scenes for the plan, GL and shell tests | `plan.ts`, `game/engine.ts` |

## Tests

Tests sit beside the code as `*.test.ts`. See the
[testing strategy](testing.md). The camera and input tests added with the orbit
camera are `src/render/plan.camera.test.ts`, `src/ui/worldInput.test.ts`,
`src/ui/MeshPicking.r1.test.ts` and `src/game/selection.test.ts` (the box
selection rules of `GameEngine.selectInArea`).

## Build and tooling

| File | Purpose |
| ---- | ------- |
| `package.json` | Scripts `dev`, `build` (`tsc -b && vite build`), `preview`, `test` (`vitest run`, excluding `longBattle.test.ts`), `test:long` (`vitest run src/game/longBattle.test.ts`), `bench` (`vitest bench --run`), `lint` (`eslint . --max-warnings 0`), `check` (lint, test, test:long, build), `assets` (`node tools/assets/build.mjs`, rebuilds models with Blender; not in `check`); React 19, Vite 6, Vitest 3, ESLint 9, TypeScript 5.8 |
| `eslint.config.js` | ESLint 9 flat config: JS and TypeScript recommended rules, two react-hooks rules, and the ADR-0001 import boundary for `src/game/` (one exempt test file) |
| `vite.config.ts` | Vite with the React plugin; no other configuration |
| `tsconfig.json` | Strict TypeScript, ES2022, bundler resolution, `noEmit` |
| `index.html` | Page shell with `#root` |
| `src/style.css` | All styling for the shell |
| `tools/assets/` | The asset pipeline: `check.mjs` (the gate, run by `npm test` through `manifest.test.mjs`), `build.mjs` and `blenderArgs.mjs` (`npm run assets`, Blender headless), `imageInfo.mjs` (PNG and WebP sizes), `credits.mjs`, `hash.mjs`, `glbPack.ts` (the one GLB packer for tests), `fixtures.mjs`. See [adding a model](assets.md) |

There is no CI; the remote is on GitHub (`origin`). Lint status is in the
[roadmap](../roadmap.md).
