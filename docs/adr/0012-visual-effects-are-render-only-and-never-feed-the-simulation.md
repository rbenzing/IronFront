# ADR-0012: Visual effects are render-only state and never feed back into the simulation

- **Status:** Accepted
- **Date:** 2026-11-30 (recorded retroactively)
- **Build:** 1.6.0 completion passes 8, 12, 13, 14 and 19

## Context

The 1.6.0 completion passes added a lot of presentation: a rotating sun,
particles (smoke, fire, dust, flashes, debris), suspension travel, rotating
wheels, decorative vegetation, and a weather cycle. Each could plausibly affect
gameplay — dust could obscure sight, trees could block movement, a bouncing
chassis could change line of sight. Letting them do so would make the
simulation depend on frame rate and renderer state, and break the separation in
[ADR-0001](0001-simulation-is-plain-typescript-independent-of-react-and-rendering.md).

## Decision

Lighting, particles, suspension travel, running-gear rotation and vegetation
live in `src/ui/` and are read-only with respect to the simulation. They may
read simulation state (actor positions, velocity, fire level, impacts,
`travelDistance`), but nothing in `src/game/` reads them. Particles are visual
only and are not saved.

When an effect should matter to gameplay, it moves into `src/game/` as a pure
function the renderer also calls. Weather is the precedent: render-only in
pass 14, moved into the simulation in pass 15 so that rain affects mobility and
detection and both sides read the same `weatherAt(tick)`.

## Consequences

- Visual work cannot break gameplay or saves.
- Vegetation does not block movement or sight; smoke does not hide units. This
  can look wrong to a player.
- `travelDistance` (wheel rotation) is stored on the actor and so is saved,
  even though only the renderer uses it.
