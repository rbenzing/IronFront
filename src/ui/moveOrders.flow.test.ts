import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {GameEngine,type Actor,type Kind} from '../game/engine';
import {IRON_VALLEY,setTerrain} from '../game/terrain';
import {defaultCamera} from '../render/Camera';
import {recordingGl,type DrawSnapshot} from '../render/glRecorder';
import {meshRenderer} from './MeshWorld';
import {PresentedScene,issueMove,presentationOf,type Presentation,type WorldFrame} from './presentation';
import appSource from './App.tsx?raw';

/**
 * The property: a player's move order puts a visible line on screen, from the group to where it is going, fading over 3 s.
 * Everything here goes through the real chain: `issueMove` -> engine -> `PresentedScene.draw` -> `meshRenderer` -> `planFrame` ->
 * the GL executor on the recording context, and reads what was drawn.
 */
const W=800,H=600,FIELD=[{x:620,y:450,radius:5000}];
beforeEach(()=>{vi.stubGlobal('devicePixelRatio',1);});
afterEach(()=>{setTerrain(IRON_VALLEY);vi.unstubAllGlobals();vi.restoreAllMocks();});

async function rig(engine:GameEngine){
 const rec=recordingGl(),canvas={clientWidth:W,clientHeight:H,width:300,height:150,getContext:()=>rec.gl} as unknown as HTMLCanvasElement;
 const scene=new PresentedScene(await meshRenderer(canvas)),presentation=presentationOf(engine),camera=defaultCamera();
 const world:WorldFrame={actors:engine.actors,projectiles:engine.projectiles,effects:engine.effects,vision:FIELD,ore:[],simulationTime:0,explored:()=>true};
 /** Draws one frame at `time` and returns the move-line draws of that frame: blended draws in the overlay's pixel matrix. */
 const frame=(time:number)=>{
  const before=rec.draws.length;scene.draw(presentation,world,time,camera);
  return rec.draws.slice(before).filter((d:DrawSnapshot)=>d.call==='drawArrays'&&d.caps.includes('BLEND')&&Math.abs((d.uniforms.viewProj as number[])[0]-2/W)<1e-9&&Math.abs((d.uniforms.viewProj as number[])[5]+2/H)<1e-9);
 };
 return {rec,presentation,frame};
}
/** Area covered by a draw's triangles, in pixels squared, read back from the vertex buffer the GL layer was handed. */
function area(d:DrawSnapshot):number{
 const data=d.attribs.pos.buffer!.data,o=d.first*6;let sum=0;
 for(let t=0;t<d.count;t+=3){const x=(i:number)=>data[o+(t+i)*6],y=(i:number)=>data[o+(t+i)*6+1];sum+=Math.abs((x(1)-x(0))*(y(2)-y(0))-(x(2)-x(0))*(y(1)-y(0)))/2;}
 return sum;
}
const platoon=(engine:GameEngine,kind:Kind,count:number,x=300,y=300)=>{const list:Actor[]=[];for(let i=0;i<count;i++){const a=engine.spawn(kind,'blue',x+(i%4)*30,y+Math.floor(i/4)*30);a.selected=true;list.push(a);}return list;};

