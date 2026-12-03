import type {Kind} from './engine';
import {footprint,overlapsAt,type Footprint,type Point} from './geometry';

/** A mobile body that can block a route: where it stands, which way it faces, what it is. */
export type Blocker=Point&{angle:number;kind:Kind};
interface Entry{b:Blocker;g:Footprint;reach2:number}
/** Side of a bucket, in world units: about a path-grid step, so a node reads one short list. */
const CELL=32,OFFSET=1024;
const key=(cx:number,cy:number)=>(cy+OFFSET)*65536+(cx+OFFSET);

/**
 * Answers "would a body of kind `a.kind` heading `a.angle`, standing at (x,y), overlap any of `others`?" for one route search.
 * Each blocker is filed under every bucket its bounding circle can reach (its circumradius plus the mover's, plus 1 for rounding), so a
 * query reads one bucket and runs the exact box test only on blockers whose centres are within that reach. Two boxes whose interiors
 * meet always have centres closer than the sum of their circumradii, so no overlap is missed: the answer equals testing every blocker.
 */
export function blockerIndex(a:{angle:number;kind:Kind},others:readonly Blocker[]):(x:number,y:number)=>boolean{
 const f=footprint(a.kind),ra=Math.hypot(f.length,f.width)/2,buckets=new Map<number,Entry[]>(),byKind=new Map<Kind,Footprint>();
 for(const b of others){
  let g=byKind.get(b.kind);if(!g){g=footprint(b.kind);byKind.set(b.kind,g);}
  const r=ra+Math.hypot(g.length,g.width)/2+1,entry:Entry={b,g,reach2:r*r};
  for(let cy=Math.floor((b.y-r)/CELL);cy<=Math.floor((b.y+r)/CELL);cy++)for(let cx=Math.floor((b.x-r)/CELL);cx<=Math.floor((b.x+r)/CELL);cx++){
   const k=key(cx,cy),list=buckets.get(k);if(list)list.push(entry);else buckets.set(k,[entry]);
  }
 }
 return (x,y)=>{
  const list=buckets.get(key(Math.floor(x/CELL),Math.floor(y/CELL)));if(!list)return false;
  for(const e of list){const dx=e.b.x-x,dy=e.b.y-y;if(dx*dx+dy*dy<e.reach2&&overlapsAt(x,y,a.angle,f,e.b,e.g))return true;}
  return false;
 };
}
