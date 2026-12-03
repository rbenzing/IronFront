import {PriorityQueue} from './priorityQueue';
import {isLogistics,serviceNeed,serviceVehicle,supplyCapacity,repairCapacity} from './logistics';
import {assignFormation, formationSpeedCaps} from './formation';
import {weatherAt,wetMobility,weatherVisibility} from './weather';
import {footprint,overlaps,lineOfSight,rideFactor} from './geometry';
import {blockerIndex} from './blockers';
import {integrateMotion,mobilityFor} from './physics';
import {terrainAt,terrainSlope,terrainSpeedFactor,type TerrainType,IRON_VALLEY,randomTerrain,terrainLabel,type TerrainLayout} from './terrain';
import {createProjectile,advanceProjectile,resolveArmor,impactZone,subsystemDamage,ammunitionCapacity,ammunitionLoadout,weaponProfile,type Projectile,type ImpactEffect} from './combat';
import {FOG_CELL,PATH_STEP,EDGE,SIZE_SCALE,fogGrid,pathGrid,type MapSize} from './world';
import {DEFAULT_SEED,nextRandomState,randomValue} from './random';
import {emptyCareer,rankForXP,rankInfo,awardMedals,type CareerRecord} from './progression';
export type Team = 'blue' | 'red';
export type Domain = 'structure'|'infrastructure'|'infantry'|'vehicle'|'aircraft'|'naval';
export type Kind =
 | 'command'|'power'|'advancedPower'|'refinery'|'barracks'|'factory'|'airfield'|'shipyard'|'radar'|'repair'|'tech'|'turret'|'sam'|'bunker'
 | 'road'|'wall'|'pipe'|'bridge'
 | 'rifle'|'rocket'|'engineer'|'medic'|'sniper'|'flamethrower'|'grenadier'|'antiAir'
 | 'scout'|'apc'|'lightTank'|'mainTank'|'siege'|'artillery'|'flak'|'harvester'|'amphibious'|'supplyTruck'|'recoveryVehicle'
 | 'fighter'|'bomber'|'helicopter'|'gunship'|'transport'
 | 'patrolBoat'|'destroyer'|'submarine'|'cruiser'|'carrier'|'landingCraft';
