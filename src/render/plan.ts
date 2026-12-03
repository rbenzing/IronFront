/**
 * The frame plan (ADR-0023): a pure function from the presented scene and camera to the draw batches of every pass plus the
 * counters budgets are checked against. No DOM, no WebGL, no clock. `src/render/gl.ts` is the only code that executes a plan.
 *
 * Reuse: `planFrame` writes into a caller-owned `FramePlan`. Instance data, vertex data, batch records, the sun, the light
 * matrix, the view-projection matrix and the pass records live in that object and are reused from frame to frame (the two
 * typed arrays only grow). Equal inputs give equal outputs whatever the plan held before.
 *
 * Per-frame allocations that REMAIN (small, short-lived, none of them instance or vertex data): `visibleParts` and
 * `equipmentParts` (an array and part objects per actor; picking shares them), `weatherAt`'s result and the temporaries inside
 * `shadowMatrix`. The camera work (matrix, frustum planes, projection of overlay anchors, rain rays) allocates nothing.
 */
import {catalog,type Actor,type OreField} from '../game/engine';
import {projectileHeight,type Projectile} from '../game/combat';
import {footprint} from '../game/geometry';
import {IRON_VALLEY,terrainAt} from '../game/terrain';
import {fogGrid,type WorldBounds} from '../game/world';
import {battlefieldSun,type Sun} from './Lighting';
import {vegetation,weatherAt} from './Environment';
import {shadowMatrix} from './Shadow';
import {actorRadius,drawnParts} from './MeshLOD';
import type {Face} from './EquipmentMeshes';
import {TERRAIN_CELL,newRay,screenRay,surfaceHeight} from './Camera';
import {cameraBasis,frustumPlanes,newBasis,projectToScreen,screenProjection,sphereInFrustum,viewProjection,type ProjectionCamera,type ProjectionView,type ScreenPoint} from './math';

/** Floats per vertex (position, colour) and per instance (x, y, z, yaw, pitch). */
/** World height of a unit's overlay anchor, the point its health bar hangs from: above the ground by about the height of its
 * picture. The only place these offsets are written. (The box select does not use it: it tests a point inside the drawn picture.) */
export const anchorHeight=(a:Pick<Actor,'kind'|'x'|'y'>)=>{const domain=catalog[a.kind].domain;return surfaceHeight(a.x,a.y)+(domain==='aircraft'?36:domain==='structure'?32:12);};

export const VERTEX_FLOATS=6,INSTANCE_FLOATS=5;

/** What a draw call count, a triangle count and an instance count are, summed over passes. */
/** Counters over EVERY pass the GL layer executes. `instances` counts instance records drawn summed over passes: a part drawn
 * in both the shadow and the colour pass counts twice (`FramePlan.instanceCount` is the per-pass number). */
export interface FrameStats {drawCalls:number;triangles:number;instances:number}
export type PassName='shadow'|'colour'|'particles'|'rain'|'overlay';
export interface PassStats extends FrameStats {readonly name:PassName}
/** A run of the dynamic vertex stream (`first` and `count` in vertices) and the opacity it is drawn with. */
export interface VertexRange {first:number;count:number;opacity:number}
/** One instanced draw: every instance of one mesh, whose instances are `count` consecutive records from `first`. */
export interface Batch {readonly faces:readonly Face[];readonly first:number;readonly count:number}
/** The plan's own bookkeeping for a batch; not part of what the GL layer or tests see. */
interface BatchRecord {faces:readonly Face[];first:number;count:number;index:number;cursor:number;frame:number}
export type ParticleKind='smoke'|'fire'|'flash'|'dust'|'debris';
/** The fields of a live particle the plan reads (structurally satisfied by the UI's `Particle`). */
export interface PlanParticle {kind:ParticleKind;x:number;y:number;z:number;age:number;life:number;size:number}
/** One move-order line to draw: a band from a world point to a world point at an opacity (0, 1]. The caller decides what lines exist
 * and how they fade; the plan only draws them. */
