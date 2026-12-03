# ADR-0023: The renderer is a hand-written 3D engine: a pure frame plan executed by a thin WebGL 2 layer

- **Status:** Accepted
- **Date:** 2026-12-01
- **Build:** built in two steps. First, the one view-projection matrix (`src/render/math.ts`). Second, the frame plan (`src/render/plan.ts`) with its GL layer (`src/render/gl.ts`) and the draw-call and triangle budgets (`src/render/frameBudgets.ts`), which are tested in Node.

## Context

The owner's quality bar for the GA target is a current 3D title: modern
vehicles, ships and aircraft on large landscape maps, with cities built into
the terrain ([GA target](../roadmap.md#ga-target)). On 2026-12-01 the owner
decided that presentation moves to a full 3D engine written by hand in this
repository, still on native WebGL 2.

The renderer that exists is built for one overhead view:

- One oblique orthographic projection, with depth taken as `-z/200`, lives in
  `src/ui/MeshWorld.ts`. The camera is `{x, y, zoom, rotation}`, and the world
  size is a constant.
- Terrain is one static buffer of flat-coloured cells, with vegetation baked in.
- Lighting is Lambert on flat normals, with no textures. Shadows are one map
  fixed on the centre of the map.
- Fog is dark quads rebuilt every frame. Level of detail is chosen by on-screen
  size.
- No code counts draw calls or triangles, and nothing handles WebGL context loss.

A perspective camera, height-varying terrain, textures, loaded models and
cascaded shadows each change the projection, the buffers or the shaders, so
most of the existing rendering code would be replaced rather than extended.

The second pressure is testability. Frame time can only be measured in a
browser. Draw calls, triangles and instance counts can be checked in Node, but
only if the code that decides them is separate from the code that calls WebGL.
[ADR-0011](0011-vitest-unit-tests-cover-the-simulation-and-pure-render-maths.md)
keeps the test suite in Node, so a render path that touches `gl` directly
cannot be counted by a test.

## Decision

**We build the renderer as two parts in `src/render/`:**

1. **A frame plan**: pure modules. Given the presented scene and the camera,
   `planFrame` returns the draw batches, one reused instance array, and the
   counters `drawCalls`, `triangles` and `instances`. These modules touch
   neither the DOM nor WebGL.
2. **A thin GL layer**: the only code that calls `gl`. It executes a plan and
   holds the buffers, textures and shaders. Nothing else in the project calls
   `gl`.

Rules a reader can check against the code:

- `src/render/` does not import from `src/ui/` or from React.
- `src/render/` reads pure functions and types from `src/game/`. `src/game/`
  never imports from `src/render/` ([ADR-0001](0001-simulation-is-plain-typescript-independent-of-react-and-rendering.md)).
- `src/render/` receives actors only through the `PresentedScene`
  ([ADR-0022](0022-the-battlefield-is-drawn-from-interpolated-poses-of-one-presented-scene.md)).
- One view-projection matrix is used by the shaders, by the projection of world
  points onto the screen, and by picking. No second projection exists.
- Draw calls, triangles and instances are counted by the frame plan, so a test
  can fail when a plan goes over its limit.
- The engine has no rendering library, no second backend and no decoder that
  runs at runtime. It stays native WebGL 2 ([ADR-0004](0004-the-battlefield-renders-only-in-native-webgl2.md)).
- Visual effects read the simulation and never write to it ([ADR-0012](0012-visual-effects-are-render-only-and-never-feed-the-simulation.md)).
- The simulation does not read the camera, level of detail, model bounds or
  asset files. Numbers taken from models enter the simulation only as reviewed,
  checked-in data.

**Records still to come.** Four further decisions will be written with the
packages that build them, and each supersedes the records named here:

- the perspective orbit camera, which supersedes [ADR-0016](0016-view-bounded-eased-camera-zoom.md) and extends [ADR-0015](0015-pointer-driven-input-with-screen-space-selection-and-engine-validated-placement.md);
- ray picking against posed pick meshes, which supersedes [ADR-0007](0007-picking-intersects-the-same-cpu-geometry-the-renderer-draws.md) and keeps its rule that picking and drawing share the transform;
- cascaded shadows, which supersede [ADR-0013](0013-shadows-use-a-depth-texture-shadow-map.md);
- instancing by primitive and material, which supersedes [ADR-0006](0006-static-equipment-geometry-is-gpu-instanced-per-kind-and-faction.md).

Models are decided separately in [ADR-0024](0024-models-are-gltf-2-0-binaries-from-licence-cleared-sources-or-project-scripts-each-listed-in-a-checked-manifest.md).

## Consequences

- **Good:** draw-call and triangle limits become tests that run in Node and in
  `npm run check`. The GL layer stays small, so the browser-only code is
  limited to the code that calls `gl`.
- **Good:** the frame plan can be measured at large actor counts without a
  browser.
- **Cost:** the project owns the whole engine: the camera, terrain, shading,
  shadows, picking, animation, level of detail and context-loss recovery. None
  of it comes from a library, so each part needs its own tests.
- **Cost:** pure tests cannot see what the picture looks like or how long a
  frame takes. Those checks stay in a browser, and until a browser check exists
  a rendering change is not verified.
- **Cost:** the frame plan adds a layer between the presented scene and the GL
  calls, which the counts and the Node tests have to justify.
- **Limit:** at the distance an RTS camera is used, this reaches a coherent
  mid-fidelity look. It will fall short of the GA quality bar in global
  illumination, dense foliage, character animation, close-up detail and, above
  all, art consistency across models from different sources. This record
  does not claim to close that gap.
- **Rules out:** a rendering library, a WebGPU backend, a Canvas 2D fallback
  ([ADR-0004](0004-the-battlefield-renders-only-in-native-webgl2.md)), and
  runtime decoders for compressed geometry or textures.
- **Neutral:** the existing renderer keeps working until each part is replaced,
  so the picture changes in steps, not all at once.
