import {describe,it,expect} from 'vitest';
import {battlefieldSun} from './Lighting';
describe('battlefield lighting',()=>{
 it('maintains a normalized above-ground light direction throughout the cycle',()=>{
  for(let t=0;t<=240000;t+=1000){const s=battlefieldSun(t);expect(Math.hypot(...s.direction)).toBeCloseTo(1);expect(s.direction[2]).toBeGreaterThan(0);}
 });
 it('repeats the light cycle',()=>{const a=battlefieldSun(0),b=battlefieldSun(240000);a.direction.forEach((v,i)=>expect(v).toBeCloseTo(b.direction[i]));});
});
