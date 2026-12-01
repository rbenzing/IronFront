# Backlog

Work packages derived from the [roadmap](../docs/roadmap.md). The roadmap stays
the authority for project status, known issues and the GA target; this file
tracks the packages that act on it. When a package is accepted, its roadmap
item is removed and the changelog gains an entry — this file never restates
either.

**States:** `ready` → `in-progress` → `review` → `accepted`. Also `blocked`
(waiting on a dependency) and `needs-human` (see the end of this file).

## File locks

Two packages may run in parallel only if their scopes do not intersect. The
contended files:

| Lock | File | Why it is contended |
|---|---|---|
| `ENGINE` | `src/game/engine.ts` | One module owns economy, AI, pathfinding, movement, combat resolution and saves |
| `APP` | `src/ui/App.tsx` | Shell, simulation loop and HUD in one component |
| `RENDER` | `src/ui/MeshWorld.ts` | The whole WebGL renderer |
| `PKG` | `package.json`, `package-lock.json`, config files | Dependency and script changes |
| `DOCS` | `docs/**`, `README.md` | Single writer per cycle (documentation-engineer) |

A lock stays held while its package is in `review`: reviewers must read a file
that is not moving.

## Milestones toward GA

The order follows the GA target in the roadmap. Each milestone is the regression
net or the foundation for the next.

| Milestone | Outcome | Depends on |
|---|---|---|
| **M1 Foundation** | Every change is gated: lint, deterministic step, long-battle harness, benchmarks, browser smoke test; `engine.ts` split so parallel work is possible | — |
| **M2 Large landscape** | A map many times today's size plays at a measured frame budget | M1 |
| **M3 Computer opponent** | An AI that runs an economy, defends, and attacks with combined arms | M1; better on M2 |
| **M4 Cities and roads** | Road networks the simulation routes on; city structures | M2 |
| **M5 Roster and rules** | A 2020+ roster with every role working; balance pass | M3 |
| **M6 Visual fidelity** | The look of a current 3D title | **owner decisions P1 and P2 below** |
| **GA** | Stability, performance budgets met, accessibility, licence, release | all |

## Packages

Ordered by priority within each milestone. `Deps` are packages that must be
accepted first.

### M1 Foundation

| ID | Title | Agent | Locks | Deps | State |
|---|---|---|---|---|---|
| WP-001 | Lint and a single `npm run check` gate, enforcing the ADR-0001 import boundary | build-engineer | PKG | — | accepted |
| WP-002 | Production orders never fail silently: a queued unit whose producer is gone is refunded; ordering a unit without its producing building explains why | game-developer | ENGINE | — | accepted |
| WP-008 | Lint-clean source outside the engine: remove dead code (`armorAspectMultiplier`, `drawPlatformModel`) and fix the violations lint reports, without suppressions (the three in `engine.ts` ride with WP-002-R1, which holds that lock) | game-developer | APP, RENDER | WP-001 | accepted |
| WP-003a | Deterministic engine per ADR-0021: seeded saved random stream, schema 12 with stable serialization, `step()` defaulting to the 50 ms step, determinism and replay tests, lint ban on `Math.random`/`Date`/`performance` in `src/game/`. The live loop is not switched yet, so the game looks unchanged | game-developer | ENGINE, PKG | WP-002, WP-008 | accepted |
| WP-003b | Live loop runs fixed 50 ms steps **with render interpolation in the same package** (20 Hz motion without it is a visible regression); pacing function tested; verified in a browser. Brief: [briefs/WP-003b.md](briefs/WP-003b.md) | game-developer | APP, RENDER | WP-003a | accepted |
| WP-005 | Engine-step benchmark and first performance budgets (the ADR-0021 design pass measured about 81 ms per step at 114 actors in a synthetic battle — to be re-measured here) | tooling-engineer | PKG | WP-003a | accepted |
| WP-027 | Step cost stops growing steeply with actor count: visibility for target acquisition is computed once per step, not per attacker–target pair; measured with WP-005 | game-developer | ENGINE | WP-005 | accepted |
| WP-029 | Visibility at scale: a per-step visibility snapshot per team, or a precomputed height field for `lineOfSight` — both change results slightly, so designed and reviewed as a behaviour change. Target: the 200-unit budgets in [performance.md](performance.md) | game-developer (design: architect-reviewer) | ENGINE | WP-004 | blocked |
| WP-004 | Headless long-battle harness and invariants test (AI vs AI, many minutes of simulated time) | tooling-engineer | — (new files) | WP-003a, WP-027 | accepted |
| WP-012 | Browser smoke test: WebGL 2 context is created and a frame draws | tooling-engineer | PKG | WP-001 | ready |
| WP-017 | Upgrade Vitest to clear the three `npm audit` advisories (vitest 3 → current major; dev-only) | build-engineer | PKG | WP-001 | ready |
| WP-016 | Adopt the React Compiler purity rules: no ref access during render in `App.tsx` and `World.tsx` (45 findings), verified in a browser | game-developer | APP | WP-003b | blocked |
| WP-013 | Split `engine.ts`: pathfinding, economy, enemy planner, persistence into modules | game-developer (design: architect-reviewer) | ENGINE | WP-004 | blocked |

### Known defects (scheduled between milestone packages as `ENGINE` frees up)

