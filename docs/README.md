# IRONFRONT documentation

Find your question; the link is the one place that answers it.

| I want to know… | Go to |
| --- | --- |
| What is the game, and what is it trying to be? | [game-design/overview.md](game-design/overview.md) |
| How is it built, and how does a frame run? | [architecture/overview.md](architecture/overview.md) |
| Why is it built that way? | [adr/README.md](adr/README.md) |
| What is built, what is broken, what is next? | [roadmap.md](roadmap.md) |
| What changed in each build? | [history/CHANGELOG.md](history/CHANGELOG.md) |
| How does the interface work, and what are all the controls? | [ui/README.md](ui/README.md) |

## Every document

### Architecture — how it is built

- [architecture/README.md](architecture/README.md) — index for this folder.
- [architecture/overview.md](architecture/overview.md) — simulation vs
  presentation split, the two frame loops, what `GameEngine.step` does, data
  flow to React and WebGL, the input path, coordinates, persistence.
- [architecture/module-map.md](architecture/module-map.md) — every source file,
  what it owns, what it depends on.
- [architecture/testing.md](architecture/testing.md) — what the test suite
  covers, what it does not, how to write a test.
- [architecture/assets.md](architecture/assets.md) — how to add a 3D model:
  where its files go, the manifest, the build command, the licence rules, the
  gate.

### Decision records — why it is built that way

- [adr/README.md](adr/README.md) — index of all records and the rules for
  adding one.
- [adr/0000-template.md](adr/0000-template.md) — template for a new record.
- [adr/0001](adr/0001-simulation-is-plain-typescript-independent-of-react-and-rendering.md) — the simulation is plain TypeScript, independent of React and the renderer.
- [adr/0002](adr/0002-real-world-platform-data-is-reference-only-and-gameplay-values-are-disclosed-abstractions.md) — real-world platform data is reference only; gameplay values are disclosed abstractions.
- [adr/0003](adr/0003-terrain-and-weather-are-pure-functions-not-saved-state.md) — terrain and weather are pure functions, not saved state.
- [adr/0004](adr/0004-the-battlefield-renders-only-in-native-webgl2.md) — the battlefield renders only in native WebGL 2.
- [adr/0005](adr/0005-equipment-meshes-are-procedural-game-scale-geometry-from-public-dimensions.md) — equipment meshes are procedural, game-scale geometry from public dimensions.
- [adr/0006](adr/0006-static-equipment-geometry-is-gpu-instanced-per-kind-and-faction.md) — equipment geometry is GPU-instanced per kind and faction.
- [adr/0007](adr/0007-picking-intersects-the-same-cpu-geometry-the-renderer-draws.md) — picking intersects the same geometry the renderer draws.
- [adr/0008](adr/0008-pathfinding-is-grid-a-star-on-a-stable-binary-heap.md) — pathfinding is terrain-weighted grid A* on a stable binary heap.
- [adr/0009](adr/0009-fog-of-war-is-derived-from-per-actor-vision-sources.md) — fog of war comes from per-actor vision sources with line of sight.
- [adr/0010](adr/0010-saves-are-versioned-json-in-localstorage-migrated-on-load.md) — saves are versioned JSON in localStorage.
- [adr/0011](adr/0011-vitest-unit-tests-cover-the-simulation-and-pure-render-maths.md) — Vitest covers the simulation and pure renderer maths.
- [adr/0012](adr/0012-visual-effects-are-render-only-and-never-feed-the-simulation.md) — visual effects never feed the simulation.
- [adr/0013](adr/0013-shadows-use-a-depth-texture-shadow-map.md) — shadows use a depth-texture shadow map.
- [adr/0014](adr/0014-viewport-fit-command-interface-with-a-1280x1024-minimum.md) — viewport-fit command interface with a 1280×1024 minimum.
- [adr/0015](adr/0015-pointer-driven-input-with-screen-space-selection-and-engine-validated-placement.md) — pointer-driven battlefield input with screen-space selection and engine-validated placement.
- [adr/0016](adr/0016-view-bounded-eased-camera-zoom.md) — view-bounded, eased camera zoom (superseded by 0025).
- [adr/0017](adr/0017-explored-terrain-memory-for-fog-of-war.md) — persistent explored-terrain memory for fog of war.
- [adr/0018](adr/0018-title-and-pause-menus-with-a-single-local-persistence-module.md) — title and pause menus with a single local persistence module.
- [adr/0019](adr/0019-mission-guide-derived-from-game-state.md) — mission guide derived from game state.
- [adr/0020](adr/0020-sandbox-mode-with-seeded-terrain-layouts.md) — sandbox mode with seeded terrain layouts.
- [adr/0021](adr/0021-the-simulation-advances-in-fixed-50-ms-steps-with-a-saved-seeded-random-stream.md) — the simulation advances in fixed 50 ms steps with a seeded random stream saved in the game state.
- [adr/0022](adr/0022-the-battlefield-is-drawn-from-interpolated-poses-of-one-presented-scene.md) — the battlefield is drawn from poses interpolated between simulation steps, from one presented scene shared by the renderer and picking.
- [adr/0023](adr/0023-the-renderer-is-a-hand-written-3d-engine-a-pure-frame-plan-executed-by-a-thin-webgl2-layer.md) — the renderer is a hand-written 3D engine: a pure frame plan executed by a thin WebGL 2 layer.
- [adr/0024](adr/0024-models-are-gltf-2-0-binaries-from-licence-cleared-sources-or-project-scripts-each-listed-in-a-checked-manifest.md) — models are glTF 2.0 binaries from licence-cleared sources or project scripts, each listed in a checked manifest.
- [adr/0025](adr/0025-the-battlefield-is-viewed-through-a-perspective-orbit-camera.md) — the battlefield is viewed through a perspective orbit camera.

