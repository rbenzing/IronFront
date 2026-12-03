/**
 * City generator (WP-056). A pure function of (seed, world): it reads terrain only through the
 * samplers it is given, holds no module state and has its own seed-derived random stream, so it
 * never touches the engine's stream or terrain.ts's active layout (ADR-0003, ADR-0020, ADR-0021).
 *
 * GRIDS (both row-major, origin at world (0,0), y grows with the row). width, height, cell and pitch
 * below are the plan's own fields (`plan.width` etc.), so a plan alone determines its grid dimensions:
 *   occupancy:   occCols = ceil(width / cell), occRows = ceil(height / cell);
 *                index = floor(y / cell) * occCols + floor(x / cell); value = building id + 1, 0 = empty.
 *   streetNodes: nodeCols = ceil(width / pitch), nodeRows = ceil(height / pitch);
 *                index = floor(y / pitch) * nodeCols + floor(x / pitch); value 1 = street node.
 * A street node is a whole pitch-sized cell; pitch is an integer multiple of cell, at least 3 cells.
 * Building rects are half-open [x0, x1) x [y0, y1) and lie on cell boundaries.
 * The samplers may be called slightly outside [0, width] x [0, height] (slope uses +-cell/2).
 * A world whose grids would be too large to allocate, or that has too many candidate sites, is refused.
 *
 * LAYOUT: a city is a rectangle of pitch cells ringed by streets, with street lines every 4 to 6
 * cells (blocks of 3 to 5 cells) and one doubled arterial line per axis. Blocks split into lots of
 * at most 3 x 3 cells, so every lot touches a street. A building fills its lot inset by one
 * `cell` on every side: clear street width = pitch + 2 * cell, gap between neighbours = 2 * cell.
 * Each city after the first is joined to the nearest street of an EARLIER city (or of a link laid for one):
 * a breadth-first search from the nodes of its outer street ring ends at the first such street node, so the
 * link is a shortest route, and a city whose nearest neighbour is across water joins the next one it can
 * reach. Ties between equally distant targets go to the one found first: ring nodes are searched in
 * row-major order, each looking east, west, south, then north. The route may pass through any street node
 * (a later city's too) and any free pitch cell of buildable ground outside every city; it never crosses a
 * lot. A city is left unjoined only when terrain, keepOut or the world bounds cut it off from every earlier
 * city, so the number of street networks equals the number of connected open regions that hold a city.
 * Link streets keep the one-cell margin from the world edge that cities keep: pitch row and column 0 and
 * the last rows and columns within one cell of the edge never carry a street.
 *
 * LIMITS the caller must know:
 *   - `base` is the lowest elevation sampled at cell spacing over the rect, edges included, and `height`
 *     is above `base`. Terrain and slope are sampled at cell spacing too, so a feature narrower than one
 *     cell (a thin stream, a sharp ledge) can be missed.
 *   - The generator does not know the unit catalog. Clear street width is pitch + 2 * cell; the caller
 *     must keep pitch + 2 * cell >= the widest ground unit plus the 24-unit margin.
 *   - Gaps between lots inside a block are 2 * cell wide, with zero clearance for the widest ground unit.
 *     Passability (C3) must come from `streetNodes` only, never from the empty cells beside buildings.
 */
import type {TerrainType} from './terrain';
import {nextRandomState, randomValue} from './random';

export const CITY_GENERATOR_VERSION = 1;

type Sampler<T> = (x: number, y: number) => T;

export interface CityWorld {
  width: number; height: number; cell: number; pitch: number;
  terrainAt: Sampler<TerrainType>; elevationAt: Sampler<number>;
  keepOut: { x: number; y: number; radius: number }[];
}
export interface Building {
  id: number; rect: [number, number, number, number]; // x0, y0, x1, y1
  base: number; height: number; maxHp: number; variant: number;
  cls: 'dense' | 'mid' | 'house' | 'landmark';
}
export interface CityPlan {
  version: number; width: number; height: number; cell: number; pitch: number;
  buildings: readonly Building[];
  streetNodes: Uint8Array; occupancy: Uint16Array; // id + 1
}

type Cls = Building['cls'];

