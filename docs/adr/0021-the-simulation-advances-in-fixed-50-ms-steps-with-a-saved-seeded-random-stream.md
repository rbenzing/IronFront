# ADR-0021: The simulation advances in fixed 50 ms steps with a seeded random stream saved in the game state

- **Status:** Accepted
- **Date:** 2026-12-01
- **Build:** implemented in the unreleased build after 1.6.0, with save schema 12; proposed against 1.6.0 (save schema 11)

## Context

Replays, state-hash regression tests, a headless long-battle harness and any
future multiplayer all need one property: the same starting state and the same
ordered calls produce the same state. `GameEngine.step` does not have it today
(see [the overview](../architecture/overview.md#determinism-honestly) and the
last consequence of
[ADR-0003](0003-terrain-and-weather-are-pure-functions-not-saved-state.md)).

**What makes the step irreproducible.** `src/game/` was searched on
2026-12-01 for every source of nondeterminism. Line numbers are from that day.

| Source | Where | Verdict |
| ------ | ----- | ------- |
| `dt` follows the browser frame, scaled by game speed | simulation loop in `src/ui/App.tsx` | must change |
| `Math.random()` — spawn offset of a produced unit | `engine.ts` `step`, build-queue completion | must change |
| `Math.random()` — medic healing chance | `engine.ts` `step`, medic branch | must change |
| `restore()` overwrites `message`, which `serialize()` writes but `restore()` never reads | `engine.ts` `serialize`, `restore` | must change |
| `restore()` calls `revealExplored()` even when the save carries `explored`, so a loaded game has revealed cells the saving game had not yet | `engine.ts` `restore` | must change |
| JSON key order of an actor depends on its history (`delete a.formationId`, optional fields assigned later, `undefined` fields dropped by JSON) | `engine.ts` `orderMove`, `command`, `step`, `serialize` | must change |
| Active terrain layout is module state | `terrain.ts` `setTerrain` / `activeTerrain` | accepted limit ([ADR-0020](0020-sandbox-mode-with-seeded-terrain-layouts.md)) |
| `placement` and `placementTeam` are not saved | `engine.ts` | accepted limit ([ADR-0010](0010-saves-are-versioned-json-in-localstorage-migrated-on-load.md)) |
| `sin`, `cos`, `atan2`, `exp`, `pow`, `hypot` are not required to be correctly rounded | `engine.ts`, `physics.ts`, `combat.ts`, `terrain.ts`, `weather.ts`, `geometry.ts`, `formation.ts`, `logistics.ts` | accepted limit |
| `-0`, `NaN` and `Infinity` do not survive JSON | `serialize` | accepted limit; no saved field is expected to hold them |
| The UI writes `engine.message` and `engine.placementTeam` directly | `App.tsx` `save`, sandbox team switch | harmless once `message` leaves the save |
| `Date`, `performance`, timers, `crypto` | no hit in `src/game/` | deterministic already |
| Ids: `nextId++` (`spawn`, formation id in `command`), `projectileId++` | `engine.ts` | deterministic already — both counters are saved |
| `sort` by distance with no tie-break (6 in `engine.ts` `step`, 2 in `formation.ts`) | lines 172, 183 ×2, 187, 188, 194; `formation.ts` 11, 14 | deterministic already — `Array.prototype.sort` is stable, ties fall back to actor order, which is saved |
| `sort` with an id tie-break | `engine.ts` 176, `formation.ts` 13 | deterministic already |
| `Map` / `Set` iteration (`victims.values()`, `groups.values()`) and lookups (`findPath`, `actorsById`, `livingIds`) | `engine.ts` 140, 199–203; `formation.ts` 5, 22–24 | deterministic already — insertion order |
| `for…in`, `Object.keys/values/entries`, locale-dependent string calls | no hit in `src/game/` outside tests | deterministic already |
| Constant kind sets at module level | `combat.ts` 20–22, `geometry.ts` 6–7, `terrain.ts` 72–76 | deterministic already |
| `PriorityQueue.sequence` | `priorityQueue.ts` 7 | deterministic already — one queue per `findPath` call |
| Seeded generators for sandbox terrain and ore | `terrain.ts` `randomTerrain`, `engine.ts` `sandboxOreFields` | deterministic already |
| `dt`-dependent thresholds: planner `tick%9500<dt`, replan `blockedMs`, the 100 ms clamps in `integrateMotion` and `advanceProjectile` | `engine.ts` 204, 185; `physics.ts` 35; `combat.ts` 81 | deterministic once `dt` is constant |
| Sandbox seed from `Math.random()` | `App.tsx` `newSandbox` | accepted — entropy enters once, at game creation, in the UI |

**What an experiment showed.** With `Math.random` stubbed to a constant and
`step(50)`, two engines given the same 900-step script (move orders,
production, the enemy planner) produced identical `serialize()` strings. A
game saved, restored into a new engine and continued reached the same state as
the uninterrupted run at all 35 cut points tried — but only when compared with
keys sorted and `message` removed. The raw strings differed, and at 41 of 179
cut points `restore()` followed by `serialize()` already differed from the save
in `explored`. So `dt` and `Math.random` are the only faults inside the step;
the other three "must change" rows are faults in the save round trip.

**What a step costs.** Measured in Node 24.22.1 on a bundle of `engine.ts`,
default campaign plus N units per side spawned in two facing blocks, 10 s of
simulated time:

| Actors at start | Mean ms per `step(50)` | Mean ms per `step(16)` |
| --------------- | ---------------------- | ---------------------- |
| 14 | 0.10 | 0.09 |
| 54 | 11.1 | 9.1 |
| 114 | 80.9 | 84.2 |

The cost of a step does not depend on `dt`, so simulation CPU is proportional
to steps per second. This is a dense synthetic battle, not a browser profile.

**Forces on the step size.** The tests step at 50 ms (13 of the 15 `.step(`
calls; the other two pass 500 and 1000) and the simulation rules prescribe it.
The live loop feeds about 16.7 ms per frame at 60 Hz, times a game speed of
0.5, 1, 1.5 or 2, in pieces of at most 50 ms. The renderer draws actor
positions as they are; nothing interpolates between steps. `integrateMotion`
and `advanceProjectile` clamp `dt` to 100 ms, so a step above 100 ms loses
time.

## Decision

**The rule.** For one build of the game on one JavaScript engine: two engines
whose `serialize()` strings are equal, given the same sequence of public
method calls in which every step is `step(SIM_STEP_MS)`, with the same terrain
layout active, have equal `serialize()` strings after every call.

1. **The step is 50 ms.** `engine.ts` exports `SIM_STEP_MS = 50` and the live
   loop calls `engine.step(SIM_STEP_MS)` and nothing else. 50 ms is the step
   the tests already verify, it keeps `tick` an integer, it divides every build
   duration and the planner period, and at 20 steps a second it costs a third
   of stepping once per 60 Hz frame. 16 ms was rejected: it tracks a 60 Hz
   display without visible stepping, but it triples simulation CPU against the
   table above and leaves the tests exercising a step the game never takes.
2. **The accumulator lives in the UI loop.** Wall-clock time is presentation
   ([ADR-0001](0001-simulation-is-plain-typescript-independent-of-react-and-rendering.md));
   the engine never sees it and the banked remainder is never saved. Each
   frame banks `clamp(elapsed, 0, 50 ms) × gameSpeed` and runs one step per
   whole 50 ms banked. The arithmetic is a pure, tested function; the loop
   only holds the number.
3. **Game speed scales the time banked, never the step.** Pause and menus
   bank nothing. The remainder under one step is kept across pause, menus and
   speed changes, and dropped only when a new or loaded game starts. It is kept
   because dropping it made every moving unit jump backward on resume. The
   presentation that shows the step is in [ADR-0022](0022-the-battlefield-is-drawn-from-interpolated-poses-of-one-presented-scene.md).
4. **No catch-up beyond one frame.** The 50 ms clamp on elapsed wall time is
   the cap: at most ⌈gameSpeed⌉ steps per frame, two at the fastest setting.
   Time beyond the clamp is discarded, so a slow machine or a returning
   background tab gets a slower game, not a burst of steps.
5. **`step(dt)` still accepts any `dt`,** defaulting to `SIM_STEP_MS`. It is
   deterministic for a given sequence of `dt` values, so no existing test
   changes. Only tests may pass another value.
6. **Randomness is one mulberry32 stream owned by the engine.** The state is a
   single unsigned 32-bit integer, `rng`, advanced with integer operations
   only, so every JavaScript engine yields the same stream. `src/game/` never
   calls `Math.random`, and lint enforces it.
   - New campaign: `new GameEngine({seed})`; the UI draws the seed, as it
     already does for a sandbox. Without `seed`, the stream starts from the
     constant `DEFAULT_SEED`, which keeps tests reproducible.
   - Sandbox: seeded from `sandboxSeed`.
   - A save from schema 11 or earlier: `DEFAULT_SEED`.
7. **Schema 12 saves simulation state only, in canonical form**
   ([ADR-0010](0010-saves-are-versioned-json-in-localstorage-migrated-on-load.md)).
   `serialize()` adds `rng`, drops `message`, and writes object keys in sorted
   order at every level. `restore()` accepts versions 1–12, reads `rng`, and
   no longer calls `revealExplored()` when the save carries `explored`. For a
   schema-12 save, `restore()` then `serialize()` returns the same string.
8. **Tests hold the rule.** Two engines with the same seed and the same
   command script are compared by `serialize()` at checkpoints over 900 steps;
   two seeds must differ; a game saved mid-run, restored into an engine built
   with a different seed and continued must match the uninterrupted run
   exactly.

**Not promised.** Equal results across browsers, JavaScript engine versions or
CPU architectures — the trigonometric and exponential functions the step uses
are not required to round identically. Equal results across builds of the
game, across a different step size, or across a schema migration: a migrated
save is reproducible from the moment it is loaded, not identical to what the
older build would have done. Sandbox sessions are reproducible from their seed
but are not saved. `message`, impact effects and placement mode are outside
the rule.

## Consequences

- Replays, state-hash tests and the headless harness become possible: a run is
  its seed plus the calls made at each step. Recording them is not designed
  here.
- The tests exercise exactly the step the player gets. Before this, they ran
  at 50 ms and the game at about 16.7 ms.
- **Units move 20 times a second.** Without interpolation, motion is visibly
  stepped on a 60 Hz display: a 145-unit-per-second aircraft jumps 7.25 world
  units per step, a 40-unit-per-second tank 2. Anything the renderer derives from
  actor state or `tick` steps with it. Camera, particles and lighting stay
  per-frame ([ADR-0012](0012-visual-effects-are-render-only-and-never-feed-the-simulation.md)).
  The stepped motion is mitigated by presentation-side interpolation, decided in
  [ADR-0022](0022-the-battlefield-is-drawn-from-interpolated-poses-of-one-presented-scene.md).
  Effects and weather time remain at the simulation rate.
- An order takes effect immediately but shows up to 50 ms later.
- At speeds 0.5 and 1.5 the number of steps per frame alternates; at 0.5 the
  game steps 10 times a second.
- Simulation CPU at normal speed falls to a third. When one step costs more
  than 50 ms (114 actors in the table), the game still runs slower than real
  time; this decision bounds the damage and does not fix the cost.
- A game loaded from schema 11 or earlier continues from `DEFAULT_SEED`, so two
  players loading the same old save get the same future.
- Saves change shape: keys are sorted and `message` is gone. Parsing a 15 kB
  save and writing it back with sorted keys took about 0.2 ms in the same Node
  measurement. Saving is not on the frame path.
- The status line no longer survives a save — it never did, because
  `restore()` always replaced it.
- `SIM_STEP_MS` must stay at or below 100 ms while `integrateMotion` and
  `advanceProjectile` clamp there. Changing it changes every battle and
  invalidates any recorded hash.
- The active terrain is still global
  ([ADR-0020](0020-sandbox-mode-with-seeded-terrain-layouts.md)): the rule
  holds only while the engine's own layout is the active one, and two games on
  different layouts cannot be stepped side by side.
- A save taken while a structure is being placed still loses the placement.
- The two seeded generators that already exist (`randomTerrain`,
  `sandboxOreFields`) keep their own algorithm, because sandbox seeds must keep
  producing the same maps.

## Notes

- **2026-12-01 — delivered in two packages.** WP-003a implemented the engine
  side: decisions 5 to 8 and the `SIM_STEP_MS` export of decision 1. WP-003b
  implemented the live loop and its accumulator (decisions 1 to 4) and the
  UI-drawn campaign seed of decision 6, together with the presentation in
  [ADR-0022](0022-the-battlefield-is-drawn-from-interpolated-poses-of-one-presented-scene.md).
  Decision 3 was amended before acceptance to the rule as built (see decision 3).
  The record is Accepted and is not edited further.
- **2026-12-01 — relation to ADR-0017.** Decision 7 narrows one clause of
  [ADR-0017](0017-explored-terrain-memory-for-fog-of-war.md), which has
  `revealExplored()` run after every `restore()`: it now runs after `restore()`
  only when the save carries no usable explored grid. The explored-memory
  decision itself is unchanged.
