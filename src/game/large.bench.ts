import {afterAll,bench,describe} from 'vitest';
import {SIM_STEP_MS} from './engine';
import {IRON_VALLEY,setTerrain} from './terrain';
import {LARGE_GAP,buildScenario,countPathSearches,mobileCount,replenish} from './benchScenario';
import type {Scenario} from './benchScenario';

/**
 * WP-020d: the evidence for offering the Large map. Runs the same army sizes on the Medium scenario (the one the golden hashes use) and on
 * the Large scenario (fronts 1,200 apart, so the armies march across the map and then fight), alternating the two for `PAIRS` pairs, and
 * times step() alone from the first step, so the approach and the engagement are both in the window.
 *
 * Environment: LARGE_BENCH_UNITS (comma list of total mobile units, default 50,100,200), LARGE_BENCH_PAIRS (default 3),
 * LARGE_BENCH_STEPS (default 700 = 35 simulated seconds), LARGE_BENCH_VARIANTS (default "medium,large"; "mediumSandbox" adds the Medium
 * map as a sandbox: random terrain, no HQs, no enemy AI, which is what Large also is, to separate the map size from the sandbox).
 * Run one size at a time to stay inside a command timeout: LARGE_BENCH_UNITS=100 npx vitest bench --run src/game/large.bench.ts
 */
/** The game's tsconfig has no Node types; a bench runs under Node, so read the environment through globalThis. */
const env=(name:string,fallback:string)=>(globalThis as {process?:{env:Record<string,string|undefined>}}).process?.env[name]??fallback;
const UNITS=env('LARGE_BENCH_UNITS','50,100,200').split(',').map(Number);
const PAIRS=Number(env('LARGE_BENCH_PAIRS','3'));
const STEPS=Number(env('LARGE_BENCH_STEPS','700'));
const VARIANTS=env('LARGE_BENCH_VARIANTS','medium,large').split(',');
const WARMUP_PER_TEAM=12,WARMUP_STEPS=60;

const build:Record<string,(perTeam:number)=>Scenario>={
 medium:n=>buildScenario(n),
 mediumSandbox:n=>buildScenario(n,{size:'medium'}),
 large:n=>buildScenario(n,{size:'large',gap:LARGE_GAP}),
};
const now=(self:unknown)=>(self as {bench:{now:()=>number}}).bench.now();
const rows:string[]=[];
afterAll(()=>{setTerrain(IRON_VALLEY);console.log(
 `\nGameEngine.step alone from step 1 (${STEPS} steps = ${STEPS*SIM_STEP_MS/1000} simulated s, one step is ${SIM_STEP_MS} ms), pairs alternated; ${WARMUP_STEPS} warm-up steps on Large first\n`+
 'units | variant | pair | mean ms | p95 ms | p99 ms | max ms | mean first 200 steps | static searches | dynamic searches | first respawn (step) | respawns | farthest travelled (survivors)\n'+rows.join('\n'));});

/** Runs one scenario for `steps` steps and returns one table row. */
function measure(self:unknown,variant:string,units:number,pair:number):string{
 const s=build[variant](units/2),counts=countPathSearches(s.engine),ms:number[]=[],start=s.slots.map(x=>({x:x.actor.x,y:x.actor.y}));
 let respawns=0,firstRespawn=-1;
 for(let i=0;i<STEPS;i++){
  const t0=now(self);s.engine.step();ms.push(now(self)-t0);
  const n=replenish(s);if(n&&firstRespawn<0)firstRespawn=i+1;respawns+=n;
 }
 const sorted=[...ms].sort((a,b)=>a-b),mean=(xs:number[])=>xs.reduce((a,b)=>a+b,0)/xs.length;
 const travelled=Math.max(...s.slots.map((x,i)=>x.actor.id>0?Math.hypot(x.actor.x-start[i].x,x.actor.y-start[i].y):0));
 return `${String(units).padStart(4)} (${mobileCount(s)}) | ${variant} | ${pair} | ${mean(ms).toFixed(2)} | ${sorted[Math.ceil(STEPS*.95)-1].toFixed(2)} | ${sorted[Math.ceil(STEPS*.99)-1].toFixed(2)} | ${sorted[STEPS-1].toFixed(2)} | ${mean(ms.slice(0,200)).toFixed(2)} | ${counts.static} | ${counts.dynamic} | ${firstRespawn} | ${respawns} | ${travelled.toFixed(0)}`;
}

let ran=false;
describe('WP-020d: Medium and Large, alternated',()=>{
 bench('alternating pairs',function(){
  if(ran)return; // tinybench may call the function again even with one iteration; the table is for one run
  ran=true;
  const warm=build.large(WARMUP_PER_TEAM);for(let i=0;i<WARMUP_STEPS;i++){warm.engine.step();replenish(warm);}
  for(const units of UNITS)for(let pair=1;pair<=PAIRS;pair++)for(const variant of VARIANTS)rows.push(measure(this,variant,units,pair));
 },{iterations:1,warmupIterations:0,time:0,warmupTime:0});
});
