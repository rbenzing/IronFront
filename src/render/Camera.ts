import {IRON_VALLEY,activeTerrain,elevationAt,groundHeight} from '../game/terrain';
import {FOG_CELL} from '../game/world';
import {MEDIUM_LIMITS,type CameraLimits,FAR,DEFAULT_DISTANCE,DEFAULT_PITCH,FOV_Y,GROUND_MAX,GROUND_MIN,MAX_DISTANCE,MAX_PITCH,MIN_DISTANCE,MIN_PITCH} from './cameraLimits';
import {cameraBasis,newBasis,projectToScreen,viewProjection,type ProjectionView,type ScreenPoint} from './math';

/** The orbit camera (ADR-0025): the ground point it looks at, its distance from it, yaw and pitch (see `cameraBasis`). */
export interface Camera {x:number;y:number;distance:number;yaw:number;pitch:number}
/** The opening pose: looking at the middle of the battlefield (Iron Valley's is 620, 450). */
export const defaultCamera=(world:CameraLimits=IRON_VALLEY):Camera=>({x:world.width/2,y:world.height/2,distance:DEFAULT_DISTANCE,yaw:0,pitch:DEFAULT_PITCH});
/** The height units stand at (`groundHeight`, owned by terrain.ts, which reads the active layout's coast). */
export const surfaceHeight=groundHeight;
/** The terrain mesh's cell, in world units: the plan draws one quad of two triangles per cell, with `surfaceHeight` at its corners. */
export const TERRAIN_CELL=FOG_CELL;
/** Canvas size in CSS pixels. */
export type View=ProjectionView;

/** A ground point under a screen pixel. */
export interface GroundPoint {x:number;y:number;z:number}
/** A view ray: origin (the eye) and unit direction. */
export interface Ray {ox:number;oy:number;oz:number;dx:number;dy:number;dz:number}
export const newRay=():Ray=>({ox:0,oy:0,oz:0,dx:0,dy:0,dz:0});
export const newGroundPoint=():GroundPoint=>({x:0,y:0,z:0});

const basis=newBasis(),matrix=new Float64Array(16),ray=newRay(),hit=newGroundPoint(),anchorPoint=newGroundPoint();

/** Centred screen pixels (y down) of a world point, through the same matrix the shaders use, in double precision; null when the
 * point is behind the camera, nearer than the near plane or beyond the far plane. Writes into and returns `out`. */
export function worldToScreen(x:number,y:number,z:number,c:Camera,view:View,out:ScreenPoint):ScreenPoint|null{return projectToScreen(viewProjection(c,view,matrix),view,x,y,z,out);}

/** The ray through a centred screen pixel (the inverse of `viewProjection`, from the same basis and field of view). */
export function screenRay(sx:number,sy:number,c:Camera,view:View,out:Ray):Ray{
 const b=cameraBasis(c,basis),tan=Math.tan(FOV_Y/2),px=2*sx/view.width*tan*view.width/view.height,py=-2*sy/view.height*tan;
 const dx=b.fx+b.rx*px+b.ux*py,dy=b.fy+b.ry*px+b.uy*py,dz=b.fz+b.rz*px+b.uz*py,n=Math.hypot(dx,dy,dz);
 out.ox=b.ex;out.oy=b.ey;out.oz=b.ez;out.dx=dx/n;out.dy=dy/n;out.dz=dz/n;
 return out;
}

/** The height of the terrain mesh the plan draws (one quad per `TERRAIN_CELL`, split from corner (x0, y0) to (x0+1, y1+1), `surfaceHeight`
 * at the corners), at a point: the triangle's plane. Past the mesh's edge it continues the edge's height, so it is continuous. */
export function drawnHeight(px:number,py:number):number{
 const world=activeTerrain(),x=Math.min(Math.max(px,0),world.width-1e-9),y=Math.min(Math.max(py,0),world.height-1e-9);
 const x0=Math.floor(x/TERRAIN_CELL)*TERRAIN_CELL,y0=Math.floor(y/TERRAIN_CELL)*TERRAIN_CELL,u=(x-x0)/TERRAIN_CELL,v=(y-y0)/TERRAIN_CELL;
 const a=surfaceHeight(x0,y0),e=surfaceHeight(x0+TERRAIN_CELL,y0+TERRAIN_CELL);
 return u>=v?a+u*(surfaceHeight(x0+TERRAIN_CELL,y0)-a)+v*(e-surfaceHeight(x0+TERRAIN_CELL,y0)):a+v*(surfaceHeight(x0,y0+TERRAIN_CELL)-a)+u*(e-surfaceHeight(x0,y0+TERRAIN_CELL));
}
/** Where the surface a ray meets is the drawn mesh: from here south (two cells north of the coast, so the ramp the mesh draws
 * down to the water and everything past it) the ray meets `drawnHeight`, so a click lands where the picture is. North of
 * `BLEND_Y` it meets the analytic land, which the mesh follows to within about 1.3 units; between them the two blend, so the
 * surface is continuous (a pan across it does not slip). */
const MESH_CELLS=2;
/** The height of the terrain a ray meets, at a point. Continuous everywhere. */
export function rayHeight(x:number,y:number):number{
 const meshY=activeTerrain().coast.water-MESH_CELLS*TERRAIN_CELL,blendY=meshY-TERRAIN_CELL;
 if(y<blendY)return elevationAt(x,y);
 if(y>=meshY)return drawnHeight(x,y);
 const w=(y-blendY)/TERRAIN_CELL;return (1-w)*elevationAt(x,y)+w*drawnHeight(x,y);
}
/** Longest horizontal stretch of a ray between two samples of the march. The surface is smooth (terms of wavelength 70 units
 * and up, a ridge at least 45 wide, a slope under about 0.5; the mesh's creases are 20 apart and gentle), so a crossing cannot
 * hide in a stretch this short. */
