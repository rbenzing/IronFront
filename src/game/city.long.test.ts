import {describe, expect, it} from 'vitest';
import {buildingAt, generateCities, type CityPlan, type CityWorld} from './city';

const slope = (w: CityWorld, x: number, y: number) => {
  const d = w.cell / 2;
  return Math.hypot((w.elevationAt(x + d, y) - w.elevationAt(x - d, y)) / w.cell, (w.elevationAt(x, y + d) - w.elevationAt(x, y - d)) / w.cell);
};

// Slow (about a second): kept out of the fast suite, run by `npm run test:long`.
const flat = (w: number, h: number, p: {cell: number; pitch: number}): CityWorld => ({
  width: w, height: h, ...p, terrainAt: () => 'grass', elevationAt: () => 0, keepOut: [],
});

describe('generateCities: the building cap', () => {
  it('stops at 65,535 buildings so id + 1 fits in the occupancy grid: no wrap, the last building is found, the plan still agrees with its list', () => {
    // 33200 square, cell 8 / pitch 24, seed 3 (recorded): filling the world takes more than 65,535 buildings (one city per
    // site, about 27 each) and the cap stops it at exactly 65,535. A cap of 65,536 ends at 65,536 here, a lower cap or a
    // cap that refuses the last fitting city ends below, and no cap at all wraps id + 1 to 0. Reason for the cost: 65,535
    // buildings need about 2,450 city sites, so the world cannot be smaller; the sampling is the time.
    const w = flat(33200, 33200, {cell: 8, pitch: 24}), plan = generateCities(3, w);
    const n = plan.buildings.length, last = plan.buildings[n - 1];
    expect(n).toBe(0xffff);
    expect(plan.buildings.every((b, i) => b.id === i)).toBe(true);
    let top = 0, occupied = 0;
    for (let i = 0; i < plan.occupancy.length; i++) { const v = plan.occupancy[i]; if (v) { occupied++; if (v > top) top = v; } }
    expect(top).toBe(n);
    expect(buildingAt(plan, (last.rect[0] + last.rect[2]) / 2, (last.rect[1] + last.rect[3]) / 2)).toBe(n - 1);
    expect(occupied).toBe(plan.buildings.reduce((sum, b) => sum + (b.rect[2] - b.rect[0]) / 8 * ((b.rect[3] - b.rect[1]) / 8), 0));
  });
});

/**
 * Independent oracle for the street graph: the number of street networks, and the number of connected open
 * regions that hold a street. A region is street nodes plus free pitch cells (inside the world with the one-cell
 * margin, off keepOut, every cell-spaced sample buildable and not steeper than the limit, and not a lot).
 * Every region should hold exactly one network. (Duplicated from city.test.ts: two test files cannot share a
 * helper without a third file, which this package's scope does not allow.)
 */
