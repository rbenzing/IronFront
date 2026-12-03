import {describe, expect, it} from 'vitest';
import {buildingAt, CITY_GENERATOR_VERSION, generateCities, type Building, type CityPlan, type CityWorld} from './city';
import {catalog} from './engine';
import {footprint} from './geometry';
import {randomTerrain, setTerrain, terrainAt as globalTerrainAt, activeTerrain, type TerrainType} from './terrain';

const A = {cell: 8, pitch: 32};
const B = {cell: 10, pitch: 40};

// The limits the generator documents. They are repeated here on purpose: the test is an independent oracle.
const SLOPE_LIMIT = 0.3;
const INSET_CELLS = 1;   // lot inset: a building is its lot shrunk by one cell per side
const GAP_CELLS = 2;     // so two buildings are at least two cells apart
const STREET_MARGIN = 24; // clear street width must be the widest ground footprint plus this

/** Widest ground unit, derived from the catalog (infantry and vehicles). */
const groundWidth = Math.max(...Object.values(catalog).filter(i => i.domain === 'infantry' || i.domain === 'vehicle').map(i => footprint(i.kind).width));
const NEED = groundWidth + STREET_MARGIN;
const HEIGHT_RANGE = {dense: [22, 40], mid: [12, 22], house: [5, 8], landmark: [40, 60]} as const;
const HP_PER_100_AREA = {dense: 36, mid: 28, house: 20, landmark: 60} as const;
const HEIGHT_FLOOR = 5;   // the lowest class height range starts at 5 (house)

const flat = (w: number, h: number, p = A, over: Partial<CityWorld> = {}): CityWorld => ({
  width: w, height: h, ...p, terrainAt: () => 'grass', elevationAt: () => 0, keepOut: [], ...over,
});

/** Water south, a lake, mud, a cliff band (slope 0.67) and gentle rolling ground: every rejection rule is live. */
const rich = (p = A): CityWorld => ({
  width: 2480, height: 1800, ...p, keepOut: [{x: 400, y: 400, radius: 220}],
  terrainAt: (x, y): TerrainType => {
    if (y >= 1560 || (x - 900) ** 2 + (y - 700) ** 2 < 150 ** 2) return 'water';
    if (y >= 1520) return 'shore';
    if (((x - 1800) / 160) ** 2 + ((y - 900) / 100) ** 2 < 1) return 'mud';
    return x > 2200 ? 'rock' : 'grass';
  },
  elevationAt: (x, y) => 3 * Math.sin(x / 90) * Math.cos(y / 110) + 40 * Math.min(1, Math.max(0, (x - 1200) / 60)),
});
const slopeOf = (w: CityWorld, x: number, y: number) => {
  const d = w.cell / 2;
  return Math.hypot((w.elevationAt(x + d, y) - w.elevationAt(x - d, y)) / w.cell, (w.elevationAt(x, y + d) - w.elevationAt(x, y - d)) / w.cell);
};

const fnv = (plan: CityPlan) => {
  let h = 0x811c9dc5;
  const feed = (n: number) => { h = Math.imul(h ^ n, 0x01000193) >>> 0; };
  for (const ch of `${plan.width}x${plan.height}${JSON.stringify(plan.buildings)}`) feed(ch.charCodeAt(0));
  plan.streetNodes.forEach(feed);
  plan.occupancy.forEach(feed);
  return h.toString(16).padStart(8, '0');
};
const dims = (w: CityWorld) => ({
  occCols: Math.ceil(w.width / w.cell), occRows: Math.ceil(w.height / w.cell),
  nodeCols: Math.ceil(w.width / w.pitch), nodeRows: Math.ceil(w.height / w.pitch),
});


/** Deep equality of two plans. Typed arrays are compared by hand: toEqual is far too slow on 100k-element grids. */
const sameArray = (a: ArrayLike<number>, b: ArrayLike<number>) => a.length === b.length && Array.prototype.every.call(a, (v: number, i: number) => v === b[i]);
const expectSame = (a: CityPlan, b: CityPlan) => {
  expect([a.version, a.width, a.height, a.cell, a.pitch]).toEqual([b.version, b.width, b.height, b.cell, b.pitch]);
  expect(a.buildings).toEqual(b.buildings);
  expect(sameArray(a.occupancy, b.occupancy), 'occupancy equal').toBe(true);
  expect(sameArray(a.streetNodes, b.streetNodes), 'streetNodes equal').toBe(true);
};
const isSame = (a: CityPlan, b: CityPlan) => JSON.stringify(a.buildings) === JSON.stringify(b.buildings) && sameArray(a.occupancy, b.occupancy) && sameArray(a.streetNodes, b.streetNodes);

const memo = new Map<string, CityPlan>();
const planOf = (key: string, seed: number, w: CityWorld) => {
  const k = `${key}/${seed}`;
  let p = memo.get(k);
  if (!p) { p = generateCities(seed, w); memo.set(k, p); }
  return p;
};
const SEEDS = [1, 2, 3, 4];
const CASES = [['A', A], ['B', B]] as const;
const eachPlan = (fn: (plan: CityPlan, w: CityWorld, label: string) => void) => {
  for (const [name, p] of CASES) for (const seed of SEEDS) {
    const w = rich(p), plan = planOf(`rich${name}`, seed, w);
    expect(plan.buildings.length, `${name} seed ${seed} has a city`).toBeGreaterThan(0);
    fn(plan, w, `${name} seed ${seed}`);
  }
};

