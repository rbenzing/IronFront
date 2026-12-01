import {describe,it,expect} from 'vitest';
import {GameEngine,SIM_STEP_MS,catalog,type Actor,type Kind} from '../game/engine';
import {advanceProjectile,createProjectile,type Projectile} from '../game/combat';
import {buildScenario} from '../game/benchScenario';
import {ACTOR_SNAP_DISTANCE,PROJECTILE_SNAP_DISTANCE,PosePresenter,actorPose,lerpAngle,projectilePose} from './interpolation';
import {equipmentMesh} from '../render/EquipmentMeshes';

const presenter=()=>new PosePresenter<Actor>(actorPose,ACTOR_SNAP_DISTANCE);
const shotPresenter=()=>new PosePresenter<Projectile>(projectilePose,PROJECTILE_SNAP_DISTANCE);
const spawnAt=(e:GameEngine,x:number,y:number)=>e.spawn('artillery','blue',x,y);
const shot=(over:Partial<Projectile>={})=>({id:1,x:10,y:10,heading:0,elapsed:0,...over}) as Projectile;

describe('lerpAngle',()=>{
 it('takes the shortest arc across the +-PI wrap',()=>{
  const mid=lerpAngle(3.1,-3.1,.5);expect(Math.abs(Math.abs(mid)-Math.PI)).toBeLessThan(1e-9);
  expect(lerpAngle(-3.1,3.1,.25)).toBeCloseTo(-3.1-(2*Math.PI-6.2)*.25,9);
  expect(lerpAngle(0,1,.5)).toBeCloseTo(.5,12);
 });
});

