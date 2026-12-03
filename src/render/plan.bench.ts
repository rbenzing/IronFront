import {bench,describe} from 'vitest';
import {GameEngine,catalog,type Actor,type Kind} from '../game/engine';
import {FramePlan,planFrame,type PlanScene} from './plan';
import {staticFog,staticTerrain} from './testScenes';
import {IRON_VALLEY} from '../game/terrain';

/** 200 actors spread over the map, a tenth selected, in a 1920x1080 view at the default distance and pitch. */
function scene():PlanScene{
 const e=new GameEngine({seed:1}),kinds=Object.keys(catalog) as Kind[],actors:Actor[]=[];
 for(let i=0;i<200;i++){const a=e.spawn(kinds[i%kinds.length],i%2?'blue':'red',40+(i*97)%1160,40+(i*61)%820);a.selected=i%10===0;a.angle=i*.37;actors.push(a);}
 e.revealExplored();
 return {actors,time:0,simulationTime:0,vision:e.visionSources,shots:[],ore:[],particles:[],terrain:staticTerrain,world:IRON_VALLEY,fogHeights:staticFog,explored:(x,y)=>e.isExplored(x,y)};
}

describe('planFrame',()=>{
 const s=scene(),camera={x:620,y:450,distance:1200,yaw:.3,pitch:.96},view={width:1920,height:1080},plan=new FramePlan();
 bench('200 actors, reused plan',()=>{planFrame(s,camera,view,plan);});
 const all={...s,actors:s.actors.map(a=>({...a,selected:true}))};
 bench('200 actors, all selected',()=>{planFrame(all,camera,view,plan);});
});
