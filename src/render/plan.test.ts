import {describe,it,expect} from 'vitest';
import {GameEngine,type Actor} from '../game/engine';
import {equipmentParts} from './EquipmentMeshes';
import {visibleParts} from './MeshLOD';
import {surfaceHeight} from './Camera';
import {FramePlan,INSTANCE_FLOATS,inVision,planFrame} from './plan';
import {FRAME_BUDGET,frameBudgetViolations} from './frameBudgets';
import {actorRadius} from './MeshLOD';
import {referenceCamera} from './legacyFrame';
import {BIG_VIEW as VIEW,defaultCamera as camera,kinds,opening,roster,rng,sceneOf,staticTerrain} from './testScenes';

const actorTriangles=(p:FramePlan)=>{let n=0;for(let i=0;i<p.batchCount;i++)n+=p.batches[i].faces.length*p.batches[i].count;return n;};

describe('the opening scene (seed 1, zoom 1)',()=>{
 const plan=planFrame(opening(),camera(),VIEW);
 it('is 14 actors, 106 parts, 102 instanced draws and 2,638 actor triangles per pass',()=>{
  expect(plan.instanceCount).toBe(106);
  expect(plan.batchCount).toBe(102);
  expect(actorTriangles(plan)).toBe(2638);
 });
 it('has 6,288 terrain triangles: 5,580 ground and 708 vegetation',()=>{
  expect(plan.terrainTriangles).toBe(6288);
  expect(staticTerrain.length/18).toBe(6288);
 });
 it('counts every pass: the shadow pass draws terrain and the 102 batches; the colour pass adds the fog draw',()=>{
  const [shadow,colour,particles,rain,overlay]=plan.passes;
  expect(shadow).toMatchObject({name:'shadow',drawCalls:1+102,triangles:6288+2638,instances:106});
  expect(colour).toMatchObject({name:'colour',drawCalls:1+1+102,triangles:6288+plan.sceneVertices/3+2638,instances:106});
  expect(plan.sceneVertices/3).toBe(4054);
  expect([particles.drawCalls,rain.drawCalls,overlay.drawCalls]).toEqual([0,0,0]);
 });
 it('totals over all passes',()=>{
  expect(plan.stats).toEqual({drawCalls:207,triangles:21906,instances:212});
 });
 it('is within the frame budget',()=>{expect(frameBudgetViolations(plan.stats)).toEqual([]);});
});

describe('passes other than the lit scene',()=>{
 it('counts the selection marker with the particles (blended, no shadow), and particles, rain and overlays as their own draws',()=>{
  const e=new GameEngine({seed:1});e.revealExplored();const a=e.actors.find(x=>x.team==='blue')!;a.selected=true;a.hp=a.maxHp/2;
  const particles=[{kind:'smoke' as const,x:a.x,y:a.y,z:5,age:.5,life:2,size:3},{kind:'flash' as const,x:a.x,y:a.y,z:5,age:.1,life:.18,size:9}];
  const p=planFrame(sceneOf(e.actors,{vision:e.visionSources,explored:(x,y)=>e.isExplored(x,y),particles}),camera(),VIEW);
  expect(p.selection.count).toBeGreaterThan(0);
  const [shadow,colour,part,,overlay]=p.passes;
  expect(shadow.drawCalls).toBe(1+p.batchCount);
  expect(colour.drawCalls).toBe(1+(p.sceneVertices>0?1:0)+p.batchCount);
  expect(part.drawCalls).toBe(3);expect(part.triangles).toBe(16+p.selection.count/3);
  expect(overlay.drawCalls).toBe(1);expect(overlay.triangles).toBeGreaterThan(0);
 });
 it('rains only inside vision',()=>{
  const dry=planFrame(sceneOf([],{time:0,simulationTime:0,vision:[{x:620,y:450,radius:5000}]}),camera(),VIEW);
  const wet=planFrame(sceneOf([],{time:0,simulationTime:180000/4,vision:[{x:620,y:450,radius:5000}]}),camera(),VIEW);
  const blind=planFrame(sceneOf([],{time:0,simulationTime:180000/4,vision:[]}),camera(),VIEW);
  expect(dry.rain.count).toBe(0);expect(wet.rain.count).toBeGreaterThan(0);expect(blind.rain.count).toBe(0);
  expect(wet.passes[3].drawCalls).toBe(1);
 });
});