export interface MoveLine {fromX:number;fromY:number;toX:number;toY:number;opacity:number}
/** The most move-order lines drawn in a frame: each is its own draw call (its own opacity), so this bounds the cost at 32 of the
 * frame's 600 calls however many groups are showing (SELECT ALL after many single-unit orders). Later lines are not drawn. */
export const MAX_MOVE_LINES=32;
export interface PlanScene {
 actors:readonly Actor[];
 time:number;
 simulationTime:number;
 vision:readonly {x:number;y:number;radius:number}[];
 shots:readonly Projectile[];
 ore:readonly OreField[];
 explored?:(x:number,y:number)=>boolean;
 particles:readonly PlanParticle[];
 /** The player's move-order lines (one per group ordered together). Optional: none when absent. */
 moveLines?:readonly MoveLine[];
 /** The static ground vertices of the active map, as uploaded by the GL layer: the terrain counters read this array. */
 terrain:Float32Array;
 /** The active map's size and coast: the fog overlay covers it, and the shadow volume is centred on it. */
 world:WorldBounds;
 /** The fog sheet's corner heights for `world` (`buildFogHeights`), built once with the terrain so the overlay does no sampling per frame. */
 fogHeights:Float64Array;
}

/** Particle layers in draw order. */
export const PARTICLE_KINDS:readonly ParticleKind[]=['dust','smoke','debris','fire','flash'];
const PASS_NAMES:readonly PassName[]=['shadow','colour','particles','rain','overlay'];
const RAIN_OPACITY=.45;
const CELL=TERRAIN_CELL;

/** Is a point inside any vision circle. */
export function inVision(vision:readonly {x:number;y:number;radius:number}[],x:number,y:number):boolean {
 for(let i=0;i<vision.length;i++){const v=vision[i];if(Math.hypot(v.x-x,v.y-y)<v.radius)return true;}
 return false;
}

type C=readonly [number,number,number];
const terrainColors:Record<string,C>={grass:[.22,.32,.23],scrub:[.27,.34,.19],rock:[.43,.42,.36],mud:[.34,.27,.19],shore:[.52,.47,.31],water:[.12,.29,.37]};
/** The static ground and vegetation as interleaved position and colour vertices (built once; never changes). */
/** Rebuilt for each renderer: the map can change between games (`setTerrain`), so nothing here is cached. */
export function buildTerrainVertices(world:WorldBounds=IRON_VALLEY):Float32Array {
 const data:number[]=[];
 const tri=(a:C,b:C,c:C,col:C)=>{for(const v of [a,b,c])data.push(...v,...col);};
 const quad=(a:C,b:C,c:C,d:C,col:C)=>{tri(a,b,c,col);tri(a,c,d,col);};
 for(let y=0;y<world.height;y+=CELL)for(let x=0;x<world.width;x+=CELL){
  const c=terrainColors[terrainAt(x+10,y+10)],a:C=[x,y,surfaceHeight(x,y)],b:C=[x+CELL,y,surfaceHeight(x+CELL,y)],d:C=[x,y+CELL,surfaceHeight(x,y+CELL)],e:C=[x+CELL,y+CELL,surfaceHeight(x+CELL,y+CELL)];
  const k=1+Math.max(-.2,Math.min(.2,(a[2]-b[2])*.07));
  quad(a,b,e,d,[c[0]*k,c[1]*k,c[2]*k]);
 }
 for(const plant of vegetation(world)){
  const {x,y,height:h,radius:r}=plant,z=surfaceHeight(x,y);
  for(let i=0;i<6;i++){const a=i*Math.PI/3,b=(i+1)*Math.PI/3;tri([x+r*Math.cos(a),y+r*Math.sin(a),z],[x+r*Math.cos(b),y+r*Math.sin(b),z],[x,y,z+h],[.13,.25,.11]);}
 }
 return new Float32Array(data);
}
/** How far the fog sheet floats above the ground, so the two do not fight for depth. */
const FOG_LIFT=.12;
/** Ground height plus `FOG_LIFT` at every cell corner of `world`, row by row: (cols+1)*(rows+1) values. Built with the terrain, for the
 * same map, because sampling four corners of every unexplored cell each frame cost about 1 ms at Large. Throws when a side is not a
 * whole number of cells (`fogGrid`). */
