# Agent capability registry

Built from the 16 profiles in `.claude/agents/` on 2026-12-01. The profile file
is the authority for tools and model; this page is the authority for **what
each agent is used for in IRONFRONT** and who reviews whom. Update it when a
profile changes.

## Roster

| Agent | Model | Tools | Use it for | Do not use it for | Hands back |
|---|---|---|---|---|---|
| `game-developer` | sonnet | Read Write Edit Bash Glob Grep | All game implementation: simulation, AI, physics, pathfinding, rendering and shaders, UI shell, save/load, performance work, and the tests for each | Reviewing its own work | Code + tests + completion report |
| `tooling-engineer` | sonnet | Read Write Edit Bash Glob Grep | Developer tooling inside the repo: benchmark and headless-simulation scripts, test harnesses, code generators | Gameplay code | Tool + usage note + report |
| `build-engineer` | haiku | Read Write Edit Bash Glob Grep | Build, lint, type-check and CI configuration; dependency changes; bundle analysis | Source changes under `src/` beyond what a config change strictly needs | Config + report |
| `qa-expert` | sonnet | Read Grep Glob Bash | Independent validation: runs the gates, checks that tests exercise the behaviour and its failure paths, hunts regressions, drives headless engine scenarios | Writing or fixing code (it has no Write/Edit — that is deliberate) | Reviewer report |
| `code-reviewer` | inherit | Read Write Edit Bash Glob Grep | Independent review of a diff: correctness, security, maintainability, convention fit | Editing the code under review | Reviewer report |
| `architect-reviewer` | inherit | Read Write Edit Bash Glob Grep | Design review before and after work that changes module boundaries, the frame loop, the save schema or an ADR; drafting ADRs | Line-level review | Reviewer report or ADR draft |
| `documentation-engineer` | haiku | Read Write Edit Glob Grep WebFetch WebSearch | Keeping `docs/` and `README.md` true to the code under the docs rules in `.claude/rules/docs.md` | Deciding status — it records what the orchestrator accepted | Doc edits + report |
| `research-analyst` | sonnet | Read Grep Glob WebFetch WebSearch | Technique and prior-art research with sources (RTS AI planners, lockstep networking, collision avoidance) | Implementation | Cited findings |
| `data-researcher` | sonnet | Read Grep Glob WebFetch WebSearch | Public platform reference data for `platforms.ts` (ADR-0002), with sources | Gameplay numbers — those are disclosed abstractions, a design call | Sourced data table |
| `context-manager` | haiku | Read Glob Grep | Building a compact context pack (file:line pointers, relevant ADRs and design rules) for a work package before it is delegated | Any writing | Context pack |
| `agent-organizer` | sonnet | Read Write Edit Glob Grep | Decomposing a large milestone into work packages matched to this roster | Running the plan | Plan as Markdown |
| `multi-agent-coordinator` | inherit | Read Write Edit Glob Grep | Planning a parallel batch that shares files or interfaces: sequencing, hand-offs, single-writer rules | Running the plan | Coordination plan |
| `workflow-orchestrator` | inherit | Read Write Edit Glob Grep | Revising the lifecycle itself as a state machine when gates or recovery rules change | Day-to-day scheduling | Workflow spec |
| `knowledge-synthesizer` | sonnet | Read Write Edit Glob Grep | Periodic retrospective over `log.md`: recurring failures, bad assignments, missing gates | Anything without logs to read | Evidence-cited findings |
| `memory-curator` | sonnet | Read Write Edit Glob Grep | Pruning `orchestration/` when it grows stale or contradictory | Creating a second memory store (`.claude/memory/` is not used here) | Prune proposal |
| `visual-asset-generator` | sonnet | Read Write Bash mcp__prompt-to-asset | Favicon, app icon, social image — **unavailable until the `prompt-to-asset` MCP server is configured** | Battlefield art: equipment is procedural geometry (ADR-0005) | Asset files |

The four planning agents (`agent-organizer`, `multi-agent-coordinator`,
`workflow-orchestrator`, `knowledge-synthesizer`) and `memory-curator` write
plans, not state. Their output is input to the orchestrator, which remains the
only writer of `orchestration/`.

## Responsibility matrix

Discipline → who implements → who independently reviews. A discipline with no
implementer is a recorded gap, not a hidden one.

