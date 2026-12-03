# Adding a model

How a 3D model gets into the game, and what the project checks before it ships.
The policy (which licences, where models come from) is
[ADR-0024](../adr/0024-models-are-gltf-2-0-binaries-from-licence-cleared-sources-or-project-scripts-each-listed-in-a-checked-manifest.md).
This page is the how-to.

**Status.** The pipeline is built: parser, manifest, gate, budgets and one
model. Nothing draws a model in the game yet. Loading models into the renderer is
the next step, and the [roadmap](../roadmap.md) tracks it.

## Files

| Path | What it is |
| ---- | ---------- |
| `assets/manifest.json` | One entry per shipped model: the licence record and the hashes. The only list of models. |
| `assets/source/<id>/build.py` | Blender script for a project-built model. Needed for that status; see the project-built rule below. |
| `assets/source/<id>/` | Originals and licence records for a model taken from elsewhere. |
| `public/models/<id>.glb` | The shipped model. Only manifest models and `CREDITS.txt` may sit under `public/models/`. |
| `public/models/CREDITS.txt` | Generated from the manifest. Do not edit it. |

The rules for each file are in the gate: [`tools/assets/check.mjs`](../../tools/assets/check.mjs).
The gate lists the required manifest fields (`REQUIRED_FIELDS`) and the approved
licences (`APPROVED_LICENSES`). Read them there; this page does not repeat them.

## A project-built model

1. Write `assets/source/<id>/build.py`. It must not be empty. Build the geometry
   in the script, from reference images whose licences are checked, not from
   copied geometry ([ADR-0024](../adr/0024-models-are-gltf-2-0-binaries-from-licence-cleared-sources-or-project-scripts-each-listed-in-a-checked-manifest.md),
   item 5). Use generic designations, with no maker marks or national markings
   (item 4).
2. Add a manifest entry with `id` set to `<id>` and `path` set to
   `public/models/<id>.glb`. Fill in the other fields the gate requires. The
   `sha256` and the Blender `modifications` entry are written by `npm run assets`.
3. Run `npm run assets`. It runs Blender headless on the script, writes the
   `.glb`, records the hash and the exact command in the manifest, and
   regenerates `CREDITS.txt`. Blender is found through the `BLENDER` environment
   variable, or at the default install path in
   [`tools/assets/build.mjs`](../../tools/assets/build.mjs).
4. Run `npm run check`. The gate runs inside `npm test`, so it is part of the check.

`npm run assets` is not part of `npm run check`. The check only reads the
committed files, so a model is never rebuilt by the gate. Rebuild with
`npm run assets` and commit the new `.glb` with the manifest change.

### Project-built rule

An entry may leave `sourceUrl`, `licenseUrl` and `originalSha256` empty only when
all of these hold. The gate checks each one:

- the build script exists and is not empty;
- `derivedFrom` is empty and `aiGenerated` is `false`;
- `author` is exactly the project's author name;
- `license` is the project licence;
- `modifications` holds exactly one entry, the Blender build, with the command
  that `npm run assets` runs.

Any other entry must give a source URL, a licence URL, an author and an original
hash.

## A model from elsewhere

1. Check the licence first. Only the licences in `APPROVED_LICENSES` are accepted.
   Refused licences are listed in [ADR-0024](../adr/0024-models-are-gltf-2-0-binaries-from-licence-cleared-sources-or-project-scripts-each-listed-in-a-checked-manifest.md), item 2.
   Refuse anything that looks taken from a game, whatever its licence says (item 3).
2. Keep the original download under `assets/source/<id>/` with its licence record.
3. Export the shipped file as a glTF 2.0 binary with one buffer and PNG or WebP
   textures, and place it at `public/models/<id>.glb`.
4. Add the manifest entry with the source URL, licence URL, author, original hash
   and any attribution text. Set `sha256` to the hash of the shipped file.
5. Run `npm run check`.

## Budgets

Each entry names a class. The class sets the triangle and texture limits and the
largest texture size. The numbers are in
[`src/render/assetBudgets.ts`](../../src/render/assetBudgets.ts). A model over its
budget fails the gate.

## What the parser accepts

Every `.glb` must parse with the game's own reader,
[`src/render/glb.ts`](../../src/render/glb.ts). The profile is described at the
top of that file. It refuses anything outside the profile: compressed geometry or
textures, JPEG images, skins and morph targets, texture coordinate sets other
than the first, and a UTF-8 byte order mark before the JSON. The limits are in
`GLB_LIMITS` in the same file.

## What the gate refuses

- A model file (by extension, or by the glTF magic bytes under `public/`) outside
  `public/models/`. Models ship only as manifest assets.
- Anything under `public/models/` that is not a manifest asset or `CREDITS.txt`.
- File names with control or invisible characters.
- A hash that does not match the file.

Problem lines are escaped before they are printed, so a hostile file name cannot
write to the terminal.

## Tests

The gate and the parser are tested in the fast suite. See the
[testing strategy](testing.md#assets-and-models). The parser has a seeded fuzz
test over the shipped model.

Back to the [architecture index](README.md).
