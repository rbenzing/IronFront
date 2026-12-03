import {describe,it,expect} from 'vitest';
import {GameEngine,type Actor} from '../game/engine';
import {pickMesh} from './MeshPicking';
import {FramePlan,INSTANCE_FLOATS,planFrame} from '../render/plan';
import {surfaceHeight,worldToScreen,type Camera} from '../render/Camera';
import {referenceCamera} from '../render/legacyFrame';
import {sceneOf} from '../render/testScenes';
import type {ScreenPoint} from '../render/math';

const VIEW={width:1280,height:1024};
const POSES:Camera[]=[
 {x:500,y:500,distance:300,yaw:0,pitch:55*Math.PI/180},
 {x:500,y:500,distance:260,yaw:1.2,pitch:35*Math.PI/180},
 {x:500,y:500,distance:420,yaw:-2.4,pitch:80*Math.PI/180},
];
const sp=():ScreenPoint=>({x:0,y:0,depth:0});

/** The drawn depth order, rebuilt from what the GPU is given: every instance of the plan transformed by the vertex shader's own
 * formula, projected with the uploaded matrix, then a pixel-centre depth test (smaller NDC depth wins, as GL's LESS does). */
function drawnTriangles(a:Actor,c:Camera){
 const plan=planFrame(sceneOf([a]),c,VIEW,new FramePlan()),m=plan.viewProj,out:number[][]=[];
 for(let b=0;b<plan.batchCount;b++){
  const batch=plan.batches[b];
  for(let i=batch.first;i<batch.first+batch.count;i++){
   const o=i*INSTANCE_FLOATS,[px,py,pz,yaw,pitch]=[0,1,2,3,4].map(k=>plan.instances[o+k]);
   const world=(v:readonly number[])=>{const x=v[0]*Math.cos(pitch)+v[2]*Math.sin(pitch),z=-v[0]*Math.sin(pitch)+v[2]*Math.cos(pitch);return [px+x*Math.cos(yaw)-v[1]*Math.sin(yaw),py+x*Math.sin(yaw)+v[1]*Math.cos(yaw),z+pz];};
   const ndc=(v:readonly number[])=>{const [x,y,z]=world(v),w=m[3]*x+m[7]*y+m[11]*z+m[15];return [(m[0]*x+m[4]*y+m[8]*z+m[12])/w*VIEW.width/2,-(m[1]*x+m[5]*y+m[9]*z+m[13])/w*VIEW.height/2,(m[2]*x+m[6]*y+m[10]*z+m[14])/w,w];};
   for(const f of batch.faces)out.push([...ndc(f.a),...ndc(f.b),...ndc(f.c)]);
  }
 }
 return out;
}
/** Depth of the actor's drawn surface at a pixel, or Infinity if it covers none. */
function drawnDepth(tris:number[][],x:number,y:number){
 let best=Infinity;
 for(const t of tris){
  const [ax,ay,az,,bx,by,bz,,cx,cy,cz]=t,det=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy);if(Math.abs(det)<1e-9)continue;
  const u=((by-cy)*(x-cx)+(cx-bx)*(y-cy))/det,v=((cy-ay)*(x-cx)+(ax-cx)*(y-cy))/det,w=1-u-v;if(Math.min(u,v,w)<-1e-9)continue;
  best=Math.min(best,u*az+v*bz+w*cz);
 }
 return best;
}

