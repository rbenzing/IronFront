import {describe,it,expect} from 'vitest';
import {createGlRenderer} from './gl';
import {FramePlan,INSTANCE_FLOATS,VERTEX_FLOATS,planFrame,type PlanScene} from './plan';
import {recordingGl,type Attrib,type DrawSnapshot,type FakeBuffer} from './glRecorder';
import {BIG_VIEW,defaultCamera,opening,richScene,roster,sceneOf,staticTerrain} from './testScenes';

const W=1280,H=1024;
const same=(a:ArrayLike<number>,b:ArrayLike<number>)=>a.length===b.length&&Array.from(a).every((v,i)=>v===b[i]);
const flatten=(faces:readonly {a:number[];b:number[];c:number[];color:number[]}[])=>faces.flatMap(f=>[...f.a,...f.color,...f.b,...f.color,...f.c,...f.color]).map(Math.fround);
type Rec=ReturnType<typeof recordingGl>;

/** Executes frames of a scene and hands back the draw calls recorded for each, with the state at each call. */
function setup(){
 const rec=recordingGl(),renderer=createGlRenderer(rec.gl,staticTerrain),plan=new FramePlan();
 const frame=(scene:PlanScene,camera=defaultCamera(),view=BIG_VIEW)=>{
  const before=rec.draws.length;planFrame(scene,camera,view,plan);renderer.execute(plan,W,H);
  return {plan,draws:rec.draws.slice(before)};
 };
 return {rec,renderer,frame};
}
const buffer=(a:Attrib|undefined):FakeBuffer=>a!.buffer!;

/** Position and colour: interleaved, 6 floats a vertex, pointers at offsets 0 and 12 into `source`; no instance attribute on. */
function expectVertexLayout(d:DrawSnapshot,source:ArrayLike<number>,vertices:number,checked:Set<string>){
 const {pos,color,instancePose,instancePitch}=d.attribs;
 for(const [attr,offset] of [[pos,0],[color,12]] as const)expect(attr).toMatchObject({enabled:true,size:3,type:'FLOAT',normalized:false,stride:VERTEX_FLOATS*4,offset,divisor:0});
 expect(buffer(pos)).toBe(buffer(color));
 const n=vertices*VERTEX_FLOATS,key=buffer(pos).id+':'+n;
 if(!checked.has(key)){checked.add(key);expect(same(buffer(pos).data.subarray(0,n),Array.prototype.slice.call(source,0,n))).toBe(true);} // contents, once per buffer and extent
 expect(instancePose?.enabled??false).toBe(false);expect(instancePitch?.enabled??false).toBe(false);
}

function expectLitPass(plan:FramePlan,draws:DrawSnapshot[],shadow:boolean,vertices:number,checked:Set<string>){
 expect(draws).toHaveLength(1+(vertices>0?1:0)+plan.batchCount);
 const fb=draws[0].framebuffer;
 for(const d of draws){
  expect(d.framebuffer).toBe(shadow?fb:null);
  expect(d.viewport).toEqual(shadow?[0,0,2048,2048]:[0,0,W,H]);
  expect(d.caps).toEqual(shadow?['DEPTH_TEST','POLYGON_OFFSET_FILL']:['DEPTH_TEST']);
  expect(d.polygonOffset).toEqual([1,2]);
  expect(d.depthMask).toBe(true);
  expect(d.uniforms).toMatchObject({shadowPass:shadow?1:0,unlit:0,opacity:1,shadowMap:0,viewProj:Array.from(plan.viewProj),lightMatrix:Array.from(plan.lightMatrix),sunDirection:Array.from(plan.sun.direction),lightStrength:[plan.sun.ambient,plan.sun.intensity]});
  expect(d.texture0?.size).toBe(shadow?1:2048);
 }
 if(shadow)expect(fb).not.toBeNull();
 const [terrain,...rest]=draws;
 expect(terrain).toMatchObject({call:'drawArrays',first:0,count:staticTerrain.length/VERTEX_FLOATS});expect(terrain.uniforms.instanced).toBe(0);
 expectVertexLayout(terrain,staticTerrain,staticTerrain.length/VERTEX_FLOATS,checked);
 if(vertices>0){
  const dynamic=rest.shift()!;
  expect(dynamic).toMatchObject({call:'drawArrays',first:0,count:vertices});expect(dynamic.uniforms.instanced).toBe(0);
  expectVertexLayout(dynamic,plan.vertices,vertices,checked);
 }
 const stride=INSTANCE_FLOATS*4,placed=Array.from(plan.instances.subarray(0,plan.instanceCount*INSTANCE_FLOATS));
 rest.forEach((d,i)=>{
  const batch=plan.batches[i],{pos,instancePose:pose,instancePitch:pitch}=d.attribs;
  expect(d).toMatchObject({call:'drawArraysInstanced',first:0,count:batch.faces.length*3,instances:batch.count});
  expect(d.uniforms.instanced).toBe(1);
  expect(pos).toMatchObject({enabled:true,size:3,type:'FLOAT',stride:VERTEX_FLOATS*4,offset:0,divisor:0});
  expect(d.attribs.color).toMatchObject({enabled:true,size:3,type:'FLOAT',stride:VERTEX_FLOATS*4,offset:12,divisor:0});
  expect(same(buffer(pos).data,flatten(batch.faces as never))).toBe(true);
  expect(pose).toMatchObject({enabled:true,size:4,type:'FLOAT',normalized:false,stride,offset:batch.first*stride,divisor:1});
  expect(pitch).toMatchObject({enabled:true,size:1,type:'FLOAT',normalized:false,stride,offset:batch.first*stride+16,divisor:1});
  expect(buffer(pitch)).toBe(buffer(pose));expect(buffer(pose)).not.toBe(buffer(pos));
  if(!checked.has('i'+buffer(pose).id+':'+i)&&i===0){checked.add('i'+buffer(pose).id+':0');expect(same(buffer(pose).data,placed)).toBe(true);}
 });
}

