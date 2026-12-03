import {afterAll,describe,expect,it,vi} from 'vitest';
import type {Actor,GameEngine,Kind} from './engine';
import {IRON_VALLEY,setTerrain} from './terrain';
import {buildJam} from './pathJamSupport';

/** Counts every box-overlap test the engine runs, whichever of the two geometry entry points it calls. */
const counter=vi.hoisted(()=>({overlapTests:0}));
vi.mock('./geometry',async importOriginal=>{
 const real=await importOriginal<typeof import('./geometry')>();
 return {...real,
  overlaps:(...args:Parameters<typeof real.overlaps>)=>{counter.overlapTests++;return real.overlaps(...args);},
  overlapsAt:(...args:Parameters<typeof real.overlapsAt>)=>{counter.overlapTests++;return real.overlapsAt(...args);}};
});
afterAll(()=>setTerrain(IRON_VALLEY));

type Host={cellBlocked:(...args:unknown[])=>boolean;findPath:(a:Actor,x:number,y:number,dynamic?:boolean)=>unknown[]};
/** Runs one dynamic re-plan around a jam; returns the blocked checks it made (one per node probe) and the overlap tests those cost. */
function replan(engine:GameEngine,a:Actor,tx:number,ty:number){
 const host=engine as unknown as Host,original=host.cellBlocked;let checks=0;
 host.cellBlocked=function(this:unknown,...args:unknown[]){checks++;return original.apply(this,args);};
 counter.overlapTests=0;const path=host.findPath(a,tx,ty,true);host.cellBlocked=original;
 return {checks,overlapTests:counter.overlapTests,path};
}

describe('WP-034: a dynamic re-plan does not scan every actor at every node',()=>{
 it.each([[100,'large','mainTank'],[200,'large','rifle'],[200,'medium','lightTank']] as const)('%i actors on %s, %s: at most 2 overlap tests per blocked check',(count,size,kind:Kind)=>{
  const {engine,mover,centre}=buildJam(count,size,5,'land',kind,1.1);
  mover.x-=140;
  const {checks,overlapTests,path}=replan(engine,mover,centre.x+170,centre.y);
  expect(path.length).toBeGreaterThan(0);
  expect(checks).toBeGreaterThan(300); // a real search, not an immediate refusal
  expect(overlapTests).toBeGreaterThan(0); // the geometry mock is live: it does not apply when Vitest loads modules twice (WP-067)
  expect(overlapTests).toBeLessThanOrEqual(2*checks);
 });
});
