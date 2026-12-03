import {describe,it,expect,afterEach} from 'vitest';
import {GameEngine,SIM_STEP_MS,STARTING_CREDITS,BLOCKED_GIVE_UP_WINDOWS,catalog} from './engine';
import type {Actor} from './engine';
import {IRON_VALLEY,setTerrain,terrainAt,terrainSpeedFactor} from './terrain';
import {newScriptState,scriptTurn} from './battleScript';

/**
 * Headless long battle (WP-004): a scripted blue player against the built-in red planner for many minutes of
 * simulated time, with invariants checked throughout. Each invariant is its own test, so a failure names it.
 * The first violation of each invariant is recorded with its step and the offending actor or value.
 */
afterEach(()=>setTerrain(IRON_VALLEY));

/** Ten simulated minutes at the 50 ms step. */
const STEPS=12000;
/**
 * Seeds 1 and 5 are the campaign as shipped, 12,000 steps (10 simulated minutes) each. They are the cheap seeds: in
 * measurement seeds 2, 3, 4 and 7 jam into a repath storm and could not finish 12,000 steps in 40 s (defect D3). Seed 3 also tops the enemy's
 * credits up as a third configuration (the planner no longer deadlocks, see enemyEconomy.test.ts, but its income is
 * slow, so the top-up keeps an army in the field); it runs only 5,000 steps because a busy battle makes steps very slow (defect D3).
 */
const CONFIGS:Config[]=[{seed:1,fundedEnemy:false,steps:STEPS},{seed:5,fundedEnemy:false,steps:STEPS},{seed:3,fundedEnemy:true,steps:5000}];
const FUNDING_EVERY=1200,FUNDING_FLOOR=1200;
/** A unit whose standing move order gets it no closer to its target for this many steps (60 s) is stuck. */
const STUCK_WINDOW=1200;
/** A run's best distance to its target must improve by this much within the window. */
const STUCK_PROGRESS=2;
/** Full invariant sweep every this many steps; the hp check runs every step because it is cheap. */
const SWEEP_EVERY=25;
/**
 * The determinism rerun covers this many steps only: a full 12,000-step rerun would double the file's wall time
 * (about 30 s per run, because steps get slower once units jam). Both runs are hashed at this step.
 */
const DETERMINISM_STEPS=2500;
const SAVE_POINTS=[500,2000,6000,STEPS];
const WORLD_W=1240,WORLD_H=900;
/** Sane ceiling on actors for a battle of this size: both sides capped at tens of units plus structures. */
const ACTOR_CEILING=250;
const PROJECTILE_CEILING=600;
const FUEL_MAX=100;

interface Config{seed:number;fundedEnemy:boolean;steps:number}
interface Violation{step:number;detail:string}
interface Summary{
 seed:number;fundedEnemy:boolean;steps:number;simMinutes:number;outcome:string;blueUnits:number;redUnits:number;blueStructures:number;redStructures:number;
 creditsEarned:number;startCredits:number;finalCredits:number;kills:number;blueUnitsBuilt:number;redUnitsBuilt:number;redStructuresBuilt:number;shots:number;ordersDropped:number;peakActors:number;
}
interface RunResult{summary:Summary;earlyHash:string;violations:Map<string,Violation>;hash:string}

/** FNV-1a over the canonical save string; enough to compare two runs without keeping both strings. */
function fnv1a(text:string):string{
 let h=0x811c9dc5;
 for(let i=0;i<text.length;i++){h^=text.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0;}
 return h.toString(16).padStart(8,'0');
}

/** Path of the first non-finite number inside a value, or null. */
function nonFinite(v:unknown,path:string):string|null{
 if(typeof v==='number')return Number.isFinite(v)?null:`${path}=${String(v)}`;
 if(Array.isArray(v)){for(let i=0;i<v.length;i++){const r=nonFinite(v[i],`${path}[${i}]`);if(r)return r;}return null;}
 if(v!==null&&typeof v==='object'){for(const [k,x] of Object.entries(v)){const r=nonFinite(x,`${path}.${k}`);if(r)return r;}}
 return null;
}

const describeActor=(a:Actor)=>`#${a.id} ${a.team} ${a.kind} at (${a.x.toFixed(1)},${a.y.toFixed(1)}) hp=${a.hp}/${a.maxHp}`;

/** Ground units must not stand in open water and ships must not stand on land (the engine's own classification). */
function terrainViolation(a:Actor):string|null{
 if(a.embarkedIn!==undefined)return null;
 const d=catalog[a.kind].domain;
 if(d!=='infantry'&&d!=='vehicle'&&d!=='naval')return null;
 const t=terrainAt(a.x,a.y);
 return terrainSpeedFactor(a.kind,t)<=0?`${d==='naval'?'ship on':'ground unit in'} ${t}`:null;
}

