# Terrain, weather and mobility

How the ground, the weather and each chassis decide how fast a unit moves and
where it can go. Values are from `src/game/terrain.ts`, `weather.ts`,
`physics.ts`, `geometry.ts`, `formation.ts` and `engine.ts` as of 2026-11-30.

**Accuracy boundary.** Elevations, slope responses, traction, road bonuses,
weather and mobility coefficients are gameplay abstractions — not survey data,
manufacturer test results or measured ground pressure. Published speeds and
dimensions remain reference data in the inspector. See
[ADR-0002](../adr/0002-real-world-platform-data-is-reference-only-and-gameplay-values-are-disclosed-abstractions.md).

## Terrain

The campaign map is the fictional Iron Valley, computed from formulas rather
than stored (see [ADR-0003](../adr/0003-terrain-and-weather-are-pure-functions-not-saved-state.md)).
It is 1240 × 900 world units. Sandbox games use a seeded random layout
instead (same coastline, different ridge, mud, scrub and ore); see
[sandbox](sandbox.md) and [ADR-0020](../adr/0020-sandbox-mode-with-seeded-terrain-layouts.md).

| Terrain | Where | Notes |
|---|---|---|
| Water | `y ≥ 700` (the southern sea) | Ships only, plus the AAVP7A1 |
| Shoreline | `676 ≤ y < 700` | Slow for everything |
| Soft / mud | Two ellipses around (345, 555) and (820, 555) | Hardest on wheels |
| Rocky ridge | A north–south band, `548 < x < 686` | Also the highest ground |
| Scrub | Ellipses around (255, 170) and (930, 310) | Mild penalty |
| Open ground | Everywhere else on land | Full speed |
| Road | Within 28 units of a road segment | Vehicles and infantry only |

**Elevation** is a smooth field of broad undulation, a central ridge and
rolling detail, within about ±24 m. **Slope** is its local gradient, capped at 0.42.

The renderer draws exactly these zones, and the inspector shows a selected
unit's terrain, slope and traction.

## Traction by chassis

Speed factor on each terrain (before slope, ride and weather):

| Chassis | Open | Scrub | Rock | Mud | Shore | Water |
|---|--:|--:|--:|--:|--:|--:|
| Tracked (MBT, Bradley, Paladin, MLRS, harvester, recovery) | 1.00 | 0.93 | 0.84 | 0.68 | 0.48 | — |
| Wheeled (Stryker RV / MGS, M-SHORAD, logistics truck) | 1.00 | 0.86 | 0.72 | 0.43 | 0.28 | — |
| Infantry | 1.00 | 0.90 | 0.82 | 0.72 | 0.42 | — |
| Amphibious (AAVP7A1) | 1.00 | 0.94 | 0.82 | 0.76 | 0.86 | 0.72 |
| Naval | — | — | — | — | 0.32 (unreachable — see below) | 1.00 |
| Aircraft | 1.00 everywhere | | | | | |

`—` is impassable. On a road, vehicles and infantry use the open-ground factor
and get a further ×1.18.

**Slope** then reduces speed above a 2.5% grade, more steeply for chassis with a
lower slope tolerance (tracked and amphibious 0.34, infantry 0.30, wheeled
0.24), down to a floor of ×0.42.

**Ride** applies a further penalty on rock and mud for ground vehicles with a
platform profile, larger for heavier vehicles per unit of planform area and
smaller for tracks, plus a small slope term; floor ×0.65.

## Hard boundaries

Separate from traction, the simulation keeps domains apart:

- Ground units (except the AAVP7A1) cannot go south of `y = 675`.
- Ships cannot go north of `y = 710`.
- Nothing leaves the 24-unit map margin.
- Aircraft ignore all terrain and obstacles.

## Weather

A shared cycle driven by simulation time, repeating every 3 minutes:

- **Rain** intensity rises from 0 to 1 and back during about 39% of each cycle.
- **Mobility:** rain reduces ground speed by
  `rain × surface severity × chassis sensitivity`. Severity: mud 1.0, grass,
  scrub and shore 0.55, rock 0.35, road 0.15. Sensitivity: wheeled 0.35,
  tracked 0.2, infantry 0.15. Worst case: a wheeled vehicle in mud in full rain
  loses 35%.