const MARCH_STEP=8,MIN_STEPS=4,BISECT_STEPS=24;
/** Height of the ray at `t` above the terrain it meets. */
const clearance=(r:Ray,t:number)=>r.oz+r.dz*t-rayHeight(r.ox+r.dx*t,r.oy+r.dy*t);
/** Where a ray meets the ground: marches through the height band every map stays within, then bisects the crossing on `rayHeight`.
 * Null when the ray points level or upward, or does not reach the ground within the far plane. Never NaN. */
export function rayTerrain(r:Ray,out:GroundPoint):GroundPoint|null{
 if(!(r.dz<0))return null;
 const t0=Math.max(0,(GROUND_MAX-r.oz)/r.dz),t1=Math.min(FAR,(GROUND_MIN-r.oz)/r.dz);
 if(!(t1>t0))return null;
 let t=t0;
 if(clearance(r,t0)>0){
  const steps=Math.max(MIN_STEPS,Math.ceil((t1-t0)*Math.hypot(r.dx,r.dy)/MARCH_STEP));
  let above=t0,found=false;
  for(let i=1;i<=steps&&!found;i++){
   const below=t0+(t1-t0)*i/steps;
   if(clearance(r,below)>0){above=below;continue;}
   let lo=above,hi=below;
   for(let k=0;k<BISECT_STEPS;k++){const mid=(lo+hi)/2;if(clearance(r,mid)>0)lo=mid;else hi=mid;}
   t=(lo+hi)/2;found=true;
  }
  if(!found)return null;
 }
 out.x=r.ox+r.dx*t;out.y=r.oy+r.dy*t;out.z=r.oz+r.dz*t;return out;
}
/** The plane at height `z` (default the ground, z = 0) under a ray, or null. */
function rayPlane(r:Ray,out:GroundPoint,z=0):GroundPoint|null{if(!(r.dz<0))return null;const t=(z-r.oz)/r.dz;out.x=r.ox+r.dx*t;out.y=r.oy+r.dy*t;out.z=z;return out;}

/** The terrain point under a centred screen pixel, or null. */
export function screenToGround(sx:number,sy:number,c:Camera,view:View,out:GroundPoint):GroundPoint|null{return rayTerrain(screenRay(sx,sy,c,view,ray),out);}

const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
/** Keeps pitch and distance inside their limits, the target over the battlefield and yaw in (-pi, pi]. */
export function clampCamera(c:Camera,limits:CameraLimits=MEDIUM_LIMITS){
 c.pitch=clamp(c.pitch,MIN_PITCH,MAX_PITCH);c.distance=clamp(c.distance,MIN_DISTANCE,MAX_DISTANCE);
 c.x=clamp(c.x,0,limits.width);c.y=clamp(c.y,0,limits.height);
 c.yaw=c.yaw-2*Math.PI*Math.round(c.yaw/(2*Math.PI));
}
/** Shifts the target by a screen-space vector (pixels) taken at the anchor pixel (default the view centre), so panning follows
 * screen directions at any yaw and a drag keeps the grabbed ground under the cursor, on raised ground too: the grabbed point is
 * the terrain under the pixel `anchor + vector`, and the shift measured on the horizontal plane through it is what puts it under
 * the anchor. For a drag from `prev` to `now`, call with the anchor `now` and the vector `prev - now`. */
export function panCamera(c:Camera,dx:number,dy:number,view:View,ax=0,ay=0,limits:CameraLimits=MEDIUM_LIMITS){
 const grabbed=screenToGround(ax+dx,ay+dy,c,view,anchorPoint)??rayPlane(screenRay(ax+dx,ay+dy,c,view,ray),anchorPoint);if(!grabbed)return;
 const gx=grabbed.x,gy=grabbed.y,under=rayPlane(screenRay(ax,ay,c,view,ray),hit,grabbed.z);if(!under)return;
 c.x+=gx-under.x;c.y+=gy-under.y;clampCamera(c,limits);
}
/** Zooms by `factor` (above 1 closer) about a centred screen pixel, keeping the ground under it where it is, on raised ground
 * too: the eye slides along the ray through that pixel, so the ray, and with it whatever ground it meets, does not change. The
 * new eye is where that ray crosses the height an eye at the new distance has (`distance * sin(pitch)`, the target being on z = 0);
 * no ground height enters. Holds until a limit or the map edge takes over. A ray that points level or up has no such point and
 * leaves the target alone. */
export function zoomCamera(c:Camera,factor:number,sx:number,sy:number,view:View,limits:CameraLimits=MEDIUM_LIMITS){
 const d0=c.distance,d1=clamp(d0/factor,MIN_DISTANCE,MAX_DISTANCE);
 if(d1===d0)return;
 const r=screenRay(sx,sy,c,view,ray),b=cameraBasis(c,basis);
 if(r.dz<0){
  const t=(Math.sin(c.pitch)*d1-r.oz)/r.dz,ex=r.ox+r.dx*t,ey=r.oy+r.dy*t;
  c.x=ex+b.fx*d1;c.y=ey+b.fy*d1;
 }
 c.distance=d1;clampCamera(c,limits);
}
/** Turns the view (yaw) and tilts it (pitch, within its limits) about the target. */
export function orbitCamera(c:Camera,dYaw:number,dPitch:number,limits:CameraLimits=MEDIUM_LIMITS){c.yaw+=dYaw;c.pitch+=dPitch;clampCamera(c,limits);}
