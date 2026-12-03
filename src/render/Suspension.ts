import {surfaceHeight} from './Camera';
import type {Actor} from '../game/engine';
/** Visual suspension travel in compressed world units, not measured vehicle data. */
export function suspensionTravel(a:Actor,x:number,y:number,time:number):number {
 const c=Math.cos(a.angle),s=Math.sin(a.angle);
 const px=a.x+x*c-y*s,py=a.y+x*s+y*c;
 const delta=surfaceHeight(px,py)-surfaceHeight(a.x,a.y);
 const vibration=Math.min(1,Math.abs(a.velocity??0)/40)*.15*Math.sin(time*.018+x*.7+y);
 return Math.max(-1.2,Math.min(1.2,delta+vibration));
}
