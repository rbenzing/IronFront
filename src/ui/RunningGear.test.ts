import {describe,it,expect} from 'vitest';
import {GameEngine} from '../game/engine';
import {equipmentParts,transformPart} from './EquipmentMeshes';
describe('distance-driven running gear',()=>{
 it('rotates around the axle without changing cached geometry or drifting at rest',()=>{
 const a=new GameEngine().spawn('supplyTruck','blue',500,500);
 const first=equipmentParts(a,0).filter(p=>p.pitch!==undefined);
 expect(first.length).toBe(8);a.travelDistance=10;
 const next=equipmentParts(a,0).filter(p=>p.pitch!==undefined);
 expect(next[0].faces).toBe(first[0].faces);expect(next[0].pitch).not.toBe(first[0].pitch);
 expect(equipmentParts(a,100).filter(p=>p.pitch!==undefined).map(p=>p.pitch)).toEqual(next.map(p=>p.pitch));
 const p=next[0];expect(transformPart(p,[0,0,0])).toEqual([p.x,p.y,p.z]);
 });
});
