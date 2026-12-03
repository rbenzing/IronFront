// A hand-written reader for a constrained glTF 2.0 binary (GLB) profile.
//
// Pure: no DOM, no WebGL, no Node APIs. It runs in the browser and in Node.
// A model file is untrusted input: every offset, count and index read from it
// is checked against the byte length or a profile limit before it is used, so
// a hostile file can make `parseGlb` throw a `GlbError` but never read out of
// bounds, recurse without bound, or throw anything else.
//
// Work and memory are bounded by GLB_LIMITS, not by the file's size: decoding
// by `decodedValues` (accessors, and the index ramp of a non-indexed primitive,
// are each decoded once however many primitives share them), and every helper
// over a parsed model by `instancedVertices` (a mesh drawn by many nodes
// counts its vertices once per node, so `modelBounds` visits at most that many).
// Error messages echo file values only through `show`, which type-checks,
// truncates and escapes control characters.
//
// Profile (anything else is rejected with an error that names the problem):
//   container   GLB version 2; one JSON chunk, at most one BIN chunk
//   buffers     exactly one, embedded in the BIN chunk (no URI)
//   extensions  none required (Draco, meshopt, KTX2 and the rest are refused)
//   primitives  triangles only; FLOAT POSITION, NORMAL, TANGENT, TEXCOORD_0;
//               indices as UNSIGNED_BYTE/SHORT/INT, or none
//   accessors   dense (no sparse), read through bufferViews with byteStride
//   nodes       named, TRS or matrix, forming one forest that the default
//               scene reaches completely; every mesh is used by a node
//   materials   pbrMetallicRoughness factors and texture references
//   images      embedded in bufferViews; returned as bytes + mime type
//               (decoding is the browser's job)
//   not parsed  animations (ignored); skins and morph targets (rejected)
//   limits      GLB_LIMITS, below

export class GlbError extends Error {
  constructor(message: string) {
    super(`GLB: ${message}`);
    this.name = 'GlbError';
  }
}

/**
 * The profile's size limits, in one place. Generous for the budgets in
 * assetBudgets.ts (a ship is 25,000 triangles), small enough that a hostile
 * file cannot make the parser do unbounded work. Checked before the work.
 */
export const GLB_LIMITS = {
  nodes: 2048,
  /** Longest root-to-leaf path, counting the root as 1. */
  hierarchyDepth: 32,
  meshes: 512,
  /** Primitives over all meshes. */
  primitives: 2048,
  accessors: 8192,
  bufferViews: 8192,
  materials: 256,
  textures: 64,
  images: 32,
  chunks: 16,
  /** Numbers decoded from accessors over the whole file (each distinct accessor, and each distinct generated index ramp, counts once). */
  decodedValues: 8_000_000,
  /** Vertices over all nodes, counting a mesh once per node that draws it: the work of every helper. */
  instancedVertices: 2_048_000,
  /**
   * Triangles over all nodes, counting a mesh once per node that draws it: what the renderer will issue.
   * 100,000 is four times the largest class budget (a ship, 25,000: assetBudgets.ts), a margin for
   * test and prototype models; a model over its own class budget is the asset gate's finding.
   */
  instancedTriangles: 100_000,
} as const;

export interface GlbTextureRef {
  texture: number;
  texCoord: number;
}

export interface GlbMaterial {
  name: string;
  baseColorFactor: [number, number, number, number];
  metallicFactor: number;
  roughnessFactor: number;
  emissiveFactor: [number, number, number];
  alphaMode: 'OPAQUE' | 'MASK' | 'BLEND';
  alphaCutoff: number;
  doubleSided: boolean;
  baseColorTexture: GlbTextureRef | null;
  metallicRoughnessTexture: GlbTextureRef | null;
  normalTexture: GlbTextureRef | null;
  occlusionTexture: GlbTextureRef | null;
  emissiveTexture: GlbTextureRef | null;
}

export interface GlbImage {
  mimeType: 'image/png' | 'image/webp';
  /** A view into the input bytes (not a copy). */
  bytes: Uint8Array;
}

export interface GlbTexture {
  /** Index into `GlbModel.images`. */
  image: number;
}

export interface GlbPrimitive {
  /** Primitives that name the same accessor share one decoded array, and so do equal-length index ramps: do not mutate. */
  positions: Float32Array; // 3 per vertex
  normals: Float32Array | null; // 3 per vertex
  tangents: Float32Array | null; // 4 per vertex
  uv0: Float32Array | null; // 2 per vertex
  /** Always present; generated 0..n-1 (one array shared per length) when the file has no indices. Do not mutate. */
  indices: Uint32Array;
  /** Index into `GlbModel.materials`, or null for the default material. */
  material: number | null;
}

