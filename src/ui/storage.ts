import type {GameEngine} from '../game/engine';

/** Local persistence for the single campaign save slot and player options. Every function takes the store as a
 * parameter (default: window.localStorage) so it is testable and degrades gracefully when storage is unavailable. */
export type Store=Pick<Storage,'getItem'|'setItem'>;
const SAVE_KEY='ironfront-save-v1',SAVE_META_KEY='ironfront-save-meta-v1',OPTIONS_KEY='ironfront-options-v1';
const browserStore=():Store|null=>{try{return globalThis.localStorage??null;}catch{return null;}};

/** Summary of the saved campaign for menus. Saves written before metadata existed have no details. */
export interface SaveInfo {savedAt?:number;battleNumber?:number;campaignWins?:number}

export function saveCampaign(engine:GameEngine,store=browserStore(),now=Date.now()):boolean{
 if(!store)return false;
 try{
  store.setItem(SAVE_KEY,engine.serialize());
  store.setItem(SAVE_META_KEY,JSON.stringify({savedAt:now,battleNumber:engine.battleNumber,campaignWins:engine.campaignWins}));
  return true;
 }catch{return false;}
}

export function saveInfo(store=browserStore()):SaveInfo|null{
 if(!store?.getItem(SAVE_KEY))return null;
 try{const meta=JSON.parse(store.getItem(SAVE_META_KEY)??'{}');return meta&&typeof meta==='object'?meta:{};}catch{return {};}
}

export type LoadResult='loaded'|'missing'|'invalid';
export function loadCampaign(engine:GameEngine,store=browserStore()):LoadResult{
 const raw=store?.getItem(SAVE_KEY);
 if(!raw)return 'missing';
 return engine.restore(raw)?'loaded':'invalid';
}

export interface Options {gameSpeed:number;panSpeed:number;zoomSpeed:number;smoothZoom:boolean;showGuide:boolean}
export const defaultOptions:Options={gameSpeed:1,panSpeed:1,zoomSpeed:1,smoothZoom:true,showGuide:true};
/** Allowed values for numeric options; anything else read from storage falls back to the default. */
export const optionChoices={gameSpeed:[.5,1,1.5,2],panSpeed:[.5,1,1.5,2],zoomSpeed:[.5,1,2]} as const;

export function loadOptions(store=browserStore()):Options{
 let stored:Record<string,unknown>={};
 try{const parsed=JSON.parse(store?.getItem(OPTIONS_KEY)??'{}');if(parsed&&typeof parsed==='object')stored=parsed;}catch{/* corrupt options: use defaults */}
 const options={...defaultOptions};
 for(const key of Object.keys(optionChoices) as (keyof typeof optionChoices)[]){const v=stored[key];if((optionChoices[key] as readonly number[]).includes(v as number))options[key]=v as number;}
 for(const key of ['smoothZoom','showGuide'] as const){if(typeof stored[key]==='boolean')options[key]=stored[key] as boolean;}
 return options;
}

export function saveOptions(options:Options,store=browserStore()):boolean{
 if(!store)return false;
 try{store.setItem(OPTIONS_KEY,JSON.stringify(options));return true;}catch{return false;}
}
