# Session handoff

Rewritten by the orchestrator at the end of every cycle and before stopping.
Printed into each new session by `.claude/hooks/session-start.mjs`. Keep it
under 40 lines; detail belongs in [backlog.md](backlog.md) and [log.md](log.md).

**Updated:** 2026-12-03, cycle 5 in progress
**Branch:** `orchestration/bootstrap`, pushed to `origin` after each accepted package; `main` untouched. Pull request #2 carries it; the owner merges.

## Last verified state

- `npm run check` green on an isolated copy at commit f06e90d (WP-035): lint
  clean, 358 tests in 43 files, long battle 66 of 66 (no expected failure),
  strict build.
- Accepted since the last handoff: WP-035 with WP-036 (waypoint orbit, full
  harvester), the first retrospective (protocol rewritten), the WebGPU
  migration design (brief WP-058; packages WP-059 to WP-063).
- Owner decisions P4–P7 (backlog): WebGPU only, no permanent WebGL fallback;
  the camera wanted is an elevated, angled perspective view (WP-047 is it);
  development-only dependencies (Playwright, WebGPU types) approved. New owner
  request WP-064: move-order lines fade over 3 s, one line per group.

## In flight — the tree is NOT quiet; agents share it

| Package | State | Touches |
|---|---|---|
| WP-047 perspective orbit camera | implemented; browser-verified at three poses; isolated gate green (391 tests). **Architecture review: fail** ([reviews/WP-047-architecture.md](reviews/WP-047-architecture.md)) — box-select misses aircraft (marquee tests the ground point). Code review still running ([reviews/WP-047-code.md](reviews/WP-047-code.md)). One combined remediation follows | `src/render/` camera, math, plan, gl; `src/ui/World.tsx`, `MeshPicking.ts`, `worldInput.ts`, `presentation.ts` |
| WP-048 asset pipeline | second security review failed ([reviews/WP-048-security-2.md](reviews/WP-048-security-2.md)); R2 running with a fresh tooling-engineer; a third review must follow | `src/render/glb*`, `assetBudgets*`, `assets/`, `tools/assets/`, `public/models/`, one `package.json` script |
| WP-056 city generator (C1) | implementing | new `src/game/city.ts`, `city.test.ts` only |

## Next action

1. WP-047: remediation (fresh game-developer; findings and mutants by name;
   the marquee fix needs `selectInArea` in `engine.ts` to pass the actor),
   re-review, then docs — ADR-0025 (camera; supersedes 0016, extends 0015),
   the in-game help text for the new controls — commit, push.
2. WP-048: isolated gate on R2, third independent security review.
3. After WP-047: WP-064 (move lines) and WP-059 (executor seam), in sequence
   (both RENDER). Then WP-012 (browser smoke test; adds Playwright; run alone),
   WP-060 to WP-062 (WebGPU, consecutive), WP-049 (loaded models).
4. Also ready: WP-034 (re-pathing cliff), WP-028, WP-013. Run alone: WP-017.

## Open questions for the owner

D1–D8 in [backlog.md](backlog.md); none blocks current work. One detail from
P6: should the opening camera angle be a classic isometric look (turned 45°,
lower tilt) instead of north-up at 55°?
