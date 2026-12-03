import {IRON_VALLEY,terrainAt} from '../game/terrain';
import type {WorldBounds} from '../game/world';
export {weatherAt} from '../game/weather';
export interface Plant {x:number;y:number;height:number;radius:number}
/** Plants on a map's grass and scrub: a jittered 30-unit lattice from 30 to the map's east edge less 30 and to the shore less 6 (Iron Valley: 1210 and 670).
 * `world` is the layout the app has active (terrain is sampled through it); the seed is fixed, so Medium's plants are unchanged. */
export function vegetation(world:WorldBounds=IRON_VALLEY):Plant[]{const result:Plant[]=[];let seed=8317;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};for(let y=30;y<world.coast.shore-6;y+=30)for(let x=30;x<world.width-30;x+=30){const px=x+random()*20-10,py=y+random()*20-10,t=terrainAt(px,py);if(t!=='scrub'&&t!=='grass')continue;if(random()>(t==='scrub'?.55:.12))continue;result.push({x:px,y:py,height:4+random()*7,radius:2+random()*3});}return result;}
