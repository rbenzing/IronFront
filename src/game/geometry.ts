import type {Kind} from './engine';
import {platformFor} from './platforms';
import {elevationAt, type TerrainType} from './terrain';
export interface Point {x:number;y:number}
export interface Footprint {length:number;width:number;height:number}
const air=new Set<Kind>(['fighter','bomber','helicopter','gunship','transport']);
const sea=new Set<Kind>(['destroyer','cruiser','carrier','landingCraft','patrolBoat','submarine']);
/** Compressed game footprints, not engineering drawings. */
export function footprint(kind:Kind):Footprint {
 if(kind==='supplyTruck')return {length:28,width:10,height:5};if(kind==='recoveryVehicle')return {length:29,width:12,height:5};
 const p=platformFor(kind);if(!p)return {length:20,width:16,height:2};
 const scale=sea.has(kind)?.32:air.has(kind)?2.1:3.1;
 const length=Math.max(16,Math.min(95,p.lengthM*scale));
 return {length,width:length*(p.flightDeckWidthM??p.widthM)/p.lengthM,height:air.has(kind)?24:sea.has(kind)?5:3};
}
export function overlaps(a:Point & {angle:number;kind:Kind},b:Point & {angle:number;kind:Kind}):boolean {
 const f=footprint(a.kind),g=footprint(b.kind),axes=[a.angle,a.angle+Math.PI/2,b.angle,b.angle+Math.PI/2];
 return axes.every(t=>{const radius=(q:Footprint,h:number)=>Math.abs(Math.cos(t-h))*q.length/2+Math.abs(Math.sin(t-h))*q.width/2;return Math.abs((b.x-a.x)*Math.cos(t)+(b.y-a.y)*Math.sin(t))<radius(f,a.angle)+radius(g,b.angle);});
}
export function lineOfSight(a:Point,b:Point,eye=3,target=2,heightAt=elevationAt):boolean {
 const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/8)),start=heightAt(a.x,a.y)+eye,end=heightAt(b.x,b.y)+target;
 for(let i=1;i<n;i++){const t=i/n;if(heightAt(a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t)>start+(end-start)*t)return false;}return true;
}
/** Normalized ride/load response, deliberately not measured ground pressure. */
export function rideFactor(kind:Kind,terrain:TerrainType,slope:number):number {
 if(air.has(kind)||sea.has(kind))return 1;
 const p=platformFor(kind);if(!p)return 1;
 const tracked=p.propulsion.toLowerCase().includes('track');
 const load=Math.min(1,p.massTonnes/Math.max(1,p.lengthM*p.widthM)/3);
 return Math.max(.65,1-(terrain==='rock'?.12:terrain==='mud'?.09:0)*(tracked?.6:1)*(1+load)-Math.min(.15,slope*.25));
}
