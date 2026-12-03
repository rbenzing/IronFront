import {describe,it,expect,afterEach} from 'vitest';
import {GameEngine,SIM_STEP_MS,catalog,HARVESTER_CAPACITY} from './engine';
import type {Actor,Kind} from './engine';
import {mobilityFor} from './physics';
import {IRON_VALLEY,setTerrain} from './terrain';

/**
 * Arrival (WP-035). A vehicle turns while it drives, so its turning radius is speed / turn rate. A waypoint closer than that
 * used to be unreachable: the unit circled it for ever (a mainTank at (752,350) ordered to (700,350) never finished). Every
 * scenario drives a real GameEngine on open grass or open sea.
 */
afterEach(()=>setTerrain(IRON_VALLEY));

/** The campaign layout with every unit and the player's other structures removed and the enemy unable to build. */
function arena():GameEngine{
 setTerrain(IRON_VALLEY);
 const g=new GameEngine({seed:7});
 g.actors=g.actors.filter(a=>a.kind==='command'||(a.team==='blue'&&a.kind==='refinery'));
 g.enemyCredits=0;g.enemyQueue=[];
 return g;
}
const stepsOf=(seconds:number)=>Math.ceil(seconds*1000/SIM_STEP_MS);
const fraction=(n:number,irrational:number)=>{const v=n*irrational;return v-Math.floor(v);};

const kindsOf=(domains:string[])=>(Object.keys(catalog) as Kind[]).filter(k=>domains.includes(catalog[k].domain)&&catalog[k].speed>0);
/**
 * Every mobile vehicle, ship and aircraft, and one infantry kind. The eight infantry kinds share one mobility model and all
 * passed on the pre-WP-035 engine; no mutant in the WP-035-R1 scan was caught only by an infantry kind, so one stands for them.
 */
const MOBILE:Kind[]=[...kindsOf(['vehicle','naval','aircraft']),'rifle'];
/** Ships need the full sample (some mutants are caught by only 1-9 of 200 ship starts); the other kinds fail in the thousands of starts, or not at all, so 100 do. */
const startsFor=(kind:Kind)=>catalog[kind].domain==='naval'?200:100;
/**
 * Initial speeds as shares of top speed. A ship at full speed ordered to a point 20 units away overshoots by about 90 units (its
 * deceleration is 20 units/s^2), and the strip of open sea in the arena is only about 100 units deep: the overshoot meets the
 * shore, the move is refused and the order is re-planned onto the 32-unit grid, which is a different test. Ships start at up to half speed.
 */
const speedShares=(kind:Kind)=>catalog[kind].domain==='naval'?[0,.25,.5]:[0,.5,1];
/** How long one order to a waypoint at distance d may take: a half turn, a few lengths of travel and a margin. */
const boundSeconds=(kind:Kind,d:number)=>2*Math.PI/mobilityFor(kind).turnRate+4*d/catalog[kind].speed+4;

type Point={x:number;y:number};
/**
 * One lone drive: the unit at `origin` facing `heading` moving at `velocity`, given `waypoints` as its path. Returns the step at
 * which it reached the last one, or 0 if it never did within `limit` steps. A harvester re-issues its own orders every step, so it is
 * given the order its cycle would give (the ore field) and the path is the one placed here. Aircraft get a single waypoint, as the
 * engine gives them.
 */
function drive(g:GameEngine,kind:Kind,origin:Point,heading:number,velocity:number,waypoints:Point[],limit:number):number {
 g.actors=g.actors.filter(a=>a.kind==='command'||a.kind==='refinery');
 const unit:Actor=g.spawn(kind,'blue',origin.x,origin.y),last=waypoints[waypoints.length-1];
 unit.angle=heading;unit.velocity=velocity;
 if(kind==='harvester'){unit.oreFieldId=1;unit.targetX=g.oreFields[0].x;unit.targetY=g.oreFields[0].y;}
 else{unit.targetX=last.x;unit.targetY=last.y;}
 unit.path=waypoints.map(w=>({...w}));
 for(let i=1;i<=limit;i++){
  g.step();
  if(unit.x===last.x&&unit.y===last.y)return i;
 }
 return 0;
}
const originFor=(kind:Kind)=>catalog[kind].domain==='naval'?{x:600,y:775}:{x:760,y:120};

function arrivalStep(g:GameEngine,kind:Kind,d:number,heading:number,bearing:number,velocity:number):number {
 const o=originFor(kind);
 return drive(g,kind,o,heading,velocity,[{x:o.x+Math.cos(bearing)*d,y:o.y+Math.sin(bearing)*d}],stepsOf(boundSeconds(kind,d)));
}

