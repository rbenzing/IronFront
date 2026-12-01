import {describe,it,expect} from 'vitest';
import {GameEngine,catalog,lineKinds,lineSegments} from './engine';

// Default HQ sits at (185,270) with a 500-unit command radius; y=600 between x=200..400 is open ground.
const roads=(game:GameEngine)=>game.actors.filter(a=>a.kind==='road');

describe('line segments',()=>{
 it('spaces segments along the drag direction and always yields at least one',()=>{
  const segs=lineSegments(0,0,100,0,36);
  expect(segs.map(s=>s.x)).toEqual([0,36,72]);
  expect(segs.every(s=>s.y===0&&s.angle===0)).toBe(true);
  expect(lineSegments(5,5,5,5,36)).toEqual([{x:5,y:5,angle:0}]);
  expect(lineSegments(0,0,0,50,24)[1].angle).toBeCloseTo(Math.PI/2);
 });
});

describe('construction placement',()=>{
 it('lays a dragged road line, charging every segment after the prepaid first',()=>{
  const game=new GameEngine(),start=game.credits;
  game.buy('road');
  game.placeLine(200,600,380,600);
  const laid=roads(game);
  expect(laid).toHaveLength(6);
  expect(laid.every(r=>r.angle===0)).toBe(true);
  expect(game.credits).toBe(start-6*catalog.road.cost);
  expect(game.placement).toBeNull();
 });
 it('skips obstructed segments instead of aborting the line',()=>{
  const game=new GameEngine();
  game.spawn('rifle','blue',272,600);
  game.buy('road');
  game.placeLine(200,600,380,600);
  expect(roads(game)).toHaveLength(5);
  expect(game.message).toContain('1 obstructed');
 });
 it('stops laying when credits run out and reports the unfunded remainder',()=>{
  const game=new GameEngine();
  game.buy('road');
  game.credits=catalog.road.cost*2;
  game.placeLine(200,600,380,600);
  expect(roads(game)).toHaveLength(3);
  expect(game.credits).toBe(0);
  expect(game.message).toContain('3 unfunded');
 });
 it('keeps the order open with the reason when no segment is valid',()=>{
  const game=new GameEngine();
  game.buy('road');
  game.placeLine(1100,800,1200,800);
  expect(roads(game)).toHaveLength(0);
  expect(game.placement).toBe('road');
  expect(game.message).toBe('Construction site is beyond command radius.');
 });
 it('places a single non-line structure with placeLine at the press point',()=>{
  const game=new GameEngine();
  game.buy('power');
  game.placeLine(250,650,380,650);
  expect(game.actors.filter(a=>a.kind==='power'&&Math.round(a.x)===250&&Math.round(a.y)===650)).toHaveLength(1);
 });
 it('refunds a cancelled order and a pending order replaced by another purchase',()=>{
  const game=new GameEngine(),start=game.credits;
  game.buy('wall');
  game.cancelPlacement();
  expect(game.credits).toBe(start);
  expect(game.placement).toBeNull();
  game.buy('wall');game.buy('road');
  expect(game.placement).toBe('road');
  expect(game.credits).toBe(start-catalog.road.cost);
 });
 it('explains invalid sites',()=>{
  const game=new GameEngine();
  expect(game.placementError('road',300,600)).toBeNull();
  expect(game.placementError('road',185,270)).toBe('Construction site obstructed.');
  expect(game.placementError('shipyard',300,600)).toContain('southern coastline');
  expect(Object.keys(lineKinds).sort()).toEqual(['pipe','road','wall']);
 });
});

describe('area selection',()=>{
 it('replaces the selection by default and extends it with add',()=>{
  const game=new GameEngine();
  const a=game.spawn('rifle','blue',600,600),b=game.spawn('rifle','blue',700,600),hq=game.actors.find(x=>x.kind==='command')!;
  hq.selected=true;
  game.selectInArea((x)=>x<650);
  expect(a.selected).toBe(true);expect(b.selected).toBe(false);expect(hq.selected).toBe(false);
  game.selectInArea((x)=>x>650,true);
  expect(a.selected).toBe(true);expect(b.selected).toBe(true);
 });
});
