import {catalog,HARVESTER_CAPACITY,isHarvesterFull,type Actor,type GameEngine} from '../game/engine';
import {rankInfo,careerDomain} from '../game/progression';
import {platformFor} from '../game/platforms';
import {mobilityFor} from '../game/physics';
import {weaponProfile} from '../game/combat';
import {terrainLabel} from '../game/terrain';

/** Inspector entry for one selected friendly actor: health, career, platform reference data and live systems state. */
export default function UnitCard({actor:a,engine}:{actor:Actor;engine:GameEngine}){
 const p=platformFor(a.kind),mobility=mobilityFor(a.kind),weapon=weaponProfile(a.kind),terrain=engine.terrainFor(a.kind,a.x,a.y),rank=rankInfo(a.rank);
 return <div className="unitrow">
  <div className="unithead"><b>{catalog[a.kind].label.toUpperCase()}</b><span>{Math.ceil(a.hp)} / {a.maxHp} HP</span></div>
  <div className="meter hp"><span style={{width:`${Math.max(0,Math.min(100,a.hp/a.maxHp*100))}%`}}/></div>
  <div className="unitbody">
   <small className="rank">{rank.name.toUpperCase()} · {careerDomain(a.kind,catalog[a.kind].domain)} · {a.kills} KILLS</small>
   {p&&<>
    <small className="platformname">{p.designation} · {p.role.toUpperCase()}</small>
    <small className="platformspec">{p.lengthM} m × {p.widthM} m · {p.massTonnes.toLocaleString()} t · CREW {p.crew}</small>
    {p.flightDeckWidthM&&<small className="platformspec">FLIGHT DECK WIDTH {p.flightDeckWidthM} m (HULL BEAM SHOWN ABOVE)</small>}
    {p.passengerCapacity&&<small className="platformspec">PERSONNEL CAPACITY: {p.passengerCapacity} PASSENGERS</small>}
    <small className="platformspec">{p.propulsion}{p.power?` · ${p.power}`:''}</small>
    <small className="platformspec">MAX SPEED {p.maxSpeedKph?`${p.maxSpeedKph} km/h`:'NOT PUBLISHED'}{p.crossCountrySpeedKph?` · CROSS-COUNTRY ${p.crossCountrySpeedKph} km/h`:''}</small>
    <small className="platformspec">MOBILITY MODEL · ACCEL {mobility.acceleration.toFixed(0)} GAME UNITS/S² · TURN {((mobility.turnRate*180)/Math.PI).toFixed(0)}°/S · REVERSE {Math.round(mobility.reverseRatio*100)}%</small>
    <small className="platformspec">CURRENT SIM SPEED {Math.round((a.velocity??0)*3.6)} GAME KM/H · HEADING {(a.angle*180/Math.PI+360)%360|0}°</small>
    <small className="platformspec">TERRAIN {terrainLabel(terrain.type)} · SLOPE {(terrain.slope*100).toFixed(1)}% · TRACTION {Math.round(terrain.speedFactor*100)}%</small>
    <small className="platformspec">PRIMARY: {p.primaryWeapon}</small>
    <small className="platformspec">SIM AMMUNITION: {weapon.label} · PRIMARY MAG {Math.floor(a.ammo)} / {a.maxAmmo} · SECONDARY {Math.floor(a.secondaryAmmo)} / {a.maxSecondaryAmmo} · PENETRATION INDEX {weapon.penetration} (GAME SCALE)</small>
    <small className="platformspec">SECONDARY: {p.secondaryWeapons}</small>
    <small className="platformspec">PROTECTION: {p.protection}</small>
    <small className="platformspec">SENSORS: {p.sensors}</small>
    <small className="platformspec">{p.notes}</small>
    <small className="platformspec"><a href={p.source} target="_blank" rel="noreferrer">OPEN PLATFORM REFERENCE ↗</a></small>
   </>}
   <small className="careerline">{a.career.battlesSurvived} BATTLES SURVIVED · {Math.floor(a.career.serviceMs/60000)} MIN SERVICE · {a.career.medals.length} MEDALS</small>
   <small className="careerline medals">{a.career.medals.slice(0,3).join(' · ')||'NO DECORATIONS EARNED'}</small>
   <small className="careerline">SYSTEMS · ENGINE {Math.round(a.engineCondition*100)}% · MOBILITY {Math.round(a.mobilityCondition*100)}% · WEAPON {Math.round(a.weaponCondition*100)}% · SENSORS {Math.round(a.sensorCondition*100)}%{a.fireLevel>0?` · FIRE ${Math.round(a.fireLevel*100)}%`:''}</small>
   {(a.kind==='supplyTruck'||a.kind==='recoveryVehicle')&&<small className="careerline">FIELD STORES {Math.floor(a.cargo)} / {a.kind==='supplyTruck'?300:240}</small>}
   {a.kind==='harvester'&&<small className="careerline">ORE CARGO {isHarvesterFull(a.cargo)?HARVESTER_CAPACITY:Math.floor(a.cargo)} / {HARVESTER_CAPACITY} · FIELD {engine.oreFields.find(f=>f.id===a.oreFieldId)?.remaining.toFixed(0)??'SEARCHING'}</small>}
   {catalog[a.kind].domain==='aircraft'&&<small className="careerline">FUEL {Math.round(a.fuel)}% · GUN AMMO {Math.floor(a.ammo)} / {a.maxAmmo} · STORES {Math.floor(a.secondaryAmmo)} / {a.maxSecondaryAmmo}</small>}
   {['apc','transport','landingCraft'].includes(a.kind)&&<small className="careerline">SQUAD SLOTS {a.cargoIds.length} / {a.kind==='apc'?1:a.kind==='transport'?4:50}</small>}
   <div className="careerstats"><span>DMG <b>{Math.round(rank.damage*100)}%</b></span><span>ARMOR <b>{Math.round(rank.armor*100)}%</b></span><span>AGGRO <b>{Math.round(a.career.aggression)}%</b></span><span>ACCURACY <b>{Math.round(a.career.accuracy)}%</b></span></div>
  </div>
 </div>;
}
