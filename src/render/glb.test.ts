import { describe, expect, it } from 'vitest';
import { chunk, packGlb, packGlbText } from '../../tools/assets/glbPack';
import {
  GLB_LIMITS,
  GlbError,
  type GlbModel,
  composeTrs,
  escapeControl,
  findNode,
  instancedVertices,
  meshTriangles,
  modelBounds,
  modelTriangles,
  parseGlb,
  worldMatrices,
} from './glb';

// Fixtures are built in code so these tests need no file system.

type Json = Record<string, unknown>;

/** Sets `path` ("accessors.0.count") in a JSON tree; `undefined` deletes the key. */
function set(root: Json, path: string, value: unknown): void {
  const keys = path.split('.');
  let at = root as Record<string, unknown>;
  for (const k of keys.slice(0, -1)) at = at[k] as Record<string, unknown>;
  const last = keys[keys.length - 1];
  if (value === undefined) delete at[last];
  else at[last] = value;
}

// The one GLB packer lives in tools/assets/glbPack.ts, shared with the tools tests.
const glbBytes = packGlb;
const glbText = packGlbText;

const PNG = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);

// Binary layout of the base fixture (byte offsets):
//   0   POSITION  4 x VEC3 float, view stride 16 (12 bytes used + 4 padding)
//   64  NORMAL    4 x VEC3 float
//   112 TEXCOORD  4 x VEC2 float
//   144 TANGENT   4 x VEC4 float
//   208 indices   6 x UNSIGNED_SHORT
//   224 image     8 bytes (PNG signature)
function baseBin(): Uint8Array {
  const out = new Uint8Array(232);
  const dv = new DataView(out.buffer);
  const quad = [[0, 0, 0], [1, 0, 0], [1, 2, 0], [0, 2, 0]];
  quad.forEach((p, i) => p.forEach((c, k) => dv.setFloat32(i * 16 + k * 4, c, true)));
  for (let i = 0; i < 4; i++) dv.setFloat32(64 + i * 12 + 8, 1, true); // normal +Z
  for (let i = 0; i < 4; i++) dv.setFloat32(112 + i * 8, i / 4, true);
  for (let i = 0; i < 4; i++) dv.setFloat32(144 + i * 16, 1, true);
  [0, 1, 2, 0, 2, 3].forEach((v, i) => dv.setUint16(208 + i * 2, v, true));
  out.set(PNG, 224);
  return out;
}

function baseJson(): Json {
  return {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [
      { name: 'hull', translation: [0, 1, 0], children: [1, 2] },
      { name: 'turret', rotation: [0, Math.SQRT1_2, 0, Math.SQRT1_2], translation: [0, 2, 0], mesh: 0 },
      { name: 'spare', matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 0, 0, 1] },
    ],
    meshes: [{ name: 'quad', primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2, TANGENT: 3 }, indices: 4, material: 0 }] }],
    materials: [{
      name: 'paint',
      pbrMetallicRoughness: { baseColorFactor: [0.5, 0.25, 0.125, 1], metallicFactor: 0.1, roughnessFactor: 0.9, baseColorTexture: { index: 0 } },
    }],
    textures: [{ source: 0 }],
    images: [{ bufferView: 5, mimeType: 'image/png' }],
    buffers: [{ byteLength: 232 }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: 64, byteStride: 16 },
      { buffer: 0, byteOffset: 64, byteLength: 48 },
      { buffer: 0, byteOffset: 112, byteLength: 32 },
      { buffer: 0, byteOffset: 144, byteLength: 64 },
      { buffer: 0, byteOffset: 208, byteLength: 12 },
      { buffer: 0, byteOffset: 224, byteLength: 8 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 4, type: 'VEC3' },
      { bufferView: 1, componentType: 5126, count: 4, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: 4, type: 'VEC2' },
      { bufferView: 3, componentType: 5126, count: 4, type: 'VEC4' },
      { bufferView: 4, componentType: 5123, count: 6, type: 'SCALAR' },
    ],
  };
}

/** The base file with `edits` applied to its JSON before packing. */
function glb(edits: Record<string, unknown> = {}, bin: Uint8Array | null = baseBin()): Uint8Array {
  const json = baseJson();
  for (const [path, value] of Object.entries(edits)) set(json, path, value);
  return glbBytes(json, bin);
}

function rejects(bytes: Uint8Array, message: RegExp): void {
  let caught: unknown;
  try {
    parseGlb(bytes);
  } catch (e) {
    caught = e;
  }
  expect(caught, 'expected parseGlb to throw').toBeInstanceOf(GlbError);
  expect((caught as Error).message).toMatch(message);
}

describe('parseGlb: profile features', () => {
  it('reads positions through a bufferView byteStride', () => {
    const m = parseGlb(glb());
    const p = m.meshes[0].primitives[0];
    expect(Array.from(p.positions)).toEqual([0, 0, 0, 1, 0, 0, 1, 2, 0, 0, 2, 0]);
  });

  it('reads normals, tangents and texture coordinates', () => {
    const p = parseGlb(glb()).meshes[0].primitives[0];
    expect(Array.from(p.normals!.slice(0, 3))).toEqual([0, 0, 1]);
    expect(p.tangents!.length).toBe(16);
    expect(p.tangents![0]).toBe(1);
    expect(Array.from(p.uv0!)).toEqual([0, 0, 0.25, 0, 0.5, 0, 0.75, 0]);
  });

  it('reads indices and counts triangles', () => {
    const m = parseGlb(glb());
    expect(Array.from(m.meshes[0].primitives[0].indices)).toEqual([0, 1, 2, 0, 2, 3]);
    expect(meshTriangles(m.meshes[0])).toBe(2);
    expect(modelTriangles(m)).toBe(2);
  });

  it.each([
    ['UNSIGNED_BYTE', 5121, 1],
    ['UNSIGNED_SHORT', 5123, 2],
    ['UNSIGNED_INT', 5125, 4],
  ])('reads %s indices', (_name, componentType, size) => {
    const bin = baseBin();
    const dv = new DataView(bin.buffer);
    [0, 1, 2, 0, 2, 3].forEach((v, i) => {
      if (size === 1) dv.setUint8(208 + i, v);
      else if (size === 2) dv.setUint16(208 + i * 2, v, true);
      else dv.setUint32(208 + i * 4, v, true);
    });
    const bytes = glb({ 'accessors.4.componentType': componentType, 'bufferViews.4.byteLength': 6 * size }, bin);
    expect(Array.from(parseGlb(bytes).meshes[0].primitives[0].indices)).toEqual([0, 1, 2, 0, 2, 3]);
  });

  it('generates indices for a non-indexed primitive', () => {
    const json = baseJson();
    set(json, 'meshes.0.primitives.0', { attributes: { POSITION: 0 } });
    set(json, 'accessors.0.count', 3);
    set(json, 'bufferViews.0.byteLength', 48);
    const p = parseGlb(glbBytes(json, baseBin())).meshes[0].primitives[0];
    expect(Array.from(p.indices)).toEqual([0, 1, 2]);
    expect(p.normals).toBeNull();
    expect(p.material).toBeNull();
  });

  it('reads a node hierarchy with names, TRS and matrix', () => {
    const m = parseGlb(glb());
    expect(m.nodes.map((n) => n.name)).toEqual(['hull', 'turret', 'spare']);
    expect(m.roots).toEqual([0]);
    expect(m.nodes[1].parent).toBe(0);
    expect(m.nodes[0].children).toEqual([1, 2]);
    expect(findNode(m, 'turret')).toBe(1);
    expect(findNode(m, 'nope')).toBe(-1);
    // matrix node keeps its translation column
    expect(Array.from(m.nodes[2].local.slice(12, 15))).toEqual([5, 0, 0]);
    // the turret's world position is hull + turret translation
    const world = worldMatrices(m);
    expect(Array.from(world[1].slice(12, 15))).toEqual([0, 3, 0]);
    // a quarter turn about +Y sends local +X to world -Z
    expect(world[1][0]).toBeCloseTo(0, 6);
    expect(world[1][2]).toBeCloseTo(-1, 6);
  });

  it('computes model bounds through the node transforms', () => {
    const b = modelBounds(parseGlb(glb()))!;
    // quad (x 0..1, y 0..2, z 0) rotated a quarter turn about Y: x -> -z, so z in -1..0;
    // then translated by (0, 3, 0)
    expect(b.min.map((v) => Math.round(v * 1000) / 1000 + 0)).toEqual([0, 3, -1]);
    expect(b.max.map((v) => Math.round(v * 1000) / 1000 + 0)).toEqual([0, 5, 0]);
  });

  it('reads meshes with several primitives', () => {
    const json = baseJson();
    const prim = (json.meshes as Json[])[0].primitives as Json[];
    prim.push({ attributes: { POSITION: 0 }, indices: 4 });
    const m = parseGlb(glbBytes(json, baseBin()));
    expect(m.meshes[0].primitives).toHaveLength(2);
    expect(meshTriangles(m.meshes[0])).toBe(4);
  });

  it('reads material factors and texture references', () => {
    const m = parseGlb(glb());
    const mat = m.materials[0];
    expect(mat.name).toBe('paint');
    expect(mat.baseColorFactor).toEqual([0.5, 0.25, 0.125, 1]);
    expect(mat.metallicFactor).toBeCloseTo(0.1);
    expect(mat.roughnessFactor).toBeCloseTo(0.9);
    expect(mat.baseColorTexture).toEqual({ texture: 0, texCoord: 0 });
    expect(mat.normalTexture).toBeNull();
    expect(mat.alphaMode).toBe('OPAQUE');
    expect(m.meshes[0].primitives[0].material).toBe(0);
  });

  it('applies glTF material defaults', () => {
    const m = parseGlb(glb({ materials: [{}] }));
    expect(m.materials[0].baseColorFactor).toEqual([1, 1, 1, 1]);
    expect(m.materials[0].metallicFactor).toBe(1);
    expect(m.materials[0].roughnessFactor).toBe(1);
  });

  it('returns embedded images as bytes and a mime type', () => {
    const m = parseGlb(glb());
    expect(m.images).toHaveLength(1);
    expect(m.images[0].mimeType).toBe('image/png');
    expect(Array.from(m.images[0].bytes)).toEqual(Array.from(PNG));
    expect(m.textures[0].image).toBe(0);
  });

  it('accepts extensionsUsed (optional extensions are ignored)', () => {
    expect(() => parseGlb(glb({ extensionsUsed: ['KHR_materials_emissive_strength'] }))).not.toThrow();
  });
});

