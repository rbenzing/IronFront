# ADR-0014: Viewport-fit command interface with a 1280×1024 minimum

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

The interface grew as a document page: the sidebar's natural height (build grid, queue, inspector, nine order buttons, directive) pushed the page to about 1325px at 1280×1024, stretching the battlefield canvas and forcing the player to scroll the page to reach controls. Text was 7–9px, the stylesheet was minified with later rules overriding earlier ones, and the inspector was squeezed into a 155px box. An RTS needs the battlefield and every control visible at once.

## Decision

- Support **1280×1024 as the minimum resolution**. The shell is `height: 100vh` with a flex column; the page never scrolls at or above the minimum.
- Only sidebar regions scroll. The **inspector** is the single flexible region and takes the leftover height; build grid, queue, guide and orders have bounded heights. Tactical orders are a two-column grid.
- Minimum interface text size is 9px (body 10–11px).
- Rewrite `src/style.css` as one readable stylesheet with design tokens (CSS custom properties), replacing the minified override layers.
- Below 900px wide, fall back to a stacked, scrolling layout (best effort, not a supported target).

## Consequences

- Positive: the battlefield gets all remaining space; controls never move off screen; one source of truth per style.
- Positive: layout can be verified mechanically (`scrollHeight === innerHeight` at 1280×1024).
- Negative: vertical space in the sidebar is a fixed budget. New sidebar features must take space from the inspector or collapse, and should be checked at 1280×1024.
- Negative: very long unit spec sheets are only reachable by scrolling the inspector.