export function buildFogHeights(world:WorldBounds):Float64Array {
 const {cols,rows}=fogGrid(world),heights=new Float64Array((cols+1)*(rows+1));
 for(let cy=0,i=0;cy<=rows;cy++)for(let cx=0;cx<=cols;cx++)heights[i++]=surfaceHeight(cx*CELL,cy*CELL)+FOG_LIFT;
 return heights;
}
/** The reusable result of `planFrame`: batches for every pass over shared instance and vertex storage, and the counters. */
export class FramePlan {
 /** The matrix the shaders use for the shadow and colour passes and for particles, rounded from `matrix`. */
 readonly viewProj=new Float32Array(16);
 /** The same view-projection in double precision: what the plan itself projects with. */
 readonly matrix=new Float64Array(16);
 /** The overlay pass's matrix: its vertices are centred screen pixels. */
 readonly overlayProj=new Float32Array(16);
 /** The frustum planes of `matrix` (see `frustumPlanes`). */
 readonly planes=new Float64Array(24);
 readonly lightMatrix=new Float32Array(16);
 readonly sun:Sun={direction:[0,0,1],ambient:0,intensity:0};
 /** Instance records (INSTANCE_FLOATS each), grouped by batch; the first `instanceCount` records are valid. */
 instances=new Float32Array(INSTANCE_FLOATS*256);
 instanceCount=0;
 private readonly records:BatchRecord[]=[];
 /** The batches of this frame in draw order: the first `batchCount` entries. */
 readonly batches:readonly Batch[]=this.records;
 batchCount=0;
 /** The dynamic vertex stream (VERTEX_FLOATS each): shadow casters, then the rest of the lit scene, then particles, rain, overlays. */
 vertices=new Float32Array(VERTEX_FLOATS*4096);
 vertexFloats=0;
 /** Vertices [0, casterVertices) are drawn in the shadow pass; [0, sceneVertices) in the colour pass. */
 casterVertices=0;
 sceneVertices=0;
 readonly particleRanges:VertexRange[]=PARTICLE_KINDS.map(()=>({first:0,count:0,opacity:0}));
 readonly rain:VertexRange={first:0,count:0,opacity:RAIN_OPACITY};
 readonly overlay:VertexRange={first:0,count:0,opacity:1};
 /** One range per move-order line, drawn after the overlay with blending at the line's own opacity: the first `lineCount` are valid. The pool only grows. */
 readonly lines:VertexRange[]=[];
 lineCount=0;
 terrainTriangles=0;
 readonly passes:PassStats[]=PASS_NAMES.map(name=>({name,drawCalls:0,triangles:0,instances:0}));
 /** Totals over every pass the GL layer executes. */
 readonly stats:FrameStats={drawCalls:0,triangles:0,instances:0};

 // --- planning internals -------------------------------------------------------------------------------------------
 private frame=0;
 private readonly byFaces=new Map<readonly Face[],BatchRecord>();
 private staging=new Float32Array(INSTANCE_FLOATS*256);
 private stagingBatch=new Int32Array(256);
 private readonly corners=new Float64Array(24);
 /** Scratch for projecting points, so no per-actor result object is made. */
 readonly anchor:ScreenPoint={x:0,y:0,depth:0};
 readonly next:ScreenPoint={x:0,y:0,depth:0};
 readonly basis=newBasis();
 readonly ray=newRay();
 private r=0;private g=0;private b=0;

