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

## Next action

1. Accept WP-033: full gate, bench re-measure, qa-expert against the long
   battle (economy must no longer stall), code-reviewer on the movement rule,
   docs, commit.
2. Then on `ENGINE`, in order: WP-034 (re-pathing cliff), WP-028 (credits lost
   saving mid-placement). After those WP-013 (split `engine.ts`) is safe.
3. `ready`, but they change `node_modules`, so run them alone: WP-012 (browser
   smoke test), WP-017 (Vitest upgrade for the audit advisories).

## Open questions for the owner

P1 platform for GA, P2 where the art comes from, P3 what "cities" means; D1–D5.
All in "Needs a human decision" in [backlog.md](backlog.md). M1–M5 do not wait
on them; M6 (visual fidelity) does.
