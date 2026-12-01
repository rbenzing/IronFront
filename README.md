# IRONFRONT RTS

<div align="center">

[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![Vitest](https://img.shields.io/badge/Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white)](https://vitest.dev/)
[![WebGL 2](https://img.shields.io/badge/WebGL%202-990000?style=for-the-badge&logo=webgl&logoColor=white)](https://www.khronos.org/webgl/)
[![Buy Me A Coffee](https://img.shields.io/badge/Buy%20Me%20A%20Coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/russellbenzing)

**A combined-arms, base-building real-time strategy game in the browser — land, air and sea on one battlefield**

🪖 **Combined Arms** • ⛰️ **Terrain & Weather** • 🎯 **Projectile Ballistics** • 🎖️ **Unit Careers** • 🧪 **Sandbox** • 🧊 **Native WebGL 2**

[Features](#-features) • [Quick Start](#-quick-start) • [Controls](#-controls) • [Documentation](#-documentation) • [Support](#-support)

</div>

---

IRONFRONT is an original combined-arms RTS inspired by the classic
base-building genre. Build and power a base, mine finite ore to fund an army of
infantry, armor, aircraft and ships, and destroy the enemy's command
headquarters — then carry your veterans into the next operation. Many units are
modelled on named real-world platforms using public reference data, while every
gameplay number is an openly disclosed game abstraction.

IRONFRONT is original. It is not a reproduction of any existing game's assets
or code.

---

## ✨ Features

- **🪖 Combined arms** — 48 unit, structure and infrastructure types across
  infantry, ground, air and naval domains, with hard counters: only some units can hit aircraft, only
  ships and aircraft can hit ships, and the destroyer hunts submarines.
- **⚡ Base economy** — requisition credits, prerequisites, a production queue
  and an all-or-nothing power grid whose brownouts shut down production,
  defenses, radar and repair.
- **⛏️ Finite ore** — harvesters mine three depleting deposits and deliver to
  refineries; there is no passive income.
- **🎯 Projectile combat** — every shot flies; guided rounds track, unguided
  rounds can miss, and front / side / rear / roof armor zones decide penetration
  and which subsystem (engine, mobility, weapon, sensors) is damaged.
- **⛽ Logistics** — fuel and ammunition run out; depots, airfields, supply
  trucks and recovery vehicles keep an army fighting.
- **⛰️ Terrain and weather** — mud, rock, slope, shoreline and roads change
  speed and routes per chassis; a rain cycle slows ground units and shortens
  sight.
- **👁️ Fog of war** — vision per unit with terrain line of sight; you can only
  shoot what your side can see. Explored ground stays revealed; enemies don't.
- **🧭 Guided start** — a title screen and pause menu, a step-by-step mission
  guide, build cards that explain themselves, and placement previews that say
  why a site is invalid.
- **🧪 Sandbox** — a seeded random battlefield with unlimited credits and power,
  everything unlocked, and friendly or hostile forces placed anywhere.
- **🎖️ Unit careers** — every unit earns experience, climbs a 13-rank ladder from
  Recruit to General, and wins medals that persist across the campaign.
- **🧊 Native WebGL 2 battlefield** — procedural equipment meshes, GPU
  instancing, shadow mapping, particles and a moving sun, with no rendering
  library.
- **💾 Local campaign saves** — the whole campaign, careers included, saved in
  the browser.

---

## 🛠️ Tech Stack

| Layer      | Tech                                                           |
| ---------- | -------------------------------------------------------------- |
| Language   | TypeScript (strict)                                            |
| Simulation | Plain TypeScript `GameEngine`, independent of React and WebGL  |
| Rendering  | Native WebGL 2 with hand-written shaders                       |
| UI shell   | React 19                                                       |
| Build      | Vite                                                           |
| Testing    | Vitest                                                         |

---

## 🚀 Quick Start

**Prerequisites:** Node.js 18+ and npm, and a browser with WebGL 2.

```bash
npm install
npm run dev        # Vite dev server — open the URL it prints
npm run lint       # ESLint
npm test           # Vitest suite
npm run test:long  # long-battle harness: scripted battles checked for invariants, slower than npm test
npm run bench      # engine step benchmark: times GameEngine.step alone, not part of the checks
npm run build      # strict type check, then production build
npm run check      # the gate: lint, tests, the long battle and build
```

---

## 🎮 Controls

| Input | Action |
| --- | --- |
| Left click | Select a unit or structure, or place the current construction |
| Left drag | Box-select units |
| `Shift` + click / drag | Add to the selection |
| Right click | Move / engage with the selection, or cancel placement |
| Mouse wheel | Zoom toward the cursor |
| Middle drag, arrow keys | Pan the camera |
| `A` | Select all |
| `Space` | Pause / resume |
| `Ctrl+S` | Save the campaign |
| `Esc` | Cancel placement (refunded), otherwise open or close the menu |
| Press and drag with road / wall / conduit | Lay a line of segments |

Start from the title screen: **New Campaign**, **Continue Campaign** or
**Sandbox**. The full controls reference and interface guide are in the
[UI documentation](docs/ui/README.md).

---

## 🏗️ Project Layout

```
src/
  game/      simulation — engine, combat, physics, terrain, weather,
             logistics, formations, progression, platform references
  ui/        React shell, renderer shell, picking, particles
  render/    3D engine: frame plan (pure), WebGL 2 layer, camera, meshes, lighting
  main.tsx   mounts the app
docs/        architecture · decision records · game design · roadmap · history
orchestration/ development state for the agent workflow — backlog, protocol, log
```

**Hard rule:** `src/game/` never imports from `src/ui/` or React. See
[ADR-0001](docs/adr/0001-simulation-is-plain-typescript-independent-of-react-and-rendering.md).

---

## 📚 Documentation

Start at **[docs/README.md](docs/README.md)** — it maps each question to the one
place that answers it.

- **[Architecture](docs/architecture/README.md)** — the sim/render split, the
  frame loop, the module map and the testing strategy.
- **[Decision records](docs/adr/README.md)** — why it is built the way it is.
- **[Game design](docs/game-design/README.md)** — units, economy, combat,
  careers, campaign, sandbox, terrain and weather, fog of war, platform
  references.
- **[Roadmap](docs/roadmap.md)** — current status, known issues and outstanding
  work.
- **[Changelog](docs/history/CHANGELOG.md)** — every build from 0.9.0 to 1.6.0.
- **[UI design](docs/ui/README.md)** — screens, layout, interaction model,
  controls, onboarding, options and accessibility.

---

## 📄 License

IRONFRONT is free software under the GNU General Public License, version 3
(`GPL-3.0-only`). You may run, study, share and modify it under the terms of
that licence, and it comes with no warranty. The full text is in
[LICENSE](LICENSE).

Copyright © 2026 the IRONFRONT authors.

---

## 👤 About the Author

Built by **Russell Benzing**. IRONFRONT is a personal project exploring a
grounded, combined-arms take on the browser RTS.

---

## 💬 Support

If IRONFRONT is useful or fun to you, you can support the work:

<div align="center">

[![Buy Me A Coffee](https://img.shields.io/badge/Buy%20Me%20A%20Coffee-FFDD00?style=for-the-badge&logo=buymeacoffee&logoColor=black)](https://buymeacoffee.com/russellbenzing)

**Built with TypeScript, React and raw WebGL 2.**

</div>
