import type {Kind} from './engine';
import type {TerrainType} from './terrain';
export function weatherAt(time:number){const phase=time/180000*Math.PI*2;const rain=Math.max(0,Math.sin(phase)-.35)/.65;return {rain,windX:3+2*Math.cos(phase),windY:2*Math.sin(phase),cloud:rain*.65};}
/** Gameplay coefficients, not measured equipment performance. */
export function wetMobility(kind:Kind,terrain:TerrainType,rain:number):number {
 const wet=Math.max(0,Math.min(1,rain));
 if(!['grass','scrub','mud','rock','road','shore'].includes(terrain))return 1;
 const wheeled=['scout','lightTank','flak','supplyTruck'].includes(kind);
 const tracked=['mainTank','apc','artillery','siege','harvester','amphibious','recoveryVehicle'].includes(kind);
 const infantry=['rifle','rocket','engineer','medic','sniper','flamethrower','grenadier','antiAir'].includes(kind);
 if(!wheeled&&!tracked&&!infantry)return 1;
 const severity=terrain==='mud'?1:terrain==='road'?.15:terrain==='rock'?.35:.55;
 return 1-wet*severity*(wheeled?.35:tracked?.2:.15);
}
export function weatherVisibility(rain:number):number{return 1-.25*Math.max(0,Math.min(1,rain));}
