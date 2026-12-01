# Units and combined arms

The full roster, what each unit is for, and which unit beats which. The
authoritative values are the `catalog`, `canEngage` and `weaponMultiplier` in
`src/game/engine.ts`; the tables below were generated from that code on
2026-11-30. If they disagree, the code wins.

Units are grouped into six **domains** — structure, infrastructure, infantry,
vehicle, aircraft, naval — which drive production, movement, targeting and the
build menu tabs. Units on the player's side are **blue**; the enemy is **red**.

## How to read the stats

- **Cost** in requisition credits. **HP** is abstract game hit points.
- **Speed** in world units per second, before terrain, slope, weather, damage
  and formation pacing (see [mobility](terrain-weather-mobility.md)).
- **Range** in world units. **Dmg** is base damage per shot before matchup,
  rank, armor and condition modifiers (see [combat](combat.md)).
- **Reload** in milliseconds between shots, before rank and weapon condition.
- **Power**: positive is consumption, "gen" is generation (see
  [economy](economy.md#power)).
- **Requires** is the structure you must own to build it.

## Structures

| Unit | `kind` | Cost | HP | Power | Range / dmg / reload ms | Requires | Role |
|---|---|--:|--:|--:|---|---|---|
| Command HQ | `command` | — | 1800 | 35 use | — | — | Core base. Loss means defeat. Not buildable. |
| Power Station | `power` | 350 | 520 | +110 gen | — | — | Generates grid power. |
| Fusion Plant | `advancedPower` | 950 | 850 | +260 gen | — | Research Lab | High-output power generation. |
| Ore Refinery | `refinery` | 800 | 900 | 45 use | — | Power Station | Processes ore. Harvesters deliver automatically. |
| Training Barracks | `barracks` | 600 | 650 | 30 use | — | Power Station | Trains infantry. |
| Vehicle Works | `factory` | 1100 | 1050 | 65 use | — | Ore Refinery | Builds ground vehicles. |
| Air Command | `airfield` | 1250 | 850 | 70 use | — | Vehicle Works | Produces and re-arms aircraft. |
| Naval Yard | `shipyard` | 1400 | 1100 | 75 use | — | Ore Refinery | Constructs ships; must be on the southern coastline. |
| Radar Array | `radar` | 750 | 520 | 55 use | — | Training Barracks | 430-unit vision while powered. |
| Field Repair Depot | `repair` | 900 | 780 | 45 use | — | Vehicle Works | Repairs, refuels and rearms nearby friendlies. |
| Research Lab | `tech` | 1500 | 800 | 90 use | — | Radar Array | Unlocks the top tier. |
| Autocannon Turret | `turret` | 500 | 650 | 25 use | 210 / 24 / 850 | Training Barracks | Anti-vehicle perimeter defense. |
| SAM Battery | `sam` | 650 | 540 | 35 use | 290 / 42 / 1300 | Radar Array | Long-range anti-air defense. |
| Garrison Bunker | `bunker` | 420 | 950 | 10 use | 135 / 16 / 700 | Training Barracks | Armored defensive position. |

## Infrastructure

| Unit | `kind` | Cost | HP | Effect in the simulation |
|---|---|--:|--:|---|
| Road Segment | `road` | 18 | 160 | Vehicles and infantry within 28 units get +18% speed and road traction. Laid as a line by dragging. |
| Fortification | `wall` | 28 | 500 | Blocks movement and pathing within 22 units. Laid as a line by dragging. |
| Supply Conduit | `pipe` | 24 | 220 | Visual only. Laid as a line by dragging. |
| Pontoon Bridge | `bridge` | 180 | 700 | **Unverified:** described as letting land units cross water, but no crossing logic exists; ground units cannot enter water with or without one. |

## Infantry

All require Training Barracks except where noted. Infantry have no platform
reference profile.

| Unit | `kind` | Cost | HP | Speed | Range | Dmg | Reload ms | Requires | Role |
|---|---|--:|--:|--:|--:|--:|--:|---|---|
| Rifle Squad | `rifle` | 180 | 125 | 48 | 125 | 12 | 720 | Barracks | Versatile line infantry. |
| Rocket Trooper | `rocket` | 260 | 105 | 42 | 210 | 34 | 1450 | Barracks | Anti-armor; can also engage aircraft. |
| Combat Engineer | `engineer` | 320 | 90 | 45 | — | — | — | Barracks | Captures enemy structures within 48 units. |
| Field Medic | `medic` | 240 | 105 | 46 | — | — | — | Barracks | Heals one wounded friendly infantry within 100 units, about 6 HP/s on average. |
| Marksman | `sniper` | 360 | 75 | 38 | 270 | 48 | 1900 | Radar Array | Infantry only; longest infantry sight (245). |
| Incendiary Team | `flamethrower` | 280 | 120 | 40 | 85 | 26 | 500 | Barracks | Short-range anti-infantry. |
| Grenadier | `grenadier` | 230 | 110 | 42 | 150 | 25 | 1200 | Barracks | Arcing area damage vs infantry and structures. |
| AA Specialist | `antiAir` | 250 | 105 | 42 | 180 | 28 | 1050 | Radar Array | Aircraft only. |

The catalog text also says engineers "repair bridges"; no bridge repair exists.

## Vehicles

| Unit | `kind` | Cost | HP | Speed | Range | Dmg | Reload ms | Requires | Role |
|---|---|--:|--:|--:|--:|--:|--:|---|---|
| M1127 Stryker RV | `scout` | 420 | 260 | 86 | 145 | 12 | 500 | Vehicle Works | Fast reconnaissance and harassment. |
| M2A4 Bradley IFV | `apc` | 650 | 520 | 62 | 120 | 12 | 700 | Vehicle Works | Carries 1 squad; TOW missiles vs armor and structures. |
| M1128 Stryker MGS | `lightTank` | 620 | 460 | 58 | 170 | 27 | 950 | Vehicle Works | Mobile general-purpose armor. |
| Main Battle Tank | `mainTank` | 950 | 780 | 42 | 205 | 52 | 1200 | Vehicle Works | Heavy frontline tank; strongest frontal armor. |
| M270A2 MLRS | `siege` | 1250 | 650 | 28 | 330 | 95 | 2400 | Research Lab | Long-range arcing rockets; structure breaker. |
| M109A7 Paladin | `artillery` | 1000 | 440 | 32 | 360 | 72 | 2100 | Radar Array | Longest-range indirect fire. |
| M-SHORAD Stryker | `flak` | 780 | 500 | 48 | 220 | 36 | 850 | Radar Array | Anti-air and anti-infantry. |
| Logistics Truck | `supplyTruck` | 650 | 300 | 43 | — | — | — | Vehicle Works | Refuels and rearms vehicles from 300 field stores. |
| Armored Recovery Vehicle | `recoveryVehicle` | 950 | 650 | 30 | — | — | — | Vehicle Works | Repairs vehicles in place from 240 field stores. |
| Ore Harvester | `harvester` | 850 | 680 | 30 | — | — | — | Ore Refinery | Mines ore and delivers it to a refinery. |
| AAVP7A1 Amphibious Assault Vehicle | `amphibious` | 880 | 580 | 48 | 155 | 22 | 850 | Vehicle Works | The only ground unit that can enter water. |

## Aircraft

All require Air Command to build, and an Air Command to exist when ordered.

| Unit | `kind` | Cost | HP | Speed | Range | Dmg | Reload ms | Requires | Role |
|---|---|--:|--:|--:|--:|--:|--:|---|---|
| F-16C Fighting Falcon | `fighter` | 900 | 340 | 145 | 240 | 48 | 650 | Air Command | Air superiority; missiles vs aircraft. Cannot engage infantry. |
| A-10C Thunderbolt II | `bomber` | 1250 | 420 | 95 | 190 | 115 | 1900 | Air Command | Ground attack; bombs vs structures. |
| AH-64E Apache | `helicopter` | 1100 | 390 | 82 | 210 | 34 | 700 | Air Command | Engages everything; Hellfires vs armor and structures. |
| AC-130J Ghostrider | `gunship` | 1550 | 620 | 62 | 230 | 65 | 900 | Research Lab | Heavy anti-infantry close-air support. |
| CH-47F Chinook | `transport` | 800 | 460 | 90 | — | — | — | Air Command | Carries 4 squads. |

## Naval

All require a Naval Yard to exist when ordered.

| Unit | `kind` | Cost | HP | Speed | Range | Dmg | Reload ms | Requires | Role |
|---|---|--:|--:|--:|--:|--:|--:|---|---|
| Mark VI Patrol Craft | `patrolBoat` | 520 | 340 | 62 | 150 | 18 | 600 | Naval Yard | Fast coastal patrol; cannot hit structures or aircraft. |
| Arleigh Burke Destroyer | `destroyer` | 1050 | 820 | 42 | 250 | 48 | 1050 | Naval Yard | Multi-role; the submarine hunter. |
| Virginia-class Submarine | `submarine` | 1150 | 560 | 38 | 280 | 85 | 2100 | Naval Yard | Torpedoes vs ships; Tomahawks vs structures. |
| Ticonderoga Cruiser | `cruiser` | 1600 | 1100 | 30 | 390 | 92 | 1900 | Research Lab | Longest range in the game; area air defense. |
| Nimitz-class Carrier | `carrier` | 2100 | 1450 | 24 | — | — | — | Research Lab | Unarmed. No air-operations mechanic yet. |
| LCU Landing Craft | `landingCraft` | 700 | 620 | 34 | — | — | — | Naval Yard | Carries 50 squads. |

The catalog describes the submarine as a "stealth" platform; there is no
stealth mechanic — it is detected like any ship.

## Who can engage whom

`—` means the attacker cannot target that class at all. Otherwise the value is
the damage multiplier for the matchup. "Surface ship" is any naval unit other
than the submarine.

| Attacker | Infantry | Vehicle | Structure | Aircraft | Surface ship | Submarine |
|---|---|---|---|---|---|---|
| Autocannon Turret | ×0.75 | ×1.35 | ×1 | — | — | — |
| SAM Battery | — | — | — | ×1.8 | — | — |
| Garrison Bunker | ×1 | ×1 | ×1 | — | — | — |
| Rifle Squad | ×1 | ×1 | ×1 | — | — | — |
| Rocket Trooper | ×0.45 | ×1.55 | ×1.35 | ×1.2 | — | — |
| Marksman | ×2.25 | — | — | — | — | — |
| Incendiary Team | ×1.65 | ×0.45 | ×0.6 | — | — | — |
| Grenadier | ×1.35 | ×0.75 | ×1.25 | — | — | — |
| AA Specialist | — | — | — | ×1.8 | — | — |
| M1127 Stryker RV | ×1 | ×1 | ×1 | — | — | — |
| M2A4 Bradley IFV | ×1.5 | ×1.35 | ×0.6 | — | — | — |
| M1128 Stryker MGS | ×0.8 | ×1.45 | ×1.1 | — | — | — |
| Main Battle Tank | ×0.7 | ×1.25 | ×1 | — | — | — |
| M270A2 MLRS | ×1.25 | ×1.35 | ×1.5 | — | — | — |
| M109A7 Paladin | ×1.5 | ×1.25 | ×1.55 | — | — | — |
| M-SHORAD Stryker | ×1.2 | ×0.65 | ×0.65 | ×1.6 | — | — |
| AAVP7A1 | ×1 | ×1 | ×1 | — | — | — |
| F-16C | — | ×1.2 | ×1.05 | ×1.7 | ×1.1 | ×1.1 |
| A-10C | ×1.35 | ×1.8 | ×0.65 | — | — | — |
| AH-64E | ×1.25 | ×1.7 | ×1.1 | ×0.65 | ×1.05 | ×1.05 |
| AC-130J | ×1.65 | ×1.15 | ×0.75 | — | — | — |
| Mark VI Patrol Craft | ×1 | ×1 | — | — | ×1 | ×1 |
| Arleigh Burke Destroyer | ×0.9 | ×0.9 | ×1.1 | ×0.85 | ×1.15 | ×1.8 |
| Virginia-class Submarine | — | — | ×1.25 | — | ×1.55 | ×1.55 |
| Ticonderoga Cruiser | ×1.5 | ×1.25 | ×1.55 | ×1 | ×1.1 | ×1.1 |

Unarmed: all non-defensive structures, the engineer, medic, harvester,
logistics truck, recovery vehicle, Chinook, carrier and landing craft. (The
harvester has a weapon profile in `combat.ts` but zero range, so it never
fires.)

### What the matrix means in play

- **Air defense is specialised.** Only SAM batteries, AA specialists, rocket
  troopers, M-SHORAD, the F-16, the Apache, the destroyer and the cruiser can
  hit aircraft. Turrets and bunkers cannot.
- **Land cannot hit sea.** No infantry, vehicle or defensive structure can
  target ships. Ships are countered by aircraft (F-16, Apache) and other ships.
- **Submarines** are hunted best by destroyers (×1.8) and can only be engaged by
  naval units and the F-16 / Apache.
- **Specialists are sharp.** The marksman deals ×2.25 to infantry and nothing
  else; the A-10 deals ×1.8 to vehicles; artillery and the cruiser are
  structure breakers.

## Transports

| Transport | Squad slots | Notes |
|---|--:|---|
| M2A4 Bradley IFV | 1 | Also armed |
| CH-47F Chinook | 4 | Flies directly |
| LCU Landing Craft | 50 | Restricted to water; see below |

Each squad slot holds one infantry unit, which represents an abstract
seven-person element; the reference personnel capacity (for example 7
passengers for the Bradley) is shown separately in the inspector.

- **Embark:** select a transport and infantry together, then use the embark
  order. Infantry within 90 units board until slots run out.
- **Disembark:** select the transport and use the disembark order; passengers
  appear in a small grid beside it. The landing craft unloads beside itself even
  on water — there are no beaching rules yet.
- Embarked units are not drawn and cannot fight, be targeted or take splash
  damage. If the transport is destroyed, they are destroyed with it.

## Special roles

- **Engineer** — captures any enemy structure within 48 units, including the
  Command HQ, which wins the battle. The captured structure changes side at 50%
  of its maximum HP; the engineer earns 120 experience.
- **Medic** — see the infantry table. Medic healing is random each step, so the
  rate is an average.
- **Harvester** — see [ore and harvesters](economy.md#ore-and-harvesters).
- **Logistics truck and recovery vehicle** — see
  [combat: resupply](combat.md#fuel-ammunition-and-resupply).
- **Repair depot** — see [combat: resupply](combat.md#fuel-ammunition-and-resupply).

## Platform references

Units labelled with real designations draw their proportions and inspector data
from public references. See [platform references](platform-references.md).
