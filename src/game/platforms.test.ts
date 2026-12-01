import {describe,it,expect} from 'vitest';
import {platformFor,platformProfiles} from './platforms';

describe('real-world platform reference library',()=>{
 it('provides dimensional, crew, propulsion, armament and protection data for primary modeled platforms',()=>{
  for(const kind of ['mainTank','apc','artillery','fighter','bomber','helicopter','destroyer','submarine'] as const){
   const p=platformFor(kind)!;
   expect(p.designation.length).toBeGreaterThan(4);
   expect(p.lengthM).toBeGreaterThan(1);
   expect(p.widthM).toBeGreaterThan(1);
   expect(p.massTonnes).toBeGreaterThan(0);
   expect(p.crew.length).toBeGreaterThan(0);
   expect(p.propulsion.length).toBeGreaterThan(4);
   expect(p.primaryWeapon.length).toBeGreaterThan(4);
   expect(p.protection.length).toBeGreaterThan(4);
   expect(p.source.startsWith('https://')).toBe(true);
  }
 });
 it('distinguishes an IFV, self-propelled howitzer, fighter and attack submarine by role and silhouette',()=>{
  expect(platformFor('apc')!.role.toLowerCase()).toContain('infantry fighting');
  expect(platformFor('artillery')!.role).toContain('howitzer');
  expect(platformFor('fighter')!.silhouette).toBe('fighter');
  expect(platformFor('submarine')!.silhouette).toBe('submarine');
 });
 it('does not pretend every fictional gameplay unit has a verified real-world platform',()=>{
  expect(platformFor('rifle')).toBeUndefined();
  expect(Object.keys(platformProfiles).length).toBeGreaterThanOrEqual(15);
 });
});

import {canEngage,weaponMultiplier} from './engine';

describe('real-platform mission compatibility',()=>{
 it('models the F-16 as multirole while keeping the A-10 focused on ground attack',()=>{
  expect(canEngage('fighter','mainTank')).toBe(true);
  expect(canEngage('fighter','fighter')).toBe(true);
  expect(canEngage('bomber','mainTank')).toBe(true);
  expect(canEngage('bomber','fighter')).toBe(false);
  expect(weaponMultiplier('bomber','mainTank')).toBeGreaterThan(weaponMultiplier('bomber','command'));
 });
 it('gives the Virginia-class submarine torpedo and land-attack roles',()=>{
  expect(canEngage('submarine','destroyer')).toBe(true);
  expect(canEngage('submarine','command')).toBe(true);
  expect(canEngage('submarine','mainTank')).toBe(false);
 });
 it('distinguishes Apache anti-armor capability from fighter aircraft',()=>{
  expect(weaponMultiplier('helicopter','mainTank')).toBeGreaterThan(weaponMultiplier('helicopter','fighter'));
 });
});
