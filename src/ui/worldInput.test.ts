import {describe,it,expect} from 'vitest';
import {footprintOutline,groundAt,groundToCanvas,lineSites,marqueeContains,marqueePoint,orbitKeys,panKeys,HOME_KEY,PAN_STEP,ROTATE_STEP,TILT_STEP} from './worldInput';
import {newGroundPoint,surfaceHeight,worldToScreen,type Camera} from '../render/Camera';
import {anchorHeight} from '../render/plan';
import {drawnParts} from '../render/MeshLOD';
import {transformPart} from '../render/EquipmentMeshes';
import {viewProjection} from '../render/math';
import {MIN_DISTANCE,MIN_PITCH} from '../render/cameraLimits';
import {GameEngine,catalog,type Actor,type Kind} from '../game/engine';
import {controls} from './Menu';
import {defaultCamera,orbitCamera,panCamera} from '../render/Camera';
import {referenceCamera} from '../render/legacyFrame';

const view={width:1100,height:800};
/** Three poses over the sloped ridge side of the map (hand-picked yaws, pitches and distances). */
const POSES:Camera[]=[
 {x:640,y:420,distance:700,yaw:0,pitch:55*Math.PI/180},
 {x:600,y:380,distance:350,yaw:1.3,pitch:35*Math.PI/180},
 {x:680,y:450,distance:1500,yaw:-2.2,pitch:78*Math.PI/180},
];
const seeded=(seed:number)=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};

describe('click, move order and placement position: canvas pixel to ground',()=>{
 for(const [i,c] of POSES.entries())it(`pose ${i}: lands on the terrain under the pixel and round-trips within 0.5 px`,()=>{
  let n=0;
  for(const [x,y] of [[640,420],[600,380],[700,470],[560,330],[760,400]]){
   const p={x:0,y:0},cv=groundToCanvas(x,y,c,view,p)!;expect(cv).not.toBeNull();
   const g=groundAt({x:cv.x,y:cv.y},c,view,newGroundPoint())!;expect(g).not.toBeNull();
   expect(Math.hypot(g.x-x,g.y-y)).toBeLessThan(.5);expect(Math.abs(g.z-surfaceHeight(g.x,g.y))).toBeLessThan(1e-3);
   const back=groundToCanvas(g.x,g.y,c,view,{x:0,y:0})!;expect(Math.hypot(back.x-cv.x,back.y-cv.y)).toBeLessThan(.5);n++;
  }
  expect(n).toBe(5);
  // The canvas centre is the target's ground, and canvas corners are left, right, up, down as on screen.
  const centre=groundAt({x:view.width/2,y:view.height/2},c,view,newGroundPoint())!;// (The target sits on the z = 0 plane, the ground up to ~25 units above it: the terrain under the centre pixel is off by that over tan(pitch).)
  expect(Math.hypot(centre.x-c.x,centre.y-c.y)).toBeLessThan(45);
 });
 it('canvas-local pixels, not centred ones: the top-left corner is not the view centre',()=>{
  const c=POSES[0],a=groundAt({x:0,y:0},c,view,newGroundPoint())!,b=groundAt({x:view.width/2,y:view.height/2},c,view,newGroundPoint())!;
  expect(Math.hypot(a.x-b.x,a.y-b.y)).toBeGreaterThan(100);
 });
});

const world=new GameEngine();
/** A real unit standing at (x, y), as the marquee sees it. */
const unit=(x:number,y:number,kind:Kind='mainTank',angle=0)=>{const a=world.spawn(kind,'blue',x,y);a.angle=angle;return a;};
/** The point the marquee tests a unit at, in this view. */
const markOf=(u:Actor,c:Camera)=>marqueePoint(u,viewProjection(c,view,new Float64Array(16)),view,{x:0,y:0,z:0});
/** The canvas pixel of the point the marquee tests a unit at. */
const anchorPixel=(u:Actor,c:Camera)=>{const p=markOf(u,c),s=worldToScreen(p.x,p.y,p.z,c,view,{x:0,y:0,depth:0})!;return {x:s.x+view.width/2,y:s.y+view.height/2};};