describe('parseGlb: container rejections', () => {
  it('rejects a bad magic number', () => {
    const b = glb();
    b[0] = 0x58;
    rejects(b, /bad magic/);
  });

  it('rejects an unsupported version', () => {
    const b = glb();
    new DataView(b.buffer).setUint32(4, 1, true);
    rejects(b, /version 1/);
  });

  it('rejects a file shorter than the header', () => {
    rejects(glb().slice(0, 8), /header needs 12/);
  });

  it('rejects a header length that overruns the file', () => {
    const b = glb();
    new DataView(b.buffer).setUint32(8, b.length + 4, true);
    rejects(b, /overruns the file/);
  });

  it('rejects trailing bytes after the declared length', () => {
    const b = glb();
    new DataView(b.buffer).setUint32(8, b.length - 4, true);
    rejects(b, /trailing bytes/);
  });

  it('rejects a truncated file', () => {
    const b = glb();
    rejects(b.slice(0, b.length - 20), /overruns the file/);
  });

  it('rejects a truncated chunk header', () => {
    const b = glb();
    const cut = b.slice(0, 12 + 4);
    new DataView(cut.buffer).setUint32(8, cut.length, true);
    rejects(cut, /truncated chunk header/);
  });

  it('rejects a chunk length that overruns the file', () => {
    const b = glb();
    new DataView(b.buffer).setUint32(12, 0x7ffffffc, true);
    rejects(b, /chunk 0 length .* overruns the file/);
  });

  it('rejects a chunk length that is not a multiple of four', () => {
    const b = glb();
    new DataView(b.buffer).setUint32(12, 21, true);
    rejects(b, /not a multiple of 4/);
  });

  it('rejects a first chunk that is not JSON', () => {
    const b = glb();
    new DataView(b.buffer).setUint32(16, 0x004e4942, true);
    rejects(b, /first chunk must be JSON/);
  });

  it('rejects JSON that does not parse', () => {
    rejects(brokenJson(), /not valid JSON/);
  });

  it('rejects a second BIN chunk', () => {
    const b = glb();
    const extra = chunk(0x004e4942, new Uint8Array(4));
    const out = new Uint8Array(b.length + extra.length);
    out.set(b);
    out.set(extra, b.length);
    new DataView(out.buffer).setUint32(8, out.length, true);
    rejects(out, /more than one BIN chunk/);
  });

  it('ignores an unknown chunk type', () => {
    const b = glb();
    const extra = chunk(0x12345678, new Uint8Array(4));
    const out = new Uint8Array(b.length + extra.length);
    out.set(b);
    out.set(extra, b.length);
    new DataView(out.buffer).setUint32(8, out.length, true);
    expect(() => parseGlb(out)).not.toThrow();
  });
});

function brokenJson(): Uint8Array {
  return packGlbText('{"asset":', null);
}

describe('parseGlb: profile rejections', () => {
  it('rejects a wrong asset version', () => {
    rejects(glb({ 'asset.version': '1.0' }), /asset\.version/);
  });

  it('rejects more than one buffer', () => {
    rejects(glb({ buffers: [{ byteLength: 232 }, { byteLength: 4 }] }), /2 buffers/);
  });

  it('rejects an external buffer URI', () => {
    rejects(glb({ 'buffers.0.uri': 'model.bin' }), /has a URI/);
  });

  it('rejects a data URI buffer too', () => {
    rejects(glb({ 'buffers.0.uri': 'data:application/octet-stream;base64,AAAA' }), /has a URI/);
  });

  it('rejects a buffer longer than the BIN chunk', () => {
    rejects(glb({ 'buffers.0.byteLength': 4096 }), /overruns the BIN chunk/);
  });

  it('rejects a buffer when there is no BIN chunk', () => {
    rejects(glb({}, null), /needs a BIN chunk/);
  });

  it.each(['KHR_draco_mesh_compression', 'EXT_meshopt_compression', 'KHR_texture_basisu'])(
    'rejects required extension %s',
    (ext) => {
      rejects(glb({ extensionsRequired: [ext] }), new RegExp(`extensionsRequired lists ${ext}`));
    },
  );

  it('rejects sparse accessors', () => {
    rejects(glb({ 'accessors.0.sparse': { count: 1, indices: {}, values: {} } }), /sparse/);
  });

  it.each([[0], [1], [2], [3], [5], [6]])('rejects primitive mode %i', (mode) => {
    rejects(glb({ 'meshes.0.primitives.0.mode': mode }), new RegExp(`mode ${mode}`));
  });

  it('rejects an accessor range outside its bufferView', () => {
    // 5 vertices at stride 16 need 76 bytes; the view holds 64
    rejects(glb({ 'accessors.0.count': 5 }), /range ends at byte 76/);
  });

  it('rejects an accessor byteOffset that pushes it past its bufferView', () => {
    rejects(glb({ 'accessors.1.byteOffset': 8 }), /range ends at byte/);
  });

  it.each([2 ** 31, 2 ** 40, Number.MAX_SAFE_INTEGER])('rejects a hostile accessor count of %i without allocating', (count) => {
    rejects(glb({ 'accessors.0.count': count }), /range ends at byte \d+ but its bufferView is 64 bytes/);
  });

  it('rejects a bufferView outside the buffer', () => {
    rejects(glb({ 'bufferViews.1.byteOffset': 200 }), /lies outside the 232-byte buffer/);
  });

  it('rejects indices beyond the vertex count', () => {
    const bin = baseBin();
    new DataView(bin.buffer).setUint16(208 + 4, 4, true);
    rejects(glb({}, bin), /indices contain 4 but there are only 4 vertices/);
  });

  it('rejects an index count that is not a multiple of three', () => {
    rejects(glb({ 'accessors.4.count': 5 }), /not a multiple of 3/);
  });

  it('rejects an attribute whose count differs from POSITION', () => {
    rejects(glb({ 'accessors.1.count': 3 }), /NORMAL has 3 elements but POSITION has 4/);
  });

  it('rejects a primitive with no POSITION', () => {
    rejects(glb({ 'meshes.0.primitives.0.attributes': { NORMAL: 1 } }), /no POSITION/);
  });

  it('rejects a non-float POSITION', () => {
    rejects(glb({ 'accessors.0.componentType': 5123 }), /not allowed here/);
  });

  it('rejects an accessor of the wrong type', () => {
    rejects(glb({ 'accessors.2.type': 'VEC3' }), /must be VEC2/);
  });

  it('rejects float indices', () => {
    rejects(glb({ 'accessors.4.componentType': 5126 }), /not allowed here/);
  });

  it('rejects an accessor index out of range', () => {
    rejects(glb({ 'meshes.0.primitives.0.indices': 9 }), /only 5 exist/);
  });

  it('rejects a NaN position', () => {
    const bin = baseBin();
    new DataView(bin.buffer).setFloat32(4, NaN, true);
    rejects(glb({}, bin), /non-finite/);
  });

  it('rejects a node child out of range', () => {
    rejects(glb({ 'nodes.0.children': [1, 9] }), /only 3 exist/);
  });

  it('rejects a node with two parents', () => {
    rejects(glb({ 'nodes.1.children': [2] }), /more than one parent/);
  });

  it('rejects a parent cycle', () => {
    rejects(glb({ nodes: [{ name: 'r' }, { children: [2] }, { children: [1] }], 'scenes.0.nodes': [0] }), /2 nodes are not reachable from the scene roots/);
  });

  it('rejects a node with both a matrix and a translation', () => {
    rejects(glb({ 'nodes.2.translation': [1, 2, 3] }), /both a matrix/);
  });

  it('rejects skins', () => {
    rejects(glb({ 'nodes.1.skin': 0 }), /skins are not supported/);
  });

  it('rejects an image with a URI', () => {
    rejects(glb({ 'images.0': { uri: 'a.png', mimeType: 'image/png' } }), /has a URI/);
  });

  it('rejects an unsupported image mime type', () => {
    rejects(glb({ 'images.0.mimeType': 'image/ktx2' }), /mimeType/);
  });

  it('rejects image/jpeg, naming the profile (PNG and WebP only, as the asset gate says)', () => {
    rejects(glb({ 'images.0.mimeType': 'image/jpeg' }), /images\[0\]\.mimeType image\/jpeg is not image\/png or image\/webp; the profile allows PNG and WebP textures only/);
    expect(parseGlb(glb({ 'images.0.mimeType': 'image/webp' })).images[0].mimeType).toBe('image/webp');
  });

  it('rejects a material texture index out of range', () => {
    rejects(glb({ 'materials.0.pbrMetallicRoughness.baseColorTexture.index': 4 }), /only 1 exist/);
  });

  it('rejects a non-integer count', () => {
    rejects(glb({ 'accessors.0.count': 1.5 }), /must be an integer/);
  });
});