export interface GlbMesh {
  name: string;
  primitives: GlbPrimitive[];
}

export interface GlbNode {
  name: string;
  /** Column-major 4x4 local transform, from TRS or matrix. */
  local: Float32Array;
  children: number[];
  /** Parent node index, or -1 for a root. */
  parent: number;
  /** Index into `GlbModel.meshes`, or null. */
  mesh: number | null;
}

export interface GlbModel {
  nodes: GlbNode[];
  /** Root nodes of the default scene, in file order. */
  roots: number[];
  /** Every node index, each parent before its children. */
  order: number[];
  meshes: GlbMesh[];
  materials: GlbMaterial[];
  textures: GlbTexture[];
  images: GlbImage[];
}

type Json = Record<string, unknown>;

const MAGIC = 0x46546c67; // "glTF"
const CHUNK_JSON = 0x4e4f534a; // "JSON"
const CHUNK_BIN = 0x004e4942; // "BIN\0"

const FLOAT = 5126;
const F32_MAX = 3.4028234663852886e38;
const COMPONENT_BYTES: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const COMPONENTS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const INDEX_TYPES = [5121, 5123, 5125];
const IMAGE_MIME = ['image/png', 'image/webp'];
const MAX_ECHO = 40;

// ---- JSON field validation ------------------------------------------------

const CONTROL = /[\p{Cc}\p{Cf}\u2028\u2029]/u;

/**
 * Control characters (Unicode Cc: C0, DEL, C1), format characters (Cf: bidirectional overrides and
 * isolates, zero-width and joiner characters, the byte order mark, soft hyphen, tag characters) and the
 * line and paragraph separators, as \uXXXX (\u{XXXXX} above the BMP), so a message cannot carry
 * terminal escapes, forged lines or reordered text.
 */
export function escapeControl(s: string): string {
  let out = '';
  for (const ch of s) {
    const c = ch.codePointAt(0) as number;
    if (!CONTROL.test(ch)) out += ch;
    else out += c > 0xffff ? `\\u{${c.toString(16)}}` : `\\u${c.toString(16).padStart(4, '0')}`;
  }
  return out;
}

/** A value from the file, safe to put in an error message: type-checked and truncated. */
function show(v: unknown): string {
  if (typeof v === 'string') return v.length > MAX_ECHO ? `${escapeControl(v.slice(0, MAX_ECHO))}...` : escapeControl(v);
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'an array';
  return typeof v === 'object' ? 'an object' : typeof v;
}

function obj(v: unknown, where: string): Json {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new GlbError(`${where} must be an object`);
  return v as Json;
}

function arr(v: unknown, where: string): unknown[] {
  if (!Array.isArray(v)) throw new GlbError(`${where} must be an array`);
  return v;
}

/** An optional array, with its length checked against `max` before anyone loops over it. */
function optArr(o: Json, key: string, where: string, max = Infinity): unknown[] {
  if (o[key] === undefined) return [];
  const a = arr(o[key], `${where}.${key}`);
  if (a.length > max) throw new GlbError(`${where}.${key} has ${a.length} entries; the profile allows at most ${max}`);
  return a;
}

function int(v: unknown, where: string, min = 0): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < min) {
    throw new GlbError(`${where} must be an integer >= ${min}`);
  }
  return v;
}

/** A finite number that fits a 32-bit float (the matrices and arrays are Float32). */
function num(v: unknown, where: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new GlbError(`${where} must be a finite number`);
  if (Math.abs(v) > F32_MAX) throw new GlbError(`${where} is outside the 32-bit float range`);
  return v;
}

function numbers(v: unknown, length: number, where: string): number[] {
  const a = arr(v, where);
  if (a.length !== length) throw new GlbError(`${where} must have ${length} numbers`);
  return a.map((x, i) => num(x, `${where}[${i}]`));
}

function indexIn(v: unknown, count: number, where: string): number {
  const i = int(v, where);
  if (i >= count) throw new GlbError(`${where} is ${i} but only ${count} exist`);
  return i;
}

function optStr(o: Json, key: string, fallback: string, where: string): string {
  const v = o[key];
  if (v === undefined) return fallback;
  if (typeof v !== 'string') throw new GlbError(`${where}.${key} must be a string`);
  return v;
}

// ---- container ------------------------------------------------------------

interface Container {
  json: Json;
  bin: Uint8Array | null;
}

