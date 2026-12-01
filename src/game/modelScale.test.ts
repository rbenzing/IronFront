import {describe,it,expect} from 'vitest';
import {platformModelScale} from '../ui/PlatformModels';
import {platformFor} from './platforms';

describe('dimension-driven equipment silhouettes',()=>{
 it('normalizes the Abrams silhouette to the public length-to-beam ratio',()=>{
  const scale=platformModelScale('mainTank')!,p=platformFor('mainTank')!;
  expect(scale.x).toBeGreaterThan(0);
  expect(scale.y).toBeGreaterThan(0);
  expect((42*scale.x)/(20*scale.y)).toBeCloseTo(p.lengthM/p.widthM,5);
 });
 it('uses flight-deck width for carrier planform proportions',()=>{
  const scale=platformModelScale('carrier')!,p=platformFor('carrier')!;
  expect((58*scale.x)/(17*scale.y)).toBeCloseTo(p.lengthM/p.flightDeckWidthM!,5);
 });
 it('leaves units without a defensible reference profile on the generic model path',()=>{
  expect(platformModelScale('rifle')).toBeNull();
 });
});
