import {describe,it,expect} from 'vitest';
import {GameEngine} from './engine';

/** Box selection (`selectInArea`): the engine decides who may be selected; the caller only says what is inside the box. */
describe('selectInArea',()=>{
 const everything=()=>true;
 it('selects blue mobile units inside the box and nothing else: not red units, not embarked units, not structures',()=>{
  const e=new GameEngine(),blue=e.spawn('mainTank','blue',500,500),red=e.spawn('mainTank','red',510,500),structure=e.spawn('barracks','blue',520,500);
  const transport=e.spawn('apc','blue',530,500),inside=e.spawn('rifle','blue',540,500);inside.embarkedIn=transport.id;
  e.actors.forEach(a=>{a.selected=false;});
  e.selectInArea(a=>a.x>=495&&a.x<=545&&a.y>=495&&a.y<=505);
  expect([blue.selected,red.selected,structure.selected,transport.selected,inside.selected]).toEqual([true,false,false,true,false]);
 });
 it('a red unit in the box is not selected even when the box takes everything',()=>{
  const e=new GameEngine(),red=e.spawn('mainTank','red',500,500);
  e.selectInArea(everything);expect(red.selected).toBeFalsy();
  expect(e.actors.filter(a=>a.selected).every(a=>a.team==='blue')).toBe(true);
 });
 it('an embarked blue unit in the box is not selected even when the box takes everything',()=>{
  const e=new GameEngine(),carrier=e.spawn('apc','blue',500,500),passenger=e.spawn('rifle','blue',500,500);passenger.embarkedIn=carrier.id;
  e.selectInArea(everything);expect(passenger.selected).toBeFalsy();expect(carrier.selected).toBe(true);
 });
 it('replaces the selection unless asked to add: the second box either keeps or drops the first',()=>{
  const e=new GameEngine(),left=e.spawn('mainTank','blue',100,100),right=e.spawn('mainTank','blue',900,100);
  e.selectInArea(a=>a.x<500);expect([left.selected,right.selected]).toEqual([true,false]);
  e.selectInArea(a=>a.x>500,true);expect([left.selected,right.selected]).toEqual([true,true]);
  e.selectInArea(a=>a.x>500);expect([left.selected,right.selected]).toEqual([false,true]);
 });
 it('hands the predicate the unit itself, so the caller can test where it is drawn',()=>{
  const e=new GameEngine(),seen:number[]=[];e.spawn('fighter','blue',300,300);
  e.selectInArea(a=>{seen.push(a.id);return false;});
  expect(seen.length).toBeGreaterThan(0);expect(seen.every(id=>e.actors.some(a=>a.id===id))).toBe(true);
 });
});
