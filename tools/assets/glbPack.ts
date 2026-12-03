// Packs a GLB container from JSON and binary parts, for tests. The one packer:
// src/render/glb.test.ts and the tools tests (through fixtures.mjs) both use it.
// It deliberately shares no constants with the parser it is used to test.

const JSON_CHUNK = 0x4e4f534a; // "JSON"
const BIN_CHUNK = 0x004e4942; // "BIN\0"

/** `b` padded with `fill` to a multiple of four bytes (a copy). */
export function pad4(b: Uint8Array, fill: number): Uint8Array {
  const out = new Uint8Array(Math.ceil(b.length / 4) * 4).fill(fill);
  out.set(b);
  return out;
}

/** One chunk: length word, type word, payload as given (the caller pads it). */
export function chunk(type: number, payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + payload.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, payload.length, true);
  dv.setUint32(4, type, true);
  out.set(payload, 8);
  return out;
}

/** A GLB whose JSON chunk holds `text` exactly (for text JSON.stringify cannot write); `bin` null omits the BIN chunk. */
export function packGlbText(text: string, bin: Uint8Array | null): Uint8Array {
  const chunks = [chunk(JSON_CHUNK, pad4(new TextEncoder().encode(text), 0x20))];
  if (bin) chunks.push(chunk(BIN_CHUNK, pad4(bin, 0)));
  const out = new Uint8Array(12 + chunks.reduce((n, c) => n + c.length, 0));
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, out.length, true);
  let at = 12;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

export function packGlb(json: unknown, bin: Uint8Array | null): Uint8Array {
  return packGlbText(JSON.stringify(json), bin);
}