function readContainer(bytes: Uint8Array): Container {
  if (bytes.byteLength < 12) throw new GlbError(`file is ${bytes.byteLength} bytes; the header needs 12`);
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== MAGIC) throw new GlbError('bad magic: not a glTF binary file');
  const version = dv.getUint32(4, true);
  if (version !== 2) throw new GlbError(`unsupported container version ${version}; only 2 is read`);
  const length = dv.getUint32(8, true);
  if (length > bytes.byteLength) {
    throw new GlbError(`header length ${length} overruns the file (${bytes.byteLength} bytes)`);
  }
  if (length < bytes.byteLength) {
    throw new GlbError(`header length ${length} is shorter than the file (${bytes.byteLength} bytes): trailing bytes`);
  }

  let json: Json | null = null;
  let bin: Uint8Array | null = null;
  let offset = 12;
  let chunkIndex = 0;
  while (offset < length) {
    if (chunkIndex >= GLB_LIMITS.chunks) throw new GlbError(`more than ${GLB_LIMITS.chunks} chunks`);
    if (length - offset < 8) throw new GlbError(`truncated chunk header at byte ${offset}`);
    const chunkLength = dv.getUint32(offset, true);
    const chunkType = dv.getUint32(offset + 4, true);
    const start = offset + 8;
    if (chunkLength % 4 !== 0) throw new GlbError(`chunk ${chunkIndex} length ${chunkLength} is not a multiple of 4`);
    if (chunkLength > length - start) {
      throw new GlbError(`chunk ${chunkIndex} length ${chunkLength} overruns the file`);
    }
    const data = bytes.subarray(start, start + chunkLength);
    if (chunkIndex === 0) {
      if (chunkType !== CHUNK_JSON) throw new GlbError('the first chunk must be JSON');
      let parsed: unknown;
      try {
        // ignoreBOM keeps a leading U+FEFF in the text instead of dropping it silently.
        const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data);
        // The specification says JSON SHOULD be written without a BOM and defers to RFC 8259 s8.1; this profile refuses it.
        if (text.charCodeAt(0) === 0xfeff) throw new GlbError('the JSON chunk starts with a byte order mark');
        parsed = JSON.parse(text);
      } catch (e) {
        if (e instanceof GlbError) throw e;
        // invalid UTF-8, a syntax error, or nesting so deep that the parser's own stack gave out
        throw new GlbError('the JSON chunk is not valid JSON');
      }
      json = obj(parsed, 'the JSON chunk');
    } else if (chunkType === CHUNK_JSON) {
      throw new GlbError('more than one JSON chunk');
    } else if (chunkType === CHUNK_BIN) {
      if (bin) throw new GlbError('more than one BIN chunk');
      bin = data;
    } // other chunk types are skipped, as the specification asks
    offset = start + chunkLength;
    chunkIndex += 1;
  }
  if (!json) throw new GlbError('no JSON chunk');
  return { json, bin };
}

// ---- buffers, views, accessors ---------------------------------------------

interface View {
  byteOffset: number;
  byteLength: number;
  byteStride: number | null;
}

interface Reader {
  data: DataView;
  views: View[];
  accessors: unknown[];
  /** Numbers still allowed to be decoded (GLB_LIMITS.decodedValues). */
  budget: number;
  /** Each accessor is decoded once, however many primitives name it. */
  floats: Map<number, Float32Array>;
  indices: Map<number, { data: Uint32Array; max: number }>;
  /** Generated 0..n-1 index arrays of non-indexed primitives, one per length. */
  ramps: Map<number, Uint32Array>;
}

function readBuffers(json: Json, bin: Uint8Array | null): Uint8Array {
  const buffers = optArr(json, 'buffers', 'glTF');
  if (buffers.length > 1) throw new GlbError(`${buffers.length} buffers; the profile allows exactly one`);
  if (buffers.length === 0) return new Uint8Array(0);
  const b = obj(buffers[0], 'buffers[0]');
  if (b.uri !== undefined) throw new GlbError('buffers[0] has a URI; only the embedded BIN chunk is allowed');
  const byteLength = int(b.byteLength, 'buffers[0].byteLength');
  if (!bin) throw new GlbError('buffers[0] needs a BIN chunk and the file has none');
  if (byteLength > bin.byteLength) {
    throw new GlbError(`buffers[0].byteLength ${byteLength} overruns the BIN chunk (${bin.byteLength} bytes)`);
  }
  return bin.subarray(0, byteLength);
}