describe('generateCities: shape and parameters', () => {
  it('returns the version, the given cell and pitch, and grids of the documented size (A and B, sizes that do not divide)', () => {
    for (const p of [A, B]) {
      const w = flat(1003, 777, p), plan = generateCities(1, w), d = dims(w);
      expect(plan.version).toBe(CITY_GENERATOR_VERSION);
      expect([plan.cell, plan.pitch]).toEqual([p.cell, p.pitch]);
      expect([plan.width, plan.height]).toEqual([1003, 777]);
      expect(plan.occupancy.length).toBe(d.occCols * d.occRows);
      expect(plan.streetNodes.length).toBe(d.nodeCols * d.nodeRows);
    }
    expect(dims(flat(1003, 777)).occCols).toBe(126);
  });

  it('throws a clear Error for invalid parameters', () => {
    expect(() => generateCities(1, flat(500, 500, {cell: 8, pitch: 30}))).toThrow(/pitch.*multiple of cell/);
    expect(() => generateCities(1, flat(500, 500, {cell: 8, pitch: 0}))).toThrow(/pitch/);
    expect(() => generateCities(1, flat(500, 500, {cell: -8, pitch: 32}))).toThrow(/cell/);
    expect(() => generateCities(1, flat(0, 500))).toThrow(/width/);
    expect(() => generateCities(1, flat(500, Infinity))).toThrow(/height/);
    expect(() => generateCities(1, flat(NaN, 500))).toThrow(/width/);
    expect(() => generateCities(1, flat(500, 500, A, {keepOut: [{x: 0, y: 0, radius: -1}]}))).toThrow(/keepOut/);
    expect(() => generateCities(1, flat(500, 500, A, {keepOut: [{x: Infinity, y: 0, radius: 5}]}))).toThrow(/keepOut/);
    expect(() => generateCities(1, flat(500, 500, A, {keepOut: [{x: 0, y: 0, radius: Infinity}]}))).toThrow(/keepOut/);
    expect(() => generateCities(1, flat(500, 500, A, {keepOut: [{x: 0, y: 0, radius: 0}]}))).not.toThrow(); // a zero radius is a point, not an error
  });

  it('refuses a pitch under three cells (a lot inset by a cell per side would leave no building), however the pair is scaled', () => {
    for (const [cell, pitch] of [[16, 16], [8, 8], [8, 16], [32, 32], [16, 32], [2.5, 5], [0.5, 1], [10, 20]]) {
      expect(() => generateCities(0, flat(640, 640, {cell, pitch})), `${cell}/${pitch}`).toThrow(/pitch.*at least 3 cells/);
    }
    expect(() => generateCities(0, flat(640, 640, {cell: 16, pitch: 48}))).not.toThrow();
  });

  it('measures "a multiple of cell" with floating point tolerance: 0.1 / 0.3 behaves like 0.1 / 0.4, and a real fraction is still refused', () => {
    const three = generateCities(1, flat(64, 64, {cell: 0.1, pitch: 0.3})), four = generateCities(1, flat(64, 64, {cell: 0.1, pitch: 0.4}));
    expect(three.buildings.length).toBeGreaterThan(0);
    expect(four.buildings.length).toBeGreaterThan(0);
    expect(three.occupancy.length).toBe(640 * 640);
    expect(() => generateCities(1, flat(64, 64, {cell: 0.1, pitch: 0.35}))).toThrow(/multiple of cell/);
    expect(() => generateCities(1, flat(500, 500, {cell: 8, pitch: 36}))).toThrow(/multiple of cell/);
  });

  it('refuses a world too large to allocate, or with too many candidate sites, with an Error that names the size', () => {
    let err: unknown;
    try { generateCities(1, flat(1e6, 1e6, {cell: 1, pitch: 4})); } catch (e) { err = e; }
    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(RangeError);
    expect((err as Error).message).toMatch(/1000000 x 1000000.*occupancy cells/);
    expect(() => generateCities(1, flat(1e9, 1e9, {cell: 1e6, pitch: 3e6}))).toThrow(/1000000000 x 1000000000.*candidate sites/);
    expect(() => generateCities(1, flat(1e4, 1e4, {cell: 1, pitch: 4}))).toThrow(/occupancy cells/); // 1e8 cells, just over the 2^26 limit
  });

  it('draws both limits exactly: one occupancy cell or one candidate site over is refused (the world exactly at each limit is accepted in city.long.test.ts)', () => {
    const tiny = {cell: 1, pitch: 3}, wide = {cell: 640, pitch: 1920};
    expect(() => generateCities(1, flat(8193, 8192, tiny))).toThrow(/occupancy cells/);       // 2^26 + 8192 cells
    expect(() => generateCities(1, flat(8192.5, 8192, tiny))).toThrow(/occupancy cells/);     // the partial last column counts (ceil)
    expect(() => generateCities(1, flat(640 * (2 ** 20 + 1), 640, wide))).toThrow(/candidate sites/);
    expect(() => generateCities(1, flat(640 * 2 ** 20 + 1, 640, wide))).toThrow(/candidate sites/); // the partial last site counts (ceil)
  });

  it('never produces a degenerate building on any accepted cell / pitch pair: a rect of at least one whole cell each way, a finite base, found by buildingAt', () => {
    const pairs: [number, number, number, number][] = [ // cell, pitch, width, height
      [8, 24, 1280, 960], [8, 32, 1280, 960], [10, 30, 1280, 960], [10, 40, 1280, 960], [4, 12, 1280, 960], [16, 48, 1280, 960],
      [4, 32, 1280, 960], [2.5, 10, 1280, 960], [0.5, 2, 640, 640], [0.5, 1.5, 640, 640], [0.1, 0.3, 64, 64], [0.1, 0.4, 64, 64],
    ];
    let seen = 0;
    for (const [cell, pitch, width, height] of pairs) for (const seed of [1, 2]) {
      const plan = generateCities(seed, flat(width, height, {cell, pitch})), occCols = Math.ceil(width / cell);
      let cells = 0;
      for (const b of plan.buildings) {
        const [x0, y0, x1, y1] = b.rect, tag = `${cell}/${pitch} seed ${seed} #${b.id}`;
        expect(x1 - x0, `${tag} width`).toBeGreaterThanOrEqual(cell * (1 - 1e-9));
        expect(y1 - y0, `${tag} depth`).toBeGreaterThanOrEqual(cell * (1 - 1e-9));
        expect(Number.isFinite(b.base), `${tag} base`).toBe(true);
        expect(b.height, `${tag} height`).toBeGreaterThanOrEqual(HEIGHT_FLOOR);
        expect(buildingAt(plan, (x0 + x1) / 2, (y0 + y1) / 2), `${tag} found`).toBe(b.id);
        cells += Math.round((x1 - x0) / cell) * Math.round((y1 - y0) / cell);
        seen++;
      }
      expect(plan.occupancy.filter(v => v > 0).length, `${cell}/${pitch} seed ${seed} occupied cells`).toBe(cells);
      expect(plan.occupancy.length).toBe(occCols * Math.ceil(height / cell));
    }
    expect(seen).toBeGreaterThan(300);
  });

  it('normalises seeds deterministically: fractions truncate, negatives wrap, 0 and NaN mean 1', () => {
    const w = flat(1000, 800);
    expectSame(generateCities(2.9, w), generateCities(2, w));
    expectSame(generateCities(-1, w), generateCities(4294967295, w));
    expectSame(generateCities(0, w), generateCities(1, w));
    expectSame(generateCities(NaN, w), generateCities(1, w));
    expect(isSame(generateCities(2, w), generateCities(1, w))).toBe(false);
  });

  it('returns a correctly sized all-zero plan when nothing can be built', () => {
    const w = flat(2000, 1500);
    const cases: CityWorld[] = [
      {...w, terrainAt: () => 'water'},
      {...w, terrainAt: () => 'shore'},
      {...w, terrainAt: () => 'mud'},
      {...w, elevationAt: x => x * 2},                                  // slope 2 everywhere
      {...w, keepOut: [{x: 1000, y: 750, radius: 2000}]},
      flat(100, 100),                                                    // smaller than any city
    ];
    for (const c of cases) {
      const plan = generateCities(3, c), d = dims(c);
      expect(plan.buildings).toHaveLength(0);
      expect([plan.width, plan.height]).toEqual([c.width, c.height]);
      expect(plan.occupancy.length).toBe(d.occCols * d.occRows);
      expect(plan.streetNodes.length).toBe(d.nodeCols * d.nodeRows);
      expect(plan.occupancy.every(v => v === 0) && plan.streetNodes.every(v => v === 0)).toBe(true);
    }
  });
});