// Placement. Lengths in world units unless the name says cells (pitch cells).
const SITE_SPACING = 640;      // one candidate city per SITE_SPACING square of the world
const SITE_ATTEMPTS = 4;       // jittered positions tried per site before it is given up
const CITY_GAP_CELLS = 3;      // minimum empty pitch cells between two city rectangles
const SLOPE_LIMIT = 0.3;       // rise over run; ground steeper than this is not built on
const PARK_CHANCE = 0.08;      // share of lots left empty
const BLOCK_MIN = 3;           // block width in pitch cells is BLOCK_MIN .. BLOCK_MIN + BLOCK_SPREAD - 1
const BLOCK_SPREAD = 3;
const BLOCKS_MIN = 2;          // blocks per axis is BLOCKS_MIN .. BLOCKS_MIN + BLOCKS_SPREAD - 1
const BLOCKS_SPREAD = 3;
const MAX_LOT_CELLS = 3;
const VARIANTS = 4;
const MAX_BUILDINGS = 0xffff;  // occupancy stores id + 1 in 16 bits
const MAX_OCCUPANCY_CELLS = 2 ** 26; // 128 MiB of Uint16; larger worlds are refused, not allocated
const MAX_SITES = 2 ** 20;     // candidate sites; bounds generation time
const MIN_PITCH_CELLS = 3;     // a one-pitch lot inset by a cell per side must leave a building one cell wide
const STEPS: readonly (readonly [number, number])[] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
// Class by normalised distance from the city centre (0 centre, 1 corner).
const DENSE_UNTIL = 0.4;
const MID_UNTIL = 0.7;
// Gameplay abstractions (ADR-0002): height in metres-equivalent world units, scaled by lot area.
const HEIGHT: Record<Cls, [number, number]> = {dense: [22, 40], mid: [12, 22], house: [5, 8], landmark: [40, 60]};
const HP_PER_100_AREA: Record<Cls, number> = {dense: 36, mid: 28, house: 20, landmark: 60};
const MIN_HP = 120;

