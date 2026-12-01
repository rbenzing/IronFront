# ADR-0011: Vitest unit tests cover the simulation and the pure renderer maths; nothing runs in a browser

- **Status:** Accepted
- **Date:** 2026-11-30 (recorded retroactively)
- **Build:** Vitest is the listed test runner in every documented build; renderer helpers tested from 1.6.0

## Context

The project is built with Vite, and the simulation is plain TypeScript
([ADR-0001](0001-simulation-is-plain-typescript-independent-of-react-and-rendering.md)).
Most of the risk is in gameplay rules — economy, combat, routing, saves — which
can be exercised without a browser. The renderer is harder: WebGL output cannot
be checked in Node, and the changelog records repeated attempts at browser and
GPU validation that could not be completed (a headless Chromium attempt in
completion pass 7 timed out).

## Decision

Vitest is the only test runner. Tests are `*.test.ts` files beside the code and
run in Node with `npm test`.

- Simulation tests drive a real `GameEngine`.
- Renderer tests cover only pure functions that both drawing and picking share
  (camera, meshes, detail filtering, picking, lighting, shadow matrix,
  particles, suspension), so the parts most likely to drift are pinned down
  without a GPU.
- Shaders, React components and visual output are not automatically tested.

## Consequences

- Fast, dependency-light tests that share Vite's TypeScript handling.
- Visual regressions, WebGL errors and frame-rate problems are found only by
  playing the game.
- See the [testing strategy](../architecture/testing.md) for coverage and the
  gaps.
