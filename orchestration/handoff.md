# Session handoff

Rewritten by the orchestrator at the end of every cycle and before stopping.
Printed into each new session by `.claude/hooks/session-start.mjs`. Keep it
under 40 lines; detail belongs in [backlog.md](backlog.md) and [log.md](log.md).

**Updated:** 2026-12-01, cycle 4 in progress
**Branch:** `orchestration/bootstrap`, pushed to `origin` after each accepted package; `main` untouched

## Last verified state

- `npm run check` exit 0 on an isolated copy at commit a765e4c (WP-045): lint
  clean, 257 tests in 37 files, long battle 66, strict build.
- Accepted and committed: WP-001, 002, 008, 003a, 003b, 004, 005, 027, 032,
  044, 045; designs WP-041, 042, 043 (briefs in `briefs/`).
- Owner decisions P1–P3 answered; Blender 5.3 installed, headless verified.

## In flight — the tree is NOT quiet; agents share it

| Package | State | Touches |
|---|---|---|
| WP-033 stuck units | code review failed (3 major: untested structure back-off, untested arrival reset, waypoint orbit is separate); QA review pending; then WP-033-R1 | `src/game/engine.ts`, `movement.test.ts`, `longBattle.test.ts`, `determinism.test.ts`, `enemyEconomy.test.ts` |
| WP-048 asset pipeline | security review failed; WP-048-R1 with the implementer (findings B1, M1–M5, m1–m6) | `src/render/glb*`, `assetBudgets*`, `assets/`, `tools/assets/`, `public/models/`, `package.json` |
| WP-046 frame plan | implementing | `src/ui/MeshWorld.ts`, new `src/render/plan.ts`, `gl.ts`; moves pure renderer modules into `src/render/` |

Nothing in flight is accepted. Review reports are not on disk: if the session
ended, re-run the reviews (contracts follow `protocol.md`; reviewers mutate in
a copy under TEMP).

## Next action

1. Accept each package from an isolated copy (`git archive HEAD` + its files +
   a `node_modules` junction; see `log.md` framework notes). WP-046 also needs
   the two-renderer pixel comparison in a browser.
2. New defect to schedule: units circle a waypoint forever (393 of 704 lone
   mainTank starts 4–14 units from a waypoint; predates WP-033).
3. Then WP-047 (perspective camera), WP-056 (city generator), WP-034, WP-028,
   WP-013. `node_modules` changers run alone: WP-012, WP-017.
4. Retrospective overdue: `knowledge-synthesizer` on `log.md`.

## Open questions for the owner

D1–D8 in "Needs a human decision" in [backlog.md](backlog.md). None blocks
current work.