 /** @internal */ begin():void {
  this.frame++;this.batchCount=0;this.instanceCount=0;this.vertexFloats=0;this.casterVertices=0;this.sceneVertices=0;
  for(const range of this.particleRanges)range.count=0;
  this.rain.count=0;this.overlay.count=0;this.lineCount=0;
 }
 /** @internal */ batchFor(faces:readonly Face[]):BatchRecord {
  let batch=this.byFaces.get(faces);
  if(!batch){batch={faces,first:0,count:0,index:0,cursor:0,frame:0};this.byFaces.set(faces,batch);}
  if(batch.frame!==this.frame){batch.frame=this.frame;batch.count=0;batch.index=this.batchCount;this.records[this.batchCount++]=batch;}
  return batch;
 }
 /** @internal Stages one instance; `finishInstances` orders the staged records by batch. */
 stage(batch:BatchRecord,x:number,y:number,z:number,angle:number,pitch:number):void {
  const n=this.instanceCount;
  if((n+1)*INSTANCE_FLOATS>this.staging.length){
   const grown=new Float32Array(this.staging.length*2);grown.set(this.staging);this.staging=grown;
   const owners=new Int32Array(this.stagingBatch.length*2);owners.set(this.stagingBatch);this.stagingBatch=owners;
  }
  const o=n*INSTANCE_FLOATS,s=this.staging;
  s[o]=x;s[o+1]=y;s[o+2]=z;s[o+3]=angle;s[o+4]=pitch;this.stagingBatch[n]=batch.index;batch.count++;this.instanceCount=n+1;
 }
 /** @internal */ finishInstances():void {
  const n=this.instanceCount;
  if(n*INSTANCE_FLOATS>this.instances.length)this.instances=new Float32Array(Math.max(this.instances.length*2,n*INSTANCE_FLOATS));
  let first=0;
  for(let i=0;i<this.batchCount;i++){const batch=this.records[i];batch.first=first;batch.cursor=first;first+=batch.count;}
  for(let i=0;i<n;i++){
   const batch=this.records[this.stagingBatch[i]],to=batch.cursor++*INSTANCE_FLOATS,from=i*INSTANCE_FLOATS;
   for(let k=0;k<INSTANCE_FLOATS;k++)this.instances[to+k]=this.staging[from+k];
  }
 }
 private reserve(floats:number):void {
  const need=this.vertexFloats+floats;
  if(need>this.vertices.length){const grown=new Float32Array(Math.max(this.vertices.length*2,need));grown.set(this.vertices.subarray(0,this.vertexFloats));this.vertices=grown;}
 }
 /** @internal Sets the colour of the vertices written next. */
 colour(r:number,g:number,b:number):void {this.r=r;this.g=g;this.b=b;}
 private vertex(x:number,y:number,z:number):void {const v=this.vertices,o=this.vertexFloats;v[o]=x;v[o+1]=y;v[o+2]=z;v[o+3]=this.r;v[o+4]=this.g;v[o+5]=this.b;this.vertexFloats=o+VERTEX_FLOATS;}
 /** @internal */ tri(ax:number,ay:number,az:number,bx:number,by:number,bz:number,cx:number,cy:number,cz:number):void {
  this.reserve(3*VERTEX_FLOATS);this.vertex(ax,ay,az);this.vertex(bx,by,bz);this.vertex(cx,cy,cz);
 }
 /** @internal Two triangles (a,b,c) and (a,c,d). */
 quad(ax:number,ay:number,az:number,bx:number,by:number,bz:number,cx:number,cy:number,cz:number,dx:number,dy:number,dz:number):void {
  this.tri(ax,ay,az,bx,by,bz,cx,cy,cz);this.tri(ax,ay,az,cx,cy,cz,dx,dy,dz);
 }
 /** @internal Where the next vertex goes, in vertices. */
 get vertexCount():number {return this.vertexFloats/VERTEX_FLOATS;}
 /** @internal A box on the ground at the actor, rotated with it: the selection marker. */
 box(a:Actor,z:number,l:number,w:number,h:number,r:number,g:number,b:number):void {
  const c=Math.cos(a.angle),s=Math.sin(a.angle),base=surfaceHeight(a.x,a.y),q=this.corners;
  for(let i=0;i<8;i++){
   const u=(i&1)^((i>>1)&1)?l/2:-l/2,v=(i&2)?w/2:-w/2,k=i<4?0:h;
   q[i*3]=a.x+u*c-v*s;q[i*3+1]=a.y+u*s+v*c;q[i*3+2]=base+z+k;
  }
  this.colour(r,g,b);this.quad(q[12],q[13],q[14],q[15],q[16],q[17],q[18],q[19],q[20],q[21],q[22],q[23]);
  for(let i=0;i<4;i++){
   const j=(i+1)%4,shade=i%2?.65:.8;
   this.colour(r*shade,g*shade,b*shade);
   this.quad(q[i*3],q[i*3+1],q[i*3+2],q[j*3],q[j*3+1],q[j*3+2],q[(j+4)*3],q[(j+4)*3+1],q[(j+4)*3+2],q[(i+4)*3],q[(i+4)*3+1],q[(i+4)*3+2]);
  }
 }
 /** @internal A rectangle (x, y, width, height) in centred screen pixels, for the overlay pass. */
 bar(x:number,y:number,w:number,h:number,r:number,g:number,b:number):void {this.colour(r,g,b);this.quad(x,y,0,x+w,y,0,x+w,y+h,0,x,y+h,0);}
 /** @internal A quad whose corners are centred screen pixels, for the overlay pass. */
 screenQuad(x1:number,y1:number,x2:number,y2:number,x3:number,y3:number,x4:number,y4:number):void {this.quad(x1,y1,0,x2,y2,0,x3,y3,0,x4,y4,0);}
}

