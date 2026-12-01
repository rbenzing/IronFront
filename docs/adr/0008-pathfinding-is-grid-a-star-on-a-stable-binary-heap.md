# ADR-0008: Ground and naval pathfinding is terrain-weighted grid A* on a stable binary heap

- **Status:** Accepted
- **Date:** 2026-11-30 (recorded retroactively)
- **Build:** waypoint A* before 1.0.0; terrain weighting 1.2.0; dynamic replanning 1.6.0 pass 1; binary heap 1.6.0 pass 20

## Context

Ground and naval units must route around structures, walls, water (or land, for
ships) and difficult terrain, and prefer roads. Group orders call the pathfinder
for every member and every candidate formation slot, and blocked units replan,
so pathfinding runs often, and completion pass 20 singled it out as an engine
hot path. (The changelog does not record the exact form of the earlier open
set.) An ordinary heap expands equal-cost nodes in an arbitrary order, which can
change the chosen path when nothing else has changed and make tests brittle.

## Decision

`GameEngine.findPath` runs A* over a fixed grid of 32-unit cells (39 × 28) with
eight-way moves:

- Step cost is the move length (1 or 1.414) divided by the unit's terrain speed
  factor at the destination cell, so mud, slope, rain and roads change routes
  the same way they change movement speed. Impassable cells (speed factor 0) are
  skipped.
- Diagonal moves are refused when either adjacent orthogonal cell is blocked
  (no corner cutting).
- A blocked goal snaps to the nearest open cell within five rings; if none is
  reachable the path is empty and the order is dropped, never replaced by an
  unsafe straight line.
- Aircraft skip A* and fly straight.
- The open set is `PriorityQueue` in `priorityQueue.ts`: a binary min-heap that
  breaks priority ties by insertion order, so it expands nodes in the same order
  a stable sort would.
- With `dynamic` set (used when a unit has been blocked for ~1.2 s), moving
  surface units also count as obstacles.

## Consequences

- O(log n) open-set operations; 100,000 ordering assertions were run when it
  was introduced, and `priorityQueue.test.ts` keeps a stable-ordering check.
- The grid is coarse: routes snap to 32-unit cells, and narrow gaps between
  structures may be missed.
- Structures and walls block by radius, not by footprint shape.
- The grid size is hard-coded to the single 1240 × 900 map
  (see [ADR-0003](0003-terrain-and-weather-are-pure-functions-not-saved-state.md)).
- There is no path cache, flow field or hierarchical search; large groups pay
  one A* per member per candidate slot.
