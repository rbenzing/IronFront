import {describe,it,expect,afterEach} from 'vitest';
import {GameEngine,catalog} from './engine';
import {IRON_VALLEY,activeTerrain,elevationAt,randomTerrain,setTerrain,terrainAt} from './terrain';

afterEach(()=>setTerrain(IRON_VALLEY));

describe('terrain layouts',()=>{
 it('keeps the Iron Valley campaign map identical to the original fixed formulas',()=>{
  const original=(x:number,y:number)=>7.5*Math.sin(x/155)*Math.cos(y/178)+11*Math.exp(-Math.pow((x-620)/58,2))*Math.sin((y+40)/185)+3.2*Math.sin((x+y)/72)+2.1*Math.cos((x-2*y)/91);
  for(const [x,y] of [[0,0],[345,555],[620,300],[1100,640]])expect(elevationAt(x,y)).toBeCloseTo(original(x,y),10);
  expect(terrainAt(345,555)).toBe('mud');expect(terrainAt(600,100)).toBe('rock');expect(terrainAt(255,170)).toBe('scrub');expect(terrainAt(100,690)).toBe('shore');expect(terrainAt(100,800)).toBe('water');
 });
 it('generates the same map for the same seed and different maps for different seeds',()=>{
  expect(randomTerrain(42)).toEqual(randomTerrain(42));
  expect(randomTerrain(42)).not.toEqual(randomTerrain(43));
 });
 it('switches every terrain query to the active layout while keeping the fixed southern coast',()=>{
  const layout=randomTerrain(7);
  setTerrain(layout);
  expect(activeTerrain()).toBe(layout);
  const here=elevationAt(300,300);
  setTerrain(randomTerrain(8));
  expect(elevationAt(300,300)).not.toBeCloseTo(here,6);
  setTerrain(layout);
  expect(terrainAt(400,800)).toBe('water');
  expect(terrainAt(layout.ridge.x,300)).toBe('rock');
 });
});

describe('sandbox mode',()=>{
 const sandbox=()=>{const game=new GameEngine({sandboxSeed:1234});setTerrain(game.terrain);return game;};
 it('starts empty, fully revealed, with a seeded terrain and ore',()=>{
  const game=sandbox();
  expect(game.actors).toHaveLength(0);
  expect(game.isExplored(1200,880)).toBe(true);
  expect(game.terrain).toEqual(randomTerrain(1234));
  expect(game.oreFields.length).toBeGreaterThan(0);
  expect(new GameEngine({sandboxSeed:1234}).oreFields).toEqual(game.oreFields);
 });
 it('unlocks everything and never spends credits',()=>{
  const game=sandbox(),credits=game.credits;
  expect((Object.keys(catalog) as (keyof typeof catalog)[]).every(k=>game.prerequisites(k))).toBe(true);
  game.buy('carrier');
  expect(game.placement).toBe('carrier');
  game.place(600,800);
  game.buy('road');game.placeLine(100,300,500,300);
  expect(game.credits).toBe(credits);
  expect(game.actors.filter(a=>a.kind==='road').length).toBeGreaterThan(5);
 });
 it('places anywhere on the map, repeatedly, until placement is stopped, without refunds',()=>{
  const game=sandbox();
  game.buy('advancedPower');
  game.place(1100,200);game.place(200,200);
  expect(game.actors.filter(a=>a.kind==='advancedPower')).toHaveLength(2);
  expect(game.placement).toBe('advancedPower');
  const credits=game.credits;
  game.cancelPlacement();
  expect(game.placement).toBeNull();
  expect(game.credits).toBe(credits);
 });
 it('deploys units instantly where clicked, but only on terrain they can use',()=>{
  const game=sandbox();
  game.buy('destroyer');
  expect(game.placementError('destroyer',600,300)).toMatch(/cannot deploy/);
  game.place(600,800);
  expect(game.actors.some(a=>a.kind==='destroyer'&&a.x===600&&a.y===800)).toBe(true);
  expect(game.buildQueue).toHaveLength(0);
 });
 it('can place hostile forces, shows everything, and never ends the game',()=>{
  const game=sandbox();
  game.placementTeam='red';
  game.buy('mainTank');game.place(900,300);
  game.placementTeam='blue';
  game.buy('mainTank');game.place(300,300);
  expect(game.actors.map(a=>a.team).sort()).toEqual(['blue','red']);
  expect(game.visibleActors).toHaveLength(2);
  for(let i=0;i<200;i++)game.step(50);
  expect(game.battleResult).toBeNull();
  expect(game.powerOnline).toBe(true);
 });
});