function readViews(json: Json, bufferLength: number): View[] {
  return optArr(json, 'bufferViews', 'glTF', GLB_LIMITS.bufferViews).map((raw, i) => {
    const where = `bufferViews[${i}]`;
    const v = obj(raw, where);
    if (int(v.buffer, `${where}.buffer`) !== 0) throw new GlbError(`${where}.buffer must be 0`);
    const byteOffset = v.byteOffset === undefined ? 0 : int(v.byteOffset, `${where}.byteOffset`);
    const byteLength = int(v.byteLength, `${where}.byteLength`, 1);
    if (byteOffset + byteLength > bufferLength) {
      throw new GlbError(`${where} (offset ${byteOffset}, length ${byteLength}) lies outside the ${bufferLength}-byte buffer`);
    }
    let byteStride: number | null = null;
    if (v.byteStride !== undefined) {
      byteStride = int(v.byteStride, `${where}.byteStride`, 4);
      if (byteStride > 252 || byteStride % 4 !== 0) {
        throw new GlbError(`${where}.byteStride ${byteStride} must be a multiple of 4 between 4 and 252`);
      }
    }
    return { byteOffset, byteLength, byteStride };
  });
}

interface Located {
  start: number;
  stride: number;
  count: number;
  components: number;
  componentBytes: number;
  where: string;
}

/** Validates one accessor's declaration and its whole byte range; reads nothing. */
function locate(r: Reader, index: number, where: string, type: string, allowedComponents: number[], strideAllowed: boolean): Located {
  const a = obj(r.accessors[index], `accessors[${index}]`);
  const at = `${where} (accessors[${index}])`;
  if (a.sparse !== undefined) throw new GlbError(`${at} is sparse; sparse accessors are not supported`);
  const componentType = int(a.componentType, `${at}.componentType`);
  const componentBytes = COMPONENT_BYTES[componentType];
  if (componentBytes === undefined) throw new GlbError(`${at} has unknown componentType ${componentType}`);
  if (!allowedComponents.includes(componentType)) {
    throw new GlbError(`${at} has componentType ${componentType}, which is not allowed here`);
  }
  if (a.type !== type) throw new GlbError(`${at} must be ${type}, found ${show(a.type)}`);
  const components = COMPONENTS[type];
  const count = int(a.count, `${at}.count`, 1);
  if (a.bufferView === undefined) throw new GlbError(`${at} has no bufferView; accessors without data are not supported`);
  const view = r.views[indexIn(a.bufferView, r.views.length, `${at}.bufferView`)];
  const byteOffset = a.byteOffset === undefined ? 0 : int(a.byteOffset, `${at}.byteOffset`);
  const elementBytes = components * componentBytes;
  if (view.byteStride !== null && !strideAllowed) throw new GlbError(`${at}: a bufferView holding indices must not have a byteStride`);
  const stride = view.byteStride ?? elementBytes;
  if (stride < elementBytes) throw new GlbError(`${at}: bufferView byteStride ${stride} is smaller than one element (${elementBytes})`);
  // count is a safe integer and stride at most 252, so the span is exact or far past the view: it never wraps.
  const span = byteOffset + stride * (count - 1) + elementBytes;
  if (span > view.byteLength) {
    throw new GlbError(`${at} range ends at byte ${span} but its bufferView is ${view.byteLength} bytes`);
  }
  const start = view.byteOffset + byteOffset;
  if (start % componentBytes !== 0 || stride % componentBytes !== 0) {
    throw new GlbError(`${at} is not aligned to its ${componentBytes}-byte components`);
  }
  return { start, stride, count, components, componentBytes, where: at };
}

function spend(r: Reader, n: number, where: string): void {
  r.budget -= n;
  if (r.budget < 0) throw new GlbError(`${where}: the file decodes more than ${GLB_LIMITS.decodedValues} numbers; over the profile limit`);
}

function floatAttribute(r: Reader, index: unknown, where: string, type: string): Float32Array {
  const i = indexIn(index, r.accessors.length, where);
  const cached = r.floats.get(i);
  const loc = locate(r, i, where, type, [FLOAT], true);
  if (cached) return cached;
  spend(r, loc.count * loc.components, loc.where);
  const out = new Float32Array(loc.count * loc.components);
  for (let k = 0; k < loc.count; k++) {
    for (let c = 0; c < loc.components; c++) {
      const v = r.data.getFloat32(loc.start + k * loc.stride + c * 4, true);
      if (!Number.isFinite(v)) throw new GlbError(`${loc.where} holds a non-finite value`);
      out[k * loc.components + c] = v;
    }
  }
  r.floats.set(i, out);
  return out;
}

function indexAttribute(r: Reader, index: unknown, where: string): { data: Uint32Array; max: number } {
  const i = indexIn(index, r.accessors.length, where);
  const loc = locate(r, i, where, 'SCALAR', INDEX_TYPES, false);
  if (loc.count % 3 !== 0) throw new GlbError(`${where} has ${loc.count} entries, not a multiple of 3`);
  const cached = r.indices.get(i);
  if (cached) return cached;
  spend(r, loc.count, loc.where);
  const data = new Uint32Array(loc.count);
  let max = 0;
  for (let k = 0; k < loc.count; k++) {
    const at = loc.start + k * loc.stride;
    const v = loc.componentBytes === 1 ? r.data.getUint8(at) : loc.componentBytes === 2 ? r.data.getUint16(at, true) : r.data.getUint32(at, true);
    if (v > max) max = v;
    data[k] = v;
  }
  const entry = { data, max };
  r.indices.set(i, entry);
  return entry;
}

