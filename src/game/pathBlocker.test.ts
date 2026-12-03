import {afterAll,describe,expect,it} from 'vitest';
import {catalog} from './engine';
import type {Actor,GameEngine,Kind} from './engine';
import {footprint} from './geometry';
import {IRON_VALLEY,setTerrain} from './terrain';
import {PATH_STEP} from './world';
import type {MapSize} from './world';
import {buildJam,lcg} from './pathJamSupport';
import type {Zone} from './pathJamSupport';

afterAll(()=>setTerrain(IRON_VALLEY));

type Private={pathBlocker:(a:Actor,dynamic:boolean)=>(x:number,y:number)=>boolean;cellBlocked:(x:number,y:number,kind:Kind,id:number)=>boolean;findPath:(a:Actor,x:number,y:number,dynamic?:boolean)=>{x:number;y:number}[]};
const priv=(e:GameEngine)=>e as unknown as Private;

/** The separating-axis overlap exactly as it was written before WP-034 (the reference), kept here so the optimisation is compared with the original. */
function referenceOverlaps(a:{x:number;y:number;angle:number;kind:Kind},b:{x:number;y:number;angle:number;kind:Kind}):boolean{
 const f=footprint(a.kind),g=footprint(b.kind),axes=[a.angle,a.angle+Math.PI/2,b.angle,b.angle+Math.PI/2];
 return axes.every(t=>{const radius=(q:{length:number;width:number},h:number)=>Math.abs(Math.cos(t-h))*q.length/2+Math.abs(Math.sin(t-h))*q.width/2;return Math.abs((b.x-a.x)*Math.cos(t)+(b.y-a.y)*Math.sin(t))<radius(f,a.angle)+radius(g,b.angle);});
}
/** The blocked predicate exactly as findPath defined it before WP-034: every actor scanned, an object spread per test. */
const referenceBlocker=(e:GameEngine,a:Actor,dynamic:boolean)=>(x:number,y:number)=>priv(e).cellBlocked(x,y,a.kind,a.id)||(dynamic&&e.actors.some(b=>b.id!==a.id&&!b.embarkedIn&&b.hp>0&&catalog[b.kind].speed>0&&catalog[b.kind].domain!=='aircraft'&&referenceOverlaps({...a,x,y},b)));

const CASES:{count:number;size:MapSize;zone:Zone;mover:Kind}[]=[];
for(const size of ['medium','large'] as const)for(const count of [5,30,100,200])for(const [zone,mover] of [['land','rifle'],['land','mainTank'],['water','destroyer']] as const)CASES.push({count,size,zone,mover});

describe('WP-034: the route blocker answers exactly as the original predicate',()=>{
 it.each(CASES)('$count actors, $size, $zone, $mover: the same answer at every path-grid cell and off-grid point',({count,size,zone,mover})=>{
  let blockedCells=0,total=0;
  for(const [seed,angle] of [[3,.4],[11,2.2],[29,4.9]]){
   const jam=buildJam(count,size,seed,zone,mover,angle),{engine,mover:a,centre}=jam,fast=priv(engine).pathBlocker(a,true),slow=referenceBlocker(engine,a,true),rand=lcg(seed);
   for(let x=centre.x-220;x<=centre.x+220;x+=PATH_STEP/2)for(let y=centre.y-220;y<=centre.y+220;y+=PATH_STEP/2)for(const [px,py] of [[x,y],[x+rand()*PATH_STEP,y+rand()*PATH_STEP]]){
    const want=slow(px,py);total++;if(want)blockedCells++;
    if(fast(px,py)!==want)throw new Error(`predicate differs at (${px},${py}): reference ${want}`);
   }
   // Static searches (no dynamic blockers) must match too.
   const fastStatic=priv(engine).pathBlocker(a,false),slowStatic=referenceBlocker(engine,a,false);
   for(let x=centre.x-100;x<=centre.x+100;x+=PATH_STEP)for(let y=centre.y-100;y<=centre.y+100;y+=PATH_STEP)expect(fastStatic(x,y)).toBe(slowStatic(x,y));
  }
  expect(blockedCells).toBeGreaterThan(0); // the sweep reaches cells the jam blocks
  expect(blockedCells).toBeLessThan(total); // and cells it leaves free
 });

 it.each([[30,'medium','land','rifle'],[100,'large','land','mainTank'],[100,'large','water','destroyer'],[200,'large','land','lightTank']] as const)('%i actors, %s, %s, %s: findPath returns identical paths',(count,size,zone,mover)=>{
  let paths=0;
  for(const [seed,angle] of count>=100?[[5,1.1]]:[[5,1.1],[17,3.7]]){
   const {engine,mover:a,centre}=buildJam(count,size,seed,zone,mover,angle);
   a.x-=140; // just outside the jam, so a route exists but has to go around it
   for(const [dx,dy] of [[150,0],[-170,60],[40,-190]]){
    const tx=centre.x+dx,ty=centre.y+dy,fast=priv(engine).findPath(a,tx,ty,true);
    const host=priv(engine),original=host.pathBlocker;
    host.pathBlocker=(b,dynamic)=>referenceBlocker(engine,b,dynamic);
    const slow=host.findPath(a,tx,ty,true);host.pathBlocker=original;
    expect(fast).toEqual(slow);if(slow.length)paths++;
    expect(priv(engine).findPath(a,tx,ty)).toEqual((()=>{host.pathBlocker=(b,d)=>referenceBlocker(engine,b,d);const r=host.findPath(a,tx,ty);host.pathBlocker=original;return r;})());
   }
  }
  expect(paths).toBeGreaterThan(0);
 });
});
