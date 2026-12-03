# System overview

How IRONFRONT is put together: what owns state, what runs each frame, and how a
click becomes a simulation order. For where each file lives see the
[module map](module-map.md); for why it is shaped this way see the
[decision records](../adr/README.md).

## Two halves: simulation and presentation

```
src/
  game/   simulation — plain TypeScript, no React, no DOM, no WebGL
  ui/     presentation — React shell, input, the renderer's shell, picking
  render/ the 3D engine — frame plan, WebGL 2 layer, camera, meshes, lighting
  main.tsx  mounts <App/> into #root
```

**The rule:** `src/game/` never imports from `src/ui/`. The one exception today is
a test, `src/game/modelScale.test.ts`, which imports `platformModelScale` from
`src/ui/PlatformModels.ts`. The UI reads simulation state directly and calls
`GameEngine` methods; nothing flows the other way. See
[ADR-0001](../adr/0001-simulation-is-plain-typescript-independent-of-react-and-rendering.md).

The simulation owns all gameplay state: actors, projectiles, impact effects, ore
fields, credits, the build queue, the enemy economy and the campaign record. The
presentation owns only view state: the camera, the selection marquee, the
placement preview, particles and the GPU resources.

## The frame

Two `requestAnimationFrame` loops run side by side.

**Simulation loop** (`src/ui/App.tsx`, through `advanceFrame` in
`src/ui/presentation.ts`). Each frame banks the elapsed wall time, clamped to
**50 ms** and scaled by the game speed, in a pure function (`pace` in
`src/ui/simPacing.ts`). The simulation then runs only whole **50 ms** steps,
`engine.step(SIM_STEP_MS)`, so the engine always sees the same step size. Each frame's
wall time is clamped to one step before the speed applies, so a long frame runs
at most ⌈game speed⌉ steps and the time it lost is not made up later ([ADR-0021](../adr/0021-the-simulation-advances-in-fixed-50-ms-steps-with-a-saved-seeded-random-stream.md)).
Pause and the menus bank nothing. The banked remainder is presentation state held
per game and is never saved. The loop then bumps a React state counter, so the
whole shell re-renders every frame.

**Render loop** (`src/ui/World.tsx`). The canvas component starts its own
`requestAnimationFrame` loop. Each frame it draws through a `PresentedScene`
(`src/ui/presentation.ts`): the actors and projectiles are posed between their
poses before the latest step and their live poses, at the banked fraction
`alpha`, and the renderer draws those posed copies with the effects, vision
sources and ore fields it is given ([ADR-0022](../adr/0022-the-battlefield-is-drawn-from-interpolated-poses-of-one-presented-scene.md)).
The props reach the loop through refs, so it always reads the newest values
without being restarted.

### Inside `GameEngine.step(dt)`

`src/game/engine.ts`, in order:

1. Advance the simulation clock (`tick`, in milliseconds) and age impact effects.
2. Advance the head of the player's build queue — only while the power grid is
   online. A finished item spawns next to its producing building.
3. Logistics vehicles restock at depots and pick a vehicle to service.
4. Compute formation speed caps (slowest member sets the pace).
5. For every actor: fire damage, harvester behaviour, movement along its A*
   path (with collision checks, back-off and blocked-route replanning), fuel and
   ammunition use and resupply, service experience and promotion, engineer
   capture, repair-depot healing, medic healing, then target acquisition and
   firing.
6. Advance every projectile; resolve impacts (armor zone, penetration, splash,
   subsystem damage, kills and experience).
7. Remove destroyed actors, and any passengers inside a destroyed transport.
8. Check victory (a side without a Command HQ loses), then advance the enemy
   build queue and, every ~9.5 s after the first 14 s, run the enemy planner.
   Sandbox games skip all three ([sandbox](../game-design/sandbox.md)).

### Determinism, honestly

The engine is deterministic under a fixed step
([ADR-0021](../adr/0021-the-simulation-advances-in-fixed-50-ms-steps-with-a-saved-seeded-random-stream.md)):

- All randomness comes from one seeded stream whose state is saved
  (`src/game/random.ts`; the state is held by `GameEngine` in `engine.ts`).
  Lint bans `Math.random`, `Date`, `performance` and `crypto` under `src/game/`.
- `step()` advances by `SIM_STEP_MS` (50 ms) when called without an argument, and
  the live loop calls it with nothing else. Two engines with the same seed and the
  same calls give the same saved state, and a restored game continues exactly as
  an uninterrupted one does.
- Each new campaign and sandbox draws its seed in the UI (`src/ui/newGame.ts`);
  the engine only receives the number. A loaded game keeps the seed it was saved
  with.
- The live session is reproducible on one build and one JavaScript engine: from
  its seed and the calls made at each step. No replay recorder exists yet; no
  command log is written, so a session cannot be replayed from the game. That is
  outstanding work in the [roadmap](../roadmap.md).
- Presentation state (the banked time and `alpha`) is never saved and never read by
  `src/game/`, so it cannot change the simulation.
