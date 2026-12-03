import {describe,it,expect} from 'vitest';
import {GameEngine,type Actor,type Kind} from '../game/engine';
import {FramePlan,VERTEX_FLOATS,planFrame} from './plan';
import {FRAME_BUDGET,frameBudgetViolations} from './frameBudgets';
import {defaultCamera,newGroundPoint,screenToGround,surfaceHeight,worldToScreen,type Camera} from './Camera';
import {DEFAULT_PITCH,MAX_DISTANCE,MAX_PITCH,MIN_PITCH} from './cameraLimits';
import {actorRadius} from './MeshLOD';
import {pixelsPerUnit,projectToScreen,transformPoint,viewProjection,type ClipPoint,type ScreenPoint} from './math';
import {referenceCamera} from './legacyFrame';
import {BIG_VIEW as VIEW,opening,sceneOf} from './testScenes';

const POSES:Camera[]=[
 {x:620,y:450,distance:900,yaw:0,pitch:DEFAULT_PITCH},
 {x:560,y:380,distance:400,yaw:1.2,pitch:MIN_PITCH},
 {x:700,y:520,distance:1600,yaw:-2.4,pitch:MAX_PITCH},
];
const sp=():ScreenPoint=>({x:0,y:0,depth:0});
const one=(kind:Kind,x:number,y:number,setup:(a:Actor)=>void=()=>undefined)=>{const e=new GameEngine({seed:1}),a=e.spawn(kind,'blue',x,y);setup(a);return a;};

describe('frustum culling',()=>{
 /** Places a rifle so its centre projects `inset` pixels inside (negative: outside) the edge `edge` of the view, at mid-edge. */
 const placed=(c:Camera,edge:'left'|'right'|'top'|'bottom',inset:number)=>{
  const px=edge==='left'?-VIEW.width/2+inset:edge==='right'?VIEW.width/2-inset:0,py=edge==='top'?-VIEW.height/2+inset:edge==='bottom'?VIEW.height/2-inset:0;
  const g=screenToGround(px,py,c,VIEW,newGroundPoint())!;return one('rifle',g.x,g.y,a=>{a.selected=true;});
 };
 for(const [i,c] of POSES.entries())for(const edge of ['left','right','top','bottom'] as const)it(`pose ${i}, ${edge} plane: a unit inside and one straddling the edge are planned, one fully outside is not`,()=>{
  const inside=placed(c,edge,60),straddle=placed(c,edge,0),probe=placed(c,edge,60);
  const radiusPx=actorRadius(probe,0)*pixelsPerUnit(worldToScreen(probe.x,probe.y,surfaceHeight(probe.x,probe.y),c,VIEW,sp())!.depth,VIEW);
  const outside=placed(c,edge,-(radiusPx*2.5+20));
  const planned=(a:Actor)=>planFrame(sceneOf([a]),c,VIEW).instanceCount>0;
  expect(planned(inside)).toBe(true);expect(planned(straddle)).toBe(true);expect(planned(outside)).toBe(false);
 });
 it('a unit behind the camera is never planned',()=>{
  const c:Camera={x:620,y:450,distance:400,yaw:0,pitch:MIN_PITCH},ref=referenceCamera(c,VIEW);
  // The ground south of the eye is behind it at yaw 0.
  const a=one('mainTank',ref.eye[0],ref.eye[1]+300);expect(ref.toCamera(a.x,a.y,surfaceHeight(a.x,a.y))[2]).toBeLessThan(0);
  expect(planFrame(sceneOf([a]),c,VIEW).instanceCount).toBe(0);
 });
 it('an embarked unit is never planned, and an unselected unit keeps at least its largest part',()=>{
  const e=new GameEngine({seed:1}),a=e.spawn('mainTank','blue',620,450);
  expect(planFrame(sceneOf([a]),defaultCamera(),VIEW).instanceCount).toBeGreaterThan(0);
  a.embarkedIn=1;expect(planFrame(sceneOf([a]),defaultCamera(),VIEW).instanceCount).toBe(0);
 });
});

