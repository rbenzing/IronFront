import {describe,it,expect} from 'vitest';
import {defaultCamera,newGroundPoint,newRay,screenRay,rayTerrain,screenToGround,surfaceHeight,worldToScreen,panCamera,zoomCamera,orbitCamera,clampCamera,type Camera,type GroundPoint,type Ray} from './Camera';
import {DEFAULT_DISTANCE,DEFAULT_PITCH,FAR,GROUND_MAX,GROUND_MIN,MAX_DISTANCE,MAX_PITCH,MIN_DISTANCE,MIN_PITCH,NEAR,MEDIUM_LIMITS} from './cameraLimits';
import {IRON_VALLEY,activeTerrain,elevationAt,randomTerrain,setTerrain,terrainAt} from '../game/terrain';
const COAST_Y=IRON_VALLEY.coast.water,WORLD_WIDTH=MEDIUM_LIMITS.width,WORLD_HEIGHT=MEDIUM_LIMITS.height;
import {buildTerrainVertices} from './plan';
import type {ScreenPoint} from './math';
import {referenceCamera} from './legacyFrame';

const view={width:1280,height:1024};
const YAWS=[0,1.1,2.4,-1.7,3.0],PITCHES=[MIN_PITCH,DEFAULT_PITCH,MAX_PITCH],DISTANCES=[MIN_DISTANCE,900,MAX_DISTANCE];
/** Poses with the target on the ridge side of the map so the ground under the view is sloped. */
const poses=():Camera[]=>YAWS.flatMap(yaw=>PITCHES.flatMap(pitch=>DISTANCES.map(distance=>({x:640,y:420,yaw,pitch,distance}))));
const seeded=(seed:number)=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
const sp=():ScreenPoint=>({x:0,y:0,depth:0});

describe('screen to ground and back (replaces the orthographic round trips)',()=>{
 const pixels=[[0,0],[-500,-380],[500,-380],[-500,380],[500,380],[130,-210]];
 it('screen -> ray -> terrain -> screen returns the pixel within 0.5 px, for 5 yaws x 3 pitches x 3 distances',()=>{
  let n=0,worst=0;
  for(const c of poses())for(const [sx,sy] of pixels){
   const g=rayTerrain(screenRay(sx,sy,c,view,newRay()),newGroundPoint());expect(g).not.toBeNull();
   const back=worldToScreen(g!.x,g!.y,g!.z,c,view,sp());expect(back).not.toBeNull();
   worst=Math.max(worst,Math.hypot(back!.x-sx,back!.y-sy));n++;
   // Where the ray meets the drawn mesh (from 640 south, see `rayHeight`) the height is the mesh's, not the analytic land's.
   if(g!.y<640)expect(g!.z).toBeCloseTo(surfaceHeight(g!.x,g!.y),3);
  }
  expect(n).toBe(5*3*3*pixels.length);expect(worst).toBeLessThan(.5);
 });
 it('ground -> screen -> ray -> terrain returns the point within 0.5 world units, on sloped ground',()=>{
  let n=0,worst=0,slope=0;
  for(const c of poses())for(const [x,y] of [[640,420],[600,360],[700,470],[560,300],[760,380]]){
   const z=surfaceHeight(x,y),s=worldToScreen(x,y,z,c,view,sp());if(!s)continue;
   const g=rayTerrain(screenRay(s.x,s.y,c,view,newRay()),newGroundPoint());expect(g).not.toBeNull();
   worst=Math.max(worst,Math.hypot(g!.x-x,g!.y-y));slope=Math.max(slope,Math.abs(surfaceHeight(x+10,y)-z)/10);n++;
  }
  expect(n).toBeGreaterThan(200);expect(worst).toBeLessThan(.5);expect(slope).toBeGreaterThan(.1);
 });
 it('every pixel of the frame sees ground at every pose: the pitch limit keeps the top ray below the horizon',()=>{
  const out=newGroundPoint();
  for(const c of poses())for(const [sx,sy] of [[-640,-512],[640,-512],[0,-512],[-640,512]]){const g=screenToGround(sx,sy,c,view,out);expect(g).not.toBeNull();expect(Number.isFinite(g!.x+g!.y+g!.z)).toBe(true);}
 });
 it('a ray that points level or up misses the terrain, and nothing is ever NaN',()=>{
  const out=newGroundPoint();
  for(const dz of [0,.2,1])expect(rayTerrain({ox:600,oy:500,oz:300,dx:Math.sqrt(1-dz*dz),dy:0,dz},out)).toBeNull();
  expect(rayTerrain({ox:600,oy:500,oz:300,dx:0,dy:0,dz:-1},out)).not.toBeNull();
  // A ray that stays above the ground band for its whole march and one starting under the surface band.
  expect(rayTerrain({ox:600,oy:500,oz:300,dx:1,dy:0,dz:-1e-9},out)).toBeNull();
  const r=seeded(5),ray=newRay();
  for(let i=0;i<500;i++){const c:Camera={x:r()*1240,y:r()*900,distance:200+r()*1800,yaw:r()*6-3,pitch:MIN_PITCH+r()*(MAX_PITCH-MIN_PITCH)};const g=screenToGround((r()-.5)*1400,(r()-.5)*1100,c,view,out);if(g)expect(Number.isFinite(g.x+g.y+g.z)).toBe(true);void ray;}
 });
 it('the ray agrees with the independent look-at camera: the pixel of the target is the centre, the eye is where look-at puts it',()=>{
  for(const c of poses().slice(0,12)){
   const ref=referenceCamera(c,view),ray=screenRay(0,0,c,view,newRay());
   expect(ray.ox).toBeCloseTo(ref.eye[0],6);expect(ray.oy).toBeCloseTo(ref.eye[1],6);expect(ray.oz).toBeCloseTo(ref.eye[2],6);
   for(const [sx,sy] of [[0,0],[300,-200],[-640,512]]){const a=screenRay(sx,sy,c,view,newRay()),g=ref.groundAt(sx,sy),t=-a.oz/a.dz;expect(a.ox+a.dx*t).toBeCloseTo(g.x,5);expect(a.oy+a.dy*t).toBeCloseTo(g.y,5);}
  }
 });
 it('bisection, not the first march sample, places the hit: it lies on the surface to 1e-6',()=>{
  for(const c of poses()){const g=screenToGround(0,0,c,view,newGroundPoint())!;if(g.y>=640)continue;expect(Math.abs(g.z-surfaceHeight(g.x,g.y))).toBeLessThan(1e-6);}
 });
});

