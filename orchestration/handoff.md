# Session handoff

Rewritten by the orchestrator at the end of every cycle and before stopping.
Printed into each new session by `.claude/hooks/session-start.mjs`. Keep it
under 40 lines; detail belongs in [backlog.md](backlog.md) and [log.md](log.md).

**Updated:** 2026-12-01, end of cycle 3
**Branch:** `orchestration/bootstrap` (nothing pushed; `main` untouched)

## Last verified state

- `npm run check` exit 0: lint clean; fast suite 241 tests in 34 files (~10 s);
  long battle 66 tests (~74 s, 5 expected-failing for recorded defects); build.
- Accepted and committed: WP-001, 002, 008, 003a, 003b, 004, 005, 027;
  ADR-0021 and ADR-0022.
- Benchmarks and budgets: [performance.md](performance.md).

## In flight

- WP-032 (enemy economy deadlock) — game-developer holds `ENGINE`; it will
  change golden hashes in `determinism.test.ts` on purpose and flip two
  expected-failing long-battle tests.
- WP-DOC-3 — documentation-engineer holds `DOCS` for cycle 3.

## Next action

1. Accept WP-032: gate, one reviewer (qa-expert against the long battle),
   docs, commit.
2. Then, in order on `ENGINE`: WP-033 (stuck units), WP-034 (re-pathing
   cliff), WP-028 (credits lost saving mid-placement). After those, WP-013
   (split `engine.ts`) is safe: the harness and golden hashes are its net.
3. `ready` but they change `node_modules`, so run them alone: WP-012 (browser
   smoke test), WP-017 (Vitest upgrade for the audit advisories).

## Open questions for the owner

P1 platform for GA, P2 where the art comes from, P3 what "cities" means; D1–D5.
All in "Needs a human decision" in [backlog.md](backlog.md). M1–M5 do not wait
on them; M6 (visual fidelity) does.