// ---- raw-text and container helpers for the hostile-input tests ----------------

/** The base file whose JSON text has `from` replaced by `to` (for values JSON.stringify cannot write). */
function rawGlb(from: string, to: string): Uint8Array {
  const text = JSON.stringify(baseJson());
  if (!text.includes(from)) throw new Error(`fixture does not contain ${from}`);
  return glbText(text.replace(from, to), baseBin());
}

function withChunk(b: Uint8Array, type: number, payload: Uint8Array): Uint8Array {
  const extra = chunk(type, payload);
  const out = new Uint8Array(b.length + extra.length);
  out.set(b);
  out.set(extra, b.length);
  new DataView(out.buffer).setUint32(8, out.length, true);
  return out;
}

/** A model of `n` nodes in a chain, built directly (the parser's depth limit would refuse it). */
function chainModel(n: number, reversed: boolean): GlbModel {
  const identity = Float32Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1);
  const nodes = Array.from({ length: n }, (_, i) => {
    const parent = reversed ? (i + 1 < n ? i + 1 : -1) : i - 1;
    const child = reversed ? i - 1 : i + 1;
    return { name: `n${i}`, local: identity, children: child >= 0 && child < n ? [child] : [], parent, mesh: i === 0 ? 0 : null };
  });
  const order = reversed ? Array.from({ length: n }, (_, i) => n - 1 - i) : Array.from({ length: n }, (_, i) => i);
  const tri = { positions: Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0), normals: null, tangents: null, uv0: null, indices: Uint32Array.of(0, 1, 2), material: null };
  return { nodes, roots: [order[0]], order, meshes: [{ name: 'm', primitives: [tri] }], materials: [], textures: [], images: [] };
}

describe('parseGlb: linear hierarchy validation and profile limits (B1)', () => {
  const chain = (n: number, reversed = false): Uint8Array => {
    const nodes = Array.from({ length: n }, (_, i) => {
      const child = reversed ? i - 1 : i + 1;
      return child >= 0 && child < n ? { children: [child] } : {};
    });
    return glbBytes({ asset: { version: '2.0' }, nodes }, null);
  };

  it('refuses a 100,000-node chain at the node limit, before walking it', () => {
    rejects(chain(100_000), /glTF\.nodes has 100000 entries; the profile allows at most 2048/);
  });

  it('accepts a chain exactly as deep as the limit and refuses one level more', () => {
    const ok = parseGlb(chain(GLB_LIMITS.hierarchyDepth));
    expect(ok.nodes).toHaveLength(GLB_LIMITS.hierarchyDepth);
    expect(ok.order).toHaveLength(GLB_LIMITS.hierarchyDepth);
    rejects(chain(GLB_LIMITS.hierarchyDepth + 1), /deeper than 32 levels/);
    rejects(chain(GLB_LIMITS.hierarchyDepth + 1, true), /deeper than 32 levels/);
  });

  it('accepts a reversed chain within the limit, with parents before children in `order`', () => {
    const m = parseGlb(chain(10, true));
    expect(m.roots).toEqual([9]);
    expect(m.order).toEqual([9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  });

  it('accepts as many nodes as the limit allows and refuses one more', () => {
    const flat = (n: number) => glbBytes({ asset: { version: '2.0' }, nodes: Array.from({ length: n }, () => ({})) }, null);
    expect(parseGlb(flat(GLB_LIMITS.nodes)).nodes).toHaveLength(GLB_LIMITS.nodes);
    rejects(flat(GLB_LIMITS.nodes + 1), /nodes has 2049 entries/);
  });

  it.each([
    ['meshes', GLB_LIMITS.meshes],
    ['accessors', GLB_LIMITS.accessors],
    ['bufferViews', GLB_LIMITS.bufferViews],
    ['materials', GLB_LIMITS.materials],
    ['textures', GLB_LIMITS.textures],
    ['images', GLB_LIMITS.images],
  ])('refuses more than the limit of %s before reading any', (key, max) => {
    const bytes = glb({ [key]: Array.from({ length: max + 1 }, () => ({})) });
    rejects(bytes, new RegExp(`glTF\\.${key} has ${max + 1} entries; the profile allows at most ${max}`));
  });

  it('refuses more primitives than the limit over all meshes', () => {
    const prim = { attributes: { POSITION: 0 }, indices: 4 };
    const meshes = [
      { primitives: Array.from({ length: GLB_LIMITS.primitives }, () => prim) },
      { primitives: [prim] },
    ];
    rejects(glb({ meshes }), /meshes\[1\]\.primitives has 1 entries; the profile allows at most 0/);
  });

  it('refuses more chunks than the limit', () => {
    let b = glb();
    for (let i = 0; i < GLB_LIMITS.chunks; i++) b = withChunk(b, 0x12345678, new Uint8Array(0));
    rejects(b, /more than 16 chunks/);
  });

  it('refuses a children list longer than the node limit before looping over it', () => {
    rejects(glb({ 'nodes.0.children': Array.from({ length: GLB_LIMITS.nodes + 1 }, () => 1) }), /nodes\[0\]\.children has 2049 entries/);
  });

  it('refuses a file that decodes more numbers than the limit', () => {
    // nine distinct accessors, each decoding 1,000,000 numbers from one 4 MB view
    const verts = 333_333;
    const bin = new Uint8Array(verts * 12);
    const accessors = Array.from({ length: 9 }, () => ({ bufferView: 0, componentType: 5126, count: verts, type: 'VEC3' }));
    const primitives = accessors.map((_, i) => ({ attributes: { POSITION: i } }));
    const json = {
      asset: { version: '2.0' },
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives }],
      buffers: [{ byteLength: bin.length }],
      bufferViews: [{ buffer: 0, byteLength: bin.length }],
      accessors,
    };
    rejects(glbBytes(json, bin), /decodes more than 8000000 numbers/);
  });
});

describe('parseGlb: shared accessors and unused meshes (m1)', () => {
  it('decodes an accessor once however many primitives name it', () => {
    const verts = 9_999; // 20 primitives draw 66,660 triangles, inside the instanced-triangle limit
    const bin = new Uint8Array(verts * 12);
    const prims = Array.from({ length: 20 }, () => ({ attributes: { POSITION: 0 } }));
    const json = {
      asset: { version: '2.0' },
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: prims }],
      buffers: [{ byteLength: bin.length }],
      bufferViews: [{ buffer: 0, byteLength: bin.length }],
      accessors: [{ bufferView: 0, componentType: 5126, count: verts, type: 'VEC3' }],
    };
    const m = parseGlb(glbBytes(json, bin));
    expect(m.meshes[0].primitives[0].positions).toBe(m.meshes[0].primitives[19].positions);
    expect(modelTriangles(m)).toBe(20 * (verts / 3));
    expect(m.meshes[0].primitives.every((p) => p.positions === m.meshes[0].primitives[0].positions)).toBe(true);
  });

  it('refuses a mesh that no node uses, so the triangle count covers the whole file', () => {
    const meshes = [(baseJson().meshes as Json[])[0], { primitives: [{ attributes: { POSITION: 0 }, indices: 4 }] }];
    rejects(glb({ meshes }), /meshes\[1\] is not used by any node/);
  });

  it('counts a mesh once per node that uses it', () => {
    const m = parseGlb(glb({ 'nodes.2': { name: 'twin', mesh: 0 } }));
    expect(modelTriangles(m)).toBe(4);
  });
});

describe('model helpers do not recurse (M2)', () => {
  it.each([false, true])('worldMatrices, modelBounds and modelTriangles handle a 100,000-node chain (reversed: %s)', (reversed) => {
    const model = chainModel(100_000, reversed);
    const world = worldMatrices(model);
    expect(world).toHaveLength(100_000);
    // every node translates x by 1, so the leaf sits 99,999 further along than the root
    const leaf = reversed ? 0 : 99_999;
    expect(world[leaf][12]).toBe(100_000);
    expect(modelTriangles(model)).toBe(1);
    expect(modelBounds(model)).not.toBeNull();
  });
});

