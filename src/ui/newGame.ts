import {GameEngine} from '../game/engine';
import {MEDIUM_HEIGHT,MEDIUM_WIDTH,SIZE_SCALE,type MapSize} from '../game/world';

/** Entropy enters once per game, here in the UI; the engine only ever sees the number (ADR-0021). `random` is injectable for tests. */
export const freshSeed=(random:()=>number=Math.random):number=>Math.floor(random()*1e9);
export const newCampaignEngine=(random?:()=>number):GameEngine=>new GameEngine({seed:freshSeed(random)});
/** The sandbox sizes the menu offers, in menu order; the first is the default, and one size shows no choice. Large is added when it
 * passes the step-time gate in orchestration/performance.md (it failed in WP-020d, on path re-planning: WP-034); X-Large after WP-024. */
export const OFFERED_SIZES:readonly MapSize[]=['medium'];
export const SIZE_LABEL:Record<MapSize,string>={medium:'MEDIUM',large:'LARGE',xlarge:'X-LARGE'};
export const sizeDimensions=(size:MapSize):string=>`${MEDIUM_WIDTH*SIZE_SCALE[size]} × ${MEDIUM_HEIGHT*SIZE_SCALE[size]}`;
export const newSandboxEngine=(random?:()=>number,size:MapSize='medium'):GameEngine=>new GameEngine({sandboxSeed:freshSeed(random),size});
