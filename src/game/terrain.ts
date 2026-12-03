import type {Kind} from './engine';
import {MEDIUM_HEIGHT,MEDIUM_WIDTH,SIZE_SCALE,sizedCoast,type MapSize,type WorldBounds} from './world';

export type TerrainType='grass'|'scrub'|'rock'|'mud'|'road'|'shore'|'water';
export interface TerrainSample {type:TerrainType;elevationM:number;slope:number;}

export interface TerrainPatch {x:number;y:number;rx:number;ry:number}
/** Parameters of a battlefield: heightfield terms plus ground-cover patches. The layout is the world: it carries
 * its width, height and southern coast (shore band, then water), which naval rules in the engine depend on. */
export interface TerrainLayout extends WorldBounds {
  broad:{amp:number;fx:number;fy:number;px:number;py:number};
  ridge:{x:number;width:number;amp:number;phase:number};
  rolling:{a:number;b:number;pa:number;pb:number};
  /** x-range of the rocky band along the ridge crest. */
  rock:[number,number];
  mud:TerrainPatch[];
  scrub:TerrainPatch[];
}

/** The fictional Iron Valley campaign map. */
export const IRON_VALLEY:TerrainLayout={
  width:MEDIUM_WIDTH,height:MEDIUM_HEIGHT,coast:{shore:676,water:700},
  broad:{amp:7.5,fx:155,fy:178,px:0,py:0},ridge:{x:620,width:58,amp:11,phase:40},rolling:{a:3.2,b:2.1,pa:0,pb:0},rock:[548,686],
  mud:[{x:345,y:555,rx:112,ry:64},{x:820,y:555,rx:105,ry:57}],
  scrub:[{x:255,y:170,rx:145,ry:92},{x:930,y:310,rx:130,ry:110}],
};

/** Seeded random layout for sandbox maps; the same seed and size always give the same map. At Medium the draw order and
 * count are those of the original generator, so Medium maps are unchanged; larger sizes draw k^2 times as many patches. */
export function randomTerrain(seed:number,size:MapSize='medium'):TerrainLayout{
  const k=SIZE_SCALE[size],width=MEDIUM_WIDTH*k,height=MEDIUM_HEIGHT*k,coast=sizedCoast(height,k);
  let s=seed>>>0||1;
  const random=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};
  const range=(lo:number,hi:number)=>lo+random()*(hi-lo);
  const patches=(count:number,rx:[number,number],ry:[number,number])=>Array.from({length:count},()=>({x:range(90,width-90),y:range(90,coast.shore-46),rx:range(...rx),ry:range(...ry)}));
  const ridgeX=range(280,width-280),ridgeWidth=range(45,80);
  return {
    width,height,coast,
    broad:{amp:range(5,10),fx:range(120,200),fy:range(140,220),px:range(0,1000),py:range(0,1000)},
    ridge:{x:ridgeX,width:ridgeWidth,amp:range(6,14),phase:range(0,400)},
    rolling:{a:range(2,4),b:range(1.5,3),pa:range(0,500),pb:range(0,500)},
    rock:[ridgeX-ridgeWidth*1.2,ridgeX+ridgeWidth*1.2],
    mud:patches(k*k*(1+Math.floor(random()*3)),[60,120],[40,75]),
    scrub:patches(k*k*(2+Math.floor(random()*3)),[90,160],[70,120]),
  };
}

/** The layout every terrain query reads. Module state because terrain is sampled from the engine, pathfinding,
 * line of sight, camera and renderer alike; the app switches it when a game starts (see setTerrain). */
let active:TerrainLayout=IRON_VALLEY;
export const activeTerrain=()=>active;
/** Switch the active battlefield. Call before creating a renderer for the new map. */
export function setTerrain(layout:TerrainLayout){active=layout;}

const inPatch=(p:TerrainPatch,x:number,y:number)=>Math.pow((x-p.x)/p.rx,2)+Math.pow((y-p.y)/p.ry,2)<1;

