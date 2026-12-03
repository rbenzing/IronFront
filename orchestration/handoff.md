# Session handoff

Rewritten by the orchestrator at the end of every cycle and before stopping.
Printed into each new session by `.claude/hooks/session-start.mjs`. Keep it
under 40 lines; detail belongs in [backlog.md](backlog.md) and [log.md](log.md).

**Updated:** 2026-12-03, cycle 5 in progress
**Branch:** `orchestration/bootstrap`, pushed after each accepted package; PR #2 carries it to `main`; the owner merges.

## Last verified state

- `npm run check` green on an isolated copy at commit 5040b68 (WP-048): lint
  clean, 888 tests in 48 files, long battle 66 of 66, strict build.
- Accepted this cycle: WP-035 (+036) waypoint orbit and full harvester;
  WP-048 asset pipeline (three security reviews, three remediations).
  ADR-0025 (camera) committed as Proposed.
- Owner decisions P1–P8 in the backlog. P8 (new): map size choice
  Medium / Large / X-Large → WP-065, after WP-020.

## In flight — the tree is NOT quiet; agents share it

| Package | State | Touches |
|---|---|---|
| WP-047 perspective camera | R1 gated green and browser-checked; code review 2 failed ([reviews/WP-047-code-2.md](reviews/WP-047-code-2.md)): aircraft box point above the picture; R2 running | `src/render/` camera files, `src/ui/` input files, `engine.ts` `selectInArea`, `terrain.ts` (coast export only) |
| WP-056 city generator (C1) | code review failed ([reviews/WP-056-code.md](reviews/WP-056-code.md)); R2 running | `src/game/city.ts`, `city.test.ts` only |
| WP-020 world size as data | read-only design pass running; output to scratchpad `wp020_design.md` | nothing |

## Next action

1. WP-047-R2 back: isolated gate (HEAD + camera files only), browser
   re-check (fighter tight box at distance 200 / pitch 35°, several
   headings; sandbox opens in build mode — cancel it; use PageUp to flatten),
   then docs: ADR-0025 Accepted, ADR-0016 Superseded, roadmap, changelog.
2. WP-056-R2 back: gate, re-review, commit.
3. WP-020 design back: write `briefs/WP-020.md`, split packages, plan WP-065.
4. After WP-047: WP-064 (move lines) then WP-059 (executor seam), both RENDER.

## Open questions for the owner

D1–D8 in [backlog.md](backlog.md); none blocks current work. Open detail
from P6: opening camera angle isometric (turned 45°, lower tilt) or north-up?
