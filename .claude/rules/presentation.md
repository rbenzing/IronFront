---
paths:
  - "src/ui/**"
  - "src/main.tsx"
  - "src/style.css"
---

# Presentation rules (`src/ui/`)

- The battlefield renders only in native WebGL 2 with hand-written shaders — no
  rendering library and no Canvas 2D fallback (ADR-0004).
- The UI reads simulation state and calls `GameEngine` methods. Gameplay state
  and rules never live in a component.
- Particles, lighting, suspension and other effects are render-only and never
  feed back into the simulation (ADR-0012).
- Picking intersects the same CPU geometry the renderer draws (ADR-0007). Change
  the shared function, never one side.
- Equipment is procedural geometry, GPU-instanced per kind and faction
  (ADR-0005, ADR-0006). Release GPU resources you create.
- The command interface must fit 1280×1024 with no page scroll (ADR-0014).
- Persistence goes through `storage.ts` only (ADR-0018).
- Pure maths (camera, mesh generation, picking, lighting, shadow matrix,
  particles) gets a Vitest test. Anything that needs a GPU is verified in a
  browser and the report says exactly what was looked at.