describe('PosePresenter with actors',()=>{
 it('shows the previous pose at alpha 0 and the live pose as alpha approaches 1',()=>{
  const e=new GameEngine(),a=spawnAt(e,100,100),p=presenter(),out:Actor[]=[];
  a.angle=0;p.capture(e.actors);a.x=104;a.y=102;a.angle=.4;
  const at0=p.present([a],0,out)[0];expect([at0.x,at0.y,at0.angle]).toEqual([100,100,0]);
  const half=p.present([a],.5,out)[0];expect([half.x,half.y]).toEqual([102,101]);expect(half.angle).toBeCloseTo(.2,12);
  const near=p.present([a],.999999,out)[0];expect(near.x).toBeCloseTo(104,4);expect(near.angle).toBeCloseTo(.4,4);
  const one=p.present([a],1,out)[0];expect([one.x,one.y,one.angle]).toEqual([104,102,.4]);
 });
 it('turns across the wrap by the short way',()=>{
  const e=new GameEngine(),a=spawnAt(e,100,100),p=presenter(),out:Actor[]=[];
  a.angle=3.1;p.capture(e.actors);a.angle=-3.1;
  expect(Math.abs(Math.abs(p.present([a],.5,out)[0].angle)-Math.PI)).toBeLessThan(1e-9);
 });
 it('interpolates the turret when both poses have one and keeps the live value otherwise',()=>{
  const e=new GameEngine(),a=spawnAt(e,100,100),p=presenter(),out:Actor[]=[];
  a.turretAngle=0;p.capture(e.actors);a.turretAngle=1;expect(p.present([a],.5,out)[0].turretAngle).toBeCloseTo(.5,12);
  delete a.turretAngle;p.capture(e.actors);a.turretAngle=1;expect(p.present([a],.5,out)[0].turretAngle).toBe(1);
 });
 it('interpolates the distance travelled (wheel pitch) and leaves it absent when the actor has none',()=>{
  const e=new GameEngine(),a=spawnAt(e,100,100),p=presenter(),out:Actor[]=[];
  a.travelDistance=5;p.capture(e.actors);a.travelDistance=8;
  expect(p.present([a],.5,out)[0].travelDistance).toBe(6.5);expect(p.present([a],0,out)[0].travelDistance).toBe(5);
  delete a.travelDistance;p.capture(e.actors);expect('travelDistance' in p.present([a],.5,out)[0]).toBe(false);
 });
 it.each(['mainTank','lightTank','artillery','turret'] as const satisfies readonly Kind[])('keeps the turret of a never-aimed %s absent, so the geometry stays finite',kind=>{
  const e=new GameEngine(),a=e.spawn(kind,'blue',300,300),p=presenter(),out:Actor[]=[];
  expect(a.turretAngle).toBeUndefined();
  p.capture(e.actors);a.x+=3;
  const view=p.present([a],.5,out)[0];
  expect('turretAngle' in view).toBe(false);
  const faces=equipmentMesh(view,100);expect(faces.length).toBeGreaterThan(0);
  expect(faces.every(f=>[...f.a,...f.b,...f.c].every(Number.isFinite))).toBe(true);
 });
 it('snaps an actor with no previous pose (spawn, load, new game)',()=>{
  const e=new GameEngine(),p=presenter(),out:Actor[]=[];
  p.capture(e.actors);const born=spawnAt(e,300,300);
  expect(p.present([born],0,out)[0]).toMatchObject({x:300,y:300});
  const fresh=presenter();expect(fresh.present([born],0,out)[0].x).toBe(300);
 });
 it('snaps a jump of 30 units on either axis even though nothing else changed, and blends a one-step move',()=>{
  const e=new GameEngine(),a=spawnAt(e,100,100),p=presenter(),out:Actor[]=[];
  p.capture(e.actors);a.x+=30;expect(p.present([a],0,out)[0].x).toBe(a.x);
  p.capture(e.actors);a.y+=30;expect(p.present([a],0,out)[0].y).toBe(a.y);
  p.capture(e.actors);a.x+=7.25;expect(p.present([a],0,out)[0].x).toBe(a.x-7.25);
 });
 it('does not snap the fastest real move: a fighter flying across the map is blended on every step',()=>{
  const e=new GameEngine(),a=e.spawn('fighter','blue',100,100),p=presenter(),out:Actor[]=[];
  a.selected=true;e.command(1100,500);let biggest=0;
  for(let i=0;i<160;i++){
   const before=[a.x,a.y];p.capture(e.actors);e.step(SIM_STEP_MS);
   biggest=Math.max(biggest,Math.hypot(a.x-before[0],a.y-before[1]));
   const view=p.present([a],0,out)[0];expect([view.x,view.y],`step ${i}`).toEqual(before);
  }
  expect(biggest).toBeGreaterThan(7);expect(biggest).toBeLessThan(ACTOR_SNAP_DISTANCE);
 });
 it('snap distance exceeds the largest move one step allows: speed x dt plus the waypoint arrival slack of 3',()=>{
  const fastest=Math.max(...Object.values(catalog).map(c=>c.speed));
  expect(fastest*SIM_STEP_MS/1000+3).toBeLessThan(ACTOR_SNAP_DISTANCE);
 });
 it('snaps a unit unloaded from a transport that drove away',()=>{
  const e=new GameEngine(),apc=e.spawn('apc','blue',300,300),inf=e.spawn('rifle','blue',310,300),p=presenter(),out:Actor[]=[];
  apc.selected=inf.selected=true;e.loadSelected();expect(inf.embarkedIn).toBe(apc.id);
  const boarded={x:inf.x,y:inf.y};
  e.actors.forEach(a=>{a.selected=a===apc;});e.command(520,420);
  for(let i=0;i<400&&apc.targetX!==undefined;i++)e.step(SIM_STEP_MS);
  p.capture(e.actors);e.unloadSelected();expect(inf.embarkedIn).toBeUndefined();
  expect(Math.hypot(inf.x-boarded.x,inf.y-boarded.y)).toBeGreaterThan(ACTOR_SNAP_DISTANCE);
  const view=p.present([inf],0,out)[0];expect([view.x,view.y]).toEqual([inf.x,inf.y]);
 });
 it('snaps a unit that left its transport a short way from where it boarded',()=>{
  const e=new GameEngine(),apc=e.spawn('apc','blue',300,300),inf=e.spawn('rifle','blue',336,326),p=presenter(),out:Actor[]=[];
  apc.selected=inf.selected=true;e.loadSelected();expect(inf.embarkedIn).toBe(apc.id);
  p.capture(e.actors);inf.selected=false;e.unloadSelected();
  expect(inf.embarkedIn).toBeUndefined();expect(Math.hypot(inf.x-336,inf.y-326)).toBeLessThan(ACTOR_SNAP_DISTANCE);
  expect(p.present([inf],0,out)[0].x).toBe(inf.x);
  p.capture(e.actors);inf.x+=4;expect(p.present([inf],0,out)[0].x).toBe(inf.x-4);
 });
 it('does not slide a new object that reuses an id of an item the presenter remembers',()=>{
  const e=new GameEngine(),a=spawnAt(e,100,100),p=presenter(),out:Actor[]=[];
  p.capture(e.actors);
  const replacement={...a,x:110,y:100};e.actors[e.actors.indexOf(a)]=replacement;
  expect(p.present([replacement],0,out)[0].x).toBe(110);
  p.capture(e.actors);replacement.x=114;expect(p.present([replacement],0,out)[0].x).toBe(110);
 });
 it('never writes to an engine actor and never makes one a prototype',()=>{
  const {engine}=buildScenario(10),p=presenter(),out:Actor[]=[];
  for(let i=0;i<20;i++){p.capture(engine.actors);engine.step(SIM_STEP_MS);}
  p.capture(engine.actors);
  const keys=engine.actors.map(a=>Object.keys(a).join(',')),state=engine.serialize();
  const views=p.present(engine.actors,.5,out);
  expect(views).toHaveLength(engine.actors.length);
  views.forEach((v,i)=>{
   expect(Object.getPrototypeOf(v)).toBe(Object.prototype);expect(Object.getPrototypeOf(v)).not.toBe(engine.actors[i]);
   expect(v).not.toBe(engine.actors[i]);expect(v.id).toBe(engine.actors[i].id);
  });
  expect(engine.actors.map(a=>Object.keys(a).join(','))).toEqual(keys);
  expect(engine.serialize()).toBe(state);
 });
 it('mirrors the engine item exactly: a property it loses or gains never goes stale on the view',()=>{
  const e=new GameEngine(),a=spawnAt(e,100,100),p=presenter(),out:Actor[]=[];
  p.capture(e.actors);a.targetX=500;a.targetY=400;a.formationId=3;
  let v=p.present([a],.5,out)[0];expect([v.targetX,v.targetY,v.formationId]).toEqual([500,400,3]);
  delete a.formationId;a.targetX=undefined;
  v=p.present([a],.5,out)[0];expect('formationId' in v).toBe(false);expect(v.targetX).toBeUndefined();
  // one property lost and a different one gained in the same frame: the number of keys is unchanged
  delete a.targetY;a.embarkedIn=7;
  v=p.present([a],.5,out)[0];expect('targetY' in v).toBe(false);expect(v.embarkedIn).toBe(7);
  expect(Object.keys(v).sort()).toEqual(Object.keys(a).sort());
 });
 it('reuses the same view and output array between frames',()=>{
  const e=new GameEngine(),a=spawnAt(e,100,100),p=presenter(),out:Actor[]=[];
  p.capture(e.actors);const first=p.present([a],.2,out)[0];const again=p.present([a],.7,out);
  expect(again).toBe(out);expect(again[0]).toBe(first);expect(out).toHaveLength(1);
 });
 it('releases removed actors: the buffer stays bounded over 10,000 spawn/remove cycles',()=>{
  const e=new GameEngine(),p=presenter(),out:Actor[]=[],baseline=e.actors.length;let peak=0;
  for(let i=0;i<10000;i++){
   const a=spawnAt(e,200,200);p.capture(e.actors);p.present(e.actors,.5,out);
   e.actors.splice(e.actors.indexOf(a),1);p.capture(e.actors);peak=Math.max(peak,p.size);
  }
  expect(p.size).toBe(baseline);expect(peak).toBeLessThanOrEqual(baseline+1);
 });
});

