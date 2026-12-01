import {describe,it,expect} from 'vitest';
import {GameEngine} from './engine';
import {serviceVehicle} from './logistics';
describe('mobile logistics',()=>{
 it('conserves finite stores and excludes hostile units',()=>{const e=new GameEngine(),s=e.spawn('supplyTruck','blue',600,500),t=e.spawn('mainTank','blue',640,500);t.fuel=0;s.cargo=5;expect(serviceVehicle(s,t,1)).toBe(5);expect(t.fuel).toBe(5);expect(s.cargo).toBe(0);t.team='red';s.cargo=10;expect(serviceVehicle(s,t,1)).toBe(0);});
 it('restores damaged subsystems and persists stores',()=>{const e=new GameEngine(),s=e.spawn('recoveryVehicle','blue',600,500),t=e.spawn('mainTank','blue',640,500);t.engineCondition=.5;expect(serviceVehicle(s,t,1)).toBe(10);expect(t.engineCondition).toBe(.75);const restored=new GameEngine();expect(restored.restore(e.serialize())).toBe(true);expect(restored.actors.find(a=>a.id===s.id)?.cargo).toBe(230);});
});