| ID | Title | Agent | Locks | Deps | State |
|---|---|---|---|---|---|
| WP-032 | The enemy's economy no longer deadlocks: same starting credits as the player (one shared constant), and the planner cannot stall on an unaffordable item with no income. Found by WP-004: red built 0 units in two 10-minute battles | game-developer | ENGINE | WP-004 | accepted |
| WP-033 | Units with a move order do not stand still for a minute: harvesters jam against each other near ore fields and the economy stalls (seed 1, step 2400, harvester #7). Recorded as expected-failing in the long battle | game-developer | ENGINE | WP-032 | in-progress |
| WP-034 | Re-pathing does not fall off a cliff when units jam: dynamic A* scans all actors per cell; 1,000 steps go from 0.5 s to 37 s at about 29 actors (seed 7). Add a jam scenario to the benchmark | game-developer | ENGINE | WP-033 | blocked |
| WP-006 | Career record is truthful: `deployments`, `assists`, discipline for both teams | game-developer | ENGINE | WP-003a | blocked |
| WP-007 | Production queue per domain, so a ship does not block infantry | game-developer | ENGINE, APP | WP-003a | blocked |
| WP-009 | Fog and explored-ground marking respect line of sight | game-developer | ENGINE, RENDER | WP-003a | blocked |
| WP-010 | Pontoon bridges carry ground units across water | game-developer | ENGINE | WP-003a | blocked |
| WP-011 | Ships reach the shoreline; landing craft beach before unloading | game-developer | ENGINE | WP-010 | blocked |
| WP-014 | Dimmed fog layer for explored-but-unobserved ground | game-developer | RENDER | WP-009 | blocked |
| WP-018 | Enemy build queue cannot stall when every candidate site is blocked (found in WP-002) | game-developer | ENGINE | WP-003a | blocked |
| WP-019 | Engine messages are a short log with priority, not one slot that combat chatter overwrites (found in WP-002 review: a refund notice survived 8 of 60 steps under fire) | game-developer | ENGINE, APP | WP-003a | blocked |
| WP-028 | A save taken while a structure is awaiting placement does not lose its credits (`buy` charges before placement; `restore` clears `placement`) — found by reading in the ADR-0021 design pass, reproduced by the long-battle harness | game-developer | ENGINE | WP-003a | ready |
| WP-025 | Build cards lock, with the reason, when the producing building is missing (found in WP-002 review: `App.tsx` checks prerequisites and credits only) | game-developer | APP | WP-003a | blocked |

### M2 Large landscape

| ID | Title | Agent | Locks | Deps | State |
|---|---|---|---|---|---|
| WP-020 | World size is data on the terrain layout, not a constant: engine bounds, camera, fog grid, renderer and saves read it | game-developer (design: architect-reviewer) | ENGINE, RENDER | WP-013 | blocked |
| WP-021 | Spatial index for target acquisition, collision and vision queries, measured against WP-005's benchmark | game-developer | ENGINE | WP-020 | blocked |
| WP-022 | Pathfinding that scales: hierarchical or budgeted A* with a per-step time budget | game-developer (research-analyst first) | ENGINE | WP-021 | blocked |
| WP-023 | Terrain and static geometry in chunks with view culling | game-developer | RENDER | WP-020 | blocked |
| WP-024 | A large seeded landscape (at least 16× today's area) playable at the frame budget, with a long-battle test on it | game-developer, qa-expert | ENGINE, RENDER | WP-021, WP-022, WP-023 | blocked |

### M3 – M5

Decomposed when M1 is accepted; listed so the order is visible.

| ID | Title | Milestone | Deps |
|---|---|---|---|
| WP-015 | Strategic and tactical enemy planner beyond the fixed build order (research first) | M3 | WP-013 |
| WP-030 | Roads as a network the simulation routes and supplies on | M4 | WP-022 |
| WP-031 | City structures and the rules for building them | M4 | WP-030, owner decision P3 |
| WP-040 | Roster audit against a 2020+ era; carrier air operations and submarine stealth | M5 | owner decision D2 |

## Needs a human decision

Not scheduled until answered. P-questions shape the GA target itself.

| # | Question | Why it cannot be resolved from the repository |
|---|---|---|
| P1 | **Platform for GA:** stay in the browser on the hand-written WebGL 2 renderer, or move presentation to a full 3D engine? | The quality bar named for GA is an engine-built 3D title. The simulation is engine-independent TypeScript (ADR-0001), so M1–M5 are valid either way; M6 is not. Supersedes ADR-0004 if changed |
| P2 | **Where does the art come from** — authored or purchased models, or procedural geometry only? | Agents can write procedural meshes and shaders; they cannot author production models. Supersedes ADR-0005 if changed |
| P3 | **Cities:** does the player build them (a civilian layer with its own economy), or are they map features to fight over and through? | "Cities could be built" reads either way and the two are very different games |
| D1 | Is an engineer capturing the enemy HQ meant to win instantly? | Roadmap records it as undecided |
| D2 | Carrier air operations and submarine stealth: build them, or correct the flavour text? | Scope call; assumed "build" under the GA roster target unless told otherwise |
| D3 | Which licence? Create a git remote and CI? | Needs the owner's choice, an account and permissions |
| D4 | Faction asymmetry and a campaign mission framework: in GA or after? | Scope call. Multiplayer is out of the GA target as stated |
| D5 | Enemy starting credits were raised to match the player's (WP-032) so the opponent can function. Keep parity, or replace with difficulty levels? | Balance choice made to fix a defect; the owner may prefer another rule |
