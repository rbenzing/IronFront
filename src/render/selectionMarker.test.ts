import {describe,it,expect} from 'vitest';
import {GameEngine,catalog,type Actor,type Kind} from '../game/engine';
import {footprint} from '../game/geometry';
import {IRON_VALLEY,activeTerrain,randomTerrain,setTerrain,type TerrainLayout} from '../game/terrain';
import {FramePlan,buildFogHeights,SELECTION_BAND,SELECTION_OPACITY,SELECTION_SEGMENT,VERTEX_FLOATS,planFrame} from './plan';
import {drawnHeight} from './Camera';
import {createGlRenderer} from './gl';
import {recordingGl} from './glRecorder';
import {legacyFrame} from './legacyFrame';
import {richScene,sceneOf,staticTerrain,BIG_VIEW as VIEW} from './testScenes';

const V=VERTEX_FLOATS,KINDS:Kind[]=['rifle','mainTank','command'];
const HEADINGS=Array.from({length:12},(_,i)=>i*Math.PI*2/12+.1);
const world=new GameEngine({seed:1});

/** The steepest land (drawn height change over 30 units, in any of four directions) of a layout, at least 100 from the `skip` spots, and the flattest. */
function terrainSpots(layout:TerrainLayout,skip:{x:number;y:number}[]=[]){
 const rows:{x:number;y:number;slope:number}[]=[];
 for(let y=100;y<layout.coast.shore-60;y+=20)for(let x=100;x<layout.width-100;x+=20){
  const slope=Math.max(...[[30,0],[-30,0],[0,30],[0,-30]].map(([dx,dy])=>Math.abs(drawnHeight(x+dx,y+dy)-drawnHeight(x,y))/30));
  rows.push({x,y,slope});
 }
 rows.sort((p,q)=>q.slope-p.slope);
 return {steep:rows.find(r=>skip.every(s=>Math.hypot(s.x-r.x,s.y-r.y)>100))!,flat:rows[rows.length-1]};
}
interface Spot {name:string;x:number;y:number;layout:TerrainLayout}
const spots=(()=>{
 const out:Spot[]=[],iv=terrainSpots(IRON_VALLEY),iv2=terrainSpots(IRON_VALLEY,[iv.steep]);
 out.push({name:'Iron Valley steepest',...iv.steep,layout:IRON_VALLEY},{name:'Iron Valley second steepest',...iv2.steep,layout:IRON_VALLEY},{name:'Iron Valley flattest',...iv.flat,layout:IRON_VALLEY});
 out.push({name:'Iron Valley water',x:620,y:810,layout:IRON_VALLEY},{name:'Iron Valley coast',x:620,y:IRON_VALLEY.coast.water-4,layout:IRON_VALLEY});
 for(const seed of [11,23,5]){const layout=randomTerrain(seed);setTerrain(layout);try{out.push({name:`random ${seed} steepest`,...terrainSpots(layout).steep,layout});}finally{setTerrain(IRON_VALLEY);}}
 return out;
})();

const place=(kind:Kind,x:number,y:number,angle:number):Actor=>{const a=world.spawn(kind,'blue',x,y);a.angle=angle;a.selected=true;return a;};
const cameraAt=(a:Actor)=>({x:a.x,y:a.y,distance:300,yaw:0,pitch:.9});
const planOf=(actors:Actor[],camera=cameraAt(actors[0]),plan=new FramePlan())=>planFrame(sceneOf(actors,{explored:()=>true,fogHeights:buildFogHeights(activeTerrain())}),camera,VIEW,plan);
/** The marker's vertices: each segment is 6, outer a, outer b, inner b, outer a, inner b, inner a. */
const markerVertices=(plan:FramePlan)=>{const out:number[][]=[];for(let i=plan.selection.first;i<plan.selection.first+plan.selection.count;i++)out.push(Array.from(plan.vertices.subarray(i*V,i*V+3)));return out;};
const tank=()=>{const a=world.spawn('mainTank','blue',620,450);a.selected=true;return a;};
const MIDDLE={x:620,y:450,distance:300,yaw:0,pitch:.9};

