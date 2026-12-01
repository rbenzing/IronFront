import {describe,it,expect} from 'vitest';
import {GameEngine} from '../game/engine';
import {suspensionTravel} from './Suspension';
import {equipmentParts} from './EquipmentMeshes';
describe('terrain-responsive running gear',()=>{
 it('bounds travel and keeps immutable geometry',()=>{const a=new GameEngine().spawn('mainTank','blue',620,400);a.velocity=30;const first=equipmentParts(a,0),second=equipmentParts(a,100);expect(first.map(p=>p.faces)).toEqual(second.map(p=>p.faces));expect(first.map(p=>p.z)).not.toEqual(second.map(p=>p.z));for(const p of second)expect(Math.abs(p.z)).toBeLessThanOrEqual(2.7);});
 it('samples independent contact points',()=>{const a=new GameEngine().spawn('scout','blue',570,400);expect(suspensionTravel(a,-8,0,0)).not.toEqual(suspensionTravel(a,8,0,0));});
});