function expectFrame(plan:FramePlan,draws:DrawSnapshot[],rec:Rec){
 const checked=new Set<string>();let at=0;const take=(n:number)=>draws.slice(at,at+=n);
 const [shadowPass,colourPass,particlePass,rainPass,overlayPass]=plan.passes;
 expectLitPass(plan,take(shadowPass.drawCalls),true,0,checked);
 expectLitPass(plan,take(colourPass.drawCalls),false,plan.sceneVertices,checked);
 const particles=take(particlePass.drawCalls),rain=take(rainPass.drawCalls),overlay=take(overlayPass.drawCalls);
 expect(at).toBe(draws.length);
 // The selection markers, then particles in layer order, then rain: depth-tested, not depth-writing, alpha-blended, unlit, over the dynamic stream.
 const marker=plan.selection.count>0?[plan.selection]:[],ranges=[...marker,...plan.particleRanges.filter(r=>r.count>0),...(plan.rain.count>0?[plan.rain]:[])];
 [...particles,...rain].forEach((d,i)=>{
  const r=ranges[i];
  expect(d).toMatchObject({call:'drawArrays',first:r.first,count:r.count,framebuffer:null,viewport:[0,0,W,H],depthMask:false,blendFunc:['SRC_ALPHA','ONE_MINUS_SRC_ALPHA']});
  expect(d.caps).toEqual(['BLEND','DEPTH_TEST']);
  expect(d.uniforms).toMatchObject({unlit:1,opacity:r.opacity,instanced:0,shadowPass:0,viewProj:Array.from(plan.viewProj)});
  expectVertexLayout(d,plan.vertices,plan.vertexCount,checked);
 });
 expect(particles.slice(marker.length).map(d=>d.first)).toEqual(plan.particleRanges.filter(r=>r.count>0).map(r=>r.first));
 overlay.forEach(d=>{
  expect(d).toMatchObject({call:'drawArrays',first:plan.overlay.first,count:plan.overlay.count,framebuffer:null,viewport:[0,0,W,H],depthMask:true});
  expect(d.caps).toEqual([]);expect(d.uniforms).toMatchObject({unlit:1,opacity:1,instanced:0,viewProj:Array.from(plan.overlayProj)});
  // The overlay's vertices are pixels: its matrix is the pixel matrix, not the camera's.
  expect(d.uniforms.viewProj).not.toEqual(Array.from(plan.viewProj));
  expectVertexLayout(d,plan.vertices,plan.vertexCount,checked);
 });
 expect(rec.errors).toEqual([]);
}

