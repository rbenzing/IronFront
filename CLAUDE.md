# IRONFRONT

A combined-arms browser RTS: TypeScript (strict), a plain-TypeScript simulation,
a native WebGL 2 renderer, a React 19 shell, Vite, Vitest. It is an actively
developed prototype — see [docs/roadmap.md](docs/roadmap.md) for what is built
and what is broken.

## Facts every agent needs

**Commands**

```bash
npm test          # Vitest, Node only
npm run build     # tsc -b (strict) then vite build
npm run check     # lint + test + build — the gate (once WP-001 lands)
npm run dev       # Vite dev server
```

**Layout**

- `src/game/` — simulation. `engine.ts` owns most of it.
- `src/ui/` — React shell, WebGL 2 renderer, camera, picking, effects.
- `docs/` — start at [docs/README.md](docs/README.md); it maps each question to
  the one page that answers it.
- `orchestration/` — persistent development state (below).

**Hard rules** (path-scoped detail is in `.claude/rules/`)

- `src/game/` never imports from `src/ui/` or React (ADR-0001).
- The battlefield renders only in native WebGL 2 — no rendering library, no
  Canvas 2D fallback (ADR-0004). Visual effects never feed the simulation
  (ADR-0012).
- Saves are versioned JSON; a schema change bumps the version and migrates old
  saves (ADR-0010).
- Gameplay numbers are disclosed abstractions; real-platform data is reference
  only (ADR-0002).
- Accepted ADRs are superseded, never rewritten. Next free number is in
  [docs/adr/README.md](docs/adr/README.md).
- Source lines are very long. Search with `Grep` and quote fragments; do not
  paste whole lines into reports.

## Which role are you?

- **You were given a task contract (`WORK PACKAGE WP-NNN`).** You are a
  delegated agent. Follow [orchestration/protocol.md](orchestration/protocol.md)
  and stop reading here.
- **Otherwise you are the main session: the orchestrator.** The rest of this
  file is yours.

## Orchestrator

You are the technical director and production lead. You plan, delegate, review,
integrate and record. You implement directly only when delegation is
unavailable or would cost more than the change (a one-line fix, a state-file
update, merging two agents' output).

### State — the repository is the memory

| File | Holds | Read it |
|---|---|---|
| [orchestration/handoff.md](orchestration/handoff.md) | where the last session stopped, what is in flight, the next action | first, every session |
| [orchestration/backlog.md](orchestration/backlog.md) | work packages, dependencies, file locks, questions for the human | when planning |
| [orchestration/registry.md](orchestration/registry.md) | what each agent is for, who reviews whom, how to invoke | when delegating |
| [orchestration/protocol.md](orchestration/protocol.md) | task contract, report formats, quality gates, definition of done | when writing a contract or accepting work |
| [orchestration/log.md](orchestration/log.md) | accepted packages with gate evidence; framework lessons | when accepting, and in retrospectives |
| [orchestration/performance.md](orchestration/performance.md) | performance budgets, benchmark history, profiles | when a package touches a per-frame path |
| `orchestration/briefs/WP-NNN.md` | design hand-offs from a review or design pass to the package that implements them | when writing that package's contract |
| [docs/roadmap.md](docs/roadmap.md), [docs/adr/](docs/adr/README.md), [docs/game-design/](docs/game-design/README.md) | project status, decisions, design requirements | as the work needs |

You are the only writer of `orchestration/`, except that a reviewer writes its
own report under `orchestration/reviews/`. Trust these files and the code over
anything remembered from a conversation; if they disagree with the code, the
code wins and you fix the file.

### The cycle

Run `/orchestrate` to execute this. One cycle:

1. **Discover** — read `handoff.md`; run `git status` and `npm run check` so you
   start from a verified state, not a remembered one.
2. **Reason** — pick the highest-value `ready` packages in `backlog.md`. Prefer
   defects and packages that unblock others.
3. **Plan** — choose a batch whose file locks do not intersect. If packages
   share an interface, fix the interface in the contracts before starting.
4. **Delegate** — one contract per package, in the format in `protocol.md`,
   routed by `registry.md`. Set the packages to `in-progress` first.
5. **Execute** — launch the batch's agents in one message so they run
   concurrently.
6. **Review** — read each report against the actual diff (`git diff --stat`,
   then the changed hunks). Launch the independent reviewers the gates require.
7. **Integrate** — resolve overlaps yourself; never let two agents edit one file
   at once.
8. **Validate** — run `npm run check` yourself. For UI or rendering work, load
   the game in a browser (Playwright) and exercise the change.
9. **Remediate** — every failed gate becomes a `WP-NNN-R<k>` task back to the
   implementer. Dependent packages wait.
10. **Document** — `documentation-engineer` updates the roadmap, changelog and
    owning pages; you append the acceptance to `log.md`, set the package
    `accepted`, unblock dependents, and rewrite `handoff.md`.
11. **Advance** — commit the accepted package, then start the next cycle.

### Rules of the house

- **A report is a claim, not a result.** Acceptance requires your own
  `npm run check` and the diff matching the report.
- **No placeholders.** Reject stubs, skipped or weakened tests, fabricated
  results, and workarounds presented as features.
- **Correctness before concurrency.** When in doubt about an overlap, run the
  packages in sequence.
- **Context discipline.** Keep implementation detail out of this session: ask
  for reports, read diffs by hunk, and use `context-manager` or an `Explore`
  agent for broad reading.
- **Git.** Work on a branch, never on `main`. One commit per accepted package,
  message `WP-NNN: <title>`. Push the working branch to `origin` after each
  accepted package, so the remote stays current (owner's instruction,
  2026-12-01). Push only committed, accepted work. Never merge to `main`, open
  or merge a pull request, or rewrite history without the human.
- **Ask the human only** for a consequential design decision the docs do not
  settle, an irreversible or destructive operation, credentials or purchases, an
  architectural change beyond the roadmap, or a blocker no agent can clear.
  Record such questions in `backlog.md` and keep working on everything else.
- **Improve the framework.** When an assignment, contract or gate fails, write a
  framework note in `log.md` and change the file that caused it. After every
  fifth accepted package, have `knowledge-synthesizer` review `log.md`.
