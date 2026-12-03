import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import worldSource from './World.tsx?raw';
import appSource from './App.tsx?raw';
import {GameEngine} from '../game/engine';
import {IRON_VALLEY,setTerrain} from '../game/terrain';
import {recordingGl} from '../render/glRecorder';
import {VERTEX_FLOATS,buildTerrainVertices} from '../render/plan';
import {shadowMatrix} from '../render/Shadow';
import {battlefieldSun} from '../render/Lighting';
import {meshRenderer} from './MeshWorld';

// WP-020c: the shell hands the engine's layout to the renderer and the camera. A Large sandbox from the console:
//   new GameEngine({sandboxSeed:1,size:'large'}) then setTerrain(engine.terrain) (App.startGame does both).
function stub(){
 const rec=recordingGl();
 const canvas={clientWidth:800,clientHeight:600,width:300,height:150,getContext:()=>rec.gl} as unknown as HTMLCanvasElement;
 return {rec,canvas};
}
beforeEach(()=>{vi.stubGlobal('devicePixelRatio',1);});
afterEach(()=>{setTerrain(IRON_VALLEY);vi.unstubAllGlobals();});

describe('the renderer opened for a Large sandbox',()=>{
 it('uploads the Large mesh, covers all of it with fog, and lights it with the Large shadow volume',async()=>{
  const engine=new GameEngine({sandboxSeed:1,size:'large'});setTerrain(engine.terrain);
  expect(engine.terrain.width).toBe(2480);
  const {rec,canvas}=stub(),r=await meshRenderer(canvas,engine.terrain);
  r.draw([],0,[],[],[],undefined,[],0,()=>false);
  const terrain=rec.draws[0].attribs.pos.buffer!.data;
  const expected=buildTerrainVertices(engine.terrain);
  expect(terrain.length).toBe(expected.length);expect(terrain.findIndex((v,i)=>v!==expected[i])).toBe(-1); // toEqual on 457k floats is slow
  let maxX=0;for(const d of rec.draws){const data=d.attribs.pos.buffer!.data;if(data===terrain)continue;for(let i=0;i<data.length;i+=VERTEX_FLOATS)maxX=Math.max(maxX,data[i]);}
  expect(maxX).toBe(2480); // the fog sheet reaches the east edge, not Medium's 1240
  const light=rec.draws.find(d=>d.framebuffer===null)!.uniforms.lightMatrix as number[];
  const sun=battlefieldSun(0).direction;
  expect(light).toEqual(Array.from(shadowMatrix(sun,engine.terrain)));
  expect(light).not.toEqual(Array.from(shadowMatrix(sun,IRON_VALLEY)));
 });
 it('a renderer opened with no layout is the Medium one (Iron Valley)',async()=>{
  const {rec,canvas}=stub(),r=await meshRenderer(canvas);r.draw([],0,[],[],[],undefined,[],0,()=>false);
  expect(rec.draws[0].attribs.pos.buffer!.data).toEqual(buildTerrainVertices());
 });
});

describe('World.tsx wiring (the shell is verified in a browser; these pin what a render test cannot reach)',()=>{
 const world=worldSource,app=appSource;
 it('every camera pose and limit comes from the layout the shell was given',()=>{
  expect(world).not.toMatch(/defaultCamera\(\)/);              // no Medium pose
  expect(world).not.toMatch(/clampCamera\(c\)/);              // no Medium limits
  expect(world).toContain('defaultCamera(terrain)');          // the first pose of a game
  expect(world).toContain('defaultCamera(terrainRef.current)'); // Home key and the reset button
  expect(world).toContain('cameraLimitsFor(terrain)');
  expect(world).toContain('openScene(canvas.current!,terrainRef.current)');
  const calls=world.match(/(panCamera|zoomCamera|orbitCamera)\([^;]*?\)(?=[;}<])/g)??[];
  expect(calls.length).toBeGreaterThanOrEqual(10);
  for(const call of calls)expect(call,call).toContain('limitsRef.current');
 });
 it('App gives the World the active engine\'s layout, and a new game remounts it',()=>{
  expect(app).toMatch(/<World key=\{gameId\} presentation=\{presentation\} terrain=\{engine\.terrain\}/);
 });
});
