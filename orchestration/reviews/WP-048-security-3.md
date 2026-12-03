WP-048 REVIEW — security 3
Verdict       pass-with-notes

No blocker or major under this contract's rule (major only for a concrete failing input or a forbidden asset that is approved): I found neither. One caveat for the orchestrator, in the Mutants section: the exact boundaries of the two out-of-bounds guards are not tested. protocol.md's gate table ("a required behaviour with no such test is a major finding") would rate that major. Both rules are quoted so you can apply the stricter one.

Findings
- [minor] src/render/glb.ts:322, 368 + glb.test.ts:359-371 — the out-of-bounds guards are correct but not pinned at their boundary. glb.ts:322 `byteOffset + byteLength > bufferLength` and glb.ts:368 `span > view.byteLength` each survive a +1 mutant against all 394 tests. Under either mutant, a concrete input makes the parser throw RangeError "Offset is outside the bounds of the DataView" instead of GlbError. g16: buffer 11 bytes, view 11 bytes, one FLOAT VEC3 accessor of count 1. g10: buffer 11 bytes, view 12 bytes, same accessor. Against the real code both inputs give GlbError. The existing tests only overrun by 4+ bytes (count 5, byteOffset 8, view offset 200).
- [minor] src/render/glb.test.ts:520-530 — the profile limits for meshes, accessors, bufferViews, materials, textures and images are not pinned. The test reads GLB_LIMITS itself, so changing any of these numbers (512 -> 513 and so on) leaves the suite green. Nodes and chunks are pinned by literal.
- [minor] src/render/glb.ts:58 (decodedValues) — memory amplification by accessor aliasing is bounded only in absolute terms. Input: one 3,906-byte view; 2,048 distinct UNSIGNED_BYTE index accessors all reading it; one mesh of 2,048 primitives, each naming its own index accessor; one 1-vertex POSITION. The 232,496-byte file parses in 40 ms and retains 31,998,028 typed-array bytes (137.6x the file). The same shape with 2,048 float POSITION accessors over one 12 KB view: 209,736 bytes -> 24.6 MB (117x), 52 ms. The 8M-value budget caps this at 32 MB, as designed.
- [minor] src/render/glb.ts:59-60, 715-718 — instancedVertices caps vertices; nothing caps instanced indices, which is what the renderer will draw. Input: one 1-vertex POSITION; one 2,599,998-entry UNSIGNED_BYTE index accessor (all 0); one mesh of 2,048 primitives sharing both; 1,000 nodes {mesh:0}. The 2,697,404-byte file parses in 35 ms, retains 10.5 MB, and modelTriangles = 1,774,934,016,000. The gate refuses it by budget. The runtime loader must check modelTriangles itself before issuing draws (or the profile needs an instanced-index limit).
- [minor] src/render/glb.ts:541-543, 735-737 — a node matrix is not required to be affine. Inputs: matrix [1,0,0,0, 0,1,0,0, 0,0,1,1, 0,0,0,1] (w = z + 1), and an all-zero matrix. Both parse. modelBounds ignores row 3, so the bounds disagree with what a renderer that multiplies the full matrix draws. glTF requires a matrix that decomposes to TRS.
- [minor] src/render/glb.ts (loader-facing, accepted silently) — three inputs each parse without error: texCoord 7 on a texture ref, although only TEXCOORD_0 is read; a byteStride on an image's bufferView; a UTF-8 BOM before the JSON.
- [minor] tools/assets/check.mjs:99-119 — the project-built exemption rests on any file existing at assets/source/<id>/build.py. The "record the exact command" check only runs for a modification whose tool is exactly 'Blender'. Inputs (gate over the shipped tank bytes, id fix, empty build.py): author "Somebody Else", licence GPL-3.0-only, sourceUrl/originalSha256 null, modifications [{tool:"Hand",version:"1",command:"downloaded it"}] -> APPROVED. With modifications [{tool:"blender",version:"5.3.0",command:"anything"}] -> APPROVED. This meets the orchestrator's rule as written (the script exists), so by the letter it is not a forbidden asset. It does break the doc comment's promise that a project-built asset records the command that builds it.
- [minor] tools/assets/check.mjs:53-55 (brief) — JSON.stringify overflows the stack on a deeply nested manifest value. Setting retrieved, license, class or id to 20,000 nested arrays makes checkAssets throw RangeError "Maximum call stack size exceeded" instead of reporting. It fails closed, but the R2 claim "no manifest value can crash it" does not hold for depth.
- [minor] src/render/glb.ts:152-158 (escapeControl, also used by the gate) — bidirectional and invisible format characters are echoed raw. An id containing U+202E, U+2066 and U+200F, licence "GPL" + U+202E + "-3.0", and a listed path containing U+202E all appear unescaped in the gate's messages; C0 characters are escaped. Not covered: U+202A-202E, U+2066-2069, U+200B-200F, U+061C.
- [minor] tools/assets/check.mjs:15 (MODEL_FILE) — model files are recognised by extension only. Outside public/models these pass the gate: public/x.vrm (VRM is a GLB container), x.usdz, x.3ds, x.stl, x.ply, x.gltf.json, a renamed x.dat, and x.glb followed by U+200B. src/x.vrm passes too. Textures outside public/models (public/textures/stolen.png) are not licence-checked at all; that is outside WP-042's model scope and noted only.

