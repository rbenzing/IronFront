import {describe,it,expect} from 'vitest';
import {detailScale,frustumPlanes,pixelsPerUnit,projectToScreen,screenProjection,sphereInFrustum,transformPoint,viewProjection,type ClipPoint,type ProjectionCamera,type ScreenPoint} from './math';
import {FAR,FOV_Y,NEAR} from './cameraLimits';
import {referenceCamera} from './legacyFrame';

const seeded=(seed:number)=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
const randomCamera=(r:()=>number):ProjectionCamera=>({x:r()*1240,y:r()*900,distance:200+r()*1800,yaw:(r()-.5)*4*Math.PI,pitch:(35+r()*45)*Math.PI/180});
const point=():ClipPoint=>({x:0,y:0,z:0,w:0});

describe('viewProjection',()=>{
 it('matches a look-at camera with a textbook perspective matrix (built independently) at 1000 seeded poses, in double precision',()=>{
  const r=seeded(20261203),m=new Float64Array(16),o=point();
  for(let i=0;i<1000;i++){
   const c=randomCamera(r),view={width:320+r()*1700,height:240+r()*1000},ref=referenceCamera(c,view),p=[r()*1240,r()*900,r()*60-10];
   transformPoint(viewProjection(c,view,m),p[0],p[1],p[2],o);
   const e=ref.matrix,x=e[0]*p[0]+e[4]*p[1]+e[8]*p[2]+e[12],y=e[1]*p[0]+e[5]*p[1]+e[9]*p[2]+e[13],z=e[2]*p[0]+e[6]*p[1]+e[10]*p[2]+e[14],w=e[3]*p[0]+e[7]*p[1]+e[11]*p[2]+e[15];
   for(const [got,want] of [[o.x,x],[o.y,y],[o.z,z],[o.w,w]])expect(Math.abs(got-want)).toBeLessThan(1e-7*Math.max(1,Math.abs(want)));
  }
 });
 it('w is the distance along the view axis and the divide is real: a point and a farther one on the same ray share a pixel',()=>{
  const c={x:620,y:450,distance:900,yaw:.7,pitch:.9},view={width:1280,height:1024},ref=referenceCamera(c,view),m=viewProjection(c,view,new Float64Array(16)),s:ScreenPoint={x:0,y:0,depth:0};
  const near=[620+30,450-80,5],dir=[near[0]-ref.eye[0],near[1]-ref.eye[1],near[2]-ref.eye[2]];
  const a=projectToScreen(m,view,near[0],near[1],near[2],s)!,ax=a.x,ay=a.y,ad=a.depth;
  const far=projectToScreen(m,view,ref.eye[0]+dir[0]*1.5,ref.eye[1]+dir[1]*1.5,ref.eye[2]+dir[2]*1.5,s)!;
  expect(far.x).toBeCloseTo(ax,6);expect(far.y).toBeCloseTo(ay,6);expect(far.depth).toBeGreaterThan(ad);
  expect(ad).toBeCloseTo(ref.toCamera(near[0],near[1],near[2])[2],8);
 });
 it('NDC depth is -1 at the near plane and +1 at the far plane, and increases with distance',()=>{
  const c={x:620,y:450,distance:900,yaw:.3,pitch:1},view={width:800,height:600},ref=referenceCamera(c,view),m=viewProjection(c,view,new Float64Array(16)),o=point();
  const at=(d:number)=>{const [fx,fy,fz]=ref.forward;transformPoint(m,ref.eye[0]+fx*d,ref.eye[1]+fy*d,ref.eye[2]+fz*d,o);return o.z/o.w;};
  expect(at(NEAR)).toBeCloseTo(-1,9);expect(at(FAR)).toBeCloseTo(1,9);expect(at(100)).toBeLessThan(at(200));expect(at(200)).toBeLessThan(at(2000));
  // Depth precision at the farthest ground: a 24-bit buffer resolves z^2 / (NEAR * 2^24), which must stay far below the fog sheet's 0.12.
  expect(3750*3750/(NEAR*2**24)).toBeLessThan(.03);
 });
 it('the vertical field of view is 35 degrees: a point on the top edge ray lands at NDC y = 1, one just outside does not',()=>{
  const c={x:620,y:450,distance:900,yaw:0,pitch:1},view={width:800,height:600},ref=referenceCamera(c,view),m=viewProjection(c,view,new Float64Array(16)),o=point();
  const edge=(k:number)=>{const d=500,h=d*Math.tan(FOV_Y/2)*k,[ux,uy,uz]=ref.up,[fx,fy,fz]=ref.forward;
   transformPoint(m,ref.eye[0]+fx*d+ux*h,ref.eye[1]+fy*d+uy*h,ref.eye[2]+fz*d+uz*h,o);return o.y/o.w;};
  expect(edge(1)).toBeCloseTo(1,9);expect(edge(1.1)).toBeGreaterThan(1);expect(FOV_Y).toBeCloseTo(35*Math.PI/180,12);
 });
 it('is column-major as WebGL expects and writes into the supplied array',()=>{
  const out=new Float32Array(16),c={x:620,y:450,distance:900,yaw:0,pitch:1},m=viewProjection(c,{width:800,height:600},out);
  expect(m).toBe(out);
  // At yaw 0 world +x is screen right: column 0 has x only in clip.x, and the w row is the forward axis, not 0,0,0,1.
  expect(m[1]).toBeCloseTo(0,6);expect(m[0]).toBeGreaterThan(0);expect(m[3]).toBeCloseTo(0,6);expect(m[7]).not.toBe(0);expect(m[15]).not.toBe(1);
 });
 it('the Float32 matrix uploaded to the GPU projects within 0.05 px of the double-precision one',()=>{
  const r=seeded(7),m64=new Float64Array(16),m32=new Float32Array(16),a:ScreenPoint={x:0,y:0,depth:0},b:ScreenPoint={x:0,y:0,depth:0};let worst=0,n=0;
  for(let i=0;i<500;i++){
   const c=randomCamera(r),view={width:640+r()*1280,height:480+r()*600},x=r()*1240,y=r()*900,z=r()*40;
   const p=projectToScreen(viewProjection(c,view,m64),view,x,y,z,a),q=projectToScreen(viewProjection(c,view,m32),view,x,y,z,b);
   if(!p||!q)continue;n++;worst=Math.max(worst,Math.hypot(p.x-q.x,p.y-q.y));
  }
  expect(n).toBeGreaterThan(200);expect(worst).toBeLessThan(.05);
 });
});

