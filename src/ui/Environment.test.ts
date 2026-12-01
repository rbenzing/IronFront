import {describe,it,expect} from 'vitest';
import {vegetation,weatherAt} from './Environment';
import {terrainAt} from '../game/terrain';
describe('environment',()=>{it('places deterministic vegetation on suitable terrain',()=>{const plants=vegetation();expect(plants.length).toBeGreaterThan(0);expect(plants).toEqual(vegetation());for(const p of plants)expect(['grass','scrub']).toContain(terrainAt(p.x,p.y));});it('bounds weather across a cycle',()=>{for(let t=0;t<=180000;t+=1000){const w=weatherAt(t);expect(w.rain).toBeGreaterThanOrEqual(0);expect(w.rain).toBeLessThanOrEqual(1);expect(w.cloud).toBeLessThanOrEqual(.65);}});});
