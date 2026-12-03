import {describe,it,expect} from 'vitest';
import {GameEngine,catalog,type Kind} from '../game/engine';
import {equipmentParts} from './EquipmentMeshes';
import {MIN_PART_RADIUS_PIXELS,actorRadius,visibleParts} from './MeshLOD';
import {transformPart} from './EquipmentMeshes';
describe('screen-space mesh detail',()=>{
 it('reuses local faces and preserves selected detail for every kind',()=>{
 const e=new GameEngine();for(const kind of Object.keys(catalog) as Kind[]){const a=e.spawn(kind,'blue',500,500);const first=equipmentParts(a,0);const second=equipmentParts(a,100);expect(second.every((p,i)=>p.faces===first[i].faces)).toBe(true);a.selected=false;expect(visibleParts(a,0,.01).length).toBeGreaterThan(0);a.selected=true;expect(visibleParts(a,0,.01).length).toBe(first.length);}
 });
});
describe('level of detail by projected radius',()=>{
 const extent=(part:ReturnType<typeof equipmentParts>[number])=>{const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const f of part.faces)for(const v of [f.a,f.b,f.c])for(let i=0;i<3;i++){lo[i]=Math.min(lo[i],v[i]);hi[i]=Math.max(hi[i],v[i]);}return Math.max(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]);};
 it('keeps a part exactly while half its largest extent covers MIN_PART_RADIUS_PIXELS, at scales either side of every part threshold',()=>{
  const e=new GameEngine(),a=e.spawn('medic','blue',500,500);a.selected=false;
  const parts=equipmentParts(a,0),thresholds=[...new Set(parts.map(p=>MIN_PART_RADIUS_PIXELS/(extent(p)/2)))].sort((x,y)=>x-y);
  expect(thresholds.length).toBeGreaterThan(2);
  const counts:number[]=[];
  for(const t of thresholds){
   for(const [scale,expectKept] of [[t*1.001,true],[t*.999,false]] as const){
    const kept=new Set(visibleParts(a,0,scale).map(v=>v.index));
    parts.forEach((p,i)=>{if(Math.abs(MIN_PART_RADIUS_PIXELS/(extent(p)/2)-t)<1e-12&&kept.size>1)expect(kept.has(i)).toBe(expectKept);});
   }
   counts.push(visibleParts(a,0,thresholds[thresholds.length-1]*1.01).length);
  }
  const at=(scale:number)=>visibleParts(a,0,scale).length;
  expect(at(thresholds[thresholds.length-1]*1.01)).toBe(parts.length);
  expect(at(thresholds[0]*.5)).toBe(1);
  for(let i=1;i<thresholds.length;i++)expect(at(thresholds[i]*1.001)).toBeGreaterThanOrEqual(at(thresholds[i-1]*1.001));
 });
 it('a selected unit keeps every part at any scale, and the largest part survives when nothing passes',()=>{
  const e=new GameEngine(),a=e.spawn('mainTank','blue',500,500);a.selected=true;
  expect(visibleParts(a,0,1e-6)).toHaveLength(equipmentParts(a,0).length);a.selected=false;expect(visibleParts(a,0,1e-6)).toHaveLength(1);
 });
 it('the bounding sphere holds every vertex of every part of every kind, and is cached per kind',()=>{
  const e=new GameEngine();
  for(const kind of Object.keys(catalog) as Kind[]){const a=e.spawn(kind,'blue',500,500),r=actorRadius(a,0);let far=0;for(const p of equipmentParts(a,0))for(const f of p.faces)for(const v of [f.a,f.b,f.c]){const w=transformPart(p,v);far=Math.max(far,Math.hypot(w[0],w[1],w[2]));}expect(r).toBeGreaterThanOrEqual(far);expect(actorRadius(a,50)).toBe(r);}
 });
});

