import {describe,it,expect} from 'vitest';
import {GameEngine,catalog,type Kind} from '../game/engine';
import {equipmentParts} from './EquipmentMeshes';
import {visibleParts} from './MeshLOD';
describe('screen-space mesh detail',()=>{
 it('reuses local faces and preserves selected detail for every kind',()=>{
 const e=new GameEngine();for(const kind of Object.keys(catalog) as Kind[]){const a=e.spawn(kind,'blue',500,500);const first=equipmentParts(a,0);const second=equipmentParts(a,100);expect(second.every((p,i)=>p.faces===first[i].faces)).toBe(true);a.selected=false;expect(visibleParts(a,0,.01).length).toBeGreaterThan(0);a.selected=true;expect(visibleParts(a,0,.01).length).toBe(first.length);}
 });
});
