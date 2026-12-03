import {afterEach,describe,expect,it} from 'vitest';
import {IRON_VALLEY,elevationAt,randomTerrain,setTerrain,terrainAt,type TerrainLayout} from '../game/terrain';
import {SIZE_SCALE} from '../game/world';
import {FramePlan,VERTEX_FLOATS,buildFogHeights,buildTerrainVertices,planFrame} from './plan';
import {vegetation} from './Environment';
import {shadowMatrix} from './Shadow';
import {battlefieldSun} from './Lighting';
import {FAR,GROUND_MAX,GROUND_MIN,MAX_DISTANCE,MAX_PITCH,MEDIUM_LIMITS,MIN_DISTANCE,MIN_PITCH,cameraLimitsFor} from './cameraLimits';
import {clampCamera,defaultCamera,drawnHeight,newGroundPoint,newRay,rayHeight,rayTerrain,screenRay,surfaceHeight,type Camera} from './Camera';
import {BIG_VIEW,sceneOf} from './testScenes';

// WP-020c: the camera, mesh, fog, shadow and ground surface follow the active layout's size. Medium is pinned to values captured on
// the code before the change.
afterEach(()=>setTerrain(IRON_VALLEY));
const seeded=(seed:number)=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
const fnv=(b:Uint8Array)=>{let h=2166136261;for(const x of b){h^=x;h=Math.imul(h,16777619)>>>0;}return h>>>0;};
const LARGE=[1,7,33].map(s=>randomTerrain(s,'large')),MEDIUM=[1,7,33].map(s=>randomTerrain(s));
/** Captured on the unchanged code: vertex count, FNV-1a of the vertex bytes, plant count, FNV-1a of the plants as JSON. */
const PINNED:[string,TerrainLayout,number,number,number,number][]=[
 ['iron valley',IRON_VALLEY,113184,2789983305,118,4041693549],
 ['seed 1',randomTerrain(1),114912,1592801805,134,2957558695],
 ['seed 7',randomTerrain(7),111132,3625353385,99,1847282356],
];

describe('camera limits and default pose follow the layout',()=>{
 it('clampCamera keeps a Large target and clamps at the Large edge',()=>{
  const limits=cameraLimitsFor(LARGE[0]);
  const keep:Camera={x:2000,y:1500,distance:900,yaw:0,pitch:1};clampCamera(keep,limits);expect([keep.x,keep.y]).toEqual([2000,1500]);
  const far:Camera={x:2600,y:1900,distance:900,yaw:0,pitch:1};clampCamera(far,limits);expect([far.x,far.y]).toEqual([2480,1800]);
  const neg:Camera={x:-5,y:-5,distance:900,yaw:0,pitch:1};clampCamera(neg,limits);expect([neg.x,neg.y]).toEqual([0,0]);
  const med:Camera={x:2000,y:1500,distance:900,yaw:0,pitch:1};clampCamera(med,cameraLimitsFor(IRON_VALLEY));expect([med.x,med.y]).toEqual([1240,900]);
 });
 it('Medium limits clamp as the old formula: a seeded fuzz of 3000 cameras matches within 1e-12, with and without the limits argument',()=>{
  const r=seeded(99),limits=cameraLimitsFor(IRON_VALLEY);expect(limits).toEqual(MEDIUM_LIMITS);
  const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
  for(let i=0;i<3000;i++){
   const c:Camera={x:(r()-.5)*4000,y:(r()-.5)*3000,distance:(r()-.2)*4000,yaw:(r()-.5)*40,pitch:(r()-.5)*4};
   const w={x:clamp(c.x,0,1240),y:clamp(c.y,0,900),distance:clamp(c.distance,MIN_DISTANCE,MAX_DISTANCE),pitch:clamp(c.pitch,MIN_PITCH,MAX_PITCH),yaw:c.yaw-2*Math.PI*Math.round(c.yaw/(2*Math.PI))};
   for(const given of [limits,undefined]){const t={...c};clampCamera(t,given);for(const k of ['x','y','distance','pitch','yaw'] as const)expect(Math.abs(t[k]-w[k])).toBeLessThanOrEqual(1e-12);}
  }
 });
 it('defaultCamera is the middle of the map: Large (1240, 900), Iron Valley exactly the old pose',()=>{
  expect(defaultCamera(LARGE[0])).toEqual({x:1240,y:900,distance:1200,yaw:0,pitch:55*Math.PI/180});
  expect(defaultCamera(IRON_VALLEY)).toEqual({x:620,y:450,distance:1200,yaw:0,pitch:55*Math.PI/180});
  expect(defaultCamera()).toEqual(defaultCamera(IRON_VALLEY));
 });
});