describe('generateCities: determinism', () => {
  it('gives deeply equal plans on repeated and on interleaved calls (A, B, A)', () => {
    const w = rich(), v = rich(B);
    const first = generateCities(7, w);
    generateCities(8, v);
    const second = generateCities(7, w);
    expectSame(second, first);
    expect(isSame(generateCities(8, w), first)).toBe(false);
    expect(generateCities(7, w).buildings.length).toBeGreaterThan(0);
  });

  it('does not consume or depend on the module-global terrain layout or any hidden state', () => {
    const w = flat(1000, 800), before = generateCities(5, w), layout = activeTerrain();
    setTerrain(randomTerrain(99));
    try { expectSame(generateCities(5, w), before); } finally { setTerrain(layout); }
  });

  it('pins golden hashes of the whole plan for two seeds', () => {
    expect(fnv(generateCities(1, rich()))).toBe('3b7adb66');
    expect(fnv(generateCities(2, rich()))).toBe('a15dbf7f');
  });
});

describe('generateCities: injected samplers only', () => {
  it('an all-water injected world gives no buildings while the active layout is land', () => {
    expect(globalTerrainAt(300, 300)).toBe('grass');
    expect(generateCities(3, flat(2000, 1500, A, {terrainAt: () => 'water'})).buildings).toHaveLength(0);
    expect(generateCities(3, flat(2000, 1500)).buildings.length).toBeGreaterThan(0);
  });

  it('an injected land world is built even where the active layout says water, and only there when injected so', () => {
    expect(globalTerrainAt(600, 1400)).toBe('water');
    const southLand = flat(2000, 2200, A, {terrainAt: (_x, y) => (y < 1000 ? 'water' : 'grass')});
    const plan = generateCities(3, southLand);
    expect(plan.buildings.length).toBeGreaterThan(0);
    for (const b of plan.buildings) expect(b.rect[1]).toBeGreaterThanOrEqual(1000);
  });

  it('the plan follows the injected elevation: steep injected ground blocks, and base is the injected height', () => {
    expect(generateCities(3, flat(2000, 1500, A, {elevationAt: x => x})).buildings).toHaveLength(0);
    const plan = generateCities(3, flat(2000, 1500, A, {elevationAt: () => 12.5}));
    expect(plan.buildings.length).toBeGreaterThan(0);
    for (const b of plan.buildings) expect(b.base).toBe(12.5);
  });
});

describe('generateCities: placement', () => {
  it('keeps every building inside the world, on buildable gentle ground, and out of keepOut discs', () => {
    eachPlan((plan, w, label) => {
      for (const b of plan.buildings) {
        const [x0, y0, x1, y1] = b.rect;
        expect(x0 >= 0 && y0 >= 0 && x1 <= w.width && y1 <= w.height && x0 < x1 && y0 < y1, `${label} #${b.id} inside`).toBe(true);
        for (let y = y0; y <= y1; y += w.cell / 4) for (let x = x0; x <= x1; x += w.cell / 4) {
          const t = w.terrainAt(x, y);
          if (t === 'water' || t === 'shore' || t === 'mud') throw new Error(`${label} #${b.id} on ${t} at ${x},${y}`);
          if (slopeOf(w, x, y) > SLOPE_LIMIT) throw new Error(`${label} #${b.id} slope ${slopeOf(w, x, y)} at ${x},${y}`);
        }
        for (const k of w.keepOut) {
          const dx = k.x - Math.min(Math.max(k.x, x0), x1), dy = k.y - Math.min(Math.max(k.y, y0), y1);
          expect(dx * dx + dy * dy, `${label} #${b.id} keepOut`).toBeGreaterThanOrEqual(k.radius * k.radius);
        }
      }
    });
  });

  it('never overlaps two buildings and keeps at least two cells between any pair', () => {
    eachPlan((plan, w, label) => {
      const bs = plan.buildings, gap = GAP_CELLS * w.cell;
      for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
        const a = bs[i].rect, c = bs[j].rect;
        const sep = Math.max(a[0] - c[2], c[0] - a[2], a[1] - c[3], c[1] - a[3]);
        if (sep < gap) throw new Error(`${label}: #${i} and #${j} are ${sep} apart, need ${gap}`);
      }
    });
  });

  it('gives each building sane attributes (class, variant, height, hit points) and one landmark per city', () => {
    eachPlan((plan, w, label) => {
      const classes = new Set(plan.buildings.map(b => b.cls));
      expect(classes.has('landmark'), label).toBe(true);
      const maxArea = (3 * w.pitch - 2 * w.cell) ** 2; // a 3 x 3 pitch lot, inset by a cell on every side
      for (const b of plan.buildings) {
        const area = (b.rect[2] - b.rect[0]) * (b.rect[3] - b.rect[1]), [lo, hi] = HEIGHT_RANGE[b.cls];
        expect(b.height, `${label} #${b.id} height`).toBe(Math.round((lo + (hi - lo) * Math.min(1, area / maxArea)) * 2) / 2);
        expect(b.maxHp, `${label} #${b.id} hit points`).toBe(Math.max(120, Math.round(area / 100 * HP_PER_100_AREA[b.cls])));
        expect(area, `${label} #${b.id} fits a 3 x 3 lot`).toBeLessThanOrEqual(maxArea);
        expect(['dense', 'mid', 'house', 'landmark']).toContain(b.cls);
        expect(Number.isInteger(b.variant) && b.variant >= 0).toBe(true);
        expect(b.height).toBeGreaterThan(0);
        expect(b.maxHp).toBeGreaterThanOrEqual(120);
        expect(Number.isFinite(b.base)).toBe(true);
      }
      const landmarks = plan.buildings.filter(b => b.cls === 'landmark');
      const tallest = Math.max(...plan.buildings.filter(b => b.cls === 'house').map(b => b.height), 0);
      for (const l of landmarks) expect(l.height).toBeGreaterThan(tallest);
    });
  });
});

describe('generateCities: base is the lowest sampled elevation over the rect, edges included', () => {
  it('samples the far edge when the cell is a fraction (0.1 / 0.3), where a sample count that rounds down would stop one short', () => {
    const plan = generateCities(1, flat(64, 64, {cell: 0.1, pitch: 0.3}, {elevationAt: (x, y) => -0.1 * (x + y)}));
    expect(plan.buildings.length).toBeGreaterThan(10);
    for (const b of plan.buildings) expect(b.base, `#${b.id}`).toBeCloseTo(-0.1 * (b.rect[2] + b.rect[3]), 9);
  });

  it('takes the minimum at the far edge on ground that falls away, and at the near edge on ground that rises', () => {
    for (const [name, sign] of [['falling', -1], ['rising', 1]] as const) {
      const plan = generateCities(3, flat(2000, 1500, A, {elevationAt: (x, y) => sign * 0.1 * (x + y)}));
      expect(plan.buildings.length, name).toBeGreaterThan(50);
      for (const b of plan.buildings) {
        const [x0, y0, x1, y1] = b.rect;
        expect(b.base, `${name} #${b.id}`).toBeCloseTo(sign < 0 ? -0.1 * (x1 + y1) : 0.1 * (x0 + y0), 9);
      }
    }
  });
});

