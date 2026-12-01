import {visibleParts} from './MeshLOD';
import {type Vec,transformPart} from './EquipmentMeshes';
import {projectPoint,surfaceHeight,type Camera} from './Camera';
import type {Actor} from '../game/engine';
/** Orthographic ray intersection via projected triangle barycentric coordinates.
 * The renderer's depth coordinate is -worldZ/200, so highest Z wins. */
export function pickMesh(actors:Actor[],x:number,y:number,camera:Camera,time:number):Actor|undefined {
 let best:Actor|undefined,depth=-Infinity;
 for(const a of actors){if(a.embarkedIn)continue;
 const cos=Math.cos(a.angle),sin=Math.sin(a.angle),base=surfaceHeight(a.x,a.y);
 const project=(v:Vec)=>{const z=base+v[2];return {...projectPoint(a.x+v[0]*cos-v[1]*sin,a.y+v[0]*sin+v[1]*cos,z,camera),z};};
 for(const {part} of visibleParts(a,time,camera.zoom)){const transform=(v:Vec)=>transformPart(part,v);for(const f of part.faces){const p=project(transform(f.a)),q=project(transform(f.b)),r=project(transform(f.c)),det=(q.y-r.y)*(p.x-r.x)+(r.x-q.x)*(p.y-r.y);if(Math.abs(det)<1e-9)continue;
 const u=((q.y-r.y)*(x-r.x)+(r.x-q.x)*(y-r.y))/det,v=((r.y-p.y)*(x-r.x)+(p.x-r.x)*(y-r.y))/det,w=1-u-v;
 if(Math.min(u,v,w)<-1e-8)continue;const z=u*p.z+v*q.z+w*r.z;if(z>depth){depth=z;best=a;}
 }
 }}return best;
}