describe('the GL executor, from the state at every draw call',()=>{
 const busy=richScene(0);
 it('executes a frame with every pass active exactly as planned',()=>{
  const {rec,frame}=setup(),{plan,draws}=frame(busy.scene,busy.camera,busy.view);
  expect(plan.passes.map(p=>p.drawCalls>0)).toEqual([true,true,true,true,true]);
  expect(plan.passes[2].drawCalls).toBeGreaterThanOrEqual(2);
  expect(draws).toHaveLength(plan.stats.drawCalls);
  expectFrame(plan,draws,rec);
  // The state the frame leaves behind.
  expect(rec.caps.has('BLEND')).toBe(false);expect(rec.caps.has('POLYGON_OFFSET_FILL')).toBe(false);expect(rec.caps.has('DEPTH_TEST')).toBe(true);
  expect(rec.state.depthMask).toBe(true);expect(rec.state.framebuffer).toBeNull();expect(rec.state.viewport).toEqual([0,0,W,H]);
 });
 it('a second frame, and a larger one after a smaller one, start from clean state and fit their buffers',()=>{
  const {rec,frame}=setup();
  let r=frame(opening());expectFrame(r.plan,r.draws,rec);
  r=frame(busy.scene,busy.camera,busy.view);expectFrame(r.plan,r.draws,rec);
  r=frame(roster(12));expectFrame(r.plan,r.draws,rec);
  r=frame(opening());expectFrame(r.plan,r.draws,rec);
 });
 it('issues exactly the draw calls and triangles the plan counted',()=>{
  const {frame}=setup(),{plan,draws}=frame(busy.scene,busy.camera,busy.view);
  expect(draws.length).toBe(plan.stats.drawCalls);
  expect(draws.reduce((n,d)=>n+d.count/3*d.instances,0)).toBe(plan.stats.triangles);
 });
 it('re-specifies each dynamic buffer once a frame to the bytes used, then fills it',()=>{
  const {rec,frame}=setup(),{plan}=frame(busy.scene,busy.camera,busy.view),firstVertexBytes=plan.vertexFloats*4,firstInstanceBytes=plan.instanceCount*INSTANCE_FLOATS*4;
  const dynamic=buffer(rec.draws.find(d=>d.call==='drawArrays'&&d.first===plan.overlay.first)!.attribs.pos),instances=buffer(rec.draws.find(d=>d.call==='drawArraysInstanced')!.attribs.instancePose);
  expect(dynamic.allocations).toEqual([firstVertexBytes]);expect(instances.allocations).toEqual([firstInstanceBytes]);
  const second=frame(roster(12));
  expect(dynamic.allocations).toEqual([firstVertexBytes,second.plan.vertexFloats*4]);
  expect(instances.allocations).toHaveLength(2);expect(instances.allocations[1]).toBe(second.plan.instanceCount*INSTANCE_FLOATS*4);
  expect(rec.errors).toEqual([]);
 });
 it('looks nothing up after creation, and in the steady state creates no buffers or textures',()=>{
  const {rec,frame}=setup(),lookups=()=>rec.count('getUniformLocation')+rec.count('getAttribLocation');
  const created=lookups();frame(busy.scene,busy.camera,busy.view);
  const buffers=rec.count('createBuffer'),textures=rec.count('createTexture');
  frame(busy.scene,busy.camera,busy.view);frame(busy.scene,busy.camera,busy.view);
  expect(lookups()).toBe(created);expect(rec.count('createBuffer')).toBe(buffers);expect(rec.count('createTexture')).toBe(textures);
 });
 it('looks up exactly the uniforms the shaders declare',()=>{
  const {rec}=setup();
  expect(rec.calls.filter(c=>c.name==='getUniformLocation').map(c=>c.args[1]).sort()).toEqual(['instanced','lightMatrix','lightStrength','opacity','shadowMap','shadowPass','sunDirection','unlit','viewProj']);
 });
 it('releases every resource it created',()=>{
  const {rec,renderer,frame}=setup();frame(busy.scene,busy.camera,busy.view);
  expect(rec.live.size).toBeGreaterThan(0);renderer.dispose();expect(rec.live.size).toBe(0);
 });
 it('fails loudly when the shadow framebuffer is incomplete',()=>{
  const rec=recordingGl();
  const broken=new Proxy(rec.gl,{get:(t,n)=>n==='checkFramebufferStatus'?()=>0:Reflect.get(t,n)});
  expect(()=>createGlRenderer(broken,staticTerrain)).toThrow('Shadow framebuffer incomplete');
 });
 it('draws each move-order line over the overlay with blending at its own opacity, then leaves blending off', () => {
  const {frame}=setup(),{plan,draws}=frame(sceneOf([],{moveLines:[{fromX:620,fromY:450,toX:760,toY:470,opacity:.75},{fromX:620,fromY:450,toX:700,toY:500,opacity:.25}]}));
  const lines=draws.filter(d=>d.call==='drawArrays'&&d.uniforms.unlit===1&&d.caps.includes('BLEND')&&d.viewport[2]===W&&d.uniforms.viewProj.toString()===Array.from(plan.overlayProj).toString());
  expect(plan.lineCount).toBe(2);expect(lines.map(d=>[d.first,d.count,d.uniforms.opacity])).toEqual([[plan.lines[0].first,6,.75],[plan.lines[1].first,6,.25]]);
  expect(lines.every(d=>d.caps.includes('BLEND')&&!d.caps.includes('DEPTH_TEST'))).toBe(true);
 });
});
