import {describe,it,expect} from 'vitest';
import {GameEngine,catalog,type Actor,type Kind} from '../game/engine';
import {equipmentParts,transformPart} from '../render/EquipmentMeshes';
import {actorRadius,drawnParts} from '../render/MeshLOD';
import {newRay,screenRay,surfaceHeight,worldToScreen,type Camera} from '../render/Camera';
import {FAR,FOV_Y,MIN_DISTANCE,MIN_PITCH,NEAR} from '../render/cameraLimits';
import {cameraBasis,newBasis,pixelsPerUnit,viewProjection} from '../render/math';
import {TIE,nearer,pickMesh,screenReach} from './MeshPicking';

/** Pins for the properties `pickMesh` relies on (WP-047-R1): the bounding circle, the near and far planes, the tie rule and the
 * level of detail. Each test names the mutation it exists to catch. */
const view={width:1280,height:1024};
const sp=()=>({x:0,y:0,depth:0});
const seeded=(seed:number)=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
const POSES:Camera[]=[
 {x:620,y:450,distance:1200,yaw:0,pitch:55*Math.PI/180},
 {x:620,y:450,distance:MIN_DISTANCE,yaw:0,pitch:MIN_PITCH},
 {x:560,y:400,distance:420,yaw:1.1,pitch:1.2},
 {x:700,y:480,distance:2000,yaw:-2.2,pitch:MIN_PITCH},
];

describe('the bounding circle (mutant M17: the reach halved)',()=>{
 it('holds every drawn vertex of every kind, close up and from far away: the cached radius bounds the geometry and the reach bounds its projection',()=>{
  let checked=0;
  for(const c of [POSES[1],POSES[3]])for(const kind of Object.keys(catalog) as Kind[]){
   const e=new GameEngine(),a=e.spawn(kind,'blue',620,450),ang=.9;a.angle=ang;a.selected=true;
   const base=surfaceHeight(620,450),c0=worldToScreen(620,450,base,c,view,sp());if(!c0)continue;
   const reach=screenReach(c0.depth,actorRadius(a,0),view),cos=Math.cos(ang),sin=Math.sin(ang);
   for(const part of equipmentParts(a,0))for(const f of part.faces)for(const v of [f.a,f.b,f.c]){
    const l=transformPart(part,v),s=worldToScreen(620+l[0]*cos-l[1]*sin,450+l[0]*sin+l[1]*cos,base+l[2],c,view,sp());if(!s)continue;
    expect(Math.hypot(s.x-c0.x,s.y-c0.y),`${kind} at pose ${POSES.indexOf(c)}`).toBeLessThanOrEqual(reach);checked++;
   }
  }
  expect(checked).toBeGreaterThan(25000);
 });
 it('bounds the projection of any sphere point, and not by more than a factor of two: halving the reach lets points escape',()=>{
  // The widest view the reach is claimed for (3 : 1), a sphere centred at the edge of the frame, close enough to magnify (the worst case).
  const wide={width:3000,height:1000},th=Math.tan(FOV_Y/2),f=pixelsPerUnit(1,wide),r=seeded(17);
  for(const [depth,radius] of [[40,20],[60,20],[300,30],[1000,60]]){
   const reach=screenReach(depth,radius,wide);let worst=0;
   for(const edge of [0,.5,.8,.95])for(let i=0;i<4000;i++){
    const x0=edge*th*wide.width/wide.height*depth,u=r()*2-1,v=r()*2-1,w=r()*2-1,n=Math.hypot(u,v,w)||1;
    const X=x0+radius*u/n,Y=radius*v/n,Z=depth+radius*w/n;worst=Math.max(worst,Math.hypot(f*X/Z-f*x0/depth,f*Y/Z));
   }
   expect(worst,`depth ${depth} radius ${radius}`).toBeLessThanOrEqual(reach);expect(worst).toBeGreaterThan(reach/2);
  }
  // Inside the sphere nothing can be rejected.
  expect(screenReach(10,20,wide)).toBe(Infinity);expect(screenReach(20,20,wide)).toBe(Infinity);
 });
});

/** A flat-looking camera (pitch 0.1) whose eye is level with height `z` and `ahead` units south of (x, y), looking north. */
const levelEye=(x:number,y:number,z:number,ahead:number,pitch=.1):Camera=>{const d=z/Math.sin(pitch);return {x,y:y+ahead-Math.cos(pitch)*d,distance:d,yaw:0,pitch};};
const sweep=(actors:Actor[],c:Camera)=>{let hits=0;for(let X=-200;X<=200;X+=10)for(let Y=-160;Y<=160;Y+=8)if(pickMesh(actors,X,Y,c,view,0))hits++;return hits;};

