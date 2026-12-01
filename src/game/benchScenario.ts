import {GameEngine,catalog} from './engine';
import type {Actor,Kind} from './engine';

/** Fixed seed: the benchmark scenario is reproducible run to run. */
export const BENCH_SEED=1;
/** Repeating kind mix for each army: infantry and vehicles, long and short range, one medic in eight. */
const MIX:Kind[]=['rifle','rifle','rocket','lightTank','mainTank','grenadier','sniper','medic'];
const SPACING=16;
const BLUE_FRONT=580,RED_FRONT=660,TOP=450;

interface Slot{kind:Kind;team:'blue'|'red';x:number;y:number;actor:Actor}
export interface Scenario{engine:GameEngine;slots:Slot[]}

/**
 * Two armies of `perTeam` mobile units facing each other in compact blocks 80 px apart, which is inside the
 * range of most kinds, so target acquisition, projectiles and pathing all run. Both command HQs stay.
 */
export function buildScenario(perTeam:number):Scenario{
 const engine=new GameEngine({seed:BENCH_SEED});
 engine.actors=engine.actors.filter(a=>a.kind==='command');
 const rows=Math.ceil(Math.sqrt(perTeam)*1.2),slots:Slot[]=[];
 for(const team of ['blue','red'] as const){
  for(let i=0;i<perTeam;i++){
   const col=Math.floor(i/rows),row=i%rows,kind=MIX[i%MIX.length];
   const x=team==='blue'?BLUE_FRONT-col*SPACING:RED_FRONT+col*SPACING,y=TOP+(row-rows/2)*SPACING;
   slots.push({kind,team,x,y,actor:engine.spawn(kind,team,x,y)});
  }
 }
 return {engine,slots};
}

/**
 * Untimed upkeep between steps: respawn each dead unit at its own slot and restore both HQs, so the actor count
 * stays at the target and the battle never ends. Returns the number of respawns.
 */
export function replenish(s:Scenario):number{
 const alive=new Set(s.engine.actors);
 let n=0;
 for(const slot of s.slots)if(!alive.has(slot.actor)){slot.actor=s.engine.spawn(slot.kind,slot.team,slot.x,slot.y);n++;}
 for(const a of s.engine.actors)if(a.kind==='command')a.hp=a.maxHp;
 return n;
}

/** Units that are not structures: the "mobile combat actors" the sizes are named by. */
export const mobileCount=(s:Scenario)=>s.engine.actors.filter(a=>catalog[a.kind].domain!=='structure').length;
