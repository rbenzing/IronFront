# Session handoff

Rewritten by the orchestrator at the end of every cycle and before stopping.
Printed into each new session by `.claude/hooks/session-start.mjs`. Keep it
under 40 lines; detail belongs in [backlog.md](backlog.md) and [log.md](log.md).

**Updated:** 2026-12-01, cycle 4 in progress
**Branch:** `orchestration/bootstrap`, pushed to `origin` after each accepted package; `main` untouched

## Last verified state

- `npm run check` green on an isolated copy at commit da6ffdd (WP-033): lint
  clean, 272 tests in 38 files, long battle 66 (one expected failure: the
  waypoint orbit on seed 5), strict build.
- Accepted and committed: WP-001, 002, 008, 003a, 003b, 004, 005, 027, 032,
  033, 044, 045, 057 (GPL-3.0-only); designs WP-041, 042, 043.
- Owner: P1–P3 answered; Blender 5.3 installed; push after each accepted
  package; the owner merges to `main` by pull request (`gh` is not installed,
  so the owner opens it).

## In flight — the tree is NOT quiet; agents share it

| Package | State | Touches |
|---|---|---|
| WP-035 (+036) waypoint orbit, harvester cargo | implementing | `src/game/engine.ts`, `physics.ts`, movement / long-battle / determinism tests |
| WP-046 frame plan | review failed (blocker: terrain memoised across games; 52 of 68 mutants survive); WP-046-R1 with the implementer. Browser pixel comparison was clean (0 differing pixels, 11 scenes) | `src/ui/MeshWorld.ts`, `src/render/plan.ts`, `gl.ts`, moved renderer modules |
| WP-048 asset pipeline | security review failed; WP-048-R1 done by the implementer but its report was not delivered — ask it again, then re-verify | `src/render/glb*`, `assetBudgets*`, `assets/`, `tools/assets/`, `public/models/`, `package.json` |

Nothing in flight is accepted. Review reports are not on disk.

## Next action

1. Accept each from an isolated copy (`git archive HEAD` + its files + a
   `node_modules` junction; `log.md` framework notes). WP-046: repeat the
   two-renderer pixel comparison, and add a second map to it.
2. Then WP-047 (perspective camera), WP-049 (loaded models), WP-056 (city
   generator), WP-034, WP-028, WP-013. Run alone: WP-012, WP-017.
3. Retrospective overdue: `knowledge-synthesizer` on `log.md`.

## Open questions for the owner

D1–D8 in "Needs a human decision" in [backlog.md](backlog.md). None blocks
current work.
