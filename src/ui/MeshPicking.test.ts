import {describe,it,expect} from 'vitest';
import {GameEngine,catalog,type Actor,type Kind} from '../game/engine';
import {ACTOR_SNAP_DISTANCE,PosePresenter,actorPose} from './interpolation';
import {equipmentMesh} from '../render/EquipmentMeshes';
import {pickMesh} from './MeshPicking';
import {defaultCamera,projectPoint,surfaceHeight} from '../render/Camera';
describe('shared mesh geometry and picking',()=>{
 it('covers every catalog entry with finite triangles',()=>{const e=new GameEngine();for(const k of Object.keys(catalog) as Kind[]){const a=e.spawn(k,'blue',500,500);const faces=equipmentMesh(a,100);expect(faces.length).toBeGreaterThan(0);expect(faces.every(f=>[...f.a,...f.b,...f.c].every(Number.isFinite))).toBe(true);}});
 it('picks a rotated aircraft by its visible geometry',()=>{const e=new GameEngine(),a=e.spawn('fighter','blue',500,500),c={...defaultCamera(),rotation:1,zoom:2};a.angle=.8;const p=projectPoint(a.x,a.y,surfaceHeight(a.x,a.y)+28,c);expect(pickMesh([a],p.x,p.y,c,0)?.id).toBe(a.id);expect(pickMesh([a],p.x+500,p.y,c,0)).toBeUndefined();});
 it('picks an interpolated actor at its presented pose and not at its raw engine position',()=>{
  const e=new GameEngine(),a=e.spawn('rifle','blue',500,500),c={...defaultCamera(),zoom:2},p=new PosePresenter<Actor>(actorPose,ACTOR_SNAP_DISTANCE),out:Actor[]=[];
  p.capture(e.actors);a.x=520;
  const view=p.present([a],.5,out),at=(x:number)=>projectPoint(x,500,surfaceHeight(x,500)+10,c);
  expect(view[0].x).toBe(510);expect(a.x).toBe(520);
  const shown=at(510),raw=at(520);
  expect(pickMesh(view,shown.x,shown.y,c,0)?.id).toBe(a.id);
  expect(pickMesh([a],shown.x,shown.y,c,0)).toBeUndefined();
  expect(pickMesh(view,raw.x,raw.y,c,0)).toBeUndefined();
 });
});
