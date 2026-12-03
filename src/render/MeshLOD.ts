import {equipmentParts,transformPart,type MeshPart} from './EquipmentMeshes';
import {footprint} from '../game/geometry';
import {catalog} from '../game/engine';
import {detailScale,type Mat4,type ProjectionView} from './math';
import type {Actor} from '../game/engine';
const sizes=new WeakMap<MeshPart['faces'],number>();
function size(part:MeshPart):number {
 const cached=sizes.get(part.faces);if(cached!==undefined)return cached;
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(const f of part.faces)for(const v of [f.a,f.b,f.c])for(let i=0;i<3;i++){min[i]=Math.min(min[i],v[i]);max[i]=Math.max(max[i],v[i]);}
 const extent=Math.max(max[0]-min[0],max[1]-min[1],max[2]-min[2]);sizes.set(part.faces,extent);return extent;
}
/** Smallest projected radius, in pixels, a part must have to be drawn (unless its actor is selected): under about two pixels
 * across a part cannot be told from its neighbours. */
export const MIN_PART_RADIUS_PIXELS=1;
/** Level of detail by projected radius: `pixelsPerUnit` is the scale at the actor's distance from the camera (`detailScale` in
 * math.ts), so a part is kept while half its largest extent covers at least `MIN_PART_RADIUS_PIXELS`; the largest part always survives. */
export function visibleParts(actor:Actor,time:number,pixelsPerUnit:number):{part:MeshPart;index:number}[]{
 const parts=equipmentParts(actor,time).map((part,index)=>({part,index}));
 if(actor.selected)return parts;
 const kept=parts.filter(({part})=>size(part)/2*pixelsPerUnit>=MIN_PART_RADIUS_PIXELS);
 return kept.length?kept:parts.sort((a,b)=>size(b.part)-size(a.part)).slice(0,1);
}
/** The parts of an actor the frame draws and picking tests: `visibleParts` at the scale of the actor's distance under `m` (the
 * view-projection of `view`). The plan and picking both call this, so they keep the same parts whatever the camera. */
export const drawnParts=(actor:Actor,time:number,m:Mat4,view:ProjectionView,ground:number)=>visibleParts(actor,time,detailScale(m,view,actor.x,actor.y,ground));
const radii=new Map<string,number>();
/** Radius of a sphere about the actor's ground position that holds every part of its kind (from the part geometry, checked at
 * first use per kind and cached) and its selection marker; the frustum test culls by it. */
export function actorRadius(actor:Actor,time:number):number{
 const key=actor.kind,cached=radii.get(key);if(cached!==undefined)return cached;
 let r=0;
 for(const part of equipmentParts(actor,time))for(const f of part.faces)for(const v of [f.a,f.b,f.c]){const p=transformPart(part,v);r=Math.max(r,Math.hypot(p[0],p[1],p[2]));}
 const structure=catalog[actor.kind].domain==='structure',fp=footprint(actor.kind);
 r=Math.max(r,Math.hypot((structure?60:fp.length)+5,(structure?45:fp.width)+5)/2)*1.1+2;
 radii.set(key,r);return r;
}