### Game design — what the game asks of the player

- [game-design/README.md](game-design/README.md) — index for this folder.
- [game-design/overview.md](game-design/overview.md) — pitch, pillars, core loop,
  win and loss.
- [game-design/units.md](game-design/units.md) — roster and stats, who can
  engage whom, transports, special roles.
- [game-design/economy.md](game-design/economy.md) — credits, power, ore,
  production, construction, the enemy economy.
- [game-design/combat.md](game-design/combat.md) — targeting, projectiles,
  armor and penetration, subsystem damage, resupply.
- [game-design/career.md](game-design/career.md) — experience, ranks, medals.
- [game-design/campaign.md](game-design/campaign.md) — operations and what
  carries over.
- [game-design/terrain-weather-mobility.md](game-design/terrain-weather-mobility.md)
  — terrain, traction, weather, vehicle dynamics, collisions, formations.
- [game-design/fog-of-war.md](game-design/fog-of-war.md) — vision and
  detection.
- [game-design/sandbox.md](game-design/sandbox.md) — the free-build sandbox
  mode and how its rules differ from the campaign.
- [game-design/platform-references.md](game-design/platform-references.md) —
  real-platform references, accuracy policy, sources.

### Status and history

- [roadmap.md](roadmap.md) — current status, known issues, outstanding work,
  uncommitted ideas.
- [history/CHANGELOG.md](history/CHANGELOG.md) — every build from 0.9.0 to the
  1.6.0 completion passes, newest first.

### Interface

- [ui/README.md](ui/README.md) — screens, layout, interaction model, full
  controls reference, onboarding, options, visual language, accessibility.

## Rules that keep this set useful

- **One fact, one place.** Link instead of restating. Game values belong to the
  code; the design pages quote them with a date and defer to the code.
- **Design pages describe what exists.** Anything not built goes in the
  [roadmap](roadmap.md), labelled as such.
- **Status lives only in the roadmap; history only in the changelog.**
- **Accepted decision records are not rewritten** — they are superseded. See
  [adr/README.md](adr/README.md).
- **Links between documents are relative**, and every one must resolve to a
  file in this repository. External links are only for outside sources.

Back to the [project README](../README.md).
