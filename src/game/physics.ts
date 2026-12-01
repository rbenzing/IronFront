import type {Kind} from './engine';

/**
 * Gameplay-scale vehicle dynamics. Values are simulation tuning coefficients,
 * not claims about classified or manufacturer test data. Real-world dimensions,
 * mass and published road speeds remain in platforms.ts as reference metadata.
 */
export interface MobilityModel {
  acceleration: number;       // world units / second squared
  turnRate: number;           // radians / second
  reverseRatio: number;
  turnSpeedFactor: number;
}

const tracked:MobilityModel={acceleration:34,turnRate:1.05,reverseRatio:.34,turnSpeedFactor:.72};
const wheeled:MobilityModel={acceleration:48,turnRate:1.45,reverseRatio:.42,turnSpeedFactor:.82};
const aircraft:MobilityModel={acceleration:24,turnRate:.72,reverseRatio:0,turnSpeedFactor:.9};
const rotorcraft:MobilityModel={acceleration:38,turnRate:1.25,reverseRatio:.25,turnSpeedFactor:.94};
const naval:MobilityModel={acceleration:12,turnRate:.38,reverseRatio:.18,turnSpeedFactor:.9};
const foot:MobilityModel={acceleration:55,turnRate:2.8,reverseRatio:.65,turnSpeedFactor:.96};

export function mobilityFor(kind:Kind):MobilityModel {
  switch(kind){
    case 'mainTank':case 'apc':case 'artillery':case 'siege':case 'amphibious':case 'harvester':case 'recoveryVehicle':return tracked;
    case 'scout':case 'lightTank':case 'flak':case 'supplyTruck':return wheeled;
    case 'fighter':case 'bomber':case 'gunship':return aircraft;
    case 'helicopter':case 'transport':return rotorcraft;
    case 'patrolBoat':case 'destroyer':case 'submarine':case 'cruiser':case 'carrier':case 'landingCraft':return naval;
    default:return foot;
  }
}

export interface MotionState {x:number;y:number;angle:number;velocity:number}
export function integrateMotion(state:MotionState,target:{x:number;y:number},maxSpeed:number,kind:Kind,dtMs:number):MotionState {
  const dt=Math.max(0,Math.min(dtMs,100))/1000;
  if(dt===0||maxSpeed<=0)return state;
  const dx=target.x-state.x,dy=target.y-state.y,distance=Math.hypot(dx,dy);
  if(distance<1.5)return {...state,x:target.x,y:target.y,velocity:0};
  const model=mobilityFor(kind),desired=Math.atan2(dy,dx);
  let delta=((desired-state.angle+Math.PI*3)%(Math.PI*2))-Math.PI;
  const headingError=Math.abs(delta);
  const maxTurn=model.turnRate*dt;
  delta=Math.max(-maxTurn,Math.min(maxTurn,delta));
  const angle=state.angle+delta;
  const alignment=Math.max(0,Math.cos(Math.min(Math.PI/2,headingError)));
  const desiredSpeed=Math.min(maxSpeed,Math.sqrt(2*model.acceleration*distance))*Math.max(.18,alignment*model.turnSpeedFactor+(1-model.turnSpeedFactor));
  const velocity=state.velocity<desiredSpeed?Math.min(desiredSpeed,state.velocity+model.acceleration*dt):Math.max(desiredSpeed,state.velocity-model.acceleration*dt*1.7);
  const travel=Math.min(distance,velocity*dt);
  return {x:state.x+Math.cos(angle)*travel,y:state.y+Math.sin(angle)*travel,angle,velocity:travel>=distance-0.5?0:velocity};
}
