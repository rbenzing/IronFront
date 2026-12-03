WP-047 REVIEW — code quality
Verdict       (in progress — partial report; findings appended as reached)
Findings
Mutants
Verified
- Copy created at %TEMP%\ironfront-wp047-cr; baseline run pending.
- Baseline in the copy: `npx vitest run src/ui src/render --exclude glb --exclude assetBudgets` = 23 files, 219 tests, green, 4.1 s wall.
- FLAKE (check 5): `plan.legacy.test.ts` alone 30/30 green; whole `src/render` set 10/10 green; 15/15 green with 8 CPU spinners running; 6 shuffled orders: "terrain > follows the active map" never failed. Not reproduced.
  Ruled out by measurement: (a) JIT tier / Math.sin-exp-pow precision — `elevationAt` hashed over 70,000 points for 5 layouts (Iron Valley, seeds 5, 6, 7, 11) is bit-identical under default, --no-opt, --always-turbofan, --always-sparkplug, --no-maglev, and identical across 30 repeat sweeps in one process; `Math.pow(v,2)===v*v` in 200,000 samples in every tier. (b) module state leaking: Vitest 3.2.7 default pool (forks, isolated), no vitest config; the test restores IRON_VALLEY in `finally`; `buildTerrainVertices` and `legacyTerrain` hash identically for 4 layouts and 12 rebuilds. (c) uninitialised memory: none — `new Float32Array(data)` from a number[].
  (d) `src/game/terrain.ts` and `src/render/Environment.ts` are unmodified against HEAD (mtime 30 Nov).
  (still being written — see Findings)
- Lint and types in the copy: `npx eslint src/ui src/render --max-warnings 0` exit 0; `npx tsc --noEmit -p .` exit 0.
- One projection (check 1): camera fields are read only in math.ts, Camera.ts and World.tsx (distance, for zoom easing); no `.zoom`/`.rotation`/`projectPoint` reader left in src (App.tsx clean). `screenRay` is an algebraic inverse written beside the matrix (same `cameraBasis`, same FOV_Y), not derived by inversion; mutant M06 (0.3% different FOV in the ray) is red.
- Mutation sweep so far (my own, in the copy), survivors: M07 march 48->24, M07b march 48->6, M17 pick reject circle halved, M21b marquee without the behind-camera null, M27 zoom anchored on z=0, M31 pick near/far corner test removed, M33 pick tie tolerance removed. Red: M01-M06, M08, M08b, M09-M16, M17b, M18-M26, M28-M30, M32, M34-M37.
- More survivors: M42 MAX_PITCH 80->89, M45 pick LOD at a fixed huge scale, M69 footprintOutline half a circle, M81 detailScale near clamp removed. Red: M38-M41, M43, M44, M45b, M47, M60, M62, M63, M70, M75-M79.
- Probe A (rayTerrain vs a dense first-crossing march, 41 maps, 13,776 rays): 5 rays wrong by 4-19 units, all at the y=700 shoreline step of `surfaceHeight` looking south at minimum pitch; none on smooth ground, even with 6 march steps.
- Probe B (pick with vs without the bounding-circle reject, 48 kinds, 3 aspect ratios, 28,800 pixels, 1,135 hits): 0 differences; 0 with the circle halved. Probe C (cached actorRadius vs geometry over time and turret angle): no kind exceeds it. Probe D (marquee with vs without the null, 80,000 positions inside the camera limits): 0 differences.
- Probe E (budgets): opening scene within budget at every extreme (203-207 draw calls, 21,9xx triangles); 214 actors of the opening's 9 kinds 283-291 draw calls, plan 1.3-1.75 ms; 214 actors of all 48 kinds 867-875 draw calls > 600 at maximum distance and at the default pose (roster diversity, already recorded in performance.md).
