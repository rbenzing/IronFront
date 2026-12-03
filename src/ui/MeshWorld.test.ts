import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {IRON_VALLEY,randomTerrain,setTerrain} from '../game/terrain';
import type {ImpactEffect} from '../game/combat';
import {recordingGl,type DrawSnapshot} from '../render/glRecorder';
import {buildTerrainVertices} from '../render/plan';
import {meshRenderer} from './MeshWorld';

/** A canvas whose WebGL 2 context is the recording stand-in; `clientWidth` and `clientHeight` are CSS pixels. */
function stub(width=800,height=600){
 const rec=recordingGl();
 const canvas={clientWidth:width,clientHeight:height,width:300,height:150,getContext:()=>rec.gl} as unknown as HTMLCanvasElement;
 return {rec,canvas};
}
const everywhere=[{x:620,y:450,radius:5000}];
const colourDraws=(draws:DrawSnapshot[])=>draws.filter(d=>d.framebuffer===null);
const blended=(draws:DrawSnapshot[])=>draws.filter(d=>d.caps.includes('BLEND'));
const flash={x:620,y:450,radius:12,remaining:360,duration:360,ammo:'he'} as ImpactEffect;

// Node has no devicePixelRatio; a browser always does.
beforeEach(()=>{vi.stubGlobal('devicePixelRatio',1);});
afterEach(()=>{setTerrain(IRON_VALLEY);vi.unstubAllGlobals();});

describe('meshRenderer',()=>{
 it('rejects with an Error that says WebGL 2 is required when it is unavailable',async()=>{
  const canvas={getContext:()=>null} as unknown as HTMLCanvasElement;
  const failure=await meshRenderer(canvas).then(()=>null,e=>e);
  expect(failure).toBeInstanceOf(Error);expect(failure.message).toContain('WebGL 2 is required');
 });
 it.each([[1,800,600],[2,1600,1200],[1.5,1200,900],[0,800,600]])('sizes the canvas and viewport in device pixels at devicePixelRatio %s',async(ratio,w,h)=>{
  vi.stubGlobal('devicePixelRatio',ratio);
  const {rec,canvas}=stub(),r=await meshRenderer(canvas);
  r.draw([],0,everywhere);
  expect([canvas.width,canvas.height]).toEqual([w,h]);
  expect(colourDraws(rec.draws).every(d=>d.viewport[2]===w&&d.viewport[3]===h&&d.viewport[0]===0&&d.viewport[1]===0)).toBe(true);
  expect(rec.state.viewport).toEqual([0,0,w,h]);
 });
 it('updates the particle simulation every draw: an impact in vision becomes drawn particles, none without one',async()=>{
  const {rec,canvas}=stub(),r=await meshRenderer(canvas);
  r.draw([],0,everywhere);
  expect(blended(rec.draws)).toHaveLength(0);
  const before=rec.draws.length;
  r.draw([],16,everywhere,[],[flash]);
  const layers=blended(rec.draws.slice(before));
  expect(layers.length).toBeGreaterThan(0);
  expect(layers.every(d=>d.depthMask===false&&d.uniforms.unlit===1)).toBe(true);
 });
 it('passes `explored` through to the fog: every cell is asked, and explored ground is not shrouded',async()=>{
  const cells=62*45,fogVertices=cells*6;
  const fog=(draws:DrawSnapshot[])=>colourDraws(draws).some(d=>d.call==='drawArrays'&&d.first===0&&d.count===fogVertices);
  const asked:[number,number][]=[];
  const {rec,canvas}=stub(),r=await meshRenderer(canvas);
  r.draw([],0,[],[],[],undefined,[],0,(x,y)=>{asked.push([x,y]);return false;});
  expect(asked).toHaveLength(cells);expect(asked[0]).toEqual([10,10]);expect(asked[cells-1]).toEqual([1230,890]);
  expect(fog(rec.draws)).toBe(true);
  const none=stub(),n=await meshRenderer(none.canvas);
  n.draw([],0,[],[],[],undefined,[],0,()=>true);
  expect(fog(none.rec.draws)).toBe(false);
  // Without a memory, live vision decides instead.
  const live=stub(),l=await meshRenderer(live.canvas);
  l.draw([],0,everywhere);
  expect(fog(live.rec.draws)).toBe(false);
 });
 it('takes the weather from simulation time, not the render clock',async()=>{
  const rainy=45000; // a quarter of the weather cycle: full rain, cloud 0.65
  const wet=stub(),w=await meshRenderer(wet.canvas);
  w.draw([],0,everywhere,[],[],undefined,[],rainy);
  expect(blended(wet.rec.draws).some(d=>d.uniforms.opacity===.45)).toBe(true);
  expect(colourDraws(wet.rec.draws)[0].uniforms.lightStrength).toEqual([.48,.65*(1-.65)]);
  const dry=stub(),d=await meshRenderer(dry.canvas);
  d.draw([],rainy,everywhere,[],[],undefined,[],0);
  expect(blended(dry.rec.draws).some(x=>x.uniforms.opacity===.45)).toBe(false);
  expect(colourDraws(dry.rec.draws)[0].uniforms.lightStrength).toEqual([.48,.65]);
 });
 it('defaults the weather clock to the render clock when no simulation time is given',async()=>{
  const {rec,canvas}=stub(),r=await meshRenderer(canvas);
  r.draw([],45000,everywhere);
  expect(blended(rec.draws).some(d=>d.uniforms.opacity===.45)).toBe(true);
 });
 it('draws the map that is active when the renderer is opened, not the one of an earlier renderer',async()=>{
  const terrainBuffer=(draws:DrawSnapshot[])=>draws[0].attribs.pos.buffer!.data;
  const first=stub(),a=await meshRenderer(first.canvas);a.draw([],0,everywhere);
  const iron=buildTerrainVertices();
  expect(terrainBuffer(first.rec.draws)).toEqual(iron);
  setTerrain(randomTerrain(5));
  const second=stub(),b=await meshRenderer(second.canvas);b.draw([],0,everywhere);
  const fresh=buildTerrainVertices(),drawn=terrainBuffer(second.rec.draws);
  expect(drawn).toEqual(fresh);
  expect(drawn).not.toEqual(iron);
  expect(second.rec.draws[0].count).toBe(fresh.length/6);
 });
 it('exposes the canvas size of the last draw as the view that picking projects with',async()=>{
  const {canvas}=stub(640,480),r=await meshRenderer(canvas);
  r.draw([],0,everywhere);
  expect(r.view).toEqual({width:640,height:480});
  Object.assign(canvas,{clientWidth:900,clientHeight:700});r.draw([],16,everywhere);
  expect(r.view).toEqual({width:900,height:700});
 });
 it('releases what it created on dispose',async()=>{
  const {rec,canvas}=stub(),r=await meshRenderer(canvas);r.draw([],0,everywhere);r.dispose();
  expect(rec.live.size).toBe(0);
 });
});
