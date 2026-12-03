import {describe,it,expect} from 'vitest';
import {FramePlan,PARTICLE_KINDS,INSTANCE_FLOATS,VERTEX_FLOATS,buildTerrainVertices,planFrame} from './plan';
import {legacyFrame,legacyTerrain} from './legacyFrame';
import {richScene,sceneOf,defaultCamera,BIG_VIEW,staticTerrain} from './testScenes';
import {randomTerrain,setTerrain,IRON_VALLEY} from '../game/terrain';

/** Index of the first float that differs from `expected` (rounded to float32 as the GPU stream is), or -1; length differences count. */
const firstDifference=(actual:ArrayLike<number>,expected:readonly number[])=>{
 if(actual.length!==expected.length)return -2-Math.min(actual.length,expected.length);
 for(let i=0;i<expected.length;i++)if(actual[i]!==Math.fround(expected[i]))return i;
 return -1;
};
/** Like `firstDifference` but within `tolerance`: the camera-dependent streams come from an oracle that derives the camera another way. */
const firstFar=(actual:ArrayLike<number>,expected:readonly number[],absolute=1e-3,relative=0)=>{
 if(actual.length!==expected.length)return -2-Math.min(actual.length,expected.length);
 for(let i=0;i<expected.length;i++)if(!(Math.abs(actual[i]-expected[i])<=absolute+relative*Math.abs(expected[i])))return i;
 return -1;
};
const SEEDS=Array.from({length:14},(_,i)=>i);

describe('the plan reproduces the previous renderer, float for float',()=>{
 const plan=new FramePlan(),seen={casters:0,scene:0,rain:0,overlay:0,pitched:0,particleKinds:new Set<string>(),rainySeeds:0,order:0};
 it.each(SEEDS)('scene %i: vertex streams, batch order and frame uniforms',seed=>{
  const {scene,camera,view}=richScene(seed);
  planFrame(scene,camera,view,plan);
  const old=legacyFrame({...scene,camera,view});
  const V=VERTEX_FLOATS;
  // Intended change (WP-068): the selection marker is no longer drawn into the lit scene (it was the only shadow caster), so the oracle
  // draws none; the plan's marker range is checked in selectionMarker.test.ts. Everything else is exact.
  // The lit scene's ore, shots and fog, in one stream.
  expect(firstDifference(plan.vertices.subarray(0,plan.sceneVertices*V),old.scene)).toBe(-1);
  // Particle layers, rain, overlays: contiguous after the scene, in the old order, with the old opacities.
  // The selection markers sit between the lit scene and the particles.
  expect(plan.selection.first).toBe(plan.sceneVertices);
  let at=plan.sceneVertices+plan.selection.count;
  PARTICLE_KINDS.forEach((kind,k)=>{
   const range=plan.particleRanges[k],layer=old.particles[k];
   expect(layer.kind).toBe(kind);expect(range.first).toBe(at);expect(range.opacity).toBe(layer.opacity);
   expect(firstFar(plan.vertices.subarray(range.first*V,(range.first+range.count)*V),layer.data)).toBe(-1);
   at+=range.count;if(range.count>0)seen.particleKinds.add(kind);
  });
  expect(plan.rain.first).toBe(at);expect(plan.rain.opacity).toBe(.45);
  expect(firstFar(plan.vertices.subarray(plan.rain.first*V,(plan.rain.first+plan.rain.count)*V),old.rain)).toBe(-1);
  at+=plan.rain.count;
  expect(plan.overlay.first).toBe(at);expect(plan.overlay.opacity).toBe(1);
  expect(firstFar(plan.vertices.subarray(plan.overlay.first*V,(plan.overlay.first+plan.overlay.count)*V),old.overlay)).toBe(-1);
  expect(plan.vertexFloats).toBe((at+plan.overlay.count)*V);
  // Batches in the old order (first appearance), instances in the old order within each, poses as the old code wrote them.
  expect(plan.batchCount).toBe(old.batches.length);
  old.batches.forEach((b,i)=>{
   const batch=plan.batches[i];
   expect(batch.faces).toBe(b.faces);expect(batch.count).toBe(b.poses.length);
   const got=plan.instances.subarray(batch.first*INSTANCE_FLOATS,(batch.first+batch.count)*INSTANCE_FLOATS);
   expect(firstDifference(got,b.poses.flat())).toBe(-1);
   if(b.poses.some(p=>p[4]!==0))seen.pitched++;
  });
  // Frame uniforms: projection, light, sun with the cloud dimming applied.
  expect(firstFar(plan.viewProj,old.uniforms.viewProj,1e-7,1e-6)).toBe(-1);
  expect(Array.from(plan.lightMatrix)).toEqual(old.uniforms.lightMatrix);
  expect(Array.from(plan.sun.direction)).toEqual(old.uniforms.sunDirection);
  expect(plan.sun.ambient).toBe(old.uniforms.ambient);expect(plan.sun.intensity).toBe(old.uniforms.intensity);
  if(old.uniforms.intensity<.65)seen.rainySeeds++;
  seen.casters+=plan.selection.count*V;seen.scene+=old.scene.length;seen.rain+=old.rain.length;seen.overlay+=old.overlay.length;
 });
 it('the scenes exercised every part of the frame, or equality above would prove little',()=>{
  expect(seen.casters).toBeGreaterThan(1000);expect(seen.scene).toBeGreaterThan(10000);expect(seen.rain).toBeGreaterThan(500);expect(seen.overlay).toBeGreaterThan(5000);
  expect([...seen.particleKinds].sort()).toEqual([...PARTICLE_KINDS].sort());
  expect(seen.pitched).toBeGreaterThan(5);expect(seen.rainySeeds).toBeGreaterThan(3);
 });
});

describe('terrain',()=>{
 it('is shaded and vegetated exactly as before',()=>{
  expect(firstDifference(staticTerrain,legacyTerrain())).toBe(-1);
 });
 it('follows the active map: a build after setTerrain is that map, not the previous one',()=>{
  const before=buildTerrainVertices();
  setTerrain(randomTerrain(5));
  try{
   const after=buildTerrainVertices();
   expect(firstDifference(after,legacyTerrain())).toBe(-1);
   expect(after.length===before.length&&after.every((v,i)=>v===before[i])).toBe(false);
  }finally{setTerrain(IRON_VALLEY);}
 });
 it('counts the terrain triangles of the array it is given, whatever its length',()=>{
  for(const triangles of [0,1,100,6372]){
   const p=planFrame(sceneOf([],{terrain:new Float32Array(triangles*3*VERTEX_FLOATS)}),defaultCamera(),BIG_VIEW);
   expect(p.terrainTriangles).toBe(triangles);
   expect(p.passes[0].triangles).toBe(triangles);
  }
 });
});