describe('the ground surface follows the active layout\'s coast',()=>{
 it('surfaceHeight(100, 1000) is the land of a Large map (water on Medium); the water line is where terrainAt and surfaceHeight agree',()=>{
  expect(surfaceHeight(100,1000)).toBe(0);expect(terrainAt(100,1000)).toBe('water');
  for(const layout of [...LARGE,...MEDIUM]){
   setTerrain(layout);const {water,shore}=layout.coast;
   for(const x of [10,333.3,620,1100.7,1230,layout.width-10]){
    expect(terrainAt(x,water)).toBe('water');expect(surfaceHeight(x,water)).toBe(0);expect(surfaceHeight(x,water+50)).toBe(0);
    expect(terrainAt(x,water-.001)).not.toBe('water');expect(surfaceHeight(x,water-.001)).toBe(elevationAt(x,water-.001));
    expect(shore).toBeLessThan(water);
   }
  }
  setTerrain(LARGE[0]);expect(surfaceHeight(100,1000)).toBe(elevationAt(100,1000));expect(terrainAt(100,1000)).not.toBe('water');
 });
 it('a click on the coast lands where the picture is, on Large and Medium maps (3 seeds each): rays within 25 units of the water line meet the drawn mesh within 1 unit',()=>{
  const r=seeded(4242),out=newGroundPoint();let n=0,worst=0;
  for(const layout of [...MEDIUM,...LARGE]){
   setTerrain(layout);const buf=buildTerrainVertices(layout),cols=layout.width/20,W=layout.coast.water;
   const mesh=(x:number,y:number)=>{
    x=Math.min(Math.max(x,0),layout.width-1e-9);y=Math.min(Math.max(y,0),layout.height-1e-9);
    const cx=Math.floor(x/20),cy=Math.floor(y/20),o=(cy*cols+cx)*6*VERTEX_FLOATS,u=x/20-cx,v=y/20-cy,z=(k:number)=>buf[o+k*VERTEX_FLOATS+2];
    return u>=v?z(0)+u*(z(1)-z(0))+v*(z(2)-z(1)):z(3)+v*(z(5)-z(3))+u*(z(4)-z(5));
   };
   const truth=(x:number,y:number)=>y<W-60?elevationAt(x,y):y>=W-40?mesh(x,y):(1-(y-(W-60))/20)*elevationAt(x,y)+(y-(W-60))/20*mesh(x,y);
   for(let i=0;i<150;i++){
    const c:Camera={x:r()*layout.width,y:W-60+r()*120,distance:MIN_DISTANCE+r()*r()*1000,yaw:(r()*2-1)*Math.PI,pitch:MIN_PITCH+r()*r()*(MAX_PITCH-MIN_PITCH)};
    const ray=screenRay(Math.round((r()-.5)*1280),Math.round((r()-.5)*1024),c,BIG_VIEW,newRay()),g=rayTerrain(ray,out);if(!g)continue;
    const t0=Math.max(0,(GROUND_MAX-ray.oz)/ray.dz),t1=Math.min(FAR,(GROUND_MIN-ray.oz)/ray.dz),h=(t:number)=>ray.oz+ray.dz*t-truth(ray.ox+ray.dx*t,ray.oy+ray.dy*t);
    let prev=t0,hit=-1;for(let t=t0;t<=t1;t+=.5){if(h(t)<=0){let lo=prev,hi=t;for(let k=0;k<40;k++){const m=(lo+hi)/2;if(h(m)>0)lo=m;else hi=m;}hit=(lo+hi)/2;break;}prev=t;}
    if(hit<0)continue;
    const mx=ray.ox+ray.dx*hit,my=ray.oy+ray.dy*hit;if(Math.abs(g.y-W)>25&&Math.abs(my-W)>25)continue;
    n++;worst=Math.max(worst,Math.hypot(g.x-mx,g.y-my,g.z-(ray.oz+ray.dz*hit)));
   }
  }
  expect(n).toBeGreaterThan(150);expect(worst).toBeLessThan(1);
 });
 it('rayHeight and drawnHeight are continuous across the Large coast and 0 beyond it',()=>{
  setTerrain(LARGE[0]);
  for(const x of [107.3,913.9,2011.1]){
   expect(rayHeight(x,1500)).toBe(0);expect(drawnHeight(x,1500)).toBe(0);
   // Land south of Medium's water line is land here: the analytic surface to the blend, then the mesh (within 1.3 of it).
   expect(Math.abs(elevationAt(x,1103.7))).toBeGreaterThan(.05);expect(rayHeight(x,1103.7)).toBe(elevationAt(x,1103.7));expect(Math.abs(drawnHeight(x,1103.7)-elevationAt(x,1103.7))).toBeLessThan(1.3);
   let prev=rayHeight(x,1300);for(let y=1300;y<1420;y+=.5){const z=rayHeight(x,y);expect(Math.abs(z-prev)).toBeLessThan(.6);prev=z;}
  }
 });
});