describe('marquee corners',()=>{
 for(const [i,c] of POSES.entries())it(`pose ${i}: selects a unit whose anchor is inside the rectangle and not one outside`,()=>{
  const inside=anchorPixel(unit(640,420),c),rect=marqueeContains({x:inside.x-20,y:inside.y-20},{x:inside.x+20,y:inside.y+20},c,view);
  expect(rect(unit(640,420))).toBe(true);
  // Dragging in the other direction gives the same rectangle.
  expect(marqueeContains({x:inside.x+20,y:inside.y+20},{x:inside.x-20,y:inside.y-20},c,view)(unit(640,420))).toBe(true);
  const far=anchorPixel(unit(900,420),c);if(Math.abs(far.x-inside.x)>40)expect(rect(unit(900,420))).toBe(false);
 });
 for(const [i,c] of POSES.entries())it(`pose ${i}: a marquee over the whole canvas, or past it, selects exactly the units whose anchors are inside the frustum`,()=>{
  const ref=referenceCamera(c,view),r=seeded(31+i),all=marqueeContains({x:0,y:0},{x:view.width,y:view.height},c,view),past=marqueeContains({x:-5000,y:-5000},{x:9000,y:9000},c,view);
  let inFrustum=0,outFrustum=0;
  for(let k=0;k<1500;k++){
   // Positions all round the camera, including far behind it.
   const spread=Math.max(1200,c.distance*3),u=unit(c.x+(r()-.5)*spread,c.y+(r()-.5)*spread,k%2?'fighter':'mainTank'),mp=markOf(u,c),s=ref.pixel(mp.x,mp.y,mp.z),expected=s!==null&&Math.abs(s.x)<=view.width/2&&Math.abs(s.y)<=view.height/2;
   if(Math.abs((s?.x??1e9)-view.width/2)<.01||Math.abs((s?.y??1e9)-view.height/2)<.01)continue;
   expect(all(u)).toBe(expected);expect(past(u)).toBe(expected);
   if(expected)inFrustum++;else outFrustum++;
  }
  expect(inFrustum).toBeGreaterThan(20);expect(outFrustum).toBeGreaterThan(200);
 });
});

/** A flat-looking camera (looking north) whose eye is level with the unit's marquee height and `ahead` units south of it: the unit
 * is `ahead` units in front of the eye (behind it when negative), so a unit behind the eye or just in front of it projects inside the canvas. */
const levelEye=(u:Actor,ahead:number,pitch=.1):Camera=>{const p=markOf(u,CLOSE),h=p.z;expect(h).toBeGreaterThan(1);const d=h/Math.sin(pitch);return {x:p.x,y:p.y+ahead-Math.cos(pitch)*d,distance:d,yaw:0,pitch};};
/** The unprojected pixel of a unit's marquee point, with no near, far or behind test: the divide by w alone, and w itself. */
const rawPixel=(c:Camera,u:Actor)=>{
 const m=viewProjection(c,view,new Float64Array(16)),p=marqueePoint(u,m,view,{x:0,y:0,z:0}),w=m[3]*p.x+m[7]*p.y+m[11]*p.z+m[15];
 return {w,x:(m[0]*p.x+m[4]*p.y+m[8]*p.z+m[12])/w*view.width/2,y:-(m[1]*p.x+m[5]*p.y+m[9]*p.z+m[13])/w*view.height/2};
};
const wholeCanvas=(c:Camera)=>marqueeContains({x:0,y:0},{x:view.width,y:view.height},c,view);
describe('marquee: what the frustum culls',()=>{
 // Inside the camera limits (pitch from 35 degrees, a 35 degree field of view, eye at least 115 up) a point behind the eye, or in
 // front of it but nearer than the near plane, never lands inside the canvas, so these poses are outside them on purpose: the
 // function must not rely on the limits. A camera tilted by 0.1 radian looks nearly level, with the eye level with the unit.
 it('never selects a unit behind the camera even though its mirrored pixel is inside the rectangle',()=>{
  for(const kind of ['fighter','mainTank'] as const){
   const u=unit(640,420,kind),c=levelEye(u,-200),p=rawPixel(c,u);
   // Behind the eye (w < 0), yet the divide by a negative w lands the pixel inside the canvas: only the null test rejects it.
   expect(p.w).toBeLessThan(0);expect(Math.abs(p.x)).toBeLessThan(view.width/2);expect(Math.abs(p.y)).toBeLessThan(view.height/2);
   expect(wholeCanvas(c)(u)).toBe(false);
  }
 });
 it('never selects a unit in front of the camera but nearer than the near plane, and does select it from beyond that distance',()=>{
  for(const kind of ['fighter','mainTank'] as const){
   const u=unit(640,420,kind),near=levelEye(u,20),far=levelEye(u,200),p=rawPixel(near,u);
   expect(p.w).toBeGreaterThan(0);expect(p.w).toBeLessThan(40);expect(Math.abs(p.x)).toBeLessThan(view.width/2);expect(Math.abs(p.y)).toBeLessThan(view.height/2);
   expect(wholeCanvas(near)(u)).toBe(false);expect(wholeCanvas(far)(u)).toBe(true);
  }
 });
 it('never selects a unit beyond the far plane even when its pixel is inside the canvas',()=>{
  const u=unit(640,420-5200,'fighter'),c=levelEye(u,5100),p=rawPixel(c,u);
  expect(p.w).toBeGreaterThan(5000);expect(Math.abs(p.x)).toBeLessThan(view.width/2);expect(Math.abs(p.y)).toBeLessThan(view.height/2);
  expect(wholeCanvas(levelEye(u,4700))(u)).toBe(true);expect(wholeCanvas(c)(u)).toBe(false);
 });
});

