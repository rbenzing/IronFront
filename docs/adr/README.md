# Architecture decision records

Each record captures **one decision, the pressure that forced it, and what it
cost**, in the [Michael Nygard format](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions):
Status, Context, Decision, Consequences. A record is a log entry, not a
description of the present system — for that, read the
[architecture docs](../architecture/README.md).

Records 0014–0020 record the interface overhaul, explored-terrain memory and sandbox mode, decided on 2026-11-30.
Records 0001–0013 were written retroactively on 2026-11-30 from the build
history in [the changelog](../history/CHANGELOG.md) and from the code as it
stood that day. Each one names the build where the decision took effect.

## Index

| ADR | Decision | Status |
| --- | -------- | ------ |
| [0000](0000-template.md) | Template — copy this to start a new record | — |
| [0001](0001-simulation-is-plain-typescript-independent-of-react-and-rendering.md) | The simulation is plain TypeScript, independent of React and the renderer | Accepted |
| [0002](0002-real-world-platform-data-is-reference-only-and-gameplay-values-are-disclosed-abstractions.md) | Real-world platform data is reference only; gameplay values are disclosed abstractions | Accepted |
| [0003](0003-terrain-and-weather-are-pure-functions-not-saved-state.md) | Terrain and weather are pure functions of position and simulation time, not saved state | Superseded by 0020 (terrain) |
| [0004](0004-the-battlefield-renders-only-in-native-webgl2.md) | The battlefield renders only in native WebGL 2, with no Canvas 2D fallback | Accepted |
| [0005](0005-equipment-meshes-are-procedural-game-scale-geometry-from-public-dimensions.md) | Equipment meshes are procedural, game-scale geometry proportioned from public dimensions | Accepted |
| [0006](0006-static-equipment-geometry-is-gpu-instanced-per-kind-and-faction.md) | Equipment geometry lives in GPU buffers, instanced per kind and faction | Accepted |
| [0007](0007-picking-intersects-the-same-cpu-geometry-the-renderer-draws.md) | Selection picking intersects the same CPU geometry the renderer draws | Accepted |
| [0008](0008-pathfinding-is-grid-a-star-on-a-stable-binary-heap.md) | Ground and naval pathfinding is terrain-weighted grid A* on a stable binary heap | Accepted |
| [0009](0009-fog-of-war-is-derived-from-per-actor-vision-sources.md) | Fog of war is derived from per-actor vision sources, with terrain line of sight | Accepted |
| [0010](0010-saves-are-versioned-json-in-localstorage-migrated-on-load.md) | Campaign saves are versioned JSON in localStorage, migrated on load | Accepted |
| [0011](0011-vitest-unit-tests-cover-the-simulation-and-pure-render-maths.md) | Vitest unit tests cover the simulation and the pure renderer maths; nothing runs in a browser | Accepted |
| [0012](0012-visual-effects-are-render-only-and-never-feed-the-simulation.md) | Visual effects are render-only state and never feed back into the simulation | Accepted |
| [0013](0013-shadows-use-a-depth-texture-shadow-map.md) | Shadows use a single depth-texture shadow map over the whole battlefield | Accepted |
| [0014](0014-viewport-fit-command-interface-with-a-1280x1024-minimum.md) | Viewport-fit command interface with a 1280×1024 minimum | Accepted |
| [0015](0015-pointer-driven-input-with-screen-space-selection-and-engine-validated-placement.md) | Pointer-driven battlefield input with screen-space selection and engine-validated placement | Accepted |
| [0016](0016-view-bounded-eased-camera-zoom.md) | View-bounded, eased camera zoom | Superseded by ADR-0025 |
| [0017](0017-explored-terrain-memory-for-fog-of-war.md) | Persistent explored-terrain memory for fog of war | Accepted |
| [0018](0018-title-and-pause-menus-with-a-single-local-persistence-module.md) | Title and pause menus with a single local persistence module | Accepted |
| [0019](0019-mission-guide-derived-from-game-state.md) | Mission guide derived from game state | Accepted |
| [0020](0020-sandbox-mode-with-seeded-terrain-layouts.md) | Sandbox mode with seeded terrain layouts | Accepted |
| [0021](0021-the-simulation-advances-in-fixed-50-ms-steps-with-a-saved-seeded-random-stream.md) | The simulation advances in fixed 50 ms steps with a seeded random stream saved in the game state | Accepted |
| [0022](0022-the-battlefield-is-drawn-from-interpolated-poses-of-one-presented-scene.md) | The battlefield is drawn from poses interpolated between simulation steps, from one presented scene shared by the renderer and picking | Accepted |
| [0023](0023-the-renderer-is-a-hand-written-3d-engine-a-pure-frame-plan-executed-by-a-thin-webgl2-layer.md) | The renderer is a hand-written 3D engine: a pure frame plan executed by a thin WebGL 2 layer | Accepted |
| [0024](0024-models-are-gltf-2-0-binaries-from-licence-cleared-sources-or-project-scripts-each-listed-in-a-checked-manifest.md) | Models are glTF 2.0 binaries from licence-cleared sources or project scripts, each listed in a checked manifest | Proposed |
| [0025](0025-the-battlefield-is-viewed-through-a-perspective-orbit-camera.md) | The battlefield is viewed through a perspective orbit camera | Accepted |

New records continue from **0026**; append a row to the end of this table for
each.

## Rules

- **One decision per record.** A record that decides three things cannot be
  superseded cleanly.
- **Numbers are permanent.** Take the next free number (currently **0026**).
  Never reuse, renumber or fill a gap.
- **Accepted records are not rewritten.** A changed decision gets a new record
  that supersedes the old one; the old one's status becomes
  `Superseded by ADR-NNNN` and is otherwise left alone. Typos and broken links
  may be fixed; reasoning may not.
- **Status** is one of `Proposed`, `Accepted`, `Superseded by ADR-NNNN`,
  `Deprecated`.
- **Write the title as the decision** ("Saves are versioned JSON in
  localStorage"), not the topic ("Persistence").

To add one: copy [0000-template.md](0000-template.md), fill it in, and add a row
to the index above.

Back to the [documentation index](../README.md).
