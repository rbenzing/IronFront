import {describe,it,expect} from 'vitest';
import {GameEngine,catalog} from './engine';
import type {Domain,Kind} from './engine';

const without=(g:GameEngine,kind:Kind)=>{g.actors=g.actors.filter(a=>!(a.team==='blue'&&a.kind===kind));};
const count=(g:GameEngine,kind:Kind)=>g.actors.filter(a=>a.team==='blue'&&a.kind===kind).length;
const run=(g:GameEngine,steps:number)=>{for(let i=0;i<steps;i++)g.step(50);};

describe('queued production when the producing building is gone',()=>{
 it('cancels the order, refunds the exact cost once and never claims deployment',()=>{
  const g=new GameEngine();g.buy('rifle');
  const afterBuy=g.credits;expect(afterBuy).toBe(3200-catalog.rifle.cost);expect(g.buildQueue).toHaveLength(1);
  const rifles=count(g,'rifle');without(g,'barracks');
  g.step(50);
  expect(g.buildQueue).toHaveLength(0);
  expect(g.credits).toBe(afterBuy+catalog.rifle.cost);
  expect(g.credits).toBe(3200);
  expect(g.message).toContain(catalog.barracks.label);
  expect(g.message).toContain(String(catalog.rifle.cost));
  expect(g.message.toLowerCase()).toContain('cancel');
  expect(g.message).not.toContain('ready for deployment');
  expect(count(g,'rifle')).toBe(rifles);
  run(g,200);
  expect(g.credits).toBe(3200);
  expect(count(g,'rifle')).toBe(rifles);
 });
 it('cancels during a brownout as well',()=>{
  const g=new GameEngine();g.buy('rifle');
  without(g,'power');expect(g.powerOnline).toBe(false);without(g,'barracks');
  g.step(50);
  expect(g.buildQueue).toHaveLength(0);
  expect(g.credits).toBe(3200);
  expect(g.message).toContain(catalog.barracks.label);
  expect(g.message).not.toContain('ready for deployment');
 });
 it('cancels the head item, then builds the next one at its surviving producer',()=>{
  const g=new GameEngine();g.spawn('factory','blue',300,300);g.buy('rifle');g.buy('scout');
  const rifles=count(g,'rifle'),scouts=count(g,'scout');
  without(g,'barracks');g.step(50);
  expect(g.buildQueue.map(i=>i.kind)).toEqual(['scout']);
  expect(g.credits).toBe(3200-catalog.rifle.cost-catalog.scout.cost+catalog.rifle.cost);
  run(g,200);
  expect(g.buildQueue).toHaveLength(0);
  expect(count(g,'scout')).toBe(scouts+1);
  expect(count(g,'rifle')).toBe(rifles);
  expect(g.credits).toBe(3200-catalog.scout.cost);
  expect(g.message).toBe(`${catalog.scout.label} ready for deployment.`);
 });
 it('completes at a surviving producer when another one of the kind is destroyed',()=>{
  const g=new GameEngine();const first=g.actors.find(a=>a.team==='blue'&&a.kind==='barracks')!;
  g.spawn('barracks','blue',first.x+150,first.y);
  const survivor=g.actors.filter(a=>a.team==='blue'&&a.kind==='barracks').find(a=>a.id!==first.id)!;
  g.buy('rifle');const rifles=count(g,'rifle');
  g.actors=g.actors.filter(a=>a.id!==first.id);
  run(g,60);
  expect(g.buildQueue).toHaveLength(0);
  expect(g.credits).toBe(3200-catalog.rifle.cost);
  expect(count(g,'rifle')).toBe(rifles+1);
  const fresh=g.actors.filter(a=>a.team==='blue'&&a.kind==='rifle').reduce((a,b)=>a.id>b.id?a:b);
  expect(fresh.x).toBeGreaterThanOrEqual(survivor.x+70);expect(fresh.x).toBeLessThanOrEqual(survivor.x+110);
  expect(g.message).toContain('ready for deployment');
 });
 it('refunds after a save taken with the item queued is restored and the producer removed',()=>{
  const g=new GameEngine();g.buy('rifle');expect(g.buildQueue).toHaveLength(1);
  const r=new GameEngine();expect(r.restore(g.serialize())).toBe(true);
  expect(r.buildQueue).toHaveLength(1);expect(r.credits).toBe(3200-catalog.rifle.cost);
  without(r,'barracks');r.step(50);
  expect(r.buildQueue).toHaveLength(0);
  expect(r.credits).toBe(3200);
  expect(r.message).toContain(catalog.barracks.label);
  expect(r.message).not.toContain('ready for deployment');
 });
 describe.each<[Domain,Kind,Kind,Kind[]]>([
  ['vehicle','scout','factory',[]],
  ['aircraft','fighter','airfield',[]],
  ['naval','patrolBoat','shipyard',[]],
 ])('%s production',(_d,unit,building,extras)=>{
  const setup=()=>{const g=new GameEngine();for(const x of extras)g.spawn(x,'blue',300,300);if(!g.has(building))g.spawn(building,'blue',320,320);return g;};
  it(`cancels and refunds a queued ${unit} when the ${building} is lost`,()=>{
   const g=setup();const before=g.credits;g.buy(unit);
   expect(g.buildQueue).toHaveLength(1);expect(g.credits).toBe(before-catalog[unit].cost);
   const units=count(g,unit);without(g,building);g.step(50);
   expect(g.buildQueue).toHaveLength(0);expect(g.credits).toBe(before);
   expect(g.message).toContain(catalog[building].label);
   expect(g.message).not.toContain('ready for deployment');
   run(g,200);expect(count(g,unit)).toBe(units);expect(g.credits).toBe(before);
  });
 });
 it('refunds three queued items of one lost producer once each on consecutive steps',()=>{
  const g=new GameEngine();g.buy('rifle');g.buy('rifle');g.buy('rifle');
  expect(g.buildQueue).toHaveLength(3);const rifles=count(g,'rifle');
  without(g,'barracks');
  g.step(50);expect(g.buildQueue).toHaveLength(2);expect(g.credits).toBe(3200-2*catalog.rifle.cost);
  g.step(50);expect(g.buildQueue).toHaveLength(1);expect(g.credits).toBe(3200-catalog.rifle.cost);
  g.step(50);expect(g.buildQueue).toHaveLength(0);expect(g.credits).toBe(3200);
  run(g,100);expect(g.credits).toBe(3200);expect(count(g,'rifle')).toBe(rifles);
 });
 it('refunds instead of spawning when the producer is lost on the step the item would complete',()=>{
  const g=new GameEngine();g.buy('rifle');const rifles=count(g,'rifle');
  g.buildQueue[0].remaining=50;without(g,'barracks');
  g.step(50);
  expect(g.buildQueue).toHaveLength(0);expect(g.credits).toBe(3200);
  expect(count(g,'rifle')).toBe(rifles);expect(g.message).not.toContain('ready for deployment');
 });
 it('still spawns the unit and announces it in normal production',()=>{
  const g=new GameEngine();g.buy('rifle');const rifles=count(g,'rifle');
  run(g,60);
  expect(g.buildQueue).toHaveLength(0);
  expect(count(g,'rifle')).toBe(rifles+1);
  expect(g.credits).toBe(3200-catalog.rifle.cost);
  expect(g.message).toBe(`${catalog.rifle.label} ready for deployment.`);
 });
});

