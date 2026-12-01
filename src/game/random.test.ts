import {describe,it,expect} from 'vitest';
import {DEFAULT_SEED,nextRandomState,randomValue} from './random';

const draw=(seed:number,n:number)=>{let s=seed;const out:number[]=[];for(let i=0;i<n;i++){s=nextRandomState(s);out.push(randomValue(s));}return {out,s};};

describe('seeded random stream',()=>{
 it('yields the reference sequence for seed 1 and leaves the expected state',()=>{
  const {out,s}=draw(1,3);
  expect(out).toEqual([0.6270739405881613,0.002735721180215478,0.5274470399599522]);
  expect(s).toBe(1199730144);
 });
 it('yields the reference first value for seed 0',()=>{expect(draw(0,1).out[0]).toBe(0.26642920868471265);});
 it('uses seed 1 by default',()=>{expect(DEFAULT_SEED).toBe(1);});
 it('keeps the state an unsigned 32-bit integer and every value in [0,1)',()=>{
  for(const seed of [0,1,0x7fffffff,0xffffffff,0xffffffff-0x6D2B79F5+1]){
   let s=seed;
   for(let i=0;i<2000;i++){s=nextRandomState(s);expect(Number.isInteger(s)&&s>=0&&s<=0xffffffff).toBe(true);const v=randomValue(s);expect(v>=0&&v<1).toBe(true);}
  }
 });
});
