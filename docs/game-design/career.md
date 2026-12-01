# Career, rank and veterancy

Every mobile unit — infantry, vehicle, aircraft or ship — has its own career
record from the moment it is spawned. Structures and infrastructure do not.
Values are from `src/game/progression.ts` and `src/game/engine.ts` as of
2026-11-30.

## Earning experience

| Source | Experience |
|---|--:|
| Time deployed (not embarked) | 0.25 per second (15 per minute) |
| Destroying an enemy | 140 |
| Capturing a structure (engineer) | 120 |
| Being on the winning side when a battle ends | 180 |

## The rank ladder

Thirteen ranks, shared by every branch; the inspector shows the branch
separately (INFANTRY, ARMORED, AIR WING, FLEET). Each rank multiplies the unit's
combat attributes.

| # | Rank | XP | Damage | Armor | Reload | Aggression | Accuracy | Morale |
|--:|---|--:|--:|--:|--:|--:|--:|--:|
| 0 | Recruit | 0 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 | 1.00 |
| 1 | Private | 80 | 1.04 | 1.02 | 0.98 | 1.04 | 1.03 | 1.04 |
| 2 | Lance Corporal | 220 | 1.08 | 1.04 | 0.96 | 1.08 | 1.06 | 1.08 |
| 3 | Corporal | 430 | 1.13 | 1.07 | 0.94 | 1.12 | 1.10 | 1.12 |
| 4 | Sergeant | 720 | 1.18 | 1.10 | 0.92 | 1.16 | 1.14 | 1.16 |
| 5 | Staff Sergeant | 1,100 | 1.24 | 1.13 | 0.90 | 1.20 | 1.18 | 1.20 |
| 6 | Warrant Officer | 1,580 | 1.30 | 1.16 | 0.88 | 1.24 | 1.22 | 1.24 |
| 7 | Lieutenant | 2,200 | 1.37 | 1.20 | 0.86 | 1.28 | 1.27 | 1.30 |
| 8 | Captain | 3,000 | 1.45 | 1.24 | 0.84 | 1.32 | 1.32 | 1.36 |
| 9 | Major | 4,000 | 1.54 | 1.28 | 0.82 | 1.36 | 1.37 | 1.42 |
| 10 | Colonel | 5,300 | 1.64 | 1.33 | 0.80 | 1.40 | 1.42 | 1.50 |
| 11 | Brigadier | 6,900 | 1.75 | 1.38 | 0.78 | 1.44 | 1.48 | 1.58 |
| 12 | General | 9,000 | 1.88 | 1.44 | 0.76 | 1.48 | 1.55 | 1.68 |

How each attribute is used (formulas in [combat](combat.md)):

- **Damage** multiplies every shot.
- **Armor** divides incoming damage.
- **Reload** multiplies time between shots.
- **Aggression** extends target detection range.
- **Accuracy** and **morale** add to outgoing damage.

Promotion is immediate when experience crosses a threshold and is announced in
the message bar. Time alone reaches Private in about 5 minutes and Sergeant in
about 48; combat is the fast route.

## The career record

| Field | Meaning |
|---|---|
| Service time | Milliseconds deployed |
| Kills | Enemies destroyed |
| Damage dealt / taken | Running totals after armor |
| Battles survived | Battles that ended with this unit alive on the winning side |
| Aggression | Starts at 50; +1.5 per kill (max 100); extends detection range |
| Accuracy | Starts at 50; +0.8 per kill (max 100) |
| Discipline | Starts at 50; +0.2 for every blue mobile survivor each time any actor is destroyed (max 100); adds to outgoing damage |
| Medals | See below |
| Last promotion | Name of the most recent rank reached |

`deployments` is always 1 and `assists` is never incremented — the fields exist
in the record but nothing updates them yet.

Note that the discipline bonus is awarded to blue units only.

## Medals

Checked after each kill and at the end of each battle. Each is awarded once.

| Medal | Requirement |
|---|---|
| Combat Action | 5 kills |
| Distinguished Service | 15 kills |
| Warrior Laureate | 30 kills |
| Campaign Survivor | 3 battles survived |
| Iron Veteran | 10 battles survived |
| Meritorious Conduct | 3,000 experience |

## Persistence

Careers are part of every actor in the save, so they survive save and load. The
blue units alive at the end of a won battle carry their careers into the
[next operation](campaign.md).