| Discipline | Implements | Reviews | State in IRONFRONT |
|---|---|---|---|
| Game architecture, engine | game-developer | architect-reviewer, code-reviewer | `src/game/engine.ts` is one 52 KB module; splitting it is on the backlog |
| Gameplay mechanics, simulation | game-developer | qa-expert, code-reviewer | Active |
| AI and decision-making | game-developer (research-analyst for technique) | qa-expert | Fixed build-order planner only |
| Physics, collision, spatial | game-developer | qa-expert | Active |
| Rendering, shaders, VFX | game-developer | code-reviewer; orchestrator in a browser | Native WebGL 2 (ADR-0004) |
| Models, textures, animation | game-developer (procedural, ADR-0005); data-researcher for dimensions | code-reviewer | No external asset pipeline, by decision |
| Audio | — | — | **Gap.** No audio exists and none is on the roadmap. No agent is added until it is. |
| Level, terrain, environment | game-developer | qa-expert | Seeded layouts (ADR-0020) |
| UI, UX, accessibility | game-developer | code-reviewer; orchestrator with Playwright | Covered; the `impeccable` skill is available to the orchestrator for design critique |
| Multiplayer, networking | game-developer (research-analyst first) | architect-reviewer | Not started; blocked on a deterministic step |
| Economy, progression, balance | game-developer | qa-expert | Rule changes that are design calls go to the human |
| Performance, memory | game-developer, tooling-engineer (benchmarks) | orchestrator re-measures | No budgets or benchmarks yet |
| Serialization, saves | game-developer | architect-reviewer (schema), qa-expert (migration) | Versioned JSON (ADR-0010) |
| Automated testing | game-developer writes; tooling-engineer for harnesses | qa-expert | Vitest, Node only |
| Security | — | code-reviewer | Client-only game; surface is save parsing and dependencies |
| Build, release | build-engineer | code-reviewer | No lint, CI, remote or licence yet |
| Documentation | documentation-engineer | orchestrator | Active |

## Routing rules

1. Implementation under `src/` → `game-developer`. Several instances may run at
   once **only on disjoint file sets** (see the file locks in
   [backlog.md](backlog.md)).
2. Config, dependencies, lint, CI → `build-engineer`. Scripts and harnesses →
   `tooling-engineer`.
3. The implementer never reviews its own package. A package that changes
   behaviour under `src/game/` or `src/render/`, or parses outside input, gets
   `code-reviewer`; gameplay behaviour also gets `qa-expert`; boundary, loop,
   schema or ADR changes also get `architect-reviewer`. Configuration, tooling,
   documentation and read-only design packages may be reviewed by the
   orchestrator alone, with the reason recorded in `log.md`.
4. Unknown technique or missing reference data → research first
   (`research-analyst`, `data-researcher`), then implement.
5. A package that needs more than a handful of file reads to brief → ask
   `context-manager` for a context pack and paste it into the contract.
6. Reach for the planning agents only when a milestone spans more than about
   five packages or a parallel batch shares an interface. Routine cycles do not
   need them.

## Invoking an agent

- **Normal:** `Agent` with `subagent_type: <name>` and the task contract from
  [protocol.md](protocol.md) as the prompt.
- **Fallback (profile-by-reference):** if the harness reports the agent type as
  not found, spawn `general-purpose` with the `model` from the roster above and
  open the prompt with: *"Act as the project agent defined in
  `.claude/agents/<name>.md`. Read that file and `orchestration/protocol.md`
  first, and use only the tools that profile lists."* Record the fallback in
  `log.md`.

No profile lists the `Agent` tool, so delegated agents cannot delegate further.
Keep it that way: recursion is controlled by the orchestrator alone.

## Profile defects found in the audit

| Defect | Evidence | Resolution |
|---|---|---|
| `context-manager.md` was a byte-identical copy of `visual-asset-generator.md` (same `name`), so one of the two was shadowed and no context manager existed, though 13 profiles tell agents to query one | `cmp` reported identical files | Rewritten as a real, read-only context-pack agent |
| Nine profiles (`game-developer`, `qa-expert`, `code-reviewer`, `architect-reviewer`, `build-engineer`, `tooling-engineer`, `documentation-engineer`, `research-analyst`, `data-researcher`) open with "query context manager" over a JSON protocol that does not exist, and include sample delivery messages with invented metrics ("72 FPS", "64 players") | profile bodies | An IRONFRONT binding block at the top of every profile points to `protocol.md` and forbids unmeasured numbers. The generic bodies are kept as background |
| Profiles name sibling agents that are not in this project (`frontend-developer`, `performance-engineer`, `security-auditor`, `task-distributor`, `error-coordinator`, …) | grep of profile bodies | The binding block limits collaboration to this registry |
| `visual-asset-generator` depends on an MCP server that is not configured | tool list | Marked unavailable above; not needed by any current package |
| Project agents were not loadable in the session that created this framework (`Agent type 'code-reviewer' not found`) | harness error, 2026-12-01 | Fallback invocation above |
