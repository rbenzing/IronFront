/**
 * The pure maps between canvas pixels and the battlefield that `World.tsx` calls (ADR-0015, ADR-0025). Every one goes through the
 * camera functions in `src/render/`, so selection, orders, placement and the marquee agree with what the shaders draw. Points
 * here are canvas-local CSS pixels (origin top-left, y down) unless a name says otherwise.
 */
import {lineSegments,type Actor} from '../game/engine';
import {screenToGround,surfaceHeight,worldToScreen,type Camera,type GroundPoint,type View} from '../render/Camera';
import {projectToScreen,viewProjection,type Mat4,type ScreenPoint} from '../render/math';
import {drawnParts} from '../render/MeshLOD';
import {transformPart} from '../render/EquipmentMeshes';

export interface Point {x:number;y:number}

/** The camera's keys, as data so the in-game help can be checked against them (`Menu.tsx` `controls`). Arrow keys pan by a
 * screen direction, `PAN_STEP` pixels; Q / E turn the view (yaw) and Page Up / Page Down tilt it (pitch): [yaw step, pitch step] in radians. */
export const ROTATE_STEP=Math.PI/12,TILT_STEP=Math.PI/36,PAN_STEP=120;
export const panKeys:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
export const orbitKeys:Record<string,[number,number]>={q:[-ROTATE_STEP,0],e:[ROTATE_STEP,0],PageUp:[0,-TILT_STEP],PageDown:[0,TILT_STEP]};
/** Resets the view to the default pose. */
export const HOME_KEY='Home';
const screen:ScreenPoint={x:0,y:0,depth:0},ground:GroundPoint={x:0,y:0,z:0},matrix=new Float64Array(16);

/** The ground under a canvas pixel (click, move order, placement site, line end), or null if the pixel sees no ground. */
export function groundAt(p:Point,c:Camera,view:View,out:GroundPoint):GroundPoint|null{return screenToGround(p.x-view.width/2,p.y-view.height/2,c,view,out);}

/** Where a ground position is on the canvas, on the terrain surface; null when it is behind the camera. Writes into `out`. */
export function groundToCanvas(x:number,y:number,c:Camera,view:View,out:Point):Point|null{
 const s=worldToScreen(x,y,surfaceHeight(x,y),c,view,screen);if(!s)return null;
 out.x=s.x+view.width/2;out.y=s.y+view.height/2;return out;
}

/** The world point the marquee tests a unit at: the centroid of the vertices drawn for it (`drawnParts`: the level of detail of this
 * view, every part when selected). A mean of drawn vertices lies inside their convex hull, and perspective keeps convex
 * combinations convex, so the point always projects inside the unit's picture, at any heading, height or distance: a box drawn
 * around the picture selects the unit. (A fixed offset above the ground cannot do that: aircraft are drawn 24 to 33 up, ground
 * units 0 to 8, and the picture of a low unit shrinks under the level of detail.) Writes into `out`. */
export function marqueePoint(u:Actor,m:Mat4,view:View,out:GroundPoint):GroundPoint{
 const base=surfaceHeight(u.x,u.y),cos=Math.cos(u.angle),sin=Math.sin(u.angle);
 let sx=0,sy=0,sz=0,n=0;
 for(const {part} of drawnParts(u,0,m,view,base))for(const f of part.faces)for(const v of [f.a,f.b,f.c]){const l=transformPart(part,v);sx+=l[0];sy+=l[1];sz+=l[2];n++;}
 if(n===0){out.x=u.x;out.y=u.y;out.z=base;return out;}
 out.x=u.x+(sx*cos-sy*sin)/n;out.y=u.y+(sx*sin+sy*cos)/n;out.z=base+sz/n;return out;
}

/** The marquee test: is a unit's `marqueePoint` inside the rectangle spanned by two canvas pixels. The rectangle is cut to the
 * canvas first, and a unit behind the camera, nearer than the near plane or past the far plane is never inside, so nothing
 * outside the view frustum is selected even when the drag ended outside the canvas. */
export function marqueeContains(a:Point,b:Point,c:Camera,view:View):(unit:Actor)=>boolean{
 const m=viewProjection(c,view,matrix),hw=view.width/2,hh=view.height/2;
 const x0=Math.max(-hw,Math.min(a.x,b.x)-hw),x1=Math.min(hw,Math.max(a.x,b.x)-hw),y0=Math.max(-hh,Math.min(a.y,b.y)-hh),y1=Math.min(hh,Math.max(a.y,b.y)-hh);
 return unit=>{const p=marqueePoint(unit,m,view,ground),s=projectToScreen(m,view,p.x,p.y,p.z,screen);return s!==null&&s.x>=x0&&s.x<=x1&&s.y>=y0&&s.y<=y1;};
}

/** Outlines the circle of ground radius `radius` about (x, y) as `points` canvas pixels, written to `out` as x, y pairs (two
 * floats per point, so `out` holds at least 2 * points). Returns false, leaving `out` unspecified, if any point is behind the
 * camera. In perspective the outline is an ellipse that follows the slope, not a circle of constant pixel radius. */
export function footprintOutline(x:number,y:number,radius:number,points:number,c:Camera,view:View,out:Float64Array):boolean{
 const m=viewProjection(c,view,matrix);
 for(let i=0;i<points;i++){
  const a=i*2*Math.PI/points,px=x+radius*Math.cos(a),py=y+radius*Math.sin(a),s=projectToScreen(m,view,px,py,surfaceHeight(px,py),screen);
  if(!s)return false;
  out[i*2]=s.x+view.width/2;out[i*2+1]=s.y+view.height/2;
 }
 return true;
}

/** The sites of a line laid from one canvas pixel to another, on the ground, every `spacing` units; empty if either end sees no ground. */
export function lineSites(from:Point,to:Point,spacing:number,c:Camera,view:View):Point[]{
 const a=groundAt(from,c,view,ground);if(!a)return [];
 const x0=a.x,y0=a.y,b=groundAt(to,c,view,ground);if(!b)return [];
 return lineSegments(x0,y0,b.x,b.y,spacing);
}
