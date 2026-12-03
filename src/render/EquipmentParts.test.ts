import {describe,it,expect} from 'vitest';
import {GameEngine,catalog,type Kind} from '../game/engine';
import {equipmentParts,equipmentMesh} from './EquipmentMeshes';
describe('articulated GPU mesh parts',()=>{
 it('keeps local geometry immutable across animation states for every catalog entry',()=>{
  const e=new GameEngine();for(const kind of Object.keys(catalog) as Kind[]){const a=e.spawn(kind,'blue',500,500);const first=equipmentParts(a,0);a.angle=1.2;a.turretAngle=2.4;a.velocity=30;const second=equipmentParts(a,173);expect(second.map(p=>p.faces)).toEqual(first.map(p=>p.faces));}
 });
 it('moves rotor parts without changing their local geometry',()=>{const a=new GameEngine().spawn('helicopter','blue',500,500);expect(equipmentParts(a,0).map(p=>p.angle)).not.toEqual(equipmentParts(a,173).map(p=>p.angle));expect(equipmentMesh(a,0)).not.toEqual(equipmentMesh(a,173));});
});
