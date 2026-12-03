# Work-package protocol

The contract between the orchestrator (the main Claude session) and every
delegated agent. Agents: read this before starting. It overrides any generic
instruction in your profile that conflicts with it.

## How coordination works here

- There is no message bus and no context-manager service. Your context is the
  **task contract** in your prompt plus the repository.
- You cannot spawn other agents. If the work needs another discipline, say so in
  your report under *Unresolved*.
- **Only the orchestrator writes `orchestration/`** — with one exception: a
  reviewer writes its own report file under `orchestration/reviews/` (see
  *Reviewer report*). You hand back state through your final report.
- Stay inside the contract's **authorized scope** (the listed files). If a
  correct solution needs a file outside it, stop and report that instead of
  editing it — another agent may hold that file.
- Do not run `git commit`, `git stash`, `git checkout`, `git reset` or anything
  else that changes the working tree's git state. Other agents share this tree.
- **Run every command in the foreground.** You get one report per run, and it
  cannot be delivered while a process you started is still running. Stop
  anything you started before you report.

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
Proof         <for each acceptance line: the test that shows it, run red
              against the unchanged code and green against the change>
Validation    <commands and tests you must run>
Deliverables  <code, tests, docs — and the completion report below>
```

Rules for writing a contract:

- **Per-frame paths carry a performance line.** If the change adds work to
  `planFrame`, the GL executor or `step()`, the Acceptance names the bench and
  its extreme case (for selection: every actor selected) and a ratio to HEAD
  measured alternated. WP-068 omitted it and planning went from 1.2 to 20 ms.
- **Proof.** An acceptance line with no test that fails on the unchanged code
  is not accepted. The implementer shows the red run. (Seven of the first
  eight reviewed packages had tests that never reached the new code.)
- **Sweep the property, not one case.** An acceptance line that says a thing
  selects, hits, reaches, links or fits names the input axes it must hold
  across (pose, heading, seed, size, terrain) and its test sweeps them. Three
  remediations in a row passed a one-case test and broke on the next input
  (Retrospective 2).
- **Never "no behaviour change" alone.** State the tolerance and the tie rule
  ("within 1e-9 the first-listed unit wins"), or name the oracle and at least
  two state changes it is compared across (a new game, another map, a restored
  save). Refactored arithmetic rounds differently; a single-state comparison
  hides caches.
- **Test cost.** The fast suite's budget is about 10 s in total. No new test
  over 1 s without a reason given; the report lists per-test durations.
- **Numbers from a design pass are proposals** until an implementer has
  measured them in this repository. The contract says which are which.
- Repeat the report's headings inside the Deliverables line: an agent whose
  read of this file is blocked by a tool hook then still returns the right
  shape.

## Completion report (agent → orchestrator)

End your work with exactly this structure. It is the only thing the
orchestrator sees.

```
WP-NNN REPORT
Status        complete | partial | blocked
Changed       <path — what changed>, one line per file
Acceptance    <criterion number: met / not met — evidence, with the red and green runs>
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
Mutants       every surviving mutant, one per line: path:line — the mutation —
              the test that should have caught it
Verified      <what you actually ran or traced to reach the verdict>
```

Rules for a review:

- **Write the report to disk first.** Create
  `orchestration/reviews/WP-NNN-<gate>.md` (that one new file only; never edit
  another file under `orchestration/`) **before anything else** — with your
  plan and, once you have it, the baseline run — and append each finding as you
  reach it, so a run interrupted even during set-up leaves a partial report. Then hand back the same
  text. An agent without a write tool redirects its output to that path.
- **After a remediation,** re-run the earlier repro and the property sweep
  first, then mutate the lines the remediation changed.
- **Mutate in a copy, never in the shared tree.** Copy `src` and the config
  files to a new folder under `TEMP`, link `node_modules` with a junction
  (`cmd //c "mklink /J <copy>\\node_modules C:\\GIT\\IronFront\\node_modules"`),
  mutate and run there. Never delete that folder recursively while the
  junction is inside it: remove the link first (`cmd //c rmdir`), or leave the
  folder. If removing the link fails or the link is still there afterwards,
  leave the folder and say so in the report: a recursive delete then follows
  the link into the shared `node_modules` (WP-068 did this; it survived).
- **Do the most valuable checks first** — hostile inputs, the mutation sweep —
  and keep commentary short. A usage limit can end a run at any point.
- A `blocker` or `major` finding fails the gate and becomes a remediation
  task. The remediation contract lists every surviving mutant by name as an
  acceptance line.

## Quality gates

A work package is accepted only when every applicable gate passes. The
orchestrator records the evidence in [log.md](log.md).