describe('faces outside the near and far planes are not pickable (mutant M31: the corner test removed)',()=>{
 // Outside the camera limits on purpose: inside them nothing nearer than the near plane is ever on screen, so the property is
 // pure, and a level eye shows it. The same unit seen from far enough is picked, so the pixels do land on it.
 for(const [kind,z] of [['rifle',3],['mainTank',4]] as const){
  it(`a ${kind} 15 units in front of a level eye (every corner nearer than 40) is not picked, and is from 120 units`,()=>{
   const a=new GameEngine().spawn(kind,'blue',620,420),base=surfaceHeight(620,420);
   expect(sweep([a],levelEye(620,420,base+z,120))).toBeGreaterThan(5);
   expect(sweep([a],levelEye(620,420,base+z,15))).toBe(0);
  });
  it(`a ${kind} 15 units behind a level eye is not picked: the mirrored triangles cover pixels but nothing is there`,()=>{
   const a=new GameEngine().spawn(kind,'blue',620,420),base=surfaceHeight(620,420);
   expect(sweep([a],levelEye(620,420,base+z,-15))).toBe(0);
  });
 }
 it('a carrier beyond the far plane (every corner past 5000) is not picked, and is from 4000 units',()=>{
  const e=new GameEngine(),a=e.spawn('carrier','blue',620,-4800),base=surfaceHeight(620,-4800);
  expect(sweep([a],levelEye(620,-4800,base+12,4000))).toBeGreaterThan(0);
  expect(sweep([a],levelEye(620,-4800,base+12,5400))).toBe(0);
 });
 /** Does a ray through the centred pixel (x, y) hit a face of the actor whose corners all lie between NEAR and FAR along the view
  * axis (`filtered`), or any face? Möller-Trumbore in world space with the ray from `screenRay`: independent of the projection. */
 const rayHits=(a:Actor,c:Camera,x:number,y:number,filtered:boolean)=>{
  const b=cameraBasis(c,newBasis()),r=screenRay(x,y,c,view,newRay()),base=surfaceHeight(a.x,a.y),cos=Math.cos(a.angle),sin=Math.sin(a.angle);
  for(const part of equipmentParts(a,0))for(const f of part.faces){
   const w=[f.a,f.b,f.c].map(v=>{const l=transformPart(part,v);return [a.x+l[0]*cos-l[1]*sin,a.y+l[0]*sin+l[1]*cos,base+l[2]];});
   if(filtered&&w.some(p=>{const d=b.fx*(p[0]-b.ex)+b.fy*(p[1]-b.ey)+b.fz*(p[2]-b.ez);return d<NEAR||d>FAR;}))continue;
   const e1=[w[1][0]-w[0][0],w[1][1]-w[0][1],w[1][2]-w[0][2]],e2=[w[2][0]-w[0][0],w[2][1]-w[0][1],w[2][2]-w[0][2]];
   const px=r.dy*e2[2]-r.dz*e2[1],py=r.dz*e2[0]-r.dx*e2[2],pz=r.dx*e2[1]-r.dy*e2[0],det=e1[0]*px+e1[1]*py+e1[2]*pz;if(Math.abs(det)<1e-12)continue;
   const tx=r.ox-w[0][0],ty=r.oy-w[0][1],tz=r.oz-w[0][2],u=(tx*px+ty*py+tz*pz)/det;if(u<0||u>1)continue;
   const qx=ty*e1[2]-tz*e1[1],qy=tz*e1[0]-tx*e1[2],qz=tx*e1[1]-ty*e1[0],v=(r.dx*qx+r.dy*qy+r.dz*qz)/det;if(v<0||u+v>1)continue;
   if((e2[0]*qx+e2[1]*qy+e2[2]*qz)/det>0)return true;
  }
  return false;
 };
 for(const [name,kind,x,y,ahead,eyeUp,angle] of [['near','carrier',620,420,70,12,.5],['near','transport',620,420,48,28,.5],['far','carrier',620,-4800,4959,600,Math.PI/2]] as const)
  it(`${name} plane: a ${kind} straddling it is picked exactly where a ray meets one of its faces that lie wholly between NEAR and FAR`,()=>{
   const e=new GameEngine(),a=e.spawn(kind,'blue',x,y);a.angle=angle;
   const c=levelEye(x,y,surfaceHeight(x,y)+eyeUp,ahead,name==='near'?.1:Math.atan(eyeUp/ahead));let agree=0,straddle=0,hits=0;
   // (The far carrier is seen from 600 units up, straight ahead, at the centre of the view.)
   const [sx,sy,wx,y0,y1]=name==='near'?[32,26,630,-500,500]:[1,1,40,-30,30];
   for(let X=-wx;X<=wx;X+=sx)for(let Y=y0;Y<=y1;Y+=sy){
    const want=rayHits(a,c,X+.37,Y+.11,true),got=pickMesh([a],X+.37,Y+.11,c,view,0)!==undefined;
    expect(got,`pixel ${X},${Y}`).toBe(want);agree++;if(want)hits++;if(rayHits(a,c,X+.37,Y+.11,false)!==want)straddle++;
   }
   // The scene is a real test of the planes: some pixels see a face only the unfiltered ray meets, and some see a face that passes.
   expect(straddle).toBeGreaterThan(0);expect(hits).toBeGreaterThan(5);expect(agree).toBeGreaterThan(1000);
  });
});