describe('generateCities: building class follows the distance from the city centre', () => {
  it('makes a building dense inside 0.4 of the normalised distance, mid inside 0.7, a house beyond, and the nearest lot the landmark', () => {
    const seen = {dense: 0, mid: 0, house: 0, landmark: 0};
    for (const p of [A, B]) for (let seed = 1; seed <= 40; seed++) {
      // A 640 square holds one site, so the street nodes are the one city and their box gives its size in pitch cells.
      const w = flat(640, 640, p), plan = generateCities(seed, w), {nodeCols, nodeRows} = dims(w);
      if (!plan.buildings.length) continue;
      let i0 = nodeCols, j0 = nodeRows, i1 = -1, j1 = -1;
      for (let j = 0; j < nodeRows; j++) for (let i = 0; i < nodeCols; i++) if (plan.streetNodes[j * nodeCols + i]) { i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
      const cw = i1 - i0 + 1, ch = j1 - j0 + 1;
      // A building is its lot inset evenly, so its rect centre is the lot centre.
      const dist = (b: Building) => Math.hypot(((b.rect[0] + b.rect[2]) / 2 / w.pitch - i0 - cw / 2) / (cw / 2), ((b.rect[1] + b.rect[3]) / 2 / w.pitch - j0 - ch / 2) / (ch / 2)) / Math.SQRT2;
      const nearest = Math.min(...plan.buildings.map(dist));
      for (const b of plan.buildings) {
        const d = dist(b);
        if (b.cls === 'landmark') { expect(d, `${p.pitch} seed ${seed} landmark`).toBeLessThanOrEqual(nearest + 1e-9); seen.landmark++; continue; }
        expect(d, `${p.pitch} seed ${seed} #${b.id}`).toBeGreaterThanOrEqual(nearest);
        expect(b.cls, `${p.pitch} seed ${seed} #${b.id} at ${d.toFixed(3)}`).toBe(d < 0.4 ? 'dense' : d < 0.7 ? 'mid' : 'house');
        seen[b.cls]++;
      }
    }
    expect([seen.dense > 10, seen.mid > 10, seen.house > 10, seen.landmark > 10], JSON.stringify(seen)).toEqual([true, true, true, true]);
  });
});

describe('generateCities: grids agree with the building list', () => {
  it('occupancy holds id + 1 exactly inside a rect, ids are dense and in generation order', () => {
    eachPlan((plan, w, label) => {
      const {occCols, occRows} = dims(w);
      plan.buildings.forEach((b, i) => expect(b.id, label).toBe(i));
      const expected = new Uint16Array(occCols * occRows);
      for (const b of plan.buildings) {
        for (let oy = Math.floor(b.rect[1] / w.cell) - 1; oy <= Math.ceil(b.rect[3] / w.cell) + 1; oy++) {
          for (let ox = Math.floor(b.rect[0] / w.cell) - 1; ox <= Math.ceil(b.rect[2] / w.cell) + 1; ox++) {
            const cx = (ox + 0.5) * w.cell, cy = (oy + 0.5) * w.cell;
            if (ox < 0 || oy < 0 || ox >= occCols || oy >= occRows) continue;
            if (cx >= b.rect[0] && cx < b.rect[2] && cy >= b.rect[1] && cy < b.rect[3]) {
              if (expected[oy * occCols + ox]) throw new Error(`${label}: cell covered twice`);
              expected[oy * occCols + ox] = b.id + 1;
            }
          }
        }
      }
      expect(sameArray(plan.occupancy, expected), `${label} occupancy`).toBe(true);
    });
  });

  it('buildingAt returns the id inside a rect and -1 outside every rect, outside the world, and for NaN', () => {
    const w = rich(), plan = planOf('richA', 1, w);
    for (const b of plan.buildings) {
      const [x0, y0, x1, y1] = b.rect;
      for (const [x, y] of [[x0, y0], [(x0 + x1) / 2, (y0 + y1) / 2], [x1 - 0.01, y1 - 0.01]]) expect(buildingAt(plan, x, y)).toBe(b.id);
      expect(buildingAt(plan, x1, (y0 + y1) / 2)).toBe(-1);
      expect(buildingAt(plan, (x0 + x1) / 2, y0 - w.cell)).toBe(-1);
    }
    for (const [x, y] of [[-5, 100], [100, -5], [-1e9, -1e9], [w.width + 1, 100], [100, w.height + 1], [NaN, 100], [100, NaN], [Infinity, 5], [3, 3]]) {
      expect(buildingAt(plan, x, y)).toBe(-1);
    }
    expect(buildingAt(generateCities(1, flat(100, 100)), 50, 50)).toBe(-1);
  });

  it('buildingAt agrees with rect membership at every occupancy cell centre, for both parameter pairs', () => {
    eachPlan((plan, w, label) => {
      const {occCols, occRows} = dims(w), expected = new Int32Array(occCols * occRows).fill(-1);
      for (const b of plan.buildings) {
        for (let oy = Math.floor(b.rect[1] / w.cell); oy < Math.ceil(b.rect[3] / w.cell); oy++) {
          for (let ox = Math.floor(b.rect[0] / w.cell); ox < Math.ceil(b.rect[2] / w.cell); ox++) {
            const cx = (ox + 0.5) * w.cell, cy = (oy + 0.5) * w.cell;
            if (cx >= b.rect[0] && cx < b.rect[2] && cy >= b.rect[1] && cy < b.rect[3]) expected[oy * occCols + ox] = b.id;
          }
        }
      }
      for (let oy = 0; oy < occRows; oy++) for (let ox = 0; ox < occCols; ox++) {
        const got = buildingAt(plan, (ox + 0.5) * w.cell, (oy + 0.5) * w.cell);
        if (got !== expected[oy * occCols + ox]) throw new Error(`${label}: cell ${ox},${oy} gives ${got}, rect says ${expected[oy * occCols + ox]}`);
      }
    });
  });

  it('buildingAt follows plan.occupancy, not the building list', () => {
    const w = rich(), plan = planOf('richA', 1, w), {occCols} = dims(w);
    const occupancy = Uint16Array.from(plan.occupancy);
    const cleared: number[] = [];
    occupancy.forEach((v, i) => { if (v === 1) { occupancy[i] = 0; cleared.push(i); } });
    const spare = occupancy.findIndex(v => v === 0);
    occupancy[spare] = 3; // building id 2
    const edited: CityPlan = {...plan, occupancy};
    const centre = (i: number): [number, number] => [((i % occCols) + 0.5) * w.cell, (Math.floor(i / occCols) + 0.5) * w.cell];
    expect(cleared.length).toBeGreaterThan(0);
    for (const i of cleared) expect(buildingAt(edited, ...centre(i))).toBe(-1);
    expect(buildingAt(edited, ...centre(spare))).toBe(2);
    expect(buildingAt(plan, ...centre(cleared[0]))).toBe(0);
  });

  it('buildingAt returns -1 at and beyond the world edge and for non-finite input, on a size that is not a multiple of the cell', () => {
    for (const p of [A, B]) {
      const w = flat(1003, 777, p), plan = generateCities(1, w);
      expect(plan.buildings.length).toBeGreaterThan(0);
      const last = plan.buildings[plan.buildings.length - 1];
      expect(buildingAt(plan, (last.rect[0] + last.rect[2]) / 2, (last.rect[1] + last.rect[3]) / 2)).toBe(last.id);
      const outside: [number, number][] = [
        [w.width, 100], [100, w.height], [w.width, w.height], [w.width + w.cell, w.height + w.cell], [w.width - 0.0001, w.height],
        [-0.0001, 100], [100, -0.0001], [-Infinity, 100], [100, Infinity], [NaN, NaN], [1e300, 1e300],
      ];
      for (const [x, y] of outside) expect(buildingAt(plan, x, y), `${p.cell}: ${x},${y}`).toBe(-1);
      // With every grid cell occupied, only the bounds check can answer -1: the world edge may fall inside the last partial cell.
      const full: CityPlan = {...plan, occupancy: new Uint16Array(plan.occupancy.length).fill(1)};
      for (const [x, y] of outside) expect(buildingAt(full, x, y), `full ${p.cell}: ${x},${y}`).toBe(-1);
      expect(buildingAt(full, w.width - 0.0001, w.height - 0.0001)).toBe(0);
      expect(buildingAt(full, 0, 0)).toBe(0);
      // The last partial cell column and row are still inside the world and are read without error.
      expect(buildingAt(plan, w.width - 0.0001, w.height - 0.0001)).toBeGreaterThanOrEqual(-1);
    }
  });
});

/** 4-connected components of the street grid; returns a label per node (0 = none) and the count. */
function components(plan: CityPlan, cols: number, rows: number) {
  const label = new Int32Array(cols * rows);
  let n = 0;
  for (let s = 0; s < label.length; s++) {
    if (!plan.streetNodes[s] || label[s]) continue;
    n++;
    const stack = [s];
    label[s] = n;
    while (stack.length) {
      const c = stack.pop() as number, x = c % cols, y = Math.floor(c / cols);
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const k = ny * cols + nx;
        if (plan.streetNodes[k] && !label[k]) { label[k] = n; stack.push(k); }
      }
    }
  }
  return {label, count: n};
}

