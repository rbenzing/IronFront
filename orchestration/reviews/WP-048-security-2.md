# WP-048-R1 REVIEW — code quality and security (second round)

code-reviewer, 2026-12-03. Written to disk by the orchestrator from the
reviewer's hand-back (the review ran before reports were written to disk by
the reviewer). Reviewer's scripts: session scratchpad, folder `cr3`.

**Verdict: fail.**

## Findings

1. **[major] `src/render/glb.ts` `readPrimitive` — unbounded memory inside the
   limits.** The index array generated for a non-indexed primitive is neither
   cached nor charged to the decode budget. Input: one 99,999-vertex POSITION
   accessor, one mesh with 2,048 primitives `{attributes:{POSITION:0}}`, one
   node. A 1.2 MB file parses in 405 ms and retains 2,048 separate index
   arrays, 781.2 MB (measured). At the 2,666,664 vertices the budget allows:
   about 21.8 GB (computed, not run).
2. **[major] `glb.ts` `modelBounds` — work is nodes × primitives × vertices.**
   Input: 2,048 nodes all `{mesh:0}`, mesh 0 with 2,048 primitives sharing one
   300-vertex accessor and one 3-index accessor. A 0.1 MB file parses in 4 ms;
   `modelBounds` then takes 14,602 ms (1,265 ms at 30 vertices). Nothing caps
   instanced vertices. The module header says "never super-linear".
3. **[major] `src/render/glb.test.ts` — surviving mutants on security checks
   and returned data** (see Mutants, P1–P15).
4. **[major] `tools/assets/manifest.test.mjs`, `src/render/assetBudgets.test.ts`
   — surviving mutants on gate rules** (see Mutants, G1–G6).
5. [minor] `tools/assets/check.mjs` `checkFields` — `String(e.id)` and
   `String(e.originalSha256)` throw TypeError on `{"toString":1}`: the gate
   crashes instead of reporting (it still fails).
6. [minor] `check.mjs` — any `GPL-3.0-only` entry counts as project-built:
   author "Somebody Else" with no source URL or original hash passes.
7. [minor] `check.mjs`, `tools/assets/imageInfo.mjs` — headers only: a WebP
   with a VP8X canvas of 16×16 around a 4096×4096 VP8 frame passes, as does a
   33-byte PNG with no IDAT. Ids containing a newline or NUL are echoed raw.
   Only `public/` is scanned: `.obj`, `.fbx`, `.ktx2`, `.glb.gz` and images
   outside `public/models/` pass, and a model imported from `src/` is not seen.
8. [minor] `glb.ts` — `Located.componentType` is never read; the
   `count > view.byteLength` pre-check is redundant; the parser accepts
   `image/jpeg` while the gate refuses it; `modelBounds` can return 9e76;
   `worldMatrices` returns a root's `local` by reference; `byteStride` is
   accepted on index views.
9. [minor] `glb.test.ts` and `tools/assets/fixtures.mjs` duplicate the GLB
   packing helper; tools tests already import `.ts` from `src/render`.
10. [minor] `assets/manifest.json` `modifications[].command` repeats the
    argument list in `tools/assets/build.mjs`.

## Mutants that survived (93 run, 66 red, 27 green)

Parser, `src/render/glb.ts` — each needs a test that fails with it:

- P1 `indexIn`: `i >= count` → `i > count` (no test tries index == count).
- P2 index decode budget: `spend(r, loc.count…)` → `spend(r, 1…)`.
- P3 unused-mesh check skips mesh 0 (`used.indexOf(0, 1)`).
- P4 index cache keyed by count instead of accessor.
- P5 uint32 indices read as uint16 (no test has an index above 65,535).
- P6 `composeTrs`: scale applied on the wrong column (no test combines
  rotation with non-uniform scale).
- P7 quaternion not normalised.
- P8 decode budget compared `<= 0`.
- P9 decode budget compared `< -1`.
- P10 chunk limit `>` instead of `>=`.
- P11 chunk overrun measured from the chunk header.
- P12 an attribute longer than POSITION accepted.
- P13 non-indexed vertex count `% 3 === 1` accepted.
- P14 scene index ignored.
- P15 `byteStride` ignored on the index path.

Gate, `tools/assets/check.mjs`, `imageInfo.mjs`, `src/render/assetBudgets.ts`:

- G1 approved list extended with `GPL-3.0-or-later` (the only list test is
  circular: `expect(APPROVED_LICENSES).toContain(e.license)`).
- G2 `CC0-1.0` treated as project-built (no source URL or original hash
  needed).
- G3 ship `maxTextureSize` 4096.
- G4 aircraft `maxTextureSize` 2048.
- G5 credits file accepted in any letter case.
- G6 WebP VP8 size mask dropped.

Green and judged equivalent or harmless (no test required): reversed child
visiting order; the redundant count pre-check; buffer length + 1; date month;
PNG IHDR length; a 32-hex hash prefix.

## Verified

- First-round findings: B1, M1, M2, M4, M5, m2–m6 closed (hostile inputs run);
  m1 closed for accessors but see finding 1; M3 not closed (mutants above).
- Fuzz: 73,600 cases, three new seeds, 16 operators, the tank plus three
  synthetic files (PNG and WebP images, TANGENT, TEXCOORD_0, stride 48,
  8/16/32-bit indices, matrix nodes, a shared mesh): 56,630 `GlbError`, 16,970
  successes all through every helper, 0 other exceptions, worst 12.0 ms.
- Limits: checked before loops and allocation except findings 1 and 2. The
  largest decode (7,999,992 numbers) parses in 33 ms; a 25,000-triangle ship
  in 10 ms.
- Correctness: 50 hand-computed checks pass (positions, normals, tangents,
  UVs, three index widths, T·R·S, matrix under TRS, shared mesh, world-space
  bounds ignoring lying `min`/`max`, quaternion handedness).
- Gate: trailing bytes, duplicate id, one flipped bit, subfolder and case
  variants fail; the hash covers exactly the bytes parsed.
- Build: Blender spawned with an argument array, no shell; a `BLENDER` value
  carrying arguments and a folder named like an option are refused; a rebuild
  with Blender 5.3.0 is byte-identical to the committed model.
- Not reached: the 21.8 GB case; a browser decode of the lying WebP.