Mutants       110 run (58 glb.ts, 33 check.mjs, 19 imageInfo.mjs), 88 red, 22 survived (16 in glb.ts, 5 in check.mjs, 1 in imageInfo.mjs). A deliberately broken sanity mutant went red, so the harness works. Survivors (marked "equivalent" where the outcome cannot change):
- src/render/glb.ts:322 — `> bufferLength` -> `> bufferLength + 1` — needs a view that ends exactly 1 byte past the buffer (the g10 input above).
- src/render/glb.ts:368 — `span > view.byteLength` -> `> view.byteLength + 1` — needs an accessor that ends exactly 1 byte past its view (the g16 input above).
- src/render/glb.ts:309 — `byteLength > bin.byteLength` -> `> bin.byteLength + 4` — needs buffers[0].byteLength = BIN length + 1..4 refused (test 335 uses 4096).
- src/render/glb.ts:321 — view byteLength minimum 1 -> 0 — needs a zero-length bufferView refused.
- src/render/glb.ts:48 / 51 / 52 / 53 / 54 / 55 — meshes 512 / accessors 8192 / bufferViews 8192 / materials 256 / textures 64 / images 32, each changed to +1 — glb.test.ts:520 needs the numbers as literals.
- src/render/glb.ts:475 — texCoord always 0 — needs a texture ref with texCoord 1 that reads back 1.
- src/render/glb.ts:496 — doubleSided default true — needs a material without doubleSided that reads false.
- src/render/glb.ts:495 — alphaCutoff default 0 — needs a material without alphaCutoff that reads 0.5.
- src/render/glb.ts:189 — isSafeInteger -> isInteger — equivalent in outcome (every unsafe integer is refused by a later range check); a test on 2^53+2 would pin the message.
- src/render/glb.ts:359 — no-bufferView refusal removed — equivalent in outcome (int(undefined) still throws GlbError); only the message changes.
- src/render/glb.ts:634 — texture-without-source refusal removed — equivalent in outcome, as above.
- tools/assets/check.mjs:32 — whitespace allowed in URLs — needs "https://example.com/a b" refused.
- tools/assets/check.mjs:61 — `e[f] === undefined` dropped — equivalent for JSON input.
- tools/assets/check.mjs:26 — SHA256 regex made case-insensitive — sha256 is still refused through the hash compare; an uppercase originalSha256 would be accepted. Needs that test.
- tools/assets/check.mjs:174 — `path !== CREDITS_PATH` -> `!path.endsWith('CREDITS.txt')` — needs public/models/x-CREDITS.txt and public/models/sub/CREDITS.txt refused.
- tools/assets/check.mjs:140 — array entry treated as an object — equivalent in outcome (it is refused for missing fields).
- tools/assets/imageInfo.mjs:34 — `length > 0x7fffffff` guard removed — equivalent below 2 GB.

