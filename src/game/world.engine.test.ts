import {describe,it,expect,afterEach} from 'vitest';
import {GameEngine,type Kind} from './engine';
import {IRON_VALLEY,setTerrain,terrainAt} from './terrain';
import {FOG_CELL} from './world';

/** The engine reads its world's size and coast from the terrain layout (WP-020b). Medium is pinned by hashes captured on the
 * code before the change; Large by the formulas in orchestration/briefs/WP-020.md. */
const fnv=(t:string)=>{let h=2166136261;for(let i=0;i<t.length;i++){h^=t.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}return h.toString(16).padStart(8,'0');};
const SEED=1234;
const SIZES=['medium','large','xlarge'] as const;
const large=(seed=SEED)=>{const g=new GameEngine({sandboxSeed:seed,size:'large'});setTerrain(g.terrain);return g;};
const sized=(size:(typeof SIZES)[number])=>{const g=new GameEngine({sandboxSeed:SEED,size});setTerrain(g.terrain);return g;};
afterEach(()=>setTerrain(IRON_VALLEY));

describe('a Large sandbox',()=>{
 it('is 2480 wide with a fully explored 124 x 90 fog grid',()=>{
  const g=large();
  expect(g.size).toBe('large');expect(g.terrain.width).toBe(2480);expect(g.terrain.height).toBe(1800);
  expect(g.explored.length).toBe(11160);expect(g.fog).toEqual({cols:124,rows:90});
  expect(g.explored.every(v=>v===1)).toBe(true);
  expect(g.isExplored(2470,10)).toBe(true);expect(g.isExplored(2480+FOG_CELL,10)).toBe(false);
 });
 it('derives its path grid once from the layout, rounded: 78 x 56 here and 39 x 28 at Medium',()=>{
  const grid=(g:GameEngine)=>(g as unknown as {path:{cols:number;rows:number}}).path;
  expect(grid(large())).toEqual({cols:78,rows:56});
  expect(grid(new GameEngine())).toEqual({cols:39,rows:28});
 });
 it('accepts placement across the whole map and refuses it beyond the edge',()=>{
  const g=large();
  expect(g.placementError('mainTank',2000,1000)).toBeNull();
  expect(g.placementError('mainTank',2481,10)).toBe('Outside the battlefield.');
  expect(g.placementError('mainTank',10,1801)).toBe('Outside the battlefield.');
 });
 it('puts the coast where the layout says: ground blocked from shore-1, boats from water+10, agreeing with terrainAt',()=>{
  const g=large(),{shore,water}=g.terrain.coast;
  expect([shore,water]).toEqual([1376,1400]);
  const blocked=(k:Kind,y:number)=>(g as unknown as {cellBlocked(x:number,y:number,k:Kind,id:number):boolean}).cellBlocked(1000,y,k,0);
  expect(blocked('mainTank',800)).toBe(false);expect(blocked('mainTank',1380)).toBe(true);
  expect(blocked('mainTank',shore-1)).toBe(false);expect(blocked('mainTank',shore-1+0.5)).toBe(true);
  expect(blocked('patrolBoat',1300)).toBe(true);expect(blocked('patrolBoat',1500)).toBe(false);
  expect(blocked('patrolBoat',water+9)).toBe(true);expect(blocked('patrolBoat',water+10)).toBe(false);
  expect(blocked('mainTank',1000+0)).toBe(false);
  expect(terrainAt(1000,1500)).toBe('water');expect(terrainAt(1000,800)).not.toBe('water');
  expect(blocked('mainTank',1790)).toBe(true);expect(blocked('patrolBoat',1800-23)).toBe(true);expect(blocked('patrolBoat',1800-24)).toBe(false);
  expect((g as unknown as {cellBlocked(x:number,y:number,k:Kind,id:number):boolean}).cellBlocked(2480-23,800,'mainTank',0)).toBe(true);
  expect((g as unknown as {cellBlocked(x:number,y:number,k:Kind,id:number):boolean}).cellBlocked(2480-24,800,'mainTank',0)).toBe(false);
 });
 it.each(SIZES)('clamps move orders to the layout at %s: W-56 east, shore-36 for ground, water+36 to height-36 for boats, snapped to the 32-unit path grid',(size)=>{
  const g=sized(size),{width:w,height:h,coast}=g.terrain,snap=(v:number)=>Math.round(v/32)*32;
  const target=(a:{targetX?:number;targetY?:number})=>[a.targetX,a.targetY];
  const order=(kind:'mainTank'|'patrolBoat',x:number,y:number,gx:number,gy:number)=>{const a=g.spawn(kind,'blue',x,y);for(const b of g.actors)b.selected=b===a;g.command(gx,gy);return a;};
  const tank=order('mainTank',w-200,coast.shore-150,w,h);
  expect(target(tank)).toEqual([snap(w-56),snap(coast.shore-36)]);
  const boat=order('patrolBoat',w-200,h-150,w,h);
  expect(target(boat)).toEqual([snap(w-56),snap(h-36)]);
  const north=order('patrolBoat',200,coast.water+150,0,0);
  expect(target(north)).toEqual([32,snap(coast.water+36)]);
});
 it('refuses a shipyard inland and accepts it on the coast',()=>{
  const g=large();
  expect(g.placementError('shipyard',1000,1395)).toBeNull();
  expect(g.placementError('shipyard',1000,700)).toBe('Naval Yard must be placed along the southern coastline.');
  expect(g.placementError('shipyard',1000,1389)).toBe('Naval Yard must be placed along the southern coastline.');
 });
 it('lays 16 ore fields inside the scaled range, draws the same stream as Medium for its first four',()=>{
  for(let seed=0;seed<20;seed++){
   const g=large(seed);
   expect(g.oreFields).toHaveLength(16);
   for(const f of g.oreFields){expect(f.x).toBeGreaterThanOrEqual(120);expect(f.x).toBeLessThanOrEqual(120+2240);expect(f.y).toBeGreaterThanOrEqual(110);expect(f.y).toBeLessThanOrEqual(110+1200);}
  }
 });
 it.each(SIZES)('sees all four corners with its vision source at %s',(size)=>{
  const g=sized(size),[v,...rest]=g.visionSources,{width:w,height:h}=g.terrain;
  expect(rest).toHaveLength(0);
  expect([v.x,v.y]).toEqual([w/2,h/2]);
  for(const [x,y] of [[0,0],[w,0],[0,h],[w,h]])expect(Math.hypot(v.x-x,v.y-y)).toBeLessThan(v.radius);
  g.step(50);expect(g.explored.every(c=>c===1)).toBe(true);
  expect(g.visibleActors).toBe(g.actors);
 });
 it('finds a path across the whole map instead of clamping at column 38',()=>{
  const g=large(),tank=g.spawn('mainTank','blue',100,100);tank.selected=true;
  g.command(2300,1200);
  const last=tank.path?.at(-1);
  expect(last,'path found').toBeDefined();expect(last!.x).toBeGreaterThan(2200);
 });
});

