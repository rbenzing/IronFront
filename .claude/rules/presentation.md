---
paths:
  - "src/ui/**"
  - "src/render/**"
  - "src/main.tsx"
  - "src/style.css"
---

# Presentation rules (`src/ui/` and `src/render/`)

- The battlefield renders only in native WebGL 2 with hand-written shaders — no
  rendering library and no Canvas 2D fallback (ADR-0004).
- **Two folders.** `src/render/` is the 3D engine (ADR-0023): it reads
  `src/game/` and imports neither `src/ui/` nor React. `src/ui/` is the React
  shell and imports the engine. Lint enforces both directions.
- **Plan, then execute.** `planFrame` (`src/render/plan.ts`) is pure: it turns
  the scene and camera into draw batches and counters and touches neither the
  DOM nor WebGL. `src/render/gl.ts` is the only code that calls `gl` for the
  battlefield. A change to what is drawn goes in the plan; a change to how it
  is issued goes in the GL layer.
- **One projection.** `viewProjection` (`src/render/math.ts`) feeds the shader,
  `projectPoint` and picking. Never write the projection a second time.
- **Frame budgets** live in `src/render/frameBudgets.ts` and asset budgets in
  `src/render/assetBudgets.ts`. A plan over budget fails a test.
- The UI reads simulation state and calls `GameEngine` methods. Gameplay state
  and rules never live in a component.
- Particles, lighting, suspension and other effects are render-only and never
  feed back into the simulation (ADR-0012).
- Picking intersects the same CPU geometry the renderer draws (ADR-0007). Change
  the shared function, never one side.
- Equipment is procedural geometry, GPU-instanced (ADR-0005, ADR-0006) until
  loaded models replace it kind by kind (ADR-0024). Release GPU resources you
  create.
- Terrain geometry is built when a renderer is opened, after `setTerrain`.
  Never cache it across renderers: a new game may be on a different map.
- The command interface must fit 1280×1024 with no page scroll (ADR-0014).
- Persistence goes through `storage.ts` only (ADR-0018).
- **Tests.** Pure maths and the frame plan get Vitest tests; the GL layer is
  tested against the recording context in `src/render/glRecorder.ts`, which
  snapshots the state behind every draw. Anything that needs a real GPU is
  verified in a browser, and the report says exactly what was looked at. No
  per-frame allocation in loops you add; the fast suite's budget is about 10 s
  in total.
