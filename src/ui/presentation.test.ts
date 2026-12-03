/// <reference types="vite/client" />
import {describe,it,expect} from 'vitest';
import {GameEngine,SIM_STEP_MS,type Actor} from '../game/engine';
import type {Projectile} from '../game/combat';
import {buildScenario} from '../game/benchScenario';
import {defaultCamera,surfaceHeight,worldToScreen,type Camera} from '../render/Camera';
import {equipmentParts,transformPart} from '../render/EquipmentMeshes';
import {pickMesh} from './MeshPicking';
import {PresentedScene,advanceFrame,presentationOf,type Renderer,type WorldFrame} from './presentation';
import {freshSeed,newCampaignEngine,newSandboxEngine} from './newGame';
import worldSource from './World.tsx?raw';

/** A fighter flying east on a real engine: it moves every step, so the posed and the live position always differ. */
const flying=()=>{const engine=new GameEngine(),a=engine.spawn('fighter','blue',100,100);a.selected=true;engine.command(1100,100);return {engine,a,presentation:presentationOf(engine)};};

describe('advanceFrame',()=>{
 it('captures the pose before each step: at alpha 0 the unit is shown where it was before the step, not where it is',()=>{
  const {engine,a,presentation}=flying(),p=[a.x,a.y];
  expect(advanceFrame(engine,presentation,SIM_STEP_MS,1,false)).toBe(1);
  expect(a.x).toBeGreaterThan(p[0]);expect(presentation.alpha).toBe(0);
  const view=presentation.actors.present(engine.actors,presentation.alpha,[]).find(v=>v.id===a.id)!;
  expect([view.x,view.y]).toEqual(p);
 });
 it('captures before every step of a multi-step frame, so only the last step is blended',()=>{
  const {engine,a,presentation}=flying();
  advanceFrame(engine,presentation,SIM_STEP_MS,1,false);const afterFirst=[a.x,a.y];
  advanceFrame(engine,presentation,SIM_STEP_MS,2,false);
  const view=presentation.actors.present(engine.actors,0,[]).find(v=>v.id===a.id)!;
  expect(engine.tick).toBe(3*SIM_STEP_MS);expect(view.x).toBeGreaterThan(afterFirst[0]);expect(view.x).toBeLessThan(a.x);
 });
 it('captures every actor, not only the visible ones, and every shot',()=>{
  const engine=new GameEngine(),presentation=presentationOf(engine);
  expect(engine.visibleActors.length).toBeLessThan(engine.actors.length);
  advanceFrame(engine,presentation,SIM_STEP_MS,1,false);
  expect(presentation.actors.size).toBe(engine.actors.length);expect(presentation.projectiles.size).toBe(engine.projectiles.length);
 });
 it('publishes the banked fraction as alpha and carries the bank to the next frame',()=>{
  const engine=new GameEngine(),presentation=presentationOf(engine);
  expect(advanceFrame(engine,presentation,30,1,false)).toBe(0);
  expect([presentation.bank,presentation.alpha,engine.tick]).toEqual([30,.6,0]);
  expect(advanceFrame(engine,presentation,30,1,false)).toBe(1);
  expect([presentation.bank,presentation.alpha,engine.tick]).toEqual([10,.2,SIM_STEP_MS]);
 });
 it('clamps a long frame and runs no catch-up steps',()=>{
  const engine=new GameEngine(),presentation=presentationOf(engine);
  expect(advanceFrame(engine,presentation,5000,.5,false)).toBe(0);expect([presentation.bank,presentation.alpha]).toEqual([25,.5]);
  expect(advanceFrame(engine,presentation,5000,1.5,false)).toBe(2);expect(engine.tick).toBe(2*SIM_STEP_MS);
 });
 it('runs no steps while halted and leaves the bank and alpha alone',()=>{
  const {engine,presentation}=flying();
  advanceFrame(engine,presentation,30,1,false);const tick=engine.tick;
  expect(advanceFrame(engine,presentation,5000,2,true)).toBe(0);
  expect([engine.tick,presentation.bank,presentation.alpha]).toEqual([tick,30,.6]);
 });
 it('resumes after a pause, a menu or a speed change exactly where alpha froze, with no jump back',()=>{
  const {engine,presentation}=flying();
  advanceFrame(engine,presentation,30,1,false);
  for(let i=0;i<10;i++)advanceFrame(engine,presentation,16,1,true);
  advanceFrame(engine,presentation,0,1,false);expect([presentation.bank,presentation.alpha]).toEqual([30,.6]);
  advanceFrame(engine,presentation,0,2,false);expect([presentation.bank,presentation.alpha]).toEqual([30,.6]);
  advanceFrame(engine,presentation,10,1,false);expect(presentation.alpha).toBeGreaterThanOrEqual(.6);
 });
 it('gives every game its own presentation, starting empty',()=>{
  const first=new GameEngine(),presentation=presentationOf(first);
  advanceFrame(first,presentation,30,1,false);
  expect(presentationOf(first)).toBe(presentation);
  const next=new GameEngine(),fresh=presentationOf(next);
  expect(fresh).not.toBe(presentation);expect([fresh.bank,fresh.alpha,fresh.actors.size,fresh.projectiles.size]).toEqual([0,0,0,0]);
 });
});