describe('frame budgets',()=>{
 it('the full roster in view exceeds the draw-call budget (a genuine plan, not a constant)',()=>{
  const p=planFrame(roster(),camera(),VIEW);
  expect(p.batchCount).toBeGreaterThan(FRAME_BUDGET.drawCalls/2);
  expect(p.stats.drawCalls).toBe(p.passes.reduce((n,x)=>n+x.drawCalls,0));
  expect(p.selection.count).toBeGreaterThan(0);
  expect(p.passes[0].drawCalls).toBe(1+p.batchCount);
  const violations=frameBudgetViolations(p.stats);
  expect(violations).toHaveLength(1);
  expect(violations[0]).toMatch(/^draw calls \d+ exceed the budget of 600$/);
 });
 it('enough triangles exceed the triangle budget while the draw budget holds',()=>{
  const e=new GameEngine({seed:1});const heavy=e.spawn('carrier','blue',620,450);heavy.selected=true;
  const per=equipmentParts(heavy,0).reduce((n,x)=>n+x.faces.length,0);
  const copies=Math.ceil(FRAME_BUDGET.triangles/(2*per))+1;
  const crowd=Array.from({length:copies},(_,i)=>({...heavy,id:1000+i}));
  const p=planFrame(sceneOf(crowd),camera(),VIEW);
  expect(p.instanceCount).toBe(copies*equipmentParts(heavy,0).length);
  const violations=frameBudgetViolations(p.stats);
  expect(violations).toHaveLength(1);
  expect(violations[0]).toMatch(/^triangles \d+ exceed the budget of 1500000$/);
 });
 it('reports each exceeded limit, and nothing at the limit',()=>{
  const stats={drawCalls:10,triangles:100,instances:0};
  expect(frameBudgetViolations(stats,{drawCalls:10,triangles:100})).toEqual([]);
  expect(frameBudgetViolations(stats,{drawCalls:9,triangles:99})).toHaveLength(2);
 });
 it('the budgets are the contract numbers',()=>{expect(FRAME_BUDGET).toEqual({drawCalls:600,triangles:1_500_000});});
});

describe('culling and detail equal an independent frustum and projected-size oracle',()=>{
 /** The renderer's choice, restated: skip embarked actors and those whose bounding sphere is outside the frustum (a per-plane
  * distance test on an independently built look-at camera), keep the parts `visibleParts` keeps at the projected scale of the
  * actor, and place each part at the actor's pose. Returns "mesh id|pose" strings and the batch keys. */
 const oracle=(actors:readonly Actor[],time:number,cam:{x:number;y:number;distance:number;yaw:number;pitch:number},view:{width:number;height:number},ids:Map<unknown,number>)=>{
  const instances:string[]=[],keys=new Map<string,unknown>(),ref=referenceCamera(cam,view);
  for(const a of actors){
   if(a.embarkedIn)continue;
   if(!ref.sees(a.x,a.y,surfaceHeight(a.x,a.y),actorRadius(a,time)))continue;
   const cos=Math.cos(a.angle),sin=Math.sin(a.angle);
   for(const {index,part} of visibleParts(a,time,ref.scaleAt(a.x,a.y,surfaceHeight(a.x,a.y)))){
    keys.set(a.kind+':'+a.team+':part:'+index,part.faces);
    if(!ids.has(part.faces))ids.set(part.faces,ids.size);
    const pose=[a.x+part.x*cos-part.y*sin,a.y+part.x*sin+part.y*cos,surfaceHeight(a.x,a.y)+part.z,a.angle+part.angle,part.pitch??0].map(Math.fround);
    instances.push(ids.get(part.faces)+'|'+pose.join(','));
   }
  }
  return {instances:instances.sort(),keys};
 };
 it('plans the same (actor, part) instances for 200 seeded scenes and cameras',()=>{
  const random=rng(7),plan=new FramePlan(),e=new GameEngine({seed:1});let dropped=0,culled=0,total=0;
  Array.from({length:14},()=>e.spawn(kinds[Math.floor(random()*kinds.length)],random()<.5?'blue':'red',0,0));
  for(let n=0;n<200;n++){
   // The same actors re-posed, re-selected and re-embarked every iteration.
   for(const a of e.actors){a.x=random()*1240;a.y=random()*900;a.angle=random()*6.28;a.selected=random()<.3;a.embarkedIn=random()<.1?1:undefined;}
   const cam={x:random()*1240,y:random()*900,distance:200+random()*1800,yaw:random()*6.28-3.14,pitch:(35+random()*45)*Math.PI/180},view={width:400+Math.floor(random()*1500),height:300+Math.floor(random()*800)},time=Math.floor(random()*100000);
   const ids=new Map<unknown,number>(),expected=oracle(e.actors,time,cam,view,ids);
   planFrame(sceneOf(e.actors,{time}),cam,view,plan);
   const planned:string[]=[];
   for(let b=0;b<plan.batchCount;b++){
    const batch=plan.batches[b];if(!ids.has(batch.faces))ids.set(batch.faces,ids.size);
    for(let i=batch.first;i<batch.first+batch.count;i++)planned.push(ids.get(batch.faces)+'|'+Array.from(plan.instances.subarray(i*INSTANCE_FLOATS,(i+1)*INSTANCE_FLOATS)).join(','));
   }
   expect(planned.sort()).toEqual(expected.instances);
   expect(plan.batchCount).toBe(expected.keys.size);
   expect(new Set(expected.keys.values()).size).toBe(expected.keys.size);
   total+=expected.instances.length;
   const ref=referenceCamera(cam,view);
   dropped+=e.actors.reduce((m,a)=>m+(a.selected||a.embarkedIn?0:equipmentParts(a,time).length-visibleParts(a,time,ref.scaleAt(a.x,a.y,surfaceHeight(a.x,a.y))).length),0);
   culled+=e.actors.filter(a=>!a.embarkedIn&&!ref.sees(a.x,a.y,surfaceHeight(a.x,a.y),actorRadius(a,time))).length;
  }
  // The run must actually exercise level of detail and culling, or equality proves nothing.
  expect(total).toBeGreaterThan(5000);expect(dropped).toBeGreaterThan(200);expect(culled).toBeGreaterThan(200);
 });
});