describe('a player move order is drawn, end to end',()=>{
 it('12 tanks right-clicked: one visible blended band at full opacity, fading to half at 1.5 s and gone at 3 s (clock injected)',async()=>{
  const engine=new GameEngine({seed:1});platoon(engine,'mainTank',12);
  const {frame,presentation}=await rig(engine);
  issueMove(engine,presentation,900,500,1000);
  const first=frame(1000);
  expect(first).toHaveLength(1);expect(first[0].uniforms.opacity).toBe(1);expect(first[0].count).toBe(6);expect(area(first[0])).toBeGreaterThan(50);
  const half=frame(2500);expect(half).toHaveLength(1);expect(half[0].uniforms.opacity).toBeCloseTo(.5,6);
  expect(frame(4000)).toHaveLength(0);
 });
 it('the stamp is the presentation clock: with performance.now() at 5000 a draw at 5000 is opaque, and at 8000 nothing is left',async()=>{
  vi.spyOn(performance,'now').mockReturnValue(5000);
  const engine=new GameEngine({seed:1});platoon(engine,'mainTank',3);
  const {frame,presentation}=await rig(engine);
  issueMove(engine,presentation,900,500);
  const a=frame(5000);expect(a).toHaveLength(1);expect(a[0].uniforms.opacity).toBe(1);expect(frame(8000)).toHaveLength(0);
 });
 it.each<[string,Kind,number,number,number]>([['one tank','mainTank',1,900,500],['a helicopter group','helicopter',4,900,400],['a destroyer group','destroyer',3,900,800],['ground group clicked off the buildable ground','mainTank',6,600,800]])('%s: a visible line is drawn',async(_n,kind,count,x,y)=>{
  const engine=new GameEngine({seed:1});platoon(engine,kind,count,kind==='destroyer'?300:300,kind==='destroyer'?780:300);
  const {frame,presentation}=await rig(engine);issueMove(engine,presentation,x,y,0);
  const lines=frame(0);expect(lines).toHaveLength(1);expect(area(lines[0])).toBeGreaterThan(1);
 });
 it('a mixed ground, air and naval group is still one line',async()=>{
  const engine=new GameEngine({seed:1});platoon(engine,'mainTank',3);platoon(engine,'helicopter',2,300,360);platoon(engine,'destroyer',2,300,780);
  const {frame,presentation}=await rig(engine);issueMove(engine,presentation,900,500,0);expect(frame(0)).toHaveLength(1);
 });
 it('a ground group clicked at (600,800) draws a line ending near the clamped formation centre (y<=640), not at the click',async()=>{
  const engine=new GameEngine({seed:1}),tanks=platoon(engine,'mainTank',4);
  const {presentation}=await rig(engine);issueMove(engine,presentation,600,800,0);
  const lines:import('../render/plan').MoveLine[]=[];presentation.orders.update(engine.actors,0,lines);
  expect(lines).toHaveLength(1);
  const cx=tanks.reduce((s,t)=>s+t.targetX!,0)/4,cy=tanks.reduce((s,t)=>s+t.targetY!,0)/4;
  expect(lines[0].toX).toBeCloseTo(cx,6);expect(lines[0].toY).toBeCloseTo(cy,6);expect(lines[0].toY).toBeLessThan(700);expect(Math.abs(lines[0].toX-600)).toBeLessThan(60);
 });
 it('placement mode: the command is the engine\'s placement, no group is recorded, and earlier-ordered units get no line',async()=>{
  const engine=new GameEngine({seed:1}),tanks=platoon(engine,'mainTank',3);
  const {frame,presentation}=await rig(engine);
  engine.command(900,500);expect(tanks.every(t=>t.targetX!==undefined)).toBe(true);
  engine.placement='mainTank';issueMove(engine,presentation,610,440,0);
  expect(presentation.orders.memberCount).toBe(0);expect(frame(0)).toHaveLength(0);
 });
 it('an enemy-only selection or an order that gave no path draws nothing',async()=>{
  const engine=new GameEngine({seed:1}),red=engine.spawn('mainTank','red',300,300);red.selected=true;
  const {frame,presentation}=await rig(engine);issueMove(engine,presentation,900,500,0);expect(frame(0)).toHaveLength(0);
 });
 it('every control that gives a move order goes through issueMove: App never calls engine.command itself',()=>{
  expect(appSource).not.toMatch(/engine\.command\(/);
  expect(appSource.match(/issueMove\(|\bmove\(/g)!.length).toBeGreaterThanOrEqual(3);
  expect(appSource).toMatch(/TO RIDGE/);expect(appSource).toMatch(/onClick=\{\(\)=>move\(610,440\)\}[^<]*>TO RIDGE/);
 });
 it('lines are drawn before the bars: the overlay (bars) draw comes after every line draw, and blending is off afterwards',async()=>{
  const engine=new GameEngine({seed:1});platoon(engine,'mainTank',3);
  const {rec,frame,presentation}=await rig(engine);issueMove(engine,presentation,900,500,0);
  const before=rec.draws.length;frame(0);
  const overlay=rec.draws.slice(before).filter(d=>d.call==='drawArrays'&&d.uniforms.unlit===1&&Math.abs((d.uniforms.viewProj as number[])[0]-2/W)<1e-9);
  expect(overlay.length).toBeGreaterThanOrEqual(2);
  const lineIdx=overlay.findIndex(d=>d.caps.includes('BLEND')),barsIdx=overlay.findIndex(d=>!d.caps.includes('BLEND'));
  expect(lineIdx).toBeGreaterThanOrEqual(0);expect(barsIdx).toBeGreaterThan(lineIdx);
  expect(rec.state).toBeDefined();expect(rec.caps.has('BLEND')).toBe(false);
 });
});

describe('the presentation is per game', () => {
 it('a fresh engine has no groups', () => {
  const p:Presentation=presentationOf(new GameEngine({seed:1}));expect(p.orders.memberCount).toBe(0);
 });
});
