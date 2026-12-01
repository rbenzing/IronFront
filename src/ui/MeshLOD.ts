import {equipmentParts,type MeshPart} from './EquipmentMeshes';
import type {Actor} from '../game/engine';
const sizes=new WeakMap<MeshPart['faces'],number>();
function size(part:MeshPart):number {
 const cached=sizes.get(part.faces);if(cached!==undefined)return cached;
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
 for(const f of part.faces)for(const v of [f.a,f.b,f.c])for(let i=0;i<3;i++){min[i]=Math.min(min[i],v[i]);max[i]=Math.max(max[i],v[i]);}
 const extent=Math.max(max[0]-min[0],max[1]-min[1],max[2]-min[2]);sizes.set(part.faces,extent);return extent;
}
/** Orthographic screen-space detail: discard subpixel components, retain largest part. */
export function visibleParts(actor:Actor,time:number,zoom:number):{part:MeshPart;index:number}[]{
 const parts=equipmentParts(actor,time).map((part,index)=>({part,index}));
 if(actor.selected)return parts;
 const kept=parts.filter(({part})=>size(part)*zoom>=1.5);
 return kept.length?kept:parts.sort((a,b)=>size(b.part)-size(a.part)).slice(0,1);
}
