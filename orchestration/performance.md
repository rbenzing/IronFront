# Performance budgets and measurements

Budgets are targets the gates enforce once a package touches a per-frame path.
Measurements are appended, never rewritten, so regressions are visible. All
numbers are from `npm run bench` (`src/game/engine.bench.ts`: two armies in
constant combat on Iron Valley, dead units respawned between steps, `step()`
timed alone) on the development machine. Run-to-run spread is about 20%, more
when other processes are busy, so compare runs taken together.

## Budgets

| Budget | Target | Status on 2026-12-01 |
|---|---|---|
| Simulation step, 100 units in combat | mean ≤ 25 ms (half the 50 ms step) | **met** — 25 ms |
| Simulation step, 200 units in combat | mean ≤ 25 ms | **not met** — 117 ms |
| Simulation step, 200 units in combat, p95 | ≤ 50 ms (never slower than real time) | **not met** — about 400 ms on 30 samples |
| Rendered frame, new campaign | no worse than the 8.3 ms display interval on the 120 Hz development display | met — 8.44 ms mean with interpolation |
| Presentation cost to the simulation | none: `step()` with the presenter attached is within run-to-run spread of `step()` alone | **met** — 14.22 ms with, 14.35 ms without (five alternating pairs, 62 actors) |
| Re-pathing under a jam | 1,000 steps at about 30 actors in well under 1 s however the units are placed | **not met** — up to 37 s (WP-034) |

The 200-unit budgets are the M2 (large landscape) entry bar. A large-map
battle of the size the GA target implies needs several times that again; the
budget table grows when WP-024 defines the target map and army sizes.

## Measurements — mean ms per `step()`

| Date | Engine at | 24 units | 50 units | 100 units | 200 units | Measured by |
|---|---|---|---|---|---|---|
| 2026-12-01 | WP-003a (before optimisation) | 4.98 | 33.79 | 266.71 | 822.66 | tooling-engineer, WP-005 |
| 2026-12-01 | same, second run | 6.09 | 39.29 | 216.48 | 889.57 | tooling-engineer, WP-005 |
| 2026-12-01 | WP-027 | 1.86 | 7.99 | 23.39 | 104.42 | game-developer, WP-027 |
| 2026-12-01 | WP-027 | 1.96 | 9.48 | 24.96 | 117.42 | orchestrator re-measure |
| 2026-12-01 | WP-045 (before WP-033), busy machine | 1.92 | 13.60 | 29.62 | 159.01 | orchestrator, alternated with the next row |
| 2026-12-01 | WP-033, busy machine | 2.70 | 9.44 | 25.10 | 146.20 | orchestrator |
| 2026-12-01 | WP-045 (before WP-033), busy machine | 2.34 | 10.07 | 39.88 | 133.56 | orchestrator, second pair |
| 2026-12-01 | WP-033, busy machine | 1.96 | 13.83 | 30.35 | 158.88 | orchestrator |
| 2026-12-03 | WP-046 (before WP-035) | 1.92 | 8.02 | 23.73 | 101.78 | orchestrator, alternated with the next row |
| 2026-12-03 | WP-035 | 1.96 | 7.51 | 23.49 | 124.87 | orchestrator |
| 2026-12-03 | WP-046 (before WP-035) | 1.87 | 10.15 | 28.84 | 118.39 | orchestrator, second pair |
| 2026-12-03 | WP-035 | 2.14 | 9.64 | 27.32 | 137.87 | orchestrator |

The four busy-machine rows were taken while other agents ran tests, so they
read higher than the quiet rows above and are comparable only within each
pair. WP-033 shows no difference beyond that spread. It also cut dynamic path
searches in a harvester jam from 314 to 15 (code review, 4,000 steps).

WP-035 (cornering speed cap) shows no difference up to 100 units. At 200 units
it is 16–23% slower in both pairs — inside that size's ±30% spread, but the
same direction twice, so it is **to be watched**: units that used to orbit now
arrive and do other work, and slower cornering keeps units in contact longer.
Re-measure when WP-034 (re-pathing cliff) changes the 200-unit row.

## Large map — mean / p95 ms per `step()` (WP-020d)

`src/game/large.bench.ts`: Medium (the campaign scenario) and Large (a 2480 × 1800 sandbox, armies starting 1,200 apart and marching to the same formation) alternated, 700 steps each, 3 pairs, on a shared, busy machine (absolute numbers ±50%; the Large-versus-Medium direction was stable). Measured by game-developer, 2026-12-03.

| Units | Medium mean / p95 | Large mean / p95 | Large max step | Large dynamic path searches |
|---|---|---|---|---|
| 50 | 11.5–15.0 / 52–57 | 12.2–13.8 / 4–19 | 1.4–2.1 s | 79 |
| 100 | 24.4–38.5 / 93–181 | 25.3–46.6 / 159–308 | 1.2–2.6 s | 241 |
| 200 | 73.9–84.7 / 294–341 | 177–180 / 982–1,112 | 8.1–9.5 s | 584 |

**Verdict: Large is not offered yet.** The gate set for offering it (100 units: mean ≤ 25 ms, p95 ≤ 50 ms) fails on p95 by 3–6× in every pair, and at 200 units single steps freeze for up to 9.5 s. Medium misses the same p95 at 100 units. A CPU profile (Large, 100 units) puts about two thirds of the time in `findPath`'s dynamic blocked check: one `actors.some` with an object spread per expanded node, so a re-plan in a jam is O(nodes × actors) and can search every cell. That is WP-034; the gate is re-run when it lands. The frame half of the gate (200 units at Large within 8.3 ms) was not measured, since the simulation half decides.