describe('pick follows the drawn depth order, in perspective',()=>{
 /** Two vehicles one behind the other along the view direction, so they overlap on screen. */
 const pair=(c:Camera,kinds:[string,string]=['mainTank','apc'])=>{
  const e=new GameEngine({seed:1}),far=e.spawn(kinds[0] as 'mainTank','blue',500,500),near=e.spawn(kinds[1] as 'apc','red',500,500),ref=referenceCamera(c,VIEW),h=Math.hypot(ref.forward[0],ref.forward[1]);
  // Move the second unit 9 units toward the camera along the horizontal view direction.
  near.x=far.x-ref.forward[0]*9/h;near.y=far.y-ref.forward[1]*9/h;
  return {far,near};
 };
 for(const [i,c] of POSES.entries())it(`pose ${i}: where two units overlap the nearer to the camera is picked, whichever is listed first, and every pixel agrees with the drawn depth`,()=>{
  const {far,near}=pair(c),trisFar=drawnTriangles(far,c),trisNear=drawnTriangles(near,c),o=worldToScreen(500,500,surfaceHeight(500,500)+4,c,VIEW,sp())!;
  let overlap=0,nearWins=0,farWins=0,checked=0;
  for(let X=-70;X<=70;X+=5)for(let Y=-70;Y<=70;Y+=5){
   const x=o.x+X,y=o.y+Y,df=drawnDepth(trisFar,x,y),dn=drawnDepth(trisNear,x,y);
   if(df===Infinity&&dn===Infinity){expect(pickMesh([far,near],x,y,c,VIEW,0)).toBeUndefined();continue;}
   const want=dn<df?near:far;
   // Pixel centres on triangle edges are ambiguous by float rounding; skip the few where the two depths are within noise.
   if(Math.abs(dn-df)<1e-9)continue;
   checked++;if(df!==Infinity&&dn!==Infinity){overlap++;if(want===near)nearWins++;else farWins++;}
   expect(pickMesh([far,near],x,y,c,VIEW,0)?.id).toBe(want.id);
   if(df!==Infinity&&dn!==Infinity)expect(pickMesh([near,far],x,y,c,VIEW,0)?.id).toBe(want.id);
  }
  expect(checked).toBeGreaterThan(60);expect(overlap).toBeGreaterThan(10);expect(nearWins).toBeGreaterThan(0);
  void farWins;
 });
 it('a nearer aircraft beats the ground unit behind it where they overlap, as drawn',()=>{
  // The line of sight to an aircraft 28 units up meets the ground 28 / tan(pitch) farther on: park a tank there.
  for(const c of POSES.slice(0,2)){
   const e=new GameEngine({seed:1}),jet=e.spawn('fighter','red',500,500),tank=e.spawn('mainTank','blue',500,500),ref=referenceCamera(c,VIEW),h=Math.hypot(ref.forward[0],ref.forward[1]),back=28/Math.tan(c.pitch);
   tank.x=jet.x+ref.forward[0]*back/h;tank.y=jet.y+ref.forward[1]*back/h;
   const tj=drawnTriangles(jet,c),tt=drawnTriangles(tank,c),o=worldToScreen(jet.x,jet.y,surfaceHeight(jet.x,jet.y)+28,c,VIEW,sp())!;let jetWins=0,tankWins=0;
   for(let X=-60;X<=60;X+=4)for(let Y=-60;Y<=60;Y+=4){const x=o.x+X,y=o.y+Y,a=drawnDepth(tj,x,y),b=drawnDepth(tt,x,y);if(a===Infinity||b===Infinity||Math.abs(a-b)<1e-9)continue;const got=pickMesh([tank,jet],x,y,c,VIEW,0);expect(got).toBe(a<b?jet:tank);if(got===jet)jetWins++;else tankWins++;}
   expect(jetWins).toBeGreaterThan(0);void tankWins;
  }
 });
 it('exactly coincident faces tie to the first unit listed, in both orders',()=>{
  const e=new GameEngine({seed:1}),a=e.spawn('apc','blue',500,750),b=e.spawn('apc','red',500,750),c={...POSES[0],y:750};let hits=0;
  const o=worldToScreen(500,750,0,c,VIEW,sp())!;
  for(let X=-40;X<=40;X+=8)for(let Y=-40;Y<=40;Y+=8)for(const list of [[a,b],[b,a]]){const got=pickMesh(list,o.x+X,o.y+Y,c,VIEW,0);if(got){hits++;expect(got).toBe(list[0]);}}
  expect(hits).toBeGreaterThan(10);
 });
 it('never picks a unit behind the camera or outside the frustum',()=>{
  const c:Camera={x:500,y:500,distance:260,yaw:0,pitch:35*Math.PI/180},ref=referenceCamera(c,VIEW),e=new GameEngine({seed:1});
  const behind=e.spawn('mainTank','red',ref.eye[0],ref.eye[1]+120);expect(ref.toCamera(behind.x,behind.y,surfaceHeight(behind.x,behind.y))[2]).toBeLessThan(0);
  for(let X=-640;X<=640;X+=160)for(let Y=-512;Y<=512;Y+=128)expect(pickMesh([behind],X,Y,c,VIEW,0)).toBeUndefined();
  // A unit standing just off the right edge: its geometry projects past the edge, and a pixel beyond the edge hits nothing.
  const g=referenceCamera(c,VIEW).groundAt(700,0),off=e.spawn('mainTank','red',g.x,g.y),edge=worldToScreen(off.x,off.y,surfaceHeight(off.x,off.y)+4,c,VIEW,sp())!;
  expect(Math.abs(edge.x)).toBeGreaterThan(VIEW.width/2);expect(pickMesh([off],edge.x,edge.y,c,VIEW,0)).toBeUndefined();
  const inView=e.spawn('mainTank','blue',500,500),p=worldToScreen(500,500,surfaceHeight(500,500)+4,c,VIEW,sp())!;
  expect(pickMesh([inView],p.x,p.y,c,VIEW,0)).toBe(inView);expect(pickMesh([inView],p.x+2000,p.y,c,VIEW,0)).toBeUndefined();
 });
 it('skips embarked units',()=>{
  const e=new GameEngine({seed:1}),a=e.spawn('mainTank','blue',500,500),c=POSES[0],p=worldToScreen(500,500,surfaceHeight(500,500)+4,c,VIEW,sp())!;
  expect(pickMesh([a],p.x,p.y,c,VIEW,0)).toBe(a);a.embarkedIn=1;expect(pickMesh([a],p.x,p.y,c,VIEW,0)).toBeUndefined();
 });
});
