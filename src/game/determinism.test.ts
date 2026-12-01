import {describe,it,expect,vi,afterEach} from 'vitest';
import {GameEngine,SIM_STEP_MS,catalog} from './engine';
import {DEFAULT_SEED,nextRandomState} from './random';
import {IRON_VALLEY,setTerrain} from './terrain';
import {buildScenario,replenish} from './benchScenario';
import type {Scenario} from './benchScenario';

afterEach(()=>{vi.restoreAllMocks();setTerrain(IRON_VALLEY);});

const STEPS=900;
/** The one shared script: orders and purchases at fixed steps, then one step. */
const act=(g:GameEngine,i:number)=>{
 if(i===10){g.selectAll();g.command(700,400);}
 if(i===20){g.buy('rifle');g.buy('medic');g.buy('mainTank');}
 if(i===300){g.selectAll();g.command(560,300);}
 if(i===500){g.selectAll();g.command(820,560);}
 // Later purchases make post-cut production draw from the stream, so a lost or reset stream shows in the state.
 if(i===560||i===700){g.buy('rifle');g.buy('rifle');}
 g.step();
};
const runTo=(g:GameEngine,from:number,to:number)=>{for(let i=from;i<to;i++)act(g,i);};
const finals=new Map<number,string>();
/** The save after the whole script; one run per seed is shared by the tests that compare it. */
const final=(seed:number)=>{let save=finals.get(seed);if(save===undefined){const g=new GameEngine({seed});runTo(g,0,STEPS);save=g.serialize();finals.set(seed,save);}return save;};
/** A save with the random state removed: what is left is game state only, so a difference is caused by the stream, not by the seed field. */
const withoutRng=(raw:string)=>{const doc=JSON.parse(raw) as Record<string,unknown>;delete doc.rng;return JSON.stringify(doc);};
const doc=(g:GameEngine)=>JSON.parse(g.serialize()) as Record<string,unknown>;
const advance=(g:GameEngine,n:number)=>{for(let i=0;i<n;i++)g.step();};

/** Both commands only (so neither side has won), plus whatever the scenario spawns. */
const arena=(seed:number)=>{const g=new GameEngine({seed});g.actors=g.actors.filter(a=>a.kind==='command');return g;};
/** A medic and eight rifles at 30% hp, no enemy contact: only healing changes state. */
const medicRun=(seed:number)=>{
 const g=arena(seed);g.spawn('medic','blue',300,300);
 for(let i=0;i<8;i++)g.spawn('rifle','blue',310+i*4,310).hp=Math.round(catalog.rifle.hp*.3);
 advance(g,400);
 return g;
};
const BATTLE_STEPS=1200;
const BATTLE_CUT=301;
/** Both sides fight: tanks and rifles in range, a medic and wounded rifles behind. */
const battle=(seed:number)=>{
 const g=arena(seed);g.spawn('medic','blue',300,300);
 for(let i=0;i<5;i++)g.spawn('rifle','blue',310+i*4,310).hp=5;
 g.spawn('mainTank','blue',600,400);g.spawn('mainTank','red',680,400);g.spawn('rifle','blue',600,430);g.spawn('rifle','red',680,430);
 return g;
};