function joins(w: CityWorld, p: CityPlan) {
  const cols = Math.ceil(w.width / w.pitch), rows = Math.ceil(w.height / w.pitch), cpp = Math.round(w.pitch / w.cell), oc = Math.ceil(w.width / w.cell);
  const flood = (pass: (i: number) => boolean, onNode: (i: number, id: number) => void) => {
    const lab = new Int32Array(cols * rows);
    let n = 0;
    for (let s = 0; s < lab.length; s++) {
      if (lab[s] || !pass(s)) continue;
      n++; lab[s] = n;
      const st = [s];
      while (st.length) {
        const c = st.pop() as number, x = c % cols, y = (c - x) / cols;
        onNode(c, n);
        for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          const k = ny * cols + nx;
          if (!lab[k] && pass(k)) { lab[k] = n; st.push(k); }
        }
      }
    }
    return {lab, n};
  };
  const nets = flood(i => p.streetNodes[i] === 1, () => undefined);
  const free = (i: number) => {
    const cx = i % cols, cy = (i - cx) / cols;
    if (cx < 1 || cy < 1 || (cx + 1) * w.pitch + w.cell > w.width || (cy + 1) * w.pitch + w.cell > w.height) return false;
    const x0 = cx * w.pitch, y0 = cy * w.pitch;
    for (const k of w.keepOut) {
      const dx = k.x - Math.min(Math.max(k.x, x0), x0 + w.pitch), dy = k.y - Math.min(Math.max(k.y, y0), y0 + w.pitch);
      if (dx * dx + dy * dy <= k.radius * k.radius) return false;
    }
    for (let j = 0; j <= cpp; j++) for (let k = 0; k <= cpp; k++) {
      const x = x0 + k * w.cell, y = y0 + j * w.cell, t = w.terrainAt(x, y);
      if (t === 'water' || t === 'shore' || t === 'mud' || slope(w, x, y) > 0.3) return false;
    }
    for (let j = 0; j < cpp; j++) for (let k = 0; k < cpp; k++) if (p.occupancy[(cy * cpp + j) * oc + cx * cpp + k]) return false;
    return true;
  };
  const perRegion: Set<number>[] = [];
  flood(i => p.streetNodes[i] === 1 || free(i), (i, id) => { if (nets.lab[i]) (perRegion[id] ??= new Set()).add(nets.lab[i]); });
  return {networks: nets.n, regions: perRegion.filter(Boolean).length, extra: perRegion.reduce((a, s) => a + s.size - 1, 0)};
}

const watery = (water: (x: number, y: number) => boolean, width = 4960, height = 3600): CityWorld => ({
  ...flat(width, height, {cell: 8, pitch: 32}), terrainAt: (x, y) => (water(x, y) ? 'water' : 'grass'),
});
const ring = (cx: number, cy: number) => (x: number, y: number) => { const d = Math.hypot(x - cx, y - cy); return d >= 560 && d < 640; };

describe('generateCities: every city that can be joined is joined (seed sweep)', () => {
  it('leaves one street network per connected open region in every named world, for seeds 1..30', () => {
    const worlds: [string, CityWorld][] = [
      ['river x 2400..2500', watery(x => x >= 2400 && x < 2500)],
      ['river y 1700..1800', watery((_x, y) => y >= 1700 && y < 1800)],
      ['two rivers', watery(x => (x >= 1600 && x < 1680) || (x >= 3300 && x < 3380))],
      ['diagonal river', watery((x, y) => Math.abs(x - y - 800) < 60)],
      ['moat', watery(ring(3200, 1600))],
      ['two moats', watery((x, y) => ring(3200, 1600)(x, y) || ring(1300, 2200)(x, y))],
      ['large 2480x1800 river', watery(x => x >= 1200 && x < 1280, 2480, 1800)],
      ['narrow river x 2410..2430', watery(x => x >= 2410 && x < 2430)],
    ];
    let split = 0;
    for (const [name, w] of worlds) for (let seed = 1; seed <= 30; seed++) {
      const r = joins(w, generateCities(seed, w));
      expect(r.networks, `${name} seed ${seed}: networks vs open regions`).toBe(r.regions);
      if (r.regions > 1) split++;
    }
    expect(split, 'worlds that really are split').toBeGreaterThan(150);
  }, 60000);
});

describe('generateCities: the limits are exact', () => {
  it('accepts a world of exactly 2^26 occupancy cells (8192 x 8192 at cell 1)', () => {
    const plan = generateCities(1, flat(8192, 8192, {cell: 1, pitch: 3}));
    expect(plan.occupancy.length).toBe(2 ** 26);
    expect(plan.buildings.length).toBeGreaterThan(1000);
  }, 60000);

  it('accepts a world of exactly 2^20 candidate sites (655,360 x 640 at cell 640 / pitch 1920) and builds nothing there, as no city fits', () => {
    const plan: CityPlan = generateCities(1, flat(640 * 2 ** 20, 640, {cell: 640, pitch: 1920}));
    expect(plan.buildings).toHaveLength(0);
    expect(plan.occupancy.length).toBe(2 ** 20);
  }, 60000);
});