/** 0..count-1, generated once per length and charged to the decode budget once. */
function sequentialIndices(r: Reader, count: number, where: string): Uint32Array {
  const cached = r.ramps.get(count);
  if (cached) return cached;
  spend(r, count, where);
  const ramp = new Uint32Array(count);
  for (let i = 0; i < count; i++) ramp[i] = i;
  r.ramps.set(count, ramp);
  return ramp;
}

// ---- meshes, materials, nodes -----------------------------------------------

function readPrimitive(r: Reader, raw: unknown, where: string, materialCount: number): GlbPrimitive {
  const p = obj(raw, where);
  const mode = p.mode === undefined ? 4 : int(p.mode, `${where}.mode`);
  if (mode !== 4) throw new GlbError(`${where} uses mode ${mode}; only triangles (4) are supported`);
  if (p.targets !== undefined) throw new GlbError(`${where} has morph targets; they are not supported`);
  const attributes = obj(p.attributes, `${where}.attributes`);
  if (attributes.POSITION === undefined) throw new GlbError(`${where} has no POSITION attribute`);

  const positions = floatAttribute(r, attributes.POSITION, `${where}.POSITION`, 'VEC3');
  const vertexCount = positions.length / 3;
  const optional = (name: string, type: string, per: number): Float32Array | null => {
    if (attributes[name] === undefined) return null;
    const data = floatAttribute(r, attributes[name], `${where}.${name}`, type);
    if (data.length / per !== vertexCount) {
      throw new GlbError(`${where}.${name} has ${data.length / per} elements but POSITION has ${vertexCount}`);
    }
    return data;
  };
  const normals = optional('NORMAL', 'VEC3', 3);
  const tangents = optional('TANGENT', 'VEC4', 4);
  const uv0 = optional('TEXCOORD_0', 'VEC2', 2);

  let indices: Uint32Array;
  if (p.indices === undefined) {
    if (vertexCount % 3 !== 0) throw new GlbError(`${where} is non-indexed with ${vertexCount} vertices, not a multiple of 3`);
    indices = sequentialIndices(r, vertexCount, `${where}.POSITION`);
  } else {
    const idx = indexAttribute(r, p.indices, `${where}.indices`);
    if (idx.max >= vertexCount) {
      throw new GlbError(`${where}.indices contain ${idx.max} but there are only ${vertexCount} vertices`);
    }
    indices = idx.data;
  }
  const material = p.material === undefined ? null : indexIn(p.material, materialCount, `${where}.material`);
  return { positions, normals, tangents, uv0, indices, material };
}

function textureRef(v: unknown, where: string, textureCount: number): GlbTextureRef | null {
  if (v === undefined) return null;
  const o = obj(v, where);
  const texture = indexIn(o.index, textureCount, `${where}.index`);
  const texCoord = o.texCoord === undefined ? 0 : int(o.texCoord, `${where}.texCoord`);
  if (texCoord !== 0) throw new GlbError(`${where}.texCoord is ${texCoord}; only TEXCOORD_0 is read`);
  return { texture, texCoord };
}

function readMaterial(raw: unknown, i: number, textureCount: number): GlbMaterial {
  const where = `materials[${i}]`;
  const m = obj(raw, where);
  const pbr = m.pbrMetallicRoughness === undefined ? {} : obj(m.pbrMetallicRoughness, `${where}.pbrMetallicRoughness`);
  const pw = `${where}.pbrMetallicRoughness`;
  const alphaMode = m.alphaMode === undefined ? 'OPAQUE' : m.alphaMode;
  if (alphaMode !== 'OPAQUE' && alphaMode !== 'MASK' && alphaMode !== 'BLEND') {
    throw new GlbError(`${where}.alphaMode ${show(alphaMode)} is not OPAQUE, MASK or BLEND`);
  }
  return {
    name: optStr(m, 'name', '', where),
    baseColorFactor: (pbr.baseColorFactor === undefined ? [1, 1, 1, 1] : numbers(pbr.baseColorFactor, 4, `${pw}.baseColorFactor`)) as GlbMaterial['baseColorFactor'],
    metallicFactor: pbr.metallicFactor === undefined ? 1 : num(pbr.metallicFactor, `${pw}.metallicFactor`),
    roughnessFactor: pbr.roughnessFactor === undefined ? 1 : num(pbr.roughnessFactor, `${pw}.roughnessFactor`),
    emissiveFactor: (m.emissiveFactor === undefined ? [0, 0, 0] : numbers(m.emissiveFactor, 3, `${where}.emissiveFactor`)) as GlbMaterial['emissiveFactor'],
    alphaMode,
    alphaCutoff: m.alphaCutoff === undefined ? 0.5 : num(m.alphaCutoff, `${where}.alphaCutoff`),
    doubleSided: m.doubleSided === true,
    baseColorTexture: textureRef(pbr.baseColorTexture, `${pw}.baseColorTexture`, textureCount),
    metallicRoughnessTexture: textureRef(pbr.metallicRoughnessTexture, `${pw}.metallicRoughnessTexture`, textureCount),
    normalTexture: textureRef(m.normalTexture, `${where}.normalTexture`, textureCount),
    occlusionTexture: textureRef(m.occlusionTexture, `${where}.occlusionTexture`, textureCount),
    emissiveTexture: textureRef(m.emissiveTexture, `${where}.emissiveTexture`, textureCount),
  };
}

