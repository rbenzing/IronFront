import {SIM_STEP_MS,type Actor,type GameEngine,type OreField} from '../game/engine';
import type {ImpactEffect,Projectile} from '../game/combat';
import {meshRenderer} from './MeshWorld';
import {pickMesh} from './MeshPicking';
import type {Camera,View} from '../render/Camera';
import {ACTOR_SNAP_DISTANCE,PROJECTILE_SNAP_DISTANCE,PosePresenter,actorPose,projectilePose} from './interpolation';
import {pace} from './simPacing';
import {MoveOrders} from './moveOrders';
import type {MoveLine} from '../render/plan';
import type {WorldBounds} from '../game/world';

/**
 * Presentation state of one game (ADR-0022): presenters for actors and shots, the player's move-order lines, the simulation time banked below one step
 * and its fraction `alpha`. View state only: never saved, never read by `src/game/`. One per game, so a new or loaded
 * game starts with no previous poses and an empty bank; the bank survives pause, menus and speed changes.
 */
export interface Presentation {actors:PosePresenter<Actor>;projectiles:PosePresenter<Projectile>;bank:number;alpha:number;orders:MoveOrders}

const presentations=new WeakMap<GameEngine,Presentation>();
/** The presentation of `engine`, created on first use. Keyed by engine so a new or loaded game (a new engine) always starts fresh. */
export function presentationOf(engine:GameEngine):Presentation{
 let p=presentations.get(engine);
 if(!p){p={actors:new PosePresenter(actorPose,ACTOR_SNAP_DISTANCE),projectiles:new PosePresenter(projectilePose,PROJECTILE_SNAP_DISTANCE),bank:0,alpha:0,orders:new MoveOrders()};presentations.set(engine,p);}
 return p;
}

/**
 * One frame of a running game: bank `elapsedMs` at `gameSpeed`, and for each whole step remember every actor's and shot's
 * pose just before `engine.step`; then publish the banked fraction as `alpha`. Returns the steps run. While `halted` nothing
 * runs and bank and alpha stay as they were, so alpha resumes where it froze.
 */
export function advanceFrame(engine:GameEngine,presentation:Presentation,elapsedMs:number,gameSpeed:number,halted:boolean):number{
 if(halted)return 0;
 const result=pace(presentation.bank,elapsedMs,gameSpeed);
 presentation.bank=result.bank;
 for(let i=0;i<result.steps;i++){presentation.actors.capture(engine.actors);presentation.projectiles.capture(engine.projectiles);engine.step(SIM_STEP_MS);}
 presentation.alpha=result.alpha;
 return result.steps;
}

/**
 * The player's move order, in one place for every control that gives one: the engine moves the selection, and unless the command
 * was taken by sandbox placement the presentation remembers the group so it draws its one fading line. `now` is the presentation
 * clock (the animation-frame clock the scene is drawn with); it defaults to `performance.now()`.
 */
export function issueMove(engine:GameEngine,presentation:Presentation,x:number,y:number,now:number=performance.now()):void{
 const placing=engine.placement!==null;
 engine.command(x,y);
 if(!placing)presentation.orders.order(engine.actors,now);
}

/** What the renderer is given besides the presented lists. */
export interface WorldFrame {actors:Actor[];projectiles:Projectile[];effects:ImpactEffect[];vision:{x:number;y:number;radius:number}[];ore:OreField[];simulationTime:number;explored:(x:number,y:number)=>boolean}
export type Renderer=Pick<Awaited<ReturnType<typeof meshRenderer>>,'draw'|'dispose'|'view'>;

/**
 * The single source the battlefield is drawn and picked from (ADR-0007). `draw` poses the engine's lists at the
 * presentation's alpha into this scene's own lists and draws those; `pick` reads only those lists, and the camera, canvas size
 * and time of the frame `draw` last put on screen, so a click lands on what the player saw. Nothing here hands out the raw
 * engine actors, so neither the renderer nor picking can be fed an unposed unit.
 */
export class PresentedScene {
 private actors:Actor[]=[];
 private shots:Projectile[]=[];
 private readonly moveLines:MoveLine[]=[];
 /** The frame on screen: set by `draw` (copies, so a later resize or camera move changes nothing until the next draw). */
 private readonly camera:Camera={x:0,y:0,distance:1,yaw:0,pitch:0};
 private readonly view:View={width:0,height:0};
 private time=0;
 private drawn=false;
 constructor(private renderer:Renderer){}
 draw(presentation:Presentation,world:WorldFrame,time:number,camera:Camera):void{
  const alpha=presentation.alpha;
  presentation.actors.present(world.actors,alpha,this.actors);presentation.projectiles.present(world.projectiles,alpha,this.shots);
  presentation.orders.update(this.actors,time,this.moveLines);
  this.renderer.draw(this.actors,time,world.vision,this.shots,world.effects,camera,world.ore,world.simulationTime,world.explored,this.moveLines);
  Object.assign(this.camera,camera);this.view.width=this.renderer.view.width;this.view.height=this.renderer.view.height;this.time=time;this.drawn=true;
 }
 /** The unit under a canvas pixel (origin top-left, CSS pixels) in the frame last drawn; undefined before the first draw. The
  * result is a view, read its `id`. */
 pick(canvasX:number,canvasY:number):Actor|undefined{
  if(!this.drawn||!(this.view.width>0&&this.view.height>0))return undefined;
  return pickMesh(this.actors,canvasX-this.view.width/2,canvasY-this.view.height/2,this.camera,this.view,this.time);
 }
 dispose():void{this.renderer.dispose();}
}

/** Opens the battlefield scene for a canvas; rejects with the backend's own Error if it cannot open. */
export const openScene=async(canvas:HTMLCanvasElement,world?:WorldBounds):Promise<PresentedScene>=>new PresentedScene(await meshRenderer(canvas,world));
