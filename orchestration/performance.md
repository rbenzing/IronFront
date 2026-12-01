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

The four busy-machine rows were taken while other agents ran tests, so they
read higher than the quiet rows above and are comparable only within each
pair. WP-033 shows no difference beyond that spread. It also cut dynamic path
searches in a harvester jam from 314 to 15 (code review, 4,000 steps).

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