export interface Actor {id:number;kind:Kind;team:Team;x:number;y:number;hp:number;maxHp:number;selected?:boolean;targetX?:number;targetY?:number;path?:{x:number;y:number}[];cooldown:number;cargo:number;cargoIds:number[];embarkedIn?:number;fuel:number;ammo:number;xp:number;kills:number;rank:number;angle:number;turretAngle?:number;blockedMs?:number;formationId?:number;velocity?:number;travelDistance?:number;career:CareerRecord;returningOre?:boolean;oreFieldId?:number;engineCondition:number;mobilityCondition:number;weaponCondition:number;sensorCondition:number;fireLevel:number;maxAmmo:number;secondaryAmmo:number;maxSecondaryAmmo:number;}
export interface Item {kind:Kind;domain:Domain;label:string;cost:number;hp:number;speed:number;range:number;damage:number;rate:number;power:number;requires?:Kind;description:string;}
export interface OreField {id:number;x:number;y:number;remaining:number;capacity:number;}
/** Infrastructure laid as a line by dragging; value is segment spacing in world units (each segment mesh's length). */
/** Fog-of-war memory grid: FOG_CELL-unit cells over the layout's width and height (matches the renderer's terrain tiles). */
/** Fixed simulation step in ms (ADR-0021). */
export const SIM_STEP_MS=50;
/** A unit whose blocked time reaches this many windows (about 5-7 s if every step is refused, longer if it creeps, see refused) drops its move order. */
export const BLOCKED_GIVE_UP_WINDOWS=4;
/** Ore a harvester carries when full. Mining adds fractions, so a load within CARGO_EPSILON of it counts as full: a residue of 2e-11 once sent a full harvester back to the field. */
export const HARVESTER_CAPACITY=100;
const CARGO_EPSILON=1e-6;
/** True when a harvester's load counts as full (within CARGO_EPSILON of capacity); the engine and the unit card share this one test. */
export const isHarvesterFull=(cargo:number)=>cargo>=HARVESTER_CAPACITY-CARGO_EPSILON;
/** Waypoints are 32 units apart (findPath), so a unit that stops at each one gets at most this far to speed up. */
const WAYPOINT_HALF_HOP=16;
/** Credits each side starts a campaign with: the red side follows the same rules as the player (docs/game-design/economy.md). */
export const STARTING_CREDITS=3200;
export const lineKinds:Partial<Record<Kind,number>>={road:36,wall:24,pipe:24};
/** The one building that trains each unit domain. */
const producerKinds:Partial<Record<Domain,Kind>>={infantry:'barracks',vehicle:'factory',aircraft:'airfield',naval:'shipyard'};
type LegacyOptional='cargoIds'|'fuel'|'ammo'|'maxAmmo'|'secondaryAmmo'|'maxSecondaryAmmo'|'velocity'|'engineCondition'|'mobilityCondition'|'weaponCondition'|'sensorCondition'|'fireLevel'|'career';
/** An actor as found in a save: fields added in later schema versions may be missing. */
type SavedActor=Omit<Actor,LegacyOptional>&Partial<Pick<Actor,LegacyOptional>>;
interface SavedGame{version:number;actors:SavedActor[];rng?:number;credits:number;projectiles?:Projectile[];projectileId?:number;oreFields?:OreField[];enemyCredits?:number;enemyQueue?:GameEngine['enemyQueue'];tick?:number;nextId?:number;buildQueue?:GameEngine['buildQueue'];battleNumber?:number;campaignWins?:number;battleResult?:Team|null;explored?:string}
const isFiniteNonNegative=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
/** A damaged queue costs only the damaged entries. */
const validQueueEntry=(i:GameEngine['buildQueue'][number]|null)=>typeof i==='object'&&i!==null&&isQueueable(i.kind)&&isFiniteNonNegative(i.remaining);
/** ADR-0010: a missing or invalid `total` defaults to `remaining`. */
const withTotal=(i:GameEngine['buildQueue'][number])=>isFiniteNonNegative(i.total)?i:{...i,total:i.remaining};
const sortedKeys=(_key:string,value:unknown)=>{if(typeof value!=='object'||value===null||Array.isArray(value))return value;const o=value as Record<string,unknown>,out:Record<string,unknown>={};for(const k of Object.keys(o).sort((a,b)=>a<b?-1:a>b?1:0))out[k]=o[k];return out;};
const isQueueable=(k:Kind)=>{const item=catalog[k] as Item|undefined;return !!item&&producerKinds[item.domain]!==undefined;};
/** Segment centres from (x0,y0) toward (x1,y1), one every `spacing`, oriented along the line. Always at least one segment. */
export function lineSegments(x0:number,y0:number,x1:number,y1:number,spacing:number){const length=Math.hypot(x1-x0,y1-y0),angle=length?Math.atan2(y1-y0,x1-x0):0,count=Math.floor(length/spacing)+1;return Array.from({length:count},(_,i)=>({x:x0+Math.cos(angle)*spacing*i,y:y0+Math.sin(angle)*spacing*i,angle}));}
export const catalog:Record<Kind,Item> = {
 command:{kind:'command',domain:'structure',label:'Command HQ',cost:0,hp:1800,speed:0,range:0,damage:0,rate:0,power:35,description:'Core base. Loss means defeat.'},
 power:{kind:'power',domain:'structure',label:'Power Station',cost:350,hp:520,speed:0,range:0,damage:0,rate:0,power:-110,description:'Generates grid power.'},
 advancedPower:{kind:'advancedPower',domain:'structure',label:'Fusion Plant',cost:950,hp:850,speed:0,range:0,damage:0,rate:0,power:-260,requires:'tech',description:'High-output power generation.'},
 refinery:{kind:'refinery',domain:'structure',label:'Ore Refinery',cost:800,hp:900,speed:0,range:0,damage:0,rate:0,power:45,requires:'power',description:'Processes ore. Harvesters deliver automatically.'},
 barracks:{kind:'barracks',domain:'structure',label:'Training Barracks',cost:600,hp:650,speed:0,range:0,damage:0,rate:0,power:30,requires:'power',description:'Trains infantry.'},
 factory:{kind:'factory',domain:'structure',label:'Vehicle Works',cost:1100,hp:1050,speed:0,range:0,damage:0,rate:0,power:65,requires:'refinery',description:'Builds ground vehicles.'},
 airfield:{kind:'airfield',domain:'structure',label:'Air Command',cost:1250,hp:850,speed:0,range:0,damage:0,rate:0,power:70,requires:'factory',description:'Produces and re-arms aircraft.'},
 shipyard:{kind:'shipyard',domain:'structure',label:'Naval Yard',cost:1400,hp:1100,speed:0,range:0,damage:0,rate:0,power:75,requires:'refinery',description:'Constructs ships at the coastline.'},
 radar:{kind:'radar',domain:'structure',label:'Radar Array',cost:750,hp:520,speed:0,range:0,damage:0,rate:0,power:55,requires:'barracks',description:'Reveals tactical contacts.'},
 repair:{kind:'repair',domain:'structure',label:'Field Repair Depot',cost:900,hp:780,speed:0,range:0,damage:0,rate:0,power:45,requires:'factory',description:'Repairs nearby friendly armor.'},
 tech:{kind:'tech',domain:'structure',label:'Research Lab',cost:1500,hp:800,speed:0,range:0,damage:0,rate:0,power:90,requires:'radar',description:'Unlocks advanced systems.'},
 turret:{kind:'turret',domain:'structure',label:'Autocannon Turret',cost:500,hp:650,speed:0,range:210,damage:24,rate:850,power:25,requires:'barracks',description:'Anti-vehicle perimeter defense.'},
 sam:{kind:'sam',domain:'structure',label:'SAM Battery',cost:650,hp:540,speed:0,range:290,damage:42,rate:1300,power:35,requires:'radar',description:'Long-range anti-air defense.'},
 bunker:{kind:'bunker',domain:'structure',label:'Garrison Bunker',cost:420,hp:950,speed:0,range:135,damage:16,rate:700,power:10,requires:'barracks',description:'Armored defensive position.'},
 road:{kind:'road',domain:'infrastructure',label:'Road Segment',cost:18,hp:160,speed:0,range:0,damage:0,rate:0,power:0,description:'Connects bases and speeds wheeled units.'},
 wall:{kind:'wall',domain:'infrastructure',label:'Fortification',cost:28,hp:500,speed:0,range:0,damage:0,rate:0,power:0,description:'Low-cost defensive barrier.'},
 pipe:{kind:'pipe',domain:'infrastructure',label:'Supply Conduit',cost:24,hp:220,speed:0,range:0,damage:0,rate:0,power:0,description:'Visual logistics infrastructure.'},
 bridge:{kind:'bridge',domain:'infrastructure',label:'Pontoon Bridge',cost:180,hp:700,speed:0,range:0,damage:0,rate:0,power:0,description:'Crosses waterways for land units.'},
 rifle:{kind:'rifle',domain:'infantry',label:'Rifle Squad',cost:180,hp:125,speed:48,range:125,damage:12,rate:720,power:0,requires:'barracks',description:'Versatile line infantry.'},
 rocket:{kind:'rocket',domain:'infantry',label:'Rocket Trooper',cost:260,hp:105,speed:42,range:210,damage:34,rate:1450,power:0,requires:'barracks',description:'Infantry anti-armor and anti-air.'},
 engineer:{kind:'engineer',domain:'infantry',label:'Combat Engineer',cost:320,hp:90,speed:45,range:0,damage:0,rate:0,power:0,requires:'barracks',description:'Captures structures and repairs bridges.'},
 medic:{kind:'medic',domain:'infantry',label:'Field Medic',cost:240,hp:105,speed:46,range:90,damage:0,rate:650,power:0,requires:'barracks',description:'Heals nearby friendly infantry.'},
 sniper:{kind:'sniper',domain:'infantry',label:'Marksman',cost:360,hp:75,speed:38,range:270,damage:48,rate:1900,power:0,requires:'radar',description:'Long-range anti-infantry specialist.'},
 flamethrower:{kind:'flamethrower',domain:'infantry',label:'Incendiary Team',cost:280,hp:120,speed:40,range:85,damage:26,rate:500,power:0,requires:'barracks',description:'Devastating at close range.'},
 grenadier:{kind:'grenadier',domain:'infantry',label:'Grenadier',cost:230,hp:110,speed:42,range:150,damage:25,rate:1200,power:0,requires:'barracks',description:'Area damage against infantry and structures.'},
 antiAir:{kind:'antiAir',domain:'infantry',label:'AA Specialist',cost:250,hp:105,speed:42,range:180,damage:28,rate:1050,power:0,requires:'radar',description:'Portable anti-air launcher.'},
 scout:{kind:'scout',domain:'vehicle',label:'M1127 Stryker RV',cost:420,hp:260,speed:86,range:145,damage:12,rate:500,power:0,requires:'factory',description:'Fast reconnaissance and harassment.'},
 apc:{kind:'apc',domain:'vehicle',label:'M2A4 Bradley IFV',cost:650,hp:520,speed:62,range:120,damage:12,rate:700,power:0,requires:'factory',description:'Armored troop transport.'},
 lightTank:{kind:'lightTank',domain:'vehicle',label:'M1128 Stryker MGS',cost:620,hp:460,speed:58,range:170,damage:27,rate:950,power:0,requires:'factory',description:'Mobile general-purpose armor.'},
 mainTank:{kind:'mainTank',domain:'vehicle',label:'Main Battle Tank',cost:950,hp:780,speed:42,range:205,damage:52,rate:1200,power:0,requires:'factory',description:'Heavy frontline battle tank.'},
 siege:{kind:'siege',domain:'vehicle',label:'M270A2 MLRS',cost:1250,hp:650,speed:28,range:330,damage:95,rate:2400,power:0,requires:'tech',description:'Long-range structure breaker.'},
 artillery:{kind:'artillery',domain:'vehicle',label:'M109A7 Paladin',cost:1000,hp:440,speed:32,range:360,damage:72,rate:2100,power:0,requires:'radar',description:'Indirect fire support.'},
 flak:{kind:'flak',domain:'vehicle',label:'M-SHORAD Stryker',cost:780,hp:500,speed:48,range:220,damage:36,rate:850,power:0,requires:'radar',description:'Mobile anti-air and anti-infantry.'},
 supplyTruck:{kind:'supplyTruck',domain:'vehicle',label:'Logistics Truck',cost:650,hp:300,speed:43,range:0,damage:0,rate:0,power:0,requires:'factory',description:'Carries finite fuel and ammunition stores.'},
 recoveryVehicle:{kind:'recoveryVehicle',domain:'vehicle',label:'Armored Recovery Vehicle',cost:950,hp:650,speed:30,range:0,damage:0,rate:0,power:0,requires:'factory',description:'Repairs friendly vehicles using finite field stores.'},
 harvester:{kind:'harvester',domain:'vehicle',label:'Ore Harvester',cost:850,hp:680,speed:30,range:0,damage:0,rate:0,power:0,requires:'refinery',description:'Collects ore and returns it to refinery.'},
 amphibious:{kind:'amphibious',domain:'vehicle',label:'AAVP7A1 Amphibious Assault Vehicle',cost:880,hp:580,speed:48,range:155,damage:22,rate:850,power:0,requires:'factory',description:'Transitions between land and shallow water.'},
 fighter:{kind:'fighter',domain:'aircraft',label:'F-16C Fighting Falcon',cost:900,hp:340,speed:145,range:240,damage:48,rate:650,power:0,requires:'airfield',description:'Air-superiority fighter.'},
 bomber:{kind:'bomber',domain:'aircraft',label:'A-10C Thunderbolt II',cost:1250,hp:420,speed:95,range:190,damage:115,rate:1900,power:0,requires:'airfield',description:'Heavy precision strike aircraft.'},
 helicopter:{kind:'helicopter',domain:'aircraft',label:'AH-64E Apache',cost:1100,hp:390,speed:82,range:210,damage:34,rate:700,power:0,requires:'airfield',description:'Versatile gunship with hover capability.'},
 gunship:{kind:'gunship',domain:'aircraft',label:'AC-130J Ghostrider',cost:1550,hp:620,speed:62,range:230,damage:65,rate:900,power:0,requires:'tech',description:'Armored close-air support.'},
 transport:{kind:'transport',domain:'aircraft',label:'CH-47F Chinook',cost:800,hp:460,speed:90,range:0,damage:0,rate:0,power:0,requires:'airfield',description:'Moves infantry across the battlefield.'},
 patrolBoat:{kind:'patrolBoat',domain:'naval',label:'Mark VI Patrol Craft',cost:520,hp:340,speed:62,range:150,damage:18,rate:600,power:0,requires:'shipyard',description:'Fast coastal security vessel.'},
 destroyer:{kind:'destroyer',domain:'naval',label:'Arleigh Burke Destroyer',cost:1050,hp:820,speed:42,range:250,damage:48,rate:1050,power:0,requires:'shipyard',description:'Multi-role surface combatant.'},
 submarine:{kind:'submarine',domain:'naval',label:'Virginia-class Submarine',cost:1150,hp:560,speed:38,range:280,damage:85,rate:2100,power:0,requires:'shipyard',description:'Stealth torpedo platform.'},
 cruiser:{kind:'cruiser',domain:'naval',label:'Ticonderoga Cruiser',cost:1600,hp:1100,speed:30,range:390,damage:92,rate:1900,power:0,requires:'tech',description:'Long-range naval bombardment.'},
 carrier:{kind:'carrier',domain:'naval',label:'Nimitz-class Carrier',cost:2100,hp:1450,speed:24,range:0,damage:0,rate:0,power:0,requires:'tech',description:'Mobile air operations platform.'},
 landingCraft:{kind:'landingCraft',domain:'naval',label:'LCU Landing Craft',cost:700,hp:620,speed:34,range:0,damage:0,rate:0,power:0,requires:'shipyard',description:'Deploys ground forces from sea.'},
};
const combat=(k:Kind)=>catalog[k].domain==='infantry'||catalog[k].domain==='vehicle'||catalog[k].domain==='aircraft'||catalog[k].domain==='naval'||['turret','sam','bunker'].includes(k);
/** Two footprints can only overlap if their centres are closer than the sum of their half-diagonals, which no catalogue pair exceeds: a cheap exact rejection before the full overlap test. */
const COLLISION_REACH=Math.max(...(Object.keys(catalog) as Kind[]).map(k=>{const f=footprint(k);return Math.hypot(f.length,f.width);}));
export const canEngage=(attacker:Kind,target:Kind)=>{const ad=catalog[attacker].domain,td=catalog[target].domain;if(isLogistics(attacker)||attacker==='transport'||attacker==='carrier'||attacker==='landingCraft'||attacker==='harvester'||attacker==='engineer'||attacker==='medic')return false;if(attacker==='sam'||attacker==='antiAir')return td==='aircraft';if(attacker==='fighter')return ['aircraft','vehicle','structure','naval'].includes(td);if(attacker==='sniper')return td==='infantry';if(attacker==='submarine')return td==='naval'||td==='structure';if(attacker==='bomber'||attacker==='gunship')return ['infantry','vehicle','structure'].includes(td);if(attacker==='helicopter')return ['infantry','vehicle','structure','naval','aircraft'].includes(td);if(ad==='aircraft')return ['infantry','vehicle','structure','naval','aircraft'].includes(td);if(ad==='naval'){if(attacker==='patrolBoat')return ['infantry','vehicle','naval'].includes(td);return ['infantry','vehicle','structure','naval','aircraft'].includes(td);}if(td==='aircraft')return attacker==='rocket'||attacker==='flak'||attacker==='destroyer'||attacker==='cruiser';return ['infantry','vehicle','structure'].includes(td);};
export const weaponMultiplier=(attacker:Kind,target:Kind)=>{const td=catalog[target].domain;switch(attacker){case 'sniper':return td==='infantry'?2.25:0;case 'rocket':return td==='vehicle'?1.55:td==='structure'?1.35:td==='naval'?1.1:td==='aircraft'?1.2:.45;case 'antiAir':case 'sam':return td==='aircraft'?1.8:0;case 'flak':return td==='aircraft'?1.6:td==='infantry'?1.2:.65;case 'fighter':return td==='aircraft'?1.7:td==='vehicle'?1.2:td==='structure'?1.05:td==='naval'?1.1:0;case 'bomber':return td==='vehicle'?1.8:td==='infantry'?1.35:td==='structure'?.65:0;case 'gunship':return td==='infantry'?1.65:td==='vehicle'?1.15:td==='structure'?.75:0;case 'helicopter':return td==='vehicle'?1.7:td==='infantry'?1.25:td==='structure'?1.1:td==='naval'?1.05:td==='aircraft'?.65:0;case 'siege':return td==='structure'?1.5:td==='vehicle'?1.35:td==='infantry'?1.25:td==='naval'?1.1:.6;case 'artillery':case 'cruiser':return td==='structure'?1.55:td==='vehicle'?1.25:td==='infantry'?1.5:td==='naval'?1.1:1;case 'flamethrower':return td==='infantry'?1.65:td==='structure'?.6:.45;case 'grenadier':return td==='infantry'?1.35:td==='structure'?1.25:.75;case 'submarine':return td==='naval'?1.55:td==='structure'?1.25:0;case 'destroyer':return target==='submarine'?1.8:td==='naval'?1.15:td==='aircraft'?.85:td==='structure'?1.1:.9;case 'apc':return td==='infantry'?1.5:td==='vehicle'?1.35:td==='structure'?.6:1;case 'lightTank':return td==='vehicle'?1.45:td==='structure'?1.1:td==='infantry'?.8:1;case 'mainTank':return td==='vehicle'?1.25:td==='infantry'?.7:1;case 'turret':return td==='vehicle'?1.35:td==='infantry'?.75:1;default:return 1;}};
/** Seeded ore fields for sandbox maps, kept on dry land away from the map edges. */
function sandboxOreFields(seed:number,layout:TerrainLayout,k:number):OreField[]{let s=(seed^0x9e3779b9)>>>0||1;const random=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};return Array.from({length:4*k*k},(_,i)=>({id:i+1,x:Math.round(120+random()*(layout.width-240)),y:Math.round(110+random()*(layout.coast.shore-176)),remaining:2400,capacity:2400}));}
export class GameEngine {
 /** Sandbox: empty seeded map, free and unlimited construction, everything unlocked, whole map visible, no enemy AI or victory check. */
 readonly sandbox:boolean;
 /** Terrain this game is played on; the app activates it with setTerrain() when the game starts. */
 readonly terrain:TerrainLayout;
 readonly terrainSeed:number|null;
 /** Map size: Iron Valley (the campaign) is always Medium. */
 readonly size:MapSize;
 /** Fog and pathfinding grids of this world, derived once from the layout. */
 readonly fog:{cols:number;rows:number};
 private readonly path:{cols:number;rows:number};
 /** Team that sandbox placements spawn for. */
 placementTeam:Team='blue';
 enemyCredits=STARTING_CREDITS;
 enemyQueue:{kind:Kind;remaining:number;producerId:number;x:number;y:number}[]=[];
 battleNumber=1;campaignWins=0;battleResult:Team|null=null;
 oreFields:OreField[]=[{id:1,x:760,y:230,remaining:1800,capacity:1800},{id:2,x:900,y:390,remaining:2200,capacity:2200},{id:3,x:430,y:570,remaining:1400,capacity:1400}];
 /** Canonical JSON: plain-object keys sorted by `<`, arrays in order, so equal states give equal strings (ADR-0021). */
 serialize(){return JSON.stringify({version:12,rng:this.rng,explored:Array.from(this.explored).join(''),enemyQueue:this.enemyQueue,enemyCredits:this.enemyCredits,actors:this.actors,projectiles:this.projectiles,projectileId:this.projectileId,oreFields:this.oreFields,credits:this.credits,tick:this.tick,nextId:this.nextId,buildQueue:this.buildQueue,battleNumber:this.battleNumber,campaignWins:this.campaignWins,battleResult:this.battleResult},sortedKeys);}
 restore(raw:string){try{const v:SavedGame=JSON.parse(raw);if(![1,2,3,4,5,6,7,8,9,10,11,12].includes(v.version)||!Array.isArray(v.actors)||typeof v.credits!=='number')throw new Error('Invalid save');this.effects=[];this.actors=v.actors.map(a=>{const load=ammunitionLoadout(a.kind as Kind);const legacy=v.version<5;return {...a,cargoIds:a.cargoIds??[],fuel:a.fuel??100,ammo:legacy?load.primary:(a.ammo??load.primary),maxAmmo:a.maxAmmo??load.primary,secondaryAmmo:legacy?load.secondary:(a.secondaryAmmo??load.secondary),maxSecondaryAmmo:a.maxSecondaryAmmo??load.secondary,velocity:a.velocity??0,engineCondition:a.engineCondition??1,mobilityCondition:a.mobilityCondition??1,weaponCondition:a.weaponCondition??1,sensorCondition:a.sensorCondition??1,fireLevel:a.fireLevel??0,career:{...emptyCareer(),...(a.career??{})}};});this.projectiles=Array.isArray(v.projectiles)?v.projectiles:[];this.projectileId=v.projectileId??1;this.oreFields=Array.isArray(v.oreFields)?v.oreFields:[{id:1,x:760,y:230,remaining:1800,capacity:1800},{id:2,x:900,y:390,remaining:2200,capacity:2200},{id:3,x:430,y:570,remaining:1400,capacity:1400}];this.credits=v.credits;this.enemyCredits=v.enemyCredits??STARTING_CREDITS;this.enemyQueue=Array.isArray(v.enemyQueue)?v.enemyQueue:[];this.tick=v.tick??0;this.nextId=v.nextId??1;this.buildQueue=(Array.isArray(v.buildQueue)?v.buildQueue:[]).filter(validQueueEntry).map(withTotal);this.rng=typeof v.rng==='number'?v.rng>>>0:DEFAULT_SEED;this.battleNumber=v.battleNumber??1;this.campaignWins=v.campaignWins??0;this.battleResult=v.battleResult??null;this.placement=null;const savedFog=typeof v.explored==='string'&&v.explored.length===this.fog.cols*this.fog.rows;this.explored=savedFog?Uint8Array.from(v.explored as string,(c:string)=>c==='1'?1:0):new Uint8Array(this.fog.cols*this.fog.rows);if(!savedFog)this.revealExplored();this.running=!this.battleResult;this.message='Campaign state restored. Careers, resource deposits and battle records loaded.';return true;}catch{return false;}}
 /** State of the seeded random stream (ADR-0021); saved. */
 rng:number;
 private random(){this.rng=nextRandomState(this.rng);return randomValue(this.rng);}
 actors:Actor[]=[];projectiles:Projectile[]=[];effects:ImpactEffect[]=[];projectileId=1;credits=STARTING_CREDITS;tick=0;nextId=1;message='Secure the ore fields. Expand your base across land, air and sea.';running=true;buildQueue:{kind:Kind;remaining:number;total:number}[]=[];placement:Kind|null=null;constructor(options:{sandboxSeed?:number;seed?:number;size?:MapSize}={}){if(options.size!==undefined&&options.sandboxSeed===undefined)throw new Error('A map size needs a sandbox seed: the campaign is Iron Valley at Medium.');this.rng=(options.seed??options.sandboxSeed??DEFAULT_SEED)>>>0;this.sandbox=options.sandboxSeed!==undefined;this.terrainSeed=options.sandboxSeed??null;this.size=options.size??'medium';this.terrain=this.sandbox?randomTerrain(options.sandboxSeed!,this.size):IRON_VALLEY;this.fog=fogGrid(this.terrain);this.path=pathGrid(this.terrain);this.explored=new Uint8Array(this.fog.cols*this.fog.rows);
  if(this.sandbox){this.explored.fill(1);this.oreFields=sandboxOreFields(options.sandboxSeed!,this.terrain,SIZE_SCALE[this.size]);this.message='SANDBOX // pick any card and click the map to place it. Everything is free and unlocked.';return;}
  this.spawn('command','blue',185,270);this.spawn('power','blue',290,250);this.spawn('power','blue',210,430);this.spawn('refinery','blue',300,365);this.spawn('barracks','blue',410,245);this.spawn('factory','blue',430,370);this.spawn('harvester','blue',350,460);this.spawn('rifle','blue',480,450);this.spawn('mainTank','blue',520,510);this.spawn('command','red',1050,650);this.spawn('power','red',950,650);this.spawn('factory','red',940,540);this.spawn('mainTank','red',850,640);this.spawn('rocket','red',890,620);this.revealExplored();}
 spawn(kind:Kind,team:Team,x:number,y:number):Actor{const s=catalog[kind];const actor:Actor={id:this.nextId++,kind,team,x,y,hp:s.hp,maxHp:s.hp,cooldown:0,cargo:kind==='supplyTruck'?supplyCapacity:kind==='recoveryVehicle'?repairCapacity:0,cargoIds:[],fuel:100,velocity:0,engineCondition:1,mobilityCondition:1,weaponCondition:1,sensorCondition:1,fireLevel:0,maxAmmo:ammunitionCapacity(kind),ammo:ammunitionCapacity(kind),maxSecondaryAmmo:ammunitionLoadout(kind).secondary,secondaryAmmo:ammunitionLoadout(kind).secondary,xp:0,kills:0,rank:0,angle:0,career:emptyCareer()};this.actors.push(actor);return actor;}

