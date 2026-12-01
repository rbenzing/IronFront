import type {Actor} from '../game/engine';
import type {Projectile} from '../game/combat';

/**
 * Render-side interpolation between simulation steps (ADR-0022). A presenter remembers each item's pose from just before
 * the latest step and hands the renderer and picking a *view* of every item posed between that pose and the live one.
 * A view is a plain object of its own, refreshed from the engine item on every present and then given the presented
 * pose. The engine item is only ever read: it is never written, never the prototype of a view, never saved and never
 * read by `src/game/` (ADR-0001, ADR-0012). Views are reused, so steady-state presenting allocates nothing per item.
 */

/** The interpolated numbers of one item. `a` and `b` are angles on the shortest arc; `b` and `t` are NaN when the item has none. `held` is true while the item is inside another. */
export interface Channels {x:number;y:number;a:number;b:number;t:number;held:boolean}
/** How a presenter reads the pose of an item and writes it onto that item's view. A NaN channel is left as the live copy has it. */
export interface PoseAdapter<T> {read:(item:T,out:Channels)=>void;write:(view:T,pose:Channels)=>void}

const TAU=Math.PI*2;
/** Shortest-arc interpolation from `from` to `to`; the result may lie outside (-PI, PI], which every consumer accepts. */
export function lerpAngle(from:number,to:number,alpha:number):number{const d=to-from;return from+(d-TAU*Math.round(d/TAU))*alpha;}

export const actorPose:PoseAdapter<Actor>={
 read:(a,out)=>{out.x=a.x;out.y=a.y;out.a=a.angle;out.b=a.turretAngle??NaN;out.t=a.travelDistance??NaN;out.held=a.embarkedIn!==undefined;},
 write:(view,p)=>{view.x=p.x;view.y=p.y;view.angle=p.a;if(!Number.isNaN(p.b))view.turretAngle=p.b;if(!Number.isNaN(p.t))view.travelDistance=p.t;},
};
export const projectilePose:PoseAdapter<Projectile>={
 read:(s,out)=>{out.x=s.x;out.y=s.y;out.a=s.heading;out.b=NaN;out.t=s.elapsed;out.held=false;},
 write:(view,p)=>{view.x=p.x;view.y=p.y;view.heading=p.a;view.elapsed=p.t;},
};

/**
 * Largest believable move in one step. The fastest unit covers 7.25 world units per step; a waypoint arrival is allowed
 * `speed x dt + 3`, so up to 10.25 for a fighter. More than this is a teleport (load, a corrupt jump).
 */
export const ACTOR_SNAP_DISTANCE=24;
/** The fastest round covers 52.5 world units per step; projectiles never teleport, so this only guards a corrupt jump. */
export const PROJECTILE_SNAP_DISTANCE=150;

interface Entry<T> {item:T;view:T;seen:number;hasPrev:boolean;held:boolean;x:number;y:number;a:number;b:number;t:number}

/** Make `view` an exact copy of `item`'s own properties: drop what the item no longer has, then copy what it has. */
function refresh<T extends object>(view:T,item:T):void{
 const v=view as Record<string,unknown>;
 for(const key in v)if(!Object.hasOwn(item,key))delete v[key];
 Object.assign(view,item);
}

export class PosePresenter<T extends {id:number}> {
 private entries=new Map<number,Entry<T>>();
 private generation=0;
 private pose:Channels={x:0,y:0,a:0,b:NaN,t:NaN,held:false};
 constructor(private adapter:PoseAdapter<T>,private snapDistance:number){}
 /** Entries currently held; bounded by the number of live items. */
 get size():number{return this.entries.size;}

 /** The entry of `item`; a different object with a recycled id starts over, so it never slides from a stale pose. */
 private entryFor(item:T):Entry<T>{
  let e=this.entries.get(item.id);
  if(!e||e.item!==item){e={item,view:{...item},seen:this.generation,hasPrev:false,held:false,x:0,y:0,a:0,b:NaN,t:NaN};this.entries.set(item.id,e);}
  return e;
 }

 /** Call just before each simulation step with every live item: remembers its pose and releases entries of removed items. */
 capture(items:readonly T[]):void{
  const generation=++this.generation,p=this.pose;
  for(const item of items){const e=this.entryFor(item);this.adapter.read(item,p);e.x=p.x;e.y=p.y;e.a=p.a;e.b=p.b;e.t=p.t;e.held=p.held;e.hasPrev=true;e.seen=generation;}
  for(const [id,e] of this.entries)if(e.seen!==generation)this.entries.delete(id);
 }

 /**
  * Posed views of `items` for this frame, written into `out` (cleared first; reuse it between frames). `alpha` 0 shows the
  * pose captured before the last step, values near 1 the live pose. An item with no remembered pose, one that has just left
  * another item, or one that moved farther than one step could carry it, is shown at its live pose.
  */
 present(items:readonly T[],alpha:number,out:T[]):T[]{
  out.length=0;const p=this.pose;
  for(const item of items){
   const e=this.entryFor(item);this.adapter.read(item,p);refresh(e.view,item);
   if(e.hasPrev&&!(e.held&&!p.held)&&Math.hypot(p.x-e.x,p.y-e.y)<=this.snapDistance){
    p.x=e.x+(p.x-e.x)*alpha;p.y=e.y+(p.y-e.y)*alpha;
    p.a=lerpAngle(e.a,p.a,alpha);p.b=lerpAngle(e.b,p.b,alpha);p.t=e.t+(p.t-e.t)*alpha;
   }
   this.adapter.write(e.view,p);out.push(e.view);
  }
  return out;
 }
}
