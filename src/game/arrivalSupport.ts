import {GameEngine,SIM_STEP_MS,catalog} from './engine';
import type {Actor,Kind} from './engine';
import {mobilityFor} from './physics';
import {IRON_VALLEY,setTerrain} from './terrain';

/** Test support for arrival.test.ts and arrival.long.test.ts (WP-035); the engine never imports it. Every scenario drives a real GameEngine on open grass or open sea. */

/** The campaign layout with every unit and the player's other structures removed and the enemy unable to build. */
export function arena():GameEngine{
 setTerrain(IRON_VALLEY);
 const g=new GameEngine({seed:7});
 g.actors=g.actors.filter(a=>a.kind==='command'||(a.team==='blue'&&a.kind==='refinery'));
 g.enemyCredits=0;g.enemyQueue=[];
 return g;
}
export const stepsOf=(seconds:number)=>Math.ceil(seconds*1000/SIM_STEP_MS);
const fraction=(n:number,irrational:number)=>{const v=n*irrational;return v-Math.floor(v);};

const kindsOf=(domains:string[])=>(Object.keys(catalog) as Kind[]).filter(k=>domains.includes(catalog[k].domain)&&catalog[k].speed>0);
/**
 * Every mobile vehicle, ship and aircraft, and one infantry kind. The eight infantry kinds share one mobility model and all
 * passed on the pre-WP-035 engine; no mutant in the WP-035-R1 scan was caught only by an infantry kind, so one stands for them.
 */
export const MOBILE:Kind[]=[...kindsOf(['vehicle','naval','aircraft']),'rifle'];
/** Ships need the full sample (some mutants are caught by only 1-9 of 200 ship starts); the other kinds fail in the thousands of starts, or not at all, so 100 do. */
export const startsFor=(kind:Kind)=>catalog[kind].domain==='naval'?200:100;
/**
 * The seeded starts the fast suite runs, `[0, fastStarts)`; arrival.long.test.ts runs the rest, `[fastStarts, startsFor)`. The starts are a
 * low-discrepancy sequence, so each range spreads over distance, heading, bearing and speed on its own. Measured on the fast range: with the
 * heading wrap removed every kind fails 3-26 starts (rifle 3 of 50, fighter 4 of 50, ships 22-26 of 100); with the cornering cap removed
 * the twelve kinds it affects fail 11-74 starts. The range left for the long suite adds 2-21 more failures per kind for the first mutant.
 */
export const fastStarts=(kind:Kind)=>catalog[kind].domain==='naval'?100:50;
/**
 * Initial speeds as shares of top speed. A ship at full speed ordered to a point 20 units away overshoots by about 90 units (its
 * deceleration is 20 units/s^2), and the strip of open sea in the arena is only about 100 units deep: the overshoot meets the
 * shore, the move is refused and the order is re-planned onto the 32-unit grid, which is a different test. Ships start at up to half speed.
 */
const speedShares=(kind:Kind)=>catalog[kind].domain==='naval'?[0,.25,.5]:[0,.5,1];
/** How long one order to a waypoint at distance d may take: a half turn, a few lengths of travel and a margin. */
const boundSeconds=(kind:Kind,d:number)=>2*Math.PI/mobilityFor(kind).turnRate+4*d/catalog[kind].speed+4;

export type Point={x:number;y:number};
/**
 * One lone drive: the unit at `origin` facing `heading` moving at `velocity`, given `waypoints` as its path. Returns the step at
 * which it reached the last one, or 0 if it never did within `limit` steps. A harvester re-issues its own orders every step, so it is
 * given the order its cycle would give (the ore field) and the path is the one placed here. Aircraft get a single waypoint, as the
 * engine gives them.
 */
export function drive(g:GameEngine,kind:Kind,origin:Point,heading:number,velocity:number,waypoints:Point[],limit:number):number {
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

/** Runs the seeded starts `[from, to)` of one kind (waypoint 2-40 units away, any heading, bearing and speed) and returns a line for each that never arrives. */
export function scanStarts(kind:Kind,from:number,to:number):string[] {
 const failed:string[]=[],g=arena();
 for(let i=from;i<to;i++){
  // Independent low-discrepancy sequences (square roots of small integers) so distance, heading, bearing and speed are not functions of each other.
  const d=2+38*fraction(i+1,.6180339887),heading=2*Math.PI*fraction(i+1,.4142135624),bearing=2*Math.PI*fraction(i+1,.7320508076),velocity=catalog[kind].speed*speedShares(kind)[i%3];
  if(!arrivalStep(g,kind,d,heading,bearing,velocity))failed.push(`d=${d.toFixed(1)} heading=${heading.toFixed(2)} bearing=${bearing.toFixed(2)} v=${velocity}`);
 }
 return failed;
}
