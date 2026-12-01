# Sandbox

A free-build mode for experimenting with units, structures and terrain. Start it
from **Sandbox** on the title screen. The decision behind it is
[ADR-0020](../adr/0020-sandbox-mode-with-seeded-terrain-layouts.md); the
interface is described in [UI design](../ui/README.md#sandbox).

## How it differs from the campaign

| Rule | Campaign | Sandbox |
| --- | --- | --- |
| Map | Iron Valley | Seeded random layout: ridge, rock band, mud and scrub patches, rolling ground. Same 1240 × 900 size and southern coastline. |
| Starting forces | Base, harvester, rifle squad, tank vs an enemy base | Nothing |
| Ore | Three fixed deposits | Four seeded deposits of 2 400 |
| Credits | 3 200, spent on everything | Unlimited; nothing is charged |
| Power | Generation must cover use or the grid browns out | Always online |
| Prerequisites | Each item requires a structure | Everything is unlocked, including the Command HQ |
| Units | Trained in the production queue at their producer | Placed instantly where you click |
| Placement | Within 500 units of your HQ; one placement per purchase | Anywhere on the map; placement repeats until right-click or Esc |
| Unit terrain | — | A unit can only be placed on terrain it can use (ships on water, ground units on land) |
| Teams | You place friendly forces | **Place as Friendly / Hostile** switch |
| Vision | Fog of war, explored-ground memory | Whole map explored and every actor visible |
| Enemy AI | Builds and attacks | None. Hostile units fight back but don't move on their own. |
| Victory | Destroy the enemy HQ | None; the game never ends |
| Saving | One local campaign slot | Not saved |

Units, combat, terrain mobility, weather and careers work exactly as in the
campaign, so the sandbox is a faithful place to test matchups.

## Terrain seeds

Each sandbox picks a random seed, shown as `TERRAIN #seed` in the header and
sidebar. **New Terrain** starts a fresh sandbox with a new seed. The same seed
always produces the same layout and ore fields (`randomTerrain(seed)` in
`src/game/terrain.ts`); there is no way yet to type a seed in.

Back to [game design](README.md).
