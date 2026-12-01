# Fog of war

What each side can see, and therefore what it can shoot. Values are from
`src/game/engine.ts` and `src/game/geometry.ts` as of 2026-11-30. The design
reasoning is in [ADR-0009](../adr/0009-fog-of-war-is-derived-from-per-actor-vision-sources.md).

## Vision sources

Every actor on the map is a vision source for its side, unless it is embarked
in a transport, or it is a power-consuming structure during a brownout.

| Source | Vision radius (world units) |
|---|--:|
| Radar Array (powered) | 430 |
| Aircraft | 300 |
| Vehicles | 225 |
| Marksman | 245 |
| Other infantry | 165 |
| Ships | 190 |
| Command HQ | 190 |
| Other structures | 125 |
| Infrastructure | 0 |

Modifiers:

- **Sensor damage** scales mobile units' radius by their sensor condition
  (minimum 12%).
- **Rain** reduces every radius except radar by up to 25%
  ([weather](terrain-weather-mobility.md#weather)).
- **Brownout** turns off radar and every other consuming structure as a source
  ([power](economy.md#power)). Generators and mobile units keep seeing.

## Line of sight

Being in range is not enough. The observer also needs terrain line of sight:
the elevation field is sampled every 8 units along the line between the
observer's eye and the target, and any sample above the line blocks it. Eye and
target heights come from footprints (aircraft 24, ships 5, logistics trucks and
recovery vehicles 5, other vehicles with a platform profile 3, everything else
2); radar's eye is 18. Ridges therefore hide units behind them.

## What detection controls

A unit is **detected** by a side when any of that side's sources can see it.
The same test controls:

- **What you see.** The renderer receives only friendly actors plus detected
  enemies, and only projectiles and impact effects inside friendly vision.
- **What can be shot.** Units only acquire detected targets. Direct-fire weapons
  additionally need their own line of sight; arcing weapons can fire on anything
  the team has detected ([combat](combat.md#acquiring-a-target)).

Both sides play by the same rules: the enemy can only target what it detects.

## Explored ground

The engine remembers which ground the player has seen. The map is divided into
62 × 45 cells of 20 × 20 world units; every step, each cell whose centre falls
inside a friendly vision radius is marked **explored** and stays explored. The
explored grid is saved with the campaign.

Explored ground is remembered, enemy units are not: an enemy is shown only while
it is currently detected, even on explored ground. Marking uses vision radius
only, not line of sight, so ground behind a ridge can be marked explored while a
unit there is still hidden.

Unexplored ground is drawn as dark shroud; explored ground stays revealed, and
ore fields are drawn only on explored ground. See the
[UI documentation](../ui/README.md#fog-of-war-presentation) and
[ADR-0017](../adr/0017-explored-terrain-memory-for-fog-of-war.md). In the
[sandbox](sandbox.md) the whole map starts explored and every actor is visible.
