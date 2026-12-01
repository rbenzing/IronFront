import {describe,it,expect} from 'vitest';
import {rankForXP,rankInfo,emptyCareer,awardMedals} from './progression';
describe('unit career progression',()=>{
 it('promotes through the full hierarchy using cumulative experience',()=>{expect(rankForXP(0)).toBe(0);expect(rankForXP(80)).toBe(1);expect(rankForXP(9000)).toBe(12);});
 it('improves combat attributes with seniority',()=>{expect(rankInfo(8).damage).toBeGreaterThan(rankInfo(0).damage);expect(rankInfo(8).armor).toBeGreaterThan(rankInfo(0).armor);expect(rankInfo(8).reload).toBeLessThan(rankInfo(0).reload);});
 it('awards campaign medals for combat and survival milestones',()=>{const c=emptyCareer();c.battlesSurvived=3;awardMedals(c,15,3000);expect(c.medals).toContain('Distinguished Service');expect(c.medals).toContain('Campaign Survivor');expect(c.medals).toContain('Meritorious Conduct');});
});
