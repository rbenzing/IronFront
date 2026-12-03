/** TEST HELPERS, not production code: seeded scenes for the plan, GL and shell tests. */
import {GameEngine,catalog,type Actor,type Kind,type OreField} from '../game/engine';
import {IRON_VALLEY} from '../game/terrain';
import type {Projectile} from '../game/combat';
export {defaultCamera} from './Camera';
import {buildFogHeights,buildTerrainVertices,type PlanParticle,type PlanScene} from './plan';

export const kinds=Object.keys(catalog) as Kind[];
export const staticTerrain=buildTerrainVertices(),staticFog=buildFogHeights(IRON_VALLEY);
export const rng=(seed:number)=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
export const BIG_VIEW={width:1280,height:1024};

export const sceneOf=(actors:readonly Actor[],extra:Partial<PlanScene>={}):PlanScene=>({actors,time:0,simulationTime:0,vision:[],shots:[],ore:[],particles:[],terrain:staticTerrain,world:IRON_VALLEY,fogHeights:staticFog,...extra});

/** The opening scene as the shell draws it: seed 1, the engine's own vision and explored memory. */
export const opening=():PlanScene=>{const e=new GameEngine({seed:1});e.revealExplored();return sceneOf(e.actors,{vision:e.visionSources,ore:e.oreFields,shots:e.projectiles,explored:(x,y)=>e.isExplored(x,y)});};

/** The first `count` roster kinds (default all) for both teams, selected so no part is dropped by level of detail. */
export const roster=(count=kinds.length):PlanScene=>{const e=new GameEngine({seed:1});let i=0;for(const k of kinds.slice(0,count))for(const t of ['blue','red'] as const){const a=e.spawn(k,t,100+(i%40)*25,100+Math.floor(i/40)*30);a.selected=true;i++;}return sceneOf(e.actors);};

const PARTICLE_KINDS=['dust','smoke','debris','fire','flash'] as const;
/**
 * A busy scene: about 50 actors (dead, damaged and healthy; selected and not, both teams; embarked; with rolled wheels so pitch is
 * not 0; cargo; paths and targets), ore, arcing shots, particles inside and outside vision, partial vision, rain on even seeds.
 */
export function richScene(seed:number){
 const random=rng(seed*7919+13),e=new GameEngine({seed:1});
 const pick=<T>(list:readonly T[])=>list[Math.floor(random()*list.length)];
 for(let i=0;i<40;i++)e.spawn(i<6?(['harvester','apc','transport','mainTank','fighter','command'] as const)[i]:pick(kinds),random()<.5?'blue':'red',random()*1240,random()*900);
 for(const a of e.actors){
  a.angle=random()*6.28;a.selected=random()<.4;
  const r=random();a.hp=r<.15?0:r<.4?a.maxHp*.3:r<.55?a.maxHp*.7:a.maxHp;
  if(random()<.5)a.travelDistance=random()*300;
  if(random()<.1)a.embarkedIn=1;
  if(random()<.4)a.path=Array.from({length:1+Math.floor(random()*3)},()=>({x:random()*1240,y:random()*900}));
  else if(random()<.5){a.targetX=random()*1240;a.targetY=random()*900;}
  if(a.kind==='harvester')a.cargo=random()*100;
  if(a.kind==='apc'||a.kind==='transport')a.cargoIds=[1,2];
 }
 const ore:OreField[]=[{id:1,x:300,y:300,remaining:500,capacity:1000},{id:2,x:700,y:200,remaining:0,capacity:1000},{id:3,x:900,y:500,remaining:1000,capacity:1000}];
 const shots=Array.from({length:6},(_,i)=>({x:random()*1240,y:random()*900,heading:random()*6.28,arcHeight:i%2?12:0,elapsed:random()*500,flightMs:600}) as Projectile);
 const particles:PlanParticle[]=Array.from({length:80},(_,i)=>({kind:PARTICLE_KINDS[i%5],x:random()*1240,y:random()*900,z:random()*10,age:random()*.4,life:.5,size:1+random()*4}));
 const vision=Array.from({length:3},()=>({x:random()*1240,y:random()*900,radius:150+random()*300}));
 const explored=seed%2?(x:number,y:number)=>(Math.floor(x/40)+Math.floor(y/40))%3!==0:undefined;
 const camera={x:300+random()*600,y:250+random()*400,distance:350+random()*1100,yaw:random()*6.28-3.14,pitch:(35+random()*45)*Math.PI/180},view={width:500+Math.floor(random()*900),height:400+Math.floor(random()*500)};
 const time=Math.floor(random()*200000),simulationTime=seed%2?120000+random()*50000:30000+random()*30000;
 const scene=sceneOf(e.actors,{time,simulationTime,vision,shots,ore,particles,explored});
 return {scene,camera,view};
}
