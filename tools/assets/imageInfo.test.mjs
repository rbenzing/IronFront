import { describe, expect, it } from 'vitest';
import { PNG_SIGNATURE, anmfChunk, ihdr, pngBytes, pngChunk, riffChunk, vp8Chunk, vp8lChunk, vp8xChunk, webpFile } from './fixtures.mjs';
import { imageSize } from './imageInfo.mjs';

const cat = (...parts) => Uint8Array.from(parts.flatMap((p) => [...p]));
const png = (...chunks) => cat(PNG_SIGNATURE, ...chunks);
const size = (bytes, mime = 'image/webp') => imageSize(bytes, mime);

describe('imageSize: PNG', () => {
  it('reads the IHDR of a complete file', () => {
    expect(imageSize(pngBytes(1024, 512), 'image/png')).toEqual({ width: 1024, height: 512 });
  });

  it('accepts ancillary chunks and several IDATs between IHDR and IEND', () => {
    const bytes = png(ihdr(64, 32), pngChunk('tEXt', [1, 2, 3]), pngChunk('IDAT', [1]), pngChunk('IDAT', [2, 3]), pngChunk('IEND'));
    expect(imageSize(bytes, 'image/png')).toEqual({ width: 64, height: 32 });
  });

  it('refuses bytes that are not a PNG', () => {
    expect(imageSize(cat(webpFile(vp8Chunk(8, 8)), new Array(20).fill(0)), 'image/png').error).toMatch(/not a PNG/);
    expect(imageSize(new Uint8Array(40), 'image/png').error).toMatch(/not a PNG/);
    const wrong = pngBytes(8, 8);
    wrong[7] ^= 1;
    expect(imageSize(wrong, 'image/png').error).toMatch(/bad signature/);
  });

  it('refuses a file shorter than signature and IHDR, without reading past the end', () => {
    for (const n of [0, 1, 8, 20, 32]) expect(imageSize(pngBytes(8, 8).slice(0, n), 'image/png').error, `${n} bytes`).toMatch(/shorter than its header/);
  });

  it('refuses a file that does not start with an IHDR of 13 bytes', () => {
    expect(imageSize(png(pngChunk('IDAT', new Array(13).fill(0)), pngChunk('IEND')), 'image/png').error).toMatch(/IHDR/);
    const short = png(pngChunk('IHDR', new Array(12).fill(0)), pngChunk('IDAT', [1]), pngChunk('IEND'));
    expect(imageSize(short, 'image/png').error).toMatch(/IHDR/);
  });

  it('refuses a 33-byte file: an IHDR and nothing after it', () => {
    const header = pngBytes(8, 8).slice(0, 33);
    expect(imageSize(header, 'image/png').error).toMatch(/ends without an IEND chunk/);
  });

  it('refuses an IEND with no IDAT before it', () => {
    expect(imageSize(png(ihdr(8, 8), pngChunk('IEND')), 'image/png').error).toMatch(/no IDAT chunk before IEND/);
    expect(imageSize(png(ihdr(8, 8), pngChunk('tEXt', [1]), pngChunk('IEND')), 'image/png').error).toMatch(/no IDAT chunk before IEND/);
  });

  it('refuses a file with image data but no IEND', () => {
    expect(imageSize(png(ihdr(8, 8), pngChunk('IDAT', [1, 2])), 'image/png').error).toMatch(/ends without an IEND chunk/);
  });

  it('refuses bytes after IEND, a non-empty IEND and a second IHDR', () => {
    expect(imageSize(cat(pngBytes(8, 8), [0]), 'image/png').error).toMatch(/bytes after IEND/);
    expect(imageSize(png(ihdr(8, 8), pngChunk('IDAT', [1]), pngChunk('IEND', [1])), 'image/png').error).toMatch(/IEND chunk is not empty/);
    expect(imageSize(png(ihdr(8, 8), ihdr(9, 9), pngChunk('IDAT', [1]), pngChunk('IEND')), 'image/png').error).toMatch(/second IHDR/);
  });

  it('refuses chunk lengths that overrun the file, whatever the length', () => {
    for (const length of [1_000_000, 0x7fffffff, 0x80000000, 0xffffffff]) {
      const idat = pngChunk('IDAT', [1, 2, 3, 4]);
      new DataView(idat.buffer).setUint32(0, length);
      expect(imageSize(png(ihdr(8, 8), idat, pngChunk('IEND')), 'image/png').error, `${length}`).toMatch(/IDAT chunk length \d+ overruns the file/);
    }
    // one byte too long: the chunk would swallow the next chunk's first byte
    const idat = pngChunk('IDAT', [1, 2, 3, 4]);
    new DataView(idat.buffer).setUint32(0, 17);
    expect(imageSize(png(ihdr(8, 8), idat), 'image/png').error).toMatch(/overruns the file/);
  });

  it('accepts a chunk whose data ends exactly at the end of the file', () => {
    const last = pngChunk('IEND');
    expect(imageSize(png(ihdr(8, 8), pngChunk('IDAT', [1]), last), 'image/png')).toEqual({ width: 8, height: 8 });
  });

  it('refuses a truncated chunk header and a chunk with an invalid type', () => {
    expect(imageSize(png(ihdr(8, 8), pngChunk('IDAT', [1]), [0, 0, 0, 0, 73, 69, 78]), 'image/png').error).toMatch(/truncated chunk header/);
    for (const type of ['ID4T', 'ID T', 'I\u0000AT', '1DAT']) {
      expect(imageSize(png(ihdr(8, 8), pngChunk(type, [1]), pngChunk('IDAT', [1]), pngChunk('IEND')), 'image/png').error, type).toMatch(/invalid type/);
    }
  });

  it('refuses a zero dimension', () => {
    expect(imageSize(pngBytes(0, 8), 'image/png').error).toMatch(/zero dimension/);
    expect(imageSize(pngBytes(8, 0), 'image/png').error).toMatch(/zero dimension/);
  });
});

