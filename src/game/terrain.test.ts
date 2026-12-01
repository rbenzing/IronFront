import {describe,it,expect} from 'vitest';
import {terrainAt,terrainSlope,terrainSpeedFactor,terrainTraversalCost} from './terrain';

describe('terrain and chassis mobility',()=>{
 it('defines deterministic grass, scrub, rock, mud, shoreline and water zones',()=>{
  expect(terrainAt(100,400)).toBe('grass');
  expect(terrainAt(255,170)).toBe('scrub');
  expect(terrainAt(620,300)).toBe('rock');
  expect(terrainAt(345,555)).toBe('mud');
  expect(terrainAt(600,690)).toBe('shore');
  expect(terrainAt(600,740)).toBe('water');
 });
 it('penalizes wheeled vehicles more than tracked armor in soft ground',()=>{
  expect(terrainSpeedFactor('scout','mud')).toBeLessThan(terrainSpeedFactor('mainTank','mud'));
 });
 it('allows amphibious assault vehicles to traverse water while conventional ground vehicles cannot',()=>{
  expect(terrainSpeedFactor('amphibious','water')).toBeGreaterThan(0);
  expect(terrainSpeedFactor('mainTank','water')).toBe(0);
  expect(terrainSpeedFactor('destroyer','water')).toBe(1);
  expect(terrainSpeedFactor('destroyer','grass')).toBe(0);
 });
 it('makes rocky slopes more expensive to traverse than level grass',()=>{
  expect(terrainSlope(620,300)).toBeGreaterThanOrEqual(0);
  expect(terrainTraversalCost('mainTank',620,300)).toBeGreaterThan(terrainTraversalCost('mainTank',100,400));
 });
 it('keeps aircraft independent of ground terrain',()=>{
  expect(terrainSpeedFactor('fighter','mud',.3)).toBe(1);
  expect(terrainSpeedFactor('fighter','water',.3)).toBe(1);
 });
});