describe('generateCities: streets', () => {
  it('has no street node under a building', () => {
    eachPlan((plan, w, label) => {
      const {occCols, occRows, nodeCols} = dims(w);
      for (let oy = 0; oy < occRows; oy++) for (let ox = 0; ox < occCols; ox++) {
        if (!plan.occupancy[oy * occCols + ox]) continue;
        const node = Math.floor((oy + 0.5) * w.cell / w.pitch) * nodeCols + Math.floor((ox + 0.5) * w.cell / w.pitch);
        if (plan.streetNodes[node]) throw new Error(`${label}: street node under building at cell ${ox},${oy}`);
      }
    });
  });

  it('is one connected street network for a single city (flood fill on the pitch grid), with every node reached', () => {
    for (const p of [A, B]) {
      // A 640 square holds exactly one candidate site, so a plan is at most one city.
      const w = flat(640, 640, p), {nodeCols, nodeRows} = dims(w);
      let built = 0;
      for (let seed = 1; seed <= 30; seed++) {
        const plan = generateCities(seed, w);
        if (!plan.buildings.length) continue;
        built++;
        const nodes = plan.streetNodes.reduce((s, v) => s + v, 0);
        expect(nodes, `seed ${seed}`).toBeGreaterThan(30);
        const {count, label} = components(plan, nodeCols, nodeRows);
        expect(count, `${p.cell} seed ${seed} components`).toBe(1);
        expect(label.filter(v => v === 1).length).toBe(nodes);
      }
      expect(built, `cell ${p.cell}`).toBeGreaterThanOrEqual(3);
    }
  });

  it('never leaves a stray street fragment: every connected street network is city-sized (at least 40 nodes)', () => {
    eachPlan((plan, w, label) => {
      const {nodeCols, nodeRows} = dims(w), {count, label: comp} = components(plan, nodeCols, nodeRows);
      const sizes = new Array<number>(count + 1).fill(0);
      comp.forEach(v => { sizes[v]++; });
      for (let c = 1; c <= count; c++) expect(sizes[c], `${label} component ${c}`).toBeGreaterThanOrEqual(40);
    });
  });

  it('gives every building a street along one whole side of its lot', () => {
    eachPlan((plan, w, label) => {
      const {nodeCols, nodeRows} = dims(w);
      const isStreet = (x: number, y: number) => {
        const i = Math.floor(x / w.pitch), j = Math.floor(y / w.pitch);
        return i >= 0 && j >= 0 && i < nodeCols && j < nodeRows && plan.streetNodes[j * nodeCols + i] === 1;
      };
      const off = (INSET_CELLS + 0.5) * w.cell; // half a cell beyond the lot edge
      for (const b of plan.buildings) {
        const [x0, y0, x1, y1] = b.rect;
        const along = (lo: number, hi: number, at: (t: number) => [number, number]) => {
          for (let t = lo + w.cell / 2; t < hi; t += w.cell) if (!isStreet(...at(t))) return false;
          return true;
        };
        const ok = along(x0, x1, t => [t, y0 - off]) || along(x0, x1, t => [t, y1 + off]) ||
                   along(y0, y1, t => [x0 - off, t]) || along(y0, y1, t => [x1 + off, t]);
        if (!ok) throw new Error(`${label}: building #${b.id} has no street along a side`);
      }
    });
  });

  it('is clear to at least the widest ground footprint plus a margin across every street node, on the occupancy grid', () => {
    expect(groundWidth).toBeGreaterThan(0);
    eachPlan((plan, w, label) => {
      const {occCols, occRows, nodeCols, nodeRows} = dims(w), k = w.pitch / w.cell;
      const street = (i: number, j: number) => i >= 0 && j >= 0 && i < nodeCols && j < nodeRows && plan.streetNodes[j * nodeCols + i] === 1;
      const empty = (ox: number, oy: number) => ox >= 0 && oy >= 0 && ox < occCols && oy < occRows && plan.occupancy[oy * occCols + ox] === 0;
      // Contiguous empty cells through (ox, oy) along one axis, ending at a building or the world edge.
      const run = (ox: number, oy: number, dx: number, dy: number) => {
        let n = 1;
        for (let x = ox + dx, y = oy + dy; empty(x, y); x += dx, y += dy) n++;
        for (let x = ox - dx, y = oy - dy; empty(x, y); x -= dx, y -= dy) n++;
        return n;
      };
      let measured = 0;
      for (let j = 0; j < nodeRows; j++) for (let i = 0; i < nodeCols; i++) {
        if (!street(i, j)) continue;
        for (let c = 0; c < k; c++) {
          if (street(i - 1, j) || street(i + 1, j)) { // street runs along x: measure across, along y
            const width = run(i * k + c, j * k, 0, 1); measured++;
            if (width * w.cell < NEED) throw new Error(`${label}: street node ${i},${j} clear ${width * w.cell} < ${NEED}`);
          }
          if (street(i, j - 1) || street(i, j + 1)) {
            const width = run(i * k, j * k + c, 1, 0); measured++;
            if (width * w.cell < NEED) throw new Error(`${label}: street node ${i},${j} clear ${width * w.cell} < ${NEED}`);
          }
        }
      }
      expect(measured, label).toBeGreaterThan(100);
    });
  });
});

const BIG = (p = A) => flat(4960, 3600, p); // four times today's 1240 x 900 on each side

