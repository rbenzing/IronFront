# ADR-0024: Models are glTF 2.0 binaries from licence-cleared sources or project scripts, each listed in a checked manifest

- **Status:** Proposed
- **Date:** 2026-12-01
- **Build:** not built yet. Supersedes [ADR-0005](0005-equipment-meshes-are-procedural-game-scale-geometry-from-public-dimensions.md) when the first loaded model ships; until then ADR-0005 stands.

## Context

Equipment is drawn from procedural geometry written in code
([ADR-0005](0005-equipment-meshes-are-procedural-game-scale-geometry-from-public-dimensions.md)).
That was the right choice while the renderer drew one overhead view, and its
consequence was "no external assets, licences or loaders". The 3D engine
([ADR-0023](0023-the-renderer-is-a-hand-written-3d-engine-a-pure-frame-plan-executed-by-a-thin-webgl2-layer.md))
needs models that a viewer can read at a close distance. The owner decided on
2026-12-01 that art comes from free models whose licence permits their use, and
from models that agents build from reference images and existing models
([GA target](../roadmap.md#ga-target)).

**What the search found.** A research pass on 2026-12-01 looked at the main
free sources, and its result was partial. It read the licence pages where they
were marked. It did not verify model counts, triangle counts or the licence of
each model.

- Free, safely licensed models of realistic 2020+ military hardware were not
  found. The CC0 material that exists is stylised or Second World War era. The
  realistic modern tanks, warships, fifth-generation aircraft and attack
  helicopters that are offered free are mostly taken from commercial games, or
  carry non-commercial or editorial-only licences.
- Scenery is well covered: city buildings, roads, vegetation, terrain
  materials and skies have CC0 sources.

So the modern roster has to be built, and the scenery can be sourced. The
finding is about the sources surveyed, not about every model on the internet.
Each asset's licence is checked when that asset is sourced.

## Decision

**We ship battlefield models as glTF 2.0 binaries, each from a source whose
licence permits it or built by the project's own scripts, and every file is
listed in one checked manifest.**

1. **Format.** Each model is a glTF 2.0 binary (`.glb`) with one buffer and
   PNG or WebP textures. No Draco, meshopt or KTX2 decoder is used until a
   measurement justifies one.
2. **Licence policy.** Only CC0 and CC-BY are accepted, identified by SPDX id.
   CC-BY works ship with the credit given in the game. Refused: CC-BY-SA;
   non-commercial and editorial-only licences; GPL; marketplace "royalty-free"
   licences that forbid redistributing the file. The reasons: serving a `.glb`
   to a browser redistributes it; the reach of share-alike into a game is
   unsettled; and accepting only CC0 and CC-BY leaves the project's own licence
   open.
3. **Provenance.** Each asset names an identifiable original author. Anything
   that looks extracted from a game is refused, whatever its listed licence.
4. **Designations.** Real hardware is depicted under generic or fictional
   designations, with no maker logos and no real national markings
   ([ADR-0002](0002-real-world-platform-data-is-reference-only-and-gameplay-values-are-disclosed-abstractions.md)).
5. **Built models.** Models the project makes are produced by scripts in the
   repository, from reference images whose licences the project has checked.
   The scripts are the default route for the modern roster.
6. **Manifest.** Originals, build scripts and licence records are kept in
   `assets/source/`, and the manifest beside them in `assets/`. Shipped files
   are kept in `public/models/`. Each manifest entry records: id, path, hash of the shipped file, hash of the original
   download, source URL, author, SPDX licence and licence URL, attribution text,
   date retrieved, modifications (tool, version and command), what it was
   derived from, an AI-generated flag with the generator's licence, and the
   licences of any reference images.
7. **Gate.** The check in the project gate fails on a missing field, an
   unapproved licence, a hash mismatch, a shipped file with no entry, or a
   model over the size budget of its class. Each `.glb` must parse with the
   project's own parser, which rejects anything outside the format in item 1.
   The credits are produced from the manifest.

Whether AI-generated models are acceptable is not decided here. The manifest
records the flag either way.

## Consequences

- **Art consistency is the main cost.** Models from different sources, and
  models built by scripts, will not match on their own. The stated limit in
  ADR-0023 applies, and a shared style has to be kept by the project.
- **The modern roster costs modelling effort.** Script-built hard-surface
  models are expected to be blocky to mid detail; that expectation is not yet
  measured.
- **Attribution is an ongoing duty.** Every CC-BY asset adds a credit, and the
  credits file must ship with each build.
- **Refusing share-alike, non-commercial and marketplace licences narrows the
  sources.** Many models that are free to look at are not usable, and nothing
  from the big model marketplaces is usable by default.
- **Binary files go into git** until the project has a remote and decides on
  large-file storage. The manifest's hashes catch a changed file, but every
  edit also means updating the manifest.
- **Nothing in the simulation reads models.** Dimensions taken from a model
  enter the game only as reviewed, checked-in values
  ([ADR-0023](0023-the-renderer-is-a-hand-written-3d-engine-a-pure-frame-plan-executed-by-a-thin-webgl2-layer.md)).
- **Rules out:** shipping a model whose licence has not been read, shipping a
  model without its manifest entry, depicting real hardware with its maker's
  marks, and any runtime decoder for compressed geometry or textures until a
  measurement justifies it.
- **Neutral:** the procedural meshes of
  [ADR-0005](0005-equipment-meshes-are-procedural-game-scale-geometry-from-public-dimensions.md)
  stay in use for each kind until that kind is replaced by a model.
