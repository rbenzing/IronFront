import {describe,it,expect,afterEach} from 'vitest';
import {GameEngine,SIM_STEP_MS,BLOCKED_GIVE_UP_WINDOWS,catalog} from './engine';
import {formationSpeedCaps} from './formation';
import {isLogistics} from './logistics';
import type {Actor,Kind} from './engine';
import {footprint,overlaps} from './geometry';
import {IRON_VALLEY,setTerrain} from './terrain';

/**
 * Movement and collision liveness (WP-033). A mover is refused any step that would start an overlap with another unit. Two
 * units touching with less than a pivot's room used to refuse each other's steps for ever: a vehicle turns while it drives,
 * so even a slight turn swings a corner into its neighbour, and re-planning cannot help because the obstacle is not on the
 * route. Every scenario drives a real GameEngine on open grass (x 700-860, y 150-400 in the Iron Valley layout).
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
const order=(g:GameEngine,a:Actor,x:number,y:number)=>{g.selectById(a.id);g.command(x,y);};
const run=(g:GameEngine,steps:number,each?:(step:number)=>void)=>{for(let i=0;i<steps;i++){g.step();each?.(i+1);}};
const stepsOf=(seconds:number)=>Math.ceil(seconds*1000/SIM_STEP_MS);
/** Longest run of consecutive steps in which `a` holds a move order and has not moved. */
function stillWatch(a:Actor){
 let last={x:a.x,y:a.y},run=0,longest=0;
 return {longest:()=>longest,sample:()=>{
  if(a.targetX!==undefined&&Math.hypot(a.x-last.x,a.y-last.y)<1e-9){run++;longest=Math.max(longest,run);}else run=0;
  last={x:a.x,y:a.y};
 }};
}
/** The longest a refused unit can hold its order: every blocked window is at most 1.2 s + 4 x 0.12 s. */
const GIVE_UP_STEPS=Math.ceil(BLOCKED_GIVE_UP_WINDOWS*1680/SIM_STEP_MS);

