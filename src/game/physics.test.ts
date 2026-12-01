import {describe,it,expect} from 'vitest';
import {armorAspectMultiplier,integrateMotion,mobilityFor} from './physics';

describe('physical movement and directional protection',()=>{
 it('uses distinct mobility envelopes for tracked, wheeled, aircraft and naval platforms',()=>{
  expect(mobilityFor('scout').acceleration).toBeGreaterThan(mobilityFor('mainTank').acceleration);
  expect(mobilityFor('destroyer').turnRate).toBeLessThan(mobilityFor('mainTank').turnRate);
  expect(mobilityFor('fighter').turnRate).toBeLessThan(mobilityFor('helicopter').turnRate);
 });
 it('accelerates toward a waypoint and rotates within the platform turn-rate limit',()=>{
  const start={x:100,y:100,angle:0,velocity:0};
  const next=integrateMotion(start,{x:100,y:300},60,'mainTank',100);
  expect(next.velocity).toBeGreaterThan(0);
  expect(next.angle).toBeLessThan(Math.PI/2);
  expect(next.y).toBeGreaterThanOrEqual(100);
 });
 it('models stronger frontal protection on the Abrams than rear protection',()=>{
  const front=armorAspectMultiplier('mainTank',200,100,100,100,0);
  const rear=armorAspectMultiplier('mainTank',0,100,100,100,0);
  expect(front).toBeLessThan(rear);
  expect(armorAspectMultiplier('rifle',200,100,100,100,0)).toBe(1);
 });
});