describe('projectToScreen',()=>{
 const c={x:620,y:450,distance:900,yaw:.4,pitch:1},view={width:1000,height:800},ref=referenceCamera(c,view),m=viewProjection(c,view,new Float64Array(16)),s:ScreenPoint={x:0,y:0,depth:0};
 it('agrees with the independent camera, in pixels from the view centre with y down',()=>{
  for(const [x,y,z] of [[620,450,0],[300,200,12],[900,700,-8]]){const p=projectToScreen(m,view,x,y,z,s)!,q=ref.pixel(x,y,z)!;expect(p.x).toBeCloseTo(q.x,6);expect(p.y).toBeCloseTo(q.y,6);expect(p.depth).toBeCloseTo(q.depth,6);}
  expect(projectToScreen(m,view,620,450,0,s)!.x).toBeCloseTo(0,6);
 });
 it('returns null behind the camera, inside the near plane and beyond the far plane, and never NaN',()=>{
  const [fx,fy,fz]=ref.forward,along=(d:number)=>projectToScreen(m,view,ref.eye[0]+fx*d,ref.eye[1]+fy*d,ref.eye[2]+fz*d,s);
  expect(along(-300)).toBeNull();expect(along(-1)).toBeNull();expect(along(0)).toBeNull();expect(along(NEAR-1)).toBeNull();
  expect(along(NEAR+1)).not.toBeNull();expect(along(FAR-1)).not.toBeNull();expect(along(FAR+1)).toBeNull();
  const behind=projectToScreen(m,view,ref.eye[0]-fx*500,ref.eye[1]-fy*500,ref.eye[2]-fz*500,s);expect(behind).toBeNull();
 });
 it('the pixels-per-unit scale equals what the projection gives for a unit step at that distance',()=>{
  const [fx,fy,fz]=ref.forward,[ux,uy,uz]=ref.up,d=700,e=ref.eye;
  const a=projectToScreen(m,view,e[0]+fx*d,e[1]+fy*d,e[2]+fz*d,{x:0,y:0,depth:0})!,b=projectToScreen(m,view,e[0]+fx*d+ux,e[1]+fy*d+uy,e[2]+fz*d+uz,{x:0,y:0,depth:0})!;
  expect(a.y-b.y).toBeCloseTo(pixelsPerUnit(d,view),6);
 });
});

describe('screenProjection',()=>{
 it('maps centred pixels (y down) to clip space',()=>{
  const m=screenProjection({width:800,height:600},new Float32Array(16)),o=point();
  transformPoint(m,400,300,0,o);expect(o.x).toBeCloseTo(1,6);expect(o.y).toBeCloseTo(-1,6);expect(o.w).toBe(1);transformPoint(m,-400,-300,0,o);expect(o.x).toBeCloseTo(-1,6);expect(o.y).toBeCloseTo(1,6);transformPoint(m,0,0,0,o);expect([o.x,o.y]).toEqual([0,0]);
 });
});