describe('new games',()=>{
 it('draw the campaign seed in the UI: a campaign is seeded, and different draws give different games',()=>{
  expect(freshSeed(()=>.5)).toBe(5e8);
  expect(newCampaignEngine(()=>.5).rng).toBe(new GameEngine({seed:5e8}).rng);
  expect(newCampaignEngine(()=>.5).rng).not.toBe(new GameEngine().rng);
  expect(newCampaignEngine(()=>.25).rng).not.toBe(newCampaignEngine(()=>.75).rng);
 });
 it('draw the sandbox seed in the UI',()=>{
  expect(newSandboxEngine(()=>.25).sandbox).toBe(true);
  expect(newSandboxEngine(()=>.25).terrainSeed).toBe(new GameEngine({sandboxSeed:2.5e8}).terrainSeed);
  expect(newSandboxEngine(()=>.25).terrainSeed).not.toBe(newSandboxEngine(()=>.75).terrainSeed);
 });
});

/** Records what the scene hands the renderer. */
const recorder=()=>{const calls:{actors:Actor[];shots:Projectile[]}[]=[];const renderer:Renderer={draw:(actors,_t,_v,shots)=>{calls.push({actors:[...actors],shots:[...(shots??[])]});},dispose:()=>undefined,view:{width:1280,height:1024}};return {renderer,calls};};
/** The canvas pixel (origin top-left) of the ground unit standing at (x, 500), three units up. */
const canvasOf=(x:number,c:Camera,view:{width:number;height:number})=>{const s=worldToScreen(x,500,surfaceHeight(x,500)+3,c,view,{x:0,y:0,depth:0})!;return {x:s.x+view.width/2,y:s.y+view.height/2};};
const frameOf=(engine:GameEngine):WorldFrame=>({actors:engine.actors,projectiles:engine.projectiles,effects:engine.effects,vision:[],ore:[],simulationTime:engine.tick,explored:()=>true});

