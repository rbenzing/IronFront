# Session handoff

Rewritten by the orchestrator at the end of every cycle and before stopping.
Printed into each new session by `.claude/hooks/session-start.mjs`. Keep it
under 40 lines; detail belongs in [backlog.md](backlog.md) and [log.md](log.md).

**Updated:** 2026-12-01, cycle 4 in progress
**Branch:** `orchestration/bootstrap`, pushed to `origin` after each accepted package; `main` untouched

## Last verified state

- `npm run check` green on an isolated copy at commit e53d100 (WP-046): lint
  clean, 325 tests in 42 files, long battle 66 (one expected failure: the
  waypoint orbit on seed 5, fixed by WP-035 in flight), strict build.
- Accepted and committed: WP-001, 002, 008, 003a, 003b, 004, 005, 027, 032,
  033, 044, 045, 046, 057 (GPL-3.0-only); designs WP-041, 042, 043.
  ADR-0023 Accepted; ADR-0024 Proposed.
- Owner: push after each accepted package. Pull request #2
  (github.com/rbenzing/IronFront/pull/2) carries this branch into `main`; every
  push updates it; the owner merges. `gh` is not installed — it was opened
  through the API with the stored git login, on the owner's say-so, once.

## In flight — the tree is NOT quiet; agents share it

| Package | State | Touches |
|---|---|---|
| WP-035 (+036) waypoint orbit, harvester cargo | implemented; code review and QA running | `src/game/engine.ts`, `physics.ts`, `arrival.test.ts`, long-battle and determinism tests |
| WP-048 asset pipeline | R1 done (report: scratchpad `wp048-r1-report.md`); second security review running | `src/render/glb*`, `assetBudgets*`, `assets/`, `tools/assets/`, `public/models/`, one `package.json` script |
| WP-047 perspective orbit camera | implementing | `src/render/` camera, plan, picking; `src/ui/World.tsx`, `MeshPicking.ts` |

Nothing in flight is accepted. Review reports are not on disk.

## Next action

1. Accept each from an isolated copy (`git archive HEAD` + its files + a
   `node_modules` junction; `log.md` framework notes). WP-047 changes the
   picture: verify in the real page (select, marquee, placement, move order at
   three poses), needs the architecture gate and the camera ADR.
2. Then WP-049 (loaded models; needs 047 and 048), WP-023 (chunked terrain),
   WP-056 (city generator), WP-034, WP-028, WP-013. Run alone: WP-012, WP-017.
3. Retrospective overdue: `knowledge-synthesizer` on `log.md`.

## Open questions for the owner

D1–D8 in "Needs a human decision" in [backlog.md](backlog.md). None blocks
current work.