describe('the selection marker follows the drawn ground',()=>{
 it('every vertex and segment midpoint lies between the drawn ground and 0.6 above it, for every heading, kind and spot',()=>{
  let worst=0,lowest=Infinity,checked=0;const plan=new FramePlan();
  for(const spot of spots){
   setTerrain(spot.layout);
   try{
    for(const kind of KINDS)for(const heading of HEADINGS){
     const a=place(kind,spot.x,spot.y,heading);planOf([a],undefined,plan);
     const m=markerVertices(plan);expect(m.length).toBeGreaterThan(0);
     const probe=(x:number,y:number,z:number,what:string)=>{
      const rise=z-drawnHeight(x,y);lowest=Math.min(lowest,rise);worst=Math.max(worst,rise);checked++;
      if(!(rise>=0&&rise<=.6))throw new Error(`${spot.name} ${kind} heading ${heading.toFixed(2)}: ${what} at (${x.toFixed(1)}, ${y.toFixed(1)}) is ${rise.toFixed(3)} above the drawn ground`);
     };
     for(const [x,y,z] of m)probe(x,y,z,'vertex');
     for(let i=0;i+5<m.length;i+=6){ // the outer edge a-b and the inner edge d-c of each segment
      for(const [p,q] of [[m[i],m[i+1]],[m[i+5],m[i+2]]])probe((p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2,'segment midpoint');
     }
    }
   }finally{setTerrain(IRON_VALLEY);}
  }
  expect(checked).toBeGreaterThan(5000);
  expect(lowest).toBeGreaterThanOrEqual(0);expect(worst).toBeLessThanOrEqual(.6);
 });
 it('ships get a marker on the drawn water, at and past the coast: above the water, not under it',()=>{
  const plan=new FramePlan();
  for(const kind of ['landingCraft','patrolBoat'] as Kind[])for(const y of [IRON_VALLEY.coast.water+6,810]){
   const a=place(kind,620,y,.7);planOf([a],undefined,plan);
   const m=markerVertices(plan);expect(m.length).toBeGreaterThan(0);
   for(const [x,yy,z] of m){expect(z).toBeGreaterThan(drawnHeight(x,yy));expect(z).toBeLessThanOrEqual(drawnHeight(x,yy)+.6);}
  }
  const open=place('landingCraft',620,810,0);planOf([open],undefined,plan);
  for(const v of markerVertices(plan))expect(v[2]).toBeGreaterThan(0);
 });
 it('an aircraft keeps its marker on the ground below it',()=>{
  const a=place('fighter',500,300,.4),plan=planOf([a]),m=markerVertices(plan);
  expect(m.length).toBeGreaterThan(0);
  for(const [x,y,z] of m){expect(z-drawnHeight(x,y)).toBeGreaterThanOrEqual(0);expect(z-drawnHeight(x,y)).toBeLessThanOrEqual(.6);}
 });
 it('is a frame band round the footprint plus 5 (structures 60 x 45 plus 5), rotated with the actor, cut into pieces of at most SELECTION_SEGMENT units',()=>{
  for(const kind of KINDS)for(const heading of HEADINGS){
   const a=place(kind,spots[0].x,spots[0].y,heading),m=markerVertices(planOf([a])),f=footprint(kind),structure=catalog[kind].domain==='structure';
   const hl=((structure?60:f.length)+5)/2,hw=((structure?45:f.width)+5)/2,c=Math.cos(heading),s=Math.sin(heading);
   for(const [x,y] of m){
    const u=Math.abs((x-a.x)*c+(y-a.y)*s),v=Math.abs(-(x-a.x)*s+(y-a.y)*c);
    expect(u).toBeLessThanOrEqual(hl+1e-3);expect(v).toBeLessThanOrEqual(hw+1e-3);
    // On the outer rectangle or on the inner one, a band width in: no vertex lies in the middle of the slab.
    const onOuter=Math.abs(u-hl)<1e-3||Math.abs(v-hw)<1e-3,onInner=u<=hl-SELECTION_BAND+1e-3&&v<=hw-SELECTION_BAND+1e-3;
    expect(onOuter||onInner).toBe(true);
   }
   let longest=0,area=0;
   for(let i=0;i+5<m.length;i+=6)longest=Math.max(longest,Math.hypot(m[i+1][0]-m[i][0],m[i+1][1]-m[i][1]),Math.hypot(m[i+5][0]-m[i+2][0],m[i+5][1]-m[i+2][1]));
   expect(longest).toBeLessThanOrEqual(SELECTION_SEGMENT+1e-3);expect(longest).toBeGreaterThan(SELECTION_SEGMENT/2);
   // A band, not a slab: the (plan view) area is the ring's.
   for(let i=0;i+2<m.length;i+=3){const [p,q,r]=[m[i],m[i+1],m[i+2]];area+=Math.abs((q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]))/2;}
   const ring=4*hl*hw-4*(hl-SELECTION_BAND)*(hw-SELECTION_BAND);
   expect(area).toBeGreaterThan(ring*.95);expect(area).toBeLessThan(ring*1.05);
  }
 });
});