| Gate | Evidence | Who |
|---|---|---|
| Build verification | `npm run check` green (lint, tests, long battle, strict type check, bundle) on an isolated copy — see below | orchestrator runs it itself |
| Automated tests | every required behaviour has a test that fails on the unchanged code (the contract's Proof). A required behaviour with no such test is a **major** finding. The implementer's own mutation run helps it write tests; it is **not** evidence — in four packages it passed while a third to three quarters of the reviewer's mutants survived | implementer writes; reviewer's sweep is the evidence |
| Regression | full suite count did not drop; no test weakened or deleted to pass | orchestrator diffs test files |
| Code quality & security | independent review of the diff, with the reviewer's own mutation sweep over the changed lines. Anything that parses outside input is also fuzzed with the reviewer's own seeds | code-reviewer |
| Architecture | required when a WP changes module boundaries, the frame loop, the save schema or an ADR | architect-reviewer |
| Functional & gameplay integration | behaviour verified in a real `GameEngine` run against the previous commit; for UI/render work, in a browser | qa-expert (browser checks: orchestrator, Playwright) |
| Performance | required when a WP touches a per-frame path; measured before and after, alternated. UI or render packages that hold engine objects also take a paired `step()` measurement — a browser cannot see a simulation slowdown | implementer measures, orchestrator re-measures |
| Design and measurement | a design pass says which of its numbers are measured and which proposed; the first implementer re-measures each before it becomes an acceptance criterion | designer states; implementer measures |
| Documentation | roadmap, changelog and the owning design/architecture page match the code; ADR written if a decision was made | documentation-engineer |

**Acceptance on a shared tree.** Several agents share the working tree, so it
is rarely quiet. Each agent validates its own paths (lint and tests of the
files it owns, plus `npx tsc --noEmit -p .`) and reports any failure in files
it does not own as someone else's. The orchestrator accepts from an **isolated
copy**: `git archive HEAD` into the scratchpad, the package's files copied in,
a `node_modules` junction, `npm run check` there. Only that run counts.

Gameplay packages paste the long battle's per-configuration summaries
(`npm run test:long`) from before and after the change.

## Browser verification (orchestrator)

- Check the frame interval first. A background window is throttled to about
  one frame a second; close and reopen the browser if it is.
- Read the app's own state (the engine, the presented scene), not pixel
  centroids. Compare pixels only between two renderers drawing one scene.
- Import the module URL the app uses. The dev server serves app modules under
  `/@fs/C:/GIT/IronFront/src/...`; `import('/src/game/terrain.ts')` is a second
  instance, and a `setTerrain` on it changes nothing the renderer reads. Read
  the import path out of a served module and import that.
- Run browser checks on a dev server of an **isolated copy**, not the shared
  tree: another agent's edit hot-reloads modules mid-check and resets
  presentation state (a WP-064 re-select "defect" was exactly that).
- Restart the dev server after files move.
- Check the extreme the feature exists for (closest pose, largest size,
  farthest distance, a re-selection, a second order), not only the default.
  A default-pose check passed a box-select defect that showed at distance
  200; a re-select check found a fade defect the unit tests passed.
- Compare across every state the app can change without a reload: a new game,
  another map, a restored save. One map hid a stale-terrain blocker.

## Definition of done

1. Every acceptance criterion is met, with evidence.
2. Every applicable gate above passed, by someone other than the implementer.
   For a small package with exact oracles (a refactor pinned by captured
   hashes) the orchestrator's isolated gate and its own mutants may be the
   review; the log says so.
3. No open blocker or major finding.
4. Docs updated: the item is removed from the roadmap's known issues or
   outstanding work, and the changelog has an entry.
5. The orchestrator has recorded acceptance in `log.md` and set the WP to
   `accepted` in `backlog.md`.

Compiling is not done. A declared `complete` is not acceptance.

## Failure and reassignment

- A failed gate creates a remediation task `WP-NNN-R<k>` with the findings —
  and every surviving mutant, by name — as its acceptance criteria, sent back
  to the implementing profile. The contract also states the **property**
  that broke, and the implementer sweeps it before reporting — the named
  repro alone is not enough.
- After two failed remediations the orchestrator reassigns: a different
  profile, a narrower split, or the orchestrator implements it directly — and
  records why in `log.md`.
- An agent that returns `blocked` or unusable output is re-run once with a
  corrected contract; the contract defect is recorded in `log.md` under
  *Framework notes*.
- An agent ended by a usage limit is re-run from the tree as it left it; its
  contract says to work in increments that each stay green.
- Work that dependent packages build on does not advance while it has an open
  blocker.