describe('error messages never throw on, or echo, hostile values (M1, m2)', () => {
  const bomb = { toString: 1 };

  it.each([
    ['accessor type', { 'accessors.0.type': bomb }, /must be VEC3, found an object/],
    ['asset.version', { 'asset.version': bomb }, /asset\.version is an object/],
    ['alphaMode', { materials: [{ alphaMode: bomb }] }, /alphaMode an object is not/],
    ['image mimeType', { 'images.0.mimeType': bomb }, /mimeType an object is not/],
    ['extensionsRequired entry', { extensionsRequired: [bomb] }, /extensionsRequired lists an object/],
    ['extensionsRequired array entry', { extensionsRequired: [[[1]]] }, /extensionsRequired lists an array/],
  ])('reports a %s that is an object as a GlbError', (_name, edits, message) => {
    rejects(glb(edits), message);
  });

  it('reports a deeply nested value without overflowing the stack', () => {
    const nested = '['.repeat(50_000) + ']'.repeat(50_000);
    const text = JSON.stringify(baseJson()).replace('"VEC2"', nested);
    rejects(glbText(text, baseBin()), /must be VEC2, found an array|not valid JSON/);
    rejects(glbText('['.repeat(500_000) + ']'.repeat(500_000), null), /not valid JSON|must be an object/);
  });

  it('reports invalid UTF-8 in the JSON chunk as a GlbError', () => {
    const b = glb();
    b[22] = 0xff;
    rejects(b, /not valid JSON/);
  });

  it('truncates an echoed value to a short fixed length', () => {
    let caught: Error | undefined;
    try {
      parseGlb(glb({ 'accessors.0.type': 'B'.repeat(5_000_000) }));
    } catch (e) {
      caught = e as Error;
    }
    expect(caught).toBeInstanceOf(GlbError);
    expect(caught!.message.length).toBeLessThan(200);
    expect(caught!.message).toContain('B'.repeat(40) + '...');
  });
});

describe('bounds and validation checks that each need a test (M3)', () => {
  it('rejects a negative integer where one is not allowed (accessor byteOffset before its view)', () => {
    rejects(glb({ 'accessors.1.byteOffset': -4 }), /byteOffset must be an integer >= 0/);
  });
  it('rejects an accessor bufferView index out of range', () => {
    rejects(glb({ 'accessors.0.bufferView': 9 }), /bufferView is 9 but only 6 exist/);
  });
  it('rejects an image bufferView index out of range', () => {
    rejects(glb({ 'images.0.bufferView': 9 }), /images\[0\]\.bufferView is 9 but only 6 exist/);
  });
  it('rejects a texture source index out of range', () => {
    rejects(glb({ 'textures.0.source': 3 }), /textures\[0\]\.source is 3 but only 1 exist/);
  });
  it('rejects a primitive material index out of range', () => {
    rejects(glb({ 'meshes.0.primitives.0.material': 3 }), /\.material is 3 but only 1 exist/);
  });
  it('rejects a node mesh index out of range', () => {
    rejects(glb({ 'nodes.1.mesh': 4 }), /nodes\[1\]\.mesh is 4 but only 1 exist/);
  });
  it('rejects a scene root index out of range', () => {
    rejects(glb({ 'scenes.0.nodes': [9] }), /scenes\[0\]\.nodes\[0\] is 9 but only 3 exist/);
  });
  it('rejects a scene index out of range', () => {
    rejects(glb({ scene: 4 }), /scene is 4 but only 1 exist/);
  });
  it('rejects a scene root that has a parent', () => {
    rejects(glb({ 'scenes.0.nodes': [1] }), /lists nodes\[1\], which has a parent/);
  });
  it('rejects a parent cycle that no scene root reaches', () => {
    const bytes = glb({ nodes: [{ name: 'r' }, { children: [2] }, { children: [1] }], 'scenes.0.nodes': [0] });
    rejects(bytes, /2 nodes are not reachable from the scene roots/);
  });
  it('rejects a node the scene does not reach', () => {
    rejects(glb({ 'nodes.0.children': [1] }), /1 nodes are not reachable/);
  });
  it('rejects a scene that lists a root twice', () => {
    rejects(glb({ 'scenes.0.nodes': [0, 0] }), /nodes\[0\] is reached twice/);
  });
  it('rejects a bufferView stride smaller than one element', () => {
    rejects(glb({ 'bufferViews.0.byteStride': 8 }), /smaller than one element \(12\)/);
  });
  it.each([2, 6, 256])('rejects a bufferView stride of %i', (stride) => {
    rejects(glb({ 'bufferViews.1.byteStride': stride }), stride < 4 ? /byteStride must be an integer >= 4/ : /multiple of 4 between 4 and 252/);
  });
  it('rejects an accessor that is not aligned to its component size', () => {
    rejects(glb({ 'accessors.1.count': 3, 'accessors.1.byteOffset': 2 }), /not aligned to its 4-byte components/);
  });
  it('rejects a bufferView that names a buffer other than 0', () => {
    rejects(glb({ 'bufferViews.0.buffer': 1 }), /bufferViews\[0\]\.buffer must be 0/);
  });
  it('rejects a second JSON chunk', () => {
    rejects(withChunk(glb(), 0x4e4f534a, new Uint8Array(4).fill(0x20)), /more than one JSON chunk/);
  });
  it('rejects a file with no chunks at all', () => {
    const b = glb().slice(0, 12);
    new DataView(b.buffer).setUint32(8, 12, true);
    rejects(b, /no JSON chunk/);
  });
  it('rejects morph targets', () => {
    rejects(glb({ 'meshes.0.primitives.0.targets': [{ POSITION: 0 }] }), /morph targets/);
  });
  it('rejects a non-indexed primitive whose vertex count is not a multiple of 3', () => {
    rejects(glb({ 'meshes.0.primitives.0': { attributes: { POSITION: 0 } } }), /non-indexed with 4 vertices/);
  });
  it('rejects a zero-length rotation quaternion', () => {
    rejects(glb({ 'nodes.1.rotation': [0, 0, 0, 0] }), /quaternion has zero length/);
  });
  it('rejects null where an object is required', () => {
    rejects(glb({ 'accessors.0': null }), /accessors\[0\] must be an object/);
    rejects(glb({ asset: null }), /asset must be an object/);
  });
  it('rejects a string or an infinite number where a number is required', () => {
    rejects(glb({ 'nodes.0.translation': ['a', 0, 0] }), /translation\[0\] must be a finite number/);
    rejects(rawGlb('"translation":[0,1,0]', '"translation":[1e999,1,0]'), /translation\[0\] must be a finite number/);
  });
  it('rejects an array where an integer is required', () => {
    rejects(glb({ 'accessors.0.count': [4] }), /count must be an integer/);
  });
});

describe('numbers outside the 32-bit float range (m5)', () => {
  it('rejects a translation, scale, matrix or factor that does not fit a float', () => {
    rejects(glb({ 'nodes.0.translation': [1e39, 0, 0] }), /outside the 32-bit float range/);
    rejects(glb({ 'nodes.0.scale': [1e308, 1, 1] }), /outside the 32-bit float range/);
    rejects(glb({ 'nodes.2.matrix': [1e39, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] }), /outside the 32-bit float range/);
    rejects(glb({ 'materials.0.pbrMetallicRoughness.roughnessFactor': 1e39 }), /outside the 32-bit float range/);
  });

  it('rejects transforms that are finite alone but overflow when composed', () => {
    const big = 3e38;
    rejects(
      glb({ 'nodes.0.translation': [big, 0, 0], 'nodes.1.translation': [big, 0, 0] }),
      /nodes\[1\] has a non-finite world transform/,
    );
  });

  it('accepts the largest float', () => {
    const edge = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 3.4028234663852886e38, 0, 0, 1];
    expect(parseGlb(glb({ 'nodes.2.matrix': edge })).nodes[2].local[12]).toBe(3.4028234663852886e38);
  });
});

// ---- WP-048-R2: memory and work bounds, boundary checks, decoded values --------

/** One position accessor of `vertices` zeroed vertices, on one bufferView; the rest of the JSON is up to the caller. */
function bigPositions(vertices: number): { bin: Uint8Array; json: Json } {
  const bin = new Uint8Array(vertices * 12);
  return {
    bin,
    json: {
      asset: { version: '2.0' },
      buffers: [{ byteLength: bin.length }],
      bufferViews: [{ buffer: 0, byteLength: bin.length }],
      accessors: [{ bufferView: 0, componentType: 5126, count: vertices, type: 'VEC3' }],
    },
  };
}

/** Bytes of typed-array storage the model keeps alive (each shared buffer counted once). */
function retainedBytes(m: GlbModel): number {
  const buffers = new Set<ArrayBufferLike>();
  for (const mesh of m.meshes) {
    for (const p of mesh.primitives) {
      for (const a of [p.positions, p.normals, p.tangents, p.uv0, p.indices]) if (a) buffers.add(a.buffer);
    }
  }
  for (const n of m.nodes) buffers.add(n.local.buffer);
  return [...buffers].reduce((sum, b) => sum + b.byteLength, 0);
}

