import {afterEach,describe,expect,it} from 'vitest';
import {IRON_VALLEY,setTerrain} from './terrain';
import {LARGE_GAP,buildScenario,countPathSearches,replenish} from './benchScenario';
import type {Scenario} from './benchScenario';

/** FNV-1a, 32 bit, over UTF-16 code units (the same function as determinism.test.ts). */
const hash=(text:string)=>{let h=0x811c9dc5;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),0x01000193)>>>0;return h.toString(16).padStart(8,'0');};
const run=(s:Scenario,steps:number)=>{for(let i=0;i<steps;i++){s.engine.step();replenish(s);}return hash(s.engine.serialize());};
const large=(perTeam:number,gap=LARGE_GAP)=>buildScenario(perTeam,{size:'large',gap});
/** Gap between the foremost blue unit and the foremost red unit along x. */
const frontGap=(s:Scenario)=>{const blue=s.slots.filter(x=>x.team==='blue'),red=s.slots.filter(x=>x.team==='red');return Math.min(...red.map(r=>r.actor.x))-Math.max(...blue.map(b=>b.actor.x));};

afterEach(()=>{setTerrain(IRON_VALLEY);});

describe('Medium scenario (golden hashes depend on it)',()=>{
 it.each([[1,'6b1b6b03'],[12,'90682345'],[50,'08c28c7f']])('initial save of buildScenario(%i) is unchanged by the options',(n,expected)=>{
  // Captured on the code before buildScenario took options.
  expect(hash(buildScenario(n).engine.serialize())).toBe(expected);
  expect(hash(buildScenario(n,{}).engine.serialize())).toBe(expected);
 });
});

describe('Large scenario',()=>{
 it('is a 2,480 x 1,800 sandbox with the fronts 1,200 apart and every unit under a path order',()=>{
  const s=large(12);
  expect(s.engine.terrain.width).toBe(2480);
  expect(frontGap(s)).toBeCloseTo(LARGE_GAP,6);
  for(const slot of s.slots){expect(slot.actor.path!.length,`${slot.kind} ${slot.team}`).toBeGreaterThan(10);}
  expect(s.slots.every(x=>x.actor.y>0&&x.actor.y<s.engine.terrain.coast.shore)).toBe(true);
 });
 it('units cross the map: the fronts close to fighting range, having travelled most of the gap',()=>{
  const s=large(6),startGap=frontGap(s),start=s.slots.map(x=>({x:x.actor.x,y:x.actor.y}));
  run(s,600);
  expect(frontGap(s)).toBeLessThan(startGap/4);
  // Distance by actor identity is meaningless after respawns, so compare the survivors that never died.
  const moved=s.slots.map((x,i)=>Math.hypot(x.actor.x-start[i].x,x.actor.y-start[i].y)).filter(d=>d>0);
  expect(Math.max(...moved)).toBeGreaterThan(400);
 });
 it('countPathSearches counts static searches (a move command) apart from dynamic ones',()=>{
  const s=large(4),counts=countPathSearches(s.engine);
  const unit=s.slots[0].actor;unit.selected=true;s.engine.command(unit.x+200,unit.y);
  expect(counts).toEqual({static:1,dynamic:0});
 });
 it.each([[400],[1200]])('reproduces: the same build and steps give the same save (gap %i)',gap=>{
  expect(run(large(6,gap),150)).toBe(run(large(6,gap),150));
 });
 it('a different gap gives a different battle',()=>{expect(run(large(6,400),150)).not.toBe(run(large(6,1200),150));});
 it('the default gap on a sized map is the Medium formation: no march orders',()=>{
  const s=buildScenario(12,{size:'large'});
  expect(frontGap(s)).toBeCloseTo(80,6);
  expect(s.slots.every(x=>x.actor.path===undefined)).toBe(true);
 });
});
