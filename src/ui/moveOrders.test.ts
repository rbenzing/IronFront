import {describe,it,expect} from 'vitest';
import {GameEngine,type Actor} from '../game/engine';
import type {MoveLine} from '../render/plan';
import {MOVE_LINE_FADE_MS,MoveOrders} from './moveOrders';
import {PresentedScene,presentationOf,type Renderer,type WorldFrame} from './presentation';

/** Twelve selected blue tanks in a block, commanded to (900,500) through the engine, and the order recorded at t=0. */
const platoon=(count=12)=>{
 const engine=new GameEngine({seed:1}),tanks:Actor[]=[];
 for(let i=0;i<count;i++){const a=engine.spawn('mainTank','blue',300+(i%4)*30,300+Math.floor(i/4)*30);a.selected=true;tanks.push(a);}
 engine.command(900,500);
 const orders=new MoveOrders(),lines:MoveLine[]=[];orders.order(engine.actors,0);
 return {engine,tanks,orders,lines};
};
const middle=(list:readonly Actor[])=>({x:list.reduce((s,a)=>s+a.x,0)/list.length,y:list.reduce((s,a)=>s+a.y,0)/list.length});

describe('one line per group',()=>{
 it('twelve tanks ordered together draw one line, from their middle to the clicked point',()=>{
  const {engine,tanks,orders,lines}=platoon();
  expect(tanks.every(t=>t.targetX!==undefined)).toBe(true);
  orders.update(engine.actors,0,lines);
  expect(lines.length).toBe(1);
  const m=middle(tanks);expect(lines[0].opacity).toBe(1);expect(Math.hypot(lines[0].toX-900,lines[0].toY-500)).toBeLessThan(40);expect(lines[0].fromX).toBeCloseTo(m.x,9);expect(lines[0].fromY).toBeCloseTo(m.y,9);
 });
 it('a unit ordered alone is a group of one: a line from the unit to the point',()=>{
  const {engine,tanks,orders,lines}=platoon(1);orders.update(engine.actors,0,lines);
  expect(lines.length).toBe(1);expect([lines[0].fromX,lines[0].fromY]).toEqual([tanks[0].x,tanks[0].y]);
 });
 it('two commands give two groups and two lines, and a unit re-ordered into the second leaves the first',()=>{
  const {engine,tanks,orders,lines}=platoon();
  for(const t of tanks)t.selected=t===tanks[0]||t===tanks[1];
  engine.command(200,700);orders.order(engine.actors,10);
  orders.update(engine.actors,10,lines);
  expect(lines.length).toBe(2);
  const first=lines.find(l=>l.toX>600)!,second=lines.find(l=>l.toX<600)!;
  const rest=tanks.slice(2),m=middle(rest),pair=middle(tanks.slice(0,2));
  expect(first.fromX).toBeCloseTo(m.x,9);expect(second.fromX).toBeCloseTo(pair.x,9);
 });
});

describe('the fade',()=>{
 it('is linear: full at the order, half at 1.5 s, nothing at 3 s and after',()=>{
  const {engine,orders,lines}=platoon();
  orders.update(engine.actors,0,lines);expect(lines[0].opacity).toBe(1);
  orders.update(engine.actors,1500,lines);expect(lines.length).toBe(1);expect(lines[0].opacity).toBeCloseTo(.5,9);
  orders.update(engine.actors,2999,lines);expect(lines[0].opacity).toBeCloseTo(1/3000,9);
  orders.update(engine.actors,MOVE_LINE_FADE_MS,lines);expect(lines.length).toBe(0);
  orders.update(engine.actors,60000,lines);expect(lines.length).toBe(0);
  expect(MOVE_LINE_FADE_MS).toBe(3000);
 });
 it('never exceeds full opacity if the clock reads before the order',()=>{
  const {engine,orders,lines}=platoon();orders.update(engine.actors,-16,lines);expect(lines[0].opacity).toBe(1);
 });
 it('selecting a still-moving unit again shows its group line for another 3 s; staying selected does not restart it',()=>{
  const {engine,tanks,orders,lines}=platoon();
  for(const t of tanks)t.selected=false;
  orders.update(engine.actors,4000,lines);expect(lines.length).toBe(0);
  tanks[5].selected=true;
  orders.update(engine.actors,5000,lines);expect(lines.length).toBe(1);expect(lines[0].opacity).toBe(1);
  orders.update(engine.actors,6500,lines);expect(lines[0].opacity).toBeCloseTo(.5,9);
  orders.update(engine.actors,8000,lines);expect(lines.length).toBe(0);
 });
});

