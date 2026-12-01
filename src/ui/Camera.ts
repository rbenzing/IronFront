import {elevationAt} from '../game/terrain';
import {viewProjection,transformPoint,HEIGHT_TILT} from '../render/math';
export interface Camera {x:number;y:number;zoom:number;rotation:number}
export const defaultCamera=():Camera=>({x:620,y:450,zoom:1,rotation:0});
export const surfaceHeight=(x:number,y:number)=>y>=700?0:elevationAt(x,y);
/** A 2x2 view makes clip coordinates equal centred screen pixels (clip.x = px.x, clip.y = -px.y). */
export const PIXEL_VIEW:Readonly<View>=Object.freeze({width:2,height:2});
const scratch=new Float64Array(16),clip={x:0,y:0,z:0};
/** Centred screen pixels (y down) of a world point; the same matrix the shaders use, in double precision. */
export function projectPoint(x:number,y:number,z:number,c:Camera){const p=transformPoint(viewProjection(c,PIXEL_VIEW,scratch),x,y,z,clip);return {x:p.x,y:-p.y};}
export function screenToGround(x:number,y:number,c:Camera,elevated=false){const u=x/c.zoom,v=y/c.zoom,s=Math.sin(c.rotation),t=Math.cos(c.rotation);const at=(z:number)=>({x:c.x+u*t+(v+z*HEIGHT_TILT)*s,y:c.y-u*s+(v+z*HEIGHT_TILT)*t});if(!elevated)return at(0);let lo=-40,hi=40;for(let i=0;i<24;i++){const mid=(lo+hi)/2,p=at(mid);if(mid>surfaceHeight(p.x,p.y))hi=mid;else lo=mid;}return at((lo+hi)/2);}
export const WORLD_WIDTH=1240,WORLD_HEIGHT=900,MIN_ZOOM=.35,MAX_ZOOM=2.5;
/** Canvas size in CSS pixels. */
export interface View {width:number;height:number}
/** Furthest zoom-out for a view: the whole battlefield just fits, so zooming out never shrinks the map into empty space. */
export const minZoomFor=(v:View)=>Math.min(MAX_ZOOM,Math.max(MIN_ZOOM,Math.min(v.width/WORLD_WIDTH,v.height/WORLD_HEIGHT)));
/** Keeps zoom in range and the view over the battlefield. With a view, the visible extent (rotation-aware) stays inside the map
 * and is centred on any axis where the map is smaller than the view; without one, only the camera centre is bounded. */
export function clampCamera(c:Camera,view?:View){
 if(!view){c.zoom=Math.max(MIN_ZOOM,Math.min(MAX_ZOOM,c.zoom));c.x=Math.max(0,Math.min(WORLD_WIDTH,c.x));c.y=Math.max(0,Math.min(WORLD_HEIGHT,c.y));return;}
 c.zoom=Math.max(minZoomFor(view),Math.min(MAX_ZOOM,c.zoom));
 const s=Math.abs(Math.sin(c.rotation)),t=Math.abs(Math.cos(c.rotation)),hx=(t*view.width+s*view.height)/2/c.zoom,hy=(s*view.width+t*view.height)/2/c.zoom;
 const bound=(v:number,half:number,size:number)=>half*2>=size?size/2:Math.max(half,Math.min(size-half,v));
 c.x=bound(c.x,hx,WORLD_WIDTH);c.y=bound(c.y,hy,WORLD_HEIGHT);
}
/** Shifts the view by a screen-space vector (pixels), so panning matches screen directions at any rotation or zoom. */
export function panCamera(c:Camera,dx:number,dy:number,view?:View){const a=screenToGround(0,0,c),b=screenToGround(dx,dy,c);c.x+=b.x-a.x;c.y+=b.y-a.y;clampCamera(c,view);}
/** Zooms by `factor` about a screen point given relative to the view centre, keeping the ground under that point fixed
 * (until the map edge is reached, where the clamp takes over). */
export function zoomCamera(c:Camera,factor:number,sx=0,sy=0,view?:View){const before=screenToGround(sx,sy,c);c.zoom*=factor;clampCamera(c,view);const after=screenToGround(sx,sy,c);c.x+=before.x-after.x;c.y+=before.y-after.y;clampCamera(c,view);}
