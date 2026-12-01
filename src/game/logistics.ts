import type {Actor,Kind} from './engine';
export const isLogistics=(kind:Kind)=>kind==='supplyTruck'||kind==='recoveryVehicle';
export const supplyCapacity=300;
export const repairCapacity=240;
const systems=['engineCondition','mobilityCondition','weaponCondition','sensorCondition'] as const;
export function serviceNeed(provider:Actor,target:Actor):number {
 if(provider.id===target.id||provider.team!==target.team||target.hp<=0||target.embarkedIn||isLogistics(target.kind))return 0;
 if(provider.kind==='supplyTruck')return Math.max(0,100-target.fuel)+(target.maxAmmo-target.ammo)+(target.maxSecondaryAmmo-target.secondaryAmmo)*4;
 if(provider.kind==='recoveryVehicle')return (target.maxHp-target.hp)+systems.reduce((n,k)=>n+(1-target[k])*40,0)+target.fireLevel*40;
 return 0;
}
/** Stores are normalized gameplay units, not litres or interchangeable real ammunition. */
export function serviceVehicle(provider:Actor,target:Actor,seconds:number):number {
 if(provider.hp<=0||provider.embarkedIn||seconds<=0||Math.hypot(provider.x-target.x,provider.y-target.y)>64||serviceNeed(provider,target)<=0)return 0;
 let budget=Math.min(provider.cargo,seconds*(provider.kind==='supplyTruck'?12:10));const initial=budget;
 const take=(need:number,rate=1)=>{const amount=Math.max(0,Math.min(need,budget/rate));budget-=amount*rate;return amount;};
 if(provider.kind==='supplyTruck'){target.fuel+=take(100-target.fuel);target.ammo+=take(target.maxAmmo-target.ammo);target.secondaryAmmo+=take(target.maxSecondaryAmmo-target.secondaryAmmo,4);}
 else {target.fireLevel-=take(target.fireLevel,40);for(const k of systems)target[k]+=take(1-target[k],40);target.hp+=take(target.maxHp-target.hp);}
 const used=initial-budget;provider.cargo=Math.max(0,provider.cargo-used);return used;
}
