# Combat model

How a shot is chosen, flies, lands and hurts. Values are from
`src/game/engine.ts` and `src/game/combat.ts` as of 2026-11-30.

**Accuracy boundary.** Projectile speeds are game units per second, not muzzle
velocities. Armor and penetration are normalized game indices — not millimetres,
RHA equivalence or classified protection data. Weapon loadouts are
representative game loadouts mapped to the named reference variants; real
stores vary by block, operator and mission. See
[ADR-0002](../adr/0002-real-world-platform-data-is-reference-only-and-gameplay-values-are-disclosed-abstractions.md).

## Acquiring a target

Every step, each armed unit with ammunition (and fuel, for aircraft; power, for
defensive structures) looks for enemies that are:

- **detected** by its team ([fog of war](fog-of-war.md)),
- a class it **can engage** ([matrix](units.md#who-can-engage-whom)), and
- within its **detection range**:
  `range × sensor condition × (0.8 + 0.12 × rank aggression + career aggression ÷ 500)`.
  A new recruit with average aggression sees about 102% of its weapon range.

It picks the **nearest** such enemy and turns its turret toward it.

Direct-fire weapons also need their own terrain line of sight to the target.
Arcing weapons (artillery, rockets, grenades, guided missiles with an arc) can
fire at anything the team has detected.

A unit not in a formation order will close on a target that is beyond 72% of
its range — ground units only; aircraft and ships hold position.

## Choosing a weapon

Each armed unit has a **primary** weapon. Some also have a **secondary** used
against particular target classes, falling back to the primary when the
secondary magazine is empty:

| Unit | Secondary | Used against |
|---|---|---|
| M2A4 Bradley | TOW-class guided missile | vehicles and structures |
| F-16C | Air-to-air guided missile | aircraft |
| A-10C | Bomb / precision strike store | structures |
| AH-64E | Hellfire-class guided missile | vehicles and structures |
| Virginia-class | Tomahawk land-attack missile | structures |
| Arleigh Burke | Surface-to-air missile; anti-submarine weapon | aircraft; submarines |
| Ticonderoga | Area air-defense missile | aircraft |

Weapon profiles carry ammunition type, projectile speed, penetration index,
splash radius, whether the round is guided, arc height and rounds per shot. See
`weaponProfile` in `src/game/combat.ts` for every value.

## Damage at the muzzle

```
damage = base damage
       × matchup multiplier            (units.md matrix)
       × rank damage                   (career.md)
       × (0.85 + 0.08 × rank accuracy + 0.07 × rank morale)
       × (0.9 + career discipline ÷ 500)
       × weapon condition
```

Reload time is `rate × rank reload ÷ max(0.35, weapon condition)` — a damaged
weapon fires slower as well as weaker.

## Projectiles

Every shot is a projectile with travel time; nothing hits instantly.

- **Unguided** rounds fly to where the target *was* when fired, so moving
  targets can be missed.
- **Guided** rounds re-aim at the live target every step, turning at up to
  2.4 rad/s.
- **Arcing** rounds (artillery, rockets, grenades) follow a ballistic height
  curve, purely visual — the simulation is 2D.
- A round lands when it reaches its aim point (or after twice its expected
  flight time). It hits the intended target only if the target is within 42
  units of the impact point.
- **Splash** damages every non-friendly actor within the splash radius, falling
  off linearly with distance to a minimum of 18%. There is no friendly fire.

Each impact also creates a short visual blast ring and particles.

## Armor and penetration

The hit's **impact zone** depends on where the shooter fired from relative to
the target's heading: **front** within 60° of the nose, **rear** within 60° of
the tail, **side** otherwise. High-explosive and fragmentation rounds always
count as **roof** hits.

Each kind has a game armor rating per zone (front / side / rear / roof):

| Unit | Front | Side | Rear | Roof |
|---|--:|--:|--:|--:|
| Main Battle Tank | 92 | 54 | 32 | 26 |
| M2A4 Bradley | 44 | 28 | 18 | 14 |
| AAVP7A1, Stryker MGS | 34 | 24 | 16 | 12 |
| Siege (MLRS) | 30 | 20 | 14 | 12 |
| Paladin | 28 | 18 | 12 | 10 |
| M-SHORAD | 24 | 17 | 12 | 9 |
| Stryker RV | 22 | 16 | 12 | 8 |
| Harvester | 12 | 9 | 7 | 5 |
| Cruiser | 48 | 42 | 36 | 32 |
| Carrier | 46 | 40 | 34 | 30 |
| Destroyer | 42 | 38 | 34 | 30 |
| Submarine | 38 | 34 | 30 | 26 |
| Landing craft | 18 | 14 | 10 | 8 |
| Patrol craft | 16 | 12 | 9 | 7 |
| AC-130J | 9 | 8 | 7 | 6 |
| A-10C, AH-64E, CH-47F | 8 | 7 | 6 | 5 |
| F-16C | 3 | 3 | 3 | 2 |
| Everything else (infantry, structures, logistics) | 3 | 3 | 3 | 2 |

The round **penetrates** if its penetration index is at least the zone's armor:

- Penetrating: damage × `min(1.35, 0.78 + (penetration − armor) ÷ 150)`.
- Not penetrating: damage × `max(0.06, 0.28 − (armor − penetration) ÷ 180)`.

Then divide by the victim's rank armor factor and apply splash falloff.

Example: a 120 mm APFSDS round (penetration 96) against an MBT's front (92)
penetrates for ×0.81; against its rear (32), ×1.21. A 25 mm Bushmaster burst
(28) against the MBT's front does ×0.06.

## Subsystem damage and fire

Hits also degrade four subsystems, each from 100% down:

| Zone | Mostly damages |
|---|---|
| Rear | engine (and some mobility) |
| Side | mobility (and some weapon) |
| Front | weapon and sensors |
| Roof | sensors (and some weapon) |

Severity scales with damage (capped) and is cut to 18% if the round did not
penetrate. Explosive, fragmentation, shaped-charge and guided-missile hits can
also start a **fire**, which burns 3 HP per second at full intensity and dies
down slowly.

Effects:

- **Engine** below 65% → speed ×0.72; below 35% → ×0.48.
- **Mobility** below 70% → speed ×0.8; below 40% → ×0.58.
- **Weapon** condition scales damage and slows reload.
- **Sensors** scale vision and detection range (floor 12%).

A repair depot or recovery vehicle restores subsystems and puts out fires.

## Fuel, ammunition and resupply

Every armed unit has a finite primary magazine, and some a secondary. Each shot
uses the weapon's rounds-per-shot.

| Who | Uses | Resupplies at | Rate |
|---|---|---|---|
| Vehicles | fuel while moving (≈14 min at full speed from full); at 0 fuel they stop | powered Field Repair Depot within 105 units, logistics truck | depot: fuel 3%/s, ammo 2/s, secondary 0.8/s |
| Aircraft | fuel always (0.32%/s, ≈5 min); out of fuel cannot fire | Air Command within 90 units | fuel 2.2%/s, ammo 1.4/s, secondary 0.45/s |
| Ground units and ships with both magazines empty | — | powered repair depot (ground) or Naval Yard (ships) within 105 | ammo 2.5/s, secondary 0.8/s |

Automatic behaviour:

- Aircraft (except the Chinook) return to the nearest Air Command when fuel
  drops below 22% or both magazines are empty.
- Units that run dry move to their nearest powered support building.

**Repair depot.** While powered, it repairs one damaged friendly (any domain
except infrastructure) within 105 units at a time: 9 HP/s, 2.5% subsystem
condition/s, and extinguishes fires.

**Logistics truck** (300 stores) and **recovery vehicle** (240 stores) service
friendly *vehicles* automatically when idle, choosing the most needy relative to
distance. Trucks restore fuel and ammunition (a secondary round costs 4 stores);
recovery vehicles restore HP, subsystems and fires in place — they do not tow.
Both refill at a powered repair depot. Moving one manually overrides automatic
service until it arrives. Stores are normalized game units, not litres or real
ammunition.

## Kills

A kill gives the shooter 140 experience, +1.5 aggression and +0.8 accuracy, and
may award medals — see [career](career.md). Destroyed actors are removed at the
end of the step.
