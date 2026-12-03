/** World size as data: constants and derivations only, no state. The layout (terrain.ts) carries the actual
 * width, height and coast; everything here is a pure function of them. */
export type MapSize='medium'|'large'|'xlarge';
/** Linear scale of each size against Medium; areas and object counts scale with its square. */
export const SIZE_SCALE:Record<MapSize,number>={medium:1,large:2,xlarge:4};
export const MEDIUM_WIDTH=1240,MEDIUM_HEIGHT=900;
/** Fog-of-war cell edge, and the pathfinding grid step, in world units. */
export const FOG_CELL=20,PATH_STEP=32;
/** Margin kept clear of the map edge: a unit-scale constant, not a function of map size. */
export const EDGE=24;

export interface WorldBounds{width:number;height:number;coast:{shore:number;water:number}}

/** Fog grid of a world. Throws when a side is not a whole number of cells, so a bad layout fails loudly. */
export function fogGrid(w:WorldBounds):{cols:number;rows:number}{
  const cols=w.width/FOG_CELL,rows=w.height/FOG_CELL;
  if(!Number.isInteger(cols)||!Number.isInteger(rows))throw new Error(`World ${w.width}x${w.height} is not a whole number of ${FOG_CELL}-unit fog cells.`);
  return {cols,rows};
}
/** Pathfinding grid. Rounded, not floored or ceiled: Medium's 1240x900 is 38.75 x 28.1 steps and the shipped grid is 39 x 28. */
export const pathGrid=(w:WorldBounds):{cols:number;rows:number}=>({cols:Math.round(w.width/PATH_STEP),rows:Math.round(w.height/PATH_STEP)});
/** The southern sea for a map of the given height and scale (owner question D13: whether the sea grows with the map).
 * Water begins 200*k from the south edge and the shore band above it stays 24 units. Medium gives 676 / 700. */
export const sizedCoast=(height:number,k:number)=>({water:height-200*k,shore:height-200*k-24});
