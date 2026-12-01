import type {Kind,Team} from './engine';

export type AmmoType='small-arms'|'apfsds'|'heat'|'autocannon'|'he'|'he-frag'|'rocket'|'guided-missile'|'flak'|'torpedo';
export interface WeaponProfile {ammo:AmmoType;label:string;slot:'primary'|'secondary';roundsPerShot:number;muzzleVelocity:number;penetration:number;splashRadius:number;guided:boolean;arcHeight:number;visual:'tracer'|'shell'|'rocket'|'missile'|'torpedo'}
export interface Projectile {id:number;shooterId:number;team:Team;sourceKind:Kind;targetId:number|null;weaponSlot:'primary'|'secondary';x:number;y:number;originX:number;originY:number;targetX:number;targetY:number;heading:number;speed:number;damage:number;ammo:AmmoType;penetration:number;splashRadius:number;guided:boolean;arcHeight:number;roundsUsed:number;elapsed:number;flightMs:number;visual:WeaponProfile['visual']}
export interface ArmorResult {zone:'front'|'side'|'rear'|'roof';armor:number;penetrated:boolean;damageFactor:number}
export interface SubsystemDamage {mobility:number;engine:number;weapon:number;sensor:number;fire:number}
export interface ImpactEffect {x:number;y:number;radius:number;remaining:number;duration:number;ammo:AmmoType}

