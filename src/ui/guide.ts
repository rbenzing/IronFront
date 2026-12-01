import {catalog,type Actor,type GameEngine} from '../game/engine';

/** Onboarding checklist. Steps are derived from game state where possible; the two interaction-only steps
 * (selecting and ordering) are reported by the UI through `GuideProgress`. */
export interface GuideProgress {selected:boolean;commanded:boolean}
/** Friendly counts when the operation began, so "train" and "build" complete on new assets only. */
export interface GuideBaseline {units:number;structures:number}
export interface GuideStep {id:string;title:string;hint:string;done:boolean}

const friendly=(a:Actor)=>a.team==='blue'&&a.hp>0;
const isUnit=(a:Actor)=>catalog[a.kind].speed>0;
const isBuilt=(a:Actor)=>{const d=catalog[a.kind].domain;return d==='structure'||d==='infrastructure';};

export function guideBaseline(engine:GameEngine):GuideBaseline{
 const blue=engine.actors.filter(friendly);
 return {units:blue.filter(isUnit).length,structures:blue.filter(isBuilt).length};
}

export function guideSteps(engine:GameEngine,progress:GuideProgress,baseline:GuideBaseline):GuideStep[]{
 const blue=engine.actors.filter(friendly);
 return [
  {id:'select',title:'Select your forces',hint:'Drag a box over your units on the map, click one, or press A to select every combat unit.',done:progress.selected},
  {id:'move',title:'Give a move order',hint:'With units selected, right-click the ground to move there, or right-click an enemy to attack it.',done:progress.commanded},
  {id:'train',title:'Train reinforcements',hint:'Open the TROOPS or LAND tab and click a unit card. It trains in the Production Queue and deploys at your base.',done:engine.buildQueue.length>0||blue.filter(isUnit).length>baseline.units},
  {id:'build',title:'Expand your base',hint:'Open BASE or INFRA, click a card, then click the map near your HQ. Roads, walls and conduits can be dragged out as a line.',done:blue.filter(isBuilt).length>baseline.structures},
  {id:'scout',title:'Find the enemy',hint:'Hostile forces hide in the dark shroud to the south-east. Send units out to reveal the map.',done:engine.visibleActors.some(a=>a.team==='red')},
  {id:'win',title:'Destroy the hostile command',hint:'Mass an attack force and destroy the red headquarters to win the operation.',done:engine.battleResult==='blue'},
 ];
}