describe('deterministic engine (ADR-0021)',()=>{
 it('T1: same seed and script give equal saves at every 100-step checkpoint',()=>{
  const a=new GameEngine({seed:1}),b=new GameEngine({seed:1});
  expect(a.serialize()).toBe(b.serialize());
  for(let i=0;i<STEPS;i++){
   act(a,i);act(b,i);
   if((i+1)%100===0){
    const sa=a.serialize(),sb=b.serialize();
    if(sa!==sb)expect.fail(`first difference at step ${i+1}`);
   }
  }
  expect(SIM_STEP_MS).toBe(50);
 });
 it('T2: different seeds give different saves',()=>{expect(final(1)).not.toBe(final(2));});
 it('T2b: different seeds differ in game state, not only in the rng field',()=>{expect(withoutRng(final(1))).not.toBe(withoutRng(final(2)));});
 it('T2c: the script consumes the stream: rng equals the reference state after the counted draws',()=>{
  // Draw sites: one per medic per step (alive after the step), one per unit the player's production finishes.
  // N is counted from outside the engine, from the actors visible after each step.
  const g=new GameEngine({seed:1});
  const seen=new Set(g.actors.map(a=>a.id));
  let draws=0;
  for(let i=0;i<STEPS;i++){
   act(g,i);
   draws+=g.actors.filter(a=>a.kind==='medic').length;
   for(const a of g.actors)if(!seen.has(a.id)){seen.add(a.id);if(a.team==='blue')draws++;}
  }
  expect(draws).toBeGreaterThan(0);
  let expected=1;for(let i=0;i<draws;i++)expected=nextRandomState(expected);
  expect(g.rng).not.toBe(1);
  expect(g.rng).toBe(expected);
 });
 it.each([250,400,650])('T3: save at step %i, restore into another seed, continue: identical to the uninterrupted run',(cut)=>{
  const whole=final(1);
  const a=new GameEngine({seed:1});runTo(a,0,cut);
  const saved=a.serialize();
  const b=new GameEngine({seed:2});
  expect(b.restore(saved)).toBe(true);
  expect(b.serialize()).toBe(saved);
  runTo(a,cut,STEPS);runTo(b,cut,STEPS);
  expect(a.serialize()).toBe(b.serialize());
  expect(a.serialize()).toBe(whole);
 });
 it('T4: never calls Math.random',()=>{
  const spy=vi.spyOn(Math,'random');
  runTo(new GameEngine({seed:1}),0,STEPS);
  expect(spy).not.toHaveBeenCalled();
 });
 describe('T5: migration from schema 11',()=>{
  const base=()=>{const g=new GameEngine({seed:5});runTo(g,0,120);return JSON.parse(g.serialize()) as Record<string,unknown>;};
  it('restores a version 11 save with a message and no rng from the default seed, and re-saves as 12',()=>{
   const old:Record<string,unknown>={...base(),version:11,message:'old status line'};delete old.rng;
   const g=new GameEngine({seed:9});
   expect(g.restore(JSON.stringify(old))).toBe(true);
   expect(g.rng).toBe(DEFAULT_SEED);
   const out=JSON.parse(g.serialize()) as Record<string,unknown>;
   expect(out.version).toBe(12);expect(out.rng).toBe(DEFAULT_SEED);expect('message' in out).toBe(false);
  });
  it('falls back to the default seed when rng is not a number',()=>{
   const g=new GameEngine({seed:9});
   expect(g.restore(JSON.stringify({...base(),rng:'abc'}))).toBe(true);
   expect(g.rng).toBe(DEFAULT_SEED);
  });
  it('round-trips a version 12 save exactly',()=>{
   const raw=JSON.stringify(base());
   const g=new GameEngine({seed:9});expect(g.restore(raw)).toBe(true);
   expect(g.serialize()).toBe(raw);
  });
 });
 describe('state that changes only through the stream',()=>{
  it('medic healing: same seed twice gives identical saves',()=>{expect(medicRun(3).serialize()).toBe(medicRun(3).serialize());});
  it('medic healing: different seeds give different hp with rng removed',()=>{
   const hp=(g:GameEngine)=>g.actors.filter(a=>a.kind==='rifle').map(a=>a.hp);
   const a=medicRun(1),b=medicRun(2);
   expect(hp(a).some(v=>v>catalog.rifle.hp*.3)).toBe(true);
   expect(hp(a)).not.toEqual(hp(b));
   expect(withoutRng(a.serialize())).not.toBe(withoutRng(b.serialize()));
  });
  it('battle: same seed twice gives identical saves; projectiles, damage and kills occur',()=>{
   const a=battle(1),b=battle(1);const ids=a.actors.map(x=>x.id);
   let flight=0;
   for(let i=0;i<BATTLE_STEPS;i++){a.step();b.step();if(a.projectiles.length>0)flight++;}
   expect(a.serialize()).toBe(b.serialize());
   expect(flight).toBeGreaterThan(0);
   expect(a.actors.some(x=>x.team==='red'&&x.hp<x.maxHp)).toBe(true);
   expect(ids.some(id=>!a.actors.some(x=>x.id===id))).toBe(true);
  });
  it('battle: different seeds differ with rng removed',()=>{
   const a=battle(1),b=battle(2);advance(a,BATTLE_STEPS);advance(b,BATTLE_STEPS);
   expect(withoutRng(a.serialize())).not.toBe(withoutRng(b.serialize()));
  });
  it('battle: save with a projectile in flight, restore into another seed, continue: identical to the uninterrupted run',()=>{
   const whole=battle(1);advance(whole,BATTLE_STEPS);
   const a=battle(1);advance(a,BATTLE_CUT);
   expect(a.projectiles.length).toBeGreaterThan(0);
   const saved=a.serialize();
   const b=new GameEngine({seed:2});expect(b.restore(saved)).toBe(true);
   expect(b.projectiles.length).toBe(a.projectiles.length);
   expect(b.projectiles[0].x).toBe(a.projectiles[0].x);
   expect(b.projectiles[0].y).toBe(a.projectiles[0].y);
   advance(a,BATTLE_STEPS-BATTLE_CUT);advance(b,BATTLE_STEPS-BATTLE_CUT);
   expect(a.serialize()).toBe(b.serialize());
   expect(a.serialize()).toBe(whole.serialize());
  });
 });
 describe('state read directly after restore',()=>{
  it('restores the explored cells that no unit currently sees',()=>{
   const a=arena(1);const scout=a.spawn('rifle','blue',1000,100);a.step();
   expect(a.isExplored(1000,100)).toBe(true);
   a.actors=a.actors.filter(x=>x!==scout);a.step();
   expect(a.visionSources.some(v=>Math.hypot(v.x-1000,v.y-100)<v.radius)).toBe(false);
   const b=new GameEngine({seed:2});expect(b.restore(a.serialize())).toBe(true);
   expect(b.isExplored(1000,100)).toBe(true);
   expect(b.isExplored(1100,650)).toBe(false);
  });
 });
 describe('legacy fog: a schema 10 save has no explored field',()=>{
  const legacy=(battleResult?:string)=>{
   const g=arena(1);g.spawn('rifle','blue',1000,100);g.step();
   const save=doc(g);delete save.explored;save.version=10;if(battleResult)save.battleResult=battleResult;
   const r=new GameEngine({seed:2});expect(r.restore(JSON.stringify(save))).toBe(true);return r;
  };
  it('explores the cells around the player units',()=>{
   const r=legacy();expect(r.running).toBe(true);
   expect(r.isExplored(1000,100)).toBe(true);expect(r.isExplored(185,270)).toBe(true);expect(r.isExplored(1100,650)).toBe(false);
  });
  it('does so also when the save has a battle result, where step returns early',()=>{
   const r=legacy('blue');expect(r.running).toBe(false);r.step();
   expect(r.isExplored(1000,100)).toBe(true);expect(r.isExplored(185,270)).toBe(true);
  });
 });
 describe('seed and step defaults',()=>{
  it('step() with no argument advances tick by SIM_STEP_MS',()=>{const g=new GameEngine();g.step();expect(g.tick).toBe(SIM_STEP_MS);});
  it('sandboxSeed seeds the stream; an explicit seed wins',()=>{
   expect(new GameEngine({sandboxSeed:7}).rng).toBe(7);
   expect(new GameEngine({seed:3,sandboxSeed:7}).rng).toBe(3);
  });
  it.each([[-1,4294967295],[1.9,1],[-0.5,0],[2**32+1,1],[NaN,0]])('normalises constructor seed %s to %s',(seed,expected)=>{expect(new GameEngine({seed}).rng).toBe(expected);});
  it.each([[-1,4294967295],[1.9,1]])('restores a saved rng of %s as %s',(rng,expected)=>{
   const save=doc(new GameEngine({seed:1}));save.rng=rng;
   const g=new GameEngine({seed:9});expect(g.restore(JSON.stringify(save))).toBe(true);expect(g.rng).toBe(expected);
  });
 });

 describe('golden: serialize() hashes of combat scenarios (pins target acquisition; captured before the WP-027 optimisation)',()=>{
  /** FNV-1a, 32 bit, over UTF-16 code units: a fixed string maps to one literal. */
  const hash=(text:string)=>{let h=0x811c9dc5;for(let i=0;i<text.length;i++)h=Math.imul(h^text.charCodeAt(i),0x01000193)>>>0;return h.toString(16).padStart(8,'0');};
  const CHECKPOINTS=[75,150,225,300];
  /** Runs the scenario with its between-step upkeep and returns the hash at each checkpoint. */
  const run=(s:Scenario)=>{const out:string[]=[];for(let i=1;i<=CHECKPOINTS[CHECKPOINTS.length-1];i++){s.engine.step();replenish(s);if(CHECKPOINTS.includes(i))out.push(hash(s.engine.serialize()));}return out;};
  /** Armies about 530 px apart, so most pairs start out of range; every third blue unit advances on the red block. */
  const sparse=()=>{
   const s=buildScenario(12);
   for(const slot of s.slots){
    const dx=slot.team==='blue'?-150:300;
    slot.x+=dx;slot.actor.x+=dx;
    if(slot.team==='blue'&&s.slots.indexOf(slot)%3===0){slot.actor.targetX=slot.x+420;slot.actor.targetY=slot.y;}
   }
   return s;
  };
  it.each([[300,350,250],[300,250,350]])('equal distances: the enemy earlier in actor order is the target (spawned at y=%i then y=%i)',(_,firstY,secondY)=>{
   const g=arena(1);const shooter=g.spawn('rifle','blue',300,300);
   g.spawn('rifle','red',300,firstY);g.spawn('rifle','red',300,secondY);
   g.step();
   // The turret turns to the chosen target: toward the first spawned, not the second.
   expect(shooter.turretAngle).toBe(Math.atan2(firstY-300,0));
  });
  it('dense bench scenario, 12 per team',()=>{expect(run(buildScenario(12))).toEqual(['6d11c9e1','2b6e8a7a','83fc25ed','25dfcb24']);});
  it('sparse scenario: armies far apart, some units approaching',()=>{expect(run(sparse())).toEqual(['01e05f9d','f8187045','be11b1a4','9934db98']);});
 });
});