/** The canvas-pixel bounds of everything drawn for an actor: every vertex of every part, through the matrix the shaders use. */
function pictureBounds(a:Actor,c:Camera){
 const box={x0:Infinity,y0:Infinity,x1:-Infinity,y1:-Infinity},m=viewProjection(c,view,new Float64Array(16)),cos=Math.cos(a.angle),sin=Math.sin(a.angle),base=surfaceHeight(a.x,a.y),out={x:0,y:0,depth:0};
 for(const {part} of drawnParts(a,0,m,view,base))for(const f of part.faces)for(const v of [f.a,f.b,f.c]){
  const l=transformPart(part,v),s=worldToScreen(a.x+l[0]*cos-l[1]*sin,a.y+l[0]*sin+l[1]*cos,base+l[2],c,view,out)!;
  box.x0=Math.min(box.x0,s.x+view.width/2);box.x1=Math.max(box.x1,s.x+view.width/2);box.y0=Math.min(box.y0,s.y+view.height/2);box.y1=Math.max(box.y1,s.y+view.height/2);
 }
 return box;
}
const CLOSE:Camera={x:620,y:450,distance:MIN_DISTANCE,yaw:0,pitch:MIN_PITCH};
const OPENING:Camera={x:620,y:450,distance:1200,yaw:0,pitch:55*Math.PI/180};

const BOX_POSES:[string,Camera][]=[
 ['the default pose',OPENING],['distance 200, pitch 35 degrees',CLOSE],['distance 2000, pitch 35 degrees',{x:620,y:450,distance:2000,yaw:0,pitch:MIN_PITCH}],
 ['distance 600, yaw 1.1, pitch 1.2',{x:620,y:450,distance:600,yaw:1.1,pitch:1.2}],['distance 900, yaw -2, pitch 0.9',{x:620,y:450,distance:900,yaw:-2,pitch:.9}],
];
const MOBILE=(Object.keys(catalog) as Kind[]).filter(k=>catalog[k].speed>0);

