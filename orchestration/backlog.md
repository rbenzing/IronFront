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
| **M4 Generated cities and roads** | Seeded cities and road networks generated into the landscape; units move through them and buildings can be destroyed (owner decision P3) | M2; design WP-043 |
| **M5 Roster and rules** | A 2020+ roster with every role working; balance pass | M3 |
| **M6 Visual fidelity** | A hand-written 3D engine on native WebGL 2 drawing loaded, licence-cleared models (owner decisions P1, P2) | designs WP-041, WP-042 |
| **GA** | Stability, performance budgets met, accessibility, licence, release | all |

M6 is no longer last in time: its design (WP-041) runs now, because M2's
renderer packages (WP-023, the render half of WP-020 and WP-024) must be built
on the new engine's terrain and camera, not on the renderer it replaces.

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
| WP-057 | Licence the project under the GNU General Public License version 3 (owner's instruction 2026-12-01): `LICENSE` with the published text, `license` in `package.json`, README section | orchestrator | PKG, DOCS | — | accepted |
| WP-012 | Browser smoke test: WebGL 2 context is created and a frame draws | tooling-engineer | PKG | WP-001 | ready |
| WP-017 | Upgrade Vitest to clear the three `npm audit` advisories (vitest 3 → current major; dev-only) | build-engineer | PKG | WP-001 | ready |
| WP-016 | Adopt the React Compiler purity rules: no ref access during render in `App.tsx` and `World.tsx` (45 findings), verified in a browser | game-developer | APP | WP-003b | blocked |
| WP-013 | Split `engine.ts`: pathfinding, economy, enemy planner, persistence into modules | game-developer (design: architect-reviewer) | ENGINE | WP-004 | blocked |

### Known defects (scheduled between milestone packages as `ENGINE` frees up)

| ID | Title | Agent | Locks | Deps | State |
|---|---|---|---|---|---|
| WP-032 | The enemy's economy no longer deadlocks: same starting credits as the player (one shared constant), and the planner cannot stall on an unaffordable item with no income. Found by WP-004: red built 0 units in two 10-minute battles | game-developer | ENGINE | WP-004 | accepted |
| WP-033 | Units with a move order do not stand still for a minute: harvesters jam against each other near ore fields and the economy stalls (seed 1, step 2400, harvester #7). Recorded as expected-failing in the long battle | game-developer | ENGINE | WP-032 | accepted |
| WP-035 | Units do not circle a waypoint forever: a vehicle whose turning circle is wider than the arrival tolerance orbits its next waypoint and never finishes the order (393 of 704 lone mainTank starts 4–14 units from the waypoint, 20 of 704 harvesters; identical before WP-033). Repro: mainTank at (752,350), angle 0, ordered to (700,350). One existing determinism test depends on an orbiting tank and will need its scenario changed | game-developer | ENGINE | WP-033 | accepted |
| WP-036 | A harvester with a full load delivers it: cargo 99.99999999998 fails `cargo>=100` and the harvester returns to the ore field to mine nothing. Found by WP-033, confirmed by QA | game-developer | ENGINE | WP-033 | accepted, delivered with WP-035 |
| WP-034 | Re-pathing does not fall off a cliff when units jam: dynamic A* scans all actors per cell; 1,000 steps go from 0.5 s to 37 s at about 29 actors (seed 7). Add a jam scenario to the benchmark | game-developer | ENGINE | WP-033 | accepted |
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
| WP-020 | World size is data on the terrain layout, not a constant. Design accepted: [briefs/WP-020.md](briefs/WP-020.md); delivered as WP-020a–d | architect-reviewer (design) | — | — | accepted (design) |
| WP-020a | The world on the layout: `TerrainLayout` gains width, height and coast; new pure `src/game/world.ts` (`MapSize`, `fogGrid`, `pathGrid`, `sizedCoast`); `randomTerrain(seed, size)`; Medium byte-identical | game-developer | `terrain.ts`, `world.ts` (no lock; not alongside another `terrain.ts` edit) | WP-047 | accepted |
| WP-020b | The engine reads the world: bounds, coast offsets, fog and path grids, sandbox ore and vision scale with size; golden and long-battle hashes unchanged | game-developer | ENGINE | WP-020a | accepted |
| WP-020c | The renderer and camera read the world: `cameraLimitsFor(layout)`, `defaultCamera(layout)`, terrain mesh, vegetation, shadow extent, fog overlay; Medium picture unchanged | game-developer | RENDER, APP | WP-020a, WP-047 | accepted |
| WP-020d | Evidence at Large: `buildScenario(perTeam, {size, gap})`, a Large bench; proposed gate for offering Large: 100 units step mean ≤ 25 ms, p95 ≤ 50 ms; 200 units frame within 8.3 ms | game-developer | none | WP-020b, WP-020c | accepted (Large failed the gate: see performance.md) |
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
| WP-056 | [C1] City generator: pure `src/game/city.ts` under the interface in [briefs/WP-043.md](briefs/WP-043.md) — deterministic, samplers injected, streets wide enough for the widest ground unit, no module state. New files only, no lock; `accepted` | M4 | WP-043 |
| WP-031 | Generated cities in play: damage and rubble state (C2), engine integration (C3), save schema 13 with seed, world size and generator version (C4), streets in the road network (C5), renderer data and attack orders (C6) | M4 | WP-056, WP-013, WP-021, WP-022, WP-030 |
| WP-040 | Roster audit against a 2020+ era; carrier air operations and submarine stealth | M5 | owner decision D2 |

### M6 Visual fidelity — design first

Read-only design passes: they hold no file lock and return a report that the
orchestrator turns into a brief in `briefs/`. Implementation packages are
decomposed from the briefs.

| ID | Title | Agent | Locks | Deps | State |
|---|---|---|---|---|---|
| WP-041 | Design: the hand-written 3D engine — camera, terrain, model loading, materials and lighting, culling, picking — as an incremental migration from today's renderer, with budgets and an ordered package list. Brief: [briefs/WP-041.md](briefs/WP-041.md) | architect-reviewer | — | — | accepted |
| WP-042 | Research: where free, licence-cleared models and textures come from, what the licences require, and which modelling and conversion steps agents can run headlessly. Brief: [briefs/WP-042.md](briefs/WP-042.md). Reported `partial`: policy is settled, per-asset licences and counts are verified when each asset is sourced | research-analyst | — | — | accepted |
| WP-043 | Design: cities generated into the landscape — seeded generation, representation, destruction, pathing, save impact, cost at scale. Brief with the architecture review's binding amendments: [briefs/WP-043.md](briefs/WP-043.md) | game-developer; architect-reviewer | — | — | accepted |
| WP-044 | Record the decisions: ADR-0023 (hand-written 3D engine) and ADR-0024 (loaded models, superseding ADR-0005 when the first ships), both Proposed; roadmap outstanding work | documentation-engineer | DOCS | WP-041, WP-042 | accepted |

### M6 Visual fidelity — the engine

From [briefs/WP-041.md](briefs/WP-041.md) (its E numbers in brackets). New
code goes in `src/render/`; lint forbids `src/game/` importing it and forbids
it importing `src/ui/` or React. After WP-046, packages on disjoint
`src/render/` files can run in parallel.

| ID | Title | Agent | Locks | Deps | State |
|---|---|---|---|---|---|
| WP-045 | [E1] The projection is one matrix shared by the shader, `projectPoint` and picking; no visible change | game-developer | RENDER, `Camera.ts`, `MeshPicking.ts` | — | accepted |
| WP-046 | [E2] Pure frame plan, GL executor, draw and triangle counters with budget tests; no visible change | game-developer | RENDER | WP-045 | accepted |
| WP-047 | [E3] Perspective orbit camera with ray-based selection, placement and picking (architecture gate; camera ADR) | game-developer | RENDER, `Camera.ts`, `World.tsx`, `MeshPicking.ts`, `MeshLOD.ts` | WP-046 | accepted |
| WP-058 | Migrate the renderer from WebGL 2 to WebGPU (owner's instruction, 2026-12-03). Design first: what moves (the GL layer, the shaders from GLSL to WGSL, the recording test double), browser and test-runner support, whether any fallback is kept, and the order against the remaining engine packages. Then implementation packages decomposed from the design. Supersedes ADR-0004 and the "no WebGPU backend" line of ADR-0023 | architect-reviewer (design), game-developer | RENDER | WP-047 | accepted (design: [briefs/WP-058.md](briefs/WP-058.md)) |
| WP-064 | Move-order lines fade out and groups show one line (owner's request, 2026-12-03): the line showing where a selected unit is going fades to nothing over 3 seconds instead of staying on screen, and a group ordered together shows a single line, not one per unit. Render-only: the fade clock lives in the presentation layer, never in the simulation (ADR-0012) | game-developer | RENDER | WP-047 | accepted |
| WP-065 | Map size choice (owner's request, 2026-12-03): Medium / Large / X-Large when starting a sandbox game. Proposed sizes: Medium = today's 1240 × 900; Large = twice each side (4× area); X-Large = four times each side (16× area, WP-024's target). The size is saved with the game (save schema bump with migration: old saves are Medium). Terrain, cities, start positions, fog, camera limits and minimap scale with it. Large is offered once WP-020 lands and the long battle runs at the frame and step budgets on it; X-Large only once WP-024 proves 16× playable | game-developer (design: architect-reviewer) | ENGINE, RENDER, APP | WP-020b, WP-020c, WP-020d's gate met; X-Large also WP-024 (and WP-022, WP-034) | accepted (Medium only offered; Large is one constant, switched on when WP-034 passes the gate) |
| WP-066 | Fast suite back under its budget: the fast suite measured 10.5 s wall (929 tests, isolated copy, 2026-12-03) against about 10 s. Make the slowest tests in files no other package holds cheaper — parser.fuzz (4.7 s), enemyEconomy (3.2 s), simPacing (2.5 s), determinism T1–T3 (2.0, 1.9, 1.4 s), arrival — without losing what they prove: each changed test keeps a named mutant red | game-developer | test files and the two test scripts | — | accepted |
| WP-067 | Tests do not flake from a lower-case drive letter: with the working directory `c:\GIT\IronFront` (as VS Code opens it) Vitest loads some modules twice (`c:/…` and `C:/…`), splitting module state such as the active terrain layout; `src/game/world.engine.test.ts` failed in 8 of 12 runs from a lower-case cwd and 0 of 12 from `C:\`. Ruled out by the orchestrator: Vite `root` set to the upper-cased config directory (11 of 20 still failed) and `test.dir` (5 of 12). Reported to help: `--root "C:/GIT/IronFront"` on the command line. Find the cause and the smallest fix (check whether WP-017's Vitest upgrade fixes it) | tooling-engineer | PKG (`vite.config.ts`, `package.json` scripts) | — | in-progress |
| WP-068 | Selection marker sits on the ground and is see-through (owner request, 2026-12-03: "the units ghost reticle when selected is clipping the ground and look hokey; add some transparency"). Today an opaque flat box at the ground height under the unit's centre sinks into slopes. Replace it with a translucent outline that follows the drawn terrain, drawn in the blended pass, not a shadow caster | game-developer | `src/render/plan.ts`, `gl.ts`, `legacyFrame.ts` and render tests (RENDER) | — | accepted |
| WP-069 | Offer Large sandbox maps: set `OFFERED_SIZES` to Medium and Large once Large passes its gate (simulation after WP-034; frame in a browser) | orchestrator | `src/ui/newGame.ts`, `mapSize.test.ts` | WP-034, WP-065 | accepted |
| WP-059 | [G1] Executor seam (`FrameExecutor`) and asynchronous renderer open, on WebGL; no visible change | game-developer | RENDER, `World.tsx` | WP-047 | accepted |
| WP-060 | [G3] WebGPU executor behind `?renderer=webgpu`: WGSL shaders, recording test double, `clipToZeroOne`; picture compared with WebGL | game-developer | RENDER | WP-059, WP-012 | blocked |
| WP-061 | [G4] WebGPU device loss, resize and error surfacing | game-developer | RENDER | WP-060 | blocked |
| WP-062 | [G5] Cutover: WebGPU default, WebGL deleted, "WebGPU required" screen, decision record accepted | game-developer, documentation-engineer | RENDER, DOCS | WP-061 | blocked |
| WP-063 | [G6] Native reversed-Z depth; near plane re-derived (closer camera, flatter pitch) | game-developer | RENDER | WP-062 | blocked |
| WP-048 | [E5] Asset pipeline: hand-written GLB parser, asset manifest with licence and budget checks in the gate, `npm run assets` building a first Blender-scripted model | tooling-engineer | PKG, new `src/render/glb*`, `assets/`, `tools/` | WP-042 | accepted |
| WP-049 | [E6] Loaded models drawn and picked: node hierarchy, matrix instances, ray picking; one tank, procedural fallback elsewhere | game-developer | RENDER, `MeshPicking.ts` | WP-047, WP-048 | ready (loader and frame-plan half; the shader half waits for the WebGPU cutover, WP-062) |
| WP-050 | [E7] Textured materials, tone mapping, water | game-developer | RENDER | WP-023, WP-049 | blocked |
| WP-051 | [E8] Cascaded shadows | game-developer | `Shadow.ts`, RENDER | WP-047 | blocked |
| WP-052 | [E10] Billboard particles, decals, wrecks | game-developer | RENDER | WP-049 | blocked |
| WP-053 | [E11] Props per chunk: vegetation, city buildings | game-developer | RENDER | WP-049, WP-043 | blocked |
| WP-054 | [E12] Skinned infantry | game-developer | RENDER | WP-049 | blocked |
| WP-055 | [E13] Roster conversion by domain; delete the procedural kinds it replaces | game-developer | `assets/`, `EquipmentMeshes.ts` | WP-050 | blocked |

**Order after the camera:** WP-058 (WebGPU) goes before the packages that add
shader and GPU code — chunked terrain (WP-023), loaded models (WP-049),
materials (WP-050), cascaded shadows (WP-051) — so they are written once, for
the backend the game will ship on. Only `src/render/gl.ts`, the two shaders
and the recording context are backend-specific today.

WP-023 is the design's E4 (chunked terrain on a height source, after WP-047)
and WP-014 its E9 (fog texture).

## Decided by the owner

| # | Decision (2026-12-01) | How it is read here — say so if wrong |
|---|---|---|
| P1 | "Move to hand written 3d engine." | The game stays in the browser on native WebGL 2 with no rendering library ([ADR-0004](../docs/adr/0004-the-battlefield-renders-only-in-native-webgl2.md) stands); the renderer grows into a full 3D engine written in this repository. No Unity, Unreal or three.js |
| P2 | "Find free models or model off images/existing models using agents." | Loaded models replace procedural-only meshes (supersedes ADR-0005). Every asset has a licence that permits use and redistribution, recorded with source, author and licence; nothing is taken from another game. Reference images and existing models guide agent modelling; they are not copied |
| P3 | Cities are not player-built: "they would be generated into the landscape so that can be explored and destroyed." | Cities are neutral map features with no civilian economy. Units move through the streets, fog reveals them, buildings are destructible. Entering or garrisoning buildings is not assumed |
| P4 | "Another task can be to migrate to WebGPU for more 3d rendered Z position camera." (2026-12-03) | The renderer moves from WebGL 2 to WebGPU as a scheduled task (WP-058), after the perspective camera lands. Read as a migration, not a second backend: one renderer, still hand-written, no rendering library. The 3D camera with height and tilt does not depend on it — WP-047 builds that on WebGL 2 now. Open until the design answers it: whether players on browsers without WebGPU get a fallback or a clear "not supported" message |
| P5 | "Lets go webgpu only." (2026-12-03) | No permanent WebGL 2 fallback. Both renderers exist only during the migration; at cutover (WP-062) WebGL is deleted and a browser without WebGPU gets a clear "WebGPU required" screen. Accepted cost, from the research: roughly a tenth of users on a doubtful figure — Firefox on Linux and Android, most Linux Chrome setups, Windows on ARM, Apple systems before version 26, older Android, blocklisted GPUs |
| P6 | "More of a 3rd person view is what i was trying to say … an isometric or elevated perspective view." (2026-12-03) | The camera wanted is an elevated, angled perspective view of the battlefield — which is what the perspective orbit camera (WP-047) provides: tilt 35°–80°, rotate, zoom. Not a camera behind one unit, and not a horizon view. So reversed-Z depth (WP-063) is low priority. Open detail: whether the opening angle should be turned to a classic isometric look (rotated 45°, lower tilt) rather than north-up at 55° |
| P7 | Development-only dependencies for the WebGPU work: "yes." (2026-12-03) | Playwright as a project dependency for the browser gate, and WebGPU type definitions, may be added as devDependencies. Nothing ships to players |
| P8 | "Add more dynamic map size like Medium / Large / X-Large sizes." (2026-12-03) | A player-selectable map size (WP-065). Orchestrator's reading, open to correction: offered for sandbox games first (the campaign plays the fixed Iron Valley map until a generated campaign landscape exists, WP-024); Medium is today's size, Large and X-Large are 4× and 16× the area. It rides on world size becoming data (WP-020), and the large sizes on the scaling work (WP-021 to WP-024) |

## Needs a human decision

Not scheduled until answered.

| # | Question | Why it cannot be resolved from the repository |
|---|---|---|
| D1 | Is an engineer capturing the enemy HQ meant to win instantly? | Roadmap records it as undecided |
| D2 | Carrier air operations and submarine stealth: build them, or correct the flavour text? | Scope call; assumed "build" under the GA roster target unless told otherwise |
| D3 | Set up CI? (Licence: answered — GPL version 3, WP-057. Remote: `origin` on GitHub, working branch pushed on the owner's instruction of 2026-12-01; the owner merges to `main` by pull request.) The licence is recorded as `GPL-3.0-only`; say if "or any later version" was meant. The copyright line names "the IRONFRONT authors"; say if it should name a person or organisation | Needs the owner's choice and permissions |
| D4 | Faction asymmetry and a campaign mission framework: in GA or after? | Scope call. Multiplayer is out of the GA target as stated |
| D6 | Generated cities: can units enter or garrison buildings? May the computer opponent order attacks on buildings? Do cities have value beyond cover and sight lines (capture, supply, score)? | The WP-043 design assumes no, yes by explicit order only, and no. Each "yes" adds saved state and rules |
| D7 | Art: realistic 2020+ military models were not found under safe free licences (WP-042), so the roster must be built. Are AI-generated models acceptable, and is a GPU or hosted account available for them? Is a stylised look acceptable where realistic models cannot be had? (Blender: installed by the owner 2026-12-01, version 5.3.0, headless export verified — see the brief.) | Accounts and the visual bar are the owner's. Until answered: CC0 and CC-BY sources, and models built by Blender scripts or written as glTF |
| D8 | 3D engine budgets: what minimum hardware, resolution and frame rate must the game hold? May infantry stay rigid-part figures at GA? Is touch or mobile in scope? | The WP-041 design assumes 1080p at 60 frames a second on a desktop GPU, rigid infantry until rigged models exist, and desktop only |
| D5 | Enemy starting credits were raised to match the player's (WP-032) so the opponent can function. Keep parity, or replace with difficulty levels? | Balance choice made to fix a defect; the owner may prefer another rule |
| D12 | Should sandbox games be saveable? Today they are not (ADR-0020). If not, a map size has nothing to be saved with until generated campaigns exist | Decides whether save schema 13 (world kind, seed, size, generator version) comes with the map sizes or later with generated cities (WP-031) |
| D13 | At larger map sizes, should the sea grow with the map (200 / 400 / 800 units deep at Medium / Large / X-Large, the design's default) or stay a constant 200-unit strip? | Shapes naval play on large maps; WP-020a needs a default and uses the scaling one unless told otherwise |
| D14 | Is a minimap needed before Large is offered, or only before X-Large? None exists, and at Large the farthest zoom no longer shows the whole map | Decides whether a minimap package goes in front of WP-065 |
