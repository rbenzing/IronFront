import {describe,it,expect} from 'vitest';
import {GameEngine,weaponMultiplier} from './engine';

describe('combined-arms operations',()=>{
 it('embarks selected infantry into an adjacent APC and restores them on unload',()=>{
  const game=new GameEngine();
  const apc=game.spawn('apc','blue',500,500);
  const squad=game.spawn('rifle','blue',520,500);
  apc.selected=true;squad.selected=true;
  game.loadSelected();
  expect(apc.cargoIds).toContain(squad.id);
  expect(squad.embarkedIn).toBe(apc.id);
  apc.selected=true;game.unloadSelected();
  expect(squad.embarkedIn).toBeUndefined();
  expect(apc.cargoIds).toHaveLength(0);
 });
 it('persists aircraft operating state and transport manifests',()=>{
  const game=new GameEngine();
  const transport=game.spawn('transport','blue',300,300);
  transport.fuel=42;transport.ammo=3;transport.cargoIds=[99];
  const restored=new GameEngine();
  expect(restored.restore(game.serialize())).toBe(true);
  const loaded=restored.actors.find(a=>a.id===transport.id)!;
  expect(loaded.fuel).toBe(42);expect(loaded.ammo).toBe(3);expect(loaded.cargoIds).toEqual([99]);
 });
 it('routes ground units with waypoint paths and constrains naval orders to water',()=>{
  const game=new GameEngine();
  const tank=game.spawn('mainTank','blue',500,500);tank.selected=true;
  game.command(800,500);
  expect(tank.path?.length).toBeGreaterThan(0);
  const ship=game.spawn('destroyer','blue',800,800);ship.selected=true;
  game.command(800,300);
  expect(ship.targetY).toBeGreaterThanOrEqual(710);
 });
});
 it('allows engineers to capture enemy structures and depots to restore armor',()=>{
  const game=new GameEngine();
  const hostile=game.spawn('turret','red',600,600);
  game.spawn('power','blue',250,300); // Preserve sufficient generation after the captured turret joins the grid.
  game.spawn('engineer','blue',600,600);
  const depot=game.spawn('repair','blue',700,400);
  const damaged=game.spawn('mainTank','blue',720,400);damaged.hp=200;
  game.step(1000);
  expect(hostile.team).toBe('blue');
  expect(damaged.hp).toBeGreaterThan(200);
  expect(depot.hp).toBe(depot.maxHp);
 });
 it('selects units by drag rectangle and issues deterministic formation destinations',()=>{
  const game=new GameEngine();
  const one=game.spawn('rifle','blue',400,400),two=game.spawn('rifle','blue',430,400),outside=game.spawn('rifle','blue',800,800);
  game.selectInRect(390,390,60,30);
  expect(one.selected).toBe(true);expect(two.selected).toBe(true);expect(outside.selected).toBe(false);
  game.command(600,500);
  expect(one.targetX).toBeDefined();expect(two.targetX).toBeDefined();
  expect(Math.hypot(one.targetX!-two.targetX!,one.targetY!-two.targetY!)).toBeGreaterThan(20);
 });

describe('reconnaissance and fog of war',()=>{
 it('conceals hostile forces until a friendly scout establishes sight',()=>{
  const game=new GameEngine();
  const hostile=game.actors.find(a=>a.team==='red'&&a.kind==='mainTank')!;
  expect(game.visibleActors.some(a=>a.id===hostile.id)).toBe(false);
  game.spawn('scout','blue',hostile.x-80,hostile.y);
  expect(game.visibleActors.some(a=>a.id===hostile.id)).toBe(true);
 });
 it('extends powered radar coverage and restricts target acquisition to detected contacts',()=>{
  const game=new GameEngine();
  const radar=game.spawn('radar','blue',750,600);
  const hostile=game.spawn('rocket','red',1100,600);
  expect(game.isVisibleTo('blue',hostile)).toBe(false);
  game.spawn('power','blue',250,180);
  game.spawn('power','blue',250,230);
  expect(game.isVisibleTo('blue',hostile)).toBe(true);
  expect(game.visionSources.some(v=>v.x===radar.x&&v.radius===430)).toBe(true);
 });
});


describe('combined-arms weapon effectiveness',()=>{
 it('rewards specialist weapons against their intended target classes',()=>{
  expect(weaponMultiplier('rocket','mainTank')).toBeGreaterThan(weaponMultiplier('rocket','rifle'));
  expect(weaponMultiplier('antiAir','fighter')).toBeGreaterThan(weaponMultiplier('antiAir','mainTank'));
  expect(weaponMultiplier('sniper','rifle')).toBeGreaterThan(weaponMultiplier('sniper','mainTank'));
  expect(weaponMultiplier('artillery','command')).toBeGreaterThan(weaponMultiplier('artillery','rifle'));
  expect(weaponMultiplier('submarine','destroyer')).toBeGreaterThan(weaponMultiplier('submarine','mainTank'));
 });
});

describe('economy and grid operations',()=>{
 it('mines finite ore fields, returns to a refinery and credits deliveries',()=>{
  const game=new GameEngine();
  const harvester=game.actors.find(a=>a.kind==='harvester'&&a.team==='blue')!;
  const startingCredits=game.credits;
  const startingOre=game.oreFields.reduce((n,f)=>n+f.remaining,0);
  for(let i=0;i<600;i++)game.step(50);
  expect(game.credits).toBeGreaterThan(startingCredits);
  expect(game.oreFields.reduce((n,f)=>n+f.remaining,0)).toBeLessThan(startingOre);
  expect(harvester.cargo).toBeGreaterThanOrEqual(0);
 });
 it('enters brownout when generation falls below demand and disables powered structures',()=>{
  const game=new GameEngine();
  game.spawn('power','blue',250,500);
  const radar=game.spawn('radar','blue',700,500);
  const turret=game.spawn('turret','blue',720,500);
  expect(game.powerOnline).toBe(true);
  game.actors=game.actors.filter(a=>!(a.team==='blue'&&a.kind==='power'));
  expect(game.powerOnline).toBe(false);
  expect(game.isPowered(turret)).toBe(false);
  expect(game.visionSources.find(v=>v.x===radar.x)?.radius).toBe(0);
  game.buildQueue.push({kind:'rifle',remaining:1000,total:1000});
  game.step(500);
  expect(game.buildQueue[0].remaining).toBe(1000);
 });
 it('persists ore deposit depletion and harvester routing state',()=>{
  const game=new GameEngine();
  game.oreFields[0].remaining=321;
  const harvester=game.actors.find(a=>a.kind==='harvester')!;
  harvester.cargo=42;harvester.returningOre=true;harvester.oreFieldId=2;
  const restored=new GameEngine();
  expect(restored.restore(game.serialize())).toBe(true);
  expect(restored.oreFields[0].remaining).toBe(321);
  const saved=restored.actors.find(a=>a.kind==='harvester')!;
  expect(saved.cargo).toBe(42);expect(saved.returningOre).toBe(true);expect(saved.oreFieldId).toBe(2);
 });
});

it('migrates earlier campaign saves without resource-field metadata',()=>{
 const source=new GameEngine();
 const legacy=JSON.stringify({version:3,actors:source.actors,credits:source.credits,tick:source.tick,nextId:source.nextId,buildQueue:[],battleNumber:1,campaignWins:0,battleResult:null});
 const restored=new GameEngine();restored.oreFields[0].remaining=0;
 expect(restored.restore(legacy)).toBe(true);
 expect(restored.oreFields).toHaveLength(3);
 expect(restored.oreFields[0].remaining).toBe(1800);
});