/**
 * Plans one frame into `out` (created if omitted) and returns it. Actors are culled by their bounding sphere against the view
 * frustum and their parts by projected size (`visibleParts`, at the actor's distance); the result is one instanced batch per
 * distinct mesh. Health bars and path markers are placed with the same matrix and drawn in a screen-space pass.
 */
export function planFrame(scene:PlanScene,camera:ProjectionCamera,view:ProjectionView,out:FramePlan=new FramePlan()):FramePlan {
 out.begin();
 const W=view.width,H=view.height,time=scene.time,actors=scene.actors;
 const sun=battlefieldSun(time,out.sun),weather=weatherAt(scene.simulationTime);
 sun.intensity*=1-weather.cloud;
 shadowMatrix(sun.direction,scene.world,out.lightMatrix);
 const m=viewProjection(camera,view,out.matrix);out.viewProj.set(m);screenProjection(view,out.overlayProj);frustumPlanes(m,out.planes);

 // Actors: instances per part, and a selection marker under every selected actor.
 for(let n=0;n<actors.length;n++){
  const a=actors[n];
  if(a.embarkedIn)continue;
  const cos=Math.cos(a.angle),sin=Math.sin(a.angle),ground=surfaceHeight(a.x,a.y);
  if(!sphereInFrustum(out.planes,a.x,a.y,ground,actorRadius(a,time)))continue;
  for(const {part} of drawnParts(a,time,m,view,ground)){
   out.stage(out.batchFor(part.faces),a.x+part.x*cos-part.y*sin,a.y+part.x*sin+part.y*cos,ground+part.z,a.angle+part.angle,part.pitch??0);
  }
  if(a.selected){const f=footprint(a.kind),structure=catalog[a.kind].domain==='structure';out.box(a,-.2,(structure?60:f.length)+5,(structure?45:f.width)+5,.3,.8,.85,.45);}
 }
 out.finishInstances();
 out.casterVertices=out.vertexCount;

 // The rest of the lit scene: ore, shots, and the shroud over ground never explored.
 for(const f of scene.ore){
  if(f.remaining<=0)continue;
  for(let i=0;i<Math.ceil(18*f.remaining/f.capacity);i++){
   const x=f.x+Math.sin(i*17+f.id)*25,y=f.y+Math.cos(i*13+f.id)*17,z=surfaceHeight(x,y)+.3;
   out.colour(.72,.52,.19);out.tri(x-3,y-3,z,x+4,y-2,z,x,y,z+5);
   out.colour(.85,.65,.29);out.tri(x+4,y-2,z,x,y+4,z,x,y,z+5);
   out.colour(.55,.39,.15);out.tri(x,y+4,z,x-3,y-3,z,x,y,z+5);
  }
 }
 out.colour(1,.77,.32);
 for(const shot of scene.shots){
  const z=surfaceHeight(shot.x,shot.y)+projectileHeight(shot)+3,dx=Math.cos(shot.heading)*9,dy=Math.sin(shot.heading)*9;
  out.tri(shot.x-dx,shot.y-dy,z,shot.x+2,shot.y,z+2,shot.x,shot.y+2,z-1);
 }
 out.colour(.08,.11,.12);
 const fogCols=scene.world.width/CELL,fogRows=scene.world.height/CELL,fogStride=fogCols+1,fog=scene.fogHeights;
 if(fog.length!==fogStride*(fogRows+1))throw new Error('fogHeights were not built for this world.');
 for(let cy=0;cy<fogRows;cy++)for(let cx=0;cx<fogCols;cx++){
  const x=cx*CELL,y=cy*CELL;
  if(scene.explored?scene.explored(x+10,y+10):inVision(scene.vision,x+10,y+10))continue;
  const i=cy*fogStride+cx;
  out.quad(x,y,fog[i],x+CELL,y,fog[i+1],x+CELL,y+CELL,fog[i+fogStride+1],x,y+CELL,fog[i+fogStride]);
 }
 out.sceneVertices=out.vertexCount;

 // Transparent particle layers, drawn depth-tested over the opaque scene.
 const b=cameraBasis(camera,out.basis);
 for(let k=0;k<PARTICLE_KINDS.length;k++){
  const kind=PARTICLE_KINDS[k],range=out.particleRanges[k],soft=kind==='smoke'||kind==='dust';
  range.first=out.vertexCount;range.opacity=soft?.28:.85;
  for(const q of scene.particles){
   if(q.kind!==kind||!inVision(scene.vision,q.x,q.y))continue;
   const t=q.age/q.life,r=q.size*(soft?1+t*2:1-t*.6);
   if(kind==='smoke')out.colour(.24+t*.12,.24+t*.12,.24+t*.12);else if(kind==='dust')out.colour(.55,.43,.29);else if(kind==='debris')out.colour(.25,.22,.18);else out.colour(1,.75*(1-t),.12);
   // A disc facing the camera: spanned by its right and up vectors.
   for(let j=0;j<8;j++){
    const a=j*Math.PI/4,c1=r*Math.cos(a),s1=r*Math.sin(a),c2=r*Math.cos(a+Math.PI/4),s2=r*Math.sin(a+Math.PI/4);
    out.tri(q.x,q.y,q.z,q.x+b.rx*c1+b.ux*s1,q.y+b.ry*c1+b.uy*s1,q.z+b.rz*c1+b.uz*s1,q.x+b.rx*c2+b.ux*s2,q.y+b.ry*c2+b.uy*s2,q.z+b.rz*c2+b.uz*s2);
   }
  }
  range.count=out.vertexCount-range.first;
 }

 // Rain streaks.
 out.rain.first=out.vertexCount;out.colour(.62,.72,.8);
 for(let i=0;i<Math.floor(weather.rain*240);i++){
  // A fixed pattern over the screen, dropped onto the ground plane where each screen position looks.
  const r=screenRay((i*137.51)%W-W/2,(i*97.31+time*.22)%H-H/2,camera,view,out.ray);
  if(!(r.dz<0))continue;
  const t=-r.oz/r.dz,x=r.ox+r.dx*t,y=r.oy+r.dy*t,z=surfaceHeight(x,y)+18;
  if(!inVision(scene.vision,x,y))continue;
  out.tri(x,y,z,x+.35,y,z,x-weather.windX*.4,y-weather.windY*.4,z+9);
 }
 out.rain.count=out.vertexCount-out.rain.first;

 // Screen-aligned tactical overlays: health and cargo bars.
 out.overlay.first=out.vertexCount;
 for(const a of actors){
  if(a.embarkedIn||a.hp<=0)continue;
  const q=projectToScreen(m,view,a.x,a.y,anchorHeight(a),out.anchor);
  if(!q)continue;
  if(q.x<-W/2-30||q.x>W/2+30||q.y<-H/2-30||q.y>H/2+30)continue;
  if(a.selected||a.hp<a.maxHp){
   const fraction=Math.max(0,Math.min(1,a.hp/a.maxHp));
   out.bar(q.x-16,q.y-9,32,5,.07,.08,.08);
   if(fraction>.5)out.bar(q.x-15,q.y-8,30*fraction,3,.25,.8,.35);else out.bar(q.x-15,q.y-8,30*fraction,3,.9,.35,.2);
  }
  if(a.selected&&(a.cargoIds.length||a.cargo)){
   const cap=a.kind==='apc'?1:a.kind==='transport'?4:a.kind==='landingCraft'?50:100;
   out.bar(q.x-16,q.y-3,32,4,.07,.08,.08);out.bar(q.x-15,q.y-2,30*Math.min(1,(a.kind==='harvester'?a.cargo:a.cargoIds.length)/cap),2,.85,.7,.2);
  }
 }
 out.overlay.count=out.vertexCount-out.overlay.first;

 // Move-order lines: one band per line from its start to its destination; an end behind the camera draws nothing. Each line is
 // its own range because each fades on its own.
 const lines=scene.moveLines;
 if(lines)for(let i=0;i<lines.length&&out.lineCount<MAX_MOVE_LINES;i++){
  const l=lines[i],from=out.anchor,to=out.next;
  if(!projectToScreen(m,view,l.fromX,l.fromY,surfaceHeight(l.fromX,l.fromY),from)||!projectToScreen(m,view,l.toX,l.toY,surfaceHeight(l.toX,l.toY),to))continue;
  const dx=to.x-from.x,dy=to.y-from.y,len=Math.hypot(dx,dy);if(!(len>0))continue;
  const ux=-dy/len,uy=dx/len;
  if(out.lineCount===out.lines.length)out.lines.push({first:0,count:0,opacity:1});
  const range=out.lines[out.lineCount++];range.first=out.vertexCount;range.opacity=l.opacity;
  out.colour(.65,.8,.35);out.screenQuad(from.x+ux,from.y+uy,to.x+ux,to.y+uy,to.x-ux,to.y-uy,from.x-ux,from.y-uy);
  range.count=out.vertexCount-range.first;
 }

 count(out,scene.terrain);
 return out;
}

