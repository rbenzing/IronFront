import {describe,it,expect,afterEach} from 'vitest';
import {GameEngine} from './engine';
import {IRON_VALLEY,setTerrain} from './terrain';

afterEach(()=>setTerrain(IRON_VALLEY));

describe('a Large sandbox, run end to end',()=>{
 it('drives a main tank from (100,100) to (2300,1200) within 32 units in 2400 steps',()=>{
  const g=new GameEngine({sandboxSeed:1234,size:'large'});setTerrain(g.terrain);
  const tank=g.spawn('mainTank','blue',100,100);tank.selected=true;
  g.command(2300,1200);
  let steps=0,best=Infinity;
  for(;steps<2400;steps++){g.step(50);best=Math.min(best,Math.hypot(tank.x-2300,tank.y-1200));if(best<=32)break;}
  expect(best).toBeLessThanOrEqual(32);
 });
});