function readImage(r: Reader, raw: unknown, i: number, buffer: Uint8Array): GlbImage {
  const where = `images[${i}]`;
  const im = obj(raw, where);
  if (im.uri !== undefined) throw new GlbError(`${where} has a URI; images must be embedded in a bufferView`);
  if (im.bufferView === undefined) throw new GlbError(`${where} has no bufferView`);
  const view = r.views[indexIn(im.bufferView, r.views.length, `${where}.bufferView`)];
  if (view.byteStride !== null) throw new GlbError(`${where}.bufferView has a byteStride; an image is one contiguous run of bytes`);
  const mimeType = im.mimeType;
  if (typeof mimeType !== 'string' || !IMAGE_MIME.includes(mimeType)) {
    throw new GlbError(`${where}.mimeType ${show(mimeType)} is not image/png or image/webp; the profile allows PNG and WebP textures only`);
  }
  return {
    mimeType: mimeType as GlbImage['mimeType'],
    bytes: buffer.subarray(view.byteOffset, view.byteOffset + view.byteLength),
  };
}

export function composeTrs(t: number[], q: number[], s: number[]): Float32Array {
  const len = Math.hypot(q[0], q[1], q[2], q[3]);
  if (len === 0) throw new GlbError('a node rotation quaternion has zero length');
  const x = q[0] / len, y = q[1] / len, z = q[2] / len, w = q[3] / len;
  return Float32Array.of(
    (1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
    2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
    2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0,
    t[0], t[1], t[2], 1,
  );
}

/**
 * Column-major 4x4: bottom row exactly (0, 0, 0, 1) and a non-zero determinant of the upper-left 3x3.
 * The entries are finite and within the float range (`numbers` checked), so the determinant, a sum of
 * six products of three, is at most about 2.4e116 in doubles: always finite, never NaN.
 */
function isInvertibleAffine(m: Float32Array): boolean {
  if (m[3] !== 0 || m[7] !== 0 || m[11] !== 0 || m[15] !== 1) return false;
  const det = m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2]);
  return det !== 0;
}

