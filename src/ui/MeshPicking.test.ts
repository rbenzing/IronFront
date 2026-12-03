import {describe,it,expect} from 'vitest';
import {GameEngine,catalog,type Actor,type Kind} from '../game/engine';
import {ACTOR_SNAP_DISTANCE,PosePresenter,actorPose} from './interpolation';
import {equipmentMesh} from '../render/EquipmentMeshes';
import {pickMesh} from './MeshPicking';
import {defaultCamera,surfaceHeight,worldToScreen} from '../render/Camera';
import type {ScreenPoint} from '../render/math';

const view={width:1280,height:1024},at=(x:number,y:number,z:number,c=defaultCamera())=>worldToScreen(x,y,z,c,view,{x:0,y:0,depth:0} as ScreenPoint)!;
describe('shared mesh geometry and picking',()=>{
 it('covers every catalog entry with finite triangles',()=>{const e=new GameEngine();for(const k of Object.keys(catalog) as Kind[]){const a=e.spawn(k,'blue',500,500);const faces=equipmentMesh(a,100);expect(faces.length).toBeGreaterThan(0);expect(faces.every(f=>[...f.a,...f.b,...f.c].every(Number.isFinite))).toBe(true);}});
 it('picks a rotated aircraft by its visible geometry',()=>{const e=new GameEngine(),a=e.spawn('fighter','blue',500,500),c={...defaultCamera(),x:500,y:500,yaw:1,distance:300};a.angle=.8;const p=at(a.x,a.y,surfaceHeight(a.x,a.y)+28,c);expect(pickMesh([a],p.x,p.y,c,view,0)?.id).toBe(a.id);expect(pickMesh([a],p.x+500,p.y,c,view,0)).toBeUndefined();});
 it('picks an interpolated actor at its presented pose and not at its raw engine position',()=>{
  const e=new GameEngine(),a=e.spawn('rifle','blue',500,500),c={...defaultCamera(),x:510,y:500,distance:200},p=new PosePresenter<Actor>(actorPose,ACTOR_SNAP_DISTANCE),out:Actor[]=[];
  p.capture(e.actors);a.x=520;
  const shownView=p.present([a],.5,out),pos=(x:number)=>at(x,500,surfaceHeight(x,500)+3,c);
  expect(shownView[0].x).toBe(510);expect(a.x).toBe(520);
  const shown=pos(510),raw=pos(520);
  expect(pickMesh(shownView,shown.x,shown.y,c,view,0)?.id).toBe(a.id);
  expect(pickMesh([a],shown.x,shown.y,c,view,0)).toBeUndefined();
  expect(pickMesh(shownView,raw.x,raw.y,c,view,0)).toBeUndefined();
 });
});