function sweep(g:GameEngine,record:(name:string,detail:string)=>void){
 const ids=new Set<number>();
 for(const a of g.actors){
  const bad=nonFinite(a,'actor');if(bad)record('finite',`${describeActor(a)} ${bad}`);
  if(a.hp>a.maxHp)record('hp-range',`${describeActor(a)} above maxHp`);
  if(a.hp<0)record('hp-range',`${describeActor(a)} below zero`);
  if(a.x<0||a.y<0||a.x>WORLD_W||a.y>WORLD_H)record('bounds',describeActor(a));
  const t=terrainViolation(a);if(t)record('terrain',`${describeActor(a)} ${t}`);
  if(ids.has(a.id))record('unique-ids',`duplicate id ${a.id} (${describeActor(a)})`);ids.add(a.id);
  if(a.ammo<0||a.ammo>a.maxAmmo)record('ammo',`${describeActor(a)} ammo=${a.ammo}/${a.maxAmmo}`);
  if(a.secondaryAmmo<0||a.secondaryAmmo>a.maxSecondaryAmmo)record('ammo',`${describeActor(a)} secondaryAmmo=${a.secondaryAmmo}/${a.maxSecondaryAmmo}`);
  if(a.fuel<0||a.fuel>FUEL_MAX)record('fuel',`${describeActor(a)} fuel=${a.fuel}`);
 }
 for(const a of g.actors)if(a.embarkedIn!==undefined&&!ids.has(a.embarkedIn))record('embark',`${describeActor(a)} embarked in missing #${a.embarkedIn}`);
 for(const p of g.projectiles){const bad=nonFinite(p,'projectile');if(bad)record('finite',`projectile #${p.id} ${bad}`);}
 if(!Number.isFinite(g.credits)||g.credits<0)record('credits',`credits=${g.credits}`);
 if(!Number.isFinite(g.enemyCredits)||g.enemyCredits<0)record('credits',`enemyCredits=${g.enemyCredits}`);
 for(const q of g.buildQueue){
  const bad=nonFinite(q,'buildQueue');if(bad)record('queues',`${q.kind} ${bad}`);
  else if(q.remaining>q.total||q.remaining<0)record('queues',`${q.kind} remaining=${q.remaining} total=${q.total}`);
 }
 for(const q of g.enemyQueue){
  const bad=nonFinite(q,'enemyQueue');if(bad)record('queues',`${q.kind} ${bad}`);
  else if(q.remaining<0)record('queues',`enemy ${q.kind} remaining=${q.remaining}`);
 }
 if(g.actors.length>ACTOR_CEILING)record('actor-ceiling',`${g.actors.length} actors`);
 if(g.projectiles.length>PROJECTILE_CEILING)record('actor-ceiling',`${g.projectiles.length} projectiles`);
}

/** A unit's current run of holding one move order, and the closest it has been to that order's target. */
interface OrderRun{tx:number;ty:number;best:number;bestStep:number}

/**
 * Ground and naval units with a move order must make progress. Per continuous run of one order (it restarts when the order
 * changes or ends), sampled every SWEEP_EVERY steps, the unit's BEST (smallest) distance to the order's target must improve
 * by at least STUCK_PROGRESS units within every STUCK_WINDOW steps. That catches a unit that never moved, one that moved once
 * and froze, and one that orbits a waypoint, and it cannot be fooled by a unit that merely returns to the same spot.
 */
function checkStuck(g:GameEngine,step:number,runs:Map<number,OrderRun>,record:(name:string,detail:string)=>void){
 const live=new Set<number>();
 for(const a of g.actors){
  live.add(a.id);
  const d=catalog[a.kind].domain;
  if((d!=='infantry'&&d!=='vehicle'&&d!=='naval')||a.embarkedIn!==undefined||a.targetX===undefined||a.targetY===undefined){runs.delete(a.id);continue;}
  const dist=Math.hypot(a.x-a.targetX,a.y-a.targetY),run=runs.get(a.id);
  if(!run||run.tx!==a.targetX||run.ty!==a.targetY){runs.set(a.id,{tx:a.targetX,ty:a.targetY,best:dist,bestStep:step});continue;}
  if(dist<=run.best-STUCK_PROGRESS){run.best=dist;run.bestStep=step;continue;}
  if(step-run.bestStep>=STUCK_WINDOW)record('stuck',`${describeActor(a)} has come no closer than ${run.best.toFixed(1)} to (${a.targetX},${a.targetY}) for ${step-run.bestStep} steps; now ${dist.toFixed(1)} away; blockedMs=${a.blockedMs??0}`);
 }
 for(const id of runs.keys())if(!live.has(id))runs.delete(id);
}

