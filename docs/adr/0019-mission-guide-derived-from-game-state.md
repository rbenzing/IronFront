# ADR-0019: Mission guide derived from game state

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

New players were given a single static directive ("Destroy hostile command") and a paragraph of rules, with no indication of how to select, order, build or train. Tutorial systems that record scripted progress drift out of sync with saves and with what the player actually did.

## Decision

- A pure function `guideSteps(engine, progress, baseline)` in `src/ui/guide.ts` produces six ordered steps: select forces, give a move order, train reinforcements, expand the base, find the enemy, destroy the hostile command.
- Completion is **derived from engine state** wherever possible: queue length and unit/structure counts against a baseline captured when the operation starts, hostile visibility, battle result. Only *select* and *move*, which leave no lasting state, are reported by the UI as progress flags.
- The sidebar shows the first incomplete step (title + concrete hint) as *NEXT OBJECTIVE*, with an expandable checklist. It can be turned off in Options.
- No tutorial state goes into the engine or save files.

## Consequences

- Positive: the guide can't disagree with the game, works after loading a save, and is unit-tested (`guide.test.ts`).
- Positive: the simulation stays free of UI concerns.
- Negative: after loading a save the select/move steps start incomplete again (UI-only flags are not persisted).
- Negative: hint text names UI elements (tab names), so renaming them means updating `guide.ts`.