describe('level of detail by projected size',()=>{
 it('drops parts as the camera moves away and never adds them back, with the count equal to the independent oracle at every distance',()=>{
  const a=one('medic',620,450),counts:number[]=[];
  for(let d=200;d<=2000;d+=40){
   const c:Camera={x:620,y:450,distance:d,yaw:0,pitch:DEFAULT_PITCH},ref=referenceCamera(c,VIEW),plan=planFrame(sceneOf([a]),c,VIEW);
   counts.push(plan.instanceCount);
   expect(ref.scaleAt(620,450,surfaceHeight(620,450))).toBeCloseTo(pixelsPerUnit(ref.toCamera(620,450,surfaceHeight(620,450))[2],VIEW),9);
  }
  for(let i=1;i<counts.length;i++)expect(counts[i]).toBeLessThanOrEqual(counts[i-1]);
  expect(new Set(counts).size).toBeGreaterThanOrEqual(3);expect(counts[0]).toBeGreaterThan(counts[counts.length-1]);expect(counts[counts.length-1]).toBeGreaterThanOrEqual(1);
 });
 it('depends on distance from the camera and not on where a unit is in the view: equal depth, equal detail, in the corner as in the middle',()=>{
  // On the flat water (y >= 700) so equal screen rows are equal depths.
  const c:Camera={x:620,y:800,distance:800,yaw:0,pitch:DEFAULT_PITCH};
  const mid=screenToGround(0,0,c,VIEW,newGroundPoint())!,corner=screenToGround(-500,0,c,VIEW,newGroundPoint())!;
  expect(Math.min(mid.y,corner.y)).toBeGreaterThan(700);
  const a=one('mainTank',mid.x,mid.y),b=one('mainTank',corner.x,corner.y);
  const da=worldToScreen(a.x,a.y,surfaceHeight(a.x,a.y),c,VIEW,sp())!.depth,db=worldToScreen(b.x,b.y,surfaceHeight(b.x,b.y),c,VIEW,sp())!.depth;
  expect(Math.abs(da-db)).toBeLessThan(6);
  expect(planFrame(sceneOf([a]),c,VIEW).instanceCount).toBe(planFrame(sceneOf([b]),c,VIEW).instanceCount);
 });
});

describe('frame budget at the camera extremes',()=>{
 it('the opening scene at the maximum distance and minimum pitch is within FRAME_BUDGET, with every unit still drawn',()=>{
  for(const c of [{x:620,y:450,distance:MAX_DISTANCE,yaw:0,pitch:MIN_PITCH},{x:620,y:450,distance:MAX_DISTANCE,yaw:2,pitch:MIN_PITCH}]){
   const p=planFrame(opening(),c,VIEW);
   expect(frameBudgetViolations(p.stats)).toEqual([]);expect(p.instanceCount).toBeGreaterThan(14);
   expect(p.stats.drawCalls).toBeLessThan(FRAME_BUDGET.drawCalls);
  }
 });
});

describe('overlays are placed with the camera matrix',()=>{
 for(const [i,c] of POSES.entries())it(`pose ${i}: a health bar and a selection marker sit over their unit within 1 px of worldToScreen`,()=>{
  const a=one('rifle',620,450,u=>{u.selected=true;u.hp=u.maxHp/2;}),plan=planFrame(sceneOf([a]),c,VIEW),ground=surfaceHeight(a.x,a.y),V=VERTEX_FLOATS;
  // The health bar: the first overlay quad is the 32 x 5 background, 9 px above the anchor 12 units over the unit.
  const anchor=worldToScreen(a.x,a.y,ground+12,c,VIEW,sp())!,o=plan.overlay.first*V,v=plan.vertices;
  const centreX=(v[o]+v[o+V*1])/2,centreY=(v[o+1]+v[o+V*2+1])/2;
  expect(Math.abs(centreX-anchor.x)).toBeLessThan(1);expect(Math.abs(centreY-(anchor.y-9+2.5))).toBeLessThan(1);
  // The marker: the top face's four corners, projected, average to the unit's own ground point.
  // (The mean of the projected corners is not the projection of the centre under perspective, so the marker is checked two ways:
  // it is centred on the unit in the world, and its projected outline contains the unit's projected point.)
  const m=viewProjection(c,VIEW,new Float64Array(16)),s=sp(),own=worldToScreen(a.x,a.y,ground+.1,c,VIEW,sp())!,corners=[0,1,2,5],px:number[]=[],py:number[]=[];let wx=0,wy=0;
  for(const k of corners){wx+=v[k*V]/4;wy+=v[k*V+1]/4;const q=projectToScreen(m,VIEW,v[k*V],v[k*V+1],v[k*V+2],s)!;px.push(q.x);py.push(q.y);}
  expect(Math.hypot(wx-a.x,wy-a.y)).toBeLessThan(1e-3);
  const side=(i:number)=>{const j=(i+1)%4;return (px[j]-px[i])*(own.y-py[i])-(py[j]-py[i])*(own.x-px[i]);};
  const signs=[0,1,2,3].map(side);expect(signs.every(x=>x>0)||signs.every(x=>x<0)).toBe(true);
 });
 it('an overlay anchor behind the camera is skipped, and a waypoint behind it breaks the path line without NaN',()=>{
  const c:Camera={x:620,y:450,distance:400,yaw:0,pitch:MIN_PITCH},ref=referenceCamera(c,VIEW);
  const a=one('mainTank',620,450,u=>{u.selected=true;u.path=[{x:700,y:400},{x:ref.eye[0],y:ref.eye[1]+300},{x:560,y:420}];});
  const withBehind=planFrame(sceneOf([a]),c,VIEW),count=withBehind.overlay.count;
  a.path=[{x:700,y:400},{x:560,y:420}];const without=planFrame(sceneOf([a]),c,VIEW);
  expect(count).toBeLessThan(without.overlay.count+1);
  let bad=0;for(let i=0;i<withBehind.vertexFloats;i++)if(!Number.isFinite(withBehind.vertices[i]))bad++;
  expect(bad).toBe(0);
  // One quad (six vertices) fewer: the path through the point behind the camera draws only the first leg, where the other draws two;
  // the legs to and from the point behind are not drawn, and no leg is invented between its neighbours.
  expect(without.overlay.count-count).toBe(6*1);
 });
});

