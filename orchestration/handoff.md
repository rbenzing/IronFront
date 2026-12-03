# Session handoff

Rewritten by the orchestrator at the end of every cycle and before stopping.
Printed into each new session by `.claude/hooks/session-start.mjs`. Keep it
under 40 lines; detail belongs in [backlog.md](backlog.md) and [log.md](log.md).

**Updated:** 2026-12-03, cycle 5 in progress
**Branch:** `orchestration/bootstrap`, pushed after each accepted package; PR #2 carries it to `main`; the owner merges.

## Last verified state

- `npm run check` green on an isolated copy at c78592e (WP-064): lint clean,
  1,122 tests in 57 files, long suite 95 tests in 5 files, strict build.
- Accepted this cycle: WP-035, WP-048 (asset pipeline), WP-066 (test cost),
  WP-047 (perspective camera, ADR-0025), WP-020a (world on the layout),
  WP-056 (city generator C1), WP-064 (fading move lines, owner request).
- Retrospective 2 applied to protocol.md: sweep the property, not one case;
  remediations state the broken property; browser checks run on a dev server
  of an isolated copy (the shared tree hot-reloads under other agents).

## In flight — the tree is NOT quiet; agents share it

| Package | State | Touches |
|---|---|---|
| WP-020b engine reads the world size | implementing | `src/game/engine.ts`, `fog.test.ts`, new `world.engine*.test.ts` |
| WP-020c renderer and camera read the world size | implementing | `src/render/` camera, plan, Environment, Shadow; `World.tsx`, `MeshWorld.ts`, `presentation.ts`, one `App.tsx` prop; `terrain.ts` |

## Next action

1. Each back: isolated gate (HEAD + its files only), three own mutants,
   browser check of a Large sandbox on an isolated-copy dev server, docs, commit.
2. Then WP-020d (Large benchmark; the gate for offering Large: 100 units
   step mean ≤ 25 ms, p95 ≤ 50 ms; 200 units frame ≤ 8.3 ms) and WP-065
   (Medium / Large choice for the sandbox; X-Large only after WP-024).
3. Then WP-059 (WebGPU executor seam), WP-012 (browser smoke test; adds
   Playwright; run alone), WP-060–062 (WebGPU, consecutive), WP-049.
4. Re-time the fast suite on a quiet machine (11.3 s under load at 1,085).

## Open questions for the owner

D1–D8 and D12–D14 (sandbox saves; sea size on larger maps; minimap before
Large?) in [backlog.md](backlog.md); none blocks current work. Details: opening
camera angle (north-up 55° or isometric); Q/E direction (Q turns the view
counter-clockwise as built).