describe('camera navigation',()=>{
 const right=(yaw:number)=>[Math.cos(yaw),-Math.sin(yaw)],ahead=(yaw:number)=>[-Math.sin(yaw),-Math.cos(yaw)];
 for(const yaw of YAWS)it(`pans in screen directions at yaw ${yaw} (replaces the pan-at-rotation test)`,()=>{
  const dot=(a:number[],b:number[])=>a[0]*b[0]+a[1]*b[1];
  for(const [dx,dy,axis,across] of [[100,0,right(yaw),ahead(yaw)],[0,-100,ahead(yaw),right(yaw)]] as const){
   const c={...defaultCamera(),yaw,x:620,y:450};panCamera(c,dx,dy,view);const move=[c.x-620,c.y-450];
   expect(dot(move,axis)).toBeGreaterThan(20);expect(Math.abs(dot(move,across))).toBeLessThan(1e-6);
  }
 });
 it('a drag keeps the ground under the cursor under it',()=>{
  for(const yaw of [0,1.1]){
   const c={...defaultCamera(),yaw},prev={x:-200,y:150},now={x:-140,y:90},before=screenToGround(prev.x,prev.y,c,view,newGroundPoint())!,x=before.x,y=before.y;
   // The plane under the cursor is what a drag follows; sloped ground is within a pixel or two.
   panCamera(c,prev.x-now.x,prev.y-now.y,view,now.x,now.y);
   const s=worldToScreen(x,y,surfaceHeight(x,y),c,view,sp())!;expect(Math.hypot(s.x-now.x,s.y-now.y)).toBeLessThan(3);
  }
 });
 it('zooms about the cursor: the ground under it moves less than 1 px, at all three pitches, in a corner and elsewhere',()=>{
  for(const pitch of PITCHES)for(const yaw of [0,.8])for(const [sx,sy] of [[620,490],[-620,-490],[0,0],[200,-300]])for(const factor of [1.25,.8]){
   const c={...defaultCamera(),pitch,yaw,distance:800},g=screenToGround(sx,sy,c,view,newGroundPoint())!,x=g.x,y=g.y,z=g.z,d0=c.distance;
   zoomCamera(c,factor,sx,sy,view);
   expect(c.distance).toBeCloseTo(d0/factor,6*0+3);
   const s=worldToScreen(x,y,z,c,view,sp())!;expect(Math.hypot(s.x-sx,s.y-sy)).toBeLessThan(1);
  }
 });
 it('zoom stops at the distance limits and a zoom that cannot move does nothing',()=>{
  const c=defaultCamera();zoomCamera(c,1e6,0,0,view);expect(c.distance).toBe(MIN_DISTANCE);const x=c.x,y=c.y;zoomCamera(c,10,300,200,view);expect(c.distance).toBe(MIN_DISTANCE);expect([c.x,c.y]).toEqual([x,y]);
  zoomCamera(c,1e-6,0,0,view);expect(c.distance).toBe(MAX_DISTANCE);
 });
 it('orbiting turns and tilts within the pitch limits (replaces the rotation buttons)',()=>{
  const c=defaultCamera();orbitCamera(c,Math.PI/12,0);expect(c.yaw).toBeCloseTo(Math.PI/12,12);
  orbitCamera(c,0,-10);expect(c.pitch).toBe(MIN_PITCH);orbitCamera(c,0,10);expect(c.pitch).toBe(MAX_PITCH);
  orbitCamera(c,100,0);expect(Math.abs(c.yaw)).toBeLessThanOrEqual(Math.PI);
 });
 it('clamps pitch, distance and the target to the world (replaces the zoom and edge clamps)',()=>{
  const c={...defaultCamera(),pitch:0,distance:1,x:-50,y:5000};clampCamera(c);
  expect([c.pitch,c.distance,c.x,c.y]).toEqual([MIN_PITCH,MIN_DISTANCE,0,WORLD_HEIGHT]);
  c.pitch=3;c.distance=1e9;c.x=1e9;clampCamera(c);expect([c.pitch,c.distance,c.x]).toEqual([MAX_PITCH,MAX_DISTANCE,WORLD_WIDTH]);
  panCamera(c,-1e7,-1e7,view);expect(c.x).toBeGreaterThanOrEqual(0);expect(c.y).toBeGreaterThanOrEqual(0);
 });
 it('limits hold under any seeded sequence of pans, zooms and orbits',()=>{
  const r=seeded(2026),c=defaultCamera();
  const wild=()=>(r()<.2?(r()-.5)*1e7:(r()-.5)*2000);
  for(let i=0;i<3000;i++){
   const k=Math.floor(r()*4);
   if(k===0)panCamera(c,wild(),wild(),view,(r()-.5)*1280,(r()-.5)*1024);
   else if(k===1)zoomCamera(c,Math.exp((r()-.5)*(r()<.2?40:2)),(r()-.5)*1280,(r()-.5)*1024,view);
   else if(k===2)orbitCamera(c,wild()/100,wild()/100);
   else clampCamera(Object.assign(c,{pitch:wild()/50}));
   expect(c.pitch).toBeGreaterThanOrEqual(MIN_PITCH);expect(c.pitch).toBeLessThanOrEqual(MAX_PITCH);
   expect(c.distance).toBeGreaterThanOrEqual(MIN_DISTANCE);expect(c.distance).toBeLessThanOrEqual(MAX_DISTANCE);
   expect(c.x).toBeGreaterThanOrEqual(0);expect(c.x).toBeLessThanOrEqual(WORLD_WIDTH);expect(c.y).toBeGreaterThanOrEqual(0);expect(c.y).toBeLessThanOrEqual(WORLD_HEIGHT);
   expect(Number.isFinite(c.x+c.y+c.distance+c.yaw+c.pitch)).toBe(true);
  }
 });
});

