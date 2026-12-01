# ADR-0001: The simulation is plain TypeScript, independent of React and the renderer

- **Status:** Accepted
- **Date:** 2026-11-30 (recorded retroactively)
- **Build:** stated as the architecture direction at Build 1.0.0; held since

## Context

IRONFRONT started with a React command interface and an HTML5 Canvas 2D
battlefield. Even then the intention was to move to a 3D renderer later, and to
grow the simulation (pathfinding, combat, economy, AI, campaign, persistence)
for a long time. If simulation state lived in React components or was entangled
with drawing code, every renderer change would risk gameplay, and gameplay could
only be tested through a browser.

The README's "Architecture direction" for Build 1.0.0 put it plainly: keep
simulation and campaign state independent from React, split the simulation into
isolated modules, and let a future WebGL renderer replace Canvas without
rewriting core systems. That later happened: Builds 1.4.0–1.6.0 replaced the
Canvas renderer entirely, and the simulation did not have to change shape.

## Decision

All gameplay state and rules live in `src/game/`, in plain TypeScript with no
imports from React, the DOM, WebGL or `src/ui/`. `GameEngine` is the single
owner of that state; the UI reads it and calls its methods. Simulation time
advances only through `GameEngine.step(dt)`.

Rule: **no file in `src/game/` imports from `src/ui/`, React or browser APIs**
(tests excepted — `modelScale.test.ts` currently imports a UI helper).

## Consequences

- The renderer could be replaced wholesale (Canvas 2D → WebGL 2) with no
  simulation rewrite.
- The simulation is unit-testable in Node by constructing a `GameEngine` and
  calling `step()`; most of the test suite does exactly that.
- The UI re-renders the whole React shell every frame to pick up mutated engine
  state. That is simple but does all reconciliation work 60 times a second.
- `GameEngine` is one large class in one file (`engine.ts`). The intended split
  into isolated modules is only partly done: combat, terrain, physics, weather,
  logistics, formations and progression are separate, but economy, AI,
  pathfinding, campaign and persistence still live in the engine.
- Independence is not determinism: the step uses a variable `dt` and
  `Math.random()`, so identical inputs do not guarantee identical battles.