describe('reuse and purity',()=>{
 const sameBuffers=(a:FramePlan,b:FramePlan)=>a.instances===b.instances&&a.vertices===b.vertices&&a.viewProj===b.viewProj;
 it('plans the same scene twice into the same backing buffers and batch records',()=>{
  const plan=new FramePlan(),scene=opening();
  planFrame(scene,camera(),VIEW,plan);
  const instances=plan.instances,vertices=plan.vertices,batches=plan.batches.slice(0,plan.batchCount),records=plan.batches,first=plan.stats;
  planFrame(scene,camera(),VIEW,plan);
  expect(plan.instances).toBe(instances);expect(plan.vertices).toBe(vertices);expect(plan.batches).toBe(records);
  batches.forEach((b,i)=>expect(plan.batches[i]).toBe(b));
  expect(plan.stats).toBe(first);
 });
 it('a smaller frame keeps the buffers; a larger one grows them and they are then kept',()=>{
  const plan=new FramePlan();
  planFrame(sceneOf([]),camera(),VIEW,plan);const small=plan.instances;
  planFrame(roster(),camera(),VIEW,plan);
  expect(plan.instances).not.toBe(small);expect(plan.instances.length).toBeGreaterThanOrEqual(plan.instanceCount*INSTANCE_FLOATS);
  const grown=plan.instances;
  planFrame(sceneOf([]),camera(),VIEW,plan);planFrame(roster(),camera(),VIEW,plan);
  expect(plan.instances).toBe(grown);
 });
 it('equal input gives equal output whatever the plan held before',()=>{
  const scene=opening(),fresh=planFrame(scene,camera(),VIEW),used=new FramePlan();
  planFrame(roster(),{x:100,y:100,distance:400,yaw:1,pitch:1},{width:800,height:600},used);
  planFrame(scene,camera(),VIEW,used);
  expect(sameBuffers(fresh,used)).toBe(false);
  const n=fresh.instanceCount*INSTANCE_FLOATS;
  expect(used.instanceCount).toBe(fresh.instanceCount);
  expect(Array.from(used.instances.subarray(0,n))).toEqual(Array.from(fresh.instances.subarray(0,n)));
  expect(Array.from(used.vertices.subarray(0,used.vertexFloats))).toEqual(Array.from(fresh.vertices.subarray(0,fresh.vertexFloats)));
  expect(used.stats).toEqual(fresh.stats);expect(used.passes).toEqual(fresh.passes);
  expect(Array.from(used.viewProj)).toEqual(Array.from(fresh.viewProj));
 });
 it('inVision is true only inside a circle',()=>{
  expect(inVision([{x:0,y:0,radius:5}],3,0)).toBe(true);expect(inVision([{x:0,y:0,radius:5}],5,0)).toBe(false);expect(inVision([],0,0)).toBe(false);
 });
});
