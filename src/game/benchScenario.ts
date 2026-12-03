import {GameEngine,catalog} from './engine';
import type {Actor,Kind} from './engine';
import {setTerrain} from './terrain';
import type {MapSize} from './world';

/** Fixed seed: the benchmark scenario is reproducible run to run. */
export const BENCH_SEED=1;
/** Repeating kind mix for each army: infantry and vehicles, long and short range, one medic in eight. */
const MIX:Kind[]=['rifle','rifle','rocket','lightTank','mainTank','grenadier','sniper','medic'];
const SPACING=16;
/** Distance between the two fronts at the Medium scenario's start; also where the armies stand when they meet. */
export const MEET_GAP=80;
/** Large scenario: the fronts start this far apart, which crosses most of a 2,480-wide map and so most of its 78-column pathing grid. */
export const LARGE_GAP=1200;

interface Slot{kind:Kind;team:'blue'|'red';x:number;y:number;actor:Actor;/** Where the unit marches on spawn; absent when it starts where it fights. */goal?:{x:number;y:number}}
export interface Scenario{engine:GameEngine;slots:Slot[]}
export interface ScenarioOptions{
 /** A map size builds a sandbox of that size (random terrain from BENCH_SEED, no HQs, no enemy AI). Omitted: Iron Valley, as before. */
 size?:MapSize;
 /** Distance between the fronts at the start (default MEET_GAP). Wider than MEET_GAP, every unit is ordered to march to the MEET_GAP formation, so pathfinding runs. */
 gap?:number;
 /** Each army is ordered to the other's formation, so the two blocks must pass through each other: units jam head-on and re-plan around one another. */
 jam?:boolean;
}
type Orderable={orderMove(a:Actor,x:number,y:number):void};

/**
 * Two armies of `perTeam` mobile units in compact blocks centred on the map. At the default gap the blocks are 80 px apart, which is
 * inside the range of most kinds, so target acquisition, projectiles and pathing all run; both command HQs stay (campaign map only).
 * With a wider `gap` the armies start apart and march (A*) to that same formation; a respawned unit marches again (see replenish).
 */
export function buildScenario(perTeam:number,options:ScenarioOptions={}):Scenario{
 const {size,gap=MEET_GAP,jam=false}=options;
 const engine=size===undefined?new GameEngine({seed:BENCH_SEED}):new GameEngine({seed:BENCH_SEED,sandboxSeed:BENCH_SEED,size});
 // The terrain functions read a module-level layout, which the app sets when a game starts (App.startGame): do the same, so one scenario is
 // live at a time and the caller restores IRON_VALLEY afterwards.
 setTerrain(engine.terrain);
 engine.actors=engine.actors.filter(a=>a.kind==='command');
 const centreX=engine.terrain.width/2,top=engine.terrain.height/2;
 const rows=Math.ceil(Math.sqrt(perTeam)*1.2),slots:Slot[]=[];
 for(const team of ['blue','red'] as const){
  const sign=team==='blue'?-1:1;
  for(let i=0;i<perTeam;i++){
   const col=Math.floor(i/rows),row=i%rows,kind=MIX[i%MIX.length];
   const y=top+(row-rows/2)*SPACING,goalX=centreX+sign*(MEET_GAP/2+col*SPACING),x=goalX+sign*(gap-MEET_GAP)/2;
   const slot:Slot={kind,team,x,y,actor:engine.spawn(kind,team,x,y)};
   if(jam){slot.goal={x:2*centreX-goalX,y};march(engine,slot);}
   else if(gap!==MEET_GAP){slot.goal={x:goalX,y};march(engine,slot);}
   slots.push(slot);
  }
 }
 return {engine,slots};
}

/** Orders a slot's unit to its goal through the engine's own planner (orderMove is private, and the red side has no public order). */
const march=(engine:GameEngine,slot:Slot)=>(engine as unknown as Orderable).orderMove(slot.actor,slot.goal!.x,slot.goal!.y);

/**
 * Untimed upkeep between steps: respawn each dead unit at its own slot and restore both HQs, so the actor count
 * stays at the target and the battle never ends. A unit with a march goal is ordered to it again. Returns the number of respawns.
 */
export function replenish(s:Scenario):number{
 const alive=new Set(s.engine.actors);
 let n=0;
 for(const slot of s.slots)if(!alive.has(slot.actor)){slot.actor=s.engine.spawn(slot.kind,slot.team,slot.x,slot.y);if(slot.goal)march(s.engine,slot);n++;}
 for(const a of s.engine.actors)if(a.kind==='command')a.hp=a.maxHp;
 return n;
}

/** Units that are not structures: the "mobile combat actors" the sizes are named by. */
export const mobileCount=(s:Scenario)=>s.engine.actors.filter(a=>catalog[a.kind].domain!=='structure').length;

/**
 * Counts the engine's path searches without touching production code: wraps its private findPath on this instance.
 * `static` are planned orders (a move command); `dynamic` are the blocked-unit re-plans that avoid other units.
 */
export function countPathSearches(engine:GameEngine):{static:number;dynamic:number}{
 const counts={static:0,dynamic:0},host=engine as unknown as {findPath:(...args:unknown[])=>unknown},original=host.findPath;
 host.findPath=function(this:unknown,...args:unknown[]){if(args[3])counts.dynamic++;else counts.static++;return original.apply(this,args);};
 return counts;
}
