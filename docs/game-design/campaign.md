# Campaign and operations

A campaign is a chain of battles — **operations** — on the same Iron Valley
map. Your base and your surviving units carry over; the enemy rebuilds and
grows tougher. Values are from `src/game/engine.ts` as of 2026-11-30.

## A battle

Each operation is won by eliminating the enemy Command HQ — destroying it, or
capturing it with an engineer. If you lose your own Command HQ, you lose.

When a battle ends:

- every surviving mobile unit on the winning side gains 180 experience and one
  battle survived, and is checked for promotion and medals
  ([career](career.md));
- the result is recorded once; a win increments the campaign win count;
- the simulation stops.

## The next operation

After a win, **Deploy Next Operation** (in Tactical Orders) starts the next
battle:

- In-flight projectiles and effects are cleared.
- Any enemy build job still queued is refunded to the enemy budget.
- A new enemy base is spawned: Command HQ, Power Station, Vehicle Works, a Main
  Battle Tank and a Rocket Trooper.
- Every **second** operation also adds an enemy Air Command and an F-16; every
  **third** adds a Naval Yard and a destroyer.
- Every red mobile unit's HP (current and maximum) is scaled by
  `1 + min(0.8, 0.08 × campaign wins)` — up to +80% after ten wins.
- Your base, credits, ore deposits (already depleted ones stay depleted) and
  veterans remain.

There is no next operation after a defeat; load a save to continue.

## What carries over

| Carries over | Resets |
|---|---|
| Your structures, units, careers, credits | Projectiles and impact effects |
| Ore depletion and harvester state | Battle result |
| Enemy budget (plus refunds) and any surviving enemy forces | — |
| Campaign wins, operation number, simulation clock (and so weather) | — |

## Saving

`Ctrl+S` or the Save order writes the whole campaign to the browser's local
storage; Load restores it. One slot per browser. Saves from all earlier builds
still load. See [ADR-0010](../adr/0010-saves-are-versioned-json-in-localstorage-migrated-on-load.md).

## Not yet designed

There is no mission framework, briefing, objectives other than "destroy the
HQ", map variety, or difficulty setting. These are on the [roadmap](../roadmap.md).
