import {terrainAt} from '../game/terrain';
export {weatherAt} from '../game/weather';
export interface Plant {x:number;y:number;height:number;radius:number}
export function vegetation():Plant[]{const result:Plant[]=[];let seed=8317;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};for(let y=30;y<670;y+=30)for(let x=30;x<1210;x+=30){const px=x+random()*20-10,py=y+random()*20-10,t=terrainAt(px,py);if(t!=='scrub'&&t!=='grass')continue;if(random()>(t==='scrub'?.55:.12))continue;result.push({x:px,y:py,height:4+random()*7,radius:2+random()*3});}return result;}