describe('members leave the group',()=>{
 it('when they die: the line starts at the middle of the rest, and an empty group draws nothing',()=>{
  const {engine,tanks,orders,lines}=platoon();
  tanks[0].hp=0;orders.update(engine.actors,0,lines);
  const m=middle(tanks.slice(1));expect(lines[0].fromX).toBeCloseTo(m.x,9);expect(lines[0].fromY).toBeCloseTo(m.y,9);
  for(const t of tanks)t.hp=0;orders.update(engine.actors,0,lines);expect(lines.length).toBe(0);
 });
 it('when they are removed from the game',()=>{
  const {engine,tanks,orders,lines}=platoon(2);
  engine.actors.splice(engine.actors.indexOf(tanks[0]),1);orders.update(engine.actors,0,lines);
  expect([lines[0].fromX,lines[0].fromY]).toEqual([tanks[1].x,tanks[1].y]);
  engine.actors.splice(engine.actors.indexOf(tanks[1]),1);orders.update(engine.actors,0,lines);expect(lines.length).toBe(0);
 });
 it('when they arrive (no target left), so a group that has all arrived draws nothing', ()=>{
  const {engine,tanks,orders,lines}=platoon();
  for(const t of tanks.slice(0,11)){t.targetX=undefined;t.targetY=undefined;t.path=undefined;}
  orders.update(engine.actors,0,lines);expect([lines[0].fromX,lines[0].fromY]).toEqual([tanks[11].x,tanks[11].y]);
  tanks[11].targetX=undefined;orders.update(engine.actors,0,lines);expect(lines.length).toBe(0);
 });
 it('when the engine gives them another target (a re-plan to elsewhere), without drawing a line for it',()=>{
  const {engine,tanks,orders,lines}=platoon(2);
  tanks[0].targetX=100;tanks[0].targetY=100;orders.update(engine.actors,0,lines);
  expect(lines.length).toBe(1);expect([lines[0].fromX,lines[0].fromY]).toEqual([tanks[1].x,tanks[1].y]);
 });
 it('a unit that could not be given a path is not a member',()=>{
  const engine=new GameEngine({seed:1}),a=engine.spawn('mainTank','blue',300,300);a.selected=true;
  const orders=new MoveOrders(),lines:MoveLine[]=[];orders.order(engine.actors,0);orders.update(engine.actors,0,lines);
  expect(a.targetX).toBeUndefined();expect(lines.length).toBe(0);
 });
});

describe('bookkeeping',()=>{
 it('a re-target in Y alone takes the unit out of the group, and the member count follows every leave',()=>{
  const {engine,tanks,orders,lines}=platoon(3);
  expect(orders.memberCount).toBe(3);
  tanks[0].targetY!+=50;orders.update(engine.actors,0,lines);
  expect(orders.memberCount).toBe(2);expect([lines[0].fromX,lines[0].fromY]).toEqual([(tanks[1].x+tanks[2].x)/2,(tanks[1].y+tanks[2].y)/2]);
  tanks[1].hp=0;orders.update(engine.actors,0,lines);expect(orders.memberCount).toBe(1);
  engine.actors.splice(engine.actors.indexOf(tanks[2]),1);orders.update(engine.actors,0,lines);expect(orders.memberCount).toBe(0);expect(lines.length).toBe(0);
 });
 it('an emptied group is forgotten: with two groups and the first emptied, every update still draws one line for the second',()=>{
  const {engine,tanks,orders,lines}=platoon(6);
  for(const t of tanks)t.selected=t.id>=tanks[3].id;
  engine.command(200,700);orders.order(engine.actors,0);
  for(const t of tanks.slice(0,3))t.hp=0;
  for(let i=0;i<3;i++){orders.update(engine.actors,0,lines);expect(lines.length).toBe(1);}
 });
 it('line objects are reused from frame to frame (no per-frame allocation)',()=>{
  const {engine,orders,lines}=platoon();
  orders.update(engine.actors,0,lines);const first=lines[0];orders.update(engine.actors,100,lines);expect(lines[0]).toBe(first);
 });
});

describe('orders the player did not give',()=>{
 it('enemy units and harvester trips are never recorded: only the call for the player command makes a group',()=>{
  const engine=new GameEngine({seed:1}),red=engine.spawn('mainTank','red',300,300);red.selected=true;
  const orders=new MoveOrders(),lines:MoveLine[]=[];
  // Enemy orders: even selected (a sandbox can select them), an enemy target is not a blue player order.
  red.targetX=900;red.targetY=500;orders.order(engine.actors,0);orders.update(engine.actors,0,lines);expect(lines.length).toBe(0);
  // Engine-issued orders (the computer opponent, harvester trips) never call `order`; stepping a real game draws nothing.
  const e=new GameEngine({seed:1});for(let i=0;i<200;i++)e.step(100);
  orders.update(e.actors,0,lines);expect(lines.length).toBe(0);
 });
});

describe('through the presented scene (render-only, injected clock)',()=>{
 it('the renderer is handed one line for the group, fading with the time passed to draw, and no line after 3 s',()=>{
  const {engine,orders}=platoon(),presentation=presentationOf(engine);
  // The platoon's own record is not the presentation's: record the same order on the presentation's.
  presentation.orders.order(engine.actors,1000);void orders;
  const seen:number[][]=[];
  const renderer:Renderer={draw:(_a,_t,_v,_s,_e,_c,_o,_st,_x,lines)=>{seen.push((lines??[]).map(l=>l.opacity));},dispose:()=>undefined,view:{width:1280,height:1024}};
  const scene=new PresentedScene(renderer),world:WorldFrame={actors:engine.actors,projectiles:engine.projectiles,effects:engine.effects,vision:[],ore:[],simulationTime:0,explored:()=>true},camera={x:620,y:450,distance:900,yaw:0,pitch:.9};
  scene.draw(presentation,world,1000,camera);scene.draw(presentation,world,2500,camera);scene.draw(presentation,world,4000,camera);
  expect(seen.map(s=>s.length)).toEqual([1,1,0]);expect(seen[0][0]).toBe(1);expect(seen[1][0]).toBeCloseTo(.5,9);
 });
});
