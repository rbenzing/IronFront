# UI design

How the IRONFRONT command interface is laid out, how players interact with it, and the rules that keep it usable. Decisions behind it are recorded as ADRs (see [Related decisions](#related-decisions)).

- [Design goals](#design-goals)
- [Screens](#screens)
- [In-game layout](#in-game-layout)
- [Interaction model](#interaction-model)
- [Controls reference](#controls-reference)
- [Onboarding](#onboarding)
- [Fog of war presentation](#fog-of-war-presentation)
- [Options](#options)
- [Visual language](#visual-language)
- [Accessibility](#accessibility)
- [Verification](#verification)
- [Source map](#source-map)

## Design goals

1. **Everything on one screen at 1280×1024.** The supported minimum resolution. The page never scrolls; only sidebar panels scroll internally. Larger screens get a bigger battlefield, not more chrome.
2. **Tell the player what to do next.** A new player should never wonder what the next step is: the mission guide names it, build cards explain themselves, and placement shows why a site is invalid before you click.
3. **Every action previews its result.** Box selection draws a marquee, placement draws a valid/invalid marker, line placement shows each segment and the total cost.
4. **Mistakes are cheap.** Cancelling a build refunds it; Esc and right-click both cancel; buying another structure refunds the pending one.
5. **Familiar RTS grammar.** Left click selects/places, right click orders, the wheel zooms, middle-drag pans. The camera bindings are in the [controls reference](#controls-reference).

## Screens

| Screen | When | Contents |
|---|---|---|
| **Title** | App start, after *Quit to title* | New Campaign · Continue Campaign (disabled without a save; shows operation, wins and save time) · Sandbox · How to Play · Options |
| **Game** | After New/Continue | Command interface (below). The simulation runs only here. |
| **Sandbox** | Title → Sandbox | The same command interface on a seeded random map: no starting base, unlimited credits and power, everything unlocked, whole map visible, no enemy AI or victory. See [Sandbox](#sandbox). |
| **Pause menu** | `Esc` or **☰ MENU** in game | Resume · Save Campaign (disabled in sandbox) · Load Campaign · How to Play · Options · Quit to Title. Opening it pauses the simulation. |
| **Operation outcome** | When `battleResult` is set | Victory: Deploy Next Operation / Save Campaign. Defeat: Load Last Save / New Campaign. Shown over the battlefield. |

The title and pause menus are one component (`Menu.tsx`) with a `mode`, so both share the How to Play and Options pages.

## In-game layout

```
┌ header: brand · status (paused / operation / wins / speed) ·········· [Ⅱ PAUSE] [☰ MENU] ┐
├ resource bar: credits · power grid (+brownout warning) · force strength · elapsed ──────┤
├ battlefield ────────────────────────────────────────────┬ sidebar (340px) ──────────────┤
│ title bar: theater · live/paused                         │ NEXT OBJECTIVE (mission guide) │
│ ┌ camera toolbar ┐                              [N ↑]    │ FORCE GENERATION · tabs        │
│ │ ← → ↑ ↓ │ + − │ ⟲ ⟳ ◢ ◥ ⌂ │                            │ build cards (scroll)           │
│                    WebGL battlefield                     │ build info strip               │
│                    + SVG interaction overlay             │ PRODUCTION QUEUE               │
│ [context hint: changes in build mode]                    │ INSPECTOR (fills, scrolls)     │
├ command intel / build mode message ──────────────────────┤ TACTICAL ORDERS (2-col grid)   │
└ footer ──────────────────────────────────────────────────┴────────────────────────────────┘
```

- The shell is `height: 100vh` (min 760px) with a flex column; the battlefield and sidebar share the remaining height.
- The **inspector** is the only flexible sidebar region (`flex: 1 1 0`); its title stays sticky while unit cards scroll.
- The **build info strip** shows the hovered or focused card (name, description, requirement, highlighted red when unmet), or a one-line explanation of the current tab.
- The **command intel bar** always shows the engine's latest message. In build mode it is tinted and carries the placement instruction or the reason the last placement failed.
- Below 900px wide the layout stacks and the page scrolls. This is a fallback, not a supported target.

## Interaction model

All battlefield input goes through pointer events on the canvas in `World.tsx`, with pointer capture so drags survive leaving the canvas.

| Gesture | Not placing | Placing a structure | Placing road / wall / conduit |
|---|---|---|---|
| Left click | Pick a mesh; select it (Shift adds) or clear | Place at cursor | Place one segment |
| Left drag (>6px) | Marquee box-select (Shift adds) | Place at release point | Lay a line of segments from press to release |
| Right click | Move / engage with selection | Cancel + refund | Cancel + refund |

Camera bindings (pan, zoom, rotate, tilt, orbit, reset) are in the [controls reference](#controls-reference), in every mode.

- **Box selection selects what is drawn.** A unit is in the marquee when its marquee point, the centre of the vertices drawn for it, projects inside the box. This holds at any pose and heading, and for aircraft. The engine's `selectInArea(contains, add)` keeps the eligibility rules (friendly, mobile, not embarked).
- **Clicks pick what is drawn.** Picking uses the camera and view of the frame on screen. The ground under a click is the surface drawn there, so a click on the water lands on the water.
- **Move-order lines fade.** A right-click move order draws one line per group of units ordered together, from the middle of the group to where it is going (the formation centre the engine assigned, so a click off the map edge points where the units will actually stop). The line fades to nothing over 3 seconds (`MOVE_LINE_FADE_MS` in `src/ui/moveOrders.ts`) and is drawn under the health bars. Selecting a unit of a group that is still moving shows its line again for 3 seconds. Orders the player did not give (the computer opponent, harvester trips, re-plans) draw nothing. At most 32 lines are drawn at once. The lines are presentation only: never saved, never read by the simulation ([ADR-0012](../adr/0012-visual-effects-are-render-only-and-never-feed-the-simulation.md)).
- **Placement preview** uses `engine.placementError`, the same check `place()` and `placeLine()` use, so the preview can never disagree with the result.
- **Line placement**: `lineSegments()` computes segment centres one mesh-length apart (`lineKinds`: road 36, wall 24, conduit 24). The first segment is paid when the card is bought; each further segment is charged as it is laid. Obstructed segments are skipped, and the line stops when credits run out; the message reports laid, obstructed and unfunded counts.

### Camera

- **The view is a perspective orbit camera** ([ADR-0025](../adr/0025-the-battlefield-is-viewed-through-a-perspective-orbit-camera.md)). It looks at a ground point from above and at an angle, and it can turn and tilt. It opens looking north at the map centre. The limits are in `src/render/cameraLimits.ts`.
- **Zoom** moves toward or away from the ground under the cursor, and is eased over ~90 ms when Options → Smooth Zoom is on. Wheel input is normalised for line-based deltas.
- **Pan** keeps the ground you grab under the cursor, including raised ground and the coast.
- **Rotate and tilt** turn the view about the ground point and change its angle. Pitch is held between a flat and a near-vertical limit.
- **Reset** returns to the opening view. The camera pose is never saved.

## Controls reference

| Input | Action |
|---|---|
| Left click | Select a unit, or place a building in build mode |
| Left drag | Box-select units · in build mode with roads, walls or conduits: lay a line |
| Shift + click / drag | Add to the current selection |
| Right click | Move or attack with the selection · cancel build mode (refunded) |
| Mouse wheel | Zoom toward the cursor |
| Middle drag · arrow keys | Pan the camera |
| Q / E | Rotate the view left / right |
| Page Up / Page Down | Tilt the view flatter / steeper |
| Shift + middle drag | Orbit: turn and tilt the view |
| Home | Reset the view |
| A | Select all combat units |
| Space | Pause or resume |
| Esc | Cancel build mode, or open this menu |
| Ctrl + S | Quick-save the campaign |

This is the one place the controls are written down. The in-game How to Play page renders the same table from `controls` in `Menu.tsx`; change the two together.

## Onboarding

The **mission guide** (`guide.ts`) is a six-step checklist shown as *NEXT OBJECTIVE* at the top of the sidebar: select forces → give a move order → train reinforcements → expand the base → find the enemy → destroy the hostile command.

- Steps are **derived from game state** (queue, unit and structure counts against a baseline captured when the operation starts, hostile visibility, battle result). Only the two pure-interaction steps (select, move) are reported by the UI. Progress can't drift from what actually happened, and it works after loading a save.
- Clicking the guide header expands the full checklist. It hides when every step is done, or when turned off in Options.
- Supporting cues: empty-state text in the queue and inspector says what to do, the resource bar has tooltips, and a brownout says **BUILD POWER**.

## Sandbox

- Started from the title screen with a random seed. The header and sidebar card show `TERRAIN #seed`, and **New Terrain** rerolls it.
- The mission guide is replaced by a sandbox card: **Place as Friendly / Hostile** and **New Terrain**.
- **Map size.** The title menu shows a **Sandbox map size** choice (Medium 1240 × 900, Large 2480 × 1800) when more than one size is offered (`OFFERED_SIZES` in `src/ui/newGame.ts`); with one size it shows none. **New Terrain** keeps the game's size, and the top bar and sandbox card name it (`SANDBOX // MEDIUM // TERRAIN #…`). Medium and Large are offered; X-Large waits for WP-024. There is no minimap yet, and at the farthest zoom a Large map does not fit on screen (owner question D14).
- Every card in every tab, including Command HQ and all units, enters placement mode. Clicking places the item instantly and **placement repeats** until right-click or Esc. Roads, walls and conduits can still be dragged as lines. Units can only be placed on terrain they can use (for example, ships on water); the marker turns red with the reason.
- Credits read **∞ UNLIMITED** and power **UNLIMITED // ONLINE**. Save actions are disabled with the reason "Sandbox sessions are not saved".

## Fog of war presentation

- **Shroud:** ground that has never been seen is covered by dark tiles.
- **Explored:** once any friendly vision source has seen a 20-unit cell, it stays revealed for the rest of the campaign (saved with the game). Ore fields are drawn only on explored ground.
- **Hostiles** are drawn only while currently visible (`isVisibleTo`); exploring an area does not reveal enemies later.
- In the sandbox the whole map is explored and every actor is visible.

## Options

Stored in `localStorage` under `ironfront-options-v1`. Invalid stored values fall back to defaults.

| Option | Values | Default |
|---|---|---|
| Game speed | 0.5× · 1× · 1.5× · 2× (simulated in ≤50 ms sub-steps) | 1× |
| Camera pan speed | 0.5× · 1× · 1.5× · 2× | 1× |
| Zoom sensitivity | 0.5× · 1× · 2× | 1× |
| Smooth zoom | on / off | on |
| Mission guide | on / off | on |

## Visual language

- **Palette** (CSS custom properties in `src/style.css`): deep teal-black panels (`--panel #111a1e`), hairline borders (`--line #334247`), gold for primary information and focus (`--gold #e0c477`), green for friendly/valid (`--green #78c99a`), amber for paused (`--amber`), red for danger/invalid (`--red #e67b68`).
- **Type:** IBM Plex Mono for interface text (minimum 9px, body 10–11px); Barlow Condensed for display headings and menu buttons.
- **States:** hover and active cards get a gold border; disabled controls drop to 40–45% opacity and also carry a text reason (LOCKED, NO FUNDS, "No saved campaign").
- **Overlays** on the battlefield are translucent dark chips with a hairline border and never take pointer events.

## Accessibility

- Every control is a real `<button>`. Icon-only camera buttons have `aria-label` and a `title` naming their shortcut.
- Focus is visible (`:focus-visible` gold outline). Build cards show their details on focus as well as hover, linked with `aria-describedby`.
- Menus are `role="dialog"` with `aria-modal`; option groups are `radiogroup`s with `aria-checked`; status notices use `role="status"`.
- Information is never carried by colour alone: invalid placement shows a reason, locked cards show a label.
- Known gaps: no keyboard alternative for map selection or placement, and no reduced-motion handling for smooth zoom (turn it off in Options).

## Verification

UI changes are checked in a real browser with Playwright at **1280×1024** (no page scroll: `scrollHeight === innerHeight`) and **1920×1080**, exercising box selection, line placement, cancel/refund, wheel zoom, middle-drag and arrow panning, the title → game → pause → save → quit → continue loop, and the guide's progression. Logic behind the UI has unit tests:

| Test file | Covers |
|---|---|
| `src/render/Camera.test.ts` | ground under the cursor stays put on raised ground and at the coast, zoom anchored at the cursor, pitch/distance limits, the terrain ray |
| `src/ui/worldInput.test.ts` | pixel to ground, marquee containment and marquee point, and the camera key tables against the controls above |
| `src/game/placement.test.ts` | line segments, line placement cost/obstruction/credit limits, refunds, placement errors, area selection |
| `src/game/fog.test.ts` | explored memory reveal, persistence after units leave, hostiles still hidden |
| `src/ui/guide.test.ts` | guide step completion |
| `src/ui/storage.test.ts` | save/load round trip, missing vs corrupt saves, storage failures, options validation |
| `src/game/sandbox.test.ts` | Iron Valley terrain regression, seeded layouts, sandbox rules (free, unlocked, repeat placement, terrain-valid units, hostiles, no victory) |

## Source map

| File | Responsibility |
|---|---|
| `src/ui/App.tsx` | Screen state (title/game/menu), simulation loop, keyboard shortcuts, HUD layout |
| `src/ui/Menu.tsx` | Title and pause menu, Options, How to Play, controls table |
| `src/ui/World.tsx` | Canvas, pointer/wheel/keyboard camera input, SVG interaction overlay, camera toolbar |
| `src/render/Camera.ts` | Orbit camera: screen rays, ground under a pixel, pan, zoom, orbit |
| `src/render/cameraLimits.ts` | Camera limits and projection constants |
| `src/ui/worldInput.ts` | Pixel↔ground, marquee containment, camera key tables |
| `src/ui/UnitCard.tsx` | Inspector card for one selected actor |
| `src/ui/guide.ts` | Mission guide steps |
| `src/ui/storage.ts` | Campaign save slot and options persistence |
| `src/style.css` | Design tokens and all interface styles |
| `src/game/terrain.ts` | Terrain layouts (`IRON_VALLEY`, `randomTerrain`), active layout, terrain sampling |

## Related decisions

- [ADR-0014](../adr/0014-viewport-fit-command-interface-with-a-1280x1024-minimum.md): Viewport-fit command interface with a 1280×1024 minimum
- [ADR-0015](../adr/0015-pointer-driven-input-with-screen-space-selection-and-engine-validated-placement.md): Pointer-driven battlefield input with screen-space selection and engine-validated placement
- [ADR-0016](../adr/0016-view-bounded-eased-camera-zoom.md): View-bounded, eased camera zoom (superseded by ADR-0025)
- [ADR-0025](../adr/0025-the-battlefield-is-viewed-through-a-perspective-orbit-camera.md): The battlefield is viewed through a perspective orbit camera
- [ADR-0017](../adr/0017-explored-terrain-memory-for-fog-of-war.md): Persistent explored-terrain memory for fog of war
- [ADR-0018](../adr/0018-title-and-pause-menus-with-a-single-local-persistence-module.md): Title and pause menus with a single local persistence module
- [ADR-0019](../adr/0019-mission-guide-derived-from-game-state.md): Mission guide derived from game state
- [ADR-0020](../adr/0020-sandbox-mode-with-seeded-terrain-layouts.md): Sandbox mode with seeded terrain layouts

Back to the [documentation index](../README.md).