describe('memory is bounded inside the limits (finding 1)', () => {
  it('shares one generated index array between non-indexed primitives of one length', () => {
    const verts = 9_999; // 20 x 3,333 triangles stay under GLB_LIMITS.instancedTriangles
    const { bin, json } = bigPositions(verts);
    json.nodes = [{ mesh: 0 }];
    json.meshes = [{ primitives: Array.from({ length: 20 }, () => ({ attributes: { POSITION: 0 } })) }];
    const m = parseGlb(glbBytes(json, bin));
    const prims = m.meshes[0].primitives;
    expect(prims.every((p) => p.indices === prims[0].indices)).toBe(true);
    expect(prims[0].indices.length).toBe(verts);
    expect(prims[0].indices[verts - 1]).toBe(verts - 1);
    // the typed arrays kept alive: one position array and ONE index array (20 would be 8 MB), plus the node matrix
    expect(retainedBytes(m)).toBe(verts * 12 + verts * 4 + 64);
  });

  it('gives primitives of different lengths their own ramps, each 0..n-1', () => {
    const { bin, json } = bigPositions(12);
    (json.accessors as Json[]).push({ bufferView: 0, componentType: 5126, count: 6, type: 'VEC3' });
    json.nodes = [{ mesh: 0 }];
    json.meshes = [{ primitives: [{ attributes: { POSITION: 0 } }, { attributes: { POSITION: 1 } }, { attributes: { POSITION: 0 } }] }];
    const [a, b, c] = parseGlb(glbBytes(json, bin)).meshes[0].primitives.map((p) => p.indices);
    expect(Array.from(a)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(Array.from(b)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(c).toBe(a);
  });

  it('refuses the 2,048-primitive by 99,999-vertex file that used to retain 781 MB', () => {
    const { bin, json } = bigPositions(99_999);
    json.nodes = [{ mesh: 0 }];
    json.meshes = [{ primitives: Array.from({ length: GLB_LIMITS.primitives }, () => ({ attributes: { POSITION: 0 } })) }];
    const bytes = glbBytes(json, bin);
    expect(bytes.length).toBeLessThan(1_500_000);
    rejects(bytes, /the nodes draw 204797952 vertices in all .*allows at most 2048000/);
  });

  it('charges each generated index array to the decode budget', () => {
    // twelve accessors of distinct lengths, 2,040,210 vertices in all: 6,120,630 position numbers fit the
    // 8,000,000 budget, the 2,040,210 ramp indices on top of them do not
    const counts = Array.from({ length: 12 }, (_, i) => 170_001 + 3 * i);
    const bin = new Uint8Array(Math.max(...counts) * 12);
    const json = {
      asset: { version: '2.0' },
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: counts.map((_, i) => ({ attributes: { POSITION: i } })) }],
      buffers: [{ byteLength: bin.length }],
      bufferViews: [{ buffer: 0, byteLength: bin.length }],
      accessors: counts.map((count) => ({ bufferView: 0, componentType: 5126, count, type: 'VEC3' })),
    };
    rejects(glbBytes(json, bin), /meshes\[0\]\.primitives\[11\]\.POSITION: the file decodes more than 8000000 numbers/);
    expect(counts.reduce((a, b) => a + b, 0) * 3).toBeLessThan(GLB_LIMITS.decodedValues);
  });
});

describe('helper work is bounded by instancedVertices (finding 2)', () => {
  /** `nodes` nodes drawing one mesh of `prims` primitives that share one `verts`-vertex accessor and one 3-index accessor. */
  function instancedFile(nodes: number, prims: number, verts: number): Uint8Array {
    const bin = new Uint8Array(verts * 12 + 12);
    const json = {
      asset: { version: '2.0' },
      nodes: Array.from({ length: nodes }, () => ({ mesh: 0 })),
      meshes: [{ primitives: Array.from({ length: prims }, () => ({ attributes: { POSITION: 0 }, indices: 1 })) }],
      buffers: [{ byteLength: bin.length }],
      bufferViews: [{ buffer: 0, byteLength: verts * 12 }, { buffer: 0, byteOffset: verts * 12, byteLength: 12 }],
      accessors: [
        { bufferView: 0, componentType: 5126, count: verts, type: 'VEC3' },
        { bufferView: 1, componentType: 5125, count: 3, type: 'SCALAR' },
      ],
    };
    return glbBytes(json, bin);
  }

  it('refuses the 2,048-node by 2,048-primitive file whose modelBounds took 14.6 s', () => {
    rejects(instancedFile(GLB_LIMITS.nodes, GLB_LIMITS.primitives, 300), /the nodes draw 1258291200 vertices in all/);
  });

  it('accepts exactly the limit and refuses one vertex per node more', () => {
    const atLimit = parseGlb(instancedFile(2048, 1, 1000));
    expect(instancedVertices(atLimit)).toBe(2048 * 1000);
    expect(instancedVertices(atLimit)).toBe(GLB_LIMITS.instancedVertices);
    rejects(instancedFile(2048, 1, 1001), /the nodes draw 2050048 vertices in all .*at most 2048000/);
  });

  it('counts a mesh once per node that draws it, over all of its primitives', () => {
    const m = parseGlb(instancedFile(7, 5, 30));
    expect(instancedVertices(m)).toBe(7 * 5 * 30);
    expect(instancedVertices({ ...m, nodes: m.nodes.map((n, i) => (i === 0 ? n : { ...n, mesh: null })) })).toBe(5 * 30);
  });

  it('modelBounds reads each instanced vertex once: its work is 3 x instancedVertices, not nodes x primitives x vertices', () => {
    const m = parseGlb(instancedFile(64, 64, 30));
    let reads = 0;
    const counted = new Proxy(m.meshes[0].primitives[0].positions, {
      get(target, key) {
        if (typeof key === 'string' && key.charCodeAt(0) <= 57) reads += 1;
        return Reflect.get(target, key);
      },
    });
    for (const p of m.meshes[0].primitives) p.positions = counted;
    expect(modelBounds(m)).not.toBeNull();
    expect(instancedVertices(m)).toBe(64 * 64 * 30);
    expect(reads).toBe(3 * instancedVertices(m));
    expect(reads).toBeLessThanOrEqual(3 * GLB_LIMITS.instancedVertices);
  });
});

describe('bounds that overflow a float are refused, not returned (finding 8)', () => {
  const scaled = (y: number): Uint8Array =>
    glb({ nodes: [{ name: 'a', mesh: 0, scale: [1, y, 1] }], 'scenes.0.nodes': [0] });
  const F32_MAX = 3.4028234663852886e38;

  it('refuses a model whose vertices leave the float range under finite transforms', () => {
    rejects(scaled(3e38), /the model bounds are outside the 32-bit float range/); // the quad reaches y = 2, so 6e38
  });

  it('modelBounds itself refuses, on a model built without the parser', () => {
    const m = parseGlb(glb({ nodes: [{ name: 'a', mesh: 0 }], 'scenes.0.nodes': [0] }));
    expect(modelBounds(m)!.max[1]).toBe(2);
    m.nodes[0].local[5] = 3e38; // the quad reaches y = 2: 6e38 does not fit
    expect(() => modelBounds(m)).toThrow(GlbError);
    expect(() => modelBounds(m)).toThrow(/outside the 32-bit float range/);
  });

  it('accepts a bound that is exactly the largest float, refuses the next one up', () => {
    const half = F32_MAX / 2; // a float; the quad reaches y = 2
    expect(modelBounds(parseGlb(scaled(half)))!.max[1]).toBe(F32_MAX);
    expect(() => parseGlb(scaled(half + 2 ** 103))).toThrow(/model bounds/);
  });

  it('refuses a negative overflow too', () => {
    rejects(scaled(-3e38), /the model bounds are outside the 32-bit float range/);
  });
});

describe('worldMatrices returns arrays the caller owns (finding 8)', () => {
  it('never hands back a node matrix: mutating the result leaves the model alone', () => {
    const m = parseGlb(glb());
    const before = Array.from(m.nodes[0].local);
    const world = worldMatrices(m);
    expect(world[0]).not.toBe(m.nodes[0].local);
    world[0][12] = 99;
    world[0][0] = -5;
    expect(Array.from(m.nodes[0].local)).toEqual(before);
    expect(worldMatrices(m)[0][12]).toBe(0);
    expect(worldMatrices(m)[1][13]).toBe(3);
    expect(worldMatrices(m)[0]).not.toBe(worldMatrices(m)[0]);
  });
});

describe('index bufferViews carry no byteStride (finding 8)', () => {
  it('refuses a byteStride on the view an index accessor reads', () => {
    rejects(glb({ 'bufferViews.4.byteStride': 4 }), /accessors\[4\]\): a bufferView holding indices must not have a byteStride/);
  });

  it('still allows a stride on attribute views', () => {
    expect(() => parseGlb(glb())).not.toThrow(); // POSITION view has stride 16
  });
});

describe('error text never carries control characters (finding 7)', () => {
  it('escapes C0, DEL, C1 and the line separators, leaves other text alone', () => {
    expect(escapeControl('a\nb\u0000c\u001b[31m')).toBe('a\\u000ab\\u0000c\\u001b[31m');
    expect(escapeControl('\u007f\u0085\u009f  ')).toBe('\\u007f\\u0085\\u009f\\u2028\\u2029');
    expect(escapeControl('tank-1 é \u{1F600}')).toBe('tank-1 é \u{1F600}');
    expect(escapeControl(' ~ ')).toBe(' ~ ');
  });

  it('escapes a file value echoed in a parser error, short or truncated', () => {
    for (const hostile of ['A\nB\u001b[2J', `\n${'B'.repeat(100)}`]) {
      let caught: Error | undefined;
      try {
        parseGlb(glb({ 'accessors.0.type': hostile }));
      } catch (e) {
        caught = e as Error;
      }
      expect(caught).toBeInstanceOf(GlbError);
      expect(Array.from(caught!.message).filter((c) => c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f)).toEqual([]);
      expect(caught!.message).toContain('\\u000a');
    }
  });
});