describe('the default and the extremes (replace the view-bounded zoom tests)',()=>{
 it('the default pose opens looking north at the map centre from the default distance and pitch',()=>{
  expect(defaultCamera()).toEqual({x:620,y:450,distance:DEFAULT_DISTANCE,yaw:0,pitch:DEFAULT_PITCH});
  const c=defaultCamera(),a=screenToGround(-443,-385,c,{width:886,height:770},newGroundPoint())!,b=screenToGround(443,385,c,{width:886,height:770},newGroundPoint())!;
  // About the ground a new game showed at zoom 1 in an 886 x 770 view (886 x 770 units): the same order of magnitude, a little wider at the top.
  expect(b.x-a.x).toBeGreaterThan(700);expect(b.x-a.x).toBeLessThan(1100);expect(b.y-a.y).toBeGreaterThan(600);expect(b.y-a.y).toBeLessThan(1000);
 });
 it('at the maximum distance the whole battlefield is on screen at the default pitch, in the smallest supported view',()=>{
  const small={width:886,height:770},c={...defaultCamera(),distance:MAX_DISTANCE},s=sp();
  for(const [x,y] of [[0,0],[WORLD_WIDTH,0],[0,WORLD_HEIGHT],[WORLD_WIDTH,WORLD_HEIGHT]]){const p=worldToScreen(x,y,0,c,small,s)!;expect(p).not.toBeNull();expect(Math.abs(p.x)).toBeLessThan(small.width/2);expect(Math.abs(p.y)).toBeLessThan(small.height/2);}
 });
});
describe('near and far planes',()=>{
 it('are the documented 40 and 5000, and fit every view the camera can take',()=>{
  expect([NEAR,FAR]).toEqual([40,5000]);
  // Closest: at the minimum distance and flattest pitch the eye is 115 units up; an aircraft (60 up) is still 55 away, beyond NEAR.
  const eyeHeight=MIN_DISTANCE*Math.sin(MIN_PITCH);expect(eyeHeight-60).toBeGreaterThan(NEAR);
  // Farthest: the top ray of the frame at the maximum distance and flattest pitch meets the ground inside FAR.
  const topRay=MIN_PITCH-Math.PI*35/360,far=MAX_DISTANCE*Math.sin(MIN_PITCH)/Math.sin(topRay);expect(far).toBeLessThan(FAR);expect(far).toBeGreaterThan(3500);
  // Precision at that distance resolves the 0.12 fog sheet over the terrain with room to spare (24-bit depth).
  expect(far*far/(NEAR*2**24)).toBeLessThan(.12/4);
 });
});

