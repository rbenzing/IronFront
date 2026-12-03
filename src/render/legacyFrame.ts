/**
 * TEST ORACLE, not production code (nothing imports this outside tests). It restates, in the old tuple-and-array style, what
 * the pre-WP-046 `meshRenderer.draw` (src/ui/MeshWorld.ts at WP-045) computed each frame: the vertex data of every pass and the
 * frame uniforms. `planFrame` must reproduce it. Written from that code, not from `plan.ts`.
 */
import {catalog,type Actor,type OreField} from '../game/engine';
import {projectileHeight,type Projectile} from '../game/combat';
import {footprint} from '../game/geometry';
import {terrainAt} from '../game/terrain';
import {vegetation,weatherAt} from './Environment';
import {battlefieldSun} from './Lighting';
import {shadowMatrix} from './Shadow';
import {visibleParts} from './MeshLOD';
import {projectPoint,screenToGround,surfaceHeight} from './Camera';
import {viewProjection} from './math';
import type {Face} from './EquipmentMeshes';

type V=[number,number,number];type C=[number,number,number];
export interface LegacyInput {
 actors:readonly Actor[];time:number;simulationTime:number;vision:readonly {x:number;y:number;radius:number}[];shots:readonly Projectile[];
 ore:readonly OreField[];explored?:(x:number,y:number)=>boolean;
 particles:readonly {kind:string;x:number;y:number;z:number;age:number;life:number;size:number}[];
 camera:{x:number;y:number;zoom:number;rotation:number};view:{width:number;height:number};
}
export interface LegacyFrame {
 casters:number[];scene:number[];
 particles:{kind:string;opacity:number;data:number[]}[];rain:number[];overlay:number[];
 batches:{key:string;faces:readonly Face[];poses:number[][]}[];
 uniforms:{viewProj:number[];lightMatrix:number[];sunDirection:number[];ambient:number;intensity:number};
}

const ground=surfaceHeight;
const colors:Record<string,C>={grass:[.22,.32,.23],scrub:[.27,.34,.19],rock:[.43,.42,.36],mud:[.34,.27,.19],shore:[.52,.47,.31],water:[.12,.29,.37]};

/** The old terrain buffer: shaded cells, then vegetation fans. */
export function legacyTerrain():number[]{
 let data:number[]=[];
 const tri=(a:V,b:V,c:V,col:C)=>{for(const v of [a,b,c])data.push(...v,...col);};const quad=(a:V,b:V,c:V,d:V,col:C)=>{tri(a,b,c,col);tri(a,c,d,col);};
 for(let y=0;y<900;y+=20)for(let x=0;x<1240;x+=20){const c=colors[terrainAt(x+10,y+10)],a:V=[x,y,ground(x,y)],b:V=[x+20,y,ground(x+20,y)],d:V=[x,y+20,ground(x,y+20)],e:V=[x+20,y+20,ground(x+20,y+20)];quad(a,b,e,d,c.map(v=>v*(1+Math.max(-.2,Math.min(.2,(a[2]-b[2])*.07)))) as C);}
 for(const plant of vegetation()){const {x,y,height:h,radius:r}=plant,z=ground(x,y);for(let i=0;i<6;i++){const a=i*Math.PI/3,b=(i+1)*Math.PI/3;tri([x+r*Math.cos(a),y+r*Math.sin(a),z],[x+r*Math.cos(b),y+r*Math.sin(b),z],[x,y,z+h],[.13,.25,.11]);}}
 const out=data;data=[];return out;
}

