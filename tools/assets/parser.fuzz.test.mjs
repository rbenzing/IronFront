// A seeded fuzz of the real tank file against the parser: whatever the bytes,
// parseGlb must return a model or throw GlbError, and the helpers must work on
// anything it returns. Small and fast on purpose (a few hundred cases); the case
// mix covers byte flips, truncation, header words, JSON value swaps and raw
// JSON text corruption.
import { describe, expect, it } from 'vitest';
import { packGlb } from './fixtures.mjs';
import { SWAPS, dv, exercise, jsonLength, leafPaths, packSwapped, swapPaths, tank, tankBin, tankJson } from './fuzzSupport.mjs';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HOSTILE = [
  -1, 0.5, 2 ** 31, 2 ** 53, 1e39, 1e308, null, true, '', 'x', 'VEC3', '__proto__', [], [[]], [0], [1e39, 0, 0, 1], {}, { toString: 1 },
  { valueOf: 1, toString: 1 }, { length: 3 },
];

describe('parseGlb fuzz on tank-generic.glb', () => {
  it('starts from a file that parses', () => {
    expect(exercise('baseline', tank)).toBe('accepted');
  });

  it('survives byte overwrites, truncations and header words', () => {
    const rand = mulberry32(0x48a11);
    const ri = (n) => Math.floor(rand() * n);
    let rejected = 0;
    for (let i = 0; i < 100; i++) {
      const b = tank.slice();
      for (let k = 0, n = 1 + ri(6); k < n; k++) {
        const at = rand() < 0.6 ? ri(20 + jsonLength + 8) : ri(b.length);
        b[at] = rand() < 0.5 ? b[at] ^ (1 << ri(8)) : ri(256);
      }
      if (exercise(`overwrite#${i}`, b) === 'rejected') rejected += 1;
    }
    for (let i = 0; i < 60; i++) {
      const len = rand() < 0.3 ? ri(64) : ri(tank.length);
      const b = tank.slice(0, len);
      if (i % 2 === 1 && len >= 12) dv(b).setUint32(8, len, true);
      exercise(`truncate#${i}@${len}`, b);
    }
    const words = [0, 1, 4, 8, 12, 0x7fffffff, 0x80000000, 0xffffffff, 0xfffffffc, tank.length, tank.length + 4, jsonLength + 4, jsonLength - 4];
    const slots = [4, 8, 12, 16, 20 + jsonLength, 24 + jsonLength];
    for (let i = 0; i < 60; i++) {
      const b = tank.slice();
      dv(b).setUint32(slots[ri(slots.length)], words[ri(words.length)], true);
      exercise(`word#${i}`, b);
    }
    expect(rejected).toBeGreaterThan(10); // the mutations do reach the checks
  });

  it('survives JSON value swaps (hostile values at random places)', () => {
    const rand = mulberry32(0x7e57);
    const ri = (n) => Math.floor(rand() * n);
    let rejected = 0;
    for (let i = 0; i < 250; i++) {
      const j = structuredClone(tankJson);
      const targets = leafPaths(j).filter((p) => p.length > 0);
      for (let k = 0, n = 1 + ri(3); k < n; k++) {
        const p = targets[ri(targets.length)];
        try {
          let at = j;
          for (const key of p.slice(0, -1)) at = at[key];
          at[p[p.length - 1]] = structuredClone(HOSTILE[ri(HOSTILE.length)]);
        } catch {
          // an earlier swap replaced a parent with a primitive
        }
      }
      if (exercise(`json#${i}`, packGlb(j, tankBin)) === 'rejected') rejected += 1;
    }
    expect(rejected).toBeGreaterThan(100);
  });

  it('survives every JSON leaf swapped for one of four hostile values (the full leaf x value product is in parser.fuzz.long.test.mjs)', () => {
    // Every leaf is swept once, the hostile value rotating with the leaf's position, so each value meets a quarter of the leaves.
    const paths = swapPaths();
    paths.forEach((p, i) => {
      const swap = SWAPS[i % SWAPS.length];
      exercise(`swap ${p.join('.')} -> ${JSON.stringify(swap)}`, packSwapped(p, swap));
    });
    expect(paths.length).toBeGreaterThan(500);
  });

  it('survives raw JSON text corruption inside a valid container', () => {
    const rand = mulberry32(0xc0ffee);
    const ri = (n) => Math.floor(rand() * n);
    const text = JSON.stringify(tankJson);
    const tokens = ['{', '}', '[', ']', ',', ':', '-', '1e999', 'null', '"', '\\', '\\ud800', '9007199254740993', '{"toString":0}', '['.repeat(3000)];
    for (let i = 0; i < 80; i++) {
      let t = text;
      for (let k = 0, n = 1 + ri(3); k < n; k++) {
        const at = ri(t.length);
        const tok = tokens[ri(tokens.length)];
        t = t.slice(0, at) + tok + t.slice(at + (rand() < 0.5 ? 0 : 1 + ri(6)));
      }
      const payload = new TextEncoder().encode(t);
      const padded = new Uint8Array(Math.ceil(payload.length / 4) * 4).fill(0x20);
      padded.set(payload);
      const out = new Uint8Array(12 + 8 + padded.length + 8 + tankBin.length);
      const d = dv(out);
      d.setUint32(0, 0x46546c67, true);
      d.setUint32(4, 2, true);
      d.setUint32(8, out.length, true);
      d.setUint32(12, padded.length, true);
      d.setUint32(16, 0x4e4f534a, true);
      out.set(padded, 20);
      d.setUint32(20 + padded.length, tankBin.length, true);
      d.setUint32(24 + padded.length, 0x004e4942, true);
      out.set(tankBin, 28 + padded.length);
      exercise(`text#${i}`, out);
    }
  });
});
