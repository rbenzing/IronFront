import {describe,it,expect,vi} from 'vitest';

/** Counts every terrain height sample the plan asks for (`groundHeight`, which Camera re-exports as `surfaceHeight`, and `elevationAt`). */
const samples={count:0};
vi.mock('../game/terrain',async importOriginal=>{
 const real=await importOriginal<typeof import('../game/terrain')>();
 return {...real,groundHeight:(x:number,y:number)=>{samples.count++;return real.groundHeight(x,y);},elevationAt:(x:number,y:number)=>{samples.count++;return real.elevationAt(x,y);}};
});
const {GameEngine}=await import('../game/engine');
const {FramePlan,planFrame}=await import('./plan');
const {sceneOf}=await import('./testScenes');

describe('the selection marker\'s work',()=>{
 it('samples no terrain height per marker vertex: the cost of selecting is a few samples an actor, however many vertices the markers have',()=>{
  const e=new GameEngine({seed:1}),actors=['command','barracks','mainTank','rifle','fighter','command','power','factory'].map((k,i)=>e.spawn(k as 'command','blue',500+i*40,420+(i%3)*30));
  const camera={x:660,y:450,distance:500,yaw:0,pitch:.9},view={width:1280,height:1024},plan=new FramePlan();
  const samplesOf=(selected:boolean)=>{for(const a of actors)a.selected=selected;samples.count=0;planFrame(sceneOf(actors,{explored:()=>true}),camera,view,plan);return samples.count;};
  const unselected=samplesOf(false);expect(plan.selection.count).toBe(0);
  const selected=samplesOf(true);
  expect(plan.selection.count).toBeGreaterThan(1500); // a sample per vertex would add thousands
  // Selecting costs a few samples an actor (the health bar's anchor, full-detail parts), not one or more per marker vertex.
  expect(selected-unselected).toBeLessThanOrEqual(4*actors.length);
});
});