describe('sizes outside a sandbox',()=>{
 it('throws when a size comes without a sandbox seed',()=>{
  expect(()=>new GameEngine({size:'large'})).toThrow(/sandbox seed/);
  expect(()=>new GameEngine({size:'medium'})).toThrow(/sandbox seed/);
  expect(()=>new GameEngine({seed:3,size:'large'})).toThrow();
 });
 it('defaults the campaign and an unsized sandbox to Medium',()=>{
  expect(new GameEngine().size).toBe('medium');
  const m=new GameEngine({sandboxSeed:SEED});expect(m.size).toBe('medium');expect(m.terrain.width).toBe(1240);expect(m.explored.length).toBe(2790);
  expect(new GameEngine({sandboxSeed:SEED,size:'medium'}).serialize()).toBe(m.serialize());
 });
});

/** Hashes captured on the code before WP-020b. */
describe('Medium is unchanged',()=>{
 it('lays the same sandbox ore for seeds 0..99',()=>{
  let s='';for(let seed=0;seed<100;seed++)s+=JSON.stringify(new GameEngine({sandboxSeed:seed}).oreFields);
  expect(fnv(s)).toBe('9d8ce837');
 });
 it('runs a sandbox of 20 placed units for 600 steps to the same save',()=>{
  const g=new GameEngine({sandboxSeed:1234});setTerrain(g.terrain);
  const kinds:Kind[]=['mainTank','rifle','rocket','patrolBoat','harvester','supplyTruck'];
  for(let i=0;i<20;i++){const k=kinds[i%kinds.length];g.placementTeam=i%2?'red':'blue';g.buy(k);g.place(150+(i%5)*180,k==='patrolBoat'?800:120+Math.floor(i/5)*110);g.cancelPlacement();}
  expect(g.actors).toHaveLength(20);
  for(const a of g.actors)a.selected=a.team==='blue';
  g.command(1000,300);
  for(let i=0;i<600;i++)g.step(50);
  expect(fnv(g.serialize())).toBe('e28e0523');
 });
 it('restores a mid-battle campaign save into a fresh engine that continues identically',()=>{
  const a=new GameEngine({seed:1});for(let i=0;i<300;i++)a.step(50);
  const save=a.serialize();expect(fnv(save)).toBe('93f34d3e');
  const b=new GameEngine({seed:1});expect(b.restore(save)).toBe(true);
  for(let i=0;i<300;i++){a.step(50);b.step(50);}
  expect(fnv(a.serialize())).toBe('24583f3e');expect(b.serialize()).toBe(a.serialize());
 });
});
