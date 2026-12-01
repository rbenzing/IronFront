# Work-package protocol

The contract between the orchestrator (the main Claude session) and every
delegated agent. Agents: read this before starting. It overrides any generic
instruction in your profile that conflicts with it.

## How coordination works here

- There is no message bus and no context-manager service. Your context is the
  **task contract** in your prompt plus the repository.
- You cannot spawn other agents. If the work needs another discipline, say so in
  your report under *Unresolved*.
- **Only the orchestrator writes `orchestration/`.** You hand back state through
  your final report, nothing else.
- Stay inside the contract's **authorized scope** (the listed files). If a
  correct solution needs a file outside it, stop and report that instead of
  editing it — another agent may hold that file.
- Do not run `git commit`, `git stash`, `git checkout`, `git reset` or anything
  else that changes the working tree's git state. Other agents share this tree.

## Task contract (orchestrator → agent)

Every delegation carries all of these fields.

```
WORK PACKAGE  WP-NNN — <title>
Agent         <profile name> — <one-line reason it was chosen>
Objective     <the outcome, in one or two sentences>
Context       <architecture / gameplay facts needed, with file:line pointers>
Depends on    <WP ids already accepted, or "none">
Scope         <files you may create or edit; everything else is read-only>
Constraints   <technical, performance and design limits; relevant ADRs>
Acceptance    <numbered, checkable criteria>
Validation    <commands and tests you must run>
Deliverables  <code, tests, docs — and the completion report below>
```

Repeat the report's headings inside the contract's Deliverables line. An agent
whose read of this file is blocked by a tool hook then still returns the right
shape (this happened in WP-003a).

## Completion report (agent → orchestrator)

End your work with exactly this structure. It is the only thing the
orchestrator sees.

```
WP-NNN REPORT
Status        complete | partial | blocked
Changed       <path — what changed>, one line per file
Acceptance    <criterion number: met / not met — evidence>
Validation    <each command run, with its real pass/fail counts or error text>
Decisions     <design or architecture choices you made, and why>
Unresolved    <defects, risks, follow-ups, anything outside scope you found>
```

Rules for the report:

- Report only what you ran and saw. Paste real counts and real error text. Never
  write a number you did not measure in this repository.
- `partial` and `blocked` are acceptable answers; a false `complete` is not.
- If a command could not be run, say so and say why.

## Reviewer report (independent review)

Reviewers do not edit the code they review. Findings are ordered by severity.

```
WP-NNN REVIEW — <gate name>
Verdict       pass | pass-with-notes | fail
Findings      [blocker|major|minor] path:line — defect — concrete failure scenario
Verified      <what you actually ran or traced to reach the verdict>
```

A `blocker` or `major` finding fails the gate and becomes a remediation task.

## Quality gates

A work package is accepted only when every applicable gate passes. The
orchestrator records the evidence in [log.md](log.md).

| Gate | Evidence | Who |
|---|---|---|
| Build verification | `npm run check` green (lint, tests, strict type check, bundle) | orchestrator runs it itself |
| Automated tests | every required behaviour has a test that fails without the change, shown by a mutation run (break the new code, see red, restore); failure paths covered. A required behaviour with no such test is a **major** finding | implementer writes and runs the mutation, qa-expert verifies |
| Regression | full suite count did not drop; no test weakened or deleted to pass | orchestrator diffs test files |
| Code quality & security | independent review of the diff, including the reviewer's own mutation sweep over the changed lines — the implementer's mutation run only proves the mutants it thought of | code-reviewer |
| Architecture | required when a WP changes module boundaries, the frame loop, the save schema or an ADR | architect-reviewer |
| Functional & gameplay integration | behaviour verified in a real `GameEngine` run; for UI/render work, in a browser | qa-expert (browser checks: orchestrator, Playwright) |
| Performance | required when a WP touches a per-frame path; measured before and after | implementer measures, orchestrator re-measures |
| Documentation | roadmap, changelog and the owning design/architecture page match the code; ADR written if a decision was made | documentation-engineer |

When several agents share the working tree, each validates its own paths
(lint and tests of the files it owns, plus `npx tsc --noEmit -p .`) and reports
any failure in files it does not own as someone else's. The orchestrator runs
the full `npm run check` once the tree is quiet; only that run counts for
acceptance.

Gameplay packages paste the long battle's per-configuration summaries
(`npm run test:long`) from before and after the change.

## Definition of done

1. Every acceptance criterion is met, with evidence.
2. Every applicable gate above passed, by someone other than the implementer.
3. No open blocker or major finding.
4. Docs updated: the item is removed from the roadmap's known issues or
   outstanding work, and the changelog has an entry.
5. The orchestrator has recorded acceptance in `log.md` and set the WP to
   `accepted` in `backlog.md`.

Compiling is not done. A declared `complete` is not acceptance.

## Failure and reassignment

- A failed gate creates a remediation task `WP-NNN-R<k>` with the findings as
  its acceptance criteria, sent back to the implementing profile.
- After two failed remediations the orchestrator reassigns: a different
  profile, a narrower split, or the orchestrator implements it directly — and
  records why in `log.md`.
- An agent that returns `blocked` or unusable output is re-run once with a
  corrected contract; the contract defect is recorded in `log.md` under
  *Framework notes*.
- Work that dependent packages build on does not advance while it has an open
  blocker.
