import {describe,it,expect} from 'vitest';
import {GameEngine} from './engine';
import {weatherAt,wetMobility,weatherVisibility} from './weather';
describe('simulation weather',()=>{
 it('reduces wet ground mobility by chassis and surface',()=>{
 expect(wetMobility('scout','mud',1)).toBeLessThan(wetMobility('mainTank','mud',1));
 expect(wetMobility('scout','road',1)).toBeGreaterThan(wetMobility('scout','mud',1));
 expect(wetMobility('fighter','mud',1)).toBe(1);
 });
 it('uses the persisted simulation clock for mobility and visibility',()=>{
 const g=new GameEngine();const dry=g.terrainFor('scout',345,555).speedFactor;const vision=g.visionSources[0].radius;
 g.tick=45000;expect(weatherAt(g.tick).rain).toBe(1);expect(g.terrainFor('scout',345,555).speedFactor).toBeLessThan(dry);expect(g.visionSources[0].radius).toBeLessThan(vision);
 const restored=new GameEngine();expect(restored.restore(g.serialize())).toBe(true);expect(restored.terrainFor('scout',345,555)).toEqual(g.terrainFor('scout',345,555));expect(weatherVisibility(1)).toBe(.75);
 });
});
