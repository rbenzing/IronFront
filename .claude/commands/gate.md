---
description: Run the quality gates on the working tree and report real evidence
argument-hint: "[WP id]"
---

Run the build-verification and regression gates for $ARGUMENTS and report what
actually happened.

1. `git status --short` and `git diff --stat` — list what changed.
2. `npm run check` (or `npm test` and `npm run build` if that script does not
   exist). Report the real test and file counts and any error text.
3. Regression: compare the test count with the last one recorded in
   `orchestration/handoff.md`. For every changed `*.test.ts`, read the diff and
   say whether any assertion was weakened, skipped or deleted.
4. Boundary: confirm nothing under `src/game/` imports from `src/ui/` or React,
   other than the known test exception.
5. State the verdict per gate from `orchestration/protocol.md`: pass, fail, or
   not applicable with the reason. Do not mark a gate passed that you did not
   run.