describe('generateCities: coverage and cost', () => {
  it('builds at least one city on a flat 16x world for every seed 1..20, with grids of the documented size, and none when keepOut covers it', () => {
    const w = BIG(), counts: number[] = [];
    let plan = planOf('big', 1, w);
    for (let seed = 1; seed <= 20; seed++) {
      plan = planOf('big', seed, w);
      expect(plan.buildings.length, `seed ${seed}`).toBeGreaterThan(0);
      counts.push(plan.buildings.length);
    }
    expect(Math.min(...counts)).toBeGreaterThan(50);
    expect(plan.occupancy.byteLength + plan.streetNodes.byteLength).toBe(620 * 450 * 2 + 155 * 113);
    expect(generateCities(3, {...w, keepOut: [{x: 2480, y: 1800, radius: 4000}]}).buildings).toHaveLength(0);
    expect(generateCities(3, {...w, terrainAt: () => 'water'}).buildings).toHaveLength(0);
  });

  it("runs on today's Iron Valley size with the start positions as keepOut, deterministically", () => {
    const w: CityWorld = {
      width: 1240, height: 900, ...A, terrainAt: globalTerrainAt, elevationAt: (x, y) => 3 * Math.sin(x / 90) * Math.cos(y / 110),
      keepOut: [{x: 185, y: 270, radius: 200}, {x: 1050, y: 650, radius: 200}],
    };
    for (let seed = 1; seed <= 10; seed++) {
      const plan = generateCities(seed, w);
      expect(plan.occupancy.length).toBe(155 * 113);
      expectSame(generateCities(seed, w), plan);
    }
  });
});

const landmarks = (plan: CityPlan) => plan.buildings.filter(b => b.cls === 'landmark').length;

/**
 * Groups buildings into cities by proximity: two buildings belong together when their rects are within
 * 4 pitch + 2 cell of each other, transitively. Inside a city neighbours are at most 2 pitch + 2 cell apart
 * (across the doubled arterial); between two cities that are at least 3 pitch cells apart they are at least
 * 5 pitch + 2 cell apart (a street ring and an inset cell on each side, plus the gap). A gap of 2 pitch cells
 * or less would merge two cities into one group. `nearestApart` is the closest pair of buildings in two groups.
 */
function cityGroups(plan: CityPlan): {groups: Building[][]; nearestApart: number} {
  const link = 4 * plan.pitch + 2 * plan.cell, bs = plan.buildings, root = bs.map((_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  const apart = (i: number, j: number) => {
    const a = bs[i].rect, c = bs[j].rect;
    return Math.hypot(Math.max(a[0] - c[2], c[0] - a[2], 0), Math.max(a[1] - c[3], c[1] - a[3], 0));
  };
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) if (apart(i, j) <= link) root[find(i)] = find(j);
  let nearestApart = Infinity;
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) if (find(i) !== find(j)) nearestApart = Math.min(nearestApart, apart(i, j));
  const groups = new Map<number, Building[]>();
  bs.forEach((b, i) => { const r = find(i); const g = groups.get(r); if (g) g.push(b); else groups.set(r, [b]); });
  return {groups: [...groups.values()], nearestApart};
}

describe('generateCities: cities on open ground form one street network', () => {
  it('joins every city into one 4-connected network on a flat, empty 4960 x 3600 world, for seeds 1..11 (cell 8 / pitch 32)', () => {
    const w = BIG(), {nodeCols, nodeRows} = dims(w);
    for (let seed = 1; seed <= 11; seed++) {
      const plan = planOf('big', seed, w);
      expect(landmarks(plan), `seed ${seed} has many cities`).toBeGreaterThan(15);
      expect(components(plan, nodeCols, nodeRows).count, `seed ${seed} networks`).toBe(1);
    }
  });

  it('does the same for the other accepted pairs (cell 10 / pitch 40, cell 8 / pitch 24), whatever the cities lie across', () => {
    for (const p of [B, {cell: 8, pitch: 24}]) {
      const w = BIG(p), {nodeCols, nodeRows} = dims(w);
      for (const seed of [1, 2, 3, 7]) {
        const plan = planOf(`big${p.cell}/${p.pitch}`, seed, w);
        expect(landmarks(plan), `${p.pitch} seed ${seed} has many cities`).toBeGreaterThan(10);
        expect(components(plan, nodeCols, nodeRows).count, `${p.pitch} seed ${seed} networks`).toBe(1);
      }
    }
  });

  it('skips a link only for terrain or keepOut: with water or a keepOut wall between two cities they are two networks, on the same world without it one', () => {
    const wall = {
      water: {terrainAt: (x: number): TerrainType => (x >= 620 && x < 660 ? 'water' : 'grass')},
      keepOut: {keepOut: Array.from({length: 17}, (_, i) => ({x: 640, y: i * 40, radius: 30}))},
    };
    for (const seed of [1, 2, 7]) {
      const open = flat(1280, 640), {nodeCols, nodeRows} = dims(open);
      const joined = generateCities(seed, open);
      expect(landmarks(joined), `seed ${seed}`).toBe(2);
      expect(components(joined, nodeCols, nodeRows).count, `seed ${seed} open`).toBe(1);
      for (const [name, over] of Object.entries(wall)) {
        const plan = generateCities(seed, flat(1280, 640, A, over));
        expect(landmarks(plan), `${name} seed ${seed} cities`).toBe(2);
        expect(components(plan, nodeCols, nodeRows).count, `${name} seed ${seed} networks`).toBe(2);
      }
    }
  });

  it('never lays a link through a pitch cell that is not wholly inside the world (the partial last column and row)', () => {
    // 624 = 19.5 pitches: the last pitch column is half outside. Water fences the two cities apart everywhere else,
    // so the only route would run down that column. Tall and wide variants cover the right and the bottom edge.
    const tall = flat(624, 1280, A, {terrainAt: (x, y): TerrainType => (y >= 620 && y < 660 && x < 608 ? 'water' : 'grass')});
    const wide = flat(1280, 624, A, {terrainAt: (x, y): TerrainType => (x >= 620 && x < 660 && y < 608 ? 'water' : 'grass')});
    for (const w of [tall, wide]) for (const seed of [1, 2, 7]) {
      const plan = generateCities(seed, w), {nodeCols, nodeRows} = dims(w);
      expect(landmarks(plan), `${w.width}x${w.height} seed ${seed} cities`).toBe(2);
      expect(components(plan, nodeCols, nodeRows).count, `${w.width}x${w.height} seed ${seed} networks`).toBe(2);
      for (let j = 0; j < nodeRows; j++) for (let i = 0; i < nodeCols; i++) {
        if (plan.streetNodes[j * nodeCols + i]) expect((i + 1) * w.pitch <= w.width && (j + 1) * w.pitch <= w.height, `node ${i},${j}`).toBe(true);
      }
    }
  });

  it('links each city to the nearest earlier one: three cities, the last nearest the first, lay exactly the streets of the two nearest-neighbour pairs', () => {
    // Sites 0 and 2 (top row) and 3 (bottom left) are kept; the others are covered by keepOut discs. City 3's nearest
    // earlier city is city 0; the last earlier city is city 2, three times as far. The plan must equal the union of the
    // plans that hold only the pair (0, 2) and only the pair (0, 3): linking 3 to 2 would add streets neither has.
    const site = (i: number) => ({x: (i % 3 + 0.5) * 640, y: (Math.floor(i / 3) + 0.5) * 640, radius: 330});
    const world = (blocked: number[]) => flat(1920, 1280, A, {keepOut: blocked.map(site)});
    for (const seed of [8, 15, 18]) {
      const all = generateCities(seed, world([1, 4, 5])), top = generateCities(seed, world([1, 3, 4, 5])), left = generateCities(seed, world([1, 2, 4, 5]));
      expect([landmarks(all), landmarks(top), landmarks(left)], `seed ${seed} cities`).toEqual([3, 2, 2]);
      const union = Uint8Array.from(top.streetNodes, (v, i) => v | left.streetNodes[i]);
      expect(sameArray(all.streetNodes, union), `seed ${seed} streets`).toBe(true);
    }
  });
});

