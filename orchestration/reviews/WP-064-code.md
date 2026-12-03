WP-064 REVIEW — code
Verdict       fail. The code is correct, but there is one major finding: the step that gets the line on screen has no tests. A fix needs only tests plus a small extraction from App.tsx.

Findings
[major] src/ui/MeshWorld.ts:24 (`scene.moveLines=moveLines`), src/ui/App.tsx:43 (`move`), src/render/plan.ts:318 (band normal `ux,uy`) — the required behaviour "the player's order puts a visible line on screen" has no test that fails when it breaks. Each of these mutants turns the feature off or makes the line invisible, and the whole suite stays green: (a) MeshWorld no longer copies the lines into the plan scene (#50); (b) App never records the order (#45); (c) the band is zero width, so the line is drawn as degenerate triangles (#36). MeshWorld.test.ts already drives `meshRenderer` through the recording GL and could assert two blended overlay draws for two lines. App's wrapper holds logic (the placement guard and the clock) that a Node test cannot reach. Moving it into a tested function next to `presentationOf` would close #44–#47. Proof the gap is real: those mutants survive (see Mutants).
[minor] src/ui/moveOrders.ts:28/63 — the line ends at the raw click, but `engine.command` (src/game/engine.ts:236) clamps each domain's goal (ground y≤640, naval y≥736, x 32..1184). Scenario (traced in code, not run): ground units right-clicked at (600,800) are sent to a formation around (600,640), but the line points 160 units further on, to (600,800). In a mixed ground and naval order the single line also ends at the click, not at either domain's goal. Matches "one line per group". Only the endpoint is wrong.
[minor] src/render/gl.ts:117 — lines are drawn after the overlay pass, so a fading line is drawn over the health and cargo bars it crosses. The old path band was drawn interleaved with the bars. This is cosmetic.
[minor] src/render/gl.ts:117 / src/render/plan.ts:344 — each line is its own draw call in pass 4. A selection that re-shows many groups (SELECT ALL after many single-unit orders) adds one call per group against FRAME_BUDGET.drawCalls=600. Bounded by the number of blue units. I did not measure a worst case.
[minor] F1, the orchestrator's browser observation that re-selecting does not re-show the line: traced. The cause is the dev server's hot update, not this package (details below). In a production build this cannot happen.

F1 detail
- Node, real GameEngine (sandboxSeed 7 and seed 1), 6 main tanks at (420–480, 380–410), command(1024,300). The engine stepped every 6 frames (60 fps), driven through PosePresenter and MoveOrders.update. Results: no member ever left and the targets stayed constant. Deselecting at 8 s and selecting tanks[4] gives lines=1.
- Real page, headless Chromium with Vite serving my copy. The only change was a debug hook window.__dbg={engine,presentation,move}, added to my copy's App.tsx. Same scenario through App's `move`: lines 1 at 0.1 s, 1 at 1.5 s, 0 at 3.3 s, 0 at 8 s and 0 when deselected, then 1 after re-selecting one moving tank. The feature works in the real page.
- Same page, but at about 4.5 s I appended a comment to the copy's src/game/terrain.ts, as the other agents editing the shared tree do. Result: after the hot update, `__dbg.presentation` is a new object for the same engine, with 0 groups (the old object still holds 1). Re-selecting a moving tank then draws 0 lines. Mechanism: the edit propagates through plan and MeshWorld to presentation.ts. That module re-runs with a new module-level WeakMap. Fast Refresh re-runs App's useMemo, so `presentationOf(engine)` builds a fresh Presentation: empty MoveOrders, fresh pose presenters, empty bank. In the shared tree, terrain.ts and world.ts were last written at 14:52:59 and city.ts at 14:59:28 today. Run browser checks on an isolated copy, not on the shared tree.

Mutants       51 run (every planned mutant applied once and confirmed applied), 31 killed, 20 survived. Of the survivors, 5 are equivalent. Each run was `npx vitest run src/render src/ui`, Camera.test.ts included; it passed at baseline.
  Non-equivalent survivors:
  src/ui/moveOrders.ts:44 — the target check compares X only (the Y half removed) — moveOrders.test "when the engine gives them another target" moves X and Y together. It needs a Y-only retarget.
  src/ui/moveOrders.ts:71 — `this.members.delete(id)` removed: departed and dead ids stay in the map (a leak), and a unit retargeted back near its old target adds to the centroid without being counted — no test checks the member count after leaves.
  src/ui/moveOrders.ts:54 — `groups.length=kept` removed: with two groups where the first empties, the second group draws 2 lines from the next frame on (probe: lines 2, then 1, then 2 with [[800,400],[800,400]]). This breaks "one line per group" — a test needs two groups, empty one, then two updates.
  src/ui/moveOrders.ts:62 — the pool is never reused, so a new MoveLine is allocated per line per frame — no test checks that `out[0]` is the same object across updates.
  src/render/plan.ts:317 — the `if(!(len>0))continue` guard removed: a line whose ends project to one pixel writes NaN vertices — no test with from==to.
  src/render/plan.ts:344 — line triangles left out of the pass-4 triangle count — no test checks passes[4].triangles.
  src/render/plan.ts:318 — `ux=0,uy=0` (zero-width band, invisible line) — plan.moveLines.test checks only the bounding box. Major above.
  src/render/plan.ts:321 — line colour changed to black — no test reads the colour.
  src/render/plan.ts:318 — band 40 px wide — no test checks the band's width.
  src/render/gl.ts:117 — `gl.disable(gl.BLEND)` after the lines removed — gl.test "...then leaves blending off" does not assert what its name says. It should check the next draw or the next frame's opaque draws.
  src/ui/App.tsx:43 — `if(!placing)` removed, so an order is recorded in placement mode — no test (TO RIDGE in placement mode would draw a line from earlier-ordered selected units).
  src/ui/App.tsx:43 — `presentation.orders.order(...)` removed — no test. Major above.
  src/ui/App.tsx:43 — `performance.now()` replaced by 0 — no test.
  src/ui/App.tsx:159 — TO RIDGE calls `engine.command` directly — no test.
  src/ui/MeshWorld.ts:24 — `scene.moveLines=moveLines` removed — no test, although MeshWorld.test.ts can drive it. Major above.
  Equivalent survivors (update() drops these members before any draw): moveOrders.ts:30 order() without the hp check, without the embarked check, and without the target checks; moveOrders.ts:35 an empty group pushed; moveOrders.ts:44 update() without the embarked check (embarking clears the target at engine.ts:223).
  Killed (31): tolerance 1→1000; team, selected and old-group-leave checks in order(); selected reset and selection read; hp and arrival checks in update(); absent-member cleanup; re-show; wasSelected; opacity clamp; zero-opacity skip; fade 3000→6000; centroid divisor; toY; swap-remove in leave(); out.length=0; shownAt offset; plan: first line skipped, opacity ignored, lineCount not reset, draw calls without lines, from-height 0, behind check on `to`; gl: no blend, lines only with overlay, first line skipped, depth test left off; presentation: lines not passed, update clock 0.

Render-only and allocation
- Nothing reaches src/game: moveOrders.ts imports only types from src/game, and nothing in the change writes an actor.
- No per-frame allocation in MoveOrders.update, the plan's line loop or the GL loop. The pools (MoveOrders.pool, FramePlan.lines) grow only to the most lines shown at once, which is bounded by the number of blue units.
- Groups are at most the number of blue units, since each unit is in one group. Members leave on death, removal, arrival or retarget. Per order: one Group, one ids array, and one Member per unit.
- GL state after the lines: blend is disabled, opacity is set back to 1 and DEPTH_TEST is re-enabled. blendFunc is set unconditionally earlier in the frame (gl.ts:106).

Legacy oracle
The path band was removed from both plan.ts and legacyFrame.ts, so the health and cargo overlay parity is unchanged, and the brace structure of the legacy overlay loop is intact. The oracle never covered the new lines; plan.moveLines.test covers them. The rewritten plan.camera.test still checks that an anchor behind the camera is skipped without NaN. Its waypoint-behind-camera case moved to plan.moveLines.test ("an end behind the camera"). Nothing else lost oracle coverage.

Real-flow trace (code, plus the runs above)
- Right-click → World context handler → App onCommand → `move` → engine.command, then orders.order with engine.actors and performance.now(). In placement mode a right-click cancels placement and never reaches onCommand. TO RIDGE during placement places a unit and records nothing, because of the `placing` guard.
- Ground, aircraft and naval units in one command form one group: one line from the centroid of all of them to the click. This is what the owner asked for; the endpoint clamp is noted above.
- A command given while paused records the group, and the fade runs on the wall clock, as the implementer stated.
- Shift-add, then a new order: re-ordered units leave their old group, and the old group keeps the rest (tested).
- Engine re-orders (harvester trips, chasing for units outside a formation) change the target by more than 1, so the unit leaves. A blocked unit's re-plan keeps its target. Give-up clears it, so the unit leaves.
- Save, restore and new game: a new engine gets a new Presentation and empty groups.
- Members far apart: the line starts at their centroid, as decided.

Verified
- Copy at %TEMP%\ironfront-wp064-rev (src, tools, configs, public, assets, index.html, node_modules junction). It matched the shared tree for every reviewed file when the sweep ran. The copy's App.tsx debug hook and terrain.ts edit were reverted and checked with cmp.
- Baseline `npx vitest run src/render src/ui`: 28 files, 549 tests passed, about 6.4 s. `npx eslint src/render src/ui --max-warnings 0`: exit 0. `npx tsc --noEmit -p .`: clean.
- The mutation runner (mutate.mjs in the copy) applies each mutant once, runs the suite and restores the file. Afterwards every reviewed file was restored, checked against the tree with cmp.
- Node probes against a real GameEngine; headless Chromium (playwright-core with the local chromium-1254) on a Vite server of the copy, with and without a hot update.
