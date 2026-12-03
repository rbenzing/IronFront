import {describe,it,expect,afterEach} from 'vitest';
import {GameEngine,STARTING_CREDITS,catalog} from './engine';
import {IRON_VALLEY,setTerrain} from './terrain';

/** The enemy economy (WP-032): the red side starts with the player's credits and cannot wait forever on an item it can never afford. */
afterEach(()=>setTerrain(IRON_VALLEY));

const redOf=(g:GameEngine,kind:string)=>g.actors.filter(a=>a.team==='red'&&a.kind===kind);
/** The planner runs when the tick crosses a 9.5 s boundary after 14 s; this tick makes the next step plan. */
const PLAN_TICK=18950;

describe('enemy starting funds',()=>{
 it('the player and the enemy start a campaign with the same shared constant',()=>{
  const g=new GameEngine();
  expect(g.credits).toBe(STARTING_CREDITS);
  expect(g.enemyCredits).toBe(STARTING_CREDITS);
  expect(STARTING_CREDITS).toBe(3200);
 });
 it('a save written before the enemy had its own funds restores to the shared constant',()=>{
  const g=new GameEngine(),save=JSON.parse(g.serialize()) as Record<string,unknown>;
  delete save.enemyCredits;
  const r=new GameEngine();expect(r.restore(JSON.stringify(save))).toBe(true);
  expect(r.enemyCredits).toBe(STARTING_CREDITS);
 });
});

describe('enemy income loop',()=>{
 it('an unfunded campaign engine with an idle player gets a refinery, a harvester, rising credits and a combat unit',()=>{
  setTerrain(IRON_VALLEY);
  const g=new GameEngine({seed:1});
  const MAX_STEPS=12000;
  let lowAfterPurchases=Infinity,rose=false,combatAt=-1,prev=g.enemyCredits;
  const startingTanks=redOf(g,'lightTank').length;
  // The idle player builds no defence, so red's starting tank would raze the headquarters before red's own economy has paid for
  // anything (about step 7500 on this seed). The headquarters is held at full health so the income loop can be observed to the end.
  const hq=g.actors.find(a=>a.team==='blue'&&a.kind==='command')!,hqHp=hq.hp;
  for(let i=1;i<=MAX_STEPS&&g.running;i++){
   hq.hp=hqHp;g.step();
   const earning=redOf(g,'refinery').length>0&&redOf(g,'harvester').length>0;
   if(earning){
    if(g.enemyCredits>prev)rose=true;
    if(g.enemyQueue.length===0)lowAfterPurchases=Math.min(lowAfterPurchases,g.enemyCredits);
   }
   prev=g.enemyCredits;
   if(combatAt<0&&redOf(g,'lightTank').length>startingTanks){combatAt=i;break;}
  }
  expect(redOf(g,'refinery').length,'red refineries').toBeGreaterThan(0);
  expect(redOf(g,'harvester').length,'red harvesters').toBeGreaterThan(0);
  expect(rose,'enemyCredits rose at least once after the income pair existed').toBe(true);
  expect(Number.isFinite(lowAfterPurchases)).toBe(true);
  expect(combatAt,`first red Stryker within ${MAX_STEPS} steps`).toBeGreaterThan(0);
 });
});

describe('planner anti-deadlock',()=>{
 /** The stalled situation of the old rule: power, refinery and factory built, no harvester, 700 credits, no income. */
 const stalled=()=>{
  setTerrain(IRON_VALLEY);
  const g=new GameEngine({seed:1});
  g.actors=g.actors.filter(a=>a.team!=='red'||a.kind==='command'||a.kind==='power'||a.kind==='factory');
  g.spawn('refinery','red',1000,600);g.spawn('power','red',960,700);
  g.enemyCredits=700;g.tick=PLAN_TICK;
  return g;
 };
 it('with no income and an unaffordable harvester next, it builds a combat unit instead of idling',()=>{
  const g=stalled();
  expect(g.enemyCredits).toBeLessThan(catalog.harvester.cost);
  g.step();
  expect(g.enemyQueue.map(j=>j.kind)).toEqual(['lightTank']);
  expect(g.enemyCredits).toBe(700-catalog.lightTank.cost);
  for(let i=0;i<400&&g.enemyQueue.length;i++)g.step();
  expect(redOf(g,'lightTank').length).toBe(1);
 });
 it('with a refinery-harvester pair earning, an unaffordable item still waits for income',()=>{
  const g=stalled();g.spawn('harvester','red',990,620);g.spawn('lightTank','red',900,600);
  // Enough for a Stryker, not for the repair depot it wants next: an earning side must wait, not divert.
  g.enemyCredits=700;
  expect(g.enemyCredits).toBeGreaterThanOrEqual(catalog.lightTank.cost);
  expect(g.enemyCredits).toBeLessThan(catalog.repair.cost);
  g.step();
  expect(g.enemyQueue).toEqual([]);
  expect(g.enemyCredits).toBe(700);
 });
 it('a harvester with no refinery is not income: it still builds a combat unit',()=>{
  const g=stalled();g.actors=g.actors.filter(a=>!(a.team==='red'&&a.kind==='refinery'));g.spawn('harvester','red',990,620);
  expect(g.enemyCredits).toBeLessThan(catalog.refinery.cost);
  g.step();
  expect(g.enemyQueue.map(j=>j.kind)).toEqual(['lightTank']);
 });
 it('when the harvester is affordable it is still chosen first',()=>{
  const g=stalled();g.enemyCredits=900;
  g.step();
  expect(g.enemyQueue.map(j=>j.kind)).toEqual(['harvester']);
 });
 it('with no income and too little even for a combat unit it stays idle without error',()=>{
  const g=stalled();g.enemyCredits=100;
  g.step();
  expect(g.enemyQueue).toEqual([]);
  expect(g.enemyCredits).toBe(100);
 });
});
