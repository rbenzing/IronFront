import type {Actor} from '../game/engine';
import type {MoveLine} from '../render/plan';

/** How long a move-order line takes to fade from full opacity to nothing. */
export const MOVE_LINE_FADE_MS=3000;
/** A unit whose target moved further than this from the one recorded at the order has been given another order. */
const RETARGET_TOLERANCE=1;

interface Group {x:number;y:number;shownAt:number;wasSelected:boolean;ids:number[];sumX:number;sumY:number;selected:boolean}
interface Member {group:Group;targetX:number;targetY:number;stamp:number}

/**
 * The player's move orders as the presentation shows them (ADR-0012): render-only, never saved, never read by `src/game/`. Units
 * ordered together in one command form a group that draws ONE line, from the middle of its members to the clicked point. The line
 * is drawn for `MOVE_LINE_FADE_MS` after the order, fading linearly, and again for as long after a member is selected anew. Time
 * is passed in (`now`, ms, any steady clock), never read here. A member leaves its group when it dies, is embarked, arrives
 * (no target), or is given another order, by the player (it joins the new group) or by the engine (its target moves).
 */
export class MoveOrders {
 private groups:Group[]=[];
 private readonly members=new Map<number,Member>();
 private readonly pool:MoveLine[]=[];
 private frame=0;

 /** Records the order the player just gave: call right after `engine.command` with the engine's actors. Every selected, living
  * blue unit that now has a target is a member; units the command left without a target are not. The line ends at the middle of
  * the members' assigned targets (the engine clamps the clicked point per domain, so this is where the group is really going). */
 order(actors:readonly Actor[],now:number):void{
  const group:Group={x:0,y:0,shownAt:now,wasSelected:true,ids:[],sumX:0,sumY:0,selected:true};
  for(const a of actors){
   if(a.team!=='blue'||!a.selected||a.hp<=0||a.embarkedIn||a.targetX===undefined||a.targetY===undefined)continue;
   this.leave(a.id);
   group.ids.push(a.id);group.x+=a.targetX;group.y+=a.targetY;this.members.set(a.id,{group,targetX:a.targetX,targetY:a.targetY,stamp:this.frame});
  }
  // Units that were ordered before and are not any more (or the command gave none a target) are dropped by `update`.
  if(group.ids.length){group.x/=group.ids.length;group.y/=group.ids.length;this.groups.push(group);}
 }

 /** Advances the groups against this frame's presented actors and fills `out` with the lines to draw (reusing its objects). */
 update(actors:readonly Actor[],now:number,out:MoveLine[]):void{
  const frame=++this.frame,groups=this.groups;
  for(let i=0;i<groups.length;i++){const g=groups[i];g.sumX=0;g.sumY=0;g.selected=false;}
  for(let i=0;i<actors.length;i++){
   const a=actors[i],m=this.members.get(a.id);if(!m)continue;
   if(a.hp<=0||a.embarkedIn||a.targetX===undefined||a.targetY===undefined||Math.abs(a.targetX-m.targetX)>RETARGET_TOLERANCE||Math.abs(a.targetY-m.targetY)>RETARGET_TOLERANCE){this.leave(a.id);continue;}
   m.stamp=frame;m.group.sumX+=a.x;m.group.sumY+=a.y;if(a.selected)m.group.selected=true;
  }
  // Members missing from this frame's actors (dead and removed) leave too; then groups with nobody left.
  let kept=0;
  for(let i=0;i<groups.length;i++){
   const g=groups[i];
   for(let k=g.ids.length-1;k>=0;k--)if(this.members.get(g.ids[k])!.stamp!==frame)this.leave(g.ids[k]);
   if(g.ids.length)groups[kept++]=g;
  }
  groups.length=kept;
  out.length=0;
  for(let i=0;i<kept;i++){
   const g=groups[i];
   if(g.selected&&!g.wasSelected)g.shownAt=now;
   g.wasSelected=g.selected;
   const opacity=Math.min(1,1-(now-g.shownAt)/MOVE_LINE_FADE_MS);
   if(!(opacity>0))continue;
   let line=this.pool[out.length];if(!line){line={fromX:0,fromY:0,toX:0,toY:0,opacity:1};this.pool.push(line);}
   line.fromX=g.sumX/g.ids.length;line.fromY=g.sumY/g.ids.length;line.toX=g.x;line.toY=g.y;line.opacity=opacity;
   out.push(line);
  }
 }

 /** Units currently in a group (diagnostics and tests). */
 get memberCount():number{return this.members.size;}

 private leave(id:number):void{
  const m=this.members.get(id);if(!m)return;
  const ids=m.group.ids,at=ids.indexOf(id);if(at>=0){ids[at]=ids[ids.length-1];ids.pop();}
  this.members.delete(id);
 }
}
