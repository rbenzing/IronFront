# ADR-0018: Title and pause menus with a single local persistence module

- **Status:** Accepted
- **Date:** 2026-11-30
- **Related:** builds on [ADR-0010](0010-saves-are-versioned-json-in-localstorage-migrated-on-load.md) (save format unchanged)

## Context

The game dropped straight into a running battle with no way to start over, no options and no explanation of the rules. Save and load were inline `localStorage` calls duplicated in the keyboard handler and two buttons; they could throw on full storage, and gave no information about what was saved.

## Decision

- Add a **title screen** (New Campaign, Continue Campaign, How to Play, Options) and an in-game **pause menu** (Resume, Save, Load, How to Play, Options, Quit to Title) as one `Menu` component with a `mode`. The simulation runs only on the game screen and halts while the menu is open.
- The engine instance becomes React state: New Campaign and Load create a fresh `GameEngine`, and the battlefield remounts with a new camera.
- Centralise persistence in `src/ui/storage.ts`: one campaign slot (`ironfront-save-v1`) with save metadata (`ironfront-save-meta-v1`: time, operation, wins) for menu display, and validated options (`ironfront-options-v1`). Every function takes the store as a parameter, reports failure instead of throwing, and distinguishes a *missing* from a *corrupt* save.
- Options are limited to settings the game already honours: game speed (simulated in ≤50 ms sub-steps), camera pan speed, zoom sensitivity, smooth zoom, mission guide.
- Victory and defeat get an outcome banner with the next sensible actions.

## Consequences

- Positive: one save path, testable without a browser (`storage.test.ts`); players can see what they're about to load.
- Positive: Esc has one consistent meaning (cancel build mode, otherwise toggle the menu).
- Negative: a single save slot. Multiple slots would extend `storage.ts`, not the UI flow.
- Negative: saves live only in this browser profile; there is no export/import.
