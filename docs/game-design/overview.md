# Game overview

## The pitch

IRONFRONT is an original combined-arms, real-time strategy game in the classic
base-building tradition. You build a base on a coastal valley, power it, mine
ore to pay for an army that spans infantry, armor, aircraft and ships, and
destroy the enemy's headquarters. Surviving units keep their careers into the
next operation.

IRONFRONT is inspired by the genre, not by any one game. It is not a
reproduction of any existing game's assets or code; the setting, the "Iron
Valley" map and every model are original.

## Pillars

These are the ideas the systems in the code consistently serve.

1. **Combined arms matter.** Every unit has targets it is good against and
   targets it cannot engage at all. Air needs anti-air; submarines need
   destroyers; armor needs rockets. See [units](units.md).
2. **Grounded, not simulated.** Many units are modelled on named real platforms
   with public reference data shown in-game, while every combat and movement
   number is an openly disclosed game abstraction. See
   [platform references](platform-references.md).
3. **Terrain and logistics shape the fight.** Mud, slope, roads and rain change
   speed and routes; fuel, ammunition, power and ore limit what an army can do.
   See [terrain, weather and mobility](terrain-weather-mobility.md) and
   [economy](economy.md).
4. **Damage has consequences beyond hit points.** Where a round lands — front,
   side, rear or roof — decides whether it penetrates and which subsystem
   suffers. See [combat](combat.md).
5. **Units are individuals.** Every mobile unit has a career, a rank and medals
   that persist across a campaign. See [career](career.md).

## The core loop

```
build power ─► build refinery ─► harvesters mine ore ─► credits
     ▲                                                     │
     │                                                     ▼
 expand base ◄── win, survive, promote ◄── fight ◄── produce units
```

1. **Expand.** Place structures within 500 units of your Command HQ; each unlocks
   the next tier ([economy](economy.md#construction)).
2. **Power it.** Consuming structures need generation; a brownout stops
   production, defenses, radar and repair ([economy](economy.md#power)).
3. **Fund it.** Harvesters mine three finite ore fields and deliver to a
   refinery at 2 credits per ore ([economy](economy.md#ore-and-harvesters)).
4. **Produce and fight.** Queue units, scout through the
   [fog of war](fog-of-war.md), and win engagements through matchups, terrain
   and aim point.
5. **Carry forward.** Destroy the enemy Command HQ to win the operation; deploy
   the next one with your veterans ([campaign](campaign.md)).

## Win and loss

A side loses the moment it has no Command HQ — destroyed or captured by an
enemy engineer. The simulation then stops. Victory lets you deploy the next
operation; defeat ends the campaign unless you load a save.

## The battlefield

The campaign is fought on one map, the fictional Iron Valley: 1240 × 900 world
units, land in the
north, a shoreline band and open water along the south. The blue (player) base
starts in the west; the red (enemy) base in the south-east. See
[terrain](terrain-weather-mobility.md#terrain) for the zones.

## What is not in the game yet

Multiplayer, factions with different rosters, a mission framework, a strategic
AI beyond the build-order planner, and many refinements are planned or open.
They are listed in the [roadmap](../roadmap.md), not here.