describe('box select selects what is drawn, at every heading (WP-047-R2)',()=>{
 it('covers every mobile kind: ground, naval and air',()=>{
  expect(MOBILE.length).toBeGreaterThanOrEqual(30);
  for(const domain of ['infantry','vehicle','naval','aircraft'])expect(MOBILE.some(k=>catalog[k].domain===domain),domain).toBe(true);
 });
 for(const [name,c] of BOX_POSES)it(`${name}: a box drawn exactly around the picture of every mobile kind, at 24 headings, selects it`,()=>{
  const e=new GameEngine();let n=0,offCanvas=0;
  for(const kind of MOBILE){
   const a=e.spawn(kind,'blue',620,450);
   for(let h=0;h<24;h++){
    a.angle=h*Math.PI/12;
    const b=pictureBounds(a,c);
    // A picture that runs off the canvas is cut by it, and the point may lie in the part cut away: that would not be a case (none today).
    if(b.x0<0||b.y0<0||b.x1>view.width||b.y1>view.height){offCanvas++;continue;}
    n++;expect(marqueeContains({x:b.x0,y:b.y0},{x:b.x1,y:b.y1},c,view)(a),`${kind} heading ${h*15}`).toBe(true);
    // Drawn from the other corner it is the same box.
    if(h%6===0)expect(marqueeContains({x:b.x1,y:b.y1},{x:b.x0,y:b.y0},c,view)(a),`${kind} heading ${h*15} reversed`).toBe(true);
   }
  }
  // No exception today: every picture fits the canvas at all five poses.
  expect(offCanvas).toBe(0);expect(n).toBe(MOBILE.length*24);
 });
 it('the marquee point is a mean of drawn vertices: it lies inside the drawn parts\' box in every axis, whatever the level of detail',()=>{
  const e=new GameEngine();
  for(const c of [CLOSE,BOX_POSES[2][1]])for(const kind of ['rifle','fighter','mainTank','carrier'] as const){
   const a=e.spawn(kind,'blue',620,450);a.angle=.9;
   const m=viewProjection(c,view,new Float64Array(16)),p=markOf(a,c),cos=Math.cos(a.angle),sin=Math.sin(a.angle);let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,z0=Infinity,z1=-Infinity;
   for(const {part} of drawnParts(a,0,m,view,surfaceHeight(620,450)))for(const f of part.faces)for(const v of [f.a,f.b,f.c]){const l=transformPart(part,v),x=620+l[0]*cos-l[1]*sin,y=450+l[0]*sin+l[1]*cos,z=surfaceHeight(620,450)+l[2];x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);z0=Math.min(z0,z);z1=Math.max(z1,z);}
   expect(p.x).toBeGreaterThanOrEqual(x0);expect(p.x).toBeLessThanOrEqual(x1);expect(p.y).toBeGreaterThanOrEqual(y0);expect(p.y).toBeLessThanOrEqual(y1);expect(p.z).toBeGreaterThanOrEqual(z0);expect(p.z).toBeLessThanOrEqual(z1);
  }
 });
 for(const [name,c,kinds] of [['the default pose',OPENING,['fighter','helicopter']],['distance 200, pitch 35 degrees',CLOSE,['fighter','helicopter','transport']]] as const)
 for(const kind of kinds)it(`${name}: a box around only the ground point below a ${kind}, with its picture outside the box, does not select it`,()=>{
  const e=new GameEngine(),a=e.spawn(kind,'blue',620,450);a.angle=.7;
  const b=pictureBounds(a,c),g=worldToScreen(a.x,a.y,surfaceHeight(a.x,a.y),c,view,{x:0,y:0,depth:0})!,gx=g.x+view.width/2,gy=g.y+view.height/2;
  const box={x0:gx-3,y0:gy-3,x1:gx+3,y1:gy+3};
  expect(box.y0>b.y1||box.y1<b.y0||box.x0>b.x1||box.x1<b.x0).toBe(true);
  e.selectInArea(marqueeContains({x:box.x0,y:box.y0},{x:box.x1,y:box.y1},c,view));
  expect(a.selected).toBe(false);
  // And the engine selects it from its picture.
  e.selectInArea(marqueeContains({x:b.x0,y:b.y0},{x:b.x1,y:b.y1},c,view));expect(a.selected).toBe(true);
 });
 it('the health bar anchors keep their heights: aircraft above structures above everything else',()=>{
  const e=new GameEngine(),h=(k:Kind)=>anchorHeight(e.spawn(k,'blue',620,450))-surfaceHeight(620,450);
  expect([h('fighter'),h('command'),h('mainTank'),h('rifle')].map(v=>Math.round(v*1e6)/1e6)).toEqual([36,32,12,12]);
 });
});

