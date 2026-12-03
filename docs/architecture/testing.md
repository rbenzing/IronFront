# Testing strategy

## What is tested, and how

All automated tests are [Vitest](https://vitest.dev/) unit and integration
tests in Node. The fast suite runs with `npm test`; the long-battle harness runs
with `npm run test:long`. They sit beside the code they cover as `*.test.ts` (the asset tools use `*.test.mjs`).
There is no browser, GPU or end-to-end test harness. See
[ADR-0011](../adr/0011-vitest-unit-tests-cover-the-simulation-and-pure-render-maths.md).

The suite tests two kinds of thing:

1. **Simulation behaviour**, by constructing a real `GameEngine`, arranging
   actors, calling `step()` and asserting on state. This is possible because the
   simulation has no React, DOM or WebGL dependency
   ([ADR-0001](../adr/0001-simulation-is-plain-typescript-independent-of-react-and-rendering.md)).
2. **Pure renderer maths and the frame plan**, by calling the functions that the
   renderer and picking share: the perspective projection and its inverse, the orbit camera's rays and ground, mesh part
   generation, component omission, picking, lighting, the shadow matrix,
   particles, suspension and running gear. `planFrame` is pure too, so its draw
   calls, triangles and instances are counted in Node and checked against the
   frame budget. The GL layer is run against a recording stand-in for the WebGL
   2 context, which snapshots the state behind every draw call. The stand-in
   checks the calls and the state, not the pixels; shader compilation and GPU
   output are not tested in Node.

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
| Arrival | `src/game/arrival.test.ts` | every mobile ground, naval and air kind (one infantry kind for the eight) reaches seeded waypoints; cornering trip times; a minimal reproduction of an orbit; a formation that used to orbit; harvester full-load and fill time |
| Terrain | `src/game/terrain.test.ts` | terrain zones, chassis mud response, amphibious water access, slope cost, aircraft independence |
| World size | `src/game/world.test.ts` | Iron Valley's size and coast; `randomTerrain` at Medium unchanged (200 seeds hashed against values captured before the change, and a dense sample grid); Large and X-Large layouts sized and bounded; the sampler reads the active layout's coast; fog and path grids per size |
| World size in the engine | `src/game/world.engine.test.ts`, `src/game/world.engine.long.test.ts` (long suite) | Large sandbox size, fog grid and placement bounds; coast and edge offsets for ground and naval units and the shipyard; move-order clamps and sandbox vision swept across Medium, Large and X-Large; a path across a Large map (a tank arrives at the far side in the long suite); Medium unchanged — sandbox ore hashes, a 600-step sandbox hash and a campaign save and restore captured before the change |
| World size in the renderer | `src/render/worldSize.test.ts`, `src/ui/worldSize.test.ts` | camera limits and default pose per size; the drawn ground, the coast and the ray against the drawn mesh on Medium and Large layouts; terrain mesh, vegetation, fog overlay and shadow extent reaching a Large map's edges; Medium terrain, vegetation and shadow byte-equal to buffers captured before the change; World and App pass the layout to every camera call |
| City generator | `src/game/city.test.ts`, `src/game/city.long.test.ts` (long suite) | interface and grid layout; determinism and golden hashes; injected samplers only; placement on buildable ground outside keepOut with gaps; occupancy agrees with the building list; street width and connectivity — one network per reachable region across rivers and moats; edge margins; slope limit at its boundary; parameter and size refusals; class by distance; the 65,535-building cap (long) |
| Weather | `src/game/weather.test.ts` | wet-ground mobility by chassis and surface; weather follows the persisted simulation clock |
| Geometry | `src/game/geometry.test.ts` | relative dimensions, overlap, ridge line of sight, aircraft ride |
| Formations | `src/game/formation.test.ts` | distinct reachable endpoints, unreachable slots, group pacing, congestion slowing |
| Movement | `src/game/movement.test.ts` | overlapping vehicles separate or pass through each other; harvesters keep delivering in a jam; no move passes through an idle unit or into a structure; a unit boxed in or enclosed drops its order within the give-up bound; back-off leaves a structure's exclusion circle; blocked time pays back and clears on arrival or a new order; a blue unit's give-up message, and none for red units or harvesters; formation pacing of a member in recovery; determinism of a jam and of a restore mid-jam |
| Logistics | `src/game/logistics.test.ts` | finite stores, hostile exclusion, subsystem restoration, stores persisted |
| Platform data | `src/game/platforms.test.ts` | reference profiles present and distinct; generic units not given false profiles; mission compatibility (F-16, A-10, Virginia, Apache) |
| Model scale | `src/game/modelScale.test.ts` | Abrams length-to-beam ratio; carrier flight-deck width; generic fallback |
| Pathfinding heap | `src/game/priorityQueue.test.ts` | stable ordering under ties; `minBy` |
| Path blocking | `src/game/pathBlocker.test.ts`, `src/game/pathBlocker.cost.test.ts` | the route search's blocked test equals the original predicate (inlined as the reference) at every cell and off-grid point, and `findPath` returns identical paths, over 5-200 mixed units (dead, embarked, aircraft, ships, structures) on Medium and Large; a dynamic re-plan in a 100- and 200-unit jam makes at most 2 box tests per node probe (was about 40-90) |
| Camera | `src/render/Camera.test.ts` | screen → ray → terrain → screen round trips at several poses; every pixel sees ground; the ground under the cursor stays put on a drag, a zoom and an arrow pan, on raised ground and across the coast; zoom about the cursor; pitch, distance and target limits under seeded sequences; the default pose; near and far planes; the terrain ray does not skip ridges 45 units wide and lands on the drawn surface at the coast; the height band `GROUND_MIN`..`GROUND_MAX` holds for Iron Valley and seeded maps; `COAST_Y` is the coast |
| Camera frame plan | `src/render/plan.camera.test.ts` | frustum culling; detail by projected size, with the count equal to an independent oracle; the frame budget at the camera extremes; overlays placed by the camera matrix; the uploaded matrix equals `viewProjection`; plan reuse |
| Perspective projection | `src/render/math.test.ts` | `viewProjection` matches an independently built perspective matrix at 1,000 seeded poses; w is the distance along the view axis; NDC depth −1 at the near plane and +1 at the far; 35° vertical field of view; Float32 upload within 0.05 px; `projectToScreen` nulls behind, inside the near plane and beyond the far plane; frustum planes; detail scale never closer than the near plane |
| Input maths | `src/ui/worldInput.test.ts` | canvas pixel to ground; marquee containment culled to what the camera sees; the marquee point lies inside the drawn parts at every heading, aircraft included; health-bar anchor heights; footprint outlines; line sites; every camera key and Home appear in the controls table, and each key's step (15° turn, 5° tilt, 120 px pan) and direction |
| Picking in perspective | `src/ui/MeshPicking.r1.test.ts`, `src/ui/MeshPicking.depth.test.ts` | the bounding circle holds every drawn vertex and bounds the projection; faces beyond the far plane are not pickable; the tie rule at 1e-9 along the view axis; picked parts are the drawn parts; a nearer aircraft beats a ground unit behind it, and embarked units are skipped |
| Box selection | `src/game/selection.test.ts` | `selectInArea` selects blue mobile units inside the box and nothing else; red and embarked units are not selected; the selection is replaced or added to; the predicate receives the unit |
| Presented picking | `src/ui/presentation.test.ts` | picks from the drawn pose, with the camera, canvas and time of the frame on screen, not the current ones |
| Fog memory | `src/game/fog.test.ts` | explored cells revealed at start, kept after units leave, hostiles still hidden, off-map positions |
| Sandbox and terrain layouts | `src/game/sandbox.test.ts` | Iron Valley matches the original formulas; seeded layouts are reproducible; sandbox is empty, free, unlocked, repeat-placing, terrain-valid, hostile-capable and never ends |
| Onboarding | `src/ui/guide.test.ts` | mission-guide steps complete from progress flags and engine state |
| Persistence | `src/ui/storage.test.ts` | save/load round trip with metadata, missing vs corrupt saves, storage failure, explored grid persisted, options validation |
| Meshes | `src/render/EquipmentParts.test.ts`, `src/ui/MeshPicking.test.ts`, `src/render/MeshLOD.test.ts` | immutable local geometry across animation states for every kind; finite triangles for every kind; picking a rotated aircraft; detail reuse and selected-actor detail. Depth-order picking is in the picking row above |
| Frame plan | `src/render/plan.test.ts`, `src/render/plan.legacy.test.ts` | the opening scene's part, batch and triangle counts pinned; per-pass and total counters; the frame budget and each limit it reports; the plan's culling and detail choices and its instance data equal the previous renderer's for seeded scenes; reuse of buffers and purity; terrain follows the active map |
| GL layer | `src/render/gl.test.ts` | against the recording context: every pass executes as planned; the draw calls and triangles issued equal the plan's counts; buffers are re-specified and filled once a frame; uniform and attribute locations are looked up only at creation, and the steady state creates no buffers or textures; every resource released; a failed shadow framebuffer throws |
| Shell renderer | `src/ui/MeshWorld.test.ts` | `meshRenderer` rejects without WebGL 2, with the backend's own message; each draw updates particles and passes `explored` to the fog; weather follows simulation time; the terrain of the map active when the renderer opens is drawn; `dispose` releases what it created |
| Renderer open | `src/ui/openWhileMounted.test.ts`, `src/render/backend.test.ts` | the open/cancel helper over every ordering of resolve, reject and unmount (dispose exactly once, never draw after unmount, one live renderer after a double mount, errors reach the error state); `openScene` rejects with the backend's message; the error screen names no backend; no code outside the GL executor touches a WebGL context |
| Selection marker | `src/render/selectionMarker.test.ts`, `src/render/selectionMarker.work.test.ts` | the marker band lies between the drawn ground and 0.6 above it at every vertex and segment midpoint, over 12 headings, three kinds and steep, flat, coast and water spots on Iron Valley and three random layouts; ships on the water, aircraft on the ground below; its own blended range at opacity 0.5 after the opaque scene and before the bars, drawn with depth write off; selecting adds only the marker; selecting costs at most 4 terrain samples per actor, however many marker vertices |
| Frame budgets | `src/render/frameBudgets.ts` (checked in `plan.test.ts`) | the budget values are the contract numbers; a plan over either limit is reported, and a plan at the limit is not |
| Visual systems | `src/render/Lighting.test.ts`, `src/render/Shadow.test.ts`, `src/ui/Particles.test.ts`, `src/render/Environment.test.ts`, `src/render/Suspension.test.ts`, `src/render/RunningGear.test.ts` | normalized light, repeating cycle, shadow bounds and depth order, one burst per impact, particle capacity and visibility, deterministic vegetation, bounded weather and suspension, wheel rotation without drift |
| Fixed-step pacing | `src/ui/simPacing.test.ts` | banking at game speeds 0.5 to 2 (20 steps in a second of 60 Hz frames at speed 1); exact steps, bank and alpha; a long frame clamped to one step of wall time; never more than ⌈speed⌉ steps in a frame; nothing banked for a negative frame or speed 0 |
| Presentation | `src/ui/presentation.test.ts` | pose captured before every step, only the last step blended; banked time carried between frames; no steps and no change to alpha while halted, so pause, menus and speed changes resume without a backward jump; each game starts with its own empty presentation; the campaign and sandbox seeds drawn in the UI; the scene draws posed copies, never engine actors; picking uses the posed positions; `World.tsx` reaches the renderer and picking only through the scene |
| Move-order lines | `src/ui/moveOrders.test.ts`, `src/ui/moveOrders.flow.test.ts`, `src/render/plan.moveLines.test.ts` | one line per group to the assigned formation centre; linear 3 s fade; re-shown on re-selection; members leave on death, arrival or a new order; no line for orders the player did not give; end to end from the player's order through the presented scene and renderer to a visible blended band under the bars; at most 32 lines |
| Interpolation | `src/ui/interpolation.test.ts` | shortest-arc angles; actor and shot poses blended at alpha; snapping for a unit with no previous pose, a jump beyond the snap distance and a unit leaving a transport; fastest real moves still blended; engine objects never written or made prototypes; views mirror their engine item; the buffer stays bounded over 10,000 spawn and remove cycles |
| Enemy economy | `src/game/enemyEconomy.test.ts` | both sides start with the same credits; an unfunded enemy reaches a refinery–harvester income loop and fields a combat unit; the planner builds a combat unit instead of idling when it has no income and cannot afford what it wants, and waits when it is earning |
| Model parser | `src/render/glb.test.ts` | the restricted GLB profile: accepted features, every refusal the profile lists, limits on their boundaries, bounded work and memory on hostile input, transforms, material defaults, escaped error text |
| Model budgets | `src/render/assetBudgets.test.ts` | the per-class budget table and `budgetProblems` at and over each limit |
| Asset gate | `tools/assets/manifest.test.mjs` | `checkAssets` over the committed manifest and files, and over in-memory broken manifests: required fields, approved licences, project-built rule, hashes, budgets, model files outside `public/models/`, file names, terminal-safe output |
| Image sizes | `tools/assets/imageInfo.test.mjs` | PNG and WebP dimensions read from chunk headers; refusals for truncated, overrunning and malformed chunks and frames |
| Parser fuzz | `tools/assets/parser.fuzz.test.mjs` | a seeded fuzz of the shipped model: byte flips, truncation, header words, JSON edits; the parser returns a model or throws `GlbError`, and the helpers work on what it returns |
| Long battle | `src/game/longBattle.test.ts` | a scripted blue player against the built-in enemy planner, run for 12,000 steps on two seeds and 5,000 steps with the enemy topped up: invariants every 25 steps and dead-actor checks every step; save, restore and save again gives the same state; the same seed gives the same hash at step 2,500; liveness of mining, production, combat and the enemy planner; the stuck invariant (no ground unit with a move order goes 60 s without getting closer to its target), which has no expected failure |

The `engine.bench.ts` file is a benchmark, not a test: `npm run bench` times
`GameEngine.step` alone at four army sizes, on the scenario in `benchScenario.ts`.
Its results are in the [performance log](../../orchestration/performance.md), and
it is not part of the quality gate. `src/render/plan.bench.ts` is a benchmark of the
same kind, run by the same command: it times `planFrame` for a scene of 200 actors.

The current count and the date it was taken live in the [roadmap](../roadmap.md),
so this page does not go stale.

## Assets and models

The asset tests live in `tools/assets/` as `*.test.mjs`, and run in the same
fast suite as everything else. `manifest.test.mjs` runs the asset gate over the
committed `assets/manifest.json` and `public/models/`, so `npm test`, and so
`npm run check`, fails when a shipped file breaks the manifest. The gate needs
no Blender. Nothing in the suite runs Blender; the tests check the recorded build
command against the one `npm run assets` runs. Tests that need a GLB build it with the one packer,
`tools/assets/glbPack.ts`. The pipeline is described in [adding a model](assets.md).

## What is not tested

- Anything that needs a browser: a real WebGL 2 context, shader compilation,
  what the battlefield looks like, frame rate. The GL layer's tests see the calls
  made to a stand-in, not a GPU. The browser checks that have been
  run are recorded in the [roadmap](../roadmap.md), not in the suite.
- React components (`App.tsx`, `World.tsx`) and pointer/keyboard handling. The
  pacing and presentation that the live loop calls are tested; the wiring in the
  components is not.
- Balance and enemy behaviour over time. The long-battle harness checks
  invariants and liveness, not whether the game is balanced.
- Replays: no replay recorder exists, so no test replays a live session
  ([roadmap](../roadmap.md)).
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
npm run check     # lint, fast suite, long battle, strict type check, production build
npm test          # fast suite only (excludes the long battle), about 10 s
npm run test:long # long-battle harness, about 74 s
npm run bench     # engine step benchmark, about 70 s; not part of the gate
```

`npm run check` is `npm run lint && npm test && npm run test:long && npm run build`. Lint is
`eslint . --max-warnings 0` with the configuration in `eslint.config.js`; it includes the
[ADR-0001](../adr/0001-simulation-is-plain-typescript-independent-of-react-and-rendering.md)
import rule for `src/game/`. The React Compiler purity rules are not yet enabled
([roadmap](../roadmap.md)).