/** The highest ground of the active map, found on a 4-unit grid over the battlefield. */
function highestGround(){let best={x:0,y:0,z:-Infinity};for(let x=0;x<=WORLD_WIDTH;x+=4)for(let y=0;y<=WORLD_HEIGHT;y+=4){const z=surfaceHeight(x,y);if(z>best.z)best={x,y,z};}return best;}
const grab=(c:Camera,px:number,py:number)=>{const g=screenToGround(px,py,c,view,newGroundPoint())!;return {x:g.x,y:g.y,z:g.z};};
const where=(c:Camera,g:{x:number;y:number;z:number})=>{const s=worldToScreen(g.x,g.y,g.z,c,view,sp())!;return {x:s.x,y:s.y};};

describe('pan and zoom keep the grabbed ground under the cursor on raised ground (WP-047-R1)',()=>{
 const top=highestGround(),close=():Camera=>({x:top.x,y:top.y,distance:MIN_DISTANCE,yaw:0,pitch:MIN_PITCH});
 it('the map has real relief to test on: the highest ground is more than 15 units up',()=>{expect(top.z).toBeGreaterThan(15);});
 for(const [name,from,to] of [['along x',{x:-150,y:-60},{x:150,y:-60}],['diagonally',{x:-160,y:-200},{x:52,y:12}],['down the screen',{x:0,y:-250},{x:0,y:50}]] as const)
 for(const yaw of [0,1.1])it(`a 300 px middle-drag ${name} at distance 200, pitch 35 degrees, yaw ${yaw}, over the highest ground, leaves the grabbed point within 1 px of the cursor`,()=>{
  const c={...close(),yaw},g=grab(c,from.x,from.y);
  expect(g.z).toBeGreaterThan(7);expect(Math.hypot(to.x-from.x,to.y-from.y)).toBeGreaterThan(290);
  panCamera(c,from.x-to.x,from.y-to.y,view,to.x,to.y);
  const s=where(c,g);expect(Math.hypot(s.x-to.x,s.y-to.y)).toBeLessThan(1);
 });
 it('the same drag in many small pointer events keeps the grabbed point under the cursor at every event',()=>{
  const c=close(),g=grab(c,-150,-60);let prev={x:-150,y:-60};
  for(let i=1;i<=30;i++){const now={x:-150+10*i,y:-60+4*Math.sin(i/3)*i};panCamera(c,prev.x-now.x,prev.y-now.y,view,now.x,now.y);prev=now;const s=where(c,g);expect(Math.hypot(s.x-now.x,s.y-now.y)).toBeLessThan(1);}
 });
 it('a drag at the default pose and an arrow-key pan (vector from the view centre) also follow the terrain, not the z = 0 plane',()=>{
  const c=defaultCamera(),g=grab(c,-100,-100);panCamera(c,-120,0,view,20,-100);const s=where(c,g);expect(Math.hypot(s.x-20,s.y+100)).toBeLessThan(.5);
  // An arrow key moves the view by the terrain point at the pixel one step from the centre: that point ends up at the centre.
  const k=close(),h=grab(k,120,0);panCamera(k,120,0,view);const e=where(k,h);expect(Math.hypot(e.x,e.y)).toBeLessThan(1);
 });
 for(const factor of [1.25,.8])for(const [sx,sy] of [[300,-150],[-380,200],[0,0]])it(`zoom by ${factor} about pixel (${sx}, ${sy}) over the highest ground keeps the ground under it within 1 px`,()=>{
  const c={...close(),distance:factor>1?260:200,pitch:MIN_PITCH+.15},g=grab(c,sx,sy);expect(g.z).toBeGreaterThan(7);
  zoomCamera(c,factor,sx,sy,view);
  const s=where(c,g);expect(Math.hypot(s.x-sx,s.y-sy)).toBeLessThan(1);
 });
});

