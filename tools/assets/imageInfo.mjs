// Image dimensions of a PNG or WebP file, for the texture budget. Hand-written
// and bounds-checked: the bytes are untrusted and are never decompressed here.
// The size reported is the one a decoder will allocate for:
//   PNG   the IHDR, after the chunk list has been walked to a final IEND with at
//         least one IDAT before it, every chunk length fitting the file;
//   WebP  the largest of the VP8X canvas and every frame (VP8, VP8L, and each
//         animation frame's own header and image data), width and height taken
//         separately, every chunk length fitting the file.
// Returns {width, height} or {error}.

const ascii = (b, at, s) => b.length >= at + s.length && [...s].every((c, i) => b[at + i] === c.charCodeAt(0));
const u32be = (b, at) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;
const u32le = (b, at) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;
const u16le = (b, at) => b[at] | (b[at + 1] << 8);
const u24le = (b, at) => b[at] | (b[at + 1] << 8) | (b[at + 2] << 16);
const fourcc = (b, at) => String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_MIN = 8 + 25; // signature + a complete IHDR chunk

function png(b) {
  if (b.length < PNG_MIN) return { error: 'PNG is shorter than its header' };
  if (!PNG_SIGNATURE.every((v, i) => b[i] === v)) return { error: 'bytes are not a PNG (bad signature) but the mime type says image/png' };
  if (u32be(b, 8) !== 13 || !ascii(b, 12, 'IHDR')) return { error: 'PNG does not start with an IHDR chunk' };
  const width = u32be(b, 16);
  const height = u32be(b, 20);
  let at = 8;
  let sawData = false;
  while (at < b.length) {
    if (b.length - at < 12) return { error: 'PNG has a truncated chunk header' };
    const length = u32be(b, at);
    const type = fourcc(b, at + 4);
    if (!/^[A-Za-z]{4}$/.test(type)) return { error: 'PNG has a chunk with an invalid type' };
    if (length > 0x7fffffff || length > b.length - at - 12) return { error: `PNG ${type} chunk length ${length} overruns the file` };
    if (type === 'IHDR' && at !== 8) return { error: 'PNG has a second IHDR chunk' };
    if (type === 'IDAT') sawData = true;
    if (type === 'IEND') {
      if (length !== 0) return { error: 'PNG IEND chunk is not empty' };
      if (!sawData) return { error: 'PNG has no IDAT chunk before IEND' };
      if (at + 12 !== b.length) return { error: 'PNG has bytes after IEND' };
      return { width, height };
    }
    at += 12 + length;
  }
  return { error: 'PNG ends without an IEND chunk' };
}

/** Walks the chunks in b[from, to); records every frame's size in `size`; returns an error or null. */
function webpChunks(b, from, to, nested, size) {
  let at = from;
  let first = !nested;
  while (at < to) {
    if (to - at < 8) return 'WebP has a truncated chunk header';
    const type = fourcc(b, at);
    const length = u32le(b, at + 4);
    const data = at + 8;
    if (length > to - data) return `WebP ${type.trim()} chunk length ${length} overruns the file`;
    if (first && type !== 'VP8 ' && type !== 'VP8L' && type !== 'VP8X') return 'WebP has an unknown first chunk';
    first = false;
    if (type === 'VP8X') {
      if (nested || length < 10) return 'WebP VP8X header is truncated';
      size.width = Math.max(size.width, u24le(b, data + 4) + 1);
      size.height = Math.max(size.height, u24le(b, data + 7) + 1);
    } else if (type === 'VP8 ') {
      if (length < 10 || b[data + 3] !== 0x9d || b[data + 4] !== 0x01 || b[data + 5] !== 0x2a) return 'WebP VP8 frame header is truncated or invalid';
      size.width = Math.max(size.width, u16le(b, data + 6) & 0x3fff);
      size.height = Math.max(size.height, u16le(b, data + 8) & 0x3fff);
      size.frames += 1;
    } else if (type === 'VP8L') {
      if (length < 5 || b[data] !== 0x2f) return 'WebP VP8L header is truncated or invalid';
      const bits = u32le(b, data + 1);
      size.width = Math.max(size.width, (bits & 0x3fff) + 1);
      size.height = Math.max(size.height, ((bits >>> 14) & 0x3fff) + 1);
      size.frames += 1;
    } else if (type === 'ANMF') {
      if (nested || length < 16) return 'WebP animation frame is truncated';
      size.width = Math.max(size.width, u24le(b, data + 6) + 1);
      size.height = Math.max(size.height, u24le(b, data + 9) + 1);
      const error = webpChunks(b, data + 16, data + length, true, size);
      if (error) return error;
    }
    at = data + length + (length & 1); // chunks are padded to an even length
  }
  return null;
}

function webp(b) {
  if (b.length < 12 || !ascii(b, 0, 'RIFF') || !ascii(b, 8, 'WEBP')) return { error: 'bytes are not a WebP (bad RIFF header) but the mime type says image/webp' };
  const size = { width: 0, height: 0, frames: 0 };
  const error = webpChunks(b, 12, b.length, false, size);
  if (error) return { error };
  if (size.frames === 0) return { error: 'WebP has no VP8 or VP8L image data' };
  return { width: size.width, height: size.height };
}

export function imageSize(bytes, mimeType) {
  let r;
  if (mimeType === 'image/png') r = png(bytes);
  else if (mimeType === 'image/webp') r = webp(bytes);
  else return { error: `${String(mimeType).slice(0, 30)} is not a shipped texture format; use PNG or WebP` };
  if (r.error) return r;
  if (r.width === 0 || r.height === 0) return { error: 'image has a zero dimension' };
  return r;
}