describe('placement footprint outline',()=>{
 for(const [i,c] of POSES.entries())it(`pose ${i}: is a ground circle of the footprint radius seen in perspective, following the slope`,()=>{
  const out=new Float64Array(48),x=640,y=420,R=28;
  expect(footprintOutline(x,y,R,24,c,view,out)).toBe(true);
  for(let k=0;k<24;k++){
   const g=groundAt({x:out[k*2],y:out[k*2+1]},c,view,newGroundPoint())!;
   expect(Math.abs(Math.hypot(g.x-x,g.y-y)-R)).toBeLessThan(.6);
  }
  // At a flat-looking pitch the outline is an ellipse, wider than tall; from above it is nearly round.
  let w=0,h=0;for(let k=0;k<24;k++)for(let j=0;j<24;j++){w=Math.max(w,Math.abs(out[k*2]-out[j*2]));h=Math.max(h,Math.abs(out[k*2+1]-out[j*2+1]));}
  expect(w).toBeGreaterThan(5);expect(h).toBeGreaterThan(3);
 });
 for(const [i,c] of POSES.entries())it(`pose ${i}: the outline goes all the way round: 24 distinct bearings, 15 degrees apart`,()=>{
  const out=new Float64Array(48),x=640,y=420;expect(footprintOutline(x,y,28,24,c,view,out)).toBe(true);
  const bearings=Array.from({length:24},(_,k)=>{const g=groundAt({x:out[k*2],y:out[k*2+1]},c,view,newGroundPoint())!;return Math.atan2(g.y-y,g.x-x);}).sort((a,b)=>a-b);
  for(let k=0;k<24;k++){const gap=(k<23?bearings[k+1]:bearings[0]+2*Math.PI)-bearings[k];expect(Math.abs(gap-Math.PI/12)).toBeLessThan(.02);}
 });
 it('reports false when any point is behind the camera',()=>{
  const c:Camera={x:640,y:420,distance:300,yaw:0,pitch:35*Math.PI/180},ref=referenceCamera(c,view);
  expect(footprintOutline(ref.eye[0],ref.eye[1]+60,28,24,c,view,new Float64Array(48))).toBe(false);
 });
});

describe('line laying',()=>{
 for(const [i,c] of POSES.entries())it(`pose ${i}: sites run from the ground under the start pixel to the ground under the end pixel at the spacing`,()=>{
  const a=groundToCanvas(600,400,c,view,{x:0,y:0})!,b=groundToCanvas(760,440,c,view,{x:0,y:0})!,sites=lineSites({x:a.x,y:a.y},{x:b.x,y:b.y},20,c,view),start=groundAt(a,c,view,newGroundPoint())!,end=groundAt(b,c,view,newGroundPoint())!;
  expect(sites.length).toBe(Math.floor(Math.hypot(end.x-start.x,end.y-start.y)/20)+1);expect(sites.length).toBeGreaterThan(4);
  expect(Math.hypot(sites[0].x-600,sites[0].y-400)).toBeLessThan(.5);
  for(let k=1;k<sites.length;k++)expect(Math.hypot(sites[k].x-sites[k-1].x,sites[k].y-sites[k-1].y)).toBeCloseTo(20,6);
  const last=sites[sites.length-1];expect(Math.hypot(last.x-end.x,last.y-end.y)).toBeLessThan(20);
 });
});

describe('the in-game help lists the camera controls World.tsx handles',()=>{
 // The key column, one entry per key: 'Q / E' lists q and e, 'Middle drag · arrow keys' lists arrowkeys.
 const names=controls.flatMap(([k])=>k.split(/[/·]/).map(x=>x.trim().toLowerCase().replace(/\s+/g,'')));
 it('every key in the camera key tables, and Home, appears in the controls table',()=>{
  expect(Object.keys(orbitKeys).length+Object.keys(panKeys).length).toBe(8);
  for(const key of Object.keys(orbitKeys))expect(names,key).toContain(key.toLowerCase());
  expect(names).toContain('arrowkeys');for(const key of Object.keys(panKeys))expect(key.startsWith('Arrow')).toBe(true);
  expect(names).toContain(HOME_KEY.toLowerCase());
 });
 it('lists the mouse camera controls too: wheel zoom toward the cursor, middle drag pan, Shift + middle drag orbit',()=>{
  const row=(k:string)=>controls.find(([name])=>name.toLowerCase().replace(/\s+/g,'')===k.toLowerCase().replace(/\s+/g,''));
  expect(row('Mouse wheel')![1]).toMatch(/zoom toward the cursor/i);
  expect(controls.find(([k])=>/middle drag/i.test(k)&&!/shift/i.test(k))![1]).toMatch(/pan/i);
  expect(row('Shift + middle drag')![1]).toMatch(/orbit/i);
 });
});