describe('generateCities: city placement rules', () => {
  it('keeps cities exactly three pitch cells apart at the closest, and gives each exactly one landmark, even when its landmark lot was drawn as a park', () => {
    for (const p of [A, B]) for (const seed of [1, 2, 3]) {
      const plan = planOf(`big${p.cell}/${p.pitch}`, seed, BIG(p)), {groups, nearestApart} = cityGroups(plan);
      expect(nearestApart, `${p.pitch} seed ${seed} closest cities`).toBe(5 * p.pitch + 2 * p.cell);
      expect(groups.length, `${p.pitch} seed ${seed} cities`).toBeGreaterThan(10);
      groups.forEach((g, i) => expect(g.filter(b => b.cls === 'landmark').length, `${p.pitch} seed ${seed} city ${i}`).toBe(1));
    }
  });

  it('keeps every sampler call within half a cell of the world, so a city never reaches the world edge or its margin', () => {
    const worlds: [number, number, typeof A][] = [[700, 700, A], [1003, 777, A], [1003, 777, B], [724, 1500, A], [1240, 900, A], [556, 620, A], [660, 668, A], [640, 640, A], [640, 640, B], [1280, 960, A], [960, 640, A]];
    let clamped = 0;
    for (const [width, height, p] of worlds) for (let seed = 1; seed <= 12; seed++) {
      let lox = Infinity, loy = Infinity, hix = -Infinity, hiy = -Infinity;
      const see = (x: number, y: number) => { lox = Math.min(lox, x); loy = Math.min(loy, y); hix = Math.max(hix, x); hiy = Math.max(hiy, y); };
      const plan = generateCities(seed, flat(width, height, p, {terrainAt: (x, y) => { see(x, y); return 'grass'; }, elevationAt: (x, y) => { see(x, y); return 0; }}));
      const slack = p.cell / 2;
      expect(lox >= -slack && loy >= -slack && hix <= width + slack && hiy <= height + slack, `${width}x${height} ${p.cell} seed ${seed}: samples ${lox},${loy}..${hix},${hiy}`).toBe(true);
      if (plan.buildings.length) clamped++;
    }
    expect(clamped).toBeGreaterThan(30);
  });

  it('refuses a city whose margin is merely tangent to a keepOut disc, and builds it when the disc is one unit clear', () => {
    // A 640 square holds one site, so the street nodes are one city; its margin rect is the nodes' box grown by one cell.
    const w = flat(640, 640);
    let tested = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const plan = generateCities(seed, w);
      if (!plan.buildings.length) continue;
      const {nodeCols, nodeRows} = dims(w);
      let i0 = nodeCols, j0 = nodeRows, i1 = -1, j1 = -1;
      for (let j = 0; j < nodeRows; j++) for (let i = 0; i < nodeCols; i++) if (plan.streetNodes[j * nodeCols + i]) { i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
      const x0 = i0 * w.pitch - w.cell, x1 = (i1 + 1) * w.pitch + w.cell, y0 = j0 * w.pitch - w.cell, y1 = (j1 + 1) * w.pitch + w.cell, r = 40;
      const discs = [{x: x0 - r, y: (y0 + y1) / 2}, {x: x1 + r, y: (y0 + y1) / 2}, {x: (x0 + x1) / 2, y: y0 - r}, {x: (x0 + x1) / 2, y: y1 + r}];
      const away = [{x: -1, y: 0}, {x: 1, y: 0}, {x: 0, y: -1}, {x: 0, y: 1}];
      discs.forEach((d, k) => {
        expect(isSame(generateCities(seed, {...w, keepOut: [{...d, radius: r}]}), plan), `seed ${seed} tangent side ${k}`).toBe(false);
        const clear = {x: d.x + away[k].x, y: d.y + away[k].y, radius: r};
        expect(isSame(generateCities(seed, {...w, keepOut: [clear]}), plan), `seed ${seed} clear side ${k}`).toBe(true);
        tested++;
      });
    }
    expect(tested).toBeGreaterThanOrEqual(20);
  });
});

describe('generateCities: the slope limit', () => {
  // Slope is measured as the generator measures it: a central difference over one cell in x and in y, then the hypotenuse.
  // Ground is buildable when slope <= 0.3 (the limit itself is buildable) at every sample, and not otherwise.
  const ramp = (sx: number, sy: number) => (x: number, y: number) => sx * x + sy * y;
  /** Steps by `slope * 8` every 8 units, so the central difference at every multiple of 8 is exactly `slope`. */
  const sawtooth = (slope: number) => (x: number) => slope * 8 * (Math.floor((x + 4.5) / 8) % 2);
  const world = (elevationAt: (x: number, y: number) => number) => flat(2000, 1500, A, {elevationAt});
  const built = (elevationAt: (x: number, y: number) => number) => generateCities(3, world(elevationAt)).buildings.length;

  it('builds on ground just below the limit, in x, in y, on the diagonal and on a stepped surface', () => {
    for (const [name, f] of [['x 0.2', ramp(0.2, 0)], ['y 0.2', ramp(0, 0.2)], ['diagonal 0.2,0.2', ramp(0.2, 0.2)], ['stepped 0.29', sawtooth(0.29)]] as const) {
      expect(slopeOf(world(f), 96, 40), name).toBeLessThanOrEqual(SLOPE_LIMIT);
      expect(built(f), name).toBeGreaterThan(0);
    }
  });

  it('builds on ground exactly at the limit (<= is buildable)', () => {
    const f = sawtooth(0.3);
    expect(slopeOf(world(f), 96, 40)).toBe(SLOPE_LIMIT);
    expect(slopeOf(world(f), 104, 72)).toBe(SLOPE_LIMIT);
    expect(built(f)).toBeGreaterThan(0);
  });

  it('builds nothing on ground just above the limit, in x, in y, on the diagonal and on a stepped surface', () => {
    for (const [name, f] of [['x 0.4', ramp(0.4, 0)], ['y 0.4', ramp(0, 0.4)], ['diagonal 0.22,0.22', ramp(0.22, 0.22)], ['stepped 0.31', sawtooth(0.31)]] as const) {
      expect(slopeOf(world(f), 96, 40), name).toBeGreaterThan(SLOPE_LIMIT);
      expect(built(f), name).toBe(0);
    }
  });
});

