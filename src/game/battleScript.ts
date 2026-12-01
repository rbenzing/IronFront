import type {GameEngine,Kind} from './engine';
import {catalog} from './engine';

/** The scripted blue player for the long-battle harness: a small policy, deterministic, no randomness of its own. */
const HQ={x:185,y:270};
const ENEMY_BASE={x:1000,y:620};
/** Rally point near the HQ where the army defends between attacks. */
const RALLY={x:430,y:330};
/** Units bought in rotation, mixing infantry and vehicles, long and short range, one medic in six. */
const UNIT_CYCLE:Kind[]=['rifle','lightTank','rocket','mainTank','grenadier','medic'];
const ARMY_CAP=12;
const ATTACK_PERIOD=3000,ATTACK_AT=1800,RECALL_AT=2700;
const ATTACK_MIN_ARMY=8;
/** Once per cycle one unit is sent to a point out in the southern sea, like a mis-click; the engine must stop it at the shore. */
const PROBE_AT=1200,PROBE={x:620,y:885};
/** The script thinks once per second of simulated time. */
const THINK_EVERY=20;
/** Credits kept back when buying units so structures and harvesters stay affordable. */
const RESERVE=250;
const MAX_SITE_TRIES=24;
const TURRET_AFTER=2400,TURRETS=2;
const HARVESTERS=2;

export interface ScriptState{unitIndex:number;siteIndex:number;siteTries:number}
export const newScriptState=():ScriptState=>({unitIndex:0,siteIndex:0,siteTries:0});

/** Build sites in rings around the HQ, all inside the 500-unit command radius; the engine rejects the unusable ones. */
const SITES:{x:number;y:number}[]=[];
for(let r=130;r<=420;r+=70)for(let k=0;k<12;k++){const a=k*Math.PI/6+r*.01;SITES.push({x:Math.round(HQ.x+Math.cos(a)*r),y:Math.round(HQ.y+Math.sin(a)*r)});}

const count=(g:GameEngine,kind:Kind)=>{let n=0;for(const a of g.actors)if(a.team==='blue'&&a.kind===kind)n++;return n;};
const armySize=(g:GameEngine)=>{let n=0;for(const a of g.actors)if(a.team==='blue'&&catalog[a.kind].speed>0&&a.kind!=='harvester')n++;return n;};

/** Next structure the base wants, or null: power first, then economy, production, then defence. */
function wantedStructure(g:GameEngine,step:number):Kind|null{
 if(g.powerGeneration<g.powerUse+60)return 'power';
 if(count(g,'refinery')<1)return 'refinery';
 if(count(g,'barracks')<1)return 'barracks';
 if(count(g,'factory')<1)return 'factory';
 if(step>=TURRET_AFTER&&count(g,'turret')<TURRETS)return 'turret';
 return null;
}

function tryPlace(g:GameEngine,s:ScriptState){
 const site=SITES[s.siteIndex%SITES.length];s.siteIndex++;s.siteTries++;
 g.place(site.x,site.y);
 if(!g.placement)s.siteTries=0;
 else if(s.siteTries>=MAX_SITE_TRIES){g.cancelPlacement();s.siteTries=0;}
}

/** One scripted turn, called before `step()` with the number of steps already taken. */
export function scriptTurn(g:GameEngine,step:number,s:ScriptState):void{
 if(g.placement){tryPlace(g,s);return;}
 const phase=step%ATTACK_PERIOD;
 if(phase===ATTACK_AT&&armySize(g)>=ATTACK_MIN_ARMY){g.selectAll();g.command(ENEMY_BASE.x,ENEMY_BASE.y);return;}
 if(phase===PROBE_AT){
  const scout=g.actors.find(a=>a.team==='blue'&&a.kind==='rifle');
  if(scout){g.selectById(scout.id);g.command(PROBE.x,PROBE.y);}
  return;
 }
 if(phase===RECALL_AT){g.selectAll();g.command(RALLY.x,RALLY.y);return;}
 if(step%THINK_EVERY!==0)return;
 const structure=wantedStructure(g,step);
 if(structure&&g.credits>=catalog[structure].cost){g.buy(structure);if(g.placement)tryPlace(g,s);return;}
 if(g.buildQueue.length>=2)return;
 if(count(g,'harvester')<HARVESTERS&&g.credits>=catalog.harvester.cost){g.buy('harvester');return;}
 if(armySize(g)>=ARMY_CAP)return;
 // Next affordable kind in rotation, so one expensive kind never blocks the cheaper ones behind it.
 for(let i=0;i<UNIT_CYCLE.length;i++){
  const kind=UNIT_CYCLE[(s.unitIndex+i)%UNIT_CYCLE.length];
  if(g.credits>=catalog[kind].cost+RESERVE){g.buy(kind);s.unitIndex+=i+1;return;}
 }
}