describe('the tie rule (mutant M33: the tolerance removed)',()=>{
 const onto:Camera={...POSES[1],x:500,y:750},pixelOf=(a:Actor,c:Camera)=>worldToScreen(a.x,a.y,surfaceHeight(a.x,a.y)+6,c,view,sp())!;
 it('the tolerance is 1e-9, in distance along the view axis',()=>{expect(TIE).toBe(1e-9);});
  it('coincident faces that differ only by float rounding tie to the first unit listed, in both orders',()=>{
  const c=onto,e=new GameEngine(),first=e.spawn('apc','blue',500,750),second=e.spawn('apc','red',500,750);
  // The same heading a whole number of turns apart and a position 1e-12 nearer the camera: depths differ by about 1e-12, rounding noise.
  first.angle=.3;second.angle=.3+2*Math.PI*3;second.y+=1e-12;
  const o=pixelOf(first,c);let hits=0;
  for(let X=-40;X<=40;X+=5)for(let Y=-40;Y<=40;Y+=5)for(const list of [[first,second],[second,first]]){const got=pickMesh(list,o.x+X+.173,o.y+Y+.291,c,view,0);if(got){hits++;expect(got).toBe(list[0]);}}
  expect(hits).toBeGreaterThan(40);
 });
 it('a gap of 1e-10 is still a tie and a gap of 2e-7 is a real difference, at every depth the camera can see',()=>{
  for(const depth of [40,500,2000,5000]){
   expect(nearer(depth-1e-10,depth),`depth ${depth}`).toBe(false);expect(nearer(depth,depth),`depth ${depth}`).toBe(false);expect(nearer(depth+1e-10,depth)).toBe(false);
   expect(nearer(depth-2e-7,depth),`depth ${depth}`).toBe(true);expect(nearer(depth+2e-7,depth)).toBe(false);
  }
  expect(nearer(1000,Infinity)).toBe(true);
 });
});

describe('the picked parts are the drawn parts (mutant M45: picking at a fixed huge scale)',()=>{
 it('a part too small to be drawn at this distance is not pickable, and every part of a selected unit is',()=>{
  // Infantry at maximum distance: the small parts are dropped by the level of detail, and some of them stick out past the larger ones.
  const c:Camera={x:620,y:450,distance:2000,yaw:0,pitch:MIN_PITCH},base=surfaceHeight(620,450),m=viewProjection(c,view,new Float64Array(16));
  let culledPixels=0;
  for(const kind of ['rifle','rocket','engineer','medic','sniper'] as const){
   const e=new GameEngine(),a=e.spawn(kind,'blue',620,450);a.angle=.4;
   const all=equipmentParts(a,0),kept=new Set(drawnParts(a,0,m,view,base).map(p=>p.index));expect(kept.size).toBeLessThan(all.length);
   const cos=Math.cos(a.angle),sin=Math.sin(a.angle),proj=(part:typeof all[number],v:readonly number[])=>{const l=transformPart(part,v as never);return worldToScreen(620+l[0]*cos-l[1]*sin,450+l[0]*sin+l[1]*cos,base+l[2],c,view,sp())!;};
   const inside=(p:{x:number;y:number},q:{x:number;y:number},r:{x:number;y:number},x:number,y:number)=>{const s=(u:{x:number;y:number},v:{x:number;y:number},w:{x:number;y:number})=>(u.x-w.x)*(v.y-w.y)-(v.x-w.x)*(u.y-w.y),d1=s({x,y},p,q),d2=s({x,y},q,r),d3=s({x,y},r,p);return !((d1<0||d2<0||d3<0)&&(d1>0||d2>0||d3>0));};
   all.forEach((part,i)=>{
    if(kept.has(i))return;
    for(const f of part.faces){
     const A=proj(part,f.a),B=proj(part,f.b),C=proj(part,f.c),x=(A.x+B.x+C.x)/3,y=(A.y+B.y+C.y)/3;
     let covered=false;for(const j of kept)for(const g of all[j].faces)if(inside(proj(all[j],g.a),proj(all[j],g.b),proj(all[j],g.c),x,y))covered=true;
     if(covered)continue;
     // A pixel of a dropped part that no drawn part covers: nothing is drawn there, so nothing is picked there.
     culledPixels++;expect(pickMesh([a],x,y,c,view,0),`${kind} part ${i}`).toBeUndefined();
     a.selected=true;expect(pickMesh([a],x,y,c,view,0),`${kind} part ${i} selected`).toBe(a);a.selected=false;
     break;
    }
   });
  }
  expect(culledPixels).toBeGreaterThan(3);
 });
});
