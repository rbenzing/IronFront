# ADR-0009: Fog of war is derived each query from per-actor vision sources, with terrain line of sight

- **Status:** Accepted
- **Date:** 2026-11-30 (recorded retroactively)
- **Build:** radius fog before 1.0.0; terrain line of sight 1.3.0; weather visibility 1.6.0 pass 15

## Context

Fog of war has to answer two questions consistently: what the player is shown,
and what any unit is allowed to target. If they disagree, units fire at things
the player cannot see, or the screen reveals what the simulation considers
hidden. Vision should depend on the observer (aircraft see further than
infantry, powered radar much further), on damage (a wrecked sensor sees less),
on power (radar shuts down in a brownout), on terrain (a ridge blocks sight)
and, since pass 15, on rain.

## Decision

Visibility is computed on demand from the current actors; there is no stored
visibility map.

- Every non-embarked actor is a **vision source** — except power-consuming
  structures while their team's grid is in brownout — with a radius from its
  domain and kind, scaled by its sensor condition and by
  rain (radar excepted). See [fog of war](../game-design/fog-of-war.md) for the
  numbers.
- `isVisibleTo(team, target)` is true when some source of that team is within
  radius **and** has terrain line of sight (`lineOfSight` samples the elevation
  field every 8 units between the observer's eye height and the target's).
- The same predicate gates **both** what the UI receives (`visibleActors`,
  `visibleProjectiles`, `visibleEffects`) and what any unit may acquire as a
  target. Indirect-fire weapons (non-zero arc) may fire on team-detected targets
  without their own line of sight.
- The renderer shades 20 × 20 cells by radius; the shading does not show
  terrain occlusion.

## Consequences

- Player view and targeting agree by construction, for both teams.
- Detection is not remembered: an enemy disappears the moment no source sees
  it, including structures seen earlier. (Explored-*ground* memory, which
  remembers terrain but not units, was being added to the engine on the day this
  record was written; see the [fog of war](../game-design/fog-of-war.md) page.)
- Cost is sources × targets × line-of-sight samples, repeated for every targeting
  check. Acceptable at current scale; unmeasured for large battles.
- Fog shading on screen uses radius only, not line of sight, so it can disagree
  slightly with actual visibility near ridges.