describe('PresentedScene',()=>{
 it('draws posed copies, never the engine actors, at the presentation alpha',()=>{
  const {engine,a,presentation}=flying(),{renderer,calls}=recorder(),scene=new PresentedScene(renderer),camera=defaultCamera(),before=a.x;
  advanceFrame(engine,presentation,SIM_STEP_MS,1,false);
  presentation.alpha=.5;scene.draw(presentation,frameOf(engine),0,camera);
  const drawn=calls[0].actors;
  expect(drawn).toHaveLength(engine.actors.length);
  for(const v of drawn)expect(engine.actors.includes(v)).toBe(false);
  expect(drawn.find(v=>v.id===a.id)!.x).toBeCloseTo((before+a.x)/2,9);
  presentation.alpha=0;scene.draw(presentation,frameOf(engine),0,camera);
  expect(calls[1].actors.find(v=>v.id===a.id)!.x).toBe(before);
 });
 it('draws posed copies of the shots too, one step behind the live shot at alpha 0',()=>{
  const {engine}=buildScenario(10),presentation=presentationOf(engine),{renderer,calls}=recorder(),scene=new PresentedScene(renderer);
  let behind=0;
  for(let i=0;i<120;i++){
   advanceFrame(engine,presentation,SIM_STEP_MS,1,false);scene.draw(presentation,frameOf(engine),0,defaultCamera());
   const drawn=calls[i].shots;expect(drawn).toHaveLength(engine.projectiles.length);
   drawn.forEach((v,j)=>{expect(v).not.toBe(engine.projectiles[j]);if(v.x!==engine.projectiles[j].x)behind++;});
  }
  expect(behind).toBeGreaterThan(0);
 });
 it('picks only from the presented pose: the posed position hits, the live position does not',()=>{
  const engine=new GameEngine(),a=engine.spawn('rifle','blue',500,500),presentation=presentationOf(engine),{renderer}=recorder(),scene=new PresentedScene(renderer),c={...defaultCamera(),x:510,y:500,distance:200};
  presentation.actors.capture(engine.actors);a.x=520;presentation.alpha=.5;
  scene.draw(presentation,frameOf(engine),0,c);
  const at=(x:number)=>canvasOf(x,c,renderer.view),shown=at(510),raw=at(520);
  expect(scene.pick(shown.x,shown.y)?.id).toBe(a.id);
  expect(scene.pick(shown.x,shown.y)).not.toBe(a);
  expect(scene.pick(raw.x,raw.y)).toBeUndefined();
 });
 it('picks nothing before the first draw, by an explicit check: every pixel, the centre included',()=>{
  const {renderer}=recorder(),scene=new PresentedScene(renderer);
  for(const [x,y] of [[0,0],[640,512],[10,10],[-5,1e9]])expect(scene.pick(x,y)).toBeUndefined();
  // A renderer that has not measured its canvas yet (0 x 0) cannot be picked through, even after a draw.
  const unmeasured:Renderer={draw:()=>undefined,dispose:()=>undefined,view:{width:0,height:0}},blank=new PresentedScene(unmeasured),engine=new GameEngine();engine.spawn('rifle','blue',500,500);
  blank.draw(presentationOf(engine),frameOf(engine),0,defaultCamera());expect(blank.pick(0,0)).toBeUndefined();
 });
 it('picks with the camera and canvas of the frame on screen: a camera move or a resize before the next draw changes nothing',()=>{
  const engine=new GameEngine(),a=engine.spawn('rifle','blue',500,500),presentation=presentationOf(engine),{renderer}=recorder(),scene=new PresentedScene(renderer),c={...defaultCamera(),x:510,y:500,distance:200};
  presentation.actors.capture(engine.actors);
  scene.draw(presentation,frameOf(engine),0,c);
  const shown=canvasOf(500,c,renderer.view);expect(scene.pick(shown.x,shown.y)?.id).toBe(a.id);
  // The live camera pans away and the canvas is resized (the renderer's view object is shared and mutated in place); the scene on screen is the old frame.
  c.x+=300;c.distance=900;renderer.view.width=640;renderer.view.height=480;
  expect(scene.pick(shown.x,shown.y)?.id).toBe(a.id);
  // The next draw puts the new frame on screen, and picking follows it: the old pixel now sees ground elsewhere.
  scene.draw(presentation,frameOf(engine),0,c);expect(scene.pick(shown.x,shown.y)).toBeUndefined();
  const now=canvasOf(500,c,renderer.view);expect(scene.pick(now.x,now.y)?.id).toBe(a.id);
 });
 it('picks at the time of the frame drawn: a rotor blade where it was drawn is hit, and where it is not drawn is not',()=>{
  const engine=new GameEngine(),heli=engine.spawn('helicopter','blue',620,450),presentation=presentationOf(engine),{renderer}=recorder(),scene=new PresentedScene(renderer);
  const c:Camera={x:620,y:450,distance:200,yaw:0,pitch:35*Math.PI/180},T=1234,view=renderer.view,cos=Math.cos(heli.angle),sin=Math.sin(heli.angle),base=surfaceHeight(620,450);
  presentation.actors.capture(engine.actors);
  // A pixel at the centre of a blade face at time T that picks nothing at time 0: only the drawn time can hit it.
  let found:{x:number;y:number}|null=null;
  const at0=equipmentParts(heli,0),atT=equipmentParts(heli,T);
  atT.forEach((part,i)=>{
   if(found||part.angle===at0[i].angle)return;
   for(const f of part.faces){
    const pts=[f.a,f.b,f.c].map(v=>{const l=transformPart(part,v);return worldToScreen(620+l[0]*cos-l[1]*sin,450+l[0]*sin+l[1]*cos,base+l[2],c,view,{x:0,y:0,depth:0})!;});
    const x=(pts[0].x+pts[1].x+pts[2].x)/3,y=(pts[0].y+pts[1].y+pts[2].y)/3;
    if(pickMesh([heli],x,y,c,view,T)===heli&&pickMesh([heli],x,y,c,view,0)===undefined){found={x,y};break;}
   }
  });
  expect(found).not.toBeNull();
  scene.draw(presentation,frameOf(engine),T,c);
  expect(scene.pick(found!.x+view.width/2,found!.y+view.height/2)?.id).toBe(heli.id);
  // Drawn at time 0 the same pixel is empty.
  scene.draw(presentation,frameOf(engine),0,c);
  expect(scene.pick(found!.x+view.width/2,found!.y+view.height/2)).toBeUndefined();
 });
 it('a draw that throws leaves nothing to pick: the first pixel is undefined, not a NaN comparison',()=>{
  const engine=new GameEngine();engine.spawn('rifle','blue',500,500);const presentation=presentationOf(engine);
  const scene=new PresentedScene({draw:()=>{throw new Error('lost context');},dispose:()=>undefined,view:{width:0,height:0}});
  expect(()=>scene.draw(presentation,frameOf(engine),0,defaultCamera())).toThrow('lost context');
  expect(scene.pick(0,0)).toBeUndefined();
 });
 it('disposes the renderer',()=>{
  let disposed=0;new PresentedScene({draw:()=>undefined,dispose:()=>{disposed++;},view:{width:1,height:1}}).dispose();expect(disposed).toBe(1);
 });
});

describe('World.tsx wiring',()=>{
 // World is a WebGL component and cannot run in Vitest, so this pins its one structural rule (ADR-0007): the
 // renderer and picking are reached only through PresentedScene, which reads only its own presented lists.
 it('reaches the renderer and picking only through the scene, and never poses units itself',()=>{
  for(const forbidden of ['MeshPicking','MeshWorld','pickMesh','meshRenderer','.present(','PosePresenter','alpha'])expect(worldSource,forbidden).not.toContain(forbidden);
  expect(worldSource).toContain('openScene(');expect(worldSource).toContain('.draw(presentationRef.current');expect(worldSource).toContain('scene.current?.pick(');
  // One reader of the canvas size, and picking takes only the pixel.
  expect(worldSource).not.toContain('size()');expect(worldSource).toMatch(/scene\.current\?\.pick\([^,()]+,[^,()]+\)/);
 });
});