describe('PosePresenter with projectiles',()=>{
 it('interpolates x, y, heading and elapsed time of a shot and snaps a new one',()=>{
  const p=shotPresenter(),out:Projectile[]=[],s=shot();
  expect(p.present([s],.5,out)[0]).toMatchObject({x:10,y:10});
  p.capture([s]);s.x=30;s.y=50;s.heading=.2;s.elapsed=40;
  const v=p.present([s],.5,out)[0];expect([v.x,v.y,v.elapsed]).toEqual([20,30,20]);expect(v.heading).toBeCloseTo(.1,12);
  expect([s.x,s.y,s.elapsed]).toEqual([30,50,40]);
 });
 it('interpolates a shell\'s flight time, so its arc climbs smoothly between steps',()=>{
  const s=createProjectile(1,{id:1,kind:'artillery',team:'blue',x:100,y:100},{id:2,x:700,y:100,kind:'mainTank'},50),p=shotPresenter(),out:Projectile[]=[];
  p.capture([s]);advanceProjectile(s,SIM_STEP_MS,undefined);
  expect(p.present([s],0,out)[0].elapsed).toBe(0);expect(p.present([s],.5,out)[0].elapsed).toBe(SIM_STEP_MS/2);
 });
 it('does not snap the fastest real round (more than 40 units in one step)',()=>{
  const s=createProjectile(1,{id:1,kind:'fighter',team:'blue',x:100,y:100},{id:2,x:900,y:100,kind:'rifle'},5),p=shotPresenter(),out:Projectile[]=[];
  p.capture([s]);advanceProjectile(s,SIM_STEP_MS,undefined);
  expect(s.x-100).toBeGreaterThan(40);expect(s.x-100).toBeLessThan(PROJECTILE_SNAP_DISTANCE);
  expect(p.present([s],0,out)[0].x).toBe(100);
 });
 it('snaps a corrupt jump of 1000 units on either axis',()=>{
  const p=shotPresenter(),out:Projectile[]=[],s=shot();
  p.capture([s]);s.x=1010;expect(p.present([s],0,out)[0].x).toBe(1010);
  p.capture([s]);s.y=1010;expect(p.present([s],0,out)[0].y).toBe(1010);
 });
 it('never writes to the engine shot and never makes it a prototype',()=>{
  const {engine}=buildScenario(10),p=shotPresenter(),out:Projectile[]=[];let seen=0;
  for(let i=0;i<120;i++){
   p.capture(engine.projectiles);engine.step(SIM_STEP_MS);
   const keys=engine.projectiles.map(s=>Object.keys(s).join(',')),state=JSON.stringify(engine.projectiles);
   const views=p.present(engine.projectiles,.5,out);seen+=views.length;
   views.forEach((v,j)=>{expect(Object.getPrototypeOf(v)).toBe(Object.prototype);expect(v).not.toBe(engine.projectiles[j]);});
   expect(engine.projectiles.map(s=>Object.keys(s).join(','))).toEqual(keys);expect(JSON.stringify(engine.projectiles)).toBe(state);
  }
  expect(seen).toBeGreaterThan(0);
 });
});
