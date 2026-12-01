# ADR-0022: The battlefield is drawn from poses interpolated between simulation steps, from one presented scene shared by the renderer and picking

- **Status:** Accepted
- **Date:** 2026-12-01
- **Build:** the unreleased build after 1.6.0 (WP-003b), with the fixed step of [ADR-0021](0021-the-simulation-advances-in-fixed-50-ms-steps-with-a-saved-seeded-random-stream.md)

## Context

With the simulation advancing in fixed 50 ms steps ([ADR-0021](0021-the-simulation-advances-in-fixed-50-ms-steps-with-a-saved-seeded-random-stream.md)),
the engine moves each unit 20 times a second. A renderer that draws the engine's
positions as they stand shows that stepping on a 60 Hz or 120 Hz display: a
145-unit-per-second aircraft jumps 7.25 world units per step, a 40-unit-per-second
tank 2. The frame rate of the display is not the frame rate of the motion.

Before this decision the live loop passed the browser's frame time to `step()`,
which made the simulation irreproducible ([ADR-0021](0021-the-simulation-advances-in-fixed-50-ms-steps-with-a-saved-seeded-random-stream.md)).
The fixed step fixed that, but it moved the simulation's positions in 50 ms jumps,
so the drawn positions had to be decoupled from the step.

The first implementation drew presented units as views linked to the engine's own
objects through their prototype. Measured against the engine alone, `step()` with
those views attached was 14–34% slower. Presentation must not slow the simulation
it presents, so the views became plain copies.

## Decision

**We draw the battlefield from poses interpolated between simulation steps, from
one presented scene that the renderer and picking both read.**

1. Each frame, the live loop runs whole 50 ms steps ([ADR-0021](0021-the-simulation-advances-in-fixed-50-ms-steps-with-a-saved-seeded-random-stream.md),
   decisions 1–4). Before each step it captures every actor's and every
   projectile's pose. After the frame it publishes `alpha`, the fraction of the
   next step already banked.
2. Each presented item is posed at `alpha` between its captured pose and its live
   pose: position, heading on the shortest arc, turret angle and travel distance,
   and for a projectile its flight time.
3. An item is shown at its live pose, not blended, when it has no captured pose,
   when it moved farther than one step could carry it (24 world units for an
   actor, 150 for a projectile), or when it has just left a transport.
4. The presented items are plain objects owned by the presentation. They are
   reused, refreshed from the engine item on every present, and then posed. The
   engine's objects are never written to, never read as prototypes, and never
   saved.
5. One `PresentedScene` owns the presented lists. The renderer draws those lists,
   and picking reads the same lists. Neither is given the engine's actors. This
   extends [ADR-0007](0007-picking-intersects-the-same-cpu-geometry-the-renderer-draws.md):
   picking intersects the geometry the renderer draws, and both draw the posed copies.
6. The banked time and `alpha` are presentation state, held per game. They are
   never saved and never read by `src/game/`. A new or loaded game starts with an
   empty bank and no captured poses.

## Consequences

- **Good: motion at the display rate.** On a 120 Hz display in a browser, the
  engine position changed on 32 of 180 consecutive frames while the drawn position
  changed on all 180, and a simulated second took one wall second at game speed 1.
- **Good: picking matches the picture.** A pick at the drawn position of three
  moving units returned the right unit.
- **Good: the simulation is not slowed.** With the presenter attached, the mean
  `step()` was 14.22 ms against 14.35 ms for the engine alone over five alternating
  pairs, within run-to-run spread. The prototype-linked views this replaced were
  measured 14–34% slower.
- **Cost: the drawn picture lags the simulation by up to one step (50 ms).**
  Orders take effect immediately in the engine and show one step later.
- **Cost: marquee selection and commands use the real engine positions.** A fast
  unit at the edge of a box can therefore differ from its drawn position by up to
  one step of motion. Selection by click uses the drawn position.
- **Cost: presenting copies about 30 fields per visible unit per frame.**
- **Cost: effects are not interpolated.** Impact effects, weather time and fade
  timers still advance at the simulation rate, 20 times a second.
- **Cost: the banked time is never saved.** A saved game resumes with an empty
  bank and no captured poses, so its first frame snaps. Saves hold simulation
  state only ([ADR-0010](0010-saves-are-versioned-json-in-localstorage-migrated-on-load.md)).
- **Rules out:** views whose prototype is an engine object, and any renderer or
  picking path that reads engine actors directly. The first would reintroduce the
  measured slowdown; the second would split the picture from the picking.
- The frame's cost is recorded in [the performance log](../../orchestration/performance.md),
  not here.