const stream = (seed: number, salt: number) => {
  let s = nextRandomState((seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0);
  return () => { s = nextRandomState(s); return randomValue(s); };
};

/** Any integer or fraction maps to a uint32 (fraction truncated, negatives wrap); zero, NaN and infinities map to 1. */
const normaliseSeed = (seed: number) => (Math.trunc(seed) >>> 0) || 1;

const isBuildable = (t: TerrainType) => t !== 'water' && t !== 'shore' && t !== 'mud';

interface Axis { size: number; street: boolean[]; artery: number }

/** Street lines every BLOCK_MIN.. cells; the middle line is doubled into a two-cell arterial. */
function axisLayout(rand: () => number): Axis {
  const blocks = BLOCKS_MIN + Math.floor(rand() * BLOCKS_SPREAD);
  const lines = [0];
  for (let k = 0; k < blocks; k++) lines.push(lines[k] + 1 + BLOCK_MIN + Math.floor(rand() * BLOCK_SPREAD));
  const size = lines[blocks] + 1;
  const street = Array.from({length: size}, () => false);
  for (const p of lines) street[p] = true;
  const artery = lines[Math.floor(blocks / 2)];
  street[artery + 1] = true;
  return {size, street, artery};
}

/** Maximal runs of non-street cells as [start, length]. */
function blockRuns(street: boolean[]): [number, number][] {
  const runs: [number, number][] = [];
  let start = -1;
  for (let i = 0; i <= street.length; i++) {
    const open = i < street.length && !street[i];
    if (open && start < 0) start = i;
    if (!open && start >= 0) { runs.push([start, i - start]); start = -1; }
  }
  return runs;
}

function splitRun([start, len]: [number, number], rand: () => number): [number, number][] {
  if (len < 3) return [[start, len]];
  const first = Math.floor(len / 2) + (len % 2 && rand() < 0.5 ? 1 : 0);
  return [[start, first], [start + first, len - first]];
}

interface Lot { lx: number; ly: number; lw: number; lh: number }
interface City { ci: number; cj: number; cw: number; ch: number; artX: number; artY: number }

function validateWorld(world: CityWorld) {
  const {width, height, cell, pitch} = world;
  for (const [name, v] of [['width', width], ['height', height], ['cell', cell], ['pitch', pitch]] as const) {
    if (!Number.isFinite(v) || v <= 0) throw new Error(`generateCities: ${name} must be a positive finite number, got ${v}`);
  }
  const ratio = pitch / cell;
  if (Math.abs(ratio - Math.round(ratio)) > 1e-9) throw new Error(`generateCities: pitch (${pitch}) must be a positive multiple of cell (${cell})`);
  if (Math.round(ratio) < MIN_PITCH_CELLS) {
    throw new Error(`generateCities: pitch (${pitch}) must be at least ${MIN_PITCH_CELLS} cells (${MIN_PITCH_CELLS * cell}), or a lot inset by one cell on each side would leave no building`);
  }
  const occupancyCells = Math.ceil(width / cell) * Math.ceil(height / cell);
  if (occupancyCells > MAX_OCCUPANCY_CELLS) {
    throw new Error(`generateCities: a ${width} x ${height} world at cell ${cell} needs ${occupancyCells} occupancy cells; the limit is ${MAX_OCCUPANCY_CELLS}`);
  }
  const sites = Math.ceil(width / SITE_SPACING) * Math.ceil(height / SITE_SPACING);
  if (sites > MAX_SITES) throw new Error(`generateCities: a ${width} x ${height} world has ${sites} candidate sites; the limit is ${MAX_SITES}`);
  for (const k of world.keepOut) {
    if (![k.x, k.y, k.radius].every(Number.isFinite) || k.radius < 0) throw new Error('generateCities: keepOut entries need finite x, y and a non-negative radius');
  }
}

export function generateCities(seed: number, world: CityWorld): CityPlan {
  validateWorld(world);
  const {width, height, cell, pitch, keepOut} = world;
  const norm = normaliseSeed(seed);
  const occCols = Math.ceil(width / cell), occRows = Math.ceil(height / cell);
  const nodeCols = Math.ceil(width / pitch), nodeRows = Math.ceil(height / pitch);
  const streetNodes = new Uint8Array(nodeCols * nodeRows);
  const occupancy = new Uint16Array(occCols * occRows);
  const buildings: Building[] = [];
  const cities: City[] = [];
  const cellsPerPitch = Math.round(pitch / cell);
  const inCity = new Uint8Array(nodeCols * nodeRows);  // 1 on every pitch cell inside a city rectangle
  const owner = new Int32Array(nodeCols * nodeRows);   // city street node -> its city's index plus 1; 0 on link streets, which every later city may join
  const step = cell;           // sample spacing: every occupancy cell corner
  const slope = (x: number, y: number) => {
    const d = cell / 2;
    const gx = (world.elevationAt(x + d, y) - world.elevationAt(x - d, y)) / cell;
    const gy = (world.elevationAt(x, y + d) - world.elevationAt(x, y - d)) / cell;
    return Math.hypot(gx, gy);
  };
  const groundOk = (x: number, y: number) => isBuildable(world.terrainAt(x, y)) && slope(x, y) <= SLOPE_LIMIT;
  /** Visits sample points every cell across the rect, edges included; stops early when `visit` returns false. Rects are whole cells. */
  const sweep = (x0: number, y0: number, x1: number, y1: number, visit: (x: number, y: number) => boolean) => {
    const nx = Math.round((x1 - x0) / step), ny = Math.round((y1 - y0) / step);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) if (!visit(x0 + i * step, y0 + j * step)) return false;
    return true;
  };
  const regionOk = (x0: number, y0: number, x1: number, y1: number) => sweep(x0, y0, x1, y1, groundOk);
  const hitsKeepOut = (x0: number, y0: number, x1: number, y1: number) => keepOut.some(k => {
    const dx = k.x - Math.min(Math.max(k.x, x0), x1), dy = k.y - Math.min(Math.max(k.y, y0), y1);
    return dx * dx + dy * dy <= k.radius * k.radius;
  });
  const separated = (a: City, b: City) =>
    a.ci - (b.ci + b.cw) >= CITY_GAP_CELLS || b.ci - (a.ci + a.cw) >= CITY_GAP_CELLS ||
    a.cj - (b.cj + b.ch) >= CITY_GAP_CELLS || b.cj - (a.cj + a.ch) >= CITY_GAP_CELLS;

  const siteCols = Math.ceil(width / SITE_SPACING), siteRows = Math.ceil(height / SITE_SPACING);
  for (let site = 0; site < siteCols * siteRows; site++) {
    const rand = stream(norm, site);
    const ax = axisLayout(rand), ay = axisLayout(rand);
    // The origin keeps the whole rectangle plus a one-cell margin inside the world.
    const maxCi = Math.floor((width - cell) / pitch) - ax.size, maxCj = Math.floor((height - cell) / pitch) - ay.size;
    if (maxCi < 1 || maxCj < 1) continue;
    let chosen: City | null = null;
    for (let attempt = 0; attempt < SITE_ATTEMPTS && !chosen; attempt++) {
      const centreX = (site % siteCols + 0.2 + 0.6 * rand()) * SITE_SPACING;
      const centreY = (Math.floor(site / siteCols) + 0.2 + 0.6 * rand()) * SITE_SPACING;
      const ci = Math.min(maxCi, Math.max(1, Math.round(centreX / pitch) - Math.floor(ax.size / 2)));
      const cj = Math.min(maxCj, Math.max(1, Math.round(centreY / pitch) - Math.floor(ay.size / 2)));
      const candidate: City = {ci, cj, cw: ax.size, ch: ay.size, artX: ci + ax.artery, artY: cj + ay.artery};
      // The whole rectangle plus margin must be clear of keepOut, other cities, and unbuildable ground.
      const x0 = ci * pitch - cell, y0 = cj * pitch - cell, x1 = (ci + ax.size) * pitch + cell, y1 = (cj + ay.size) * pitch + cell;
      if (cities.every(other => separated(candidate, other)) && !hitsKeepOut(x0, y0, x1, y1) && regionOk(x0, y0, x1, y1)) chosen = candidate;
    }
    if (!chosen) continue;
    const city: City = chosen;

    const lots: Lot[] = [];
    for (const [by, bh] of blockRuns(ay.street)) {
      for (const [bx, bw] of blockRuns(ax.street)) {
        for (const yr of splitRun([by, bh], rand)) for (const xr of splitRun([bx, bw], rand)) lots.push({lx: xr[0], ly: yr[0], lw: xr[1], lh: yr[1]});
      }
    }
    const distance = (l: Lot) => Math.hypot((l.lx + l.lw / 2 - city.cw / 2) / (city.cw / 2), (l.ly + l.lh / 2 - city.ch / 2) / (city.ch / 2)) / Math.SQRT2;
    let landmark = 0;
    lots.forEach((l, i) => { if (distance(l) < distance(lots[landmark])) landmark = i; });

    const made: (Omit<Building, 'id'> & {cells: [number, number, number, number]})[] = [];
    const maxArea = (MAX_LOT_CELLS * pitch - 2 * cell) ** 2;
    lots.forEach((lot, i) => {
      const park = rand() < PARK_CHANCE, variant = Math.floor(rand() * VARIANTS);
      if (park && i !== landmark) return;
      const d = distance(lot);
      const cls: Cls = i === landmark ? 'landmark' : d < DENSE_UNTIL ? 'dense' : d < MID_UNTIL ? 'mid' : 'house';
      // Whole cells, so the occupancy loop below never sees a fractional index.
      const cells: [number, number, number, number] = [
        (city.ci + lot.lx) * cellsPerPitch + 1, (city.cj + lot.ly) * cellsPerPitch + 1,
        (city.ci + lot.lx + lot.lw) * cellsPerPitch - 1, (city.cj + lot.ly + lot.lh) * cellsPerPitch - 1,
      ];
      const rect: [number, number, number, number] = [cells[0] * cell, cells[1] * cell, cells[2] * cell, cells[3] * cell];
      let base = Infinity;
      sweep(rect[0], rect[1], rect[2], rect[3], (x, y) => { base = Math.min(base, world.elevationAt(x, y)); return true; });
      const area = (rect[2] - rect[0]) * (rect[3] - rect[1]);
      const [lo, hi] = HEIGHT[cls];
      made.push({
        rect, cells, base, variant, cls,
        height: Math.round((lo + (hi - lo) * Math.min(1, area / maxArea)) * 2) / 2,
        maxHp: Math.max(MIN_HP, Math.round(area / 100 * HP_PER_100_AREA[cls])),
      });
    });
    if (buildings.length + made.length > MAX_BUILDINGS) continue;

    cities.push(city);
    for (let j = 0; j < city.ch; j++) inCity.fill(1, (city.cj + j) * nodeCols + city.ci, (city.cj + j) * nodeCols + city.ci + city.cw);
    for (let j = 0; j < city.ch; j++) for (let i = 0; i < city.cw; i++) {
      if (ax.street[i] || ay.street[j]) { const node = (city.cj + j) * nodeCols + city.ci + i; streetNodes[node] = 1; owner[node] = cities.length; }
    }
    for (const {cells, ...b} of made) {
      const id = buildings.length;
      buildings.push({id, ...b});
      for (let oy = cells[1]; oy < cells[3]; oy++) for (let ox = cells[0]; ox < cells[2]; ox++) occupancy[oy * occCols + ox] = id + 1;
    }
  }

  // Join each city to the nearest street of an earlier city (see the module comment).
  const free = new Uint8Array(nodeCols * nodeRows);    // link-cell terrain verdict: 0 unknown, 1 buildable, 2 not
  const nodeFree = (i: number, cx: number, cy: number) => {
    if (!free[i]) free[i] = !hitsKeepOut(cx * pitch, cy * pitch, (cx + 1) * pitch, (cy + 1) * pitch) && regionOk(cx * pitch, cy * pitch, (cx + 1) * pitch, (cy + 1) * pitch) ? 1 : 2;
    return free[i] === 1;
  };
  /** A pitch cell that, grown by one cell on every side, lies inside the world: the margin cities keep. */
  const inWorld = (cx: number, cy: number) => cx >= 1 && cy >= 1 && (cx + 1) * pitch + cell <= width && (cy + 1) * pitch + cell <= height;
  const seen = new Int32Array(cities.length > 1 ? nodeCols * nodeRows : 0), parent = new Int32Array(seen.length), queue = new Int32Array(seen.length);
  cities.forEach((b, index) => {
    if (index === 0) return;
    const stamp = index; // seen is zero-filled
    let head = 0, tail = 0, goal = -1;
    // Every node of the city's outer ring is a source: any way out of the city starts on it.
    for (let j = 0; j < b.ch; j++) {
      const edgeRow = j === 0 || j === b.ch - 1;
      for (let i = 0; i < b.cw; i += edgeRow || i === b.cw - 1 ? 1 : b.cw - 1) {
        const node = (b.cj + j) * nodeCols + b.ci + i;
        queue[tail++] = node; seen[node] = stamp; parent[node] = -1;
      }
    }
    while (head < tail && goal < 0) {
      const c = queue[head++], cx = c % nodeCols, cy = (c - cx) / nodeCols;
      for (const [dx, dy] of STEPS) {
        const nx = cx + dx, ny = cy + dy;
        if (!inWorld(nx, ny)) continue;
        const ni = ny * nodeCols + nx;
        if (seen[ni] === stamp) continue;
        if (streetNodes[ni]) {
          if (owner[ni] <= index) { parent[ni] = c; goal = ni; break; }   // a street of an earlier city: joined
        } else if (inCity[ni] || !nodeFree(ni, nx, ny)) continue;
        seen[ni] = stamp; parent[ni] = c; queue[tail++] = ni;
      }
    }
    for (let c = goal; c >= 0; c = parent[c]) streetNodes[c] = 1;
  });

  return {version: CITY_GENERATOR_VERSION, width, height, cell, pitch, buildings, streetNodes, occupancy};
}

/** Id of the building covering (x, y) according to `plan.occupancy`, or -1 outside the world, on an empty cell, or for NaN. O(1). */
export function buildingAt(plan: CityPlan, x: number, y: number): number {
  if (!(x >= 0 && y >= 0 && x < plan.width && y < plan.height)) return -1;
  const cols = Math.ceil(plan.width / plan.cell);
  return (plan.occupancy[Math.floor(y / plan.cell) * cols + Math.floor(x / plan.cell)] ?? 0) - 1;
}
