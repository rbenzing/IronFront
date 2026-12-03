import {ParticleSystem} from './Particles';
import {defaultCamera} from '../render/Camera';
import {createGlRenderer} from '../render/gl';
import {FramePlan,buildFogHeights,buildTerrainVertices,inVision,planFrame,type MoveLine,type PlanScene} from '../render/plan';
import type {Actor,OreField} from '../game/engine';
import {IRON_VALLEY} from '../game/terrain';
import type {WorldBounds} from '../game/world';
import type {Projectile,ImpactEffect} from '../game/combat';

/**
 * The shell's face of the battlefield renderer: owns the WebGL 2 context and the particle simulation, and each frame asks
 * `planFrame` what to draw and `createGlRenderer` to draw it. Everything else about a frame is decided in `src/render/`.
 * The terrain is built here, once per renderer: a new game may have set a different map (`setTerrain`) before opening one.
 */
export function meshRenderer(canvas:HTMLCanvasElement,world:WorldBounds=IRON_VALLEY){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:true});if(!gl)throw Error("WebGL 2 is required");
 const terrain=buildTerrainVertices(world),renderer=createGlRenderer(gl,terrain);
 const particles=new ParticleSystem(),plan=new FramePlan(),view={width:0,height:0};
 // One scene object, refilled every frame; the vision test closes over it so no closure is made per frame.
 const scene:PlanScene={actors:[],time:0,simulationTime:0,vision:[],shots:[],ore:[],particles:particles.particles,terrain,world,fogHeights:buildFogHeights(world)};
 const visible=(x:number,y:number)=>inVision(scene.vision,x,y);
 return {
  draw(actors:Actor[],time:number,vision:{x:number;y:number;radius:number}[],shots:Projectile[]=[],effects:ImpactEffect[]=[],camera=defaultCamera(world),ore:OreField[]=[],simulationTime=time,explored?:(x:number,y:number)=>boolean,moveLines?:readonly MoveLine[]){
   const ratio=devicePixelRatio||1;view.width=canvas.clientWidth;view.height=canvas.clientHeight;
   if(canvas.width!==Math.round(view.width*ratio)||canvas.height!==Math.round(view.height*ratio)){canvas.width=Math.round(view.width*ratio);canvas.height=Math.round(view.height*ratio);}
   scene.actors=actors;scene.time=time;scene.simulationTime=simulationTime;scene.vision=vision;scene.shots=shots;scene.ore=ore;scene.explored=explored;scene.moveLines=moveLines;
   particles.update(time,actors,effects,visible);
   renderer.execute(planFrame(scene,camera,view,plan),canvas.width,canvas.height);
  },
  /** The canvas size in CSS pixels as of the last draw: what picking projects with. */
  view,
  dispose(){renderer.dispose();},
 };
}
