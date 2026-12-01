import {describe,it,expect} from 'vitest';
import {shadowMatrix} from './Shadow';
import {battlefieldSun} from './Lighting';
describe('shadow projection',()=>{it('encloses the map and orders points toward the light first',()=>{for(let t=0;t<240000;t+=1000){const s=battlefieldSun(t).direction,m=shadowMatrix(s);const project=(x:number,y:number,z:number)=>[0,1,2].map(i=>m[i]*x+m[i+4]*y+m[i+8]*z+m[i+12]);for(const x of [0,1240])for(const y of [0,900])for(const z of [0,100])expect(project(x,y,z).every(v=>Math.abs(v)<1)).toBe(true);expect(project(620+s[0]*10,450+s[1]*10,s[2]*10)[2]).toBeLessThan(project(620,450,0)[2]);}});});
