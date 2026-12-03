// Per-asset budgets: the one place the numbers live (orchestration/briefs/WP-041.md,
// "Budgets"). The asset gate in tools/assets checks every shipped model against
// them; the renderer may read them too.

export interface AssetBudget {
  /** Triangles per instance at the highest level of detail. */
  lod0Triangles: number;
  /** Triangle targets for the lower levels of detail (not yet enforced: no LOD files exist). */
  lod1Triangles: number | null;
  lod2Triangles: number | null;
  /** Embedded texture images. */
  maxTextures: number;
  /** Largest texture edge, in pixels (recorded for the loader; the parser does not decode images). */
  maxTextureSize: number;
  /** Skeleton joints, where the class is skinned. */
  maxJoints: number | null;
}

export const ASSET_CLASSES = ['vehicle', 'aircraft', 'ship', 'infantry', 'building', 'tree'] as const;
export type AssetClass = (typeof ASSET_CLASSES)[number];

export const ASSET_BUDGETS: Record<AssetClass, AssetBudget> = {
  vehicle: { lod0Triangles: 12_000, lod1Triangles: 3_000, lod2Triangles: 600, maxTextures: 3, maxTextureSize: 1024, maxJoints: null },
  aircraft: { lod0Triangles: 12_000, lod1Triangles: 3_000, lod2Triangles: 600, maxTextures: 3, maxTextureSize: 1024, maxJoints: null },
  ship: { lod0Triangles: 25_000, lod1Triangles: null, lod2Triangles: null, maxTextures: 3, maxTextureSize: 2048, maxJoints: null },
  infantry: { lod0Triangles: 2_500, lod1Triangles: null, lod2Triangles: null, maxTextures: 3, maxTextureSize: 512, maxJoints: 24 },
  building: { lod0Triangles: 1_500, lod1Triangles: null, lod2Triangles: null, maxTextures: 3, maxTextureSize: 1024, maxJoints: null },
  tree: { lod0Triangles: 400, lod1Triangles: null, lod2Triangles: null, maxTextures: 3, maxTextureSize: 512, maxJoints: null },
};

export function isAssetClass(value: unknown): value is AssetClass {
  return typeof value === 'string' && (ASSET_CLASSES as readonly string[]).includes(value);
}

/** Human-readable budget violations for one asset; empty when it is within budget. */
export function budgetProblems(
  assetClass: AssetClass,
  measured: { triangles: number; textures: number },
  budgets: Record<AssetClass, AssetBudget> = ASSET_BUDGETS,
): string[] {
  const b = budgets[assetClass];
  const problems: string[] = [];
  if (measured.triangles > b.lod0Triangles) {
    problems.push(`${measured.triangles} triangles exceeds the ${assetClass} LOD0 budget of ${b.lod0Triangles}`);
  }
  if (measured.textures > b.maxTextures) {
    problems.push(`${measured.textures} textures exceeds the ${assetClass} budget of ${b.maxTextures}`);
  }
  return problems;
}