describe('what each camera key does (WP-047-R2)',()=>{
 const deg=(r:number)=>r*180/Math.PI;
 it('the steps are 15 degrees of turn, 5 degrees of tilt and 120 pixels of pan',()=>{
  expect(deg(ROTATE_STEP)).toBeCloseTo(15,9);expect(deg(TILT_STEP)).toBeCloseTo(5,9);expect(PAN_STEP).toBe(120);
  expect(orbitKeys.q).toEqual([-ROTATE_STEP,0]);expect(orbitKeys.e).toEqual([ROTATE_STEP,0]);
  expect(orbitKeys.PageUp).toEqual([0,-TILT_STEP]);expect(orbitKeys.PageDown).toEqual([0,TILT_STEP]);
 });
 it('Page Up looks flatter by one tilt step and Page Down looks from higher above by one, as the help says',()=>{
  const c=defaultCamera(),p0=c.pitch;orbitCamera(c,...orbitKeys.PageUp as [number,number]);expect(deg(c.pitch-p0)).toBeCloseTo(-5,9);
  orbitCamera(c,...orbitKeys.PageDown as [number,number]);orbitCamera(c,...orbitKeys.PageDown as [number,number]);expect(deg(c.pitch-p0)).toBeCloseTo(5,9);
 });
 it('Q swings what is ahead to the left of the screen and E to the right, by 15 degrees, leaving pitch alone',()=>{
  const ahead=(c:Camera)=>{const g=groundAt({x:view.width/2,y:view.height/2-200},{...c},view,newGroundPoint())!;return worldToScreen(g.x,g.y,g.z,c,view,{x:0,y:0,depth:0})!.x;};
  const base=defaultCamera(),ahead0=ahead(base);
  const q={...base};orbitCamera(q,...orbitKeys.q as [number,number]);const e={...base};orbitCamera(e,...orbitKeys.e as [number,number]);
  // The same ground point, seen from the turned camera: after Q it has moved left of where it was, after E right.
  const g=groundAt({x:view.width/2,y:view.height/2-200},base,view,newGroundPoint())!,px=(c:Camera)=>worldToScreen(g.x,g.y,g.z,c,view,{x:0,y:0,depth:0})!.x;
  expect(px(q)).toBeLessThan(ahead0-30);expect(px(e)).toBeGreaterThan(ahead0+30);expect(deg(q.yaw)).toBeCloseTo(-15,9);expect(deg(e.yaw)).toBeCloseTo(15,9);expect(q.pitch).toBe(base.pitch);
 });
 it('each arrow key moves the target toward its side of the screen: up is away from the viewer, left is to the left',()=>{
  for(const [key,sx,sy] of [['ArrowUp',0,-1],['ArrowDown',0,1],['ArrowLeft',-1,0],['ArrowRight',1,0]] as const)for(const yaw of [0,1.1,-2.4]){
   const c={...defaultCamera(),yaw},before=worldToScreen(c.x,c.y,0,c,view,{x:0,y:0,depth:0})!,t={...c},step=panKeys[key];
   panCamera(t,step[0]*PAN_STEP,step[1]*PAN_STEP,view);
   // Where the old camera sees the new target: the key's side of the screen, about the step away.
   const s=worldToScreen(t.x,t.y,surfaceHeight(t.x,t.y),c,view,{x:0,y:0,depth:0})!;
   const dx=s.x-before.x,dy=s.y-before.y,along=dx*sx+dy*sy,across=Math.abs(dx*sy-dy*sx);
   expect(along,`${key} yaw ${yaw}`).toBeGreaterThan(PAN_STEP*.8);expect(along).toBeLessThan(PAN_STEP*1.2);expect(across).toBeLessThan(PAN_STEP*.2);
  }
 });
});