/** Fills `passes` and `stats` from what the GL layer will draw: terrain and shadow casters in the shadow pass, terrain and the
 * lit scene in the colour pass (each with the instanced batches), then the particle, rain and overlay draws. */
function count(plan:FramePlan,terrain:Float32Array):void {
 plan.terrainTriangles=terrain.length/(3*VERTEX_FLOATS);
 let batchTriangles=0;
 for(let i=0;i<plan.batchCount;i++){const b=plan.batches[i];batchTriangles+=b.faces.length*b.count;}
 const set=(i:number,drawCalls:number,triangles:number,instances:number)=>{const p=plan.passes[i];p.drawCalls=drawCalls;p.triangles=triangles;p.instances=instances;};
 const lit=(vertices:number)=>1+(vertices>0?1:0)+plan.batchCount;
 set(0,lit(plan.casterVertices),plan.terrainTriangles+plan.casterVertices/3+batchTriangles,plan.instanceCount);
 set(1,lit(plan.sceneVertices),plan.terrainTriangles+plan.sceneVertices/3+batchTriangles,plan.instanceCount);
 let particleDraws=0,particleVertices=0;
 for(const r of plan.particleRanges)if(r.count>0){particleDraws++;particleVertices+=r.count;}
 set(2,particleDraws,particleVertices/3,0);
 set(3,plan.rain.count>0?1:0,plan.rain.count/3,0);
 let lineVertices=0;for(let i=0;i<plan.lineCount;i++)lineVertices+=plan.lines[i].count;
 set(4,(plan.overlay.count>0?1:0)+plan.lineCount,(plan.overlay.count+lineVertices)/3,0);
 const s=plan.stats;s.drawCalls=0;s.triangles=0;s.instances=0;
 for(const p of plan.passes){s.drawCalls+=p.drawCalls;s.triangles+=p.triangles;s.instances+=p.instances;}
}
