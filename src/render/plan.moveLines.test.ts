import {describe,it,expect} from 'vitest';
import {GameEngine,type Actor} from '../game/engine';
import {FramePlan,MAX_MOVE_LINES,VERTEX_FLOATS,planFrame,type MoveLine} from './plan';
import {defaultCamera,worldToScreen,surfaceHeight} from './Camera';
import {MIN_PITCH} from './cameraLimits';
import {projectToScreen} from './math';
import {BIG_VIEW as VIEW,sceneOf} from './testScenes';

const tanks=(withPaths:boolean)=>{
 const e=new GameEngine({seed:1}),list:Actor[]=[];
 for(let i=0;i<12;i++){const a=e.spawn('mainTank','blue',600+(i%4)*12,430+Math.floor(i/4)*12);a.selected=true;if(withPaths){a.path=[{x:700+i,y:420},{x:760,y:460+i}];a.targetX=760;a.targetY=460+i;}list.push(a);}
 return list;
};
const line=(over:Partial<MoveLine>={}):MoveLine=>({fromX:620,fromY:450,toX:760,toY:470,opacity:1,...over});

describe('move-order lines in the plan',()=>{
 it('selected units with paths draw no per-unit path band: the overlay is the same with and without paths (today: 12 extra bands)',()=>{
  const camera=defaultCamera(),a=planFrame(sceneOf(tanks(true)),camera,VIEW),b=planFrame(sceneOf(tanks(false)),camera,VIEW);
  expect(a.overlay.count).toBe(b.overlay.count);expect(a.lineCount).toBe(0);
 });
 it('one scene line is one band (one quad, six vertices) at its opacity, between the projected ends', () => {
  const camera=defaultCamera(),plan=planFrame(sceneOf(tanks(true),{moveLines:[line({opacity:.5})]}),camera,VIEW);
  expect(plan.lineCount).toBe(1);const r=plan.lines[0];expect([r.count,r.opacity]).toEqual([6,.5]);
  const from=worldToScreen(620,450,surfaceHeight(620,450),camera,VIEW,{x:0,y:0,depth:0})!,to=worldToScreen(760,470,surfaceHeight(760,470),camera,VIEW,{x:0,y:0,depth:0})!;
  const v=plan.vertices,o=r.first*VERTEX_FLOATS,xs=[0,1,2,3,4,5].map(i=>v[o+i*VERTEX_FLOATS]),ys=[0,1,2,3,4,5].map(i=>v[o+i*VERTEX_FLOATS+1]);
  expect(Math.min(...xs)).toBeLessThanOrEqual(Math.min(from.x,to.x)+1);expect(Math.max(...xs)).toBeGreaterThanOrEqual(Math.max(from.x,to.x)-1);
  expect(Math.min(...ys)).toBeLessThanOrEqual(Math.min(from.y,to.y)+1);expect(Math.max(...ys)).toBeGreaterThanOrEqual(Math.max(from.y,to.y)-1);
  expect(plan.passes[4].drawCalls).toBe(plan.overlay.count>0?2:1);
 });
 it('each line keeps its own opacity; a reused plan forgets lines the next frame does not have', () => {
  const camera=defaultCamera(),plan=new FramePlan();
  planFrame(sceneOf([],{moveLines:[line({opacity:.9}),line({toX:700,opacity:.2})]}),camera,VIEW,plan);
  expect([plan.lineCount,plan.lines[0].opacity,plan.lines[1].opacity]).toEqual([2,.9,.2]);
  planFrame(sceneOf([]),camera,VIEW,plan);expect(plan.lineCount).toBe(0);expect(plan.passes[4].drawCalls).toBe(0);
 });
 it('an end behind the camera draws nothing and no NaN reaches the vertices', () => {
  const c={x:620,y:450,distance:400,yaw:0,pitch:MIN_PITCH},probe=planFrame(sceneOf([]),c,VIEW),spot={x:0,y:0,depth:0};
  // The far south edge of the map is behind this camera: find a ground point the plan's own projection rejects.
  let behindY=-1;for(let y=450;y<=900;y+=10)if(!projectToScreen(probe.matrix,VIEW,620,y,surfaceHeight(620,y),spot)){behindY=y;break;}
  expect(behindY).toBeGreaterThan(0);
  const plan=planFrame(sceneOf([],{moveLines:[line({toX:620,toY:behindY})]}),c,VIEW);
  expect(plan.lineCount).toBe(0);for(let i=0;i<plan.vertexFloats;i++)expect(Number.isFinite(plan.vertices[i])).toBe(true);
 });
 it('a line whose ends are the same point draws nothing and writes no NaN', () => {
  const plan=planFrame(sceneOf([],{moveLines:[line({toX:620,toY:450})]}),defaultCamera(),VIEW);
  expect(plan.lineCount).toBe(0);for(let i=0;i<plan.vertexFloats;i++)expect(Number.isFinite(plan.vertices[i])).toBe(true);
 });
 it('the band is 2 pixels wide, coloured (0.65, 0.8, 0.35), and counted in the overlay pass triangles', () => {
  const plan=planFrame(sceneOf([],{moveLines:[line()]}),defaultCamera(),VIEW),r=plan.lines[0],o=r.first*VERTEX_FLOATS,v=plan.vertices;
  const at=(i:number)=>[v[o+i*VERTEX_FLOATS],v[o+i*VERTEX_FLOATS+1]];
  expect(Math.hypot(at(0)[0]-at(5)[0],at(0)[1]-at(5)[1])).toBeCloseTo(2,4);expect(Math.hypot(at(1)[0]-at(2)[0],at(1)[1]-at(2)[1])).toBeCloseTo(2,4);
  for(let i=0;i<6;i++)expect([v[o+i*VERTEX_FLOATS+3],v[o+i*VERTEX_FLOATS+4],v[o+i*VERTEX_FLOATS+5]]).toEqual([Math.fround(.65),Math.fround(.8),Math.fround(.35)]);
  expect(plan.passes[4].triangles).toBe((plan.overlay.count+6)/3);
 });
 it('draws at most MAX_MOVE_LINES lines however many groups show, so the overlay costs at most that many calls of the 600 budget', () => {
  const many=Array.from({length:200},(_,i)=>line({toX:700+i%50,toY:400+i%40,opacity:.5}));
  const plan=planFrame(sceneOf([],{moveLines:many}),defaultCamera(),VIEW);
  expect(MAX_MOVE_LINES).toBe(32);expect(plan.lineCount).toBe(32);expect(plan.passes[4].drawCalls).toBe(32);
 });
});
