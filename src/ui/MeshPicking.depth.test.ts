import {describe,it,expect} from 'vitest';
import {GameEngine,type Actor} from '../game/engine';
import {visibleParts} from '../render/MeshLOD';
import {transformPart,type Vec} from '../render/EquipmentMeshes';
import {pickMesh} from './MeshPicking';
import {defaultCamera,projectPoint,surfaceHeight,type Camera} from '../render/Camera';

/** Oracle: the pre-matrix pick, with the legacy closed-form projection and "highest world Z wins". */
function legacyPick(actors:Actor[],x:number,y:number,c:Camera,time:number,tie=0){
 const s=Math.sin(c.rotation),t=Math.cos(c.rotation);let best:Actor|undefined,top=-Infinity;
 for(const a of actors){const cos=Math.cos(a.angle),sin=Math.sin(a.angle),base=surfaceHeight(a.x,a.y);
  const pr=(v:Vec)=>{const z=base+v[2],wx=a.x+v[0]*cos-v[1]*sin,wy=a.y+v[0]*sin+v[1]*cos,u=wx-c.x,w=wy-c.y;return {x:(u*t-w*s)*c.zoom,y:(u*s+w*t-z*.25)*c.zoom,z};};
  for(const {part} of visibleParts(a,time,c.zoom))for(const f of part.faces){const p=pr(transformPart(part,f.a)),q=pr(transformPart(part,f.b)),r=pr(transformPart(part,f.c)),det=(q.y-r.y)*(p.x-r.x)+(r.x-q.x)*(p.y-r.y);if(Math.abs(det)<1e-9)continue;
   const u=((q.y-r.y)*(x-r.x)+(r.x-q.x)*(y-r.y))/det,v=((r.y-p.y)*(x-r.x)+(p.x-r.x)*(y-r.y))/det,w=1-u-v;if(Math.min(u,v,w)<-1e-8)continue;const z=u*p.z+v*q.z+w*r.z;if(z>top+tie){top=z;best=a;}}}
 return best;
}
describe('pick depth follows the drawn depth',()=>{
 it('the higher of two overlapping actors wins, regardless of list order, as before the matrix',()=>{
  const e=new GameEngine(),ground=e.spawn('rifle','blue',500,500),air=e.spawn('fighter','red',500,500),c={...defaultCamera(),rotation:.5,zoom:2};
  let overlaps=0;
  const o=projectPoint(500,500,surfaceHeight(500,500),c);for(let X=-60;X<=60;X+=3)for(let Y=-60;Y<=60;Y+=3){const x=o.x+X,y=o.y+Y;
   const both=[ground,air],hitG=pickMesh([ground],x,y,c,0),hitA=pickMesh([air],x,y,c,0);
   if(!hitG||!hitA)continue;overlaps++;
   expect(pickMesh(both,x,y,c,0)?.id).toBe(legacyPick(both,x,y,c,0)?.id);
   expect(pickMesh([air,ground],x,y,c,0)?.id).toBe(legacyPick([air,ground],x,y,c,0)?.id);
  }
  expect(overlaps).toBeGreaterThan(0);
  // every sampled pixel agrees with the oracle, including those covered by one actor only
  for(let X=-80;X<=80;X+=4)for(let Y=-80;Y<=80;Y+=4){const x=o.x+X,y=o.y+Y;expect(pickMesh([ground,air],x,y,c,0)?.id).toBe(legacyPick([ground,air],x,y,c,0)?.id);}
 });
 it('an overlap exists where the aircraft (higher Z) is picked over the ground unit',()=>{
  const e=new GameEngine(),ground=e.spawn('rifle','blue',500,500),air=e.spawn('fighter','red',500,500),c={...defaultCamera(),zoom:2};
  const o=projectPoint(500,500,surfaceHeight(500,500),c);let airWins=0;for(let X=-60;X<=60;X+=2)for(let Y=-60;Y<=60;Y+=2){const x=o.x+X,y=o.y+Y;if(pickMesh([ground],x,y,c,0)&&pickMesh([air],x,y,c,0)&&pickMesh([ground,air],x,y,c,0)===air)airWins++;}
  expect(airWins).toBeGreaterThan(0);
 });
 it('ties between equal-height faces of two same-kind units pick as the legacy pick does, in both list orders',()=>{
  const e=new GameEngine(),a=e.spawn('apc','blue',500,750),b=e.spawn('apc','red',506,750);let hits=0,firstWins=0;
  for(const rotation of [0,.5,1.3])for(const zoom of [1.5]){const c={...defaultCamera(),rotation,zoom},o=projectPoint(503,750,0,c);
   for(let X=-60;X<=60;X+=5)for(let Y=-60;Y<=60;Y+=5){const x=o.x+X,y=o.y+Y;
    for(const list of [[a,b],[b,a]]){const got=pickMesh(list,x,y,c,0);expect(got?.id).toBe(legacyPick(list,x,y,c,0,1e-9)?.id);if(got){hits++;if(got===list[0])firstWins++;}}}}
  expect(hits).toBeGreaterThan(0);expect(firstWins).toBeGreaterThan(0);
 });
});