describe('the selection marker in the plan and the executor',()=>{
 it('is its own translucent range after the lit scene and before the particles, rain and bars; it casts no shadow',()=>{
  const plan=planOf([tank()],MIDDLE),end=plan.selection.first+plan.selection.count;
  expect(SELECTION_OPACITY).toBe(.5);expect(plan.selection.opacity).toBe(SELECTION_OPACITY);
  expect(plan.selection.count).toBeGreaterThan(0);expect(plan.selection.first).toBe(plan.sceneVertices);
  expect(plan.particleRanges[0].first).toBe(end);expect(plan.rain.first).toBeGreaterThanOrEqual(end);expect(plan.overlay.first).toBeGreaterThanOrEqual(end);
  expect(plan.overlay.count).toBeGreaterThan(0);
 });
 it('is drawn blended at 0.5, depth-tested and not depth-writing, after the opaque scene and before the overlay; no shadow-pass draw reaches it',()=>{
  const a=tank();a.hp=a.maxHp/2;
  const rec=recordingGl(),renderer=createGlRenderer(rec.gl,staticTerrain),plan=planOf([a],MIDDLE);
  renderer.execute(plan,1280,1024);
  const draws=rec.draws,at=draws.findIndex(d=>d.call==='drawArrays'&&d.first===plan.selection.first&&d.count===plan.selection.count&&d.depthMask===false);
  expect(at).toBeGreaterThan(0);
  const marker=draws[at];
  expect(marker.caps).toEqual(['BLEND','DEPTH_TEST']);expect(marker.blendFunc).toEqual(['SRC_ALPHA','ONE_MINUS_SRC_ALPHA']);
  expect(marker.uniforms).toMatchObject({opacity:.5,unlit:1,shadowPass:0,instanced:0});expect(marker.framebuffer).toBeNull();
  const colour=draws.map((d,i)=>d.framebuffer===null&&d.uniforms.shadowPass===0&&d.depthMask===true&&d.caps.includes('DEPTH_TEST')?i:-1).filter(i=>i>=0);
  const overlay=draws.findIndex(d=>d.call==='drawArrays'&&d.first===plan.overlay.first&&d.count===plan.overlay.count);
  expect(colour.length).toBeGreaterThan(2);expect(Math.max(...colour.filter(i=>i<at))).toBe(at-1);expect(overlay).toBeGreaterThan(at);
  // The shadow pass draws the terrain and the instanced batches only: no dynamic-stream draw.
  for(const d of draws)if(d.uniforms.shadowPass===1&&d.call==='drawArrays')expect(d.count).toBe(staticTerrain.length/V);
 });
 it('unselected frames: no marker, and the lit scene is exactly the old renderer\'s',()=>{
  for(const seed of [0,1]){
   const {scene,camera,view}=richScene(seed);for(const a of scene.actors)a.selected=false;
   const plan=planFrame(scene,camera,view),old=legacyFrame({...scene,camera,view});
   expect(plan.selection.count).toBe(0);
   expect(Array.from(plan.vertices.subarray(0,plan.sceneVertices*V))).toEqual(old.scene.map(Math.fround));
   expect(plan.particleRanges[0].first).toBe(plan.sceneVertices);
  }
 });
 it('selecting adds only the marker: the lit scene, particles and rain are byte-equal to the unselected frame (instances and bars differ: a selected unit is drawn at full detail)',()=>{
  for(const seed of [0,1,2]){
   const {scene,camera,view}=richScene(seed);
   const on=planFrame(scene,camera,view),vOn=Float32Array.from(on.vertices.subarray(0,on.vertexFloats)),m0=on.selection.first,mc=on.selection.count;
   expect(mc).toBeGreaterThan(0);
   const selected=scene.actors.map(a=>a.selected);for(const a of scene.actors)a.selected=false;
   const off=planFrame(scene,camera,view);
   scene.actors.forEach((a,i)=>{a.selected=selected[i];});
   const barsAt=on.overlay.first;
   expect(Array.from(off.vertices.subarray(0,off.overlay.first*V))).toEqual([...vOn.subarray(0,m0*V),...vOn.subarray((m0+mc)*V,barsAt*V)]);
  }
 });
 it('a reused plan forgets the markers of the frame before',()=>{
  const a=tank(),plan=new FramePlan();
  planOf([a],MIDDLE,plan);expect(plan.selection.count).toBeGreaterThan(0);
  a.selected=false;planOf([a],MIDDLE,plan);expect(plan.selection.count).toBe(0);expect(plan.marked).toHaveLength(0);
 });
 it('a selected actor out of view draws no marker (culling still holds the marker)',()=>{
  const a=world.spawn('mainTank','blue',100,100);a.selected=true;
  expect(planOf([a],{x:1100,y:600,distance:120,yaw:0,pitch:.9}).selection.count).toBe(0);
  const edge=place('command',620+700,450,0);expect(planOf([edge],MIDDLE).selection.count).toBe(0);
 });
});
