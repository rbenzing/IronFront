import {describe,it,expect} from 'vitest';
import {GameEngine} from '../game/engine';
import {guideBaseline,guideSteps} from './guide';

const none={selected:false,commanded:false};
const done=(game:GameEngine,progress=none,baseline=guideBaseline(game))=>Object.fromEntries(guideSteps(game,progress,baseline).map(s=>[s.id,s.done]));

describe('onboarding guide',()=>{
 it('starts with nothing complete in a new operation',()=>{
  expect(Object.values(done(new GameEngine())).some(Boolean)).toBe(false);
 });
 it('reports UI-only steps from progress flags',()=>{
  const d=done(new GameEngine(),{selected:true,commanded:true});
  expect(d.select).toBe(true);expect(d.move).toBe(true);
 });
 it('completes training on a queued order or a new unit, and building on a new structure',()=>{
  const game=new GameEngine(),baseline=guideBaseline(game);
  game.buy('rifle');
  expect(done(game,none,baseline).train).toBe(true);
  game.spawn('power','blue',300,600);
  expect(done(game,none,baseline).build).toBe(true);
 });
 it('completes scouting only once a hostile is actually visible, and winning on victory',()=>{
  const game=new GameEngine(),baseline=guideBaseline(game);
  game.spawn('scout','blue',1000,640);
  expect(done(game,none,baseline).scout).toBe(true);
  game.battleResult='blue';
  expect(done(game,none,baseline).win).toBe(true);
 });
});