export function legacyFrame(input:LegacyInput):LegacyFrame{
 const {actors,time,simulationTime,vision,shots,ore,explored,camera,view}=input,W=view.width,H=view.height;
 let data:number[]=[];
 const tri=(a:V,b:V,c:V,col:C)=>{for(const v of [a,b,c])data.push(...v,...col);};const quad=(a:V,b:V,c:V,d:V,col:C)=>{tri(a,b,c,col);tri(a,c,d,col);};
 const sun=battlefieldSun(time),weather=weatherAt(simulationTime);sun.intensity*=1-weather.cloud;
 const groups=new Map<string,{faces:readonly Face[];poses:number[][]}>();
 const box=(a:Actor,x:number,y:number,z:number,l:number,w:number,h:number,c:C,angle=a.angle)=>{const v=(u:number,v:number,k:number):V=>[a.x+x*Math.cos(a.angle)-y*Math.sin(a.angle)+u*Math.cos(angle)-v*Math.sin(angle),a.y+x*Math.sin(a.angle)+y*Math.cos(a.angle)+u*Math.sin(angle)+v*Math.cos(angle),ground(a.x,a.y)+z+k];const q=[v(-l/2,-w/2,0),v(l/2,-w/2,0),v(l/2,w/2,0),v(-l/2,w/2,0),v(-l/2,-w/2,h),v(l/2,-w/2,h),v(l/2,w/2,h),v(-l/2,w/2,h)];quad(q[4],q[5],q[6],q[7],c);for(let i=0;i<4;i++){const j=(i+1)%4;quad(q[i],q[j],q[j+4],q[i+4],c.map(v=>v*(i%2?.65:.8)) as C);}};
 for(const a of actors){
  if(a.embarkedIn)continue;
  if(Math.hypot(a.x-camera.x,a.y-camera.y)>Math.hypot(W,H)/camera.zoom+120)continue;
  const f=footprint(a.kind),d=catalog[a.kind].domain,l=d==='structure'?60:f.length,w=d==='structure'?45:f.width,key=a.kind+':'+a.team;
  const cos=Math.cos(a.angle),sin=Math.sin(a.angle);
  for(const {index:i,part} of visibleParts(a,time,camera.zoom)){
   const partKey=key+':part:'+i;let g=groups.get(partKey);if(!g){g={faces:part.faces,poses:[]};groups.set(partKey,g);}
   g.poses.push([a.x+part.x*cos-part.y*sin,a.y+part.x*sin+part.y*cos,ground(a.x,a.y)+part.z,a.angle+part.angle,part.pitch??0]);
  }
  if(a.selected)box(a,0,0,-.2,l+5,w+5,.3,[.8,.85,.45]);
 }
 const casters=data.slice();
 for(const f of ore){if(f.remaining<=0)continue;for(let i=0;i<Math.ceil(18*f.remaining/f.capacity);i++){const x=f.x+Math.sin(i*17+f.id)*25,y=f.y+Math.cos(i*13+f.id)*17,z=ground(x,y)+.3;const c:C=[.72,.52,.19];tri([x-3,y-3,z],[x+4,y-2,z],[x,y,z+5],c);tri([x+4,y-2,z],[x,y+4,z],[x,y,z+5],[.85,.65,.29]);tri([x,y+4,z],[x-3,y-3,z],[x,y,z+5],[.55,.39,.15]);}}
 for(const shot of shots){const z=ground(shot.x,shot.y)+projectileHeight(shot)+3;const dx=Math.cos(shot.heading)*9,dy=Math.sin(shot.heading)*9;tri([shot.x-dx,shot.y-dy,z],[shot.x+2,shot.y,z+2],[shot.x,shot.y+2,z-1],[1,.77,.32]);}
 for(let y=0;y<900;y+=20)for(let x=0;x<1240;x+=20){if(explored?explored(x+10,y+10):vision.some(v=>Math.hypot(v.x-x-10,v.y-y-10)<v.radius))continue;const z=(u:number,v:number)=>ground(u,v)+.12;quad([x,y,z(x,y)],[x+20,y,z(x+20,y)],[x+20,y+20,z(x+20,y+20)],[x,y+20,z(x,y+20)],[.08,.11,.12]);}
 const scene=data.slice();
 const visible=(x:number,y:number)=>vision.some(v=>Math.hypot(v.x-x,v.y-y)<v.radius);
 const cs=Math.cos(camera.rotation),sn=Math.sin(camera.rotation),particles:LegacyFrame['particles']=[];
 for(const kind of ['dust','smoke','debris','fire','flash'] as const){
  data=[];
  for(const q of input.particles){if(q.kind!==kind||!visible(q.x,q.y))continue;const t=q.age/q.life,r=q.size*(kind==='smoke'||kind==='dust'?1+t*2:1-t*.6),c:C=kind==='smoke'?[.24+t*.12,.24+t*.12,.24+t*.12]:kind==='dust'?[.55,.43,.29]:kind==='debris'?[.25,.22,.18]:[1,.75*(1-t),.12];const v=(u:number,h:number):V=>[q.x+u*cs,q.y-u*sn,q.z+h];for(let j=0;j<8;j++){const a=j*Math.PI/4,b=(j+1)*Math.PI/4;tri(v(0,0),v(r*Math.cos(a),r*4*Math.sin(a)),v(r*Math.cos(b),r*4*Math.sin(b)),c);}}
  particles.push({kind,opacity:kind==='smoke'||kind==='dust'?.28:.85,data});
 }
 data=[];for(let i=0;i<Math.floor(weather.rain*240);i++){const x=camera.x+((i*137.51)%W-W/2)/camera.zoom,y=camera.y+((i*97.31+time*.22)%H-H/2)/camera.zoom,z=ground(x,y)+18;if(!visible(x,y))continue;tri([x,y,z],[x+.35,y,z],[x-weather.windX*.4,y-weather.windY*.4,z+9],[.62,.72,.8]);}
 const rain=data;
 data=[];const screen=(x:number,y:number):V=>{const g=screenToGround(x,y,camera);return [g.x,g.y,0];};const rect=(x:number,y:number,w:number,h:number,col:C)=>quad(screen(x,y),screen(x+w,y),screen(x+w,y+h),screen(x,y+h),col);
 for(const a of actors){if(a.embarkedIn||a.hp<=0)continue;const domain=catalog[a.kind].domain;const q=projectPoint(a.x,a.y,ground(a.x,a.y)+(domain==='aircraft'?36:domain==='structure'?32:12),camera);if(q.x<-W/2-30||q.x>W/2+30||q.y<-H/2-30||q.y>H/2+30)continue;if(a.selected||a.hp<a.maxHp){const fraction=Math.max(0,Math.min(1,a.hp/a.maxHp));rect(q.x-16,q.y-9,32,5,[.07,.08,.08]);rect(q.x-15,q.y-8,30*fraction,3,fraction>.5?[.25,.8,.35]:[.9,.35,.2]);}if(a.selected&&(a.cargoIds.length||a.cargo)){const cap=a.kind==='apc'?1:a.kind==='transport'?4:a.kind==='landingCraft'?50:100;rect(q.x-16,q.y-3,32,4,[.07,.08,.08]);rect(q.x-15,q.y-2,30*Math.min(1,(a.kind==='harvester'?a.cargo:a.cargoIds.length)/cap),2,[.85,.7,.2]);}if(a.selected&&a.team==='blue'){let prev=projectPoint(a.x,a.y,ground(a.x,a.y),camera);for(const waypoint of a.path??(a.targetX!==undefined&&a.targetY!==undefined?[{x:a.targetX,y:a.targetY}]:[])){const next=projectPoint(waypoint.x,waypoint.y,ground(waypoint.x,waypoint.y),camera);const dx=next.x-prev.x,dy=next.y-prev.y,len=Math.hypot(dx,dy);if(len>0){const nx=-dy/len,ny=dx/len;quad(screen(prev.x+nx,prev.y+ny),screen(next.x+nx,next.y+ny),screen(next.x-nx,next.y-ny),screen(prev.x-nx,prev.y-ny),[.65,.8,.35]);}prev=next;}}}
 const overlay=data;
 return {
  casters,scene,particles,rain,overlay,
  batches:[...groups].map(([key,g])=>({key,...g})),
  uniforms:{viewProj:Array.from(viewProjection(camera,view,new Float32Array(16))),lightMatrix:Array.from(shadowMatrix(sun.direction)),sunDirection:[...sun.direction],ambient:sun.ambient,intensity:sun.intensity},
 };
}
