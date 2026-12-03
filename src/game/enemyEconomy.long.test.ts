import {describe,it,expect,afterEach} from 'vitest';
import {IRON_VALLEY,setTerrain} from './terrain';
import {idleCampaign,redOf} from './idleCampaign';

/**
 * The end of the enemy's build order (WP-032). The fast suite stops the idle-campaign run once the income pair has paid out (about step
 * 900); the first extra combat unit comes only after red has also built its repair depot, supply truck and recovery vehicle on that
 * income, about 10,000 steps (over 8 simulated minutes, a second or more of wall time) into the run, so it is checked here.
 */
afterEach(()=>setTerrain(IRON_VALLEY));

describe('enemy income loop, to the first combat unit',()=>{
 it('an unfunded campaign engine with an idle player builds a combat unit on its income within 12,000 steps',()=>{
  const MAX_STEPS=12000;
  let startingTanks=-1;
  const {g,step}=idleCampaign(MAX_STEPS,(g)=>{
   if(startingTanks<0)startingTanks=redOf(g,'lightTank').length;
   return redOf(g,'lightTank').length>startingTanks;
  });
  expect(redOf(g,'refinery').length,'red refineries').toBeGreaterThan(0);
  expect(redOf(g,'harvester').length,'red harvesters').toBeGreaterThan(0);
  expect(redOf(g,'lightTank').length-startingTanks,`first red Stryker within ${MAX_STEPS} steps (ran ${step})`).toBeGreaterThan(0);
 });
});
