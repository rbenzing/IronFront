# ADR-0017: Persistent explored-terrain memory for fog of war

- **Status:** Accepted
- **Date:** 2026-11-30
- **Related:** extends [ADR-0009](0009-fog-of-war-is-derived-from-per-actor-vision-sources.md) (enemy detection is unchanged); adds save schema 11 under [ADR-0010](0010-saves-are-versioned-json-in-localstorage-migrated-on-load.md)

## Context

The renderer shaded every terrain tile outside *current* friendly vision. As units moved, land they had already scouted went dark again and was "revealed" again on the next pass. Players found this confusing; the expected RTS convention separates the *shroud* (never seen) from *fog* (seen before, but not currently observed).

## Decision

- The engine owns an **explored grid**: `FOG_CELL = 20` world units, `FOG_COLS × FOG_ROWS = 62 × 45` cells, matching the renderer's terrain tiles. `revealExplored()` marks every cell whose centre lies inside a friendly vision source; it runs on construction, every `step()`, and after `restore()`.
- Explored cells **stay revealed for the rest of the campaign**. The grid is saved (save version 11, older saves accepted and re-derived from current vision).
- The renderer receives `explored(x,y)` and draws shroud only on unexplored cells. Ore fields are drawn only on explored ground.
- **Hostile visibility is unchanged**: enemies are shown only while `isVisibleTo('blue', …)` is true. Exploring an area does not reveal enemies later.

## Consequences

- Positive: scouted terrain stays visible, so the map reads as a growing body of knowledge; enemy concealment is unaffected.
- Positive: it's game state, so it persists with saves and is unit-tested (`fog.test.ts`, `storage.test.ts`).
- Negative: there is no visual distinction yet between "explored but not observed" and "currently observed" terrain. A dimmed fog layer would need blending in the renderer.
- Negative: save files grow by ~2.8 KB (one character per cell).
