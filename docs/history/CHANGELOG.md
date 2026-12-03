# Changelog

The build-by-build history of IRONFRONT, newest first. It was moved here from
the project README on 2026-11-30 and lightly edited for order and consistency;
no build content was removed. No dates were recorded for these builds.

Build 1.6.0 was delivered as a series of numbered **completion passes**, listed
here from the latest (pass 20) down to the original 1.6.0 notes. Builds 1.0.0 –
1.2.0 originally appeared out of order in the README; they are now in sequence,
and the two separate 1.2.0 write-ups are merged.

The **Validation** notes are kept exactly as reported at the time. Many say that
the full build, the official Vitest run or browser testing could not be
performed in that environment. For the current state of tests and build, see
the [roadmap](../roadmap.md).

---

## Unreleased — Large sandbox maps (owner request)

- **Visible change.** The title menu now offers a **Sandbox map size**: Medium (1240 x 900, the default) or Large (2480 x 1800, four times the area). New Terrain keeps the size. X-Large comes with the large-landscape work (WP-024).
- **Why now:** Large passed its gate once path re-planning was fixed (WP-034): 100 units step in about 3 ms (p95 7 ms) against a limit of 25 (p95 50), and in a browser on a 120 Hz display an empty Large map and 200 tanks on it (paused) both hold every frame. With 200 tanks fighting on Large about one frame in ten waits for a simulation step (median 8.3 ms, p95 16.7 ms).
- **Limit:** no minimap yet; at the farthest zoom a Large map does not fit on screen.
- **Validation:** `npm run check` exits 0 on an isolated copy: lint clean, 1,234 tests in 68 files, the long suite 96 tests in 6 files, strict build.

## Unreleased — the selection marker sits on the ground and is see-through (owner request)

- **Visible change.** A selected unit's marker was an opaque flat box at the height of the ground under the unit's centre, so on a slope one side sank into the hill and the other floated. It is now a half-transparent outline (opacity 0.5, same pale colour) that follows the drawn ground at every point, sits on the water under ships, and casts no shadow. It never covers a health bar.
- **Cost:** planning a frame with all 200 actors selected takes about 0.5 ms more than before (1.6-1.8 ms against 1.1); with a tenth selected there is no measurable difference. The marker reads the ground heights cached when the terrain is built.
- **Validation:** checked in a browser on an isolated copy: tanks on both flanks of a ridge, on the beach, and patrol craft on the water, close up at a low angle; no console errors. `npm run check` exits 0 on an isolated copy: lint clean, 1,234 tests in 68 files, the long suite 96 tests in 6 files, strict build.

## Unreleased — no more freezes when units jam

- **Faster re-planning, identical play.** When a unit is blocked and re-plans its route, the search now tests only the units near each step of the route instead of every unit on the map. Every route is exactly the same as before. A 100-unit battle on a Large map went from about 120 ms for the slowest steps (and freezes near a second) to about 7 ms; 200 units no longer freeze for seconds, and the 200-unit Medium battle runs about twice as fast.
- **Validation:** an oracle test compares the new blocked test and the routes with the original over mixed jams of up to 200 units on Medium and Large; the determinism and save-hash tests are unchanged. `npm run check` exits 0 on an isolated copy: lint clean, 1,223 tests in 66 files, the long suite 96 tests in 6 files, strict build.

## Unreleased — map size for sandbox games (owner request)

- **Menu built, Large not yet switched on.** The title menu can offer a choice of sandbox map size, New Terrain keeps the size, and the top bar and sandbox card name it. Only Medium is offered for now, so the menu looks as before: Large fails its step-time gate (see the Large-map benchmark below) and is switched on by one constant when the path re-planning fix (WP-034) passes it. Campaigns are unchanged.
- **Validation:** in a browser on an isolated copy with Large switched on (scratch copy only): Large chosen and started (2480 × 1800, top bar `SANDBOX // LARGE`), New Terrain stayed Large, the pause menu has no size choice, the title menu fits 1280 × 1024 with no scroll, a new campaign afterwards is Iron Valley; no console errors. `npm run check` exits 0 on an isolated copy: lint clean, 1,192 tests in 64 files, the long suite 96 tests in 6 files, strict build.

## Unreleased — a Large-map benchmark

- **No change in play.** `buildScenario` can build a sandbox of any size with the armies starting apart, and `src/game/large.bench.ts` times Medium against Large. Its finding: Large is not yet fast enough to offer (long single-step freezes once 100 or more units jam), and the cause is path re-planning (WP-034). The map-size choice waits for that fix.
- **Validation:** `npm run check` exits 0 on an isolated copy of the committed source plus this change: lint clean, 1,187 tests in 63 files, the long suite 96 tests in 6 files, strict build.

## Unreleased — the renderer opens through a backend seam (first WebGPU step)

- **No visible change.** The frame plan is executed through a `FrameExecutor` interface (`src/render/backend.ts`), and opening the renderer is asynchronous, as a WebGPU device will need. The game still draws through WebGL 2; the WebGPU executor comes next (WP-060), and WebGL is removed at the cutover (owner decision: WebGPU only).
- **Safer start-up:** leaving a game while the renderer is still opening now disposes it exactly once and never draws; the error screen shows the backend's own message.
- **Validation:** checked in a browser on an isolated copy: the picture is right at three poses after entering a game twice, with a clean console. `npm run check` exits 0 on an isolated copy of the committed source plus this change: lint clean, 1,177 tests in 62 files, the long suite 96 tests in 6 files, strict build.

## Unreleased — the renderer and camera read the world size

- **No visible change on today's maps.** The camera's bounds and opening pose, the terrain mesh, trees, the fog overlay, the shadow's extent and the drawn ground all follow the map's size and coast. A Large sandbox (2480 × 1800) draws to its edges, the camera opens at its centre and pans to its corners, and a unit at its far side can be selected — checked in a browser. The menu choice of size comes in a later package.
- **Faster fog:** the fog overlay now reads ground heights cached when the terrain is built: planning a frame with the whole map in fog fell from about 1 ms to about 0.1 ms on today's map, and is about 0.4 ms on a Large one.
- **Limit:** at the farthest zoom the camera no longer shows a whole Large map, and there is no minimap yet (owner question D14).
- **Validation:** today's map renders identically (terrain, trees and shadow buffers byte-equal to captures before the change; the plan, picking and camera tests unchanged). `npm run check` exits 0 on an isolated copy of the committed source plus this change: lint clean, 1,162 tests in 60 files, the long suite 96 tests in 6 files, strict build.

## Unreleased — the simulation reads the world size

- **No visible change yet.** The simulation takes the map's width, height and coast from its terrain layout instead of fixed numbers: map bounds, the coast rules for ground units, ships and the naval yard, move-order limits, the fog grid, the path grid, sandbox ore fields and sandbox vision all follow the size. A Large or X-Large sandbox can now be created and played in the simulation; the renderer and the menu choice follow in later packages.
- **Found on the way:** move orders were limited to x ≤ 1184 by numbers the design had not listed, which would have stopped any unit on a larger map from being sent east of that line.
- **Validation:** every Medium game is unchanged (sandbox ore, a 600-step sandbox and a campaign save and restore hashed against the code before the change; golden and long-battle hashes untouched; long-battle summaries identical). Engine step time at 100 and 200 units unchanged within the spread. `npm run check` exits 0 on an isolated copy of the committed source plus this change: lint clean, 1,140 tests in 58 files, the long suite 96 tests in 6 files, strict build.