/**
 * Independent oracle for the street graph: the number of street networks, and the number of connected open
 * regions that hold a street. A region is street nodes plus free pitch cells (inside the world with the one-cell
 * margin, off keepOut, every cell-spaced sample buildable and not steeper than the limit, and not a lot).
 * Every region should hold exactly one network. (Duplicated in city.long.test.ts: two test files cannot share
 * a helper without a third file, which this package's scope does not allow.)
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
      if (t === 'water' || t === 'shore' || t === 'mud' || slopeOf(w, x, y) > SLOPE_LIMIT) return false;
    }
    for (let j = 0; j < cpp; j++) for (let k = 0; k < cpp; k++) if (p.occupancy[(cy * cpp + j) * oc + cx * cpp + k]) return false;
    return true;
  };
  const perRegion: Set<number>[] = [];
  flood(i => p.streetNodes[i] === 1 || free(i), (i, id) => { if (nets.lab[i]) (perRegion[id] ??= new Set()).add(nets.lab[i]); });
  return {networks: nets.n, regions: perRegion.filter(Boolean).length, extra: perRegion.reduce((a, s) => a + s.size - 1, 0)};
}

/** A 4960 x 3600 (or given size) world, 8 / 32, flat except for the cells `water` covers. */
const watery = (water: (x: number, y: number) => boolean, width = 4960, height = 3600): CityWorld =>
  flat(width, height, A, {terrainAt: (x, y) => (water(x, y) ? 'water' : 'grass')});
const ring = (cx: number, cy: number) => (x: number, y: number) => { const d = Math.hypot(x - cx, y - cy); return d >= 560 && d < 640; };

describe('generateCities: every city that can be joined is joined', () => {
  it('leaves exactly one street network per connected open region on a river and on a moat (the reviewer-named seeds)', () => {
    const cases: [string, CityWorld, number][] = [
      ['river x 2400..2500', watery(x => x >= 2400 && x < 2500), 1],
      ['river y 1700..1800', watery((_x, y) => y >= 1700 && y < 1800), 7],
      ['moat r 560..640 at 3200,1600', watery(ring(3200, 1600)), 2],
    ];
    for (const [name, w, seed] of cases) {
      const r = joins(w, generateCities(seed, w));
      expect(r.regions, `${name} regions`).toBeGreaterThanOrEqual(2);
      expect(r.networks, `${name} seed ${seed} networks`).toBe(r.regions);
    }
  });

  it('keeps links off a river narrower than one pitch and off the pitch lines (x 2410..2430), yet joins everything on each bank', () => {
    const w = watery(x => x >= 2410 && x < 2430), {nodeCols, nodeRows} = dims(w);
    for (const seed of [1, 2]) {
      const plan = generateCities(seed, w);
      for (let j = 0; j < nodeRows; j++) expect(plan.streetNodes[j * nodeCols + 75], `seed ${seed} row ${j}: the cell holding the river`).toBe(0);
      const r = joins(w, plan);
      expect([r.networks, r.regions], `seed ${seed}`).toEqual([2, 2]);
    }
  });

  it('keeps one cell clear of the world edge with links as cities do: a ford only in an edge row or column is not used, one cell further in it is', () => {
    const wall = (width: number, height: number, water: (x: number, y: number) => boolean) => watery(water, width, height);
    const pairs: [string, CityWorld, CityWorld][] = [
      ['row 0 / row 1', wall(2480, 1800, (x, y) => x >= 1200 && x < 1280 && y >= 40), wall(2480, 1800, (x, y) => x >= 1200 && x < 1280 && (y < 32 || y >= 72))],
      ['column 0 / column 1', wall(2480, 1800, (x, y) => y >= 900 && y < 980 && x >= 40), wall(2480, 1800, (x, y) => y >= 900 && y < 980 && (x < 32 || x >= 72))],
      ['last column / one in', wall(2470, 1800, (x, y) => y >= 900 && y < 980 && x < 2432), wall(2470, 1800, (x, y) => y >= 900 && y < 980 && (x < 2400 || x >= 2440))],
      ['last row / one in', wall(2480, 1763, (x, y) => x >= 1200 && x < 1280 && y < 1728), wall(2480, 1763, (x, y) => x >= 1200 && x < 1280 && (y < 1696 || y >= 1736))],
    ];
    for (const [name, edge, inner] of pairs) for (const seed of [1]) {
      const {nodeCols, nodeRows} = dims(edge);
      const blocked = generateCities(seed, edge), open = generateCities(seed, inner);
      expect(components(blocked, nodeCols, nodeRows).count, `${name} seed ${seed} edge ford`).toBe(2);
      expect(components(open, nodeCols, nodeRows).count, `${name} seed ${seed} inner ford`).toBe(1);
      expect(joins(edge, blocked).extra, `${name} seed ${seed}`).toBe(0);
      for (const p of [blocked, open]) for (let j = 0; j < nodeRows; j++) for (let i = 0; i < nodeCols; i++) {
        if (!p.streetNodes[j * nodeCols + i]) continue;
        const margin = i >= 1 && j >= 1 && (i + 1) * edge.pitch + edge.cell <= edge.width && (j + 1) * edge.pitch + edge.cell <= edge.height;
        expect(margin, `${name} seed ${seed}: street node ${i},${j} inside the margin`).toBe(true);
      }
    }
  });

  it('routes a link around a later city, never through its lots: no street node lies on a building cell (seed 20 forces the detour)', () => {
    // 3 x 3 sites, 1,2,3 covered by keepOut discs; a water wall between the top row and the middle row leaves a gap
    // on the right. City (site 4)'s way to the top-left city runs past the later city at site 5.
    const site = (i: number) => ({x: (i % 3 + 0.5) * 640, y: (Math.floor(i / 3) + 0.5) * 640, radius: 330});
    const w = flat(1920, 1920, A, {keepOut: [1, 2, 3].map(site), terrainAt: (x, y) => (y >= 620 && y < 660 && x < 1700 ? 'water' : 'grass')});
    const plan = generateCities(20, w), {occCols, nodeCols, nodeRows} = dims(w), k = w.pitch / w.cell;
    expect(landmarks(plan)).toBe(4);
    expect(joins(w, plan).extra).toBe(0);
    for (let j = 0; j < nodeRows; j++) for (let i = 0; i < nodeCols; i++) {
      if (!plan.streetNodes[j * nodeCols + i]) continue;
      for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) expect(plan.occupancy[(j * k + a) * occCols + i * k + b], `street node ${i},${j} under a building`).toBe(0);
    }
  });

  it('refuses a link across a keepOut wall whose discs only graze the pitch cells (radius 5 on the line between two cell columns)', () => {
    const wall = Array.from({length: 81}, (_, i) => ({x: 640, y: i * 8, radius: 5}));
    for (const seed of [1, 2, 7]) {
      const w = flat(1280, 640, A, {keepOut: wall}), {nodeCols, nodeRows} = dims(w);
      const plan = generateCities(seed, w);
      expect(landmarks(plan), `seed ${seed}`).toBe(2);
      expect(components(plan, nodeCols, nodeRows).count, `seed ${seed}`).toBe(2);
    }
  });
});