### After WP-034 (exact path-blocking index)

Same bench, Large only unless stated, 2026-12-03. Orchestrator re-measure, alternated with HEAD 7ab8578:

| Units | Build | Mean | p95 | p99 | Max |
|---|---|---|---|---|---|
| 100 | before | 17.45 | 116.17 | 294.33 | 820.51 |
| 100 | WP-034 | 2.88 | 6.96 | 14.28 | 37.01 |
| 100 | before | 21.13 | 134.57 | 351.46 | 1,099.59 |
| 100 | WP-034 | 3.04 | 7.30 | 15.80 | 42.31 |
| 200 | WP-034 | 12.25 | 38.47 | 56.23 | 97.31 |
| 200, Medium (campaign scenario) | WP-034 | 29.61 | 40.34 | 47.41 | 136.95 |

Search counts, respawns and distance travelled are identical before and after: the change is exact. **The simulation half of the Large gate now passes** (100 units: mean <= 25, p95 <= 50; 200 units: no step over 1 s). The implementer's head-on jam bench (`src/game/jam.bench.ts`, 300 steps, Large) went from 19.2 / 48.0 / 1,166 ms (mean / p95 / max) to 5.7 / 8.9 / 32 at 100 units and from 246 / 1,665 / 5,203 to 22 / 60 / 123 at 200.

### Frame half of the Large gate (WP-069)

Browser, isolated copy's dev server, 1280 x 1024, Intel Arc Pro 140T (ANGLE D3D11), 120 Hz display; requestAnimationFrame intervals, ms. The page had to be forced active through CDP (`Emulation.setFocusEmulationEnabled`, `Page.setWebLifecycleState`): without it the automated tab is throttled to about 1 frame a second and every reading is meaningless.

| Scene | Frames | Mean | p50 | p95 |
|---|---|---|---|---|
| Large, empty | 481 | 8.32 | 8.3 | 8.4 |
| Large, 200 tanks placed, paused | 313 | 14.68 | 8.3 | 8.4 |
| Large, 200 tanks fighting | 520 | 9.62 | 8.3 | 16.7 |
| Medium, empty | 361 | 8.32 | 8.3 | 8.4 |
| Medium, 200 tanks fighting | 586 | 8.54 | 8.3 | 8.4 |

Rendering 200 units on Large holds the 8.3 ms frame (the paused mean is raised by a few long frames just after placing). While fighting, about one Large frame in ten waits for a simulation step (step mean 12 ms at 200 units on Large in the bench). **Gate passed; Large offered.**

## Rendering measurements

Browser, old and new renderer in one page, `draw` followed by `gl.finish()`,
five alternating rounds of 100 draws on the development machine.

| Date | Change | Scene | Before | After |
|---|---|---|---|---|
| 2026-12-01 | WP-045 projection as one matrix | opening scene, 14 actors | 3.12–3.69 ms | 3.15–3.58 ms |
| 2026-12-01 | WP-046 frame plan and GL layer | 41-actor battle with shots, particles and rain, quiet machine | 12.3–13.0 ms | 4.6–5.1 ms |
| 2026-12-01 | WP-046 after remediation (buffers orphaned every frame) | same, busy machine | 18.9–22.9 ms | 8.3–10.0 ms |

`planFrame` alone at 200 actors: mean 1.17 ms per plan (`npm run bench`,
`src/render/plan.bench.ts`, implementer's run). Opening scene, pinned by a
test: 207 draw calls and 21,906 triangles over the shadow and colour passes,
against the frame budget of 600 and 1,500,000. The full roster in view plans
1,541 draw calls: over budget until batching by material lands.

### Selection marker (WP-068) — mean ms per `planFrame`, 200 actors, 1920 x 1080

Orchestrator, alternated with HEAD 0965d24, 2026-12-03 (`src/render/plan.bench.ts`; the all-selected bench is new):

| Pair | HEAD, a tenth selected | WP-068 | HEAD, all selected | WP-068 |
|---|---|---|---|---|
| 1 | 1.02 | 1.13 | 1.13 | 1.65 |
| 2 | 1.03 | 1.07 | 1.10 | 1.79 |
| 3 | 1.09 | 1.05 | 1.16 | 1.58 |

The first version sampled the terrain at every marker vertex (all selected: 19.9 ms); the accepted one reads the cached mesh heights. All selected is 1.37-1.63x HEAD against a target of 1.5x: accepted as borderline because the absolute cost is about 0.5 ms for about 60,000 marker vertices, well inside the 8.3 ms frame. Fewer vertices would need longer segments, which the ground-hugging margin (0.11-0.54 within 0.6) does not allow.

## Where the time goes

Profiles at 100 units (Node CPU profiler on a bundle outside the repository).

| Date | Engine at | Share of step time |
|---|---|---|
| 2026-12-01 | before WP-027 | `isVisibleTo` 90.5% inclusive (`lineOfSight` 79.8%, `elevationAt` 63.7% self); `findPath` 4.2%. About 4,488 visibility calls per step |
| 2026-12-01 | after WP-027 | `isVisibleTo` 72.8% inclusive (`elevationAt` 72.8% self); `findPath` 18.1%; GC 2.6%. About 305 visibility calls per step |

## Known next steps

- **Exact options are exhausted for target acquisition.** What remains changes
  results slightly and so needs its own reviewed package (WP-029): a per-step
  visibility snapshot per team, or a precomputed height field replacing the
  trigonometric `elevationAt` in `lineOfSight`.
- **Pathfinding** is the next largest cost (WP-022).