## Unreleased — move-order lines fade and groups show one line

- **The line showing where units are going fades out over 3 seconds** instead of staying on screen and hiding the units under it (owner's request). A group ordered together shows **one** line, from the middle of the group to where it is going, not one per unit. Selecting a unit of a group that is still moving shows its line again for 3 seconds. The line is drawn under health bars. The details of each unit's path around obstacles are no longer drawn.
- **Review:** one code review found that nothing tested the line actually reaching the screen; the remediation added an end-to-end test from the player's order to a visible blended band. Checked in a browser on an isolated copy: one line at the order, gone at 3.5 s, shown again on re-selecting a moving tank.
- **Validation:** `npm run check` exits 0 on an isolated copy of the committed source plus this change: lint clean, 1,122 tests in 57 files, the long suite 95 tests in 5 files, strict build.

## Unreleased — a city generator (not yet in the game)

- **No visible change.** `src/game/city.ts` generates cities from a seed and the terrain: buildings on lots in four classes by distance from the centre, streets on the 32-unit path lattice wide enough for the widest ground unit, an occupancy grid for O(1) `buildingAt`, and links that join every city it can reach into one street network — across rivers and moats, never through water, mud, keepOut, a lot or the map's edge margin. It is the first of the generated-cities packages; the engine, saves and renderer use it in later ones.
- **Review:** three code reviews. They found zero-size buildings for some cell/pitch pairs, cities left unjoined when a link crossed a city, an untested slope limit, and then cities left unjoined when their nearest neighbour was across a river. All closed; an independent connectivity check finds one network per reachable region in every river and moat world tried.
- **Validation:** `npm run check` exits 0 on an isolated copy of the committed source plus this change: lint clean, 1,085 tests in 54 files, the long suite 95 tests in 5 files, strict build. Generation of an X-Large map takes about 4–30 ms.

## Unreleased — world size is data on the terrain layout

- **No visible change.** Every map is generated exactly as before. This is the first step toward a choice of map size (Medium, Large, X-Large).
- **What changed:** a terrain layout now carries its width, height and coast. `randomTerrain(seed, size)` can generate Large (2480 × 1800) and X-Large (4960 × 3600) layouts, with its mud and scrub patches, its ridge and its coast scaled to the size. A new module, `src/game/world.ts`, derives the fog and path grids from the size. The engine, renderer and camera still use today's size; they follow in later packages.
- **Validation:** Medium layouts hash identically to values captured before the change for 200 seeds; the golden and long-battle hashes are unchanged. `npm run check` exits 0 on an isolated copy of the committed source plus this change: lint clean, 1,036 tests in 53 files, the long suite 91 tests in 4 files, strict build.

## Unreleased — the battlefield is seen through a perspective orbit camera

- **The battlefield is seen from an elevated, angled perspective camera.** The
  overhead view is replaced. The view can be turned, tilted and orbited, and
  the wheel zooms toward the cursor. The controls are listed in the
  [UI design](../ui/README.md#controls-reference), and the decision is
  [ADR-0025](../adr/0025-the-battlefield-is-viewed-through-a-perspective-orbit-camera.md),
  which supersedes [ADR-0016](../adr/0016-view-bounded-eased-camera-zoom.md).
- **Box selection and clicks match what is drawn.** A box selects the units
  drawn inside it, aircraft included. A click picks the unit drawn under it.
  A click near the coast lands on the water that is drawn there.
- **Review history.** The change was reviewed before acceptance. An architecture
  review and two code reviews failed it. They found: aircraft were missed by box
  selection (twice); picking used a different moment from the one on screen;
  panning drifted on raised ground; and a click at the shore landed on the land
  rather than the drawn water. Two remediations fixed these. The result was
  confirmed in a browser at the default pose and at distance 200 with pitch 35°.
- **Validation:** `npm run check` exits 0 on an isolated copy of the committed source plus this change: lint clean, 1,025 tests in 52 files, the long suite 91 tests in 4 files, strict build. In the browser, box selection and click picking match the drawn units at the opening pose and close up (distance 200, pitch 35°), aircraft included.
## Unreleased — the asset pipeline: model parser, checked manifest, first model

- **Models have one checked path in.** A model is a glTF 2.0 binary in
  `public/models/`, with one entry in `assets/manifest.json`. A project-built
  model comes from a Blender script in `assets/source/`, and `npm run assets`
  rebuilds it. The gate in `npm run check` refuses an unapproved licence, a hash
  mismatch, a missing field, a model over its class budget, and a model file
  outside `public/models/`. How to add one: [adding a model](../architecture/assets.md).
- **A model parser.** `src/render/glb.ts` reads a restricted glTF 2.0 binary
  profile and refuses anything outside it. Nothing draws a model in the game yet;
  loading into the renderer is the next step.
- **First model:** `tank-generic`, a generic main battle tank built by a project
  script. It has 17 nodes, 860 triangles and is 45,416 bytes. Its licence is the
  project's. The credits are in `public/models/CREDITS.txt`.
- **Decision:** [ADR-0024](../adr/0024-models-are-gltf-2-0-binaries-from-licence-cleared-sources-or-project-scripts-each-listed-in-a-checked-manifest.md)
  (Proposed) sets the licence and provenance policy.
- **Review:** three security reviews of the pipeline. The second found that small
  hostile files could retain 781 MB and make the bounds computation take 14.6 s;
  both are now refused in under 7 ms. The third found no crash in about 40
  hostile files and 45,000 fuzz cases. The final remediation pins every bound and
  limit with a test.
- **Validation:** `npm run check` exits 0 on an isolated copy of the committed
  source with this change, 2026-12-03. Fast suite: 888 tests in 48 files, all
  passing. Long battle: 66 tests, all passing. Strict build passes.
## Unreleased — units arrive instead of circling

- **Arrival:** a vehicle or aircraft ordered to a point it cannot turn onto
  used to orbit that point for ever. Units now arrive. This covers ships and
  aircraft as well as ground units.
- **Harvesters with a full load deliver.** A harvester whose load was a rounding
  error short of full used to drive back to the ore field to mine nothing. It
  now delivers, and the unit card shows a full load as "100 / 100".
- **Units slow down for bends.** A unit now slows as it nears a waypoint it has
  to turn sharply to reach, so it is never inside its own turning circle. This
  is a gameplay change. On a real 14-hop route with four bends a scout takes 8.3%
  longer (20.4 s → 22.1 s), a light tank 7%, a flak vehicle 6%, and a supply truck
  5%. On a zig-zag of 90° bends a harvester and a recovery vehicle take 26% longer
  (35.00 s → 44.15 s). Straight trips are unchanged.
- **Cause, in short:** the heading error wrapped the long way round once a unit's
  heading had wound more than one and a half turns from the direction it wanted,
  so it circled indefinitely. A waypoint inside the turning circle could never be
  reached at full speed, so the speed cap now keeps the waypoint outside it.
- **Validation:**
  - Lone moves starting 4–14 units from the next waypoint that never finished, of
    704 per kind: main battle tank 337 → 0, harvester 408 → 0. Light tank, rifle
    squad and destroyer were 0 → 0. On the old engine 13 of the 25 mobile ground
    and naval kinds failed the new arrival test, and so did the fighter, bomber and
    gunship. None fails now.
  - 300 seeded orders of 50–600 units per kind, arrivals within 120 s, old → new:
    main battle tank 293 → 300, artillery 269 → 300, recovery vehicle 274 → 300,
    destroyer 244 → 300, submarine 211 → 300, cruiser 67 → 300, carrier 66 → 300,
    landing craft 200 → 300. Main battle tank median trip 15.3 s → 13.05 s, worst
    81.3 s → 33.7 s.
  - Harvester-only run of 20 minutes: 27 → 28 deliveries (5,400 → 5,600 credits).
  - Long battle, credits the player earned, old → new: seed 1 5,400 → 5,400; seed 5
    4,800 → 5,800; seed 3 funded 2,600 → 3,200. Orders dropped by the blocked-unit
    give-up: 3, 2, 1 → 4, 7, 0.
  - Largest single-step displacement of a unit in a long battle 4.98 → 5.26 units,
    and largest heading change per step 0.140 rad in both: no visible jump.
  - `npm test`: 358 tests in 43 files, including the new `src/game/arrival.test.ts`.
    `npm run test:long`: 66 tests, all passing, none an expected failure. Lint
    clean and strict build pass.
  - Benchmark, alternated with the previous commit (mean ms per step at 24 / 50 /
    100 / 200 mobile units): previous 1.92 / 8.02 / 23.73 / 101.78 and 1.87 / 10.15
    / 28.84 / 118.39; with the change 1.96 / 7.51 / 23.49 / 124.87 and 2.14 / 9.64
    / 27.32 / 137.87. No difference up to 100 units. At 200 units the change is
    16–23% slower in both pairs, inside that size's ±30% spread, and is being
    watched.

## Unreleased — the renderer is split into a frame plan and a GL layer

- **No visible change.** The battlefield draws the same picture as before. The
  split is internal.
- **The split:** what to draw is now decided by `planFrame` in
  `src/render/plan.ts`, a pure function from the presented scene and camera to
  the draw batches of every pass and their counts. `src/render/gl.ts` is the only
  code that calls WebGL for the battlefield, and it only executes a plan. The
  camera, meshes, level of detail, lighting, shadow, suspension and environment
  modules moved from `src/ui/` to `src/render/`, unchanged except for import
  paths. `src/ui/MeshWorld.ts` is now the shell's side: it creates the context,
  sizes the canvas, advances the particles and makes one call to each part.
- **Why it matters:** frame budgets are tests now. The plan counts draw calls,
  triangles and instances, and a limit of 600 draw calls and 1,500,000 triangles
  per frame, over every pass, fails `npm test` in Node. Before, nothing counted
  them and a regression showed up only in a browser. The GL layer is tested
  against a recording stand-in for the context that snapshots the state behind
  every draw call.
- **Internal changes:** instance data is one reused buffer, uploaded once a
  frame; dynamic vertices are one stream, uploaded once (about nine uploads
  before); uniform locations are looked up once; empty draws are no longer
  issued. The terrain is built when a renderer opens, so a new renderer always
  draws the map that is active then.
- **Found, not fixed:** a full roster in view (48 kinds for both teams, selected)
  plans 1,541 draw calls, over the 600 budget. Roster-sized and city scenes need
  batching by primitive and material.
- **Validation:**
  - Pixel comparison in a browser, with the old and new renderer on one page:
    0 differing pixels of 1,575,000 across 22 comparisons. The comparisons were six
    checkpoints of a 200-frame battle with shots, particles, rain and selection
    markers, and four cameras on each of four map states (campaign map, sandbox
    seed 5, sandbox seed 9, and the campaign map again, with a new renderer opened
    each time). No WebGL errors were raised.
  - Frame time for a 41-unit battle frame, drawn with `gl.finish()`: about 12.6 ms
    before and 4.8 ms after on a quiet machine. On a busy machine the same frames
    took 19–23 ms before and 8–10 ms after.
  - Opening scene (seed 1, default camera, zoom 1): 14 actors, 106 parts, 102
    instanced draws per pass; over the shadow and colour passes, 207 draw calls and
    21,906 triangles. Planning 200 actors takes a mean of 1.17 ms per plan
    (`npm run bench`).
  - `npm run lint` clean; 325 Vitest tests in 42 files in the fast suite; 66 tests
    in the long battle; strict type check and production build pass.
  - Independent review ran 68 mutants of the new code, and 52 survived. After the
    remediation, all 60 named mutants and four further mutants each fail a test.

## Unreleased — units no longer freeze against each other

- **Movement:** units with a move order no longer stand still against each
  other. Two vehicles touching with less than a unit of gap used to refuse every
  move and every pivot, so they held their orders indefinitely. Harvesters
  jammed near ore fields and the player's income stalled. Units now back away
  from the contact, and most of them get through.
- **Harvesters** keep delivering and mining instead of stalling in those jams.
- **A unit that cannot get through says so:** when a blue unit other than a
  harvester drops its order, the message reads "<unit> could not reach its
  destination."
- **The rule, in short:** a refused step adds to the unit's blocked time. After
  one window (1.2 s, plus up to 0.48 s by unit) each refused step also backs the
  unit off at half speed, and each further window re-plans its route around
  other units. After four windows the order is dropped. Free travel pays the
  blocked time back. The design rule is in
  [terrain, weather and mobility](../game-design/terrain-weather-mobility.md#collisions).
- **Not fixed:** units can still circle a waypoint for ever, and a full harvester
  can fail to deliver because of floating-point residue. Both are in the
  [roadmap](../roadmap.md).
- **Validation:** `npm run check` passes: lint clean; 272 Vitest tests in 38
  files, including 15 new tests in `src/game/movement.test.ts`; the long
  battle's 66 tests, one of which is an expected failure (the seed-5 stuck
  invariant, a harvester circling a waypoint); strict build. Measured by
  independent QA on real engines, old → new:
  - 12 tanks in a tight block ordered 400 units over open ground: 8 arrive → 12.
  - Through a gap one vehicle wide (36 units): 3 arrive → 12.
  - 8 infantry and 4 tanks crossing: 2 arrive → 10 arrive, and 2 stop short.
  - 20 tanks through a wall gap 18–26 wide: 2 arrive and 18 never arrive → 14
    arrive, and 6 drop their order 45–456 units short, each with the message.
  - Path searches in the harvester jam: 314 → 15.
  - Credits the player earned in 10 simulated minutes of the long battle: seed 1
    600 → 5,400; seed 5 600 → 4,800; seed 3 with the enemy funded (5,000 steps)
    2,000 → 2,600. Orders dropped by the give-up: 3, 2 and 1. The enemy now ends
    these battles with 0 or 1 units.
  - Mean milliseconds per step at 24 / 50 / 100 / 200 mobile units, taken in
    alternating runs with the previous commit on a busy machine: previous 1.92 /
    13.60 / 29.62 / 159.01 and 2.34 / 10.07 / 39.88 / 133.56; with the change
    2.70 / 9.44 / 25.10 / 146.20 and 1.96 / 13.83 / 30.35 / 158.88. No difference
    beyond run-to-run spread.

## Unreleased — the projection is one matrix

- **Renderer:** the battlefield's oblique orthographic projection is now one
  4×4 view-projection matrix, computed by `viewProjection` in the new
  `src/render/math.ts`. The vertex shader, `projectPoint` and `pickMesh` all use
  it; the inlined formula and its three uniforms are gone. This is the first
  step toward the 3D engine of
  [ADR-0023](../adr/0023-the-renderer-is-a-hand-written-3d-engine-a-pure-frame-plan-executed-by-a-thin-webgl2-layer.md);
  the picture is meant to be unchanged.
- **Picking:** when faces of two units overlap at the same height (within
  1e-9 world units), the unit listed first is picked. Before, rounding noise
  decided those pixels.
- **Lint:** `src/game/` may not import `src/render/`, and `src/render/` may not
  import `src/ui/` or React.
- **Validation:** `npm run check` passes on this change alone: lint clean; 257
  Vitest tests in 37 files; the long battle's 66 tests; strict build. In a
  browser, the previous and the new renderer drew one scene at five camera
  positions and differed on at most 67 of 1,575,000 pixels, at triangle edges;
  2,000 sampled picks agreed; a draw cost about 3.3 ms with either.

## Unreleased — the enemy's economy works

- **Enemy economy:** the red side starts with the same credits as the player
  (one shared constant; it had 1,600, which could not cover a power station, a
  refinery and a harvester, so it never earned and never built a unit). When it
  has no refinery–harvester pair and cannot afford the item it wants, the planner
  builds a Stryker MGS instead of waiting forever; while earning, it waits.
  Save format unchanged; a save without enemy credits restores to the shared
  starting amount.
- **Validation:** `npm run check` passes: lint clean; 249 Vitest tests in 35
  files; the long battle's 66 tests, in which the enemy now builds units on both
  unfunded seeds (0 → 5 units in 10 simulated minutes) and no invariant changed;
  strict build. Independently checked over 12,000 steps on three seeds with an
  idle player: income pair by step 845, no stall. The enemy is still slow to
  field combat units — see the [roadmap](../roadmap.md).

---

## Unreleased — fixed-step live loop, interpolated battlefield, long-battle harness, engine benchmark

- **Fixed-step live loop:** the game advances only in whole 50 ms steps
  (`SIM_STEP_MS`), banked from wall time at the game speed and never caught up
  after a long frame. Pause, menus and speed changes keep the banked remainder;
  a new or loaded game starts with none ([ADR-0021](../adr/0021-the-simulation-advances-in-fixed-50-ms-steps-with-a-saved-seeded-random-stream.md),
  Accepted).
- **Fresh campaign and sandbox seeds:** each new campaign and sandbox draws its
  seed in the UI (`src/ui/newGame.ts`); a loaded game keeps its saved seed.
- **Interpolated battlefield:** units and shots are drawn between their poses
  before and after the latest step, from one presented scene that the renderer
  and picking both read. Effects and weather time still advance per step
  ([ADR-0022](../adr/0022-the-battlefield-is-drawn-from-interpolated-poses-of-one-presented-scene.md)).
- **Target acquisition faster, same choices:** cheap tests run before line of
  sight, and line of sight runs only for a candidate nearer than the best so far.
  Chosen targets are unchanged. Timings are in the
  [performance log](../../orchestration/performance.md).
- **Long-battle harness:** `npm run test:long` plays scripted battles against the
  built-in enemy planner, checking invariants throughout and save/restore identity.
  It recorded three engine defects (D1–D3) and reproduced a fourth (save loses a
  pending placement); all four are known issues in the [roadmap](../roadmap.md).
- **Engine benchmark:** `npm run bench` times `GameEngine.step` alone in combat at
  four army sizes. It is not part of `npm run check`.
- **Validation:** `npm run check` exits 0: `eslint . --max-warnings 0` is clean;
  `npm test` runs 241 Vitest tests in 34 files (about 10 s); `npm run test:long`
  runs 66 tests in 1 file (about 74 s); strict `tsc -b` and `vite build` pass. In
  a real browser on a 120 Hz display, drawn positions changed on every frame while
  the engine moved on 32 of 180; pause froze and resume carried on without a
  backward jump; a save wrote schema 12 and load restored the same seed, clock and
  unit count; picks at the drawn positions of three moving units chose the right unit.

---

## Unreleased — deterministic engine step (engine side)

- **Seeded simulation:** `GameEngine` draws all of its randomness from one seeded
  stream (`src/game/random.ts`) instead of `Math.random()`. The engine step
  defaults to a fixed 50 ms (`SIM_STEP_MS`). Two engines with the same seed and
  the same calls produce the same saved state, and a restored game continues as
  an uninterrupted one does ([ADR-0021](../adr/0021-the-simulation-advances-in-fixed-50-ms-steps-with-a-saved-seeded-random-stream.md),
  Accepted). In this part of the build the live game loop was unchanged; the
  section above changes it.
- **Lint:** under `src/game/`, `Math.random`, `Date`, `performance` and `crypto`
  are banned, including through `globalThis`, `window` or `self`.
- **Save schema 11 → 12:** the save adds the random-stream state and no longer
  writes `message`, which was saved but never read on load. Object keys are
  written in sorted order. Saves from versions 1 to 11 still load; a save without
  a random-stream state continues from the default seed, and explored ground is
  re-derived on load only when the save has no explored grid.
- **Restore hardening:** a production queue that is not an array loads as empty
  instead of rejecting the save; null or non-object queue entries and entries
  with an invalid `remaining` are dropped; a missing or invalid `total` defaults
  to `remaining`.
- **Validation:** `npm run check` exits 0: `eslint . --max-warnings 0` is clean;
  187 Vitest tests in 31 files pass, including the new `determinism.test.ts` and
  `random.test.ts`; strict `tsc -b` and `vite build` pass. Beyond the committed
  tests, an independent QA pass found identical results for same-seed runs and
  for save, restore and continue in a 1,600-step mixed battle, a 4,000-step enemy
  planner run, a seeded sandbox, a legacy version 3 save, and 423 saves written by
  the previous engine, which restore to the same state (apart from the intended
  explored-ground change).

---

## Unreleased — lint gate, production failures made visible, dead code removed

- **Lint gate:** `npm run lint` runs ESLint 9 with a flat config
  (`eslint.config.js`): JS and TypeScript recommended rules, the two classic
  react-hooks rules, and the [ADR-0001](../adr/0001-simulation-is-plain-typescript-independent-of-react-and-rendering.md)
  import boundary for `src/game/`, with one exempt test file. `npm run check`
  runs lint, tests, the strict type check and the production build. The React
  Compiler purity rules are not yet adopted.
- **Production orders never fail silently:** outside sandbox, ordering a unit
  whose producing building is missing is refused with "Requires <building>." and
  no credits are taken. If the producer is lost while its unit is at the head of
  the production queue, the item is removed and its full cost refunded, with a
  message, even during a brownout. "Ready for deployment" appears only when a
  unit spawns. Loading a save drops production-queue entries that are not
  producible units. Save schema unchanged (11).
- **Dead code removed:** `armorAspectMultiplier` and its test, the unused Canvas
  2D `drawPlatformModel`, and three unused locals in `MeshWorld.ts`. The save
  and camera handlers in `App.tsx` and `World.tsx` are stable callbacks listed in
  their effects' dependencies. No behaviour change.
- **Validation:** `npm run check` passes: `eslint .` reports 0 problems; 140
  Vitest tests in 29 files pass, including 23 in the new `production.test.ts`;
  strict `tsc -b` and `vite build` pass. Browser check with Playwright on the dev
  server: new campaign starts, WebGL 2 battlefield draws, Ctrl+S saves, wheel zoom
  and arrow-key pan work, no console errors. No long play-test.

---

## Unreleased — interface overhaul, explored terrain and sandbox

- **Layout:** the command interface fits a 1280×1024 screen with no page scroll;
  readable type; restyled camera toolbar; inspector, orders and build info
  reorganised ([ADR-0014](../adr/0014-viewport-fit-command-interface-with-a-1280x1024-minimum.md)).
- **Input:** pointer-captured drags, marquee box selection in screen space,
  placement preview with reasons, drag-to-lay roads/walls/conduits, refunds on
  cancel ([ADR-0015](../adr/0015-pointer-driven-input-with-screen-space-selection-and-engine-validated-placement.md)).
- **Camera:** zoom-out stops at the whole map, the view stays over the map,
  eased cursor-anchored zoom, screen-space panning with arrow keys and middle
  drag ([ADR-0016](../adr/0016-view-bounded-eased-camera-zoom.md)).
- **Fog of war:** explored ground stays revealed and is saved (schema 11)
  ([ADR-0017](../adr/0017-explored-terrain-memory-for-fog-of-war.md)).
- **Menus:** title screen, pause menu, options, How to Play, victory/defeat
  banner, save metadata ([ADR-0018](../adr/0018-title-and-pause-menus-with-a-single-local-persistence-module.md)).
- **Onboarding:** mission guide with six steps derived from game state
  ([ADR-0019](../adr/0019-mission-guide-derived-from-game-state.md)).
- **Sandbox:** seeded random terrain, unlimited resources, everything unlocked,
  hostile placement ([ADR-0020](../adr/0020-sandbox-mode-with-seeded-terrain-layouts.md)).
- **Fixes:** force strength counted buildings and roads; Esc discarded the
  credits of a pending build; favicon 404.
- **Validation:** 118 Vitest tests in 28 files pass; strict type check and
  production build pass; interface flows checked in a browser with Playwright.

---

## 1.6.0 — completion pass 20: engine hot paths

- Stable binary heap for A* that preserves equal-priority insertion order
  ([ADR-0008](../adr/0008-pathfinding-is-grid-a-star-on-a-stable-binary-heap.md)).
- Linear nearest-target selection in combat.
- Per-projectile-phase actor ID index.

**Validation:** strict engine/renderer compilation and 100,000 heap-ordering
assertions passed. Full production build, browser and battle performance
validation remained outstanding.

## 1.6.0 — completion pass 19: running gear

- Ground vehicle wheels use cached cylindrical geometry, with axle rotation
  driven by the actual accumulated simulation displacement. Distance travelled
  persists with actor state.
- The GPU colour and shadow passes and CPU picking share the same pitch
  transform convention.
- This is visual running gear, not a sprung-mass physics solver. Continuous
  track belts and chassis roll remain outstanding.

**Validation:** strict TypeScript and direct geometry runtime checks passed;
full browser and production validation remained outstanding.

## 1.6.0 — completion pass 18: mobile logistics

- Added buildable logistics trucks and armored recovery vehicles with finite
  field stores, automatic idle service selection, powered depot restocking,
  enemy production integration and distinct procedural meshes.
- Stores are normalized gameplay units; recovery repairs in place rather than
  towing. Existing save actor cargo persists stores. Manual movement takes
  precedence until arrival.

**Validation:** full browser, production build and sustained logistics routing
validation remained outstanding.

## 1.6.0 — completion pass 17: formation pacing

- Formation membership is stored on actors and survives save/restore.
- Active mobile members share the slowest current terrain- and damage-adjusted
  speed cap; immobilised members do not freeze the group.
- Congested peers slow to 65% of group pace; dynamic rerouting attempts are
  staggered by actor ID.
- Explicit formation orders suppress automatic pursuit; resupply and harvesting
  orders can detach members. Embarking clears movement orders.
- This is pacing, not rigid formation control or a time-expanded traffic
  reservation system.

**Validation:** strict engine compilation and a five-second mixed
infantry/vehicle movement smoke test passed. Full browser and production
validation remained outstanding.

## 1.6.0 — completion pass 16: formation destination allocation

- Group orders separate ground, air and naval units and allocate reachable,
  footprint-spaced destinations. Actual path endpoints are reserved to prevent
  duplicate destinations after grid snapping.
- Units without reachable slots stop instead of receiving invalid destinations.
  Zero-speed units cannot snap to waypoints; blocked rotations are checked
  against collision geometry.
- Formation destination allocation is not a full convoy or traffic reservation
  solver.

**Validation:** browser/GPU and full dependency-based build validation remained
outstanding.

## 1.6.0 — completion pass 15: simulation weather

- A shared deterministic weather clock uses the persisted simulation tick for
  both rendering and gameplay
  ([ADR-0003](../adr/0003-terrain-and-weather-are-pure-functions-not-saved-state.md)).
- Rain reduces ground mobility by chassis and surface; A* uses the same speed
  factor as movement. Non-radar detection radius decreases by up to 25%.
- Weather coefficients are gameplay abstractions; there is no persistent soil
  moisture and no physical vegetation obstacles.
- Corrected an invalid ammunition enum in the particle regression fixture.

**Validation:** strict game and non-React UI TypeScript checks and standalone
weather runtime assertions passed. A full build was attempted but blocked by
missing React/Vitest dependencies; browser validation remained outstanding.

## 1.6.0 — completion pass 14: vegetation and weather cycle

- Deterministic decorative vegetation is included in the static terrain buffer
  and the shadow pass. Vegetation does not affect navigation.
- A render-time weather cycle drives precipitation, cloud dimming, smoke drift
  and dust suppression. At this pass, weather did not alter combat or terrain
  traction (changed in pass 15).
- Note recorded at the time: "Repository: `https://github.com/rbenzing/IronFront`;
  planned PR branch `release/1.6.0`." The current working copy has no git
  remote.

**Validation:** GPU runtime and production build remained unverified.

## 1.6.0 — completion pass 13: suspension travel

- Independent running-gear vertical travel samples the terrain at each contact
  point and adds bounded, speed-dependent vibration.
- Component elevation is shared by GPU instancing, shadow rendering and CPU
  picking.
- This is visual suspension travel, not a sprung-mass physics solver; wheel
  rotation and continuous track motion remained outstanding (wheel rotation
  arrived in pass 19).

**Validation:** strict TypeScript checks and 28 direct runtime assertions
passed; GPU and full production build remained unverified.

## 1.6.0 — completion pass 12: particles

- Persistent, bounded visual particles replace procedural smoke and impact
  cones. Smoke, fire, dust, impact flashes and bouncing debris are emitted by
  visible actors and impacts, in separate transparent WebGL batches with depth
  testing.
- Impact objects retain identity during simulation updates to prevent repeated
  bursts. Particle state is visual only
  ([ADR-0012](../adr/0012-visual-effects-are-render-only-and-never-feed-the-simulation.md)).
- CPU simulation and geometry upload remain. Particle opacity is per batch, not
  per particle, and transparency is not depth-sorted.

**Validation:** GPU execution and production build were unverified.

## 1.6.0 — completion pass 11: component detail filtering

- Immutable CPU component faces are cached by kind, faction and component
  index; animation updates poses without rebuilding triangles.
- Screen-space component detail filtering is shared by rendering, shadow casting
  and picking; selected actors retain full detail. All actors now use the
  component batching path.
- This is component omission, not decimated mesh LOD.

**Validation:** strict renderer/picking type checking and direct runtime checks
across all catalog kinds passed. GPU performance and production/browser
execution remained unverified.

## 1.6.0 — completion pass 10: articulated part instancing

- Articulated equipment uses immutable local part meshes and per-part GPU
  instance poses in both the main and shadow passes
  ([ADR-0006](../adr/0006-static-equipment-geometry-is-gpu-instanced-per-kind-and-faction.md)).
  Picking reconstructs triangles from the same part transforms.
- Rotor, turret and infantry movement no longer requires uploading full
  animated equipment geometry each frame. Static equipment retains whole-mesh
  batching.
- CPU part generation still occurs each frame; draw-call counts and GPU
  execution have not been benchmarked. No legacy renderer was added.

**Validation:** all 46 catalog entries passed local geometry invariance checks
across changed animation states; rotor motion and strict TypeScript checks
passed. LOD, particle system, suspension and remaining simulation work were
outstanding at this pass.

## 1.6.0 — completion pass 9: shadow mapping

- Native WebGL 2 depth-texture shadow mapping replaces elliptical contact
  shadows ([ADR-0013](../adr/0013-shadows-use-a-depth-texture-shadow-map.md)).
  A 2048² light-space depth pass renders terrain and equipment (including
  instanced static meshes), followed by a filtered shadow lookup in the main
  lighting shader.
- Shadow resources are explicitly disposed. The light projection covers the
  battlefield.
- Tests cover map bounds and light-space depth ordering across the lighting
  cycle.

**Validation:** GPU execution and the full production build were unverified.
Animated instancing, LOD, particles and the remaining simulation backlog were
not completed by this pass.

## 1.6.0 — completion pass 8: fragment lighting

- WebGL 2 fragment lighting derives face normals from world-space derivatives,
  with a rotating directional light and ambient illumination. Tactical overlays
  remain unlit.
- Contact shadow offsets follow the light direction (still contact shadows, not
  shadow maps — replaced in pass 9).
- Added lighting cycle regression tests.

**Validation:** strict renderer type checking and 241 standalone lighting
samples passed; shader execution and the full production build were unverified.

## 1.6.0 — completion pass 7: GPU instancing and tactical overlays

- Immutable equipment meshes live in GPU buffers grouped by kind and faction.
  WebGL 2 instanced draws upload only position, elevation and heading per
  instance; articulated meshes still used dynamic geometry at this pass.
- GPU resources are released on disposal.
- Native WebGL screen-aligned overlays show selected/damaged actor health,
  selected loaded cargo and selected friendly movement routes. No Canvas
  fallback.

**Validation:** strict TypeScript renderer compilation passed. Headless Chromium
verification was attempted but timed out; full production build and visual
verification remained outstanding. Dynamic mesh instancing, LOD, shadow maps and
the remaining simulation backlog were not complete.

## 1.6.0 — completion pass 6: native 3D only

- WebGL 2 is required. The battlefield uses one interactive canvas, with no 2D
  renderer or preview toggle
  ([ADR-0004](../adr/0004-the-battlefield-renders-only-in-native-webgl2.md)).
- Initialisation errors are displayed explicitly.
- Ore deposits are rendered in 3D and diminish with extraction.
- Existing save compatibility is retained.
- The removed Canvas battlefield's health bars, route indicators and cargo
  labels needed replacement in the 3D UI (done in pass 7).

**Validation:** browser/GPU integration and production build were unverified.

## 1.6.0 — completion pass 5: mesh caching, contact shadows and smoke

- Immutable local equipment meshes are cached by catalog kind and team; animated
  meshes remain frame-generated to preserve picking alignment. This is CPU
  geometry caching, not GPU instancing.
- Terrain-conforming directional contact-shadow approximations and
  deterministic damage smoke for visible actors. Shadows are opaque
  approximations, not shadow maps; smoke is opaque geometry, not a full particle
  engine.

**Validation:** strict renderer TypeScript compilation passed. Browser
appearance, GPU performance, full production build and regression suite were
unverified. No claim of release completion was made.

## 1.6.0 — completion pass 4: procedural geometry for every catalog entry

- All 46 catalog entries (at that time) have procedural triangle geometry,
  including infantry, buildings and infrastructure. Infantry gait is a visual,
  velocity-dependent approximation.
- Orthographic picking intersects projected mesh triangles and resolves the
  highest world-Z surface, matching the renderer depth convention; selection
  uses actor IDs
  ([ADR-0007](../adr/0007-picking-intersects-the-same-cpu-geometry-the-renderer-draws.md)).
- This is not a perspective camera or CAD-grade geometry.

**Validation:** browser integration and full npm build were unverified.
Remaining work: suspension, GPU instancing, effects, logistics, traffic and
weather.

## 1.6.0 — completion pass 3: procedural equipment meshes

- A dedicated procedural equipment mesh module replaces the shared
  vehicle/aircraft/naval box renderer
  ([ADR-0005](../adr/0005-equipment-meshes-are-procedural-game-scale-geometry-from-public-dimensions.md)).
- Distinct hulls, wheeled versus tracked chassis, launcher pods, fixed-wing
  gunship, tandem transport rotors, ship superstructures and turret orientation
  are integrated into WebGL.
- These are stylised game meshes, not verified engineering CAD. Infantry and
  structures retained the previous primitive renderer at this pass.

**Validation:** GPU instancing, exact picking, suspension physics and browser
validation remained outstanding.

## 1.6.0 — completion pass 2: enemy production queue and campaign victory

- Enemy construction and production reserve credits in a persistent timed
  queue, wait for a powered factory where required, recheck deployment sites,
  and refund cancelled jobs when their producer is lost.
- The enemy planner prioritises grid capacity, ore infrastructure and
  production prerequisites.
- Save schema 10 reads schemas 1–9.
- Campaign victory records the result and increments wins once, enabling the
  next operation.
- Destroyed transports no longer leave permanently embarked orphan passengers.
- Initial enemy ground units and factory are placed on land.

**Validation:** strict TypeScript checks for simulation, tests (using temporary
Vitest declarations), camera and renderer passed; three direct Node runtime
regression scenarios passed. Full dependency-backed production build, Vitest and
browser testing were unverified. Rendering fidelity, particles, mobile logistics
and instancing remained unfinished.

## 1.6.0 — completion pass 1: elevation-aware picking and dynamic replanning

- Elevation-aware inverse camera projection and projected unit-centre selection
  in WebGL mode (not exact mesh ray intersection — that arrived in pass 4).
- Dynamic A* replanning around mobile units after obstruction; unreachable
  destinations no longer fall back to an unsafe direct path. Combat pursuit uses
  navigation.
- WebGL drawing is suspended when the Canvas view is active.
- Camera round-trip regression tests added.

**Validation:** full browser/build validation and remaining mesh, animation,
logistics, AI and rendering work were outstanding.

## 1.6.0 — camera rotation and render buffers

- Rotatable overhead camera in both renderers with inverse ground-coordinate
  picking.
- Static terrain GPU buffer, separate dynamic geometry buffer and conservative
  actor culling.
- Animated running-gear detail and additional aircraft cockpit and tail
  geometry.
- Enemy construction searches radial candidate sites around its headquarters
  instead of fixed map coordinates.
- Save format remains 9.
- Not implemented at this point: procedural geometry beyond primitives,
  elevated-object ray picking, true suspension, dynamic shadows, smoke,
  instancing and construction queues.

## 1.5.0 — battlefield engine iteration

- Shared camera pan, reset and wheel zoom in both renderers; ground-plane
  selection uses the inverse camera transform. Elevated mesh picking remained
  approximate.
- Independent turret heading follows simulation targets; added tank deck, APC
  rear and naval superstructure details. Meshes remain procedural
  approximations.
- WebGL projectile and expanding impact geometry use existing simulation
  events.
- Blocked moving units attempt a lateral waypoint after 1.2 seconds — local
  avoidance, not a full congestion solver.
- Enemy AI purchases missing power, refinery, factory and harvester assets at
  predefined candidate sites. Ore deliveries replace passive refinery income.
  Construction is immediate and uses game credits.
- Save version 9 accepts versions 1–8.
- Future work at this point: camera rotation, true mesh picking, suspension
  animation, smoke and dynamic shadows. Browser/GPU and full dependency-based
  build were not verified.

## 1.4.0 — experimental WebGL preview

- The default Canvas view remains available. Toggling the 3D preview shows
  native WebGL depth-tested procedural equipment boxes and a triangulated
  terrain heightfield, using the existing overhead map coordinates, basic face
  shading, rotating helicopter rotor geometry and terrain visibility shading.
  It is not a CAD-quality model library; projectile effects and full HUD
  overlays remained in the Canvas view. Browser/GPU execution had not been
  verified.
- Formation spacing uses the largest selected footprint.
- Vehicle fuel is consumed in motion and replenished at powered repair depots
  alongside ammunition.
- Enemy reinforcements require a powered factory and a finite separate budget;
  powered refineries provide abstract periodic income (replaced by ore
  deliveries in 1.5.0), and enemy vehicles receive attack orders.
- Save format 8 preserves the enemy budget and accepts versions 1–7.
- Future work at this point: dynamic rerouting, weather, detailed independent
  turret/track animation, recovery vehicles and full strategic expansion.

## 1.3.0 — equipment geometry and simulation consistency

- Dimension-derived oriented rectangular footprints and overlap checks for
  moving surface units; aircraft remain exempt. Existing overlaps can escape;
  no dynamic obstacle rerouting or full rigid-body solver yet.
- Sampled terrain line of sight affects actor detection and direct fire.
  Indirect fire may use shared detection. Fog shading remains radius-based;
  terrain occlusion applies to actor visibility, not the whole fog texture
  ([ADR-0009](../adr/0009-fog-of-war-is-derived-from-per-actor-vision-sources.md)).
- A mass/planform-based normalized ride response affects movement and path
  cost. It is not actual ground pressure, suspension travel or measured vehicle
  performance.
- Powered repair depots restore subsystem condition and suppress fires,
  including when hull health is full. The existing normalized armor model is
  retained.
- Layered 2.5D-style shadows, submarine silhouette correction, carrier deck
  markings and helicopter detail. No true 3D meshes or CAD assets.
- Save version 7 accepts versions 1–6. New geometry tests cover proportions,
  overlap, terrain visibility and ride response.

**Validation:** strict engine/renderer TypeScript checking and standalone
runtime geometry smoke checks performed. Full dependency-backed build and
official Vitest run remained unverified.

## 1.2.0 — terrain mobility, slope and scale-aware platform silhouettes

- Added `src/game/terrain.ts`, a deterministic Iron Valley terrain and elevation
  model: open grass, scrub, rocky ridge, soft mud, shoreline and water, plus a
  smooth procedural elevation field and local slope calculation. Terrain is
  fictional gameplay geography, not a surveyed real-world map
  ([ADR-0003](../adr/0003-terrain-and-weather-are-pure-functions-not-saved-state.md)).
- Movement speed responds to terrain and slope. Tracked armor, wheeled
  platforms, infantry and amphibious vehicles use different traction envelopes;
  fixed-wing and rotary aircraft are not penalised by ground materials; naval
  vessels are restricted to water and shoreline transition zones. Conventional
  ground vehicles cannot traverse water, while the AAVP7A1 analogue has a
  limited amphibious movement envelope.
- A* pathfinding weights terrain traversal cost, avoids diagonal corner cutting
  around obstacles and favours road surfaces. Movement and pathfinding use the
  same terrain classification. Road proximity gives ground units a simulation
  mobility bonus.
- The battlefield renderer displays the same terrain material zones used by
  movement. The unit inspector reports terrain class, local slope and current
  traction multiplier.
- Platform silhouettes use each reference profile's published length-to-beam
  ratio to correct their proportions. Aircraft, ground vehicles and naval
  platforms use separate legibility scales; the inspector continues to show
  physical dimensions as the authoritative reference and does not imply a
  single surveyed map scale. Added track-wheel, armor-panel, weapon-station and
  ship-superstructure details to selected models.
- Campaign save format advances to version 6. The terrain map is deterministic
  and is not serialised; save versions 1–5 remain supported and migrate their
  existing unit state.

**Terrain and modelling accuracy boundary:** terrain elevations, slope
responses, traction multipliers and road bonuses are simulation abstractions,
not geospatial survey data or manufacturer mobility test results. Real-world
dimensions remain separate from simulation scale; unavailable or classified
performance and armor data are not fabricated. Vehicle silhouette proportions
are based on public platform dimensions but remained original 2D vector
approximations, not CAD or photogrammetric models. A future 3D asset pipeline
should preserve actual variant geometry and public dimensional references.

**Validation:** added `src/game/terrain.test.ts` (terrain classification,
chassis-specific mud response, amphibious/water constraints, slope traversal
cost, aircraft terrain independence) and `src/game/modelScale.test.ts`
(dimension-derived Abrams and carrier silhouette ratios). Engine modules passed
strict TypeScript checking; runtime smoke checks covered terrain classification,
mobility coefficients, pathing/save migration and platform model syntax. Full
Vite build and official Vitest execution required installing dependencies.

## 1.1.0 — projectile combat, ammunition and subsystem damage

Replaced instant hit-point subtraction with a projectile simulation. Weapons
create independently moving rounds with travel time, target tracking for
guided weapons, fixed firing solutions for unguided rounds, visible tracers,
missiles, rockets and torpedoes, and arcing trajectories for indirect-fire
shells. Impacts create short-lived blast rings. Guided weapons update their
aimpoint in flight; unguided projectiles can miss moving targets.

### Platform-aware weapon selection

- M1A2-style MBT: 120 mm APFSDS kinetic-energy rounds.
- M2A4 Bradley: 25 mm Bushmaster primary; TOW-class anti-armor missiles as
  secondary stores against armor and structures.
- M109A7 Paladin: arcing 155 mm HE shells with area effects.
- M270A2 MLRS: rocket salvos with blast radius and indirect trajectory.
- F-16: M61A1 cannon primary; guided air-to-air missiles secondary against
  aircraft.
- A-10: GAU-8/A cannon primary; air-delivered strike stores against structures.
- AH-64E: M230 chain gun primary; Hellfire-class guided missiles against
  armored and fixed targets.
- Virginia-class submarine: Mk 48-class torpedoes against naval targets;
  Tomahawk-class land-attack missiles against structures.
- Destroyer / cruiser: naval gunfire, shipborne air-defense missiles and
  anti-submarine guided weapons selected by target class.

These are representative game loadouts mapped to the named reference variants,
not a claim that every vehicle carries every weapon simultaneously. Actual
stores vary by block, operator, mission and configuration. Magazine quantities
are simulation inventory values; values grounded in public references are
baselines, but the game does not model every individual ammunition type,
external station, tube or magazine compartment.

### Armor and subsystem effects

- Impact aspect resolves front, side, rear or roof armor zones.
- Ammunition uses a normalized penetration index and the target an armor index
  — game-scale values, not millimetres, RHA equivalence or classified
  protection data.
- Penetration and impact aspect affect damage transfer.
- Impacts can degrade engine, mobility, weapon and sensor condition. Rear
  impacts are more likely to affect the engine; side impacts mobility; frontal
  and roof impacts weapons and sensors.
- Explosive and shaped-charge impacts can start a simplified persistent fire
  that causes ongoing damage and decays over time.
- Engine and mobility damage reduce movement speed; weapon damage reduces
  firing effectiveness and rate; sensor damage reduces detection range.
- Unit inspectors show subsystem condition and separate primary and secondary
  ammunition stores.

### Ammunition and rearming

- Units have separate primary and secondary ammunition pools where their
  representative loadout has multiple weapon systems.
- Aircraft return to airfields when fuel is low or both stores are depleted;
  airfield servicing restores fuel and ammunition.
- Ground units with depleted stores seek powered repair depots; naval units
  seek friendly shipyards. Support proximity restores ammunition.
- Campaign save format advances to version 5 and preserves projectiles, unit
  subsystem condition and both ammunition pools. Older saves migrate to the new
  default loadout with serviceable subsystems.

### Validation and accuracy boundaries

- `src/game/combat.test.ts` covers ammunition profiles, armor aspect,
  penetration resolution, subsystem consequences, projectile travel and guided
  target updates.
- Engine strict TypeScript compilation and runtime integration checks covered
  projectile creation and impact, ammunition consumption, impact effects,
  platform-specific weapon selection and save migration.
- All 30 project test cases passed in a local lightweight Vitest-compatible
  harness. The official Vitest runner and Vite production build were not run
  because npm could not reach the package registry in that environment.
- Projectile speeds are game-world units per second, not real muzzle
  velocities. Armor/penetration indices and damage are game abstractions, kept
  separate from published physical data in `platforms.ts`.

## 1.0.0 — vehicle dynamics and directional armor

- Added `src/game/physics.ts` with distinct gameplay-scale mobility envelopes
  for tracked armor, wheeled vehicles, fixed-wing aircraft, rotorcraft, naval
  vessels and dismounted infantry. Movement accelerates, brakes, turns at a
  platform-class turn rate and slows while manoeuvring instead of instantly
  rotating and moving at full speed.
- Added directional armor aspects. The M1A2-style MBT has much stronger frontal
  than side or rear protection; IFVs, artillery/support vehicles, wheeled
  platforms and naval hulls have distinct coarse profiles. Infantry and aircraft
  do not receive fictional heavy-vehicle armor bonuses. (Damage resolution later
  moved to the zone/penetration model in `combat.ts`, 1.1.0;
  `armorAspectMultiplier` remains in `physics.ts` and its test.)
- Movement velocity persists with each actor; older saves initialise missing
  velocity to zero.
- Inspector telemetry shows current simulated speed, heading and the platform's
  acceleration and turn-rate coefficients. Published manufacturer speed is
  shown separately from game-scale movement.

**Physics accuracy boundary:** mobility coefficients and armor aspect
multipliers are explicit game abstractions, not manufacturer-certified
acceleration tests, armor thickness, RHA-equivalent values or classified
protection data. Real-world dimensions, masses and published speeds remain in
`platforms.ts`. Next steps identified at this build: per-surface armor data
from defensible public sources, projectile flight and impact angle,
ammunition-specific penetration, terrain friction/slope, suspension and
ground-pressure effects, and subsystem damage.

**Architecture direction recorded at this build:** keep simulation and campaign
state independent from React; progressively split catalog data, pathfinding,
combat, economy, AI, campaign and persistence into isolated modules; a future
WebGL renderer can replace Canvas without rewriting core simulation systems
([ADR-0001](../adr/0001-simulation-is-plain-typescript-independent-of-react-and-rendering.md)).

## 0.9.0 — real-platform modelling foundation

Began a reference-driven equipment library. `src/game/platforms.ts` records
public-reference designations, roles, principal dimensions, mass, crew,
propulsion, engine power where published, mobility figures where available,
weapon fit, protection concept, sensor suite, design notes and source URLs.
Profiles at this build: M1A2 SEP v3 Abrams, M2A4 Bradley, M109A7 Paladin,
M270A2 MLRS, M1128 Stryker MGS, M1127 Stryker RV, M-SHORAD Stryker, AAVP7A1,
F-16C, A-10C, AH-64E, AC-130J, CH-47F, Arleigh Burke Flight IIA, Virginia
Block V, Ticonderoga, Nimitz, LCU 1610 and Mark VI patrol craft.

`src/ui/PlatformModels.ts` added original top-down vector silhouettes with
recognisable geometry: Abrams-style tracked MBT hull, turret, barrel and track
runs; Bradley turret and missile-box cues; dismounted seven-person infantry
elements with role-specific weapons and equipment; Paladin howitzer fighting
compartment; MLRS pod pack; F-16 swept wing; A-10 straight wing and twin rear
nacelles; Apache rotor and stub wings; and distinct naval hull and
superstructure arrangements. The inspector shows the platform's reference
designation and technical data, including crew and passenger capacity where
published. Transport capacity is represented in seven-person squad slots,
separately from the real passenger count. These were original vector
approximations, not photogrammetric or CAD-accurate models.

**Accuracy policy:** real-world reference specifications are kept separate from
abstract game hit points, credits and simulation movement. Public figures vary
by variant and mission load; profiles identify the reference variant and avoid
inventing classified armor values. A missing profile means the game unit is
still fictional/generic rather than falsely claiming a real vehicle
([ADR-0002](../adr/0002-real-world-platform-data-is-reference-only-and-gameplay-values-are-disclosed-abstractions.md)).
Next realism work identified: scale-aware movement, acceleration, turning,
reverse speed, terrain mobility, armor zones, ammunition types, sensor limits
and maintenance/fuel consumption from the platform profiles.

Public reference sources listed at this build (the full current list is in
[platform references](../game-design/platform-references.md#public-sources)):
Abrams SEPv3, Bradley A4, M109A7 Paladin, F-16, A-10, AH-64E, Arleigh Burke and
Virginia class.

## Undated features

The old README's feature list described several systems that no build note
introduces, so when they arrived is not recorded: the original TypeScript
simulation with a React command interface and an HTML5 Canvas battlefield;
requisition credits, production queues, prerequisites and the power grid with
brownouts; finite ore deposits and harvesters; the infantry, ground, air and
naval rosters, structures and infrastructure; selection and move/engage orders;
waypoint A* routing; aircraft fuel, ammunition and airfield rearming; engineer
capture, repair depots and medics; infantry transports; fog of war with radar;
unit careers, the 13-rank ladder and medals; timed enemy reinforcements; and
local campaign save/load. Their current behaviour is documented in
[game design](../game-design/README.md).
