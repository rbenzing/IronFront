# ADR-0020: Sandbox mode with seeded terrain layouts

- **Status:** Accepted
- **Date:** 2026-11-30
- **Supersedes:** the terrain half of [ADR-0003](0003-terrain-and-weather-are-pure-functions-not-saved-state.md) (weather is unchanged)

## Context

Players wanted a free-build mode: a fresh random battlefield with no starting base, unlimited money and power, every item unlocked, and a way to stage fights. Terrain was hard-coded formulas for the single Iron Valley map, sampled from the engine, pathfinding, line of sight, the camera and the renderer.

## Decision

- **Terrain becomes data.** `TerrainLayout` holds the heightfield terms (broad swell, ridge, rolling noise) and ground-cover patches (mud, scrub, rock band). `IRON_VALLEY` reproduces the original map exactly (regression-tested against the old formulas). `randomTerrain(seed)` derives a layout deterministically from a seed. The southern coastline stays fixed because naval rules depend on it.
- **One active layout as module state** (`setTerrain` / `activeTerrain`), because terrain is sampled from many modules. Threading a layout through every call was judged too invasive for the benefit. The app activates the engine's layout in `startGame()`, before the battlefield (and its renderer) mounts. Engines are never constructed for side effects, so a failed load can't switch the terrain under a running game.
- **`new GameEngine({sandboxSeed})`** creates a sandbox engine:
  - starts with no actors, seeded ore fields, and the whole map explored;
  - credits are never charged (`canAfford`/`charge`), power is always online, and every prerequisite is met;
  - every item, units included, is placed directly on the map. Placement repeats until cancelled, with no refunds needed. Units are validated against terrain they can use (ships on water);
  - a **Place as Friendly / Hostile** switch lets the player stage opponents;
  - no enemy AI, no victory check, and the observer sees the whole map.
- Sandbox sessions **are not saved**. The single save slot stays the campaign's (the save actions are disabled with a reason).
- UI: a **Sandbox** entry on the title screen, and a sandbox card (seed, team switch, New Terrain) in place of the mission guide.

## Consequences

- Positive: the campaign is untouched (same terrain, same rules); sandbox rules are flags at a handful of engine decision points, covered by `sandbox.test.ts`.
- Positive: any map can be reproduced from its seed.
- Negative: the active terrain is global state. Only one game can be simulated per page, and tests that change it must restore `IRON_VALLEY`.
- Negative: hostile units placed in a sandbox have no AI orders; they defend themselves but don't manoeuvre.
- Negative: the coastline and map size are not randomised.