- **Vision:** rain cuts every vision radius except radar by up to 25%
  ([fog of war](fog-of-war.md)).
- **Wind** drifts smoke and dust particles (visual only).

Pathfinding uses the same weather-adjusted speed, so routes change in the rain.
There is no persistent soil moisture.

## Vehicle dynamics

Units do not teleport to full speed. Each chassis class has a mobility envelope:

| Class | Acceleration (units/s²) | Turn rate (°/s) | Reverse ratio | Speed at ≥ 90° heading error |
|---|--:|--:|--:|--:|
| Tracked | 34 | 60 | 34% | 28% |
| Wheeled | 48 | 83 | 42% | 18% |
| Fixed-wing | 24 | 41 | 0% | 18% |
| Rotorcraft | 38 | 72 | 25% | 18% |
| Naval | 12 | 22 | 18% | 18% |
| Infantry | 55 | 160 | 65% | 18% |

Units accelerate toward the target speed, turn at their limited rate, slow in
proportion to how far they are from facing their waypoint (to the last column at
90° or worse; 18% is the floor), and brake on approach (deceleration is 1.7 ×
acceleration). The reverse ratio is defined but units
do not currently drive in reverse.

**Cornering.** A unit turning at its turn rate while moving follows a circle,
and a waypoint inside that circle could never be reached. So near a waypoint
the speed is also capped so that the waypoint lies outside the turning circle.
There is no cap when the waypoint is dead ahead. Otherwise the cap falls as the
waypoint moves to the side, and is smallest when it is close and well off to the
side. Units therefore slow for bends, and a route with sharp turns takes longer
than a straight one of the same length. Straight-line trip times are unchanged.
The code in `integrateMotion` ([physics.ts](../../src/game/physics.ts)) is the
authority for the exact cap; a unit also snaps onto its waypoint once it is
within a short distance of it.

The final speed cap is:
`catalog speed × terrain × road × slope × ride × weather × engine damage × mobility damage`,
and zero for a vehicle out of fuel. See [combat](combat.md#subsystem-damage-and-fire)
for damage penalties.

## Collisions

Moving surface units have oriented rectangular footprints derived from their
platform dimensions ([ADR-0005](../adr/0005-equipment-meshes-are-procedural-game-scale-geometry-from-public-dimensions.md))
and may not move into overlap with another moving surface unit. Units already
overlapping are allowed to separate. Structures and walls block by radius
(Command HQ 48, wall 22, other structures 34). Aircraft never collide.

A unit whose move is refused accrues blocked time, which is paid back by free
travel. The numbers are in the code ([engine.ts](../../src/game/engine.ts)):

- After one window (1.2 seconds, plus up to 0.48 seconds by unit id, so units
  do not act in step), each refused step also backs the unit off. It creeps at
  half speed straight away from whatever the step would have hit, units and
  structures alike, if that creep is itself clear.
- Each further window re-plans the route, treating other moving units as
  obstacles. This is local avoidance, not a traffic solver.
- After four windows the move order is dropped. A blue unit other than a
  harvester reports that it could not reach its destination.
- Below one window, a free step clears blocked time. Past one window, only a
  step covering at least half the unit's reference speed pays back blocked time.
  Reaching the destination, or any change to the order, clears it.

Blocked-unit cases that remain open, and a ship that overshoots near the shore,
are listed in the [roadmap](../roadmap.md).

## Group orders and formations

A right-click order to several units:

1. Splits them into ground, air and naval groups.
2. Clamps the goal to where that group can go.
3. Lays out a grid of slots around the goal, oriented along the direction of
   travel, spaced by the largest member's footprint (at least 32 units).
4. Gives each unit, nearest first, the closest free slot it can actually reach
   (by A*). Path *endpoints* are reserved, so two units never end on the same
   cell. A unit with no reachable slot stops instead of taking a bad path.

While moving, a formation travels at the pace of its slowest mobile member;
immobilised members do not hold the group back. While a member's blocked time is
above 300 ms, the other members slow to 65% to let it catch up. Formation members
do not break off to chase targets. Formation membership is saved.

## Pathfinding

Ground and naval routes use terrain-weighted A* on a 32-unit grid. See
[ADR-0008](../adr/0008-pathfinding-is-grid-a-star-on-a-stable-binary-heap.md).
