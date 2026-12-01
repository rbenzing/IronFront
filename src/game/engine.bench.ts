import {afterAll,bench,describe} from 'vitest';
import {SIM_STEP_MS} from './engine';
import {IRON_VALLEY,setTerrain} from './terrain';
import {buildScenario,mobileCount,replenish} from './benchScenario';

/** Mobile units per army: totals of about 24, 50, 100 and 200 (2 HQs come on top). */
const SIZES=[12,25,50,100];
/** Measured steps per size; fewer at the large sizes so the whole run stays near two minutes. */
const STEPS:Record<number,number>={12:300,25:150,50:60,100:30};
const WARMUP=20;

const rows:string[]=[];
const report=()=>console.log(
 `\nGameEngine.step alone, steady state (${WARMUP} warmup steps, then the window); one step simulates ${SIM_STEP_MS} ms\n`+
 'mobile actors (window start/end) | steps | mean ms/step | p95 ms/step | max ms/step | mean/50ms | respawns\n'+rows.join('\n')+
 '\n(vitest\'s table above also times the upkeep between steps; this table times step() alone)');
/** The bench API's clock. vitest types `this` as Bench but tinybench calls the function with the Task, which holds the Bench. */
const now=(self:unknown)=>(self as {bench:{now:()=>number}}).bench.now();
afterAll(()=>{setTerrain(IRON_VALLEY);});

describe('GameEngine.step: one iteration = one simulated step',()=>{
 for(const perTeam of SIZES){
  // One engine per size, warmed up here: vitest's setup/teardown hooks run once per phase and would rebuild it.
  const s=buildScenario(perTeam);
  for(let i=0;i<WARMUP;i++){s.engine.step();replenish(s);}
  const steps=STEPS[perTeam],startMobile=mobileCount(s),ms:number[]=[];
  let respawns=0;
  bench(`${perTeam*2} mobile actors`,function(){
   // Only step() is timed here, with the bench API's own clock (src/game may not read wall time).
   const t0=now(this);s.engine.step();ms.push(now(this)-t0);
   // Upkeep: respawn the dead at their slots and restore both HQs, so the actor count stays at target and the battle never ends.
   respawns+=replenish(s);
   if(ms.length===steps){
    const sorted=[...ms].sort((a,b)=>a-b),mean=ms.reduce((a,b)=>a+b,0)/steps,p95=sorted[Math.ceil(steps*.95)-1];
    rows.push(`${String(perTeam*2).padStart(4)} (${startMobile}/${mobileCount(s)}) | ${steps} | ${mean.toFixed(2)} | ${p95.toFixed(2)} | ${sorted[steps-1].toFixed(2)} | ${(mean/SIM_STEP_MS).toFixed(2)} | ${respawns}`);
    if(rows.length===SIZES.length)report();
   }
  },{iterations:steps,warmupIterations:0,time:0,warmupTime:0});
 }
});