describe('index checks sit exactly on their boundaries (P1)', () => {
  it.each([
    ['accessor index', { 'meshes.0.primitives.0.indices': 5 }, /is 5 but only 5 exist/],
    ['material index', { 'meshes.0.primitives.0.material': 1 }, /is 1 but only 1 exist/],
    ['node mesh', { 'nodes.1.mesh': 1 }, /nodes\[1\]\.mesh is 1 but only 1 exist/],
    ['node child', { 'nodes.0.children': [1, 3] }, /children\[1\] is 3 but only 3 exist/],
    ['scene root', { 'scenes.0.nodes': [3] }, /scenes\[0\]\.nodes\[0\] is 3 but only 3 exist/],
    ['scene', { scene: 1 }, /scene is 1 but only 1 exist/],
    ['accessor bufferView', { 'accessors.0.bufferView': 6 }, /bufferView is 6 but only 6 exist/],
    ['image bufferView', { 'images.0.bufferView': 6 }, /images\[0\]\.bufferView is 6 but only 6 exist/],
    ['texture source', { 'textures.0.source': 1 }, /textures\[0\]\.source is 1 but only 1 exist/],
    ['texture index', { 'materials.0.pbrMetallicRoughness.baseColorTexture.index': 1 }, /\.index is 1 but only 1 exist/],
  ])('refuses a %s equal to the count', (_name, edits, message) => {
    rejects(glb(edits), message);
  });

  it('accepts the last valid value of each', () => {
    const m = parseGlb(glb({ 'meshes.0.primitives.0.indices': 4, 'meshes.0.primitives.0.material': 0, 'nodes.1.mesh': 0, scene: 0, 'textures.0.source': 0 }));
    expect(m.meshes[0].primitives[0].material).toBe(0);
  });
});

/** One vertex (POSITION plus `extra`) and a primitive for each count in `indexCounts`, every one reading a zero-filled uint8 view. */
function decodeBudgetFile(extra: 'NORMAL' | 'TEXCOORD_0', indexCounts: number[]): Uint8Array {
  const indexBytes = Math.max(...indexCounts);
  const bin = new Uint8Array(32 + indexBytes);
  const json = {
    asset: { version: '2.0' },
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: indexCounts.map((_, i) => ({ attributes: { POSITION: 0, [extra]: 1 }, indices: 2 + i })) }],
    buffers: [{ byteLength: bin.length }],
    bufferViews: [{ buffer: 0, byteLength: 12 }, { buffer: 0, byteOffset: 12, byteLength: 12 }, { buffer: 0, byteOffset: 32, byteLength: indexBytes }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 1, type: 'VEC3' },
      extra === 'NORMAL' ? { bufferView: 1, componentType: 5126, count: 1, type: 'VEC3' } : { bufferView: 1, componentType: 5126, count: 1, type: 'VEC2' },
      ...indexCounts.map((count) => ({ bufferView: 2, componentType: 5121, count, type: 'SCALAR' })),
    ],
  };
  return glbBytes(json, bin);
}

/**
 * Decodes 12 x 666,666 + 3 + 3 + 2 numbers (`extra` TEXCOORD_0) or one more (NORMAL) from one zero-filled view,
 * with only two triangles: the decode budget is reachable under the triangle cap through floats, not indices.
 */
function floatBudgetFile(extra: 'NORMAL' | 'TEXCOORD_0'): Uint8Array {
  const v = 666_666;
  const bin = new Uint8Array(v * 16);
  const json = {
    asset: { version: '2.0' },
    nodes: [{ mesh: 0 }],
    meshes: [{
      primitives: [
        { attributes: { POSITION: 0, NORMAL: 1, TANGENT: 2, TEXCOORD_0: 3 }, indices: 4 },
        { attributes: { POSITION: 5, [extra]: 6 }, indices: 4 },
      ],
    }],
    buffers: [{ byteLength: bin.length }],
    bufferViews: [{ buffer: 0, byteLength: bin.length }, { buffer: 0, byteLength: 3 }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: v, type: 'VEC3' },
      { bufferView: 0, componentType: 5126, count: v, type: 'VEC3' },
      { bufferView: 0, componentType: 5126, count: v, type: 'VEC4' },
      { bufferView: 0, componentType: 5126, count: v, type: 'VEC2' },
      { bufferView: 1, componentType: 5121, count: 3, type: 'SCALAR' },
      { bufferView: 0, componentType: 5126, count: 1, type: 'VEC3' },
      { bufferView: 0, componentType: 5126, count: 1, type: extra === 'NORMAL' ? 'VEC3' : 'VEC2' },
    ],
  };
  return glbBytes(json, bin);
}

describe('the decode budget is exact (P2, P8, P9)', () => {
  const counts = [...Array.from({ length: 8 }, () => 999_999), 3]; // 7,999,995 index numbers in nine distinct accessors

  it('accepts a file that decodes exactly 8,000,000 numbers, and refuses one number more', () => {
    // 12 x 666,666 vertex numbers + 3 index numbers + (3 position + 2 uv) of a one-vertex primitive; two triangles in all
    const m = parseGlb(floatBudgetFile('TEXCOORD_0'));
    expect(m.meshes[0].primitives).toHaveLength(2);
    expect(12 * 666_666 + 3 + 3 + 2).toBe(GLB_LIMITS.decodedValues);
    expect(modelTriangles(m)).toBe(2);
    rejects(floatBudgetFile('NORMAL'), /the file decodes more than 8000000 numbers/);
  });

  it('refuses a file that decodes 8,000,001', () => {
    expect(3 + 3 + counts.reduce((a, b) => a + b, 0)).toBe(GLB_LIMITS.decodedValues + 1);
    rejects(decodeBudgetFile('NORMAL', counts), /the file decodes more than 8000000 numbers/);
  });

  it('charges an index accessor its full length, not one', () => {
    // eleven accessors of about a million indices: far over the budget
    rejects(decodeBudgetFile('NORMAL', [...counts, 999_999, 999_999]), /decodes more than 8000000 numbers/);
  });
});

describe('unused meshes, scenes, equal-length index accessors (P3, P4, P14)', () => {
  it('refuses an unused mesh 0 as well as an unused later mesh', () => {
    const second = { primitives: [{ attributes: { POSITION: 0 }, indices: 4 }] };
    const meshes = [(baseJson().meshes as Json[])[0], second];
    rejects(glb({ meshes, 'nodes.1.mesh': 1 }), /meshes\[0\] is not used by any node/);
    rejects(glb({ meshes }), /meshes\[1\] is not used by any node/);
    expect(parseGlb(glb({ meshes, 'nodes.2': { mesh: 1 } })).meshes).toHaveLength(2);
  });

  it('decodes two index accessors of the same length separately', () => {
    const bin = new Uint8Array(244);
    bin.set(baseBin());
    [0, 2, 1, 0, 3, 2].forEach((v, i) => new DataView(bin.buffer).setUint16(232 + i * 2, v, true));
    const m = parseGlb(glb({
      'buffers.0.byteLength': 244,
      'bufferViews.6': { buffer: 0, byteOffset: 232, byteLength: 12 },
      'accessors.5': { bufferView: 6, componentType: 5123, count: 6, type: 'SCALAR' },
      'meshes.0.primitives.1': { attributes: { POSITION: 0 }, indices: 5 },
    }, bin));
    expect(Array.from(m.meshes[0].primitives[0].indices)).toEqual([0, 1, 2, 0, 2, 3]);
    expect(Array.from(m.meshes[0].primitives[1].indices)).toEqual([0, 2, 1, 0, 3, 2]);
  });

  it('reads the scene the file names, not the first', () => {
    const nodes = [{ name: 'a', mesh: 0 }, { name: 'b' }];
    const scenes = [{ nodes: [0] }, { nodes: [0, 1] }];
    expect(parseGlb(glb({ nodes, scenes, scene: 1 })).roots).toEqual([0, 1]);
    rejects(glb({ nodes, scenes, scene: 0 }), /1 nodes are not reachable/);
  });

  it('uses scene 0 when the file names none', () => {
    const nodes = [{ name: 'a', mesh: 0 }, { name: 'b' }];
    expect(parseGlb(glb({ nodes, scenes: [{ nodes: [0, 1] }, { nodes: [0] }], scene: undefined })).roots).toEqual([0, 1]);
  });
});

describe('index widths read every byte (P5)', () => {
  it.each([
    ['UNSIGNED_BYTE', 5121, 1, 256, [0, 255, 128]],
    ['UNSIGNED_SHORT', 5123, 2, 65_536, [0, 65_535, 256]],
    ['UNSIGNED_INT', 5125, 4, 70_000, [0, 65_536, 69_999]],
  ])('reads a %s index at the top of its range', (_name, componentType, size, vertices, values) => {
    const { bin: positions, json } = bigPositions(vertices);
    const bin = new Uint8Array(positions.length + 16);
    const dv = new DataView(bin.buffer);
    values.forEach((v, i) => {
      if (size === 1) dv.setUint8(positions.length + i, v);
      else if (size === 2) dv.setUint16(positions.length + i * 2, v, true);
      else dv.setUint32(positions.length + i * 4, v, true);
    });
    json.nodes = [{ mesh: 0 }];
    json.meshes = [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }];
    json.buffers = [{ byteLength: bin.length }];
    (json.bufferViews as Json[]).push({ buffer: 0, byteOffset: positions.length, byteLength: 3 * size });
    (json.accessors as Json[]).push({ bufferView: 1, componentType, count: 3, type: 'SCALAR' });
    expect(Array.from(parseGlb(glbBytes(json, bin)).meshes[0].primitives[0].indices)).toEqual(values);
  });
});