const profile=(ammo:AmmoType,label:string,muzzleVelocity:number,penetration:number,splashRadius:number,guided=false,arcHeight=0,visual:WeaponProfile['visual']='tracer',slot:WeaponProfile['slot']='primary',roundsPerShot=1):WeaponProfile=>({ammo,label,slot,roundsPerShot,muzzleVelocity,penetration,splashRadius,guided,arcHeight,visual});
const weapons:Partial<Record<Kind,WeaponProfile>>={
 rifle:profile('small-arms','5.56 / 7.62 mm small arms',850,8,0,false,0,'tracer','primary',3),sniper:profile('small-arms','Precision rifle projectile',900,12,0,false,0,'tracer','primary',1),rocket:profile('heat','Shoulder-fired anti-armor rocket',320,78,12,false,12,'rocket'),antiAir:profile('guided-missile','Man-portable guided air-defense missile',560,68,8,true,10,'missile'),
 flamethrower:profile('he-frag','Incendiary stream',115,4,8,false,0,'tracer'),grenadier:profile('he-frag','40 mm high-explosive grenade',260,18,28,false,35,'shell'),
 scout:profile('autocannon','Remote weapon station / machine gun',820,16,0,false,0,'tracer','primary',5),apc:profile('autocannon','M242 25 mm Bushmaster chain gun',980,28,5,false,0,'tracer','primary',5),lightTank:profile('apfsds','105 mm kinetic-energy projectile',650,82,0,false,0,'shell'),mainTank:profile('apfsds','120 mm APFSDS',720,96,0,false,0,'shell'),
 siege:profile('rocket','Guided/unguided artillery rocket',285,74,46,false,65,'rocket'),artillery:profile('he','155 mm high-explosive artillery shell',260,24,58,false,92,'shell'),flak:profile('flak','Proximity-fuzed anti-air burst',900,22,24,false,0,'tracer','primary',8),harvester:profile('autocannon','Defensive machine gun',760,10,0,false,0,'tracer','primary',5),amphibious:profile('autocannon','Amphibious assault weapon station',760,18,8,false,0,'tracer','primary',5),
 fighter:profile('autocannon','M61A1 20 mm six-barrel cannon',1050,32,2,false,0,'tracer'),bomber:profile('autocannon','GAU-8/A 30 mm seven-barrel cannon',1000,48,4,false,0,'tracer'),helicopter:profile('autocannon','M230 30 mm chain gun',760,24,4,false,0,'tracer'),gunship:profile('autocannon','Aircraft cannon / gun system',880,24,12,false,0,'tracer','primary',40),
 patrolBoat:profile('autocannon','Naval autocannon',780,22,8,false,0,'tracer','primary',5),destroyer:profile('he','5-inch naval gun projectile',680,42,24,false,28,'shell'),submarine:profile('torpedo','Mk 48 heavyweight torpedo',220,90,38,true,0,'torpedo'),cruiser:profile('he','Naval gun / high-explosive shell',520,38,58,false,95,'shell'),
 turret:profile('apfsds','Autocannon / anti-armor turret burst',640,48,0,false,0,'tracer','primary',5),sam:profile('guided-missile','Surface-to-air guided missile',680,76,18,true,16,'missile'),bunker:profile('small-arms','Emplaced machine-gun burst',760,10,0,false,0,'tracer','primary',5)
};
const structures=new Set<Kind>(['command','power','advancedPower','refinery','barracks','factory','airfield','shipyard','radar','repair','tech','turret','sam','bunker']);
const vehicles=new Set<Kind>(['scout','apc','lightTank','mainTank','siege','artillery','flak','harvester','amphibious','recoveryVehicle','supplyTruck']);
const aircraft=new Set<Kind>(['fighter','bomber','helicopter','gunship','transport']);
export function weaponProfile(kind:Kind,targetKind?:Kind):WeaponProfile{
 const armored=!!targetKind&&(vehicles.has(targetKind)||structures.has(targetKind));
 if(kind==='apc'&&armored)return profile('heat','TOW-class anti-tank guided missile',300,86,12,true,10,'missile','secondary');
 if(kind==='fighter'&&targetKind&&aircraft.has(targetKind))return profile('guided-missile','Air-to-air guided missile',820,74,14,true,12,'missile','secondary');
 if(kind==='fighter')return profile('autocannon','M61A1 20 mm cannon burst',1050,32,2,false,0,'tracer','primary',15);
 if(kind==='bomber'&&targetKind&&structures.has(targetKind))return profile('he','Air-delivered bomb / precision strike store',360,38,64,false,90,'shell','secondary');
 if(kind==='bomber')return profile('autocannon','GAU-8/A 30 mm API / HEI cannon burst',1000,48,4,false,0,'tracer','primary',30);
 if(kind==='helicopter'&&armored)return profile('guided-missile','AGM-114 Hellfire class guided missile',425,88,12,true,14,'missile','secondary');
 if(kind==='helicopter')return profile('autocannon','M230 30 mm chain-gun burst',760,24,4,false,0,'tracer','primary',10);
 if(kind==='submarine'&&targetKind&&structures.has(targetKind))return profile('guided-missile','Tomahawk land-attack missile',240,68,48,true,36,'missile','secondary');
 if(kind==='destroyer'&&targetKind==='submarine')return profile('guided-missile','Anti-submarine guided weapon',480,76,22,true,14,'missile','secondary');
 if(kind==='destroyer'&&targetKind&&aircraft.has(targetKind))return profile('guided-missile','Shipborne surface-to-air missile',720,74,18,true,18,'missile','secondary');
 if(kind==='cruiser'&&targetKind&&aircraft.has(targetKind))return profile('guided-missile','Shipborne area-air-defense missile',760,82,20,true,18,'missile','secondary');
 return weapons[kind]??profile('small-arms','Generic small-arms projectile',650,8,0,false,0,'tracer');
}
export interface AmmunitionLoadout {primary:number;secondary:number}
export function ammunitionLoadout(kind:Kind):AmmunitionLoadout {
 const loads:Partial<Record<Kind,AmmunitionLoadout>>={
  rifle:{primary:180,secondary:0},rocket:{primary:6,secondary:0},engineer:{primary:90,secondary:0},medic:{primary:90,secondary:0},sniper:{primary:40,secondary:0},flamethrower:{primary:120,secondary:0},grenadier:{primary:36,secondary:0},antiAir:{primary:4,secondary:0},
  scout:{primary:600,secondary:0},apc:{primary:300,secondary:7},lightTank:{primary:30,secondary:0},mainTank:{primary:42,secondary:0},siege:{primary:12,secondary:0},artillery:{primary:39,secondary:0},flak:{primary:800,secondary:0},harvester:{primary:120,secondary:0},amphibious:{primary:300,secondary:0},
  fighter:{primary:511,secondary:6},bomber:{primary:1174,secondary:6},helicopter:{primary:1200,secondary:16},gunship:{primary:3000,secondary:0},
  patrolBoat:{primary:600,secondary:0},destroyer:{primary:600,secondary:96},submarine:{primary:26,secondary:12},cruiser:{primary:600,secondary:122},turret:{primary:500,secondary:0},sam:{primary:8,secondary:0},bunker:{primary:1200,secondary:0}
 };
 return loads[kind]??{primary:0,secondary:0};
}
export function ammunitionCapacity(kind:Kind):number{return ammunitionLoadout(kind).primary;}
/** Normalized game armor points, not millimetres, RHA equivalence or classified protection data. */
export function armorRating(kind:Kind,zone:ArmorResult['zone']):number {
 const rows:Partial<Record<Kind,[number,number,number,number]>>={
  mainTank:[92,54,32,26],apc:[44,28,18,14],amphibious:[34,24,16,12],lightTank:[34,24,16,12],scout:[22,16,12,8],flak:[24,17,12,9],artillery:[28,18,12,10],siege:[30,20,14,12],harvester:[12,9,7,5],
  destroyer:[42,38,34,30],cruiser:[48,42,36,32],carrier:[46,40,34,30],submarine:[38,34,30,26],patrolBoat:[16,12,9,7],landingCraft:[18,14,10,8],
  fighter:[3,3,3,2],bomber:[8,7,6,5],helicopter:[8,7,6,5],gunship:[9,8,7,6],transport:[8,7,6,5]
 };
 const r=rows[kind]??[3,3,3,2];return r[zone==='front'?0:zone==='side'?1:zone==='rear'?2:3];
}
export function impactZone(attackerX:number,attackerY:number,targetX:number,targetY:number,targetHeading:number,ammo:AmmoType):ArmorResult['zone']{
 if(ammo==='he'||ammo==='he-frag')return 'roof';
 const bearing=Math.atan2(attackerY-targetY,attackerX-targetX),relative=Math.abs(Math.atan2(Math.sin(bearing-targetHeading),Math.cos(bearing-targetHeading)));
 if(relative<=Math.PI/3)return 'front';if(relative>=Math.PI*2/3)return 'rear';return 'side';
}
export function resolveArmor(kind:Kind,zone:ArmorResult['zone'],penetration:number):ArmorResult{
 const armor=armorRating(kind,zone),penetrated=penetration>=armor;
 return {zone,armor,penetrated,damageFactor:penetrated?Math.min(1.35,.78+Math.max(0,penetration-armor)/150):Math.max(.06,.28-(armor-penetration)/180)};
}
export function subsystemDamage(zone:ArmorResult['zone'],ammo:AmmoType,penetrated:boolean,damage:number):SubsystemDamage{
 const severity=Math.min(.42,damage/420)*(penetrated?1:.18),out={mobility:0,engine:0,weapon:0,sensor:0,fire:0};
 if(zone==='rear'){out.engine=severity*.9;out.mobility=severity*.35;}
 else if(zone==='side'){out.mobility=severity*.75;out.weapon=severity*.18;}
 else if(zone==='front'){out.weapon=severity*.65;out.sensor=severity*.35;}
 else {out.sensor=severity*.65;out.weapon=severity*.25;}
 if(ammo==='he'||ammo==='he-frag'||ammo==='heat'||ammo==='guided-missile')out.fire=severity*.55;
 return out;
}
export function createProjectile(id:number,shooter:{id:number;kind:Kind;team:Team;x:number;y:number},target:{id:number;x:number;y:number;kind?:Kind},damage:number,selectedWeapon?:WeaponProfile):Projectile{
 const w=selectedWeapon??weaponProfile(shooter.kind,target.kind),dx=target.x-shooter.x,dy=target.y-shooter.y,d=Math.hypot(dx,dy),flightMs=d/w.muzzleVelocity*1000;
 return {id,shooterId:shooter.id,team:shooter.team,sourceKind:shooter.kind,targetId:target.id,weaponSlot:w.slot,x:shooter.x,y:shooter.y,originX:shooter.x,originY:shooter.y,targetX:target.x,targetY:target.y,heading:Math.atan2(dy,dx),speed:w.muzzleVelocity,damage,ammo:w.ammo,penetration:w.penetration,splashRadius:w.splashRadius,guided:w.guided,arcHeight:w.arcHeight,roundsUsed:w.roundsPerShot,elapsed:0,flightMs:Math.max(80,flightMs),visual:w.visual};
}
export function advanceProjectile(p:Projectile,dtMs:number,target:{x:number;y:number}|undefined):{projectile:Projectile;impact:boolean}{
 const dt=Math.max(0,Math.min(100,dtMs))/1000;if(p.guided&&target){p.targetX=target.x;p.targetY=target.y;const desired=Math.atan2(target.y-p.y,target.x-p.x),delta=Math.atan2(Math.sin(desired-p.heading),Math.cos(desired-p.heading)),turn=Math.min(Math.abs(delta),dt*2.4);p.heading+=Math.sign(delta)*turn;}
 const remaining=Math.hypot(p.targetX-p.x,p.targetY-p.y),travel=Math.min(remaining,p.speed*dt);p.x+=Math.cos(p.heading)*travel;p.y+=Math.sin(p.heading)*travel;p.elapsed+=dtMs;
 return {projectile:p,impact:remaining<=travel+10||p.elapsed>=p.flightMs*2};
}
export function projectileHeight(p:Projectile):number{if(!p.arcHeight)return 0;const t=Math.max(0,Math.min(1,p.elapsed/Math.max(1,p.flightMs)));return Math.sin(t*Math.PI)*p.arcHeight;}