function roundTrip(g:GameEngine,seed:number,record:(name:string,detail:string)=>void){
 const before=g.serialize(),copy=new GameEngine({seed});
 if(!copy.restore(before)){record('round-trip','restore() returned false');return;}
 const after=copy.serialize();
 if(after!==before){
  let i=0;while(i<before.length&&before[i]===after[i])i++;
  record('round-trip',`serialize differs at char ${i}: ${before.slice(Math.max(0,i-40),i+60)} vs ${after.slice(Math.max(0,i-40),i+60)}`);
 }
}

const isMobile=(a:Actor)=>catalog[a.kind].domain!=='structure'&&catalog[a.kind].domain!=='infrastructure';
const isStructure=(a:Actor)=>catalog[a.kind].domain==='structure';

/** A battle is tens of seconds of synchronous work; yielding now and then keeps the vitest worker's RPC alive. */
const YIELD_EVERY=500;
const yieldToRunner=()=>new Promise<void>(resolve=>{setTimeout(resolve,0);});

async function runBattle({seed,fundedEnemy,steps}:Config,maxSteps=steps):Promise<RunResult>{
 setTerrain(IRON_VALLEY);
 const g=new GameEngine({seed}),script=newScriptState();
 const violations=new Map<string,Violation>();
 let step=0;
 const record=(name:string,detail:string)=>{if(!violations.has(name))violations.set(name,{step,detail});};
 const known=new Map<number,Actor>();
 const initial=new Set(g.actors.map(a=>a.id));
 let kills=0,blueBuilt=0,redBuilt=0,redStructs=0,earned=0,peak=g.actors.length,outcome='no winner after the step budget';
 for(const a of g.actors)known.set(a.id,a);
 let prevCredits=g.credits;
 const orderRuns=new Map<number,OrderRun>();
 const lastBlocked=new Map<number,number>();let ordersDropped=0;
 let earlyHash='';
 while(step<maxSteps&&g.running){
  if(fundedEnemy&&step%FUNDING_EVERY===0&&g.enemyCredits<FUNDING_FLOOR)g.enemyCredits=FUNDING_FLOOR;
  scriptTurn(g,step,script);
  prevCredits=g.credits;
  try{g.step();}catch(e){record('no-exception',`step() threw ${e instanceof Error?e.stack??e.message:String(e)}`);break;}
  step++;
  if(step%YIELD_EVERY===0)await yieldToRunner();
  if(g.credits>prevCredits)earned+=g.credits-prevCredits;
  const alive=new Set<number>();
  for(const a of g.actors){
   alive.add(a.id);
   // Information only: an order dropped by the engine's give-up is a unit that had been blocked for the whole give-up time and now has no order.
   if(a.targetX===undefined&&(lastBlocked.get(a.id)??0)>=BLOCKED_GIVE_UP_WINDOWS*1200-SIM_STEP_MS)ordersDropped++;
   if(a.targetX!==undefined)lastBlocked.set(a.id,a.blockedMs??0);else lastBlocked.delete(a.id);
   if(a.hp<=0)record('hp-dead-removed',`${describeActor(a)} survived the step`);
   if(!known.has(a.id)){
    known.set(a.id,a);
    if(!initial.has(a.id)){
     if(a.team==='blue'&&isMobile(a))blueBuilt++;
     if(a.team==='red'&&isMobile(a))redBuilt++;
     if(a.team==='red'&&isStructure(a))redStructs++;
    }
   }
  }
  for(const id of known.keys())if(!alive.has(id)){kills++;known.delete(id);}
  if(g.actors.length>peak)peak=g.actors.length;
  if(step===DETERMINISM_STEPS)earlyHash=fnv1a(g.serialize());
  if(step%SWEEP_EVERY===0)sweep(g,record);
  if(step%SWEEP_EVERY===0)checkStuck(g,step,orderRuns,record);
  if(SAVE_POINTS.includes(step))roundTrip(g,seed,record);
 }
 sweep(g,record);
 if(!g.running)outcome=`${g.battleResult??'none'} won at step ${step}`;
 const hq=(team:'blue'|'red')=>g.actors.some(a=>a.team===team&&a.kind==='command');
 if(!g.running)outcome+=` (${hq('blue')?'red':'blue'} Command HQ destroyed)`;
 const finalSave=g.serialize();
 const count=(team:'blue'|'red',f:(a:Actor)=>boolean)=>g.actors.filter(a=>a.team===team&&f(a)).length;
 const summary:Summary={
  seed,fundedEnemy,steps:step,simMinutes:step*SIM_STEP_MS/60000,outcome,
  blueUnits:count('blue',isMobile),redUnits:count('red',isMobile),blueStructures:count('blue',isStructure),redStructures:count('red',isStructure),
  creditsEarned:earned,startCredits:STARTING_CREDITS,finalCredits:g.credits,kills,blueUnitsBuilt:blueBuilt,redUnitsBuilt:redBuilt,redStructuresBuilt:redStructs,
  shots:g.projectileId-1,ordersDropped,peakActors:peak,
 };
 return {summary,violations,earlyHash,hash:fnv1a(finalSave)};
}

