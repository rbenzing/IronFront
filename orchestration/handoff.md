# Session handoff

Rewritten by the orchestrator at the end of every cycle and before stopping.
Printed into each new session by `.claude/hooks/session-start.mjs`. Keep it
under 40 lines; detail belongs in [backlog.md](backlog.md) and [log.md](log.md).

**Updated:** 2026-12-01, cycle 4 in progress
**Branch:** `orchestration/bootstrap` (nothing pushed; `main` untouched)

## Last verified state

- `npm run check` exit 0: lint clean; fast suite 249 tests in 35 files (~10 s);
  long battle 66 tests (~75–100 s, the stuck-unit invariant expected-failing
  in three configurations); strict build.
- Accepted and committed: WP-001, 002, 008, 003a, 003b, 004, 005, 027, 032;
  ADR-0021 and ADR-0022. Working tree was clean before WP-033 started.
- Benchmarks and budgets: [performance.md](performance.md).

## In flight

- WP-033 (stuck units) — game-developer holds `ENGINE`. It may change golden
  hashes in `determinism.test.ts` on purpose and should turn the `stuck`
  expected-failures in `longBattle.test.ts` into normal tests. If the session
  ended first: `git status`, read the diff against the contract's acceptance
  list in `log.md`'s format, re-run `npm run check` and `npm run bench`.

- WP-041 (3D engine design, architect-reviewer), WP-042 (art sourcing
  research, research-analyst), WP-043 (generated cities design,
  game-developer) — read-only design passes, no locks. Each returns a report;
  turn each into `briefs/WP-NNN.md`, then decompose implementation packages
  into the backlog. If the session ended first, re-run them: nothing is on disk.

## Next action

1. Accept WP-033: full gate, bench re-measure, qa-expert against the long
   battle (economy must no longer stall), code-reviewer on the movement rule,
   docs, commit.
2. Then on `ENGINE`, in order: WP-034 (re-pathing cliff), WP-028 (credits lost
   saving mid-placement). After those WP-013 (split `engine.ts`) is safe.
3. When WP-041 and WP-042 report: WP-044 (ADR-0023, ADR-0024 superseding
   ADR-0005), then the first 3D-engine package. M2's render packages wait for it.
4. `ready`, but they change `node_modules`, so run them alone: WP-012 (browser
   smoke test), WP-017 (Vitest upgrade for the audit advisories).

## Owner decisions

P1–P3 answered 2026-12-01 (hand-written 3D engine on WebGL 2; free and
agent-built models; cities generated, explorable, destructible) — see "Decided
by the owner" in [backlog.md](backlog.md), including how each was read.
Still open: D1–D5.