describe('transforms (P6, P7)', () => {
  const s = Math.SQRT1_2;
  const close = (actual: Float32Array, expected: number[]): void => {
    expect(actual).toHaveLength(16);
    expected.forEach((v, i) => expect(actual[i], `element ${i}`).toBeCloseTo(v, 5));
  };

  it('applies each scale to its own column: a quarter turn about Z with scale (2,3,4)', () => {
    // columns: R's x axis (0,1,0) * 2, y axis (-1,0,0) * 3, z axis (0,0,1) * 4
    close(composeTrs([5, 6, 7], [0, 0, s, s], [2, 3, 4]), [0, 2, 0, 0, -3, 0, 0, 0, 0, 0, 4, 0, 5, 6, 7, 1]);
  });

  it('matches an independent rotation about a skew axis combined with non-uniform scale', () => {
    const axis = [1 / 3, 2 / 3, 2 / 3];
    const theta = 0.7;
    const [kx, ky, kz] = axis;
    const c = Math.cos(theta), sn = Math.sin(theta), t = 1 - c;
    // Rodrigues rotation matrix, row-major R[row][col]
    const R = [
      [c + kx * kx * t, kx * ky * t - kz * sn, kx * kz * t + ky * sn],
      [ky * kx * t + kz * sn, c + ky * ky * t, ky * kz * t - kx * sn],
      [kz * kx * t - ky * sn, kz * ky * t + kx * sn, c + kz * kz * t],
    ];
    const scale = [2, 3, 4];
    const expected: number[] = [];
    for (let col = 0; col < 3; col++) expected.push(R[0][col] * scale[col], R[1][col] * scale[col], R[2][col] * scale[col], 0);
    expected.push(-1, 0.5, 9, 1);
    const q = [kx * Math.sin(theta / 2), ky * Math.sin(theta / 2), kz * Math.sin(theta / 2), Math.cos(theta / 2)];
    close(composeTrs([-1, 0.5, 9], q, scale), expected);
  });

  it('normalises the quaternion: a rotation of any length is the same rotation', () => {
    const unit = composeTrs([0, 0, 0], [0, 0, s, s], [1, 1, 1]);
    close(composeTrs([0, 0, 0], [0, 0, 2, 2], [1, 1, 1]), Array.from(unit));
    close(composeTrs([0, 0, 0], [0, 0, 1e-3, 1e-3], [1, 1, 1]), Array.from(unit));
    // and through a parsed file
    const m = parseGlb(glb({ 'nodes.1.rotation': [0, 2, 0, 2] }));
    expect(m.nodes[1].local[0]).toBeCloseTo(0, 6);
    expect(m.nodes[1].local[2]).toBeCloseTo(-1, 6);
  });
});

describe('container limits sit exactly on their boundaries (P10, P11)', () => {
  it('accepts exactly 16 chunks and refuses 17', () => {
    let b = glb();
    for (let i = 0; i < GLB_LIMITS.chunks - 2; i++) b = withChunk(b, 0x12345678, new Uint8Array(0));
    expect(() => parseGlb(b)).not.toThrow();
    expect(() => parseGlb(withChunk(b, 0x12345678, new Uint8Array(0)))).toThrow(/more than 16 chunks/);
  });

  it.each([4, 8, 12])('refuses a last chunk that claims %i bytes more than the file holds', (extra) => {
    const b = glb();
    const dv = new DataView(b.buffer);
    const binHeader = 12 + 8 + dv.getUint32(12, true);
    dv.setUint32(binHeader, dv.getUint32(binHeader, true) + extra, true);
    rejects(b, /chunk 1 length \d+ overruns the file/);
  });

  it('accepts a last chunk that ends exactly at the end of the file', () => {
    expect(() => parseGlb(glb())).not.toThrow();
  });
});

describe('attribute lengths and non-indexed vertex counts (P12, P13)', () => {
  it('refuses an attribute longer than POSITION as well as a shorter one', () => {
    rejects(glb({ 'accessors.1.count': 5, 'bufferViews.1.byteLength': 60 }), /NORMAL has 5 elements but POSITION has 4/);
    rejects(glb({ 'accessors.2.count': 5, 'bufferViews.2.byteLength': 40 }), /TEXCOORD_0 has 5 elements but POSITION has 4/);
    rejects(glb({ 'accessors.3.count': 3 }), /TANGENT has 3 elements but POSITION has 4/);
  });

  const nonIndexed = (n: number): Uint8Array =>
    glb({ 'meshes.0.primitives.0': { attributes: { POSITION: 0 } }, 'accessors.0.count': n, 'bufferViews.0.byteLength': 16 * n });

  it.each([3, 6, 9])('accepts %i vertices without indices', (n) => {
    expect(parseGlb(nonIndexed(n)).meshes[0].primitives[0].indices).toHaveLength(n);
  });

  it.each([1, 2, 4, 5, 7, 8])('refuses %i vertices without indices', (n) => {
    rejects(nonIndexed(n), new RegExp(`non-indexed with ${n} vertices, not a multiple of 3`));
  });
});

// ---- WP-048-R3: every bounds guard on its boundary, every limit as a literal --------------------

describe('bounds guards sit exactly on their boundaries (R3 item 1)', () => {
  it('accepts a bufferView ending exactly at the buffer end and refuses one that ends a byte past it', () => {
    // the image view is 224..232 of a 232-byte buffer
    expect(parseGlb(glb()).images[0].bytes).toHaveLength(8);
    rejects(glb({ 'bufferViews.5.byteOffset': 225 }), /bufferViews\[5\] \(offset 225, length 8\) lies outside the 232-byte buffer/);
  });

  it('accepts an accessor ending exactly at its bufferView end and refuses one that ends a byte past it', () => {
    // 12 UNSIGNED_BYTE indices fill the 12-byte index view; a 13th runs one byte past
    const edit = (count: number) => glb({ 'accessors.4.componentType': 5121, 'accessors.4.count': count });
    expect(Array.from(parseGlb(edit(12)).meshes[0].primitives[0].indices)).toEqual([0, 0, 1, 0, 2, 0, 0, 0, 2, 0, 3, 0]);
    rejects(edit(13), /range ends at byte 13 but its bufferView is 12 bytes/);
    // and through a byteOffset
    rejects(glb({ 'accessors.4.componentType': 5121, 'accessors.4.count': 9, 'accessors.4.byteOffset': 4 }), /range ends at byte 13 but its bufferView is 12 bytes/);
    expect(parseGlb(glb({ 'accessors.4.componentType': 5121, 'accessors.4.count': 9, 'accessors.4.byteOffset': 3 })).meshes[0].primitives[0].indices).toHaveLength(9);
  });

  it('refuses a buffer byteLength one to four more than the BIN chunk and accepts it equal', () => {
    expect(() => parseGlb(glb({ 'buffers.0.byteLength': 232 }))).not.toThrow();
    for (const extra of [1, 2, 3, 4]) rejects(glb({ 'buffers.0.byteLength': 232 + extra }), /buffers\[0\]\.byteLength 23\d overruns the BIN chunk \(232 bytes\)/);
  });

  it('refuses a zero-length bufferView (the specification requires byteLength >= 1)', () => {
    rejects(glb({ 'bufferViews.6': { buffer: 0, byteLength: 0 } }), /bufferViews\[6\]\.byteLength must be an integer >= 1/);
    expect(() => parseGlb(glb({ 'bufferViews.6': { buffer: 0, byteLength: 1 } }))).not.toThrow();
  });

  it('names a missing accessor bufferView, texture source and image bufferView', () => {
    rejects(glb({ 'accessors.0.bufferView': undefined }), /has no bufferView; accessors without data/);
    rejects(glb({ 'textures.0.source': undefined }), /textures\[0\] has no source image/);
    rejects(glb({ 'images.0.bufferView': undefined }), /images\[0\] has no bufferView/);
  });

  it('refuses an integer beyond 2^53 as not a safe integer, by name', () => {
    rejects(glb({ 'accessors.0.count': 2 ** 53 + 2 }), /\.count must be an integer >= 1/);
  });
});

describe('every GLB_LIMITS number is pinned (R3 item 2)', () => {
  it('holds exactly these values', () => {
    expect({ ...GLB_LIMITS }).toEqual({
      nodes: 2048,
      hierarchyDepth: 32,
      meshes: 512,
      primitives: 2048,
      accessors: 8192,
      bufferViews: 8192,
      materials: 256,
      textures: 64,
      images: 32,
      chunks: 16,
      decodedValues: 8_000_000,
      instancedVertices: 2_048_000,
      instancedTriangles: 100_000,
    });
  });

  it.each([
    ['meshes', 512],
    ['accessors', 8192],
    ['bufferViews', 8192],
    ['materials', 256],
    ['textures', 64],
    ['images', 32],
  ])('refuses more than %s=%i entries, by the literal number', (key, max) => {
    rejects(glb({ [key]: Array.from({ length: max + 1 }, () => ({})) }), new RegExp(`glTF\\.${key} has ${max + 1} entries; the profile allows at most ${max}`));
  });
});

