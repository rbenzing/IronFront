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
/** The footprint's half-extent along direction `t` for a body heading `h`. */
const reach=(q:Footprint,t:number,h:number)=>Math.abs(Math.cos(t-h))*q.length/2+Math.abs(Math.sin(t-h))*q.width/2;
/** Separating-axis test on one of the four box axes: true while the boxes' projections still overlap. */
const axisOverlaps=(t:number,dx:number,dy:number,aAngle:number,f:Footprint,bAngle:number,g:Footprint)=>Math.abs(dx*Math.cos(t)+dy*Math.sin(t))<reach(f,t,aAngle)+reach(g,t,bAngle);
/** Overlap of a body at (ax,ay) heading aAngle with footprint f against b with footprint g, without allocating. Same arithmetic as overlaps. */
export function overlapsAt(ax:number,ay:number,aAngle:number,f:Footprint,b:Point & {angle:number},g:Footprint):boolean {
 const dx=b.x-ax,dy=b.y-ay;
 return axisOverlaps(aAngle,dx,dy,aAngle,f,b.angle,g)&&axisOverlaps(aAngle+Math.PI/2,dx,dy,aAngle,f,b.angle,g)&&axisOverlaps(b.angle,dx,dy,aAngle,f,b.angle,g)&&axisOverlaps(b.angle+Math.PI/2,dx,dy,aAngle,f,b.angle,g);
}
export function overlaps(a:Point & {angle:number;kind:Kind},b:Point & {angle:number;kind:Kind}):boolean {
 return overlapsAt(a.x,a.y,a.angle,footprint(a.kind),b,footprint(b.kind));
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