/** Gameplay heightfield in metres for the active layout, not survey-grade geographic data. */
export function elevationAt(x:number,y:number):number {
  const {broad:b,ridge:r,rolling:l}=active;
  const broad=b.amp*Math.sin((x+b.px)/b.fx)*Math.cos((y+b.py)/b.fy);
  const ridge=r.amp*Math.exp(-Math.pow((x-r.x)/r.width,2))*Math.sin((y+r.phase)/185);
  const rolling=l.a*Math.sin((x+y+l.pa)/72)+l.b*Math.cos((x-2*y+l.pb)/91);
  return broad+ridge+rolling;
}
export function terrainSlope(x:number,y:number):number {
  const d=8,dx=(elevationAt(x+d,y)-elevationAt(x-d,y))/(2*d),dy=(elevationAt(x,y+d)-elevationAt(x,y-d))/(2*d);
  return Math.min(.42,Math.hypot(dx,dy));
}
/** The height units stand at: the analytic land, and 0 on the water, from the active layout's water line south. The cliff belongs
 * to the terrain, so the renderer, picking and effects share this one function (Camera re-exports it as `surfaceHeight`). */
export const groundHeight=(x:number,y:number)=>y>=active.coast.water?0:elevationAt(x,y);
export function terrainAt(x:number,y:number):TerrainType {
  const {coast}=active;
  if(y>=coast.water)return 'water';
  if(y>=coast.shore)return 'shore';
  if(active.mud.some(p=>inPatch(p,x,y)))return 'mud';
  if(x>active.rock[0]&&x<active.rock[1])return 'rock';
  if(active.scrub.some(p=>inPatch(p,x,y)))return 'scrub';
  return 'grass';
}
const tracked=new Set<Kind>(['mainTank','apc','artillery','siege','harvester','amphibious','recoveryVehicle']);
const wheeled=new Set<Kind>(['scout','lightTank','flak','supplyTruck']);
const naval=new Set<Kind>(['patrolBoat','destroyer','submarine','cruiser','carrier','landingCraft']);
const aircraft=new Set<Kind>(['fighter','bomber','helicopter','gunship','transport']);
const infantry=new Set<Kind>(['rifle','rocket','engineer','medic','sniper','flamethrower','grenadier','antiAir']);

/** Relative traction / mobility envelope. These are game coefficients, not
 * measured vehicle test data. Terrain response is differentiated by chassis. */
export function terrainSpeedFactor(kind:Kind,terrain:TerrainType,slope=0):number {
  if(aircraft.has(kind))return 1;
  if(naval.has(kind))return terrain==='water'?1:terrain==='shore'?.32:0;
  let factor=1;
  if(kind==='amphibious')factor=terrain==='water'?.72:terrain==='shore'?.86:terrain==='mud'?.76:terrain==='rock'?.82:terrain==='scrub'?.94:1;
  else if(tracked.has(kind))factor=terrain==='mud'?.68:terrain==='rock'?.84:terrain==='scrub'?.93:terrain==='shore'?.48:terrain==='water'?0:1;
  else if(wheeled.has(kind))factor=terrain==='mud'?.43:terrain==='rock'?.72:terrain==='scrub'?.86:terrain==='shore'?.28:terrain==='water'?0:1;
  else if(infantry.has(kind))factor=terrain==='mud'?.72:terrain==='rock'?.82:terrain==='scrub'?.9:terrain==='shore'?.42:terrain==='water'?0:1;
  else factor=terrain==='water'?0:1;
  const slopeLimit=(tracked.has(kind)||kind==='amphibious') ? .34 : wheeled.has(kind) ? .24 : infantry.has(kind) ? .30 : .2;
  const slopePenalty=Math.max(.42,1-Math.max(0,slope-.025)*1.65/Math.max(.1,slopeLimit));
  return Math.max(0,factor*slopePenalty);
}
export function terrainTraversalCost(kind:Kind,x:number,y:number):number {
  const type=terrainAt(x,y),factor=terrainSpeedFactor(kind,type,terrainSlope(x,y));
  return factor<=0?Infinity:1/factor;
}
export function terrainLabel(type:TerrainType):string {
  return ({grass:'OPEN GROUND',scrub:'SCRUB',rock:'ROCKY RIDGE',mud:'SOFT / MUD',road:'IMPROVED ROAD',shore:'SHORELINE',water:'WATER'} as const)[type];
}