function readNodes(json: Json, meshCount: number): { nodes: GlbNode[]; roots: number[]; order: number[] } {
  const rawNodes = optArr(json, 'nodes', 'glTF', GLB_LIMITS.nodes);
  const nodes: GlbNode[] = rawNodes.map((raw, i) => {
    const where = `nodes[${i}]`;
    const n = obj(raw, where);
    if (n.skin !== undefined) throw new GlbError(`${where} has a skin; skins are not supported`);
    const hasTrs = n.translation !== undefined || n.rotation !== undefined || n.scale !== undefined;
    let local: Float32Array;
    if (n.matrix !== undefined) {
      if (hasTrs) throw new GlbError(`${where} has both a matrix and translation/rotation/scale`);
      local = Float32Array.from(numbers(n.matrix, 16, `${where}.matrix`));
      if (!isInvertibleAffine(local)) throw new GlbError(`${where}.matrix must be affine (last row 0, 0, 0, 1) with an invertible 3x3 part`);
    } else {
      local = composeTrs(
        n.translation === undefined ? [0, 0, 0] : numbers(n.translation, 3, `${where}.translation`),
        n.rotation === undefined ? [0, 0, 0, 1] : numbers(n.rotation, 4, `${where}.rotation`),
        n.scale === undefined ? [1, 1, 1] : numbers(n.scale, 3, `${where}.scale`),
      );
    }
    const children = optArr(n, 'children', where, GLB_LIMITS.nodes).map((c, k) => indexIn(c, rawNodes.length, `${where}.children[${k}]`));
    const mesh = n.mesh === undefined ? null : indexIn(n.mesh, meshCount, `${where}.mesh`);
    return { name: optStr(n, 'name', '', where), local, children, parent: -1, mesh };
  });

  // Each node has at most one parent: linear in the number of child entries.
  nodes.forEach((n, i) => {
    for (const c of n.children) {
      if (nodes[c].parent !== -1) throw new GlbError(`nodes[${c}] has more than one parent`);
      nodes[c].parent = i;
    }
  });

  let roots: number[];
  const scenes = optArr(json, 'scenes', 'glTF');
  if (scenes.length > 0) {
    const sceneIndex = json.scene === undefined ? 0 : indexIn(json.scene, scenes.length, 'scene');
    const scene = obj(scenes[sceneIndex], `scenes[${sceneIndex}]`);
    roots = optArr(scene, 'nodes', `scenes[${sceneIndex}]`, GLB_LIMITS.nodes).map((v, k) => indexIn(v, nodes.length, `scenes[${sceneIndex}].nodes[${k}]`));
    for (const r of roots) {
      if (nodes[r].parent !== -1) throw new GlbError(`scenes[${sceneIndex}] lists nodes[${r}], which has a parent`);
    }
  } else {
    roots = nodes.flatMap((n, i) => (n.parent === -1 ? [i] : []));
  }

  // One iterative walk from the roots: every node must be reached exactly once
  // (a parent cycle is never reached) within the depth limit. Linear time, no recursion.
  const order: number[] = [];
  const seen = new Uint8Array(nodes.length);
  const stack: number[] = [];
  const depthOf = new Uint16Array(nodes.length);
  for (let k = roots.length - 1; k >= 0; k--) {
    stack.push(roots[k]);
    depthOf[roots[k]] = 1;
  }
  while (stack.length > 0) {
    const i = stack.pop() as number;
    if (seen[i]) throw new GlbError(`nodes[${i}] is reached twice from the scene roots`);
    seen[i] = 1;
    order.push(i);
    if (depthOf[i] > GLB_LIMITS.hierarchyDepth) {
      throw new GlbError(`the node hierarchy is deeper than ${GLB_LIMITS.hierarchyDepth} levels`);
    }
    const children = nodes[i].children;
    for (let k = children.length - 1; k >= 0; k--) {
      depthOf[children[k]] = depthOf[i] + 1;
      stack.push(children[k]);
    }
  }
  if (order.length !== nodes.length) {
    throw new GlbError(`${nodes.length - order.length} nodes are not reachable from the scene roots (a parent cycle, or nodes outside the scene)`);
  }
  return { nodes, roots, order };
}

// ---- entry point ------------------------------------------------------------

export function parseGlb(bytes: Uint8Array): GlbModel {
  const { json, bin } = readContainer(bytes);
  const asset = obj(json.asset, 'asset');
  if (asset.version !== '2.0') throw new GlbError(`asset.version is ${show(asset.version)}; only 2.0 is read`);

  const required = optArr(json, 'extensionsRequired', 'glTF');
  if (required.length > 0) {
    throw new GlbError(`extensionsRequired lists ${required.slice(0, 4).map(show).join(', ')}; no required extensions are supported`);
  }

  const buffer = readBuffers(json, bin);
  const views = readViews(json, buffer.byteLength);
  const reader: Reader = {
    data: new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength),
    views,
    accessors: optArr(json, 'accessors', 'glTF', GLB_LIMITS.accessors),
    budget: GLB_LIMITS.decodedValues,
    floats: new Map(),
    indices: new Map(),
    ramps: new Map(),
  };

  const images = optArr(json, 'images', 'glTF', GLB_LIMITS.images).map((raw, i) => readImage(reader, raw, i, buffer));
  const textures: GlbTexture[] = optArr(json, 'textures', 'glTF', GLB_LIMITS.textures).map((raw, i) => {
    const t = obj(raw, `textures[${i}]`);
    if (t.source === undefined) throw new GlbError(`textures[${i}] has no source image`);
    return { image: indexIn(t.source, images.length, `textures[${i}].source`) };
  });
  const materials = optArr(json, 'materials', 'glTF', GLB_LIMITS.materials).map((raw, i) => readMaterial(raw, i, textures.length));
  let primitivesLeft: number = GLB_LIMITS.primitives;
  const meshes: GlbMesh[] = optArr(json, 'meshes', 'glTF', GLB_LIMITS.meshes).map((raw, i) => {
    const m = obj(raw, `meshes[${i}]`);
    const prims = optArr(m, 'primitives', `meshes[${i}]`, primitivesLeft);
    primitivesLeft -= prims.length;
    return {
      name: optStr(m, 'name', '', `meshes[${i}]`),
      primitives: prims.map((p, k) => readPrimitive(reader, p, `meshes[${i}].primitives[${k}]`, materials.length)),
    };
  });
  const { nodes, roots, order } = readNodes(json, meshes.length);

  // Every mesh must be drawn by a node, so a triangle count over the nodes is a count over the file.
  const used = new Uint8Array(meshes.length);
  for (const n of nodes) if (n.mesh !== null) used[n.mesh] = 1;
  const unused = used.indexOf(0);
  if (unused !== -1) throw new GlbError(`meshes[${unused}] is not used by any node`);

  const model: GlbModel = { nodes, roots, order, meshes, materials, textures, images };
  // Bounds every helper's work (see the module header); checked before any of them runs.
  const instanced = instancedVertices(model);
  if (instanced > GLB_LIMITS.instancedVertices) {
    throw new GlbError(`the nodes draw ${instanced} vertices in all (a mesh counts once per node that uses it); the profile allows at most ${GLB_LIMITS.instancedVertices}`);
  }
  const triangles = modelTriangles(model);
  if (triangles > GLB_LIMITS.instancedTriangles) {
    throw new GlbError(`the nodes draw ${triangles} triangles in all (a mesh counts once per node that uses it); the profile allows at most ${GLB_LIMITS.instancedTriangles}`);
  }
  // Transforms that overflow 32-bit floats when composed would poison every bound and matrix.
  worldMatrices(model).forEach((m, i) => {
    if (!m.every(Number.isFinite)) throw new GlbError(`nodes[${i}] has a non-finite world transform`);
  });
  modelBounds(model); // refuses bounds outside the float range, so the helper never throws on a parsed model
  return model;
}

