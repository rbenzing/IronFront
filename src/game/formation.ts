import type {Point} from './geometry';
export interface FormationMember extends Point {id:number;radius:number}
/** Assign reachable destinations without reusing occupied slots. All coordinates are game units. */
export function assignFormation<T extends FormationMember>(members:T[],goal:Point,route:(member:T,point:Point)=>Point[]):Map<number,Point[]> {
 const result=new Map<number,Point[]>(); if(!members.length)return result;
 const spacing=Math.max(32,...members.map(m=>m.radius*2+12));
 const center={x:members.reduce((s,m)=>s+m.x,0)/members.length,y:members.reduce((s,m)=>s+m.y,0)/members.length};
 const angle=Math.atan2(goal.y-center.y,goal.x-center.x),c=Math.cos(angle),s=Math.sin(angle);
 const slots:Point[]=[]; const limit=Math.ceil(Math.sqrt(members.length))+3;
 for(let row=-limit;row<=limit;row++)for(let col=-limit;col<=limit;col++)slots.push({x:goal.x+spacing*(row*c-col*s),y:goal.y+spacing*(row*s+col*c)});
 slots.sort((a,b)=>Math.hypot(a.x-goal.x,a.y-goal.y)-Math.hypot(b.x-goal.x,b.y-goal.y));
 const reserved:{point:Point;radius:number}[]=[];
 const pending=[...members].sort((a,b)=>Math.hypot(a.x-goal.x,a.y-goal.y)-Math.hypot(b.x-goal.x,b.y-goal.y)||a.id-b.id);
 for(const m of pending){const candidates=slots.slice(0,Math.min(slots.length,members.length*4+16)).sort((a,b)=>Math.hypot(a.x-goal.x,a.y-goal.y)+.25*Math.hypot(a.x-m.x,a.y-m.y)-Math.hypot(b.x-goal.x,b.y-goal.y)-.25*Math.hypot(b.x-m.x,b.y-m.y));for(const p of candidates){if(reserved.some(r=>Math.hypot(r.point.x-p.x,r.point.y-p.y)<r.radius+m.radius+4))continue;const path=route(m,p);const end=path.at(-1);if(!end||reserved.some(r=>Math.hypot(r.point.x-end.x,r.point.y-end.y)<r.radius+m.radius+4))continue;reserved.push({point:end,radius:m.radius});result.set(m.id,path);break;}}
 return result;
}

export interface MovingMember {id:number;formationId:number;speed:number;blockedMs:number}
/** Pace active members by the slowest mobile member. Immobilized members do not
 * freeze the group; temporary obstruction slows peers without deadlocking them. */
export function formationSpeedCaps(members:MovingMember[]):Map<number,number>{
 const groups=new Map<number,MovingMember[]>(),caps=new Map<number,number>();
 for(const m of members){const group=groups.get(m.formationId)??[];group.push(m);groups.set(m.formationId,group);}
 for(const group of groups.values()){
  const mobile=group.filter(m=>m.speed>0);if(mobile.length<2)continue;
  const pace=Math.min(...mobile.map(m=>m.speed));
  const congested=mobile.some(m=>m.blockedMs>300);
  for(const m of mobile)caps.set(m.id,pace*(congested&&m.blockedMs<=300?.65:1));
 }
 return caps;
}