Verified      what I ran in the copy %TEMP%\ironfront-wp048-rev3b, with a node_modules junction:
- Baseline: `npx vitest run src/render/glb.test.ts src/render/assetBudgets.test.ts tools` -> 5 files, 394 passed, as expected.
- Review-2 findings 1 and 2, rebuilt:
  - The 2,048-primitive x 99,999-vertex non-indexed file (1,261,700 bytes) is refused in 6.8 ms ("204797952 vertices ... at most 2048000").
  - The 2,048-node x 2,048-primitive x 300-vertex file (112,508 bytes) is refused in 4.4 ms.
  - At the cap, 2,048 nodes x 999 vertices parses in 22.6 ms and the helpers run in 16.5 ms. 64 chains x 32 deep with matrices: 24.6 ms.
- Other review-2 findings: 5 closed (0 crashes over every field x 11 hostile values). 6 closed (mutants c13/c14 are red). 7 closed: a VP8X canvas of 16 around a 4096 VP8L/ANMF frame now reports 4096, and a header-only PNG is refused. 8 closed (jpeg and index byteStride are refused, worldMatrices returns copies). 9 closed (one packer, glbPack.ts). 10 closed (one argument list, blenderArgs.mjs).
- Adapted tests are not weakened: the hostile count test now covers 2^31, 2^40 and MAX_SAFE; "decodes an accessor once" keeps its identity assertion; the JPEG gate test pins the parser's message.
- Shipped model: public/models/tank-generic.glb has sha256 fec8ebff...4c29 and is byte-identical to the shared tree. It parses in 4.1 ms: 17 nodes, 860 triangles, 1,392 instanced vertices.
- Hostile parser inputs, each a GlbError or a clean parse, with no other exception:
  - JSON: __proto__ keys, duplicate keys, 1e6-deep nesting (139 ms), a 50 MB name (47 ms), a 10 MB string echoed in an error (truncated and escaped), 1e6 extensionsRequired, 1e6 scenes (168 ms, linear in the file).
  - Container: zero-length JSON and BIN chunks, 17 chunks, a subarray input with byteOffset 7.
  - Numbers: denormal and F32_MAX quaternions, F32_MAX scale composed over two levels (refused, non-finite world), -0 and non-integer indices, string componentType, type "constructor", MAX_SAFE count, byteOffset and view extents.
  - Worst time over every attack was 168.5 ms, for a 14 MB file; nothing that amplifies work exceeded 52 ms.
- Shared index ramps: shared within one model (documented "do not mutate"), never across parses. Mutating one model's ramp and positions left a second parse unaffected. No module-level cache.
- Fuzz: three new seeds (101, 202, 303), 45,000 cases of byte flips on the tank and JSON leaf swaps over 25 hostile values. Result: 11,590 parsed and ran every helper, 33,410 GlbError, 0 other exceptions, worst 3.5 ms.
- Gate:
  - Refused: licence near-misses (trailing space, lower case, Cyrillic look-alike, zero-width, NUL, -or-later, array, object), path traversal / absolute / backslash ids and paths, a dotless-i id, case variants under public/models, hash mismatch and uppercase hash.
  - Approved, and listed in Findings: an empty build.py, the extension gaps, the bidi echo.
- imageInfo: truncated PNGs at every 7th byte, a 2^32-1 width (reported), IDAT length 2^31, RIFF size smaller with a larger frame after it (larger reported), nested ANMF, interframe VP8, unknown first chunk — all handled.
  - Not verified in a browser: an APNG whose fcTL frame (4096) exceeds IHDR (16) is reported as 16x16. Browsers are expected to reject such frames.
  - A WebP whose RIFF size overruns the file is approved; it should fail browser decode, so it is safe.
- Mutation harness: rev/mutate.cjs; each mutant applied alone and the three-path vitest run repeated. Files restored and diffed against the shared tree after each batch. The parser batch was moved to the background by the harness after 180 s; it ran to completion before any other mutation started.
- Not run: lint and tsc (no code changed by me); a browser decode of hostile textures. The shared tree was not touched except for this file.
