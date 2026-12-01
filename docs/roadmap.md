# Roadmap

Where IRONFRONT stands, what is known to be wrong, and what is still to do. This
is the only document that carries status. Delivered work is in the
[changelog](history/CHANGELOG.md); how the game behaves today is in
[game design](game-design/README.md).

IRONFRONT is an actively developed prototype, not a finished RTS. Aircraft,
cargo, mining and power-grid rules are foundational implementations that still
need extensive playtesting.

## Status — 2026-11-30

| Check | Result |
|---|---|
| `npm test` (Vitest 3) | **118 tests in 28 files, all passing** |
| Strict type check (`tsc -p . --noEmit`) | passes |
| Production bundle (`vite build`) | builds |
| Browser / GPU play-test | interface flows checked with Playwright at 1280×1024 and 1920×1080 (see [UI verification](ui/README.md#verification)); no long play-test |
| Lint | no lint script or configuration exists |
| CI, git remote, releases, licence | none |

Most build notes in the changelog say the official test run and production build
could not be performed at the time. As of this date both run locally.

## Known issues

Found in the code while writing these docs. Each is current behaviour, not a
plan.

| Issue | Where |
|---|---|
| **Pontoon bridges do nothing.** They can be built, but ground units still cannot enter water. Engineers are described as repairing bridges; that does not exist either. | `engine.ts` `cellBlocked`, catalog |
| **A produced unit can vanish.** If its producing building is destroyed before the item completes, the item is removed from the queue, the "ready for deployment" message still appears, and nothing spawns. Credits are not refunded. | `engine.ts` `step` |
| **Silent refusal** when ordering an aircraft or ship whose prerequisite is met but whose Air Command / Naval Yard is missing (for example a cruiser with a Research Lab but no Naval Yard). No credits are taken, but no message is shown. | `engine.ts` `buy` |
| **Landing craft unload onto water.** There are no beaching rules; passengers appear beside the craft wherever it is. | `engine.ts` `unloadSelected` |
| **Ships can never reach the shoreline.** Naval traction defines a shoreline value, but ships are hard-blocked north of `y = 710`, below the shore band. | `engine.ts`, `terrain.ts` |
| **Carrier and submarine flavour text over-promises.** The carrier has no air operations; the submarine has no stealth. | catalog |
| **Single shared production queue.** The build menu is split by domain, but one queue serves all four, so a slow ship blocks infantry. | `engine.ts` `step` |
| **Engineers can capture the enemy HQ**, which wins the battle instantly. Intentional or not is undecided. | `engine.ts` `step` |
| **Career fields never updated:** `deployments` is always 1, `assists` always 0. Discipline is awarded to blue units only. | `progression.ts`, `engine.ts` |
| **Fog and explored-ground marking ignore line of sight**, so the screen can look clearer than detection near ridges. | `engine.ts`, `MeshWorld.ts` |
| **The engine step is not deterministic** (variable `dt`, `Math.random` in spawn offsets and medic healing), which rules out replays and state-hash tests. | `App.tsx`, `engine.ts` |
| **Dead code:** `armorAspectMultiplier` (`physics.ts`) and `drawPlatformModel` (`PlatformModels.ts`) are referenced only by tests or nothing; the harvester's weapon profile is never used (range 0); `reverseRatio` is defined but units never reverse. | as named |

## Outstanding work

Carried forward from the "remaining work" and "remain outstanding" notes across
the build history, grouped by area. Not prioritised or scheduled.

### Simulation

- Continuous unit collision avoidance (today: overlap blocking plus replanning
  after ~1.2 s), and a convoy / traffic reservation solver beyond formation
  pacing.
- Formation refinement; rigid formation control.
- Full amphibious terrain transitions; landing-craft beaching rules.
- Naval production placement and shipyard launch lanes.
- Richer per-platform ammunition loadout variants.
- More complete armor geometry and crew/subsystem modelling: per-surface armor
  from defensible public sources, projectile impact angle, ammunition-specific
  penetration.
- Functional road-based supply and logistics networks; sustained logistics
  routing; recovery towing.
- A geographically distributed power network (today: all-or-nothing grid).
- A dimmed fog layer for explored-but-unobserved ground (explored-ground memory
  exists, but explored ground currently looks the same as observed ground).
- Faction asymmetry.
- A strategic AI economy and tactical planner (today: a fixed build-order
  planner that sends vehicles at the HQ).
- A campaign mission framework.
- Multiplayer synchronisation and replay support (both need a deterministic
  step — see the known issue above).
- Persistent soil moisture; vegetation as physical obstacles.
- Balancing.

### Rendering and presentation

- Detailed 3D assets, or an asset pipeline that preserves real variant geometry
  and public dimensional references.
- Construction animations.
- Continuous track belts and chassis roll; sprung-mass suspension physics.
- Decimated mesh LOD (today: component omission only).
- Per-particle opacity and depth-sorted transparency.
- Draw-call and GPU benchmarking; browser and GPU validation generally.
- Accessibility options.
- UI work is tracked by its owner in the [UI documentation](ui/README.md).

### Engineering

- Broader automated gameplay coverage, especially long-running battles.
- A browser smoke test that at least creates the WebGL 2 context and draws a
  frame.
- A lint script, CI, a git remote and a chosen licence.
- Continue splitting `engine.ts` (economy, AI, pathfinding, campaign and
  persistence still live in it).

## Ideas — not committed

Raised in build notes as possible next steps, never scheduled:

- Reverse driving using each chassis's defined reverse ratio.
- Sensor limits and maintenance drawn from platform profiles.
- Resource deposits that regenerate (today they are finite).
