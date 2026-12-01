import {describe,it,expect} from 'vitest';
import {GameEngine,catalog,type Kind} from '../game/engine';
import {equipmentMesh} from './EquipmentMeshes';
import {pickMesh} from './MeshPicking';
import {defaultCamera,projectPoint,surfaceHeight} from './Camera';
describe('shared mesh geometry and picking',()=>{
 it('covers every catalog entry with finite triangles',()=>{const e=new GameEngine();for(const k of Object.keys(catalog) as Kind[]){const a=e.spawn(k,'blue',500,500);const faces=equipmentMesh(a,100);expect(faces.length).toBeGreaterThan(0);expect(faces.every(f=>[...f.a,...f.b,...f.c].every(Number.isFinite))).toBe(true);}});
 it('picks a rotated aircraft by its visible geometry',()=>{const e=new GameEngine(),a=e.spawn('fighter','blue',500,500),c={...defaultCamera(),rotation:1,zoom:2};a.angle=.8;const p=projectPoint(a.x,a.y,surfaceHeight(a.x,a.y)+28,c);expect(pickMesh([a],p.x,p.y,c,0)?.id).toBe(a.id);expect(pickMesh([a],p.x+500,p.y,c,0)).toBeUndefined();});
});