 private teamPower(team:Team){const units=this.actors.filter(a=>a.team===team);const generation=units.reduce((n,a)=>n-Math.min(0,catalog[a.kind].power),0),use=units.reduce((n,a)=>n+Math.max(0,catalog[a.kind].power),0);return {generation,use,online:this.sandbox||generation>=use};}
 isPowered(a:Actor){return catalog[a.kind].power<=0||this.teamPower(a.team).online;}
 /** Ends a move order. Blocked time belongs to the order, so it ends with it. */
 private clearOrder(a:Actor){a.targetX=undefined;a.targetY=undefined;a.path=undefined;a.blockedMs=0;}
 private orderMove(a:Actor,x:number,y:number){delete a.formationId;if(a.targetX!==undefined&&Math.hypot(a.targetX-x,a.targetY!-y)<28)return;a.blockedMs=0;a.targetX=x;a.targetY=y;a.path=this.findPath(a,x,y);if(!a.path.length)this.clearOrder(a);}
 private baseVisionRadius(a:Actor){const domain=catalog[a.kind].domain;if(a.kind==='radar')return this.isPowered(a)?430:0;if(domain==='aircraft')return 300*a.sensorCondition;if(domain==='vehicle')return 225*a.sensorCondition;if(domain==='naval')return 190*a.sensorCondition;if(domain==='infantry')return (a.kind==='sniper'?245:165)*a.sensorCondition;if(domain==='structure')return a.kind==='command'?190:125;return 0;}
 private visionRadius(a:Actor){return this.baseVisionRadius(a)*(a.kind==='radar'?1:weatherVisibility(weatherAt(this.tick).rain));}
 isVisibleTo(team:Team,target:Actor){return this.actors.some(source=>source.team===team&&!source.embarkedIn&&this.isPowered(source)&&Math.hypot(source.x-target.x,source.y-target.y)<=this.visionRadius(source)&&lineOfSight(source,target,source.kind==='radar'?18:footprint(source.kind).height,footprint(target.kind).height));}
 terrainFor(kind:Kind,x:number,y:number):{type:TerrainType;slope:number;speedFactor:number}{const domain=catalog[kind].domain,roadEligible=domain==='vehicle'||domain==='infantry';const onRoad=roadEligible&&this.actors.some(a=>a.kind==='road'&&Math.hypot(a.x-x,a.y-y)<28);const type=onRoad?'road':terrainAt(x,y);return {type,slope:terrainSlope(x,y),speedFactor:terrainSpeedFactor(kind,type,terrainSlope(x,y))*(onRoad?1.18:1)*rideFactor(kind,type,terrainSlope(x,y))*wetMobility(kind,type,weatherAt(this.tick).rain)};}
 /** Terrain memory: once any cell is seen it stays revealed (hostiles still need live sight via isVisibleTo). */
 explored:Uint8Array;
 revealExplored(){for(const v of this.visionSources){const c0=Math.max(0,Math.floor((v.x-v.radius)/FOG_CELL)),c1=Math.min(this.fog.cols-1,Math.floor((v.x+v.radius)/FOG_CELL)),r0=Math.max(0,Math.floor((v.y-v.radius)/FOG_CELL)),r1=Math.min(this.fog.rows-1,Math.floor((v.y+v.radius)/FOG_CELL));for(let r=r0;r<=r1;r++)for(let c=c0;c<=c1;c++)if(Math.hypot((c+.5)*FOG_CELL-v.x,(r+.5)*FOG_CELL-v.y)<v.radius)this.explored[r*this.fog.cols+c]=1;}}
 isExplored(x:number,y:number){const c=Math.floor(x/FOG_CELL),r=Math.floor(y/FOG_CELL);return c>=0&&r>=0&&c<this.fog.cols&&r<this.fog.rows&&this.explored[r*this.fog.cols+c]===1;}
 get visionSources(){if(this.sandbox)return [{x:this.terrain.width/2,y:this.terrain.height/2,radius:2000*SIZE_SCALE[this.size]}];return this.actors.filter(a=>a.team==='blue'&&!a.embarkedIn).map(a=>({x:a.x,y:a.y,radius:this.visionRadius(a)}));}
 get visibleActors(){if(this.sandbox)return this.actors;return this.actors.filter(a=>a.team==='blue'||this.isVisibleTo('blue',a));}
 get visibleProjectiles(){return this.projectiles.filter(p=>p.team==='blue'||this.visionSources.some(v=>Math.hypot(v.x-p.x,v.y-p.y)<v.radius));}
 get visibleEffects(){return this.effects.filter(e=>this.visionSources.some(v=>Math.hypot(v.x-e.x,v.y-e.y)<v.radius));}