describe('arrival at a waypoint',()=>{
 it('the catalogue has the mobile kinds this scan covers',()=>{
  expect(MOBILE.length).toBeGreaterThan(20);
  for(const k of ['mainTank','harvester','destroyer','fighter','bomber','gunship'] as Kind[])expect(MOBILE).toContain(k);
 });

 it.each(MOBILE)(`%s reaches a waypoint 2-40 units away from any heading and speed (seeded starts: 200 for ships, 100 otherwise)`,(kind)=>{
  const failed:string[]=[],g=arena();
  const starts=startsFor(kind);
  for(let i=0;i<starts;i++){
   // Independent low-discrepancy sequences (square roots of small integers) so distance, heading, bearing and speed are not functions of each other.
   const d=2+38*fraction(i+1,.6180339887),heading=2*Math.PI*fraction(i+1,.4142135624),bearing=2*Math.PI*fraction(i+1,.7320508076),velocity=catalog[kind].speed*speedShares(kind)[i%3];
   if(!arrivalStep(g,kind,d,heading,bearing,velocity))failed.push(`d=${d.toFixed(1)} heading=${heading.toFixed(2)} bearing=${bearing.toFixed(2)} v=${velocity}`);
  }
  expect(failed.length,`${kind}: ${failed.length}/${starts} never arrive, first ${failed[0]}`).toBe(0);
 },30_000);

 it('the minimal reproduction arrives: a mainTank at (752,350) facing east ordered to (700,350)',()=>{
  const g=arena(),tank=g.spawn('mainTank','blue',752,350);
  g.selectById(tank.id);g.command(700,350);
  expect(tank.targetX).toBeDefined();
  let steps=0;
  for(let i=1;i<=stepsOf(30)&&tank.targetX!==undefined;i++){g.step();steps=i;}
  expect(tank.targetX,'order finished').toBeUndefined();
  expect(steps,'steps').toBeLessThan(stepsOf(25));
 });

 it('six tanks ordered together past two idle tanks: none still holds its order after 90 s',()=>{
  const g=arena(),group:Actor[]=[];
  for(let i=0;i<6;i++)group.push(g.spawn('mainTank','blue',560+(i%3)*40,280+Math.floor(i/3)*40));
  g.spawn('mainTank','blue',760,270);g.spawn('mainTank','blue',760,330);
  g.selectById(group[0].id);for(const t of group.slice(1))g.selectById(t.id,true);
  g.command(900,300);
  for(let i=0;i<stepsOf(90);i++)g.step();
  expect(group.filter(t=>t.targetX!==undefined).map(t=>`#${t.id} at (${t.x.toFixed(0)},${t.y.toFixed(0)})`)).toEqual([]);
 });
});

/**
 * Trip time. An arrival test only says a unit gets there; a turn cap that is too loose or missing still gets there, just slowly,
 * by a wide loop, or (a tracked unit with no cap) not at all. Each unit starts facing east at full speed with its first waypoint
 * 12 units abeam (south), then follows 32-unit hops (the spacing findPath gives): three south, one 90 degree corner, three east.
 * Bounds are the measured time plus 0.7 s (4%) for the tracked kinds and 0.1 s (0.7%) for the wheeled scout, whose speed
 * factor already limits it so the cap moves its time by only 1-2%.
 *   seconds          measured  cap twice as loose  cap removed
 *   mainTank         17.7      19.3                never arrives
 *   harvester        17.2      19.75               never arrives
 *   scout            13.6      13.85               13.75
 */
describe('trip time along a path with a corner',()=>{
 const hops=(n:number,from:Point,dx:number,dy:number)=>Array.from({length:n},(_,i)=>({x:from.x+dx*32*(i+1),y:from.y+dy*32*(i+1)}));
 const trip=(kind:Kind)=>{
  const o={x:560,y:100},first={x:o.x,y:o.y+12},south=hops(3,first,0,1),path=[first,...south,...hops(3,south[2],1,0)];
  return drive(arena(),kind,o,0,catalog[kind].speed,path,stepsOf(120))*SIM_STEP_MS/1000;
 };
 it.each<[Kind,number,number]>([['mainTank',17.7,18.4],['harvester',17.2,17.9],['scout',13.6,13.7]])('%s finishes the path in about %s s (bound %s s)',(kind,_measured,bound)=>{
  const seconds=trip(kind);
  expect(seconds,`${kind} arrived`).toBeGreaterThan(0);
  expect(seconds).toBeLessThanOrEqual(bound);
 });
});

describe('harvester cargo',()=>{
 /** A harvester standing in the first ore field with the given load. */
 const atField=(cargo:number)=>{const g=arena(),f=g.oreFields[0],h=g.spawn('harvester','blue',f.x,f.y);h.cargo=cargo;h.oreFieldId=f.id;return {g,h};};

 it('a harvester carrying 99.99999999998 counts as full: it returns and is credited on its next cycle',()=>{
  const g=arena(),h=g.spawn('harvester','blue',340,400),start=g.credits;
  h.cargo=99.99999999998225;
  g.step();
  expect(h.cargo,'delivered').toBe(0);
  expect(g.credits-start,'credited').toBe(200);
 });

 it('a load of 99.9 is not full: the harvester keeps mining and is not sent to the refinery',()=>{
  const {g,h}=atField(99.9);
  g.step();
  expect(h.returningOre,'sent to refinery').toBeFalsy();
  expect(h.cargo,'kept mining').toBeGreaterThan(99.9);
 });

 it('a load of 100 - 1e-9 is full: no more mining, the harvester heads for the refinery',()=>{
  const {g,h}=atField(100-1e-9);
  g.step();
  expect(h.returningOre,'sent to refinery').toBe(true);
  expect(h.cargo,'did not mine').toBe(100-1e-9);
 });

 it('mining from empty fills a harvester in about 113 steps (measured 113; 100 / 0.9 per step) and never overfills it',()=>{
  const {g,h}=atField(0);
  let steps=0;
  while(!h.returningOre&&steps<400){g.step();steps++;expect(h.cargo).toBeLessThanOrEqual(HARVESTER_CAPACITY);}
  expect(steps,'steps to full').toBeGreaterThanOrEqual(112);
  expect(steps,'steps to full').toBeLessThanOrEqual(114);
 });
});
