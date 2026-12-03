import {GameEngine,catalog} from './engine';
import type {Actor,Kind} from './engine';
import {setTerrain} from './terrain';
import type {MapSize} from './world';

/** Test support for the route blocker: dense, varied jams on the Medium and Large sandbox maps. Not imported by the engine. */
export type Zone='land'|'water';
const LAND:Kind[]=['rifle','grenadier','lightTank','mainTank','apc','supplyTruck','recoveryVehicle','rocket','barracks','wall','power','fighter','helicopter'];
const WATER:Kind[]=['destroyer','cruiser','patrolBoat','landingCraft','carrier','submarine','fighter','helicopter'];
/** A small deterministic generator (the simulation's own stream is not the test's to spend). */
export const lcg=(seed:number)=>{let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};};

export interface Jam{engine:GameEngine;mover:Actor;centre:{x:number;y:number}}
/**
 * `count` actors of mixed kinds, headings and states (about one in eight dead, one in eight embarked) packed into a 240-unit square, plus a
 * mover of `moverKind` at its centre heading `angle`. Terrain functions read a module-level layout, so the caller restores IRON_VALLEY.
 */
export function buildJam(count:number,size:MapSize,seed:number,zone:Zone,moverKind:Kind,angle:number):Jam{
 const engine=new GameEngine({seed:1,sandboxSeed:seed,size});setTerrain(engine.terrain);
 const rand=lcg(seed*7919+count),{coast,width}=engine.terrain,kinds=zone==='land'?LAND:WATER;
 const centre={x:width/2,y:zone==='land'?coast.shore-300:coast.water+120};
 engine.actors=[];
 for(let i=0;i<count;i++){
  const a=engine.spawn(kinds[Math.floor(rand()*kinds.length)],rand()<.5?'blue':'red',centre.x+(rand()-.5)*240,centre.y+(rand()-.5)*240);
  a.angle=rand()*Math.PI*2;
  const r=rand();if(r<.125)a.hp=0;else if(r<.25&&catalog[a.kind].domain!=='structure')a.embarkedIn=1;
 }
 const mover=engine.spawn(moverKind,'blue',centre.x,centre.y);mover.angle=angle;
 return {engine,mover,centre};
}