describe('the terrain mesh and vegetation cover the layout',()=>{
 it('Large reaches x = 2480 and y = 1800 with 124 x 90 cells of two triangles, plus six per plant',()=>{
  for(const layout of LARGE){
   setTerrain(layout);const v=buildTerrainVertices(layout),plants=vegetation(layout).length;
   let maxX=0,maxY=0;for(let i=0;i<v.length;i+=VERTEX_FLOATS){maxX=Math.max(maxX,v[i]);maxY=Math.max(maxY,v[i+1]);}
   expect([maxX,maxY]).toEqual([2480,1800]);
   expect(v.length/VERTEX_FLOATS/3).toBe(124*90*2+plants*6);expect(plants).toBeGreaterThan(300);
  }
 });
 it('vegetation stays on land and spreads over the whole Large map, for every size',()=>{
  for(const layout of [...LARGE,...MEDIUM]){setTerrain(layout);for(const p of vegetation(layout)){expect(p.x).toBeLessThan(layout.width-20);expect(p.y).toBeLessThan(layout.coast.shore-6+10);expect(['grass','scrub']).toContain(terrainAt(p.x,p.y));}}
  setTerrain(LARGE[0]);const plants=vegetation(LARGE[0]);expect(Math.max(...plants.map(p=>p.x))).toBeGreaterThan(1500);expect(Math.max(...plants.map(p=>p.y))).toBeGreaterThan(1000);
 });
 it.each(PINNED)('%s: Medium vertices and vegetation are byte-equal to the capture from the unchanged code',(_name,layout,length,hash,plants,vegHash)=>{
  setTerrain(layout);
  const v=buildTerrainVertices(layout),veg=vegetation(layout);
  expect(v.length).toBe(length);expect(fnv(new Uint8Array(v.buffer))).toBe(hash);
  expect(veg.length).toBe(plants);expect(fnv(new TextEncoder().encode(JSON.stringify(veg)))).toBe(vegHash);
  expect(buildTerrainVertices()).toEqual(v); // no argument: Medium's bounds
 });
});

describe('the fog overlay covers the layout',()=>{
 const fogOf=(layout:TerrainLayout,explored:(x:number,y:number)=>boolean)=>{
  setTerrain(layout);
  const plan=planFrame(sceneOf([],{world:layout,terrain:new Float32Array(0),fogHeights:buildFogHeights(layout),explored}),defaultCamera(layout),BIG_VIEW,new FramePlan());
  let maxX=0,maxY=0;for(let i=0;i<plan.sceneVertices*VERTEX_FLOATS;i+=VERTEX_FLOATS){maxX=Math.max(maxX,plan.vertices[i]);maxY=Math.max(maxY,plan.vertices[i+1]);}
  return {plan,maxX,maxY};
 };
 it('an unexplored Large map is covered to its far corner: 124 x 90 quads, not 62 columns; Medium is still 62 x 45',()=>{
  for(const layout of LARGE){const {plan,maxX,maxY}=fogOf(layout,()=>false);expect([maxX,maxY]).toEqual([2480,1800]);expect(plan.sceneVertices).toBe(124*90*6);}
  const {plan,maxX}=fogOf(IRON_VALLEY,()=>false);expect(maxX).toBe(1240);expect(plan.sceneVertices).toBe(62*45*6);
 });
 it('explored cells are skipped wherever they are: the east half of Large, then the west half, stays covered',()=>{
  const east=fogOf(LARGE[0],x=>x<1240);expect(east.maxX).toBe(2480);expect(east.plan.sceneVertices).toBe(62*90*6);
  const west=fogOf(LARGE[0],x=>x>=1240);expect(west.maxX).toBe(1240);expect(west.plan.sceneVertices).toBe(62*90*6);
 });
 it('the cached corner heights are the ground plus 0.12; a cache built for another world is refused',()=>{
  setTerrain(LARGE[0]);const h=buildFogHeights(LARGE[0]);expect(h.length).toBe(125*91);
  expect(h[0]).toBe(surfaceHeight(0,0)+.12);expect(h[125*91-1]).toBe(surfaceHeight(2480,1800)+.12);expect(h[3*125+7]).toBe(surfaceHeight(140,60)+.12);
  expect(()=>planFrame(sceneOf([],{world:LARGE[0],fogHeights:buildFogHeights(IRON_VALLEY)}),defaultCamera(),BIG_VIEW)).toThrow('fogHeights');
  expect(()=>buildFogHeights({...LARGE[0],width:2490})).toThrow();
 });
 it('Medium fog corner heights equal the sampled ground plus 0.12 exactly',()=>{
  const h=buildFogHeights(IRON_VALLEY);expect(h.length).toBe(63*46);
  for(let cy=0;cy<=45;cy+=5)for(let cx=0;cx<=62;cx+=3)expect(h[cy*63+cx]).toBe(surfaceHeight(cx*20,cy*20)+.12);
 });
});

