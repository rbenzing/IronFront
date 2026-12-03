import {GameEngine} from '../game/engine';
import {MEDIUM_HEIGHT,MEDIUM_WIDTH,SIZE_SCALE,type MapSize} from '../game/world';

/** Entropy enters once per game, here in the UI; the engine only ever sees the number (ADR-0021). `random` is injectable for tests. */
export const freshSeed=(random:()=>number=Math.random):number=>Math.floor(random()*1e9);
export const newCampaignEngine=(random?:()=>number):GameEngine=>new GameEngine({seed:freshSeed(random)});
/** The sandbox sizes the menu offers, in menu order; the first is the default, and one size shows no choice. Large passed its gate in
 * orchestration/performance.md after WP-034 (WP-069); X-Large waits for WP-024. */
export const OFFERED_SIZES:readonly MapSize[]=['medium','large'];
export const SIZE_LABEL:Record<MapSize,string>={medium:'MEDIUM',large:'LARGE',xlarge:'X-LARGE'};
export const sizeDimensions=(size:MapSize):string=>`${MEDIUM_WIDTH*SIZE_SCALE[size]} × ${MEDIUM_HEIGHT*SIZE_SCALE[size]}`;
export const newSandboxEngine=(random?:()=>number,size:MapSize='medium'):GameEngine=>new GameEngine({sandboxSeed:freshSeed(random),size});
