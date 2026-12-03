import {afterAll,bench,describe} from 'vitest';
import {SIM_STEP_MS} from './engine';
import {IRON_VALLEY,setTerrain} from './terrain';
import {buildScenario,countPathSearches,replenish} from './benchScenario';

/**
 * WP-034: the head-on jam. Two armies start 80 apart on a sandbox map and are each ordered to the other's formation, so the blocks must
 * pass through each other: units refuse steps and re-plan around one another (dynamic searches). step() alone is timed from step 1.
 * Environment: JAM_BENCH_UNITS (comma list of total mobile units, default 50,100,200), JAM_BENCH_SIZE (medium or large, default large),
 * JAM_BENCH_STEPS (default 400). Run: JAM_BENCH_UNITS=100 npx vitest bench --run src/game/jam.bench.ts
 */
const env=(name:string,fallback:string)=>(globalThis as {process?:{env:Record<string,string|undefined>}}).process?.env[name]??fallback;
const UNITS=env('JAM_BENCH_UNITS','50,100,200').split(',').map(Number),SIZE=env('JAM_BENCH_SIZE','large')==='medium'?'medium':'large',STEPS=Number(env('JAM_BENCH_STEPS','400'));
const now=(self:unknown)=>(self as {bench:{now:()=>number}}).bench.now();
const rows:string[]=[];
afterAll(()=>{setTerrain(IRON_VALLEY);console.log(`\nHead-on jam on ${SIZE}, step() alone, ${STEPS} steps (one step is ${SIM_STEP_MS} ms)\nunits | mean ms | p95 ms | max ms | static searches | dynamic searches\n${rows.join('\n')}`);});

let ran=false;
describe('WP-034: head-on jam',()=>{
 bench('jam',function(){
  if(ran)return;
  ran=true;
  for(const units of UNITS){
   const s=buildScenario(units/2,{size:SIZE,jam:true}),counts=countPathSearches(s.engine),ms:number[]=[];
   for(let i=0;i<STEPS;i++){const t0=now(this);s.engine.step();ms.push(now(this)-t0);replenish(s);}
   const sorted=[...ms].sort((a,b)=>a-b);
   rows.push(`${String(units).padStart(4)} | ${(ms.reduce((a,b)=>a+b,0)/STEPS).toFixed(2)} | ${sorted[Math.ceil(STEPS*.95)-1].toFixed(2)} | ${sorted[STEPS-1].toFixed(2)} | ${counts.static} | ${counts.dynamic}`);
  }
 },{iterations:1,warmupIterations:0,time:0,warmupTime:0});
});