// ---- helpers over a parsed model ----------------------------------------------

export function multiplyMat4(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + row] * b[col * 4 + k];
      out[col * 4 + row] = sum;
    }
  }
  return out;
}

/** World matrix of every node (parent * local), indexed like `model.nodes`. Iterative. Always fresh arrays: the caller may mutate them. */
export function worldMatrices(model: GlbModel): Float32Array[] {
  const world: Float32Array[] = new Array(model.nodes.length);
  for (const i of model.order) {
    const n = model.nodes[i];
    world[i] = n.parent === -1 ? n.local.slice() : multiplyMat4(world[n.parent], n.local);
  }
  return world;
}

export function findNode(model: GlbModel, name: string): number {
  return model.nodes.findIndex((n) => n.name === name);
}

export function meshTriangles(mesh: GlbMesh): number {
  return mesh.primitives.reduce((sum, p) => sum + p.indices.length / 3, 0);
}

/**
 * Triangles drawn per instance of the model: each node that has a mesh counts
 * once. The parser guarantees every mesh in the file is used by a node, so this
 * is a count over every primitive in the file.
 */
export function modelTriangles(model: GlbModel): number {
  return model.nodes.reduce((sum, n) => sum + (n.mesh === null ? 0 : meshTriangles(model.meshes[n.mesh])), 0);
}

/**
 * Vertices drawn over all nodes, counting a mesh once per node that uses it:
 * the work of `modelBounds`. `parseGlb` keeps it within GLB_LIMITS.instancedVertices.
 */
export function instancedVertices(model: GlbModel): number {
  const perMesh = model.meshes.map((m) => m.primitives.reduce((sum, p) => sum + p.positions.length / 3, 0));
  return model.nodes.reduce((sum, n) => sum + (n.mesh === null ? 0 : perMesh[n.mesh]), 0);
}

/**
 * Axis-aligned bounds of every vertex in model space, or null when there are
 * none. Throws GlbError when a bound does not fit a 32-bit float (a finite
 * transform can still push a finite vertex out of range).
 */
export function modelBounds(model: GlbModel): { min: [number, number, number]; max: [number, number, number] } | null {
  const world = worldMatrices(model);
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  let any = false;
  model.nodes.forEach((n, i) => {
    if (n.mesh === null) return;
    const m = world[i];
    for (const p of model.meshes[n.mesh].primitives) {
      for (let v = 0; v < p.positions.length; v += 3) {
        const x = p.positions[v], y = p.positions[v + 1], z = p.positions[v + 2];
        for (let axis = 0; axis < 3; axis++) {
          const w = m[axis] * x + m[4 + axis] * y + m[8 + axis] * z + m[12 + axis];
          if (w < min[axis]) min[axis] = w;
          if (w > max[axis]) max[axis] = w;
        }
        any = true;
      }
    }
  });
  if (!any) return null;
  for (let axis = 0; axis < 3; axis++) {
    if (!(Math.abs(min[axis]) <= F32_MAX && Math.abs(max[axis]) <= F32_MAX)) {
      throw new GlbError('the model bounds are outside the 32-bit float range');
    }
  }
  return { min, max };
}
