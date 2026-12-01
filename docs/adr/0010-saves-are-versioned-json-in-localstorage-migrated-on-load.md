# ADR-0010: Campaign saves are versioned JSON in localStorage, migrated on load

- **Status:** Accepted
- **Date:** 2026-11-30 (recorded retroactively)
- **Build:** local saves before 1.0.0; schema numbers 5 → 10 across 1.1.0 – 1.6.0

## Context

The campaign carries state across battles — unit careers, ore depletion, the
enemy budget, wins — so it has to persist. The game runs entirely in the
browser with no server or account. The state shape changed in almost every
build (velocity in 1.0.0, projectiles and subsystems in 1.1.0, enemy budget in
1.4.0, enemy queue in 1.6.0), and the project chose to keep old saves loadable
rather than discard them.

## Decision

- `GameEngine.serialize()` writes the full simulation state — actors (with
  careers, cargo, ammunition, subsystems, formation membership), projectiles,
  ore fields, credits, build queue, enemy credits and queue, tick, campaign
  counters — as one JSON document with a `version` field. The version is
  incremented whenever the shape changes; it reached 10 in 1.6.0 completion
  pass 2.
- `GameEngine.restore(raw)` accepts every earlier version, validates the basics,
  and fills any field missing from an older save with a sensible default
  (for example full fuel, serviceable subsystems, the default ammunition load,
  a fresh career, the original ore fields).
- The UI saves to `localStorage` under the key `ironfront-save-v1`. The `v1`
  in the key is not the schema version; the schema version lives inside the
  document. There is one save slot.
- Derivable state is not saved: terrain and weather are recomputed
  ([ADR-0003](0003-terrain-and-weather-are-pure-functions-not-saved-state.md)),
  and visual state (particles, camera) is not persisted.

## Consequences

- Saves from any earlier build still load.
- Migration is a pile of `??` defaults inside `restore`; there is no per-version
  migration step, so a field whose *meaning* changes cannot be migrated cleanly.
- One slot, one browser: clearing site data loses the campaign, and saves cannot
  move between devices.
- JSON of every actor is fine for current sizes; it is not compact.
- A save made mid-placement or mid-drag does not keep that UI state; placement
  is cleared on restore.