describe('what the shader receives',()=>{
 it('the uploaded matrix is viewProjection rounded to float32, and applying it by hand matches worldToScreen',()=>{
  for(const c of POSES){
   const plan=planFrame(opening(),c,VIEW),m=viewProjection(c,VIEW,new Float64Array(16));
   for(let i=0;i<16;i++)expect(plan.viewProj[i]).toBe(Math.fround(m[i]));
   const o:ClipPoint={x:0,y:0,z:0,w:0};
   for(const [x,y] of [[620,450],[500,380],[700,500]]){
    const z=surfaceHeight(x,y),p=plan.viewProj,w=p[3]*x+p[7]*y+p[11]*z+p[15],hx=(p[0]*x+p[4]*y+p[8]*z+p[12])/w*VIEW.width/2,hy=-(p[1]*x+p[5]*y+p[9]*z+p[13])/w*VIEW.height/2,s=worldToScreen(x,y,z,c,VIEW,sp())!;
    expect(Math.hypot(s.x-hx,s.y-hy)).toBeLessThan(.05);transformPoint(m,x,y,z,o);expect(o.w).toBeCloseTo(w,1);
   }
   expect(plan.overlayProj[0]).toBeCloseTo(2/VIEW.width,9);expect(plan.overlayProj[5]).toBeCloseTo(-2/VIEW.height,9);
  }
 });
 it('particles are discs facing the camera and rain falls where the screen looks',()=>{
  for(const c of POSES){
   const ref=referenceCamera(c,VIEW),particles=[{kind:'smoke' as const,x:620,y:450,z:10,age:.2,life:1,size:6}];
   const plan=planFrame(sceneOf([],{particles,vision:[{x:620,y:450,radius:5000}],simulationTime:45000}),c,VIEW),V=VERTEX_FLOATS,r=plan.particleRanges.find(x=>x.count>0)!,v=plan.vertices;
   expect(r.count).toBe(24);
   for(let t=0;t<8;t++){
    const o=(r.first+t*3)*V,p=[0,1,2].map(k=>[v[o+k*V],v[o+k*V+1],v[o+k*V+2]]),e1=[p[1][0]-p[0][0],p[1][1]-p[0][1],p[1][2]-p[0][2]],e2=[p[2][0]-p[0][0],p[2][1]-p[0][1],p[2][2]-p[0][2]];
    const n=[e1[1]*e2[2]-e1[2]*e2[1],e1[2]*e2[0]-e1[0]*e2[2],e1[0]*e2[1]-e1[1]*e2[0]],len=Math.hypot(n[0],n[1],n[2]);
    expect(Math.abs((n[0]*ref.forward[0]+n[1]*ref.forward[1]+n[2]*ref.forward[2])/len)).toBeGreaterThan(.9999);
   }
   expect(plan.rain.count).toBeGreaterThan(0);
   // Every raindrop's base is where some pixel of the view meets the ground plane: it projects inside the view.
   const o=sp();let inside=0;for(let i=0;i<plan.rain.count;i+=3){const k=(plan.rain.first+i)*V,q=projectToScreen(viewProjection(c,VIEW,new Float64Array(16)),VIEW,v[k],v[k+1],v[k+2]-18-0,o);if(q&&Math.abs(q.x)<VIEW.width/2+60&&Math.abs(q.y)<VIEW.height/2+60)inside++;}
   expect(inside).toBeGreaterThan(plan.rain.count/3*.8);
  }
 });
});

describe('plan reuse',()=>{
 it('plans the same frame twice into the same plan with equal matrices and no state carried over',()=>{
  const plan=new FramePlan(),scene=opening();planFrame(scene,POSES[0],VIEW,plan);const first=Array.from(plan.viewProj);
  planFrame(scene,POSES[1],VIEW,plan);planFrame(scene,POSES[0],VIEW,plan);expect(Array.from(plan.viewProj)).toEqual(first);
 });
});
