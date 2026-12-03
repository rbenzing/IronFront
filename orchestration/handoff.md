# Session handoff

Rewritten by the orchestrator at the end of every cycle and before stopping.
Printed into each new session by `.claude/hooks/session-start.mjs`. Keep it
under 40 lines; detail belongs in [backlog.md](backlog.md) and [log.md](log.md).

**Updated:** 2026-12-03, cycle 5 in progress
**Branch:** `orchestration/bootstrap`, pushed after each accepted package; PR #2 carries it to `main`; the owner merges.

## Last verified state

- `npm run check` green on an isolated copy at ce1e5dd (WP-069): lint clean,
  1,234 tests in 68 files, long suite 96 tests in 6 files, strict build.
- Accepted this cycle, latest first: WP-069 (Large offered), WP-068 (selection
  marker on the ground, translucent; owner request), WP-034 (exact
  path-blocking index: Large 100-unit p95 120 → 7 ms), WP-065 (map size menu),
  WP-020d (Large bench), WP-059 (renderer backend seam), WP-020a–c, WP-064,
  WP-056, WP-047, WP-066, WP-048, WP-035.
- Fast suite on a quiet machine: 11.3–13.8 s against about 10 s (1,234 tests).
  Slowest files: arrival 10.7 s, determinism 9.0, movement 5.0, city 4.5,
  pathBlocker 4.4 (summed test time, not wall).

## In flight

Nothing is running. The tree is quiet.

## Next action

1. WP-067 (lower-case drive letter loads modules twice: tests flake and
   `vi.mock` silently fails from `c:\GIT\IronFront`). Owns `vite.config.ts`
   and the test scripts in `package.json`.
2. A fast-suite package (test files only; WP-066 pattern: each sped-up test
   keeps a named mutant red).
3. WP-012 (browser smoke test; adds Playwright, an approved dev dependency;
   run alone because it changes `node_modules`), then WP-060–062 (WebGPU,
   consecutive), WP-049.
4. Browser measurement note: force the automated page active through CDP
   (`Emulation.setFocusEmulationEnabled`, `Page.setWebLifecycleState`), or
   frame timings read about 1 fps (performance.md, WP-069).

## Open questions for the owner

D1–D8 and D12–D14 (sandbox saves; sea size on larger maps; minimap now that
Large is offered) in [backlog.md](backlog.md); none blocks current work.
Details: opening camera angle (north-up 55° or isometric); Q/E direction (Q
turns the view counter-clockwise as built).
