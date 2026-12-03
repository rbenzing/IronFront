# tank-generic

A generic main battle tank, built entirely by `build.py` (Blender 5.x, headless).
No downloaded or copied geometry; no real maker's name, logo or national marking.
A pipeline proof and loader fixture, not final art.

- Units: metres. glTF axes: +Y up, **forward is +Z** (the gun points toward +Z),
  width along X.
- Nodes: `hull` > `turret` > `barrel`; `track.L`, `track.R` and
  `wheel.L0`..`wheel.L5`, `wheel.R0`..`wheel.R5` under `hull`.
- Licence: `GPL-3.0-only` (the project's licence).
  The licence record is `assets/manifest.json`; `npm run assets` rebuilds the
  model and updates its hash.