describe('ordering a unit whose producing building is missing',()=>{
 const cases:[string,Kind,Kind,Kind[]][]=[
  ['infantry','rifle','barracks',[]],
  ['vehicle','scout','factory',[]],
  ['aircraft','fighter','airfield',[]],
  ['naval','patrolBoat','shipyard',[]],
  ['infantry needing another building','sniper','barracks',['radar']],
  ['aircraft needing another building','gunship','airfield',['tech']],
  ['vehicle needing another building','siege','factory',['tech']],
  ['naval needing another building','cruiser','shipyard',['tech']],
 ];
 for(const [name,unit,building,extras] of cases)it(`refuses ${name} (${unit}) without a ${building}, charging nothing`,()=>{
  const g=new GameEngine();g.credits=9999;
  for(const x of extras)g.spawn(x,'blue',300,300);
  without(g,building);g.message='';
  g.buy(unit);
  expect(g.credits).toBe(9999);
  expect(g.buildQueue).toHaveLength(0);
  expect(g.message).toContain(catalog[building].label);
 });
 it('queues and charges normally when the producer exists',()=>{
  const g=new GameEngine();g.spawn('airfield','blue',300,300);g.buy('fighter');
  expect(g.buildQueue).toHaveLength(1);expect(g.credits).toBe(3200-catalog.fighter.cost);
 });
 it('leaves sandbox ordering unchanged',()=>{
  const g=new GameEngine({sandboxSeed:1});without(g,'shipyard');g.buy('patrolBoat');
  expect(g.placement).toBe('patrolBoat');expect(g.buildQueue).toHaveLength(0);
 });
});

