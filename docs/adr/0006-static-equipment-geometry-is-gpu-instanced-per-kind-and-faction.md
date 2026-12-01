# ADR-0006: Equipment geometry lives in GPU buffers, instanced per kind and faction

- **Status:** Accepted
- **Date:** 2026-11-30 (recorded retroactively)
- **Build:** 1.6.0 completion passes 5, 7, 10 and 11

## Context

Once every catalog entry had a procedural mesh, rebuilding and uploading every
actor's triangles each frame became the dominant cost. Pass 5 cached immutable
meshes on the CPU, but each frame still re-uploaded full geometry. Animated
equipment (turrets, rotors, infantry gait, wheels) seemed to need per-frame
geometry because its shape changes.

## Decision

Mesh geometry is split into **parts** with local transforms. A part's local
triangles never change; animation only changes the part's pose (position,
elevation, heading, pitch).

- Local part geometry is cached by `kind:team` and uploaded once to a GPU
  buffer.
- Each frame, the renderer groups visible part poses by mesh and issues one
  `drawArraysInstanced` call per group, uploading only five floats per instance
  (x, y, z, heading, pitch) through `vertexAttribDivisor` attributes.
- The same instanced path is used by the main pass and the shadow pass.
- GPU buffers and textures are deleted when the renderer is disposed.

## Consequences

- Per-frame upload is proportional to actor count, not triangle count.
- Animation is restricted to rigid part motion. Deforming geometry (continuous
  track belts, bending rotor blades) does not fit this model.
- Part generation and screen-space detail filtering
  ([MeshLOD](../architecture/module-map.md)) still run on the CPU each frame.
- Picking must reconstruct triangles from the same part transforms on the CPU,
  which ties it to this structure (see
  [ADR-0007](0007-picking-intersects-the-same-cpu-geometry-the-renderer-draws.md)).
- Draw-call counts and GPU timings have never been benchmarked.
