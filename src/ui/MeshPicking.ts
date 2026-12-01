import {visibleParts} from '../render/MeshLOD';
import {type Vec,transformPart} from '../render/EquipmentMeshes';
import {surfaceHeight,PIXEL_VIEW,type Camera} from '../render/Camera';
import {viewProjection,transformPoint,type ClipPoint} from '../render/math';
import type {Actor} from '../game/engine';
/** Orthographic ray intersection via projected triangle barycentric coordinates, in the renderer's own clip space
 * (`viewProjection` with a pixel view, so x/y are centred screen pixels with y up). The renderer's NDC depth is
 * -worldZ/200 and the GL depth test keeps the smaller value; for this affine projection highest world Z is the same order as
 * smallest NDC depth. The comparison is made in world Z (interpolated exactly as before) so ties between equal-height faces stay
 * stable: the first actor in the list wins (see TIE). */
/** Interpolated heights closer than this are a tie (equal-height faces differ only by float rounding, which the matrix changes in the last bits), so the first actor listed wins. */
const TIE=1e-9;
export function pickMesh(actors:Actor[],x:number,y:number,camera:Camera,time:number):Actor|undefined {
 const m=viewProjection(camera,PIXEL_VIEW,new Float64Array(16)),sy=-y;
 const scratch:ClipPoint={x:0,y:0,z:0},p:ClipPoint={x:0,y:0,z:0},q:ClipPoint={x:0,y:0,z:0},r:ClipPoint={x:0,y:0,z:0};
 let best:Actor|undefined,depth=-Infinity;
 for(const a of actors){if(a.embarkedIn)continue;
 const cos=Math.cos(a.angle),sin=Math.sin(a.angle),base=surfaceHeight(a.x,a.y);
 const project=(v:Vec,out:ClipPoint)=>{out.z=base+v[2];const n=transformPoint(m,a.x+v[0]*cos-v[1]*sin,a.y+v[0]*sin+v[1]*cos,out.z,scratch);out.x=n.x;out.y=n.y;return out;};
 for(const {part} of visibleParts(a,time,camera.zoom)){const transform=(v:Vec)=>transformPart(part,v);for(const f of part.faces){project(transform(f.a),p);project(transform(f.b),q);project(transform(f.c),r);const det=(q.y-r.y)*(p.x-r.x)+(r.x-q.x)*(p.y-r.y);if(Math.abs(det)<1e-9)continue;
 const u=((q.y-r.y)*(x-r.x)+(r.x-q.x)*(sy-r.y))/det,v=((r.y-p.y)*(x-r.x)+(p.x-r.x)*(sy-r.y))/det,w=1-u-v;
 if(Math.min(u,v,w)<-1e-8)continue;const z=u*p.z+v*q.z+w*r.z;if(z>depth+TIE){depth=z;best=a;}
 }
 }}return best;
}
