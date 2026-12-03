---
description: Write the session handoff so the next session can resume without this conversation
---

Rewrite `orchestration/handoff.md` from verified state, not from memory.

1. Run `git status --short`, `git log --oneline -5` and the gate. Record the
   branch, the real test count and whether lint and build pass.
2. Reconcile `orchestration/backlog.md` with reality: any package marked
   `in-progress` or `review` must be listed under "In flight" with the step it
   reached, what is uncommitted, and the path of its latest report on disk
   (`orchestration/reviews/…` or a brief). A package with no report on disk is
   marked `lost if interrupted`.
3. Write the single next action, and anything a new session could not work out
   from the files.
4. Keep the file under 40 lines.
