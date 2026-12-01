# ADR-0002: Real-world platform data is reference only; gameplay values are disclosed abstractions

- **Status:** Accepted
- **Date:** 2026-11-30 (recorded retroactively)
- **Build:** 0.9.0 (the "accuracy policy"), restated in 1.0.0, 1.1.0 and 1.2.0

## Context

From Build 0.9.0 many units are modelled on named real platforms — the M1A2
Abrams, M2A4 Bradley, F-16C, Arleigh Burke and others — so that roles,
proportions and loadouts are recognisable. Real platforms raise two problems.
Public figures vary by variant, block and mission load, and many values that a
simulation would want (armor thickness, protection levels, true acceleration)
are classified or unpublished. A game also needs its own scale: a 333 m carrier
and a 10 m tank cannot share one map scale and both remain playable.

The risk was presenting invented numbers as fact, or bending real data to fit
gameplay until neither was trustworthy.

## Decision

We keep two separate kinds of data and never mix them.

- **Reference data** in `src/game/platforms.ts`: designation, manufacturer,
  role, dimensions, mass, crew, propulsion, published speeds, weapon fit,
  protection concept, sensors and a public source URL. It is shown in the
  inspector as information and is used to *derive proportions*, never as a
  combat value.
- **Gameplay values** everywhere else — hit points, credits, game-unit speeds,
  acceleration and turn rates, armor and penetration indices, ammunition
  counts, traction and weather coefficients. Each is labelled in code and docs
  as a game abstraction, not a measurement.

Rules: a unit with no defensible public reference stays generic rather than
claiming a real vehicle; unavailable or classified data is never fabricated; a
profile marked "(reference analogue)" is an approximation of the named type.

## Consequences

- Players and contributors can trust the reference panel, and can tune balance
  freely without corrupting it.
- Every coefficient needs a disclaimer, and the docs carry several "accuracy
  boundary" notes ([combat model](../game-design/combat.md),
  [terrain and mobility](../game-design/terrain-weather-mobility.md)).
- Some catalog labels name real platforms (for example "M2A4 Bradley IFV")
  while the unit's game statistics are abstract; the inspector shows both side
  by side, which can still invite comparison.
- 19 kinds have a platform profile. The rest — all infantry, structures and
  infrastructure, the ore harvester, the logistics truck and the recovery
  vehicle — have none and use generic or hand-set footprints.