describe('the terrain ray does not skip features (WP-047-R1)',()=>{
 /** The height of the surface the player sees, read from the vertex buffer the plan draws: the triangle under the point. */
 let drawnBuffer=buildTerrainVertices();
 const bufferHeight=(x:number,y:number)=>{
  x=Math.min(Math.max(x,0),1240-1e-9);y=Math.min(Math.max(y,0),900-1e-9);
  const cx=Math.floor(x/20),cy=Math.floor(y/20),o=(cy*62+cx)*6*6,u=x/20-cx,v=y/20-cy,z=(k:number)=>drawnBuffer[o+k*6+2];
  // The quad is (a, b, e, d) drawn as triangles (a, b, e) then (a, e, d): vertices 0..2 and 3..5.
  return u>=v?z(0)+u*(z(1)-z(0))+v*(z(2)-z(1)):z(3)+v*(z(5)-z(3))+u*(z(4)-z(5));
 };
 /** The surface a click must meet: the analytic land north of y = 640, the drawn mesh from y = 660 south, a blend between. */
 const reference=(x:number,y:number)=>y<640?surfaceHeight(x,y):y>=660?bufferHeight(x,y):(1-(y-640)/20)*surfaceHeight(x,y)+(y-640)/20*bufferHeight(x,y);
 /** The first crossing of the ray with the reference surface by a fine march (step `dt` along the ray) and a bisection. */
 function firstCrossing(r:Ray,dt:number):number{
  const t0=Math.max(0,(GROUND_MAX-r.oz)/r.dz),t1=Math.min(FAR,(GROUND_MIN-r.oz)/r.dz);if(!(t1>t0))return -1;
  const h=(t:number)=>r.oz+r.dz*t-reference(r.ox+r.dx*t,r.oy+r.dy*t);
  if(h(t0)<=0)return t0;
  let prev=t0;
  for(let t=t0+dt;;t+=dt){const tt=Math.min(t,t1);if(h(tt)<=0){let lo=prev,hi=tt;for(let k=0;k<40;k++){const m=(lo+hi)/2;if(h(m)>0)lo=m;else hi=m;}return (lo+hi)/2;}if(tt===t1)return -1;prev=tt;}
 }
 const out=newGroundPoint(),miss=(r:Ray,t:number,g:GroundPoint|null)=>t<0?(g===null?0:Infinity):g===null?Infinity:Math.hypot(r.ox+r.dx*t-g.x,r.oy+r.dy*t-g.y,r.oz+r.dz*t-g.z);
 /** Error of `rayTerrain` against the reference; a disagreement is re-checked against a 50 times finer march, because a ray that
  * grazes the cliff top inside a coarse step is a limit of the reference, not of the ray. */
 const error=(r:Ray)=>{const g=rayTerrain(r,out),e=miss(r,firstCrossing(r,.25),g);return e>1?miss(r,firstCrossing(r,.005),g):e;};
 it('lands within 1 unit of the first crossing with the drawn surface at the coast, where a march of the analytic step landed up to 30 units away',()=>{
  // Rays found by a 300,000-ray random scan, each of which the 48-step march got wrong by 4 to 30 units.
  const cases:[Camera,number,number][]=[
   [{x:138.70123765431345,y:581.854233648628,distance:1334.5062462147325,yaw:-2.322194226253778,pitch:0.6806570947032624},439,140],
   [{x:717.7085176017135,y:749.4319222308695,distance:1047.030379762873,yaw:1.9809811586700383,pitch:0.8166748391997116},78,4],
   [{x:77.14798484928906,y:715.3723102901131,distance:1193.6362540815026,yaw:0.3863852483034136,pitch:1.2571852834964554},63,3],
   [{x:579.0305635426193,y:574.8802576120943,distance:389.73297853954136,yaw:-2.0548652588948606,pitch:0.6893356320163192},136,-381],
   [{x:1033.5857780836523,y:642.2553978068754,distance:1021.1292868480086,yaw:-2.2638945303950457,pitch:1.0234870518384929},333,201],
   [{x:942.4898182693869,y:801.3255977910012,distance:568.9007487613708,yaw:-2.638456969447434,pitch:0.6853326624422832},584,469],
  ];
  for(const [c,sx,sy] of cases){const r=screenRay(sx,sy,c,view,newRay());expect(error(r)).toBeLessThan(1);}
 });
 it('lands within 1 unit of the first true crossing for every ray of a probe set over the shore at minimum pitch, maximum distance and elsewhere',()=>{
  let n=0,worst=0;
  for(const yaw of [0,Math.PI,1,-2.5])for(const pitch of [MIN_PITCH,DEFAULT_PITCH,MAX_PITCH])for(const distance of [MAX_DISTANCE,1200,MIN_DISTANCE])for(const y of [640,696,704,780])
   for(const sx of [-640,-200,0,320,640])for(const sy of [-512,0,512]){
    const e=error(screenRay(sx,sy,{x:620,y,distance,yaw,pitch},view,newRay()));worst=Math.max(worst,e);n++;expect(e).toBeLessThan(1);
   }
  expect(n).toBe(4*3*3*4*15);expect(worst).toBeLessThan(1);
 });
 it('does the same on 30 seeded random maps, whose ridges are as narrow as 45 units',()=>{
  const r=seeded(77),keep=activeTerrain();let n=0;
  try{
   for(let seed=1;seed<=30;seed++){
    setTerrain(randomTerrain(seed*7919));drawnBuffer=buildTerrainVertices();
    for(let k=0;k<12;k++){
     const c:Camera={x:100+r()*1000,y:300+r()*500,distance:MIN_DISTANCE+r()*(MAX_DISTANCE-MIN_DISTANCE),yaw:r()*6.28-3.14,pitch:MIN_PITCH+r()*(MAX_PITCH-MIN_PITCH)};
     const e=error(screenRay(Math.round((r()-.5)*1280),Math.round((r()-.5)*1024),c,view,newRay()));n++;expect(e,`map ${seed} ray ${k}`).toBeLessThan(1);
    }
   }
  }finally{setTerrain(keep);drawnBuffer=buildTerrainVertices();}
  expect(n).toBe(360);
 });
 it('the coast has one owner: terrain.ts says where the water starts and the camera surface follows it',()=>{
  // terrainAt is water exactly where surfaceHeight is the flat 0 of the water, on every map.
  const keep=activeTerrain();
  try{
   for(const layout of [keep,...[3,17,99].map(s=>randomTerrain(s))]){
    setTerrain(layout);
    for(const x of [10,333.3,620,901.7,1230]){
     expect(terrainAt(x,COAST_Y)).toBe('water');expect(surfaceHeight(x,COAST_Y)).toBe(0);
     expect(terrainAt(x,COAST_Y-.001)).not.toBe('water');expect(surfaceHeight(x,COAST_Y-.001)).toBe(elevationAt(x,COAST_Y-.001));
     expect(terrainAt(x,COAST_Y+50)).toBe('water');expect(surfaceHeight(x,COAST_Y+50)).toBe(0);
    }
   }
  }finally{setTerrain(keep);}
  // The simulation's naval rules and the mesh (cells of 20) both depend on this value.
  expect(COAST_Y).toBe(700);expect(COAST_Y%20).toBe(0);
 });
 it('a click on the coast lands where the picture is: over 21 maps, rays ending within 25 units of the shore meet the drawn surface within 1 unit',()=>{
  const keep=activeTerrain(),r=seeded(4242),out=newGroundPoint();let n=0,worst=0;
  const hit=(ray:Ray):number=>{ // first crossing of the drawn vertex buffer, by a 0.25 step march and a bisection
   const t0=Math.max(0,(GROUND_MAX-ray.oz)/ray.dz),t1=Math.min(FAR,(GROUND_MIN-ray.oz)/ray.dz),h=(t:number)=>ray.oz+ray.dz*t-bufferHeight(ray.ox+ray.dx*t,ray.oy+ray.dy*t);
   let prev=t0;for(let t=t0;t<=t1;t+=.25){if(h(t)<=0){let lo=prev,hi=t;for(let k=0;k<40;k++){const m=(lo+hi)/2;if(h(m)>0)lo=m;else hi=m;}return (lo+hi)/2;}prev=t;}
   return -1;
  };
  try{
   for(let layout=0;layout<21;layout++){
    setTerrain(layout===0?keep:randomTerrain(layout*31+1));drawnBuffer=buildTerrainVertices();
    for(let i=0;i<120;i++){
     const c:Camera={x:r()*1240,y:640+r()*120,distance:MIN_DISTANCE+r()*r()*1000,yaw:(r()*2-1)*Math.PI,pitch:MIN_PITCH+r()*r()*(MAX_PITCH-MIN_PITCH)};
     const ray=screenRay(Math.round((r()-.5)*1280),Math.round((r()-.5)*1024),c,view,newRay()),g=rayTerrain(ray,out),t=hit(ray);
     if(!g||t<0)continue;
     const mx=ray.ox+ray.dx*t,my=ray.oy+ray.dy*t;
     if(Math.abs(g.y-COAST_Y)>25&&Math.abs(my-COAST_Y)>25)continue;
     n++;worst=Math.max(worst,Math.hypot(g.x-mx,g.y-my,g.z-(ray.oz+ray.dz*t)));
    }
   }
  }finally{setTerrain(keep);drawnBuffer=buildTerrainVertices();}
  expect(n).toBeGreaterThan(400);expect(worst).toBeLessThan(1);
 });
 it('a drag across the coast keeps the grabbed ground under the cursor within 1 px, at every pointer event',()=>{
  const keep=activeTerrain(),r=seeded(808);let drags=0,worst=0;
  try{
   for(let layout=0;layout<12;layout++){
    setTerrain(layout===0?keep:randomTerrain(layout*57+5));
    for(let i=0;i<150;i++){
     const c:Camera={x:200+r()*800,y:600+r()*200,distance:MIN_DISTANCE+r()*r()*800,yaw:(r()*2-1)*Math.PI,pitch:MIN_PITCH+r()*r()*(MAX_PITCH-MIN_PITCH)};
     // Grab a point within 3 units of the coast, so the drag works on the edge where the surface changes.
     const gx=c.x+(r()-.5)*400,gy=COAST_Y+(r()-.5)*6,at=worldToScreen(gx,gy,surfaceHeight(gx,gy),c,view,sp());if(!at)continue;
     let px=at.x,py=at.y;const g0=screenToGround(px,py,c,view,newGroundPoint());if(!g0||Math.abs(px)>600||Math.abs(py)>480)continue;
     const g={x:g0.x,y:g0.y,z:g0.z},sx=(r()-.5)*30,sy=(r()-.5)*30;let crossed=false;
     for(let k=0;k<10;k++){const nx=px+sx,ny=py+sy;panCamera(c,px-nx,py-ny,view,nx,ny);px=nx;py=ny;if(c.x<=0||c.y<=0||c.x>=WORLD_WIDTH||c.y>=WORLD_HEIGHT)break; // the map edge takes over
      const s=worldToScreen(g.x,g.y,g.z,c,view,sp());if(!s)break;worst=Math.max(worst,Math.hypot(s.x-px,s.y-py));if(Math.abs(g.y-COAST_Y)<30)crossed=true;}
     if(crossed)drags++;
    }
   }
  }finally{setTerrain(keep);}
  expect(drags).toBeGreaterThan(500);expect(worst).toBeLessThan(1);
 });
 it('ties the ground band to the terrain: the surface of Iron Valley and of 60 seeded random maps stays inside GROUND_MIN..GROUND_MAX',()=>{
  const keep=activeTerrain();let lo=Infinity,hi=-Infinity;
  const sweep=()=>{for(let x=0;x<=WORLD_WIDTH;x+=10)for(let y=0;y<=WORLD_HEIGHT;y+=10){const z=surfaceHeight(x,y);lo=Math.min(lo,z);hi=Math.max(hi,z);}};
  try{sweep();for(let seed=1;seed<=60;seed++){setTerrain(randomTerrain(seed*104729));sweep();}}finally{setTerrain(keep);}
  expect(lo).toBeGreaterThanOrEqual(GROUND_MIN);expect(hi).toBeLessThanOrEqual(GROUND_MAX);
  // The band is not slack by an order of magnitude: the relief reaches at least half of it, so a march over it is not wasted.
  expect(Math.max(-lo,hi)).toBeGreaterThan(GROUND_MAX/2);
 });
});