describe('restoring a save with an invalid build queue',()=>{
 const restoreWith=(queue:unknown[])=>{
  const g=new GameEngine();g.buy('rifle');
  const save=JSON.parse(g.serialize());save.buildQueue=[...queue,...save.buildQueue];
  const r=new GameEngine();expect(r.restore(JSON.stringify(save))).toBe(true);return r;
 };
 for(const [name,kind] of [['a structure','power'],['an unknown kind','warpDrive']])it(`drops ${name} entry, keeps valid orders and never throws in step`,()=>{
  const r=restoreWith([{kind,remaining:100,total:100}]);
  expect(r.buildQueue.map(i=>i.kind)).toEqual(['rifle']);
  expect(r.credits).toBe(3200-catalog.rifle.cost);
  for(let i=0;i<10;i++)expect(()=>r.step(50)).not.toThrow();
 });
});

describe('restoring a save with a damaged build queue',()=>{
 const savedWith=(mutate:(save:Record<string,unknown>,valid:unknown[])=>void)=>{
  const g=new GameEngine();g.buy('rifle');
  const save=JSON.parse(g.serialize()) as Record<string,unknown>;mutate(save,save.buildQueue as unknown[]);
  const r=new GameEngine();expect(r.restore(JSON.stringify(save))).toBe(true);return {r,credits:g.credits,actors:g.actors.length};
 };
 for(const [name,value] of [['a string','x'],['an object',{kind:'rifle'}],['null',null],['a number',7]])it(`restores with an empty queue when buildQueue is ${name}, other state intact`,()=>{
  const {r,credits,actors}=savedWith(s=>{s.buildQueue=value;});
  expect(r.buildQueue).toEqual([]);expect(r.credits).toBe(credits);expect(r.actors).toHaveLength(actors);
 });
 it('drops null and non-object entries and keeps valid neighbours',()=>{
  const {r}=savedWith((s,valid)=>{s.buildQueue=[null,...valid,'x',7,[],...valid];});
  expect(r.buildQueue.map(i=>i.kind)).toEqual(['rifle','rifle']);
  for(let i=0;i<10;i++)expect(()=>r.step(50)).not.toThrow();
 });
 for(const [name,entry] of [
  ['non-numeric remaining',{kind:'rifle',remaining:'x',total:100}],
  ['missing remaining',{kind:'rifle',total:100}],
  ['negative remaining',{kind:'rifle',remaining:-1,total:100}],
  ['null remaining',{kind:'rifle',remaining:null,total:100}],
 ] as const)it(`drops an entry with ${name} and production behind it proceeds`,()=>{
  const {r}=savedWith((s,valid)=>{s.buildQueue=[entry,...valid];});
  expect(r.buildQueue).toHaveLength(1);
  expect(Number.isFinite(r.buildQueue[0].remaining)).toBe(true);
  const rifles=count(r,'rifle');run(r,Math.ceil(r.buildQueue[0].remaining/50)+2);
  expect(r.buildQueue).toHaveLength(0);expect(count(r,'rifle')).toBe(rifles+1);
 });
 for(const [name,total] of [['missing',undefined],['non-numeric','x'],['negative',-100],['null',null]] as const)it(`keeps an entry with a valid remaining and a ${name} total, defaulting total to remaining (ADR-0010)`,()=>{
  const {r}=savedWith((s,valid)=>{s.buildQueue=[{kind:'rifle',remaining:80,total},...valid];});
  expect(r.buildQueue).toHaveLength(2);
  expect(r.buildQueue[0]).toEqual({kind:'rifle',remaining:80,total:80});
  for(let i=0;i<10;i++)expect(()=>r.step(50)).not.toThrow();
 });
 it('keeps a valid entry as written, total included',()=>{
  const {r}=savedWith((s,valid)=>{s.buildQueue=[{kind:'rifle',remaining:80,total:200},...valid];});
  expect(r.buildQueue[0]).toEqual({kind:'rifle',remaining:80,total:200});
 });
 it('drops entries whose remaining is NaN or Infinity as written by a corrupted number, and defaults a corrupted total',()=>{
  const g=new GameEngine();g.buy('rifle');
  const bad=g.serialize().replace(/"remaining":[^,]+,/,'"remaining":1e999,');
  const r=new GameEngine();expect(r.restore(bad)).toBe(true);expect(r.buildQueue).toEqual([]);
  const entry=(JSON.parse(g.serialize()) as {buildQueue:{kind:string;remaining:number;total:number}[]}).buildQueue[0];
  const badTotal=g.serialize().replace(/"total":[^,}]+/,'"total":1e999');
  const t=new GameEngine();expect(t.restore(badTotal)).toBe(true);
  expect(t.buildQueue).toEqual([{...entry,total:entry.remaining}]);
 });
});
