# ADR-0015: Pointer-driven battlefield input with screen-space selection and engine-validated placement

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

Battlefield input used mouse events. Drag-selection gave no visual feedback and selected an axis-aligned rectangle in world space, which was wrong once the camera was rotated. Dragging in build mode selected units instead of placing. Each road segment needed its own purchase and click. Cancelling placement with Esc discarded the credits already paid. Releasing the mouse outside the canvas left a drag stuck.

## Decision

- Handle canvas input with **pointer events and pointer capture** in `World.tsx`, with explicit drag modes: `select`, `place`, `pan` (middle button). A 6px threshold separates click from drag.
- **Box selection is evaluated in screen space**: the UI projects each candidate's position and passes a `contains(x,y)` predicate to `engine.selectInArea(contains, add)`. The engine keeps the eligibility rules (friendly, mobile, not embarked).
- **Placement validation lives in the engine**: `placementError(kind,x,y)` returns a reason or null. `place()`, `placeLine()` and the UI preview all use it, so the preview cannot disagree with the result.
- **Line infrastructure**: `lineKinds` (road 36, wall 24, conduit 24 world units; also used as the mesh lengths) and `lineSegments()` define segment centres. `placeLine()` charges each segment after the prepaid first, skips obstructed sites, and stops when credits run out.
- **Cancelling refunds**: `cancelPlacement()` refunds the order (Esc, right-click in build mode, the Cancel Build button). Buying another structure while one is pending refunds the first.
- An SVG overlay draws the marquee, placement markers (green valid / red invalid with the reason) and the line preview with its segment count and cost.

## Consequences

- Positive: what you see is what you select at any rotation; placement errors are explained before the click.
- Positive: placement rules have one implementation, covered by `placement.test.ts`.
- Negative: the overlay is recomputed on every pointer move and frame. Cheap at current actor counts; revisit if counts grow by orders of magnitude.
- Negative: segments sit flat at their centre's terrain height, so lines look stepped on slopes (renderer limitation).