- The promise covers one build on one JavaScript engine. Floating-point and
  trigonometric results can round differently in other browsers, so a save is
  not guaranteed to continue identically there.

Terrain, elevation, slope, weather and vegetation placement are pure functions
of position and simulation time for the active terrain layout
([ADR-0003](../adr/0003-terrain-and-weather-are-pure-functions-not-saved-state.md)),
and the particle system and vegetation use seeded generators.

## Data flow: GameEngine → React → WebGL

```
GameEngine (React state in App.tsx; replaced on new campaign, load or sandbox)
   │  step(SIM_STEP_MS) mutates actors, projectiles, effects, economy
   │  presentation (per game) captures each actor's and shot's pose before a step
   ▼
App.tsx re-renders every frame
   │  passes engine.visibleActors, visibleProjectiles, visibleEffects,
   │  visionSources, oreFields, simulation tick, placement preview,
   │  and the game's presentation (banked fraction alpha)
   ▼
World.tsx copies props into refs; its render loop calls PresentedScene.draw
   │  poses the actors and shots at alpha into the scene's own lists
   ▼
MeshWorld.ts draw(): advance particles, then
render/plan.ts planFrame(): build per-frame geometry (fog cells, projectiles,
ore, articulated part poses) and the batches of every pass, with counts
→ render/gl.ts execute(): shadow depth pass → main lit pass
(static terrain buffer, instanced equipment, dynamic geometry)
→ transparent particle batches → screen-aligned tactical overlays
```

The renderer receives only the scene's posed copies, never the engine's actors.
Picking reads the same posed lists: `PresentedScene.pick` calls the shared CPU
picking function on the lists the renderer just drew, so the unit a click selects
is the unit drawn at that point ([ADR-0007](../adr/0007-picking-intersects-the-same-cpu-geometry-the-renderer-draws.md),
[ADR-0022](../adr/0022-the-battlefield-is-drawn-from-interpolated-poses-of-one-presented-scene.md)).
Box selection and commands still use the engine's real positions, so a fast unit
at the edge of a box can differ from its drawn position by up to one step.

Fog of war is applied **before** rendering: `App.tsx` hands the renderer only
the actors, projectiles and effects the player's side can see (see
[fog of war](../game-design/fog-of-war.md)). The renderer additionally shades
20 × 20 world-unit cells — by vision radius, or by the engine's explored-ground
grid where the UI supplies it.

## Input path

All battlefield input arrives at the `<canvas>` in `World.tsx`. The
[UI documentation](../ui/README.md) is authoritative for bindings.

| Input | Path |
| ----- | ---- |
| LMB click | `pickMesh` (CPU triangle intersection, `MeshPicking.ts`) → `onSelect` → `engine.selectById` (a miss passes an ID that matches nothing, so the selection clears unless Shift is held) |
| LMB drag | marquee in screen space → `onAreaSelect` → `engine.selectInArea` with a containment test on each unit's marquee point (the centroid of its drawn vertices), so what is in the box is what is drawn |
| LMB in placement mode | `onPlace` → `engine.place`; dragged with a line kind → `onPlaceLine` → `engine.placeLine` |
| RMB | `onCommand` → `engine.command` (formation move / engage); in placement mode → `engine.cancelPlacement` |
| Wheel, middle-drag, arrow keys, rotate and tilt keys | camera only (`render/Camera.ts`, `ui/worldInput.ts`), never reaches the engine |

Screen points become ground points through `screenToGround`: a ray from the eye
through the pixel (`screenRay`) is marched against the drawn terrain surface
(`rayTerrain`), so a click lands on the ground that is drawn there. The camera
and view used are those of the frame on screen. Keyboard shortcuts that affect the game
(`A`, `Space`, `Ctrl+S`, `Esc`) are handled in `App.tsx`. The full bindings
reference belongs to the [UI documentation](../ui/README.md).

## World coordinates

The battlefield is **1240 × 900 world units**, origin top-left, `y` increasing
southward. Land runs to `y ≈ 676`, a shoreline band to `y = 700`, and open water
below that. Simulation distances, speeds and ranges are all in these units;
real-world metres and km/h appear only in the reference data shown in the
inspector. See [terrain, weather and mobility](../game-design/terrain-weather-mobility.md).

## Persistence

`GameEngine.serialize()` writes the whole simulation state as JSON with a schema
`version`; `restore()` accepts every earlier version and fills missing fields
with defaults. The saved state includes the state of the seeded random stream,
so a restored game continues as it would have uninterrupted
([ADR-0021](../adr/0021-the-simulation-advances-in-fixed-50-ms-steps-with-a-saved-seeded-random-stream.md)). The UI stores it in `localStorage` under the key
`ironfront-save-v1`, through `src/ui/storage.ts`.
Terrain is not saved; it is recomputed from the layout the game was started with
(the campaign map, or a sandbox seed, per [ADR-0020](../adr/0020-sandbox-mode-with-seeded-terrain-layouts.md)). See
[ADR-0010](../adr/0010-saves-are-versioned-json-in-localstorage-migrated-on-load.md).
