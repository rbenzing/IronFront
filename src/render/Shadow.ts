import {IRON_VALLEY} from '../game/terrain';
import {MEDIUM_HEIGHT,MEDIUM_WIDTH,type WorldBounds} from '../game/world';
/** Orthographic light projection enclosing the battlefield, in column-major order. Writes into `out` when given.
 * It is centred on the map and its scale grows with the map (1000 at Medium), so a larger map's corners stay inside the shadow
 * volume; the same shadow map then covers more ground and its texels get coarser (cascades are WP-051). */
export function shadowMatrix(sun:readonly [number,number,number],world:Pick<WorldBounds,'width'|'height'>=IRON_VALLEY,out:Float32Array=new Float32Array(16)):Float32Array {
 const [x,y,z]=sun, h=Math.hypot(x,y);
 const u=h>1e-8?[-y/h,x/h,0]:[1,0,0];
 const v=[y*u[2]-z*u[1],z*u[0]-x*u[2],x*u[1]-y*u[0]];
 const w=[-x,-y,-z], center=[world.width/2,world.height/2,0], scale=1000*Math.max(world.width/MEDIUM_WIDTH,world.height/MEDIUM_HEIGHT);
 const offset=(a:number[])=>-a.reduce((sum,n,i)=>sum+n*center[i],0)/scale;
 out.set([u[0]/scale,v[0]/scale,w[0]/scale,0,u[1]/scale,v[1]/scale,w[1]/scale,0,u[2]/scale,v[2]/scale,w[2]/scale,0,offset(u),offset(v),offset(w),1]);
 return out;
}
