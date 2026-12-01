import {describe,it,expect} from 'vitest';
import {footprint,overlaps,lineOfSight,rideFactor} from './geometry';
describe('geometry',()=>{
 it('preserves relative platform dimensions',()=>expect(footprint('mainTank').length/footprint('mainTank').width).toBeCloseTo(9.7/3.7));
 it('detects overlapping and separated footprints',()=>{const a={kind:'mainTank' as const,x:0,y:0,angle:0};expect(overlaps(a,{...a,x:5})).toBe(true);expect(overlaps(a,{...a,x:100})).toBe(false);});
 it('blocks sight across an intervening ridge',()=>expect(lineOfSight({x:0,y:0},{x:100,y:0},2,2,x=>x>40&&x<60?10:0)).toBe(false));
 it('permits sight over flat ground',()=>expect(lineOfSight({x:0,y:0},{x:100,y:0},2,2,()=>0)).toBe(true));
 it('leaves aircraft ride unaffected',()=>expect(rideFactor('fighter','mud',.3)).toBe(1));
});
