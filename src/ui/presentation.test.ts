/// <reference types="vite/client" />
import {describe,it,expect} from 'vitest';
import {GameEngine,SIM_STEP_MS,type Actor} from '../game/engine';
import type {Projectile} from '../game/combat';
import {buildScenario} from '../game/benchScenario';
import {defaultCamera,projectPoint,surfaceHeight} from '../render/Camera';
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
const recorder=()=>{const calls:{actors:Actor[];shots:Projectile[]}[]=[];const renderer:Renderer={draw:(actors,_t,_v,shots)=>{calls.push({actors:[...actors],shots:[...(shots??[])]});},dispose:()=>undefined};return {renderer,calls};};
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
  const engine=new GameEngine(),a=engine.spawn('rifle','blue',500,500),presentation=presentationOf(engine),{renderer}=recorder(),scene=new PresentedScene(renderer),c={...defaultCamera(),zoom:2};
  presentation.actors.capture(engine.actors);a.x=520;presentation.alpha=.5;
  scene.draw(presentation,frameOf(engine),0,c);
  const at=(x:number)=>projectPoint(x,500,surfaceHeight(x,500)+10,c),shown=at(510),raw=at(520);
  expect(scene.pick(shown.x,shown.y,c,0)?.id).toBe(a.id);
  expect(scene.pick(shown.x,shown.y,c,0)).not.toBe(a);
  expect(scene.pick(raw.x,raw.y,c,0)).toBeUndefined();
 });
 it('picks nothing before the first draw',()=>{
  expect(new PresentedScene(recorder().renderer).pick(0,0,defaultCamera(),0)).toBeUndefined();
 });
 it('disposes the renderer',()=>{
  let disposed=0;new PresentedScene({draw:()=>undefined,dispose:()=>{disposed++;}}).dispose();expect(disposed).toBe(1);
 });
});

describe('World.tsx wiring',()=>{
 // World is a WebGL component and cannot run in Vitest, so this pins its one structural rule (ADR-0007): the
 // renderer and picking are reached only through PresentedScene, which reads only its own presented lists.
 it('reaches the renderer and picking only through the scene, and never poses units itself',()=>{
  for(const forbidden of ['MeshPicking','MeshWorld','pickMesh','meshRenderer','.present(','PosePresenter','alpha'])expect(worldSource,forbidden).not.toContain(forbidden);
  expect(worldSource).toContain('openScene(');expect(worldSource).toContain('.draw(presentationRef.current');expect(worldSource).toContain('scene.current?.pick(');
 });
});