 /** Overlap blocking: a step is refused only if it would START overlapping a mobile ground/naval unit; a unit that already overlaps another may keep moving, so it can separate. */
 private startsOverlap(a:Actor,b:Actor,x:number,y:number,angle:number){return b.id!==a.id&&!b.embarkedIn&&b.hp>0&&Math.abs(b.x-x)<COLLISION_REACH&&Math.abs(b.y-y)<COLLISION_REACH&&catalog[b.kind].speed>0&&catalog[b.kind].domain!=='aircraft'&&overlaps({...a,x,y,angle},b)&&!overlaps(a,b);}
 private cellRefuses(a:Actor,x:number,y:number){return this.cellBlocked(x,y,a.kind,a.id)&&!this.cellBlocked(a.x,a.y,a.kind,a.id);}
 private movementClear(a:Actor,x:number,y:number,angle:number){
 if(catalog[a.kind].domain==='aircraft')return true;
 return !this.cellRefuses(a,x,y)&&!this.actors.some(b=>this.startsOverlap(a,b,x,y,angle));
 }
 private blockedWindow(a:Actor){return 1200+(a.id%5)*120;}
 /**
  * Called on every step a unit's move is refused, with the refused step. blockedMs is the only state: it grows by one step while a
  * move is refused and is paid back by real progress on free steps (see freed). Contact wedge: two units touching with less than a
  * pivot's room (a vehicle turns while it drives, so even a slight turn swings a corner into its neighbour) refuse every step in
  * both directions; re-planning cannot help, because the obstacle is not on the route. So once blockedMs reaches a full window
  * (1.2 s plus a per-id offset of up to 0.48 s) every refused step also BACKS OFF (see backOff), which opens the room to pivot;
  * each time blockedMs crosses another window the route is re-planned around the other units; and at BLOCKED_GIVE_UP_WINDOWS
  * windows the order is dropped, and a blue unit other than a harvester (which re-issues its own orders) says so in the message slot.
  */
 private refused(a:Actor,x:number,y:number,angle:number,dt:number){
  a.velocity=0;const before=a.blockedMs??0,window=this.blockedWindow(a);a.blockedMs=before+dt;
  const attempt=Math.floor(a.blockedMs/window);
  if(attempt>=1)this.backOff(a,x,y,angle,dt);
  if(attempt===Math.floor(before/window))return;
  if(attempt>=BLOCKED_GIVE_UP_WINDOWS){this.clearOrder(a);if(a.team==='blue'&&a.kind!=='harvester')this.message=`${catalog[a.kind].label} could not reach its destination.`;return;}
  const route=this.findPath(a,a.targetX!,a.targetY!,true);if(route.length)a.path=route;
 }
 /**
  * A free step of `travel` units. Below one window blockedMs resets, as a unit that was only jostled has recovered. Once in recovery
  * (at or past a window) only a step at half the unit's reference speed or better pays back one step of blocked time: a unit that
  * backs off, creeps forward and is refused again keeps backing off instead of waiting out another window, and one that creeps on
  * the spot, enclosed by idle units, still reaches the give-up. The reference is the lower of its speed and what its acceleration
  * reaches by the middle of a waypoint hop (it stops at every waypoint), so slow-accelerating ships can pay back too.
  */
 private freed(a:Actor,dt:number,travel:number,speed:number){
  const blocked=a.blockedMs??0;if(blocked<this.blockedWindow(a)){a.blockedMs=0;return;}
  const reference=Math.min(speed,Math.sqrt(2*mobilityFor(a.kind).acceleration*WAYPOINT_HALF_HOP));
  if(travel>=reference*.5*dt/1000)a.blockedMs=blocked-dt;
 }
 /**
  * Back off: creep at half speed straight away from whatever the refused step would have run into, units and structures alike
  * (the sum of the unit vectors from each of them), if that creep itself runs into nothing new. Moving away along that line
  * cannot create contact with what it is leaving. Deterministic, no randomness, never a jump: one creep per simulation step.
  */
 private backOff(a:Actor,x:number,y:number,angle:number,dt:number){
  let ax=0,ay=0;
  for(const b of this.actors)if(this.startsOverlap(a,b,x,y,angle)||b.id!==a.id&&this.structureBlocks(b,x,y)){const d=Math.hypot(a.x-b.x,a.y-b.y)||1;ax+=(a.x-b.x)/d;ay+=(a.y-b.y)/d;}
  const length=Math.hypot(ax,ay),creep=this.movementSpeed(a)*.5*dt/1000;if(length<1e-6||!(creep>0))return;
  const nx=a.x+ax/length*creep,ny=a.y+ay/length*creep;
  if(this.movementClear(a,nx,ny,a.angle)){a.x=nx;a.y=ny;}
 }
 private cellBlocked(x:number,y:number,kind:Kind,ignoreId:number,structures:readonly Actor[]=this.actors){
  const domain=catalog[kind].domain;
  if(x<EDGE||x>this.terrain.width-EDGE||y<EDGE||y>this.terrain.height-EDGE)return true;
  if(domain==='naval') { if(y<this.terrain.coast.water+10)return true; }
  else if(domain!=='aircraft'&&kind!=='amphibious'&&y>this.terrain.coast.shore-1)return true;
  if(domain==='aircraft')return false;
  return structures.some(o=>o.id!==ignoreId&&this.structureBlocks(o,x,y));
 }
 /** A structure or wall keeps ground units out of a circle around its centre. */
 private isObstacle(o:Actor){return !o.embarkedIn&&(catalog[o.kind].domain==='structure'||o.kind==='wall');}
 private structureBlocks(o:Actor,x:number,y:number){return this.isObstacle(o)&&Math.hypot(o.x-x,o.y-y)<(o.kind==='command'?48:o.kind==='wall'?22:34);}
 /**
  * The blocked-cell test of one route search: terrain and structures, and when `dynamic` also the mobile ground/naval units the route must go
  * around. The actor lists do not change during a search, so they are filtered once here, not per node.
  */
 private pathBlocker(a:Actor,dynamic:boolean):(x:number,y:number)=>boolean{
  const structures=this.actors.filter(o=>o.id!==a.id&&this.isObstacle(o));
  const overlapping=dynamic?blockerIndex(a,this.actors.filter(b=>b.id!==a.id&&!b.embarkedIn&&b.hp>0&&catalog[b.kind].speed>0&&catalog[b.kind].domain!=='aircraft')):null;
  return (x,y)=>this.cellBlocked(x,y,a.kind,a.id,structures)||(overlapping!==null&&overlapping(x,y));
 }
 private findPath(a:Actor,tx:number,ty:number,dynamic=false){
  const step=PATH_STEP,{cols,rows}=this.path,sx=Math.max(0,Math.min(cols-1,Math.round(a.x/step))),sy=Math.max(0,Math.min(rows-1,Math.round(a.y/step)));let gx=Math.max(0,Math.min(cols-1,Math.round(tx/step))),gy=Math.max(0,Math.min(rows-1,Math.round(ty/step)));
  if(catalog[a.kind].domain==='aircraft')return [{x:tx,y:ty}];
  const blocked=this.pathBlocker(a,dynamic);
  if(blocked(gx*step,gy*step)){let found=false;for(let r=1;r<=5&&!found;r++)for(let dy=-r;dy<=r&&!found;dy++)for(let dx=-r;dx<=r&&!found;dx++){if(Math.abs(dx)!==r&&Math.abs(dy)!==r)continue;const nx=gx+dx,ny=gy+dy;if(nx>=0&&ny>=0&&nx<cols&&ny<rows&&!blocked(nx*step,ny*step)){gx=nx;gy=ny;found=true;}}}
  const key=(x:number,y:number)=>`${x},${y}`,heuristic=(x:number,y:number)=>{const dx=Math.abs(gx-x),dy=Math.abs(gy-y),lo=Math.min(dx,dy),hi=Math.max(dx,dy);return (hi+(Math.SQRT2-1)*lo)*.5;},open=new PriorityQueue<{x:number;y:number;g:number;f:number}>(),came=new Map<string,string>(),cost=new Map<string,number>([[key(sx,sy),0]]),closed=new Set<string>();
  open.push({x:sx,y:sy,g:0,f:heuristic(sx,sy)},heuristic(sx,sy));
  const dirs=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  while(open.length){const cur=open.pop()!,ck=key(cur.x,cur.y);if(closed.has(ck))continue;closed.add(ck);if(cur.x===gx&&cur.y===gy){const path:{x:number;y:number}[]=[];let k=ck;while(k!==key(sx,sy)){const [px,py]=k.split(',').map(Number);path.push({x:px*step,y:py*step});k=came.get(k)!;if(!k)break;}return path.length?path.reverse():[{x:gx*step,y:gy*step}];}for(const [dx,dy] of dirs){const nx=cur.x+dx,ny=cur.y+dy,nk=key(nx,ny);if(nx<0||ny<0||nx>=cols||ny>=rows||closed.has(nk))continue;const wx=nx*step,wy=ny*step;if(blocked(wx,wy))continue;if(dx&&dy&&(blocked(cur.x*step+dx*step,cur.y*step)||blocked(cur.x*step,cur.y*step+dy*step)))continue;const terrainCost=1/this.terrainFor(a.kind,wx,wy).speedFactor;if(!Number.isFinite(terrainCost))continue;const ng=cur.g+(dx&&dy?1.414:1)*terrainCost;if(ng>=(cost.get(nk)??Infinity))continue;cost.set(nk,ng);came.set(nk,ck);open.push({x:nx,y:ny,g:ng,f:ng+heuristic(nx,ny)},ng+heuristic(nx,ny));}}
  return [];
 }
 loadSelected(){const transports=this.actors.filter(a=>a.team==='blue'&&a.selected&&['apc','transport','landingCraft'].includes(a.kind));const passengers=this.actors.filter(a=>a.team==='blue'&&a.selected&&!transports.includes(a)&&!a.embarkedIn&&catalog[a.kind].domain==='infantry');let loaded=0;for(const t of transports){const cap=t.kind==='apc'?1:t.kind==='transport'?4:50;for(const p of passengers){if(t.cargoIds.length>=cap)break;if(p.embarkedIn||Math.hypot(p.x-t.x,p.y-t.y)>90)continue;delete p.formationId;this.clearOrder(p);p.velocity=0;p.embarkedIn=t.id;p.selected=false;t.cargoIds.push(p.id);loaded++;}}this.message=loaded?`${loaded} infantry unit(s) embarked.`:'No eligible infantry nearby, or transport capacity reached.';}
 unloadSelected(){let unloaded=0;for(const t of this.actors.filter(a=>a.team==='blue'&&a.selected&&['apc','transport','landingCraft'].includes(a.kind))){for(const id of t.cargoIds){const p=this.actors.find(a=>a.id===id);if(p){delete p.embarkedIn;p.x=t.x+28+(unloaded%3)*12;p.y=t.y+26+Math.floor(unloaded/3)*12;p.selected=true;unloaded++;}}t.cargoIds=[];}this.message=unloaded?`${unloaded} unit(s) disembarked.`:'Selected transports are empty.';}
 get power(){return this.powerGeneration-this.powerUse} get powerUse(){return this.teamPower('blue').use} get powerGeneration(){return this.teamPower('blue').generation} get powerOnline(){return this.teamPower('blue').online}
 has(k:Kind){return this.actors.some(a=>a.team==='blue'&&a.kind===k)}
 prerequisites(k:Kind){const req=catalog[k].requires;return this.sandbox||!req||this.has(req)}
 canAfford(cost:number){return this.sandbox||this.credits>=cost;}
 charge(cost:number){if(!this.sandbox)this.credits-=cost;}
 buy(k:Kind){const s=catalog[k];if(this.placement&&(s.domain==='structure'||s.domain==='infrastructure'))this.cancelPlacement();if(!this.canAfford(s.cost)){this.message='Insufficient requisition credits.';return;}if(!this.prerequisites(k)){this.message=`Requires ${catalog[s.requires!].label}.`;return;}const producer=producerKinds[s.domain];if(!this.sandbox&&producer&&!this.has(producer)){this.message=`Requires ${catalog[producer].label}.`;return;}this.charge(s.cost);const duration=this.sandbox?0:s.domain==='structure'||s.domain==='infrastructure'?0:s.domain==='infantry'?2400:s.domain==='vehicle'?5200:s.domain==='aircraft'?6500:7600;if(duration){this.buildQueue.push({kind:k,remaining:duration,total:duration});this.message=`${s.label} added to production queue.`;}else{this.placement=k;this.message=this.sandbox?`Placing ${s.label}${this.placementTeam==='red'?' (HOSTILE)':''}: click to place as many as you like${lineKinds[k]?', or drag to lay a line':''}. RMB or ESC stops.`:`Place ${s.label}: click an open position${lineKinds[k]?' or drag to lay a line':''}. RMB or ESC cancels and refunds.`;}}
 placementError(k:Kind,x:number,y:number):string|null{const s=catalog[k];if(x<0||y<0||x>this.terrain.width||y>this.terrain.height)return 'Outside the battlefield.';if(!this.sandbox){const base=this.actors.find(a=>a.team==='blue'&&a.kind==='command');if(!base)return 'Command headquarters required for construction.';if(Math.hypot(x-base.x,y-base.y)>500)return 'Construction site is beyond command radius.';}if(s.speed>0&&terrainSpeedFactor(k,terrainAt(x,y))<=0)return `${s.label} cannot deploy on ${terrainLabel(terrainAt(x,y)).toLowerCase()}.`;if(this.actors.some(a=>Math.hypot(a.x-x,a.y-y)<(s.domain==='infrastructure'?18:s.speed>0?16:45)))return 'Construction site obstructed.';if(k==='shipyard'&&y<this.terrain.coast.water-10)return 'Naval Yard must be placed along the southern coastline.';return null;}
 place(x:number,y:number){if(!this.placement)return;const k=this.placement,error=this.placementError(k,x,y);if(error){this.message=error;return;}this.spawn(k,this.sandbox?this.placementTeam:'blue',x,y);if(this.sandbox){this.message=`${catalog[k].label} placed. Click again to place another; RMB or ESC stops.`;return;}this.placement=null;this.message=`${catalog[k].label} construction complete.`;}
 /** Lays a line of segments for road/wall/pipe placement. The first segment was paid by buy(); each further segment is charged as it is laid. */
 placeLine(x0:number,y0:number,x1:number,y1:number){const k=this.placement;if(!k)return;const spacing=lineKinds[k];if(!spacing){this.place(x0,y0);return;}const s=catalog[k],segments=lineSegments(x0,y0,x1,y1,spacing);let built=0,blocked=0,firstError:string|null=null;for(const p of segments){const error=this.placementError(k,p.x,p.y);if(error){blocked++;firstError??=error;continue;}if(built>0){if(!this.canAfford(s.cost))break;this.charge(s.cost);}this.spawn(k,this.sandbox?this.placementTeam:'blue',p.x,p.y).angle=p.angle;built++;}if(!built){this.message=firstError??'Construction site obstructed.';return;}const unfunded=segments.length-built-blocked;if(!this.sandbox)this.placement=null;this.message=`${built} × ${s.label} laid.${blocked?` ${blocked} obstructed.`:''}${unfunded?` ${unfunded} unfunded — insufficient credits.`:''}`;}
 cancelPlacement(){if(!this.placement)return;const s=catalog[this.placement];this.placement=null;if(this.sandbox){this.message=`Stopped placing ${s.label}.`;return;}this.credits+=s.cost;this.message=`${s.label} order cancelled. ◆ ${s.cost} refunded.`;}
 command(x:number,y:number){if(this.placement){this.place(x,y);return;}const selected=this.actors.filter(a=>a.team==='blue'&&a.selected&&a.hp>0&&catalog[a.kind].speed>0&&!a.embarkedIn);for(const group of ['ground','aircraft','naval']){const members=selected.filter(a=>{const d=catalog[a.kind].domain;return (d==='aircraft'||d==='naval'?d:'ground')===group;}).map(a=>({...a,radius:Math.hypot(footprint(a.kind).length,footprint(a.kind).width)/2}));const {width,height,coast}=this.terrain,goal={x:Math.max(32,Math.min(width-56,x)),y:Math.max(group==='naval'?coast.water+36:32,Math.min(group==='ground'?coast.shore-36:height-36,y))};const formationId=this.nextId++;const plans=assignFormation(members,goal,(a,p)=>{if(this.cellBlocked(p.x,p.y,a.kind,a.id)||this.terrainFor(a.kind,p.x,p.y).speedFactor<=0)return [];return this.findPath(a,p.x,p.y);});for(const a of selected.filter(a=>members.some(m=>m.id===a.id))){const path=plans.get(a.id);a.formationId=path&&members.length>1?formationId:undefined;a.path=path;a.targetX=path?.at(-1)?.x;a.targetY=path?.at(-1)?.y;a.blockedMs=0;if(!path)a.velocity=0;}}}