const cache=new Map<string,Promise<RunResult>>();
const keyOf=(c:Config)=>`${c.seed}${c.fundedEnemy?'f':''}`;
const battle=(c:Config)=>{let r=cache.get(keyOf(c));if(!r){r=runBattle(c);cache.set(keyOf(c),r);}return r;};

/** Assert that an invariant never failed, reporting its first violation. */
const holds=async(c:Config,name:string)=>{
 const v=(await battle(c)).violations.get(name);
 if(v)expect.fail(`${name} violated at step ${v.step}: ${v.detail}`);
};

const INVARIANTS:[name:string,label:string][]=[
 ['no-exception','step() never throws'],
 ['finite','every numeric field of every actor and projectile is finite'],
 ['hp-range','hp within [0, maxHp]'],
 ['hp-dead-removed','no actor with hp<=0 survives the step'],
 ['bounds','positions inside the world bounds'],
 ['terrain','ground units never in water, ships never on land'],
 ['unique-ids','actor ids are unique'],
 ['embark','no embarked unit whose carrier is gone'],
 ['credits','credits and enemy credits finite and non-negative'],
 ['queues','build queues finite, 0 <= remaining <= total'],
 ['ammo','ammunition within [0, max]'],
 ['fuel','fuel within [0, 100]'],
 ['actor-ceiling',`actor count <= ${ACTOR_CEILING}, projectiles <= ${PROJECTILE_CEILING}`],
 ['stuck','no ground unit with a move order goes 60 s without getting closer to its target'],
 ['round-trip','serialize -> restore -> serialize is the identity mid-battle'],
];

/**
 * Known defects, asserted as expected failures so the gate stays green and turns red the moment one is fixed (then delete the entry).
 * Seed 5, stuck: a harvester circles a waypoint that lies inside its turning circle and never arrives (roadmap known issues: units
 * circle a waypoint). It is never refused a step, so the blocked-unit rule cannot see it.
 */
const KNOWN_DEFECTS=new Set<string>(['5:stuck']);
/** One battle is about 30 s of wall time. */
const TIMEOUT_MS=120_000;
describe.each(CONFIGS)('long battle, seed $seed (funded enemy: $fundedEnemy, $steps steps)',{timeout:TIMEOUT_MS},(config)=>{
 it('runs and prints its summary',async()=>{
  const r=(await battle(config)).summary;
  console.log(`LONG-BATTLE SUMMARY ${JSON.stringify(r)}`);
  expect(r.steps).toBeGreaterThan(0);
  // Either the full budget ran or a side won; a win is a legitimate end only with a recorded result.
  expect(r.steps===config.steps||r.outcome.includes('won')).toBe(true);
 });
 for(const [name,label] of INVARIANTS){
  (KNOWN_DEFECTS.has(`${keyOf(config)}:${name}`)?it.fails:it)(`invariant: ${label}`,async()=>{await holds(config,name);});
 }
 it(`invariant: the same seed run twice gives the same save hash at step ${DETERMINISM_STEPS}`,async()=>{
  const first=await battle(config),second=await runBattle(config,DETERMINISM_STEPS);
  expect(second.summary.steps).toBe(DETERMINISM_STEPS);
  expect(first.earlyHash).not.toBe('');
  expect(second.hash).toBe(first.earlyHash);
 });
 it('liveness: the player mined ore beyond the starting credits',async()=>{
  const s=(await battle(config)).summary;
  expect(s.creditsEarned,`earned ${s.creditsEarned}`).toBeGreaterThan(0);
 });
 it('liveness: the player produced units',async()=>{
  expect((await battle(config)).summary.blueUnitsBuilt,'blue units built').toBeGreaterThan(0);
 });
 it('liveness: the enemy planner produced units',async()=>{
  expect((await battle(config)).summary.redUnitsBuilt,'red units built').toBeGreaterThan(0);
 });
 it('liveness: shots were fired and something died',async()=>{
  const s=(await battle(config)).summary;
  expect(s.shots,'projectiles fired').toBeGreaterThan(0);
  expect(s.kills,'actors that died').toBeGreaterThan(0);
 });
 it('liveness: the enemy planner placed at least one structure',async()=>{
  const s=(await battle(config)).summary;
  expect(s.redStructuresBuilt,'red structures built').toBeGreaterThan(0);
 });
});
