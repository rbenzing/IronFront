import {describe,it,expect} from 'vitest';
import {GameEngine,STARTING_CREDITS,catalog} from './engine';
describe('completion regressions',()=>{
 it('reserves enemy construction funds and persists the timed job',()=>{
 const g=new GameEngine();g.tick=18950;g.step(50);
 expect(g.enemyQueue.length).toBe(1);const job=g.enemyQueue[0];expect(job.remaining).toBeGreaterThan(0);
 expect(g.enemyCredits).toBe(STARTING_CREDITS-catalog[job.kind].cost);
 const r=new GameEngine();expect(r.restore(g.serialize())).toBe(true);expect(r.enemyQueue).toEqual(g.enemyQueue);
 for(let i=0;i<100;i++)r.step(50);expect(r.enemyQueue.length).toBe(0);
 expect(r.actors.filter(a=>a.team==='red'&&a.kind===job.kind).length).toBeGreaterThan(g.actors.filter(a=>a.team==='red'&&a.kind===job.kind).length);
 });
 it('records victory once and permits the next battle',()=>{
 const g=new GameEngine();g.actors=g.actors.filter(a=>a.team!=='red');g.step(50);expect(g.battleResult).toBe('blue');expect(g.campaignWins).toBe(1);g.step(50);expect(g.campaignWins).toBe(1);expect(g.nextBattle()).toBe(true);expect(g.battleResult).toBeNull();
 });
 it('removes passengers when their carrier is destroyed',()=>{
 const g=new GameEngine();const carrier=g.spawn('apc','blue',500,500),passenger=g.spawn('rifle','blue',500,500);passenger.embarkedIn=carrier.id;carrier.cargoIds=[passenger.id];carrier.hp=0;g.step(50);expect(g.actors.some(a=>a.id===passenger.id)).toBe(false);
 });
});
