import {SIM_STEP_MS,type Actor,type GameEngine,type OreField} from '../game/engine';
import type {ImpactEffect,Projectile} from '../game/combat';
import {meshRenderer} from './MeshWorld';
import {pickMesh} from './MeshPicking';
import type {Camera} from '../render/Camera';
import {ACTOR_SNAP_DISTANCE,PROJECTILE_SNAP_DISTANCE,PosePresenter,actorPose,projectilePose} from './interpolation';
import {pace} from './simPacing';

/**
 * Presentation state of one game (ADR-0022): presenters for actors and shots, the simulation time banked below one step
 * and its fraction `alpha`. View state only: never saved, never read by `src/game/`. One per game, so a new or loaded
 * game starts with no previous poses and an empty bank; the bank survives pause, menus and speed changes.
 */
export interface Presentation {actors:PosePresenter<Actor>;projectiles:PosePresenter<Projectile>;bank:number;alpha:number}

const presentations=new WeakMap<GameEngine,Presentation>();
/** The presentation of `engine`, created on first use. Keyed by engine so a new or loaded game (a new engine) always starts fresh. */
export function presentationOf(engine:GameEngine):Presentation{
 let p=presentations.get(engine);
 if(!p){p={actors:new PosePresenter(actorPose,ACTOR_SNAP_DISTANCE),projectiles:new PosePresenter(projectilePose,PROJECTILE_SNAP_DISTANCE),bank:0,alpha:0};presentations.set(engine,p);}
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

/** What the renderer is given besides the presented lists. */
export interface WorldFrame {actors:Actor[];projectiles:Projectile[];effects:ImpactEffect[];vision:{x:number;y:number;radius:number}[];ore:OreField[];simulationTime:number;explored:(x:number,y:number)=>boolean}
export type Renderer=Pick<ReturnType<typeof meshRenderer>,'draw'|'dispose'>;

/**
 * The single source the battlefield is drawn and picked from (ADR-0007). `draw` poses the engine's lists at the
 * presentation's alpha into this scene's own lists and draws those; `pick` reads only those lists. Nothing here hands out
 * the raw engine actors, so neither the renderer nor picking can be fed an unposed unit.
 */
export class PresentedScene {
 private actors:Actor[]=[];
 private shots:Projectile[]=[];
 constructor(private renderer:Renderer){}
 draw(presentation:Presentation,world:WorldFrame,time:number,camera:Camera):void{
  const alpha=presentation.alpha;
  presentation.actors.present(world.actors,alpha,this.actors);presentation.projectiles.present(world.projectiles,alpha,this.shots);
  this.renderer.draw(this.actors,time,world.vision,this.shots,world.effects,camera,world.ore,world.simulationTime,world.explored);
 }
 /** The unit under a screen point (relative to the view centre) as last drawn; the result is a view, read its `id`. */
 pick(x:number,y:number,camera:Camera,time:number):Actor|undefined{return pickMesh(this.actors,x,y,camera,time);}
 dispose():void{this.renderer.dispose();}
}

/** Create the WebGL 2 scene for a canvas; throws if WebGL 2 is unavailable. */
export const openScene=(canvas:HTMLCanvasElement):PresentedScene=>new PresentedScene(meshRenderer(canvas));
