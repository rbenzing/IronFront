import {describe,it,expect} from 'vitest';
import {GameEngine} from './engine';
import {FOG_CELL} from './world';

describe('explored terrain memory',()=>{
 it('reveals ground around friendly forces at the start and keeps the far side shrouded',()=>{
  const game=new GameEngine();
  expect(game.fog.cols*FOG_CELL).toBe(1240);expect(game.fog.rows*FOG_CELL).toBe(900);
  expect(game.isExplored(185,270)).toBe(true);
  expect(game.isExplored(1200,880)).toBe(false);
 });
 it('keeps ground revealed after the unit that saw it leaves, without exposing hostiles there',()=>{
  const game=new GameEngine();
  const scout=game.spawn('rifle','blue',1000,640);
  game.revealExplored();
  expect(game.isExplored(1000,640)).toBe(true);
  game.actors=game.actors.filter(a=>a.id!==scout.id);
  game.revealExplored();
  expect(game.isExplored(1000,640)).toBe(true);
  expect(game.visibleActors.some(a=>a.team==='red')).toBe(false);
 });
 it('treats positions off the battlefield as unexplored',()=>{
  const game=new GameEngine();
  expect(game.isExplored(-5,10)).toBe(false);
  expect(game.isExplored(10,5000)).toBe(false);
 });
});