describe('triangles drawn across instances are capped (R3 item 7)', () => {
  /** One vertex and one UNSIGNED_BYTE index accessor of `indexCount` zeros, shared by `prims` primitives of one mesh drawn by `nodes` nodes. */
  function instanced(indexCount: number, prims: number, nodes: number): Uint8Array {
    const bin = new Uint8Array(12 + indexCount);
    const json = {
      asset: { version: '2.0' },
      nodes: Array.from({ length: nodes }, () => ({ mesh: 0 })),
      meshes: [{ primitives: Array.from({ length: prims }, () => ({ attributes: { POSITION: 0 }, indices: 1 })) }],
      buffers: [{ byteLength: bin.length }],
      bufferViews: [{ buffer: 0, byteLength: 12 }, { buffer: 0, byteOffset: 12, byteLength: indexCount }],
      accessors: [
        { bufferView: 0, componentType: 5126, count: 1, type: 'VEC3' },
        { bufferView: 1, componentType: 5121, count: indexCount, type: 'SCALAR' },
      ],
    };
    return glbBytes(json, bin);
  }

  it('accepts exactly 100,000 triangles and refuses 100,001', () => {
    expect(modelTriangles(parseGlb(instanced(300_000, 1, 1)))).toBe(100_000);
    rejects(instanced(300_003, 1, 1), /the nodes draw 100001 triangles in all .*allows at most 100000/);
  });

  it('counts a mesh once per node: 50,000 triangles on two nodes are accepted, 50,001 refused', () => {
    expect(modelTriangles(parseGlb(instanced(150_000, 1, 2)))).toBe(100_000);
    rejects(instanced(150_003, 1, 2), /draw 100002 triangles/);
  });

  it('refuses the file of about 1.77e12 triangles that fits every other limit', () => {
    // 2,599,998 shared indices x 2,048 primitives x 1,000 nodes; one vertex, so 2,048,000 instanced vertices (exactly the limit)
    const bytes = instanced(2_599_998, 2048, 1000);
    expect(bytes.length).toBeLessThan(2_800_000);
    rejects(bytes, new RegExp(`the nodes draw ${(2_599_998 / 3) * 2048 * 1000} triangles in all`));
  });
});

describe('node matrices must be invertible and affine (R3 item 7)', () => {
  const matrix = (m: number[]) => glb({ 'nodes.2.matrix': m });
  const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const withAt = (i: number, v: number) => I.map((x, k) => (k === i ? v : x));

  it('refuses a non-affine matrix, whichever of the four bottom-row entries is wrong', () => {
    rejects(matrix([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 1]), /nodes\[2\]\.matrix must be affine/);
    for (const [i, v] of [[3, 1], [7, 1], [11, 1], [15, 0], [15, 2], [3, 1e-30]] as const) rejects(matrix(withAt(i, v)), /must be affine/);
  });

  it('refuses an all-zero matrix and singular 3x3 parts', () => {
    rejects(matrix(new Array(16).fill(0)), /must be affine/);
    rejects(matrix(withAt(0, 0)), /invertible 3x3/); // a zero scale on x
    rejects(matrix([1, 2, 3, 0, 4, 5, 6, 0, 7, 8, 9, 0, 0, 0, 0, 1]), /invertible 3x3/); // rank 2, determinant 0 exactly
    rejects(matrix([1, 2, 3, 0, 2, 4, 6, 0, 0, 0, 1, 0, 0, 0, 0, 1]), /invertible 3x3/); // parallel columns
    rejects(matrix([1, 0, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1]), /invertible 3x3/); // third column in the plane of the others
  });

  it('accepts identity, a translation, a rotation, a mirror and non-singular general 3x3 parts', () => {
    for (const m of [
      I,
      [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, -6, 7, 1],
      [0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
      [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], // determinant -1
      [1, 2, 3, 0, 4, 5, 6, 0, 7, 8, 10, 0, 0, 0, 0, 1], // determinant -3
      [1, 0, 0, 0, 3, 1, 0, 0, 5, 7, 1, 0, 0, 0, 0, 1], // shear
      [2, 0, 0, 0, 0, 1e-20, 0, 0, 0, 0, 1e-20, 0, 0, 0, 0, 1],
    ]) {
      expect(() => parseGlb(matrix(m)), m.join(',')).not.toThrow();
    }
  });
});

describe('texture references, image views and the JSON chunk (R3 item 7)', () => {
  const tex = (extra: Record<string, unknown>) => glb({ 'materials.0.pbrMetallicRoughness.baseColorTexture': { index: 0, ...extra } });

  it('reads texCoord 0, explicit or not, and refuses any other set (only TEXCOORD_0 is read)', () => {
    expect(parseGlb(tex({ texCoord: 0 })).materials[0].baseColorTexture).toEqual({ texture: 0, texCoord: 0 });
    expect(parseGlb(tex({})).materials[0].baseColorTexture).toEqual({ texture: 0, texCoord: 0 });
    rejects(tex({ texCoord: 1 }), /baseColorTexture\.texCoord is 1; only TEXCOORD_0 is read/);
    rejects(tex({ texCoord: 7 }), /texCoord is 7/);
    rejects(tex({ texCoord: -1 }), /texCoord must be an integer/);
    rejects(tex({ texCoord: 0.5 }), /texCoord must be an integer/);
    rejects(glb({ 'materials.0.normalTexture': { index: 0, texCoord: 2 } }), /normalTexture\.texCoord is 2/);
  });

  it('refuses a byteStride on an image bufferView', () => {
    expect(() => parseGlb(glb({ 'bufferViews.5.byteStride': undefined }))).not.toThrow();
    rejects(glb({ 'bufferViews.5.byteStride': 4 }), /images\[0\]\.bufferView has a byteStride/);
  });

  it('refuses a UTF-8 byte order mark before the JSON, and only there', () => {
    const text = JSON.stringify(baseJson());
    const bom = String.fromCharCode(0xfeff);
    rejects(glbText(bom + text, baseBin()), /the JSON chunk starts with a byte order mark/);
    expect(() => parseGlb(glbText(text, baseBin()))).not.toThrow();
    // a U+FEFF inside a string is just a character
    expect(parseGlb(glbText(text.replace('"hull"', `"h${bom}ull"`), baseBin())).nodes[0].name).toBe(`h${bom}ull`);
  });
});

describe('material defaults (R3 item 8)', () => {
  it('a material with no keys is single-sided, alpha cutoff 0.5, opaque and unlit by emission', () => {
    const m = parseGlb(glb({ materials: [{}] })).materials[0];
    expect(m.doubleSided).toBe(false);
    expect(m.alphaCutoff).toBe(0.5);
    expect(m.alphaMode).toBe('OPAQUE');
    expect(m.emissiveFactor).toEqual([0, 0, 0]);
  });

  it('reads the explicit values', () => {
    const m = parseGlb(glb({ materials: [{ doubleSided: true, alphaCutoff: 0.25, alphaMode: 'MASK' }] })).materials[0];
    expect(m.doubleSided).toBe(true);
    expect(m.alphaCutoff).toBe(0.25);
    expect(parseGlb(glb({ materials: [{ doubleSided: false, alphaCutoff: 0 }] })).materials[0]).toMatchObject({ doubleSided: false, alphaCutoff: 0 });
  });
});

describe('escapeControl covers format characters (R3 item 4)', () => {
  const BS = String.fromCharCode(92);
  const ESCAPED = [
    0x061c, 0x00ad, 0x200b, 0x200c, 0x200d, 0x200e, 0x200f, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e,
    0x2060, 0x2066, 0x2067, 0x2068, 0x2069, 0xfeff, 0xfff9, 0x2028, 0x2029,
  ];

  it.each(ESCAPED)('escapes code point %i as a four-digit escape', (c) => {
    expect(escapeControl(`a${String.fromCodePoint(c)}b`)).toBe(`a${BS}u${c.toString(16).padStart(4, '0')}b`);
  });

  it('escapes a format character above the BMP (a tag character) with braces', () => {
    expect(escapeControl(`a${String.fromCodePoint(0xe0041)}b`)).toBe(`a${BS}u{e0041}b`);
  });

  it('leaves ordinary text alone: accents, Cyrillic, CJK, emoji, spaces', () => {
    const plain = `caf${String.fromCodePoint(0xe9)} ${String.fromCodePoint(0x416, 0x443, 0x43a)} ${String.fromCodePoint(0x4e2d, 0x6587)} ${String.fromCodePoint(0x1f600)} ~`;
    expect(escapeControl(plain)).toBe(plain);
  });

  it('applies to a value echoed in a parser error', () => {
    let caught: Error | undefined;
    try {
      parseGlb(glb({ 'accessors.0.type': `x${String.fromCodePoint(0x202e)}y` }));
    } catch (e) {
      caught = e as Error;
    }
    expect(caught!.message).toContain(`x${BS}u202ey`);
    expect(caught!.message).not.toContain(String.fromCodePoint(0x202e));
  });
});