describe('movement liveness',()=>{
 it('(a) two overlapping vehicles ordered apart separate within 5 s',()=>{
  for(const kind of ['mainTank','lightTank','apc'] as Kind[]){
   const g=arena(),a=g.spawn(kind,'blue',740,350),b=g.spawn(kind,'blue',748,350);
   expect(overlaps(a,b),`${kind} spawn overlaps`).toBe(true);
   order(g,a,640,350);order(g,b,860,350);
   let separatedAt=0;
   run(g,stepsOf(5),step=>{if(!separatedAt&&!overlaps(a,b))separatedAt=step;});
   expect(separatedAt,`${kind} separated`).toBeGreaterThan(0);
   expect(a.x).toBeLessThan(b.x);
  }
 });

 it('(b) two overlapping vehicles ordered through each other both arrive within 15 s',()=>{
  const g=arena(),a=g.spawn('mainTank','blue',740,350),b=g.spawn('mainTank','blue',752,350);b.angle=Math.PI;
  expect(overlaps(a,b)).toBe(true);
  order(g,a,840,350);order(g,b,660,350);
  run(g,stepsOf(15));
  expect([a.targetX,b.targetX],'orders finished').toEqual([undefined,undefined]);
  expect(a.x).toBeGreaterThan(820);expect(b.x).toBeLessThan(680);
 });

 it('(b) two vehicles touching nose to nose and ordered through each other never hold an order while standing still',()=>{
  const g=arena(),len=footprint('mainTank').length;
  const a=g.spawn('mainTank','blue',720,350),b=g.spawn('mainTank','blue',720+len+.2,350);b.angle=Math.PI;
  expect(overlaps(a,b),'touching, not overlapping').toBe(false);
  order(g,a,860,350);order(g,b,680,350);
  const wa=stillWatch(a),wb=stillWatch(b);
  run(g,stepsOf(60),()=>{wa.sample();wb.sample();});
  expect(Math.max(wa.longest(),wb.longest()),'longest stationary stretch with an order, steps').toBeLessThan(GIVE_UP_STEPS);
  expect([a.targetX,b.targetX],'each arrived or dropped its order').toEqual([undefined,undefined]);
 });

 /** The reported jam: harvesters at ore field 3 (430,570) with the refinery at (300,365); the two start in the reported near-touching pose. */
 function harvesterJam(){
  const g=arena(),first=g.spawn('harvester','blue',420.2,537.3);first.angle=6.205;first.cargo=100;
  const second=g.spawn('harvester','blue',416,519);second.angle=1.413;
  return {g,first,second};
 }

 it('(c) two harvesters jammed against each other near the ore field keep delivering',()=>{
  const {g}=harvesterJam(),start=g.credits,delivered:number[]=[];
  let last=start;
  run(g,4000,step=>{if(g.credits>last)delivered.push(step);last=g.credits;});
  expect(g.credits-start,'credits earned in 200 s').toBeGreaterThanOrEqual(1600);
  expect(delivered.length,'deliveries').toBeGreaterThanOrEqual(8);
  const gaps=delivered.map((s,i)=>s-(delivered[i-1]??0));
  expect(Math.max(...gaps),'longest gap between deliveries, steps').toBeLessThan(stepsOf(60));
 });

 it('(d) a vehicle never passes through an idle unit, nor into a structure',()=>{
  const g=arena(),mover=g.spawn('lightTank','blue',700,350),idle=g.spawn('mainTank','blue',780,350);
  order(g,mover,860,350);
  let nearest=Infinity,overlapped=0;
  run(g,stepsOf(40),()=>{nearest=Math.min(nearest,Math.hypot(mover.x-idle.x,mover.y-idle.y));if(overlaps(mover,idle))overlapped++;});
  expect(overlapped,'steps overlapping the idle tank').toBe(0);
  expect(mover.targetX,'arrived or gave up').toBeUndefined();
  expect(mover.x,'got past the idle tank').toBeGreaterThan(idle.x);
  // Same for a structure: the exclusion circle of a power plant is 34 units.
  const g2=arena(),m2=g2.spawn('lightTank','blue',700,250);g2.spawn('power','blue',780,250);
  order(g2,m2,860,250);
  let closest=Infinity;
  run(g2,stepsOf(40),()=>{closest=Math.min(closest,Math.hypot(m2.x-780,m2.y-250));});
  expect(closest,'closest approach to the power plant').toBeGreaterThanOrEqual(34);
  expect(m2.x).toBeGreaterThan(780);
 });

 it('(d) an order ending exactly on an idle unit stops beside it, never inside it',()=>{
  const g=arena(),mover=g.spawn('mainTank','blue',700,350),idle=g.spawn('mainTank','blue',780,350);
  order(g,mover,780,350);
  let overlapped=0;
  run(g,stepsOf(40),()=>{if(overlaps(mover,idle))overlapped++;});
  expect(overlapped).toBe(0);
  expect(mover.targetX).toBeUndefined();
 });

 it('(e) the same scenario twice gives the identical save, and a save restored mid-jam continues identically',()=>{
  const once=()=>{const {g}=harvesterJam();run(g,1500);return g;};
  const a=once(),b=once();
  expect(a.serialize()).toBe(b.serialize());
  // Save while a unit is in recovery (blockedMs past its window): the continuation only matches if blockedMs is saved and restored.
  const c=harvesterJam().g,window=(a:Actor)=>1200+(a.id%5)*120,recovering=()=>c.actors.some(a=>(a.blockedMs??0)>=window(a));
  for(let i=0;i<3000&&!recovering();i++)c.step();
  expect(recovering(),'a unit in recovery to save').toBe(true);
  const saved=c.serialize(),d=new GameEngine({seed:7});
  expect(d.restore(saved)).toBe(true);
  run(c,900);run(d,900);
  expect(d.serialize()).toBe(c.serialize());
 });

 it('(f) a unit boxed in by idle units drops its order within the give-up bound and nothing moves through anything',()=>{
  const g=arena(),boxed=g.spawn('mainTank','blue',740,350),fp=footprint('mainTank');
  const gapX=fp.length+.2,gapY=fp.width+.2;
  const walls=[g.spawn('mainTank','blue',740+gapX,350),g.spawn('mainTank','blue',740-gapX,350),g.spawn('mainTank','blue',740,350+gapY),g.spawn('mainTank','blue',740,350-gapY)];
  for(const w of walls)expect(overlaps(boxed,w),'walls touch, not overlap').toBe(false);
  order(g,boxed,860,350);
  expect(boxed.targetX,'holds an order').toBeDefined();
  let droppedAt=0;
  run(g,GIVE_UP_STEPS+40,step=>{if(!droppedAt&&boxed.targetX===undefined)droppedAt=step;for(const w of walls)expect(overlaps(boxed,w)).toBe(false);});
  expect(droppedAt,'order dropped').toBeGreaterThan(0);
  expect(droppedAt).toBeLessThanOrEqual(GIVE_UP_STEPS);
  expect([boxed.x,boxed.y]).toEqual([740,350]);
 });
 it('(h) a unit creeping on the spot, enclosed by idle units and a structure, still drops its order within 30 s',()=>{
  // The pose that kept a grenadier "alive" for over a minute in the long battle: the next waypoint is occupied by an idle rifle.
  const g=arena();
  g.spawn('factory','blue',430,370);
  for(const [x,y] of [[512,384],[480,416],[480,352]])g.spawn('rifle','blue',x,y);
  const grenadier=g.spawn('grenadier','blue',479.6,375);grenadier.angle=4.73;
  order(g,grenadier,480,256);
  expect(grenadier.targetX,'holds an order').toBeDefined();
  let droppedAt=0;
  run(g,stepsOf(30),step=>{if(!droppedAt&&grenadier.targetX===undefined)droppedAt=step;});
  expect(droppedAt,'order dropped').toBeGreaterThan(0);
  expect(Math.hypot(grenadier.x-479.6,grenadier.y-375),'stayed in its pocket').toBeLessThan(6);
 });
 it('(i) back-off also leaves a structure: a leg that clips a power plant exclusion circle still arrives',()=>{
  for(const kind of ['mainTank','lightTank','rifle'] as Kind[]){
   for(const plantY of [286.5,288]){
    const g=arena(),unit=g.spawn(kind,'blue',704,256);g.spawn('power','blue',784,plantY);
    order(g,unit,864,256);
    let closest=Infinity;
    run(g,stepsOf(30),()=>{closest=Math.min(closest,Math.hypot(unit.x-784,unit.y-plantY));});
    expect(unit.targetX,`${kind} at plant y ${plantY}: order finished`).toBeUndefined();
    expect(unit.x,`${kind} at plant y ${plantY}: arrived`).toBeGreaterThan(850);
    expect(closest,`${kind} closest approach`).toBeGreaterThanOrEqual(34);
   }
  }
 });

 it('(j) reaching the final waypoint ends the order and its blocked time',()=>{
  const g=arena(),tank=g.spawn('mainTank','blue',740,350);
  order(g,tank,756,350);
  tank.blockedMs=3000;
  expect(tank.targetX).toBeDefined();
  run(g,stepsOf(5));
  expect(tank.targetX,'arrived').toBeUndefined();
  expect(tank.blockedMs).toBe(0);
 });

 it('(k) blocked time does not carry into the next order: a harvester delivering or mining, and loading',()=>{
  // A full harvester next to the refinery (300,365) starts a return order with stale blocked time.
  const g=arena(),h=g.spawn('harvester','blue',340,400);h.cargo=100;h.blockedMs=3000;
  g.step();
  expect(h.blockedMs,'new return order starts clean').toBe(0);
  // Mining: at the ore field the order ends each step.
  const m=arena(),field=m.oreFields[2],miner=m.spawn('harvester','blue',field.x+10,field.y);miner.blockedMs=3000;
  m.step();
  expect(miner.targetX,'mining holds no order').toBeUndefined();
  expect(miner.blockedMs).toBe(0);
  // Loading ends an infantry order.
  const l=arena(),apc=l.spawn('apc','blue',740,350),rifle=l.spawn('rifle','blue',750,350);
  order(l,rifle,860,350);rifle.blockedMs=3000;
  l.selectById(apc.id);l.selectById(rifle.id,true);l.loadSelected();
  expect(rifle.targetX).toBeUndefined();expect(rifle.blockedMs).toBe(0);
 });

 it('(l) after a jam clears, every mobile ground and naval kind pays its blocked time back while travelling, and keeps its order',()=>{
  const kinds=(Object.keys(catalog) as Kind[]).filter(k=>['vehicle','infantry','naval'].includes(catalog[k].domain)&&catalog[k].speed>0&&k!=='harvester'&&!isLogistics(k)&&k!=='medic');
  expect(kinds.length).toBeGreaterThan(15);
  for(const kind of kinds){
   const naval=catalog[kind].domain==='naval',g=arena();
   const unit=naval?g.spawn(kind,'blue',100,800):g.spawn(kind,'blue',760,60);
   order(g,unit,naval?1100:760,naval?800:380);
   expect(unit.targetX,`${kind} has an order`).toBeDefined();
   const window=1200+(unit.id%5)*120;unit.blockedMs=window*1.5;
   let clearAt=0;
   run(g,stepsOf(20),step=>{if(!clearAt&&unit.targetX!==undefined&&unit.blockedMs===0)clearAt=step;});
   expect(clearAt,`${kind}: blockedMs back to 0 within 20 s while still holding its order`).toBeGreaterThan(0);
  }
 });

 it('(m) a blue unit that gives up says so once; red units and harvesters say nothing',()=>{
  const box=(g:GameEngine,kind:Kind,team:'blue'|'red',x:number,y:number)=>{
   const fp=footprint(kind),unit=g.spawn(kind,team,x,y);
   for(const [dx,dy] of [[fp.length+.2,0],[-fp.length-.2,0],[0,fp.width+.2],[0,-fp.width-.2]])g.spawn('mainTank',team,x+dx,y+dy);
   return unit;
  };
  const SENTINEL='SENTINEL';
  // Blue tank: exactly one message, when the order is dropped.
  const g=arena(),tank=box(g,'mainTank','blue',740,350);
  order(g,tank,860,350);g.message=SENTINEL;
  const messages:string[]=[];
  run(g,GIVE_UP_STEPS+40,()=>{if(g.message!==SENTINEL){messages.push(g.message);g.message=SENTINEL;}});
  expect(tank.targetX).toBeUndefined();
  expect(messages,'one message per give-up').toEqual([`${catalog.mainTank.label} could not reach its destination.`]);
  // Red tank in the same pocket, ordered directly (red is driven by the planner, not command()).
  const r=arena(),red=box(r,'mainTank','red',740,350);
  red.targetX=860;red.targetY=350;red.path=[{x:860,y:350}];r.message=SENTINEL;
  run(r,GIVE_UP_STEPS+40);
  expect(r.message,'red give-up is silent').toBe(SENTINEL);
  // Harvester: pocketed, it re-issues its own orders; no message.
  const h=arena(),harv=box(h,'harvester','blue',740,350);h.message=SENTINEL;
  run(h,GIVE_UP_STEPS*2+40,()=>{expect(h.message).toBe(SENTINEL);});
  expect(harv.hp).toBeGreaterThan(0);
 });

 it('(n) formation pacing: a peer of a member in recovery slows to 65 %, the blocked member and a free group do not',()=>{
  const m=(id:number,blockedMs:number)=>({id,formationId:1,speed:40,blockedMs});
  const caps=formationSpeedCaps([m(1,5000),m(2,0),m(3,0)]);
  expect(caps.get(1),'blocked member runs at pace').toBe(40);
  expect(caps.get(2),'peer slows').toBe(40*.65);
  expect(formationSpeedCaps([m(1,0),m(2,0)]).get(2),'no congestion').toBe(40);
  // In the engine: while one member is in recovery the other's speed stays capped, afterwards it is not.
  const g=arena(),a=g.spawn('mainTank','blue',700,300),b=g.spawn('mainTank','blue',700,340);
  g.selectById(a.id);g.selectById(b.id,true);g.command(860,320);
  expect(a.formationId,'ordered as a formation').toBeDefined();
  a.blockedMs=5000;
  const cap=catalog.mainTank.speed*.65;
  let fastestWhileSlowed=0,fastestAfter=0;
  run(g,stepsOf(8),()=>{
   if((a.blockedMs??0)>300)fastestWhileSlowed=Math.max(fastestWhileSlowed,b.velocity??0);else fastestAfter=Math.max(fastestAfter,b.velocity??0);
  });
  expect(fastestWhileSlowed,'peer capped while a member is blocked').toBeLessThanOrEqual(cap+1e-6);
  expect(fastestAfter,'peer released afterwards').toBeGreaterThan(cap+1);
 });
});
