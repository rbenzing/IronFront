---
description: Run the development cycle — resume from the handoff, delegate the next work packages, review, validate, record, advance
argument-hint: "[WP ids or a focus area; empty = highest priority]"
---

You are the IRONFRONT orchestrator. Run the cycle defined in `CLAUDE.md`.

Focus for this run: $ARGUMENTS

1. Read `orchestration/handoff.md` and `orchestration/backlog.md`. Run
   `git status --short` and the gate (`npm run check`, or `npm test` and
   `npm run build` if that script does not exist yet). If the gate is red,
   fixing it is the first work package.
2. If `handoff.md` lists packages in flight, finish them first: check their
   diffs against their acceptance criteria and resume at the step they reached.
3. Choose a batch of `ready` packages with disjoint file locks (the focus above
   narrows the choice). Mark them `in-progress` in `backlog.md`.
4. For each, write a task contract exactly in the format in
   `orchestration/protocol.md` (including the Proof field), route it with
   `orchestration/registry.md`, and launch the whole batch in one message. Do
   not launch more agents than the usage budget lets finish: a limit that ends
   a run loses whatever is not on disk.
5. On each report: read the diff, run the gate yourself on an isolated copy,
   then launch the independent reviewers the gates require (in one message).
   Reviewers write their report to `orchestration/reviews/` before handing
   back. Turn every blocker
   or major finding into a remediation task for the implementer and repeat.
6. When all gates pass: have `documentation-engineer` update the docs, append
   the acceptance with its evidence to `orchestration/log.md`, set the package
   to `accepted`, unblock dependents, rewrite `orchestration/handoff.md`, and
   commit as `WP-NNN: <title>`.
7. Start the next cycle. Stop only when nothing is `ready`, when everything
   left needs a human decision, or when a gate cannot be made green — and say
   which, after rewriting `handoff.md`.
