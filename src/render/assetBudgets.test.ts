import { describe, expect, it } from 'vitest';
import { ASSET_BUDGETS, ASSET_CLASSES, type AssetBudget, budgetProblems, isAssetClass } from './assetBudgets';
import { GLB_LIMITS } from './glb';

// The WP-041 budget table, written out a second time on purpose: a change to a
// number in assetBudgets.ts is a decision, and has to change this table too.
const WP041: Record<string, AssetBudget> = {
  vehicle: { lod0Triangles: 12_000, lod1Triangles: 3_000, lod2Triangles: 600, maxTextures: 3, maxTextureSize: 1024, maxJoints: null },
  aircraft: { lod0Triangles: 12_000, lod1Triangles: 3_000, lod2Triangles: 600, maxTextures: 3, maxTextureSize: 1024, maxJoints: null },
  ship: { lod0Triangles: 25_000, lod1Triangles: null, lod2Triangles: null, maxTextures: 3, maxTextureSize: 2048, maxJoints: null },
  infantry: { lod0Triangles: 2_500, lod1Triangles: null, lod2Triangles: null, maxTextures: 3, maxTextureSize: 512, maxJoints: 24 },
  building: { lod0Triangles: 1_500, lod1Triangles: null, lod2Triangles: null, maxTextures: 3, maxTextureSize: 1024, maxJoints: null },
  tree: { lod0Triangles: 400, lod1Triangles: null, lod2Triangles: null, maxTextures: 3, maxTextureSize: 512, maxJoints: null },
};

describe('asset budgets', () => {
  it('carries the WP-041 table exactly, every field of every class', () => {
    expect(ASSET_BUDGETS).toEqual(WP041);
  });

  it.each(Object.entries(WP041))('%s: triangles, textures and texture size are the WP-041 numbers', (cls, b) => {
    const got = ASSET_BUDGETS[cls as keyof typeof ASSET_BUDGETS];
    expect(got.lod0Triangles).toBe(b.lod0Triangles);
    expect(got.maxTextures).toBe(b.maxTextures);
    expect(got.maxTextureSize).toBe(b.maxTextureSize);
    expect(got.maxJoints).toBe(b.maxJoints);
  });

  it('pins the texture-size ladder: ship 2048, vehicle, aircraft and building 1024, infantry and tree 512', () => {
    expect(ASSET_BUDGETS.ship.maxTextureSize).toBe(2048);
    expect(ASSET_BUDGETS.aircraft.maxTextureSize).toBe(1024);
    expect(ASSET_BUDGETS.vehicle.maxTextureSize).toBe(1024);
    expect(ASSET_BUDGETS.building.maxTextureSize).toBe(1024);
    expect(ASSET_BUDGETS.infantry.maxTextureSize).toBe(512);
    expect(ASSET_BUDGETS.tree.maxTextureSize).toBe(512);
  });

  it('knows every class and nothing else', () => {
    expect([...ASSET_CLASSES]).toEqual(['vehicle', 'aircraft', 'ship', 'infantry', 'building', 'tree']);
    for (const c of ASSET_CLASSES) expect(isAssetClass(c)).toBe(true);
    for (const bad of ['tank', 'Vehicle', '', undefined, null, 3, { toString: 1 }, ['vehicle'], 'constructor', '__proto__']) expect(isAssetClass(bad)).toBe(false);
  });

  it('accepts an asset exactly at its budget and rejects one over', () => {
    expect(budgetProblems('tree', { triangles: 400, textures: 3 })).toEqual([]);
    expect(budgetProblems('tree', { triangles: 401, textures: 0 })[0]).toMatch(/401 triangles exceeds the tree LOD0 budget of 400/);
    expect(budgetProblems('vehicle', { triangles: 10, textures: 4 })[0]).toMatch(/4 textures exceeds/);
  });

  it.each(Object.entries(WP041))('%s: the triangle and texture limits are inclusive', (cls, b) => {
    const c = cls as keyof typeof ASSET_BUDGETS;
    expect(budgetProblems(c, { triangles: b.lod0Triangles, textures: b.maxTextures })).toEqual([]);
    expect(budgetProblems(c, { triangles: b.lod0Triangles + 1, textures: 0 })).toHaveLength(1);
    expect(budgetProblems(c, { triangles: 0, textures: b.maxTextures + 1 })).toHaveLength(1);
    expect(budgetProblems(c, { triangles: b.lod0Triangles + 1, textures: b.maxTextures + 1 })).toHaveLength(2);
  });
});

describe('the parser triangle cap against the budgets (WP-048-R3)', () => {
  it('is at least four times the largest class budget, so no budgeted model can reach it', () => {
    const largest = Math.max(...ASSET_CLASSES.map((c) => ASSET_BUDGETS[c].lod0Triangles));
    expect(largest).toBe(25_000);
    expect(GLB_LIMITS.instancedTriangles).toBeGreaterThanOrEqual(4 * largest);
  });
});
