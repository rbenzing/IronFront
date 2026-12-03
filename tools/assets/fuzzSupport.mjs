// Shared by parser.fuzz.test.mjs (fast suite) and parser.fuzz.long.test.mjs (long suite): the real tank file,
// the runner that classifies one input, and the helper checks on every model the parser accepts.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from 'vitest';
import { GLB_LIMITS, GlbError, findNode, instancedVertices, meshTriangles, modelBounds, modelTriangles, parseGlb, worldMatrices } from '../../src/render/glb.ts';
import { packGlb } from './fixtures.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const tank = new Uint8Array(readFileSync(join(root, 'public', 'models', 'tank-generic.glb')));

export const dv = (b) => new DataView(b.buffer, b.byteOffset, b.byteLength);
export const jsonLength = dv(tank).getUint32(12, true);
export const tankJson = JSON.parse(new TextDecoder().decode(tank.subarray(20, 20 + jsonLength)));
export const tankBin = tank.subarray(28 + jsonLength);

/** Runs one input; fails the test on any exception that is not a GlbError. */
export function exercise(label, bytes) {
  let model;
  try {
    model = parseGlb(bytes);
  } catch (e) {
    if (!(e instanceof GlbError)) throw new Error(`${label}: ${e?.constructor?.name}: ${String(e?.message).slice(0, 120)}`);
    expect(e.message.length, `${label}: message length`).toBeLessThan(400);
    return 'rejected';
  }
  helpersAgree(label, model);
  return 'accepted';
}

const F32_MAX = 3.4028234663852886e38;

/**
 * Every helper on a model the parser accepted: none may throw, and the work
 * is bounded by the parser's limits, not by the file (instanced vertices are
 * what modelBounds visits; nodes x primitives is what modelTriangles visits).
 */
function helpersAgree(label, model) {
  const world = worldMatrices(model);
  expect(world, `${label}: world matrices`).toHaveLength(model.nodes.length);
  for (const m of world) expect(m.every(Number.isFinite), `${label}: finite world matrix`).toBe(true);
  const verts = instancedVertices(model);
  expect(verts, `${label}: instanced vertices`).toBeLessThanOrEqual(GLB_LIMITS.instancedVertices);
  const bounds = modelBounds(model);
  if (bounds === null) expect(verts, `${label}: no bounds only without vertices`).toBe(0);
  else {
    for (const v of [...bounds.min, ...bounds.max]) expect(Math.abs(v) <= F32_MAX, `${label}: bound ${v} fits a float`).toBe(true);
    for (let a = 0; a < 3; a++) expect(bounds.min[a], `${label}: min <= max`).toBeLessThanOrEqual(bounds.max[a]);
  }
  let triangles = 0;
  for (const n of model.nodes) if (n.mesh !== null) triangles += meshTriangles(model.meshes[n.mesh]);
  expect(modelTriangles(model), `${label}: triangles`).toBe(triangles);
  expect(Number.isInteger(triangles), `${label}: whole triangles`).toBe(true);
  for (const n of model.nodes) expect(model.nodes[findNode(model, n.name)].name).toBe(n.name);
  // the caller owns what worldMatrices returns
  if (world.length > 0) {
    const before = Array.from(model.nodes[model.order[0]].local);
    world[model.order[0]].fill(7);
    expect(Array.from(model.nodes[model.order[0]].local)).toEqual(before);
  }
}

export function leafPaths(node, path = [], out = []) {
  if (node !== null && typeof node === 'object') {
    out.push(path);
    for (const k of Object.keys(node)) leafPaths(node[k], [...path, k], out);
  } else out.push(path);
  return out;
}

/** The four hostile values of the leaf sweep: a coercion hazard, a deep array, null, and a negative number. */
export const SWAPS = [{ toString: 1 }, [[[0]]], null, -1];
/** Every path of the tank JSON that can be swapped (the root cannot). */
export const swapPaths = () => leafPaths(tankJson).filter((p) => p.length > 0);

/** The tank file with the value at `path` replaced by `swap`. Swaps the value in place and restores it, instead of cloning the document per case. */
export function packSwapped(path, swap) {
  let parent = tankJson;
  for (const key of path.slice(0, -1)) parent = parent[key];
  const last = path[path.length - 1];
  const kept = parent[last];
  parent[last] = swap;
  try {
    return packGlb(tankJson, tankBin);
  } finally {
    parent[last] = kept;
  }
}
