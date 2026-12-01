import type {Domain, Kind} from './engine';

export interface CareerRecord {
  serviceMs:number; battlesSurvived:number; deployments:number; assists:number;
  damageDealt:number; damageTaken:number; aggression:number; accuracy:number;
  discipline:number; medals:string[]; lastPromotion:string;
}
export interface RankDefinition {name:string; threshold:number; damage:number; armor:number; reload:number; aggression:number; accuracy:number; morale:number;}
// Rank hierarchy is intentionally shared across branches; role specialization is displayed separately.
export const RANKS:RankDefinition[]=[
 {name:'Recruit',threshold:0,damage:1,armor:1,reload:1,aggression:1,accuracy:1,morale:1},
 {name:'Private',threshold:80,damage:1.04,armor:1.02,reload:.98,aggression:1.04,accuracy:1.03,morale:1.04},
 {name:'Lance Corporal',threshold:220,damage:1.08,armor:1.04,reload:.96,aggression:1.08,accuracy:1.06,morale:1.08},
 {name:'Corporal',threshold:430,damage:1.13,armor:1.07,reload:.94,aggression:1.12,accuracy:1.1,morale:1.12},
 {name:'Sergeant',threshold:720,damage:1.18,armor:1.1,reload:.92,aggression:1.16,accuracy:1.14,morale:1.16},
 {name:'Staff Sergeant',threshold:1100,damage:1.24,armor:1.13,reload:.9,aggression:1.2,accuracy:1.18,morale:1.2},
 {name:'Warrant Officer',threshold:1580,damage:1.3,armor:1.16,reload:.88,aggression:1.24,accuracy:1.22,morale:1.24},
 {name:'Lieutenant',threshold:2200,damage:1.37,armor:1.2,reload:.86,aggression:1.28,accuracy:1.27,morale:1.3},
 {name:'Captain',threshold:3000,damage:1.45,armor:1.24,reload:.84,aggression:1.32,accuracy:1.32,morale:1.36},
 {name:'Major',threshold:4000,damage:1.54,armor:1.28,reload:.82,aggression:1.36,accuracy:1.37,morale:1.42},
 {name:'Colonel',threshold:5300,damage:1.64,armor:1.33,reload:.8,aggression:1.4,accuracy:1.42,morale:1.5},
 {name:'Brigadier',threshold:6900,damage:1.75,armor:1.38,reload:.78,aggression:1.44,accuracy:1.48,morale:1.58},
 {name:'General',threshold:9000,damage:1.88,armor:1.44,reload:.76,aggression:1.48,accuracy:1.55,morale:1.68},
];
export const rankForXP=(xp:number)=>RANKS.reduce((n,r,i)=>xp>=r.threshold?i:n,0);
export const rankInfo=(rank:number)=>RANKS[Math.max(0,Math.min(RANKS.length-1,rank))];
export const careerDomain=(kind:Kind,domain:Domain)=>domain==='infantry'?'INFANTRY':domain==='vehicle'?'ARMORED':domain==='aircraft'?'AIR WING':domain==='naval'?'FLEET':domain.toUpperCase();
export function emptyCareer():CareerRecord{return {serviceMs:0,battlesSurvived:0,deployments:1,assists:0,damageDealt:0,damageTaken:0,aggression:50,accuracy:50,discipline:50,medals:[],lastPromotion:'Recruit'};}
export function awardMedals(c:CareerRecord,kills:number,xp:number){const add=(name:string)=>{if(!c.medals.includes(name))c.medals.push(name)};if(kills>=5)add('Combat Action');if(kills>=15)add('Distinguished Service');if(kills>=30)add('Warrior Laureate');if(c.battlesSurvived>=3)add('Campaign Survivor');if(c.battlesSurvived>=10)add('Iron Veteran');if(xp>=3000)add('Meritorious Conduct');}
