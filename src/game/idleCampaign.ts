import {GameEngine} from './engine';
import {IRON_VALLEY,setTerrain} from './terrain';

/** Test support (enemyEconomy.test.ts and enemyEconomy.long.test.ts); the engine never imports it. */
export const redOf=(g:GameEngine,kind:string)=>g.actors.filter(a=>a.team==='red'&&a.kind===kind);

/**
 * A seed-1 campaign engine with an idle player, stepped until `until` returns true (checked after every step) or `maxSteps` have run.
 * The idle player builds no defence, so red's starting tank would raze the headquarters before red's own economy has paid for anything
 * (about step 7500 on this seed). The headquarters is held at full health so the income loop can be observed.
 */
export function idleCampaign(maxSteps:number,until:(g:GameEngine,step:number)=>boolean){
 setTerrain(IRON_VALLEY);
 const g=new GameEngine({seed:1});
 const hq=g.actors.find(a=>a.team==='blue'&&a.kind==='command')!,hqHp=hq.hp;
 let step=0;
 while(step<maxSteps&&g.running){hq.hp=hqHp;g.step();step++;if(until(g,step))break;}
 return {g,step};
}
