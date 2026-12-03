// Byte fixtures for the tools tests (not a test file itself).
import { pad4, packGlb } from './glbPack.ts';

export { packGlb };

const text = (s) => [...s].map((c) => c.charCodeAt(0));

/** PNG chunk with a zero CRC (the gate does not check CRCs). */
export function pngChunk(type, payload = []) {
  const out = new Uint8Array(12 + payload.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, payload.length);
  out.set(text(type), 4);
  out.set(payload, 8);
  return out;
}

export function ihdr(width, height) {
  const data = new Uint8Array(13);
  const dv = new DataView(data.buffer);
  dv.setUint32(0, width);
  dv.setUint32(4, height);
  data.set([8, 6, 0, 0, 0], 8);
  return pngChunk('IHDR', data);
}

const concat = (parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

export const PNG_SIGNATURE = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);

/** A structurally complete PNG: signature, IHDR, one IDAT, IEND. The pixel data is not real. */
export function pngBytes(width, height) {
  return concat([PNG_SIGNATURE, ihdr(width, height), pngChunk('IDAT', [1, 2, 3, 4]), pngChunk('IEND')]);
}

/** A RIFF chunk: fourcc, little-endian length, payload, pad byte when the length is odd. */
export function riffChunk(fourcc, payload) {
  const out = new Uint8Array(8 + payload.length + (payload.length & 1));
  new DataView(out.buffer).setUint32(4, payload.length, true);
  out.set(text(fourcc));
  out.set(payload, 8);
  return out;
}

export function webpFile(...chunks) {
  const body = concat([Uint8Array.of(...text('WEBP')), ...chunks]);
  const out = new Uint8Array(8 + body.length);
  out.set(text('RIFF'));
  new DataView(out.buffer).setUint32(4, body.length, true);
  out.set(body, 8);
  return out;
}

const u24 = (v) => [v & 255, (v >> 8) & 255, (v >> 16) & 255];

/** Lossy frame chunk. `rawWidth`/`rawHeight` are the 16-bit words (the low 14 bits are the size). */
export function vp8Chunk(rawWidth, rawHeight) {
  return riffChunk('VP8 ', Uint8Array.of(0, 0, 0, 0x9d, 0x01, 0x2a, rawWidth & 255, rawWidth >> 8, rawHeight & 255, rawHeight >> 8, 0, 0));
}

export function vp8lChunk(width, height) {
  const bits = (width - 1) | ((height - 1) << 14);
  return riffChunk('VP8L', Uint8Array.of(0x2f, bits & 255, (bits >> 8) & 255, (bits >> 16) & 255, (bits >>> 24) & 255));
}

export function vp8xChunk(width, height) {
  return riffChunk('VP8X', Uint8Array.of(0, 0, 0, 0, ...u24(width - 1), ...u24(height - 1)));
}

/** Animation frame: its own header size around `inner` chunks. */
export function anmfChunk(width, height, ...inner) {
  return riffChunk('ANMF', concat([Uint8Array.of(0, 0, 0, 0, 0, 0, ...u24(width - 1), ...u24(height - 1), 0, 0, 0, 0), ...inner]));
}

/** One triangle on one node, plus each of `images` (byte arrays) embedded as `mime`. */
export function triangleGlb(images = [], mime = 'image/png') {
  const parts = [new Uint8Array(36), ...images];
  const dv = new DataView(parts[0].buffer);
  [0, 0, 0, 1, 0, 0, 0, 1, 0].forEach((v, i) => dv.setFloat32(i * 4, v, true));
  const bufferViews = [];
  let offset = 0;
  const padded = parts.map((p) => pad4(p, 0));
  parts.forEach((p, i) => {
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: p.length });
    offset += padded[i].length;
  });
  const bin = new Uint8Array(offset);
  let at = 0;
  for (const p of padded) {
    bin.set(p, at);
    at += p.length;
  }
  const json = {
    asset: { version: '2.0' },
    nodes: [{ name: 'a', mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
    buffers: [{ byteLength: bin.length }],
    bufferViews,
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
  };
  if (images.length > 0) json.images = images.map((_, i) => ({ bufferView: i + 1, mimeType: mime }));
  return packGlb(json, bin);
}