describe('frustum planes',()=>{
 const c={x:620,y:450,distance:900,yaw:.6,pitch:1.1},view={width:1000,height:800},ref=referenceCamera(c,view),planes=frustumPlanes(viewProjection(c,view,new Float64Array(16)),new Float64Array(24));
 const th=Math.tan(FOV_Y/2),tw=th*view.width/view.height;
 /** A world point from camera-space (x right, y up, z ahead). */
 const at=(x:number,y:number,z:number):[number,number,number]=>[0,1,2].map(i=>ref.eye[i]+ref.right[i]*x+ref.up[i]*y+ref.forward[i]*z) as [number,number,number];
 const R=20,z=1000;
 // For each plane: a sphere well inside, one straddling it (centre on the plane), one fully outside.
 const cases:{plane:string;inside:[number,number,number];straddle:[number,number,number];outside:[number,number,number]}[]=[
  {plane:'left',inside:at(0,0,z),straddle:at(-tw*z,0,z),outside:at(-tw*z-3*R,0,z)},
  {plane:'right',inside:at(0,0,z),straddle:at(tw*z,0,z),outside:at(tw*z+3*R,0,z)},
  {plane:'bottom',inside:at(0,0,z),straddle:at(0,-th*z,z),outside:at(0,-th*z-3*R,z)},
  {plane:'top',inside:at(0,0,z),straddle:at(0,th*z,z),outside:at(0,th*z+3*R,z)},
  {plane:'near',inside:at(0,0,NEAR+3*R),straddle:at(0,0,NEAR),outside:at(0,0,NEAR-3*R)},
  {plane:'far',inside:at(0,0,FAR-3*R),straddle:at(0,0,FAR),outside:at(0,0,FAR+3*R)},
 ];
 it.each(cases)('$plane plane: inside is kept, straddling is kept, outside is culled',({inside,straddle,outside})=>{
  expect(sphereInFrustum(planes,inside[0],inside[1],inside[2],R)).toBe(true);
  expect(sphereInFrustum(planes,straddle[0],straddle[1],straddle[2],R)).toBe(true);
  expect(sphereInFrustum(planes,outside[0],outside[1],outside[2],R)).toBe(false);
 });
 it('a sphere behind the camera is culled, and the six planes are unit length',()=>{
  const p=at(0,0,-500);expect(sphereInFrustum(planes,p[0],p[1],p[2],R)).toBe(false);
  for(let i=0;i<24;i+=4)expect(Math.hypot(planes[i],planes[i+1],planes[i+2])).toBeCloseTo(1,12);
 });
 it('agrees with the independent per-plane distance test on 2000 random spheres',()=>{
  const r=seeded(99);let kept=0;
  for(let i=0;i<2000;i++){const x=r()*2000-100,y=r()*1600-100,zz=r()*70-20,radius=r()*80;const got=sphereInFrustum(planes,x,y,zz,radius);expect(got).toBe(ref.sees(x,y,zz,radius));if(got)kept++;}
  expect(kept).toBeGreaterThan(150);expect(kept).toBeLessThan(1800);
 });
});

describe('detailScale (WP-047-R1, mutant M81: the near clamp removed)',()=>{
 const view={width:1280,height:1024},c:ProjectionCamera={x:620,y:450,distance:200,yaw:0,pitch:35*Math.PI/180};
 it('is the scale at the distance along the view axis, never closer than the near plane: a point inside the near plane, or behind the camera, gets the scale of NEAR',()=>{
  const m=viewProjection(c,view,new Float64Array(16)),ref=referenceCamera(c,view),f=ref.forward,eye=ref.eye;
  const at=(depth:number)=>detailScale(m,view,eye[0]+f[0]*depth,eye[1]+f[1]*depth,eye[2]+f[2]*depth);
  expect(at(500)).toBeCloseTo(pixelsPerUnit(500,view),9);expect(at(2000)).toBeCloseTo(pixelsPerUnit(2000,view),9);expect(at(40)).toBeCloseTo(pixelsPerUnit(NEAR,view),9);
  for(const depth of [39,10,1,0,-50,-3000]){expect(at(depth),`depth ${depth}`).toBeCloseTo(pixelsPerUnit(NEAR,view),9);expect(Number.isFinite(at(depth))).toBe(true);}
  expect(at(10)).toBeLessThan(at(500)*20);
 });
});