describe('the camera limits, pinned through the clamp (WP-047-R1)',()=>{
 const deg=(d:number)=>d*Math.PI/180;
 it('pitch is held to 35 and 80 degrees, distance to 200 and 2000, whatever the constants file says',()=>{
  const c={...defaultCamera(),pitch:-1,distance:-1};clampCamera(c);expect(c.pitch).toBeCloseTo(deg(35),12);expect(c.distance).toBe(200);
  c.pitch=3;c.distance=1e6;clampCamera(c);expect(c.pitch).toBeCloseTo(deg(80),12);expect(c.distance).toBe(2000);
  const mid={...defaultCamera(),pitch:deg(60),distance:700};clampCamera(mid);expect([mid.pitch,mid.distance]).toEqual([deg(60),700]);
  const t={...defaultCamera()};orbitCamera(t,0,100);expect(t.pitch).toBeCloseTo(deg(80),12);orbitCamera(t,0,-100);expect(t.pitch).toBeCloseTo(deg(35),12);
  const z={...defaultCamera()};zoomCamera(z,1e9,0,0,view);expect(z.distance).toBe(200);zoomCamera(z,1e-9,0,0,view);expect(z.distance).toBe(2000);
  expect([deg(35),deg(80)]).toEqual([MIN_PITCH,MAX_PITCH]);expect([200,2000]).toEqual([MIN_DISTANCE,MAX_DISTANCE]);
 });
 it('the near and far planes cut at 40 and 5000 along the view axis; the field of view is 35 degrees; the default pose is 1200 at 55 degrees',()=>{
  const c:Camera={x:620,y:450,distance:1000,yaw:0,pitch:MAX_PITCH},ref=referenceCamera(c,view),eye=ref.eye,f=ref.forward,u=ref.up;
  const at=(depth:number)=>worldToScreen(eye[0]+f[0]*depth,eye[1]+f[1]*depth,eye[2]+f[2]*depth,c,view,sp());
  expect(at(39.9)).toBeNull();expect(at(40.1)).not.toBeNull();expect(at(4999)).not.toBeNull();expect(at(5001)).toBeNull();
  // 35 degrees: a point at the top edge of the frame, depth d along the axis and d * tan(17.5 degrees) above it, projects to half the view height.
  const d=800,up=d*Math.tan(deg(17.5));
  const s=worldToScreen(eye[0]+f[0]*d+u[0]*up,eye[1]+f[1]*d+u[1]*up,eye[2]+f[2]*d+u[2]*up,c,view,sp())!;expect(s.y).toBeCloseTo(-view.height/2,6);
  expect(defaultCamera()).toEqual({x:620,y:450,distance:1200,yaw:0,pitch:deg(55)});
  expect([GROUND_MIN,GROUND_MAX]).toEqual([-35,35]);
 });
});
