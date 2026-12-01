# Session handoff

Rewritten by the orchestrator at the end of every cycle and before stopping.
Printed into each new session by `.claude/hooks/session-start.mjs`. Keep it
under 40 lines; detail belongs in [backlog.md](backlog.md) and [log.md](log.md).

**Updated:** 2026-12-01, cycle 4 in progress
**Branch:** `orchestration/bootstrap` (nothing pushed; `main` untouched)

## Last verified state

- Last full `npm run check` exit 0 was at commit 13a124f (WP-032): fast suite
  249 tests in 35 files, long battle 66 tests, strict build.
- Accepted and committed: WP-001, 002, 008, 003a, 003b, 004, 005, 027, 032;
  designs WP-041 (3D engine) and WP-042 (art sourcing). Briefs in `briefs/`.
- Owner decisions P1–P3 answered; Blender 5.3 installed and verified headless.

## In flight — the tree is NOT quiet; several agents share it

| Package | Agent | Touches |
|---|---|---|
| WP-033 stuck units | game-developer | `src/game/engine.ts`, `longBattle.test.ts`, `determinism.test.ts`, new `movement.test.ts` |
| WP-045 projection as one matrix | game-developer | `src/ui/MeshWorld.ts`, `Camera.ts`, `MeshPicking.ts`, new `src/render/math.ts` |
| WP-048 asset pipeline | tooling-engineer | new `src/render/glb*`, `assets/`, `tools/assets/`, `public/models/`, one `package.json` script |
| WP-044 ADR-0023, ADR-0024 | documentation-engineer | `docs/adr/`, roadmap "Rendering and presentation" |
| WP-043 architecture check | architect-reviewer | read-only |

If the session ended first: `git status`, sort the changes by the table above,
and judge each against its contract (acceptance lists are in the backlog titles
and the briefs). Nothing in flight is accepted.

## Next action

1. Accept each package as it reports: diff against contract, independent
   review, then one full `npm run check` when the tree is quiet. WP-045 also
   needs a browser comparison against a `git worktree` of the previous commit.
2. Then: WP-046 (frame plan), WP-034 (re-pathing cliff), WP-028, WP-013.
3. `ready` but they change `node_modules`, run alone: WP-012, WP-017.
4. Five packages accepted since the last retrospective is due: have
   `knowledge-synthesizer` review `log.md`.

## Open questions for the owner

D1–D8 in "Needs a human decision" in [backlog.md](backlog.md). None blocks
current work.
