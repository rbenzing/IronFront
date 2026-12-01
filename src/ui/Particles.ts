import {weatherAt} from '../render/Environment';
import type {Actor} from '../game/engine';
import {catalog} from '../game/engine';
import type {ImpactEffect} from '../game/combat';
import {surfaceHeight} from '../render/Camera';
import type {ParticleKind} from '../render/plan';
export interface Particle {kind:ParticleKind;x:number;y:number;z:number;vx:number;vy:number;vz:number;age:number;life:number;size:number}
export class ParticleSystem {
 readonly particles:Particle[]=[]; private last?:number; private carry=new Map<string,number>(); private seen=new Set<ImpactEffect>(); private seed=123456;
 constructor(readonly capacity=4096){}
 private random(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;}
 private emit(kind:ParticleKind,x:number,y:number,z:number,n:number){for(let i=0;i<n&&this.particles.length<this.capacity;i++){const a=this.random()*Math.PI*2,s=this.random(),heavy=kind==='debris';this.particles.push({kind,x,y,z,vx:Math.cos(a)*s*(heavy?30:8),vy:Math.sin(a)*s*(heavy?30:8),vz:heavy?12+s*25:kind==='smoke'?8+s*5:3+s*8,age:0,life:kind==='smoke'?2+s*2:kind==='dust'?1+s:heavy?1+s:kind==='flash'?.18:.4+s*.5,size:kind==='flash'?9:heavy?1:2+s*2});}}
 update(time:number,actors:readonly Actor[],effects:readonly ImpactEffect[],visible:(x:number,y:number)=>boolean){const dt=this.last===undefined?0:Math.max(0,Math.min(.1,(time-this.last)/1000));this.last=time;const weather=weatherAt(time);for(let i=this.particles.length-1;i>=0;i--){const p=this.particles[i];p.age+=dt;if(p.age>=p.life){this.particles.splice(i,1);continue;}const drift=p.kind==='smoke'||p.kind==='dust'?1:0;p.x+=(p.vx+weather.windX*drift)*dt;p.y+=(p.vy+weather.windY*drift)*dt;p.z+=p.vz*dt;if(p.kind==='debris'){p.vz-=40*dt;const floor=surfaceHeight(p.x,p.y);if(p.z<floor){p.z=floor;p.vz=Math.abs(p.vz)*.25;p.vx*=.5;p.vy*=.5;}}}
 const active=new Map<string,number>();for(const a of actors){if(a.embarkedIn||!visible(a.x,a.y))continue;const z=surfaceHeight(a.x,a.y);const source=(kind:ParticleKind,rate:number,height:number)=>{const key=a.id+':'+kind,v=(this.carry.get(key)??0)+rate*dt;this.emit(kind,a.x,a.y,z+height,Math.floor(v));active.set(key,v%1);};if(a.fireLevel>0){source('smoke',12,8);source('fire',16,5);}if(catalog[a.kind].domain==='vehicle'&&(a.velocity??0)>5)source('dust',10*(1-weather.rain),1);}
 this.carry=active;const next=new Set<ImpactEffect>();for(const e of effects){next.add(e);if(this.seen.has(e)||!visible(e.x,e.y))continue;const z=surfaceHeight(e.x,e.y)+2;this.emit('flash',e.x,e.y,z,1);this.emit('smoke',e.x,e.y,z,8);this.emit('debris',e.x,e.y,z,Math.min(24,Math.ceil(e.radius)));}this.seen=next;}
}
