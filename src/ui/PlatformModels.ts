import type {Kind} from '../game/engine';
import {platformFor} from '../game/platforms';

/** Top-down orthographic recognition models. These are original vector silhouettes,
 * proportioned around the referenced platform geometry, not traced photographs. */
const nominal:Partial<Record<Kind,[number,number]>>={mainTank:[42,20],apc:[40,20],artillery:[42,20],siege:[42,22],lightTank:[40,18],scout:[40,18],flak:[40,18],amphibious:[43,22],fighter:[45,36],bomber:[45,38],helicopter:[44,50],gunship:[50,48],transport:[48,50],destroyer:[45,9],cruiser:[49,11],carrier:[58,17],landingCraft:[39,13],patrolBoat:[28,8],submarine:[49,8]};
export function platformModelScale(kind:Kind):{x:number;y:number}|null {
 const reference=platformFor(kind),base=nominal[kind];if(!reference||!base)return null;
 const isAir=['fighter','bomber','helicopter','gunship','transport'].includes(kind),isSea=['destroyer','cruiser','carrier','landingCraft','patrolBoat','submarine'].includes(kind);
 const pxPerM=isSea ? 0.32 : isAir ? 2.1 : 3.1;
 const x=Math.max(.65,Math.min(1.5,reference.lengthM*pxPerM/base[0]));
 const beam=reference.flightDeckWidthM??reference.widthM,desiredRatio=reference.lengthM/beam;
 return {x,y:x*(base[0]/base[1])/desiredRatio};
}