describe('imageSize: WebP', () => {
  it('reads lossy, lossless and extended files', () => {
    expect(size(webpFile(vp8Chunk(1024, 512)))).toEqual({ width: 1024, height: 512 });
    expect(size(webpFile(vp8lChunk(1024, 512)))).toEqual({ width: 1024, height: 512 });
    expect(size(webpFile(vp8xChunk(1024, 512), vp8Chunk(1024, 512)))).toEqual({ width: 1024, height: 512 });
    expect(size(webpFile(vp8xChunk(1024, 512), vp8lChunk(1024, 512)))).toEqual({ width: 1024, height: 512 });
  });

  it('masks the lossy frame size to 14 bits: the top two bits are a scaling hint, not size (G6)', () => {
    expect(size(webpFile(vp8Chunk(1024 | 0xc000, 512 | 0x4000)))).toEqual({ width: 1024, height: 512 });
    expect(size(webpFile(vp8Chunk(0x3fff, 0x3fff)))).toEqual({ width: 16383, height: 16383 });
  });

  it('reads the lossless size as 14-bit fields plus one', () => {
    expect(size(webpFile(vp8lChunk(1, 1)))).toEqual({ width: 1, height: 1 });
    expect(size(webpFile(vp8lChunk(16384, 16384)))).toEqual({ width: 16384, height: 16384 });
    expect(size(webpFile(vp8lChunk(300, 70)))).toEqual({ width: 300, height: 70 });
  });

  it('reports the larger of the VP8X canvas and the frame, width and height apart', () => {
    expect(size(webpFile(vp8xChunk(16, 16), vp8Chunk(4096, 4096)))).toEqual({ width: 4096, height: 4096 });
    expect(size(webpFile(vp8xChunk(16, 16), vp8lChunk(4096, 4096)))).toEqual({ width: 4096, height: 4096 });
    expect(size(webpFile(vp8xChunk(4096, 4096), vp8Chunk(16, 16)))).toEqual({ width: 4096, height: 4096 });
    expect(size(webpFile(vp8xChunk(4096, 16), vp8Chunk(16, 4096)))).toEqual({ width: 4096, height: 4096 });
    expect(size(webpFile(vp8xChunk(16, 4096), vp8Chunk(4096, 16)))).toEqual({ width: 4096, height: 4096 });
  });

  it('reads animation frames: the frame header and the image data inside it count', () => {
    expect(size(webpFile(vp8xChunk(16, 16), anmfChunk(16, 16, vp8Chunk(16, 16))))).toEqual({ width: 16, height: 16 });
    expect(size(webpFile(vp8xChunk(16, 16), anmfChunk(2048, 8, vp8Chunk(8, 8))))).toEqual({ width: 2048, height: 16 });
    expect(size(webpFile(vp8xChunk(16, 16), anmfChunk(8, 2048, vp8Chunk(8, 8))))).toEqual({ width: 16, height: 2048 });
    expect(size(webpFile(vp8xChunk(16, 16), anmfChunk(8, 8, vp8Chunk(3000, 8))))).toEqual({ width: 3000, height: 16 });
    expect(size(webpFile(vp8xChunk(16, 16), anmfChunk(8, 8, vp8lChunk(8, 3000))))).toEqual({ width: 16, height: 3000 });
    expect(size(webpFile(vp8xChunk(16, 16), anmfChunk(8, 8, vp8Chunk(8, 8)), anmfChunk(8, 8, vp8Chunk(700, 600))))).toEqual({ width: 700, height: 600 });
  });

  it('skips other chunks, including an odd-length one that is padded', () => {
    const alph = riffChunk('ALPH', [1, 2, 3]);
    expect(alph).toHaveLength(12);
    expect(size(webpFile(vp8xChunk(8, 8), alph, vp8Chunk(64, 32), riffChunk('EXIF', [1])))).toEqual({ width: 64, height: 32 });
  });

  it('refuses bytes that are not a WebP', () => {
    expect(size(pngBytes(8, 8)).error).toMatch(/not a WebP/);
    expect(size(new Uint8Array(0)).error).toMatch(/not a WebP/);
    expect(size(webpFile(vp8Chunk(8, 8)).slice(0, 11)).error).toMatch(/not a WebP/);
    const riffx = webpFile(vp8Chunk(8, 8));
    riffx[3] = 0x58;
    expect(size(riffx).error).toMatch(/bad RIFF header/);
    const webpx = webpFile(vp8Chunk(8, 8));
    webpx[11] = 0x58;
    expect(size(webpx).error).toMatch(/bad RIFF header/);
    expect(imageSize(cat(webpFile(vp8Chunk(8, 8)), new Array(20).fill(0)), 'image/png').error).toMatch(/not a PNG/);
  });

  it('refuses a file with no image data, an unknown first chunk, or nothing after the header', () => {
    expect(size(webpFile(vp8xChunk(8, 8))).error).toMatch(/no VP8 or VP8L image data/);
    expect(size(webpFile(vp8xChunk(8, 8), riffChunk('ALPH', [1, 2]))).error).toMatch(/no VP8 or VP8L image data/);
    expect(size(webpFile()).error).toMatch(/no VP8 or VP8L image data/);
    expect(size(webpFile(riffChunk('ABCD', new Array(12).fill(0)))).error).toMatch(/unknown first chunk/);
    expect(size(webpFile(riffChunk('ALPH', new Array(12).fill(0)), vp8Chunk(8, 8))).error).toMatch(/unknown first chunk/);
  });

  it('refuses malformed frame headers', () => {
    const noStartCode = webpFile(vp8Chunk(8, 8));
    noStartCode[23] ^= 0xff; // data starts at 20; the start code is data[3..5]
    expect(size(noStartCode).error).toMatch(/VP8 frame header is truncated or invalid/);
    for (const i of [24, 25]) {
      const bad = webpFile(vp8Chunk(8, 8));
      bad[i] ^= 0xff;
      expect(size(bad).error, `byte ${i}`).toMatch(/VP8 frame header/);
    }
    expect(size(webpFile(riffChunk('VP8 ', new Array(9).fill(0)))).error).toMatch(/VP8 frame header/);
    const badSig = webpFile(vp8lChunk(8, 8));
    badSig[20] = 0x2e;
    expect(size(badSig).error).toMatch(/VP8L header is truncated or invalid/);
    expect(size(webpFile(riffChunk('VP8L', [0x2f, 0, 0, 0]))).error).toMatch(/VP8L header/);
    expect(size(webpFile(riffChunk('VP8X', new Array(9).fill(0)), vp8Chunk(8, 8))).error).toMatch(/VP8X header is truncated/);
  });

  it('refuses chunk lengths that run past the end of the file, and a truncated chunk header', () => {
    for (const length of [0x7fffffff, 0xffffffff, 1000]) {
      const bad = webpFile(vp8xChunk(8, 8), vp8Chunk(8, 8));
      const at = 12 + 18 + 4; // the second chunk's length word
      new DataView(bad.buffer).setUint32(at, length, true);
      expect(size(bad).error, `${length}`).toMatch(/VP8 chunk length \d+ overruns the file/);
    }
    const tail = cat(webpFile(vp8Chunk(8, 8)), [1, 2, 3]);
    expect(size(tail).error).toMatch(/truncated chunk header/);
    const exact = webpFile(vp8Chunk(8, 8));
    expect(size(exact)).toEqual({ width: 8, height: 8 });
  });

  it('refuses malformed animation frames and a nested canvas', () => {
    expect(size(webpFile(vp8xChunk(8, 8), riffChunk('ANMF', new Array(15).fill(0)))).error).toMatch(/animation frame is truncated/);
    expect(size(webpFile(vp8xChunk(8, 8), anmfChunk(8, 8, anmfChunk(8, 8, vp8Chunk(8, 8))))).error).toMatch(/animation frame is truncated/);
    expect(size(webpFile(vp8xChunk(8, 8), anmfChunk(8, 8, vp8xChunk(8, 8)))).error).toMatch(/VP8X header is truncated/);
    // an inner chunk that overruns its animation frame, not just the file
    const inner = vp8Chunk(8, 8);
    new DataView(inner.buffer).setUint32(4, 40, true);
    expect(size(webpFile(vp8xChunk(8, 8), anmfChunk(8, 8, inner), riffChunk('PAD ', new Array(60).fill(0)))).error).toMatch(/overruns the file/);
    expect(size(webpFile(vp8xChunk(8, 8), anmfChunk(8, 8))).error).toMatch(/no VP8 or VP8L image data/);
  });

  it('refuses a zero lossy dimension and formats other than PNG or WebP', () => {
    expect(size(webpFile(vp8Chunk(0, 8))).error).toMatch(/zero dimension/);
    expect(size(webpFile(vp8Chunk(8, 0xc000))).error).toMatch(/zero dimension/);
    expect(imageSize(new Uint8Array(40), 'image/jpeg').error).toMatch(/use PNG or WebP/);
    expect(imageSize(new Uint8Array(40), undefined).error).toMatch(/not a shipped texture format/);
  });
});