describe('the shadow volume follows the layout',()=>{
 const project=(m:Float32Array,x:number,y:number,z:number)=>[0,1,2].map(i=>m[i]*x+m[i+4]*y+m[i+8]*z+m[i+12]);
 it('Large\'s four corners (at the ground and 100 up) map inside [-1, 1]^3 at every time of day, and the volume is scaled by the map',()=>{
  for(const layout of LARGE)for(let t=0;t<240000;t+=4000){
   const s=battlefieldSun(t).direction,m=shadowMatrix(s,layout);
   for(const x of [0,2480])for(const y of [0,1800])for(const z of [0,100])expect(project(m,x,y,z).every(v=>Math.abs(v)<1)).toBe(true);
  }
  const s:[number,number,number]=[.3,.4,.8],a=shadowMatrix(s,IRON_VALLEY),b=shadowMatrix(s,LARGE[0]);
  expect(b[0]).toBeCloseTo(a[0]/SIZE_SCALE.large,9);
  for(const v of project(b,1240,900,0))expect(Math.abs(v)).toBeLessThan(1e-6); // the map's middle is the volume's centre
 });
 it('Iron Valley\'s matrix is exactly the old one, with and without the layout argument',()=>{
  const pinned:[[number,number,number],number[]][]=[
   [[0.3,0.4,0.8],[-0.0007999999797903001,-0.0004799999878741801,-0.0003000000142492354,0,0.0006000000284984708,-0.0006399999838322401,-0.00039999998989515007,0,0,0.0005000000237487257,-0.0007999999797903001,0,0.22599999606609344,0.5856000185012817,0.3659999966621399,1]],
   [[-0.5,0.2,0.6],[-0.0003713906626217067,0.0005570860230363905,0.0005000000237487257,0,-0.0009284766856580973,-0.00022283440921455622,-0.00019999999494757503,0,0,0.0005385164986364543,-0.0006000000284984708,0,0.6480767130851746,-0.24511784315109253,-0.2199999988079071,1]],
   [[0,0,1],[0.0010000000474974513,0,0,0,0,0.0010000000474974513,0,0,0,0,-0.0010000000474974513,0,-0.6200000047683716,-0.44999998807907104,0,1]],
  ];
  for(const [sun,m] of pinned){const plain=(a:Float32Array)=>Array.from(a,v=>v+0); // JSON capture lost the sign of zero
   expect(plain(shadowMatrix(sun))).toEqual(m);expect(plain(shadowMatrix(sun,IRON_VALLEY))).toEqual(m);expect(plain(shadowMatrix(sun,randomTerrain(3)))).toEqual(m);}
 });
 it('planFrame writes the scene world\'s shadow matrix',()=>{
  setTerrain(LARGE[0]);const scene=sceneOf([],{world:LARGE[0],fogHeights:buildFogHeights(LARGE[0]),terrain:new Float32Array(0),explored:()=>true});
  const plan=planFrame(scene,defaultCamera(LARGE[0]),BIG_VIEW,new FramePlan());
  expect(Array.from(plan.lightMatrix)).toEqual(Array.from(shadowMatrix(plan.sun.direction,LARGE[0])));
  expect(Array.from(plan.lightMatrix)).not.toEqual(Array.from(shadowMatrix(plan.sun.direction,IRON_VALLEY)));
 });
});