 selectById(id:number,add=false){if(!add)this.actors.forEach(a=>a.selected=false);const hit=this.actors.find(a=>a.id===id&&a.team==='blue'&&!a.embarkedIn);if(hit)hit.selected=true;}
 selectAt(x:number,y:number,add=false){if(!add)this.actors.forEach(a=>a.selected=false);const hit=[...this.actors].reverse().find(a=>a.team==='blue'&&Math.hypot(a.x-x,a.y-y)<(catalog[a.kind].domain==='structure'?40:27));if(hit)hit.selected=true;}
 selectAll(){this.actors.forEach(a=>a.selected=a.team==='blue'&&combat(a.kind)&&catalog[a.kind].domain!=='structure');}
 selectInRect(x:number,y:number,w:number,h:number){this.selectInArea(a=>a.x>=x&&a.x<=x+w&&a.y>=y&&a.y<=y+h);}
 /** Box selection of mobile friendly units; `contains` tests the unit (the UI projects where it is drawn, so camera rotation, tilt and aircraft height are respected). */
 selectInArea(contains:(a:Actor)=>boolean,add=false){if(!add)this.actors.forEach(a=>a.selected=false);this.actors.forEach(a=>{if(a.team==='blue'&&!a.embarkedIn&&catalog[a.kind].speed>0&&contains(a))a.selected=true;});}
 nextBattle(){if(this.battleResult!=='blue')return false;this.projectiles=[];this.effects=[];this.battleNumber++;this.enemyCredits+=this.enemyQueue.reduce((sum,job)=>sum+catalog[job.kind].cost,0);this.enemyQueue=[];this.battleResult=null;const scale=1+Math.min(.8,this.campaignWins*.08);this.spawn('command','red',1050,650);this.spawn('power','red',950,650);this.spawn('factory','red',940,540);this.spawn('mainTank','red',850,640);this.spawn('rocket','red',890,620);if(this.battleNumber%2===0){this.spawn('airfield','red',1000,770);this.spawn('fighter','red',920,610);}if(this.battleNumber%3===0){this.spawn('shipyard','red',1120,790);this.spawn('destroyer','red',1030,830);}for(const a of this.actors.filter(a=>a.team==='red'&&catalog[a.kind].domain!=='structure')){a.hp*=scale;a.maxHp*=scale;}this.running=true;this.message=`OPERATION ${this.battleNumber} // hostile forces re-established. Veteran survivors retained.`;return true;}
 private movementSpeed(a:Actor){const s=catalog[a.kind],terrain=this.terrainFor(a.kind,a.x,a.y);return s.speed*(s.domain==='vehicle'&&a.fuel<=0?0:1)*terrain.speedFactor*(a.engineCondition<.35?.48:a.engineCondition<.65?.72:1)*(a.mobilityCondition<.4?.58:a.mobilityCondition<.7?.8:1);}
 step(dt:number=SIM_STEP_MS){if(!this.running)return;this.tick+=dt;if(!this.sandbox)this.revealExplored();for(const e of this.effects)e.remaining-=dt;this.effects=this.effects.filter(e=>e.remaining>0);const active=this.buildQueue[0];if(active){const k=active.kind,domain=catalog[k].domain,preferred=producerKinds[domain]!,b=this.actors.find(a=>a.team==='blue'&&a.kind===preferred);if(!b){this.buildQueue.shift();this.credits+=catalog[k].cost;this.message=`${catalog[k].label} production cancelled: ${catalog[preferred].label} lost. ◆ ${catalog[k].cost} refunded.`;}else if(this.powerOnline){active.remaining-=dt;if(active.remaining<=0){this.buildQueue.shift();this.spawn(k,'blue',b.x+70+(this.random()*40),b.y+(domain==='naval'?95:65));this.message=`${catalog[k].label} ready for deployment.`;}}}
 for(const a of this.actors.filter(a=>isLogistics(a.kind)&&a.hp>0&&!a.embarkedIn)){
 const capacity=a.kind==='supplyTruck'?supplyCapacity:repairCapacity;
 const depot=this.actors.filter(b=>b.hp>0&&b.team===a.team&&b.kind==='repair'&&this.isPowered(b)).sort((u,v)=>Math.hypot(u.x-a.x,u.y-a.y)-Math.hypot(v.x-a.x,v.y-a.y))[0];
 if(depot&&Math.hypot(depot.x-a.x,depot.y-a.y)<105)a.cargo=Math.min(capacity,a.cargo+dt*.025);
 if(a.targetX!==undefined)continue;
 if(a.cargo<1){if(depot)this.orderMove(a,depot.x+64,depot.y);continue;}
 const targets=this.actors.filter(b=>catalog[b.kind].domain==='vehicle'&&serviceNeed(a,b)>5).sort((u,v)=>serviceNeed(a,v)/(1+Math.hypot(v.x-a.x,v.y-a.y))-serviceNeed(a,u)/(1+Math.hypot(u.x-a.x,u.y-a.y))||u.id-v.id);
 const target=targets[0];if(!target)continue;
 if(Math.hypot(target.x-a.x,target.y-a.y)<=64)serviceVehicle(a,target,dt/1000);
 else {const angle=Math.atan2(a.y-target.y,a.x-target.x);this.orderMove(a,target.x+Math.cos(angle)*44,target.y+Math.sin(angle)*44);}
 }
 const caps=formationSpeedCaps(this.actors.filter(a=>a.hp>0&&!a.embarkedIn&&a.targetX!==undefined&&a.formationId!==undefined).map(a=>({id:a.id,formationId:a.formationId!,speed:this.movementSpeed(a),blockedMs:a.blockedMs??0})));
 for(const a of this.actors){if(a.embarkedIn)continue;if(a.targetX===undefined)delete a.formationId;const s=catalog[a.kind];if(a.fireLevel>0){a.hp-=dt/1000*a.fireLevel*3;a.fireLevel=Math.max(0,a.fireLevel-dt/1000*.035);}
 if(a.kind==='harvester'){const refinery=this.actors.filter(e=>e.team===a.team&&e.kind==='refinery').sort((u,v)=>Math.hypot(u.x-a.x,u.y-a.y)-Math.hypot(v.x-a.x,v.y-a.y))[0];if(isHarvesterFull(a.cargo)||a.returningOre){if(refinery){a.returningOre=true;this.orderMove(a,refinery.x+54,refinery.y+36);if(Math.hypot(a.x-refinery.x,a.y-refinery.y)<88){if(a.team==='blue')this.credits+=Math.round(a.cargo*2);else this.enemyCredits+=Math.round(a.cargo*2);this.message=`ORE DELIVERY // ${Math.round(a.cargo)} units processed for ${Math.round(a.cargo*2)} credits.`;a.cargo=0;a.returningOre=false;a.oreFieldId=undefined;this.clearOrder(a);}}}else{let field=this.oreFields.find(f=>f.id===a.oreFieldId&&f.remaining>0);if(!field){field=this.oreFields.filter(f=>f.remaining>0).sort((u,v)=>Math.hypot(u.x-a.x,u.y-a.y)-Math.hypot(v.x-a.x,v.y-a.y))[0];if(field){a.oreFieldId=field.id;}}if(field&&Math.hypot(a.x-field.x,a.y-field.y)>=38)this.orderMove(a,field.x,field.y);if(field&&Math.hypot(a.x-field.x,a.y-field.y)<38){this.clearOrder(a);const mined=Math.min(field.remaining,HARVESTER_CAPACITY-a.cargo,dt*.018);field.remaining-=mined;a.cargo+=mined;if(field.remaining<=0){a.oreFieldId=undefined;this.message='ORE DEPOSIT DEPLETED // Harvester searching for another field.';}}}}
 const previousX=a.x,previousY=a.y;
 if(a.targetX!==undefined){const waypoint=a.path?.[0]??{x:a.targetX,y:a.targetY!},dx=waypoint.x-a.x,dy=waypoint.y-a.y,d=Math.hypot(dx,dy),speed=Math.min(this.movementSpeed(a),caps.get(a.id)??Infinity);if(speed>0&&d<speed*dt/1000+3&&this.movementClear(a,waypoint.x,waypoint.y,a.angle)){a.x=waypoint.x;a.y=waypoint.y;a.velocity=0;this.freed(a,dt,Infinity,speed);if(a.path?.length)a.path.shift();if(!a.path?.length){this.clearOrder(a);delete a.formationId;}}else if(speed){const motion=integrateMotion({x:a.x,y:a.y,angle:a.angle,velocity:a.velocity??0},waypoint,speed,a.kind,dt);if(this.movementClear(a,motion.x,motion.y,motion.angle)){this.freed(a,dt,Math.hypot(motion.x-a.x,motion.y-a.y),speed);a.x=motion.x;a.y=motion.y;a.velocity=motion.velocity;}else{this.refused(a,motion.x,motion.y,motion.angle,dt);}if(this.movementClear(a,a.x,a.y,motion.angle))a.angle=motion.angle;}}
 if(s.domain==='vehicle'){a.travelDistance=(a.travelDistance??0)+Math.hypot(a.x-previousX,a.y-previousY);if(a.targetX===undefined)a.velocity=0;a.fuel=Math.max(0,a.fuel-dt/1000*Math.abs(a.velocity??0)/Math.max(1,s.speed)*.12);const depot=this.actors.find(e=>e.team===a.team&&e.kind==='repair'&&this.isPowered(e)&&Math.hypot(e.x-a.x,e.y-a.y)<105);if(depot){a.fuel=Math.min(100,a.fuel+dt/1000*3);a.ammo=Math.min(a.maxAmmo,a.ammo+dt/1000*2);a.secondaryAmmo=Math.min(a.maxSecondaryAmmo,a.secondaryAmmo+dt/1000*.8);}}
 if(s.domain==='aircraft'){a.fuel=Math.max(0,a.fuel-dt/1000*.32);if((a.fuel<22||(a.ammo<=0&&a.secondaryAmmo<=0))&&a.kind!=='transport'){const base=this.actors.filter(e=>e.team===a.team&&e.kind==='airfield').sort((u,v)=>Math.hypot(u.x-a.x,u.y-a.y)-Math.hypot(v.x-a.x,v.y-a.y))[0];if(base){a.targetX=base.x;a.targetY=base.y;a.path=[{x:base.x,y:base.y}];}}const field=this.actors.find(e=>e.team===a.team&&e.kind==='airfield'&&Math.hypot(e.x-a.x,e.y-a.y)<90);if(field){a.fuel=Math.min(100,a.fuel+dt/1000*2.2);a.ammo=Math.min(a.maxAmmo,a.ammo+dt/1000*1.4);a.secondaryAmmo=Math.min(a.maxSecondaryAmmo,a.secondaryAmmo+dt/1000*.45);}}
 else if(a.maxAmmo+a.maxSecondaryAmmo>0&&a.ammo<=0&&a.secondaryAmmo<=0){const supportKind=s.domain==='naval'?'shipyard':'repair';const support=this.actors.filter(e=>e.team===a.team&&e.kind===supportKind&&this.isPowered(e)).sort((u,v)=>Math.hypot(u.x-a.x,u.y-a.y)-Math.hypot(v.x-a.x,v.y-a.y))[0];if(support&&Math.hypot(support.x-a.x,support.y-a.y)<105){a.ammo=Math.min(a.maxAmmo,a.ammo+dt/1000*2.5);a.secondaryAmmo=Math.min(a.maxSecondaryAmmo,a.secondaryAmmo+dt/1000*.8);}else if(support){this.orderMove(a,support.x+36,support.y+24);}}
 if(catalog[a.kind].domain!=='structure' && catalog[a.kind].domain!=='infrastructure'){a.career.serviceMs+=dt; a.xp+=dt/1000*.25; const next=rankForXP(a.xp); if(next>a.rank){a.rank=next;a.career.lastPromotion=rankInfo(next).name;this.message=`PROMOTION: ${catalog[a.kind].label} advanced to ${rankInfo(next).name}.`;}}
 if(a.kind==='engineer'){const target=this.actors.find(e=>e.team!==a.team&&catalog[e.kind].domain==='structure'&&Math.hypot(e.x-a.x,e.y-a.y)<48);if(target){target.team=a.team;target.hp=Math.max(1,target.maxHp*.5);a.xp+=120;this.message=`STRUCTURE CAPTURED // ${catalog[target.kind].label} transferred to ${a.team.toUpperCase()} command.`;}}
 if(a.kind==='repair'&&this.isPowered(a)){const ally=this.actors.find(e=>e.team===a.team&&e.id!==a.id&&catalog[e.kind].domain!=='infrastructure'&&(e.hp<e.maxHp||e.engineCondition<1||e.mobilityCondition<1||e.weaponCondition<1||e.sensorCondition<1||e.fireLevel>0)&&Math.hypot(e.x-a.x,e.y-a.y)<105);if(ally){ally.hp=Math.min(ally.maxHp,ally.hp+dt/1000*9);for(const key of ['engineCondition','mobilityCondition','weaponCondition','sensorCondition'] as const)ally[key]=Math.min(1,ally[key]+dt/1000*.025);ally.fireLevel=Math.max(0,ally.fireLevel-dt/1000*.15);} }
 
 if(a.kind==='medic'&&this.random()<dt/800){const ally=this.actors.find(e=>e.team===a.team&&catalog[e.kind].domain==='infantry'&&e.hp<e.maxHp&&Math.hypot(e.x-a.x,e.y-a.y)<100);if(ally)ally.hp=Math.min(ally.maxHp,ally.hp+5);}
 if(s.range>0&&s.damage>0&&(!(s.domain==='structure')||this.isPowered(a))&&(a.ammo>0||a.secondaryAmmo>0)&&!(s.domain==='aircraft'&&a.fuel<=0)){a.cooldown-=dt;const detection=s.range*a.sensorCondition*(0.8+rankInfo(a.rank).aggression*0.12+a.career.aggression/500); /* Nearest visible engageable enemy in range; the first of equals wins, as minBy did. Cheap tests first; the costly visibility test only for a candidate that would replace the current best (all tests are pure, nothing moves during the scan). */let target:Actor|undefined,best=Infinity;for(const e of this.actors){if(e.embarkedIn||e.team===a.team||!canEngage(a.kind,e.kind))continue;const d=Math.hypot(e.x-a.x,e.y-a.y);if(!(d<detection)||(target!==undefined&&!(d<best)))continue;if(this.isVisibleTo(a.team,e)){target=e;best=d;}}if(target){a.turretAngle=Math.atan2(target.y-a.y,target.x-a.x);let weapon=weaponProfile(a.kind,target.kind);if(weapon.slot==='secondary'&&a.secondaryAmmo<=0)weapon=weaponProfile(a.kind);const available=weapon.slot==='secondary'?a.secondaryAmmo:a.ammo;if(a.cooldown<=0&&available<=0){const supportKind=s.domain==='aircraft'?'airfield':s.domain==='naval'?'shipyard':'repair';const support=this.actors.filter(e=>e.team===a.team&&e.kind===supportKind&&this.isPowered(e)).sort((u,v)=>Math.hypot(u.x-a.x,u.y-a.y)-Math.hypot(v.x-a.x,v.y-a.y))[0];if(support)this.orderMove(a,support.x+34,support.y+22);}if(a.cooldown<=0&&available>0&&(weapon.arcHeight>0||lineOfSight(a,target,footprint(a.kind).height,footprint(target.kind).height))){const profile=rankInfo(a.rank);const damage=s.damage*weaponMultiplier(a.kind,target.kind)*profile.damage*(0.85+profile.accuracy*.08+profile.morale*.07)*(0.9+a.career.discipline/500)*a.weaponCondition;this.projectiles.push(createProjectile(this.projectileId++,a,{...target,kind:target.kind},damage,weapon));if(weapon.slot==='secondary')a.secondaryAmmo=Math.max(0,a.secondaryAmmo-weapon.roundsPerShot);else a.ammo=Math.max(0,a.ammo-weapon.roundsPerShot);a.cooldown=(s.rate||1000)*profile.reload/Math.max(.35,a.weaponCondition);this.message=`${catalog[a.kind].label.toUpperCase()} FIRED // ${weapon.label.toUpperCase()} IN FLIGHT.`;}if(a.formationId===undefined&&s.speed>0&&s.domain!=='aircraft'&&s.domain!=='naval'&&Math.hypot(target.x-a.x,target.y-a.y)>s.range*.72){this.orderMove(a,target.x,target.y);}}}
 
 }
 // Advance rounds independently from firing units. Guided weapons update their aimpoint; unguided rounds preserve the firing solution.
 const survivors:Projectile[]=[];
 const actorsById=new Map(this.actors.map(a=>[a.id,a]));
 for(const shot of this.projectiles){const candidate=shot.targetId===null?undefined:actorsById.get(shot.targetId);const target=candidate&&candidate.hp>0&&!candidate.embarkedIn?candidate:undefined;const advanced=advanceProjectile(shot,dt,target?{x:target.x,y:target.y}:undefined);if(!advanced.impact){survivors.push(advanced.projectile);continue;}const impactTarget=target&&Math.hypot(target.x-shot.x,target.y-shot.y)<42?target:undefined;const victims=new Map<number,Actor>();if(impactTarget)victims.set(impactTarget.id,impactTarget);if(shot.splashRadius>0)for(const nearby of this.actors.filter(a=>a.team!==shot.team&&!a.embarkedIn&&Math.hypot(a.x-shot.x,a.y-shot.y)<=shot.splashRadius))victims.set(nearby.id,nearby);this.effects.push({x:shot.x,y:shot.y,radius:Math.max(8,shot.splashRadius||10),remaining:360,duration:360,ammo:shot.ammo});for(const victim of victims.values()){const shooter=actorsById.get(shot.shooterId);const zone=impactZone(shot.originX,shot.originY,victim.x,victim.y,victim.angle,shot.ammo);const armor=resolveArmor(victim.kind,zone,shot.penetration);const distance=Math.hypot(victim.x-shot.x,victim.y-shot.y);const falloff=shot.splashRadius>0?Math.max(.18,1-distance/shot.splashRadius):1;const mitigated=shot.damage*armor.damageFactor/Math.max(1,rankInfo(victim.rank).armor)*falloff;victim.hp-=mitigated;victim.career.damageTaken+=mitigated;if(shooter)shooter.career.damageDealt+=mitigated;const effects=subsystemDamage(zone,shot.ammo,armor.penetrated,mitigated);victim.mobilityCondition=Math.max(0,victim.mobilityCondition-effects.mobility);victim.engineCondition=Math.max(0,victim.engineCondition-effects.engine);victim.weaponCondition=Math.max(0,victim.weaponCondition-effects.weapon);victim.sensorCondition=Math.max(.12,victim.sensorCondition-effects.sensor);victim.fireLevel=Math.min(1,victim.fireLevel+effects.fire);if(victim.hp<=0&&shooter){shooter.kills++;shooter.xp+=140;shooter.career.aggression=Math.min(100,shooter.career.aggression+1.5);shooter.career.accuracy=Math.min(100,shooter.career.accuracy+.8);const promoted=rankForXP(shooter.xp);if(promoted>shooter.rank){shooter.rank=promoted;shooter.career.lastPromotion=rankInfo(promoted).name;this.message=`PROMOTION: ${catalog[shooter.kind].label} is now ${rankInfo(promoted).name}.`;}awardMedals(shooter.career,shooter.kills,shooter.xp);}}
 }
 this.projectiles=survivors;
 const before=this.actors.length;this.actors=this.actors.filter(a=>a.hp>0);const livingIds=new Set(this.actors.map(a=>a.id));this.actors=this.actors.filter(a=>!a.embarkedIn||livingIds.has(a.embarkedIn));for(const a of this.actors)a.cargoIds=a.cargoIds.filter(id=>this.actors.some(p=>p.id===id));if(this.actors.length<before){for(const survivor of this.actors.filter(a=>a.team==='blue'&&catalog[a.kind].domain!=='structure'&&catalog[a.kind].domain!=='infrastructure')){survivor.career.discipline=Math.min(100,survivor.career.discipline+0.2);}}
 const blueHQ=this.actors.some(a=>a.team==='blue'&&a.kind==='command'),redHQ=this.actors.some(a=>a.team==='red'&&a.kind==='command');if(!this.sandbox&&(!blueHQ||!redHQ)){const winner=blueHQ?'blue':'red';for(const a of this.actors.filter(a=>a.team===winner&&catalog[a.kind].domain!=='structure'&&catalog[a.kind].domain!=='infrastructure')){a.career.battlesSurvived++;a.xp+=180;const r=rankForXP(a.xp);if(r>a.rank){a.rank=r;a.career.lastPromotion=rankInfo(r).name;}awardMedals(a.career,a.kills,a.xp);}this.message=winner==='blue'?'THEATER VICTORY // surviving forces credited with a campaign battle.':'THEATER LOST // surviving enemy forces credited with a campaign battle.';this.battleResult=winner;if(winner==='blue')this.campaignWins++;this.running=false;}if(this.running&&!this.sandbox)this.advanceEnemyQueue(dt);if(this.running&&!this.sandbox&&this.tick>14000&&this.tick%9500<dt){this.planEnemy();}
 }
 private enemySite(base:Actor,kind:Kind){
 const mobile=catalog[kind].speed>0;
 return Array.from({length:48},(_,i)=>{const r=(mobile?55:100)+Math.floor(i/12)*65,t=i%12*Math.PI/6;return {x:base.x+Math.cos(t)*r,y:base.y+Math.sin(t)*r};}).find(p=>p.x>65&&p.x<this.terrain.width-65&&p.y>65&&p.y<this.terrain.coast.shore-41&&!this.actors.some(a=>!a.embarkedIn&&Math.hypot(a.x-p.x,a.y-p.y)<(mobile?45:85)));
 }
 private advanceEnemyQueue(dt:number){
 const job=this.enemyQueue[0];if(!job)return;
 const producer=this.actors.find(a=>a.id===job.producerId&&a.team==='red'&&a.hp>0);
 if(!producer){this.enemyCredits+=catalog[job.kind].cost;this.enemyQueue.shift();return;}
 if(producer.kind!=='command'&&!this.isPowered(producer))return;
 job.remaining=Math.max(0,job.remaining-dt);if(job.remaining>0)return;
 const site=this.enemySite(producer,job.kind);if(!site)return;
 this.spawn(job.kind,'red',site.x,site.y);this.enemyQueue.shift();
 }
 private planEnemy(){
 const red=this.actors.filter(a=>a.team==='red'&&a.hp>0),base=red.find(a=>a.kind==='command');if(!base)return;
 const has=(k:Kind)=>red.some(a=>a.kind===k),power=this.teamPower('red');
 let kind:Kind=power.generation<power.use+45?'power':!has('refinery')?'refinery':!has('factory')?'factory':!has('harvester')?'harvester':!has('repair')?'repair':!has('supplyTruck')?'supplyTruck':!has('recoveryVehicle')?'recoveryVehicle':this.actors.some(a=>a.team==='blue'&&catalog[a.kind].domain==='aircraft')?(has('radar')?'flak':!has('barracks')?'barracks':'radar'):'lightTank';
 /** Anti-deadlock: with no refinery-harvester pair nothing replenishes the credits, so an item it cannot afford now never will be; build a combat unit instead of waiting forever. */
 const earning=has('refinery')&&has('harvester');
 if(!earning&&this.enemyCredits<catalog[kind].cost)kind='lightTank';
 const item=catalog[kind],producer=item.domain==='structure'?base:red.find(a=>a.kind==='factory');
 if(!this.enemyQueue.length&&producer&&this.enemyCredits>=item.cost&&(!item.requires||has(item.requires))){const site=this.enemySite(producer,kind);if(site){this.enemyCredits-=item.cost;this.enemyQueue.push({kind,remaining:Math.max(1500,item.cost*5),producerId:producer.id,...site});}}
 const objective=this.actors.find(a=>a.team==='blue'&&a.kind==='command');if(objective)for(const a of red.filter(a=>catalog[a.kind].domain==='vehicle'&&a.kind!=='harvester'&&!isLogistics(a.kind)))this.orderMove(a,objective.x+80,objective.y+40);
 }
}
