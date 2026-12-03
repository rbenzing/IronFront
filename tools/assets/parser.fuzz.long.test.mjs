// The exhaustive leaf sweep of the asset parser's hostile-input proof (WP-048): every leaf of the tank file's JSON swapped
// for each of four hostile values, so every case must parse or throw GlbError. About 3,400 cases and a second or more of
// work, which is why it lives in the long suite; parser.fuzz.test.mjs sweeps the same leaves once each in the fast suite.
import { describe, expect, it } from 'vitest';
import { SWAPS, exercise, packSwapped, swapPaths } from './fuzzSupport.mjs';

describe('parseGlb exhaustive leaf sweep on tank-generic.glb', () => {
  it('survives every JSON leaf swapped for each of four hostile values', () => {
    let cases = 0;
    for (const p of swapPaths()) {
      for (const swap of SWAPS) {
        exercise(`swap ${p.join('.')} -> ${JSON.stringify(swap)}`, packSwapped(p, swap));
        cases += 1;
      }
    }
    expect(cases).toBeGreaterThan(500);
  });
});
