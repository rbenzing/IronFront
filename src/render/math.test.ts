import {describe,it,expect} from 'vitest';
import {viewProjection,transformPoint,type ClipPoint} from './math';

/** Oracle: the legacy closed-form projection that used to be inlined in the vertex shader and in projectPoint. */
const legacy=(x:number,y:number,z:number,c:{x:number;y:number;zoom:number;rotation:number},w:number,h:number)=>{
  const s=Math.sin(c.rotation),t=Math.cos(c.rotation),dx=x-c.x,dy=y-c.y,rx=dx*t-dy*s,ry=dx*s+dy*t;
  return {x:rx*c.zoom*2/w,y:-(ry-z*.25)*c.zoom*2/h,z:-z/200};
};
const seeded=(seed:number)=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
const cases=()=>{
  const r=seeded(20260101),out:{c:{x:number;y:number;zoom:number;rotation:number};w:number;h:number;p:[number,number,number]}[]=[];
  for(let i=0;i<1000;i++)out.push({c:{x:r()*1240,y:r()*900,zoom:.35+r()*2.15,rotation:(r()-.5)*4*Math.PI},w:320+r()*1700,h:240+r()*1000,p:[r()*1240,r()*900,r()*60-10]});
  return out;
};

describe('viewProjection',()=>{
  it('matches the legacy formula within 1e-6 in clip space, depth included (double precision)',()=>{
    const m=new Float64Array(16),o:ClipPoint={x:0,y:0,z:0};
    for(const {c,w,h,p} of cases()){transformPoint(viewProjection(c,{width:w,height:h},m),p[0],p[1],p[2],o);const l=legacy(p[0],p[1],p[2],c,w,h);
      expect(Math.abs(o.x-l.x)).toBeLessThan(1e-6);expect(Math.abs(o.y-l.y)).toBeLessThan(1e-6);expect(Math.abs(o.z-l.z)).toBeLessThan(1e-6);}
  });
  it('depth is exactly -z/200 (higher ground is nearer)',()=>{
    const m=viewProjection({x:0,y:0,zoom:1,rotation:.4},{width:800,height:600},new Float64Array(16)),o:ClipPoint={x:0,y:0,z:0};
    expect(transformPoint(m,10,20,50,o).z).toBeCloseTo(-.25,12);expect(transformPoint(m,10,20,0,o).z).toBeCloseTo(0,12);
    const hi=transformPoint(m,5,5,40,{x:0,y:0,z:0}).z,lo=transformPoint(m,5,5,10,{x:0,y:0,z:0}).z;expect(hi).toBeLessThan(lo);
  });
  it('the Float32 matrix uploaded to the GPU stays within 2e-5 clip units of the legacy formula',()=>{
    // Float32 has 24 bits of mantissa; translation terms reach ~|2*zoom*1240/320| = ~20, so each entry carries up to ~20*6e-8 = 1.2e-6 error
    // and a dot product of four such terms stays below 2e-5 clip units (~0.01 px at 1000 px), invisible on screen.
    const m=new Float32Array(16),o:ClipPoint={x:0,y:0,z:0};let worst=0;
    for(const {c,w,h,p} of cases()){transformPoint(viewProjection(c,{width:w,height:h},m),p[0],p[1],p[2],o);const l=legacy(p[0],p[1],p[2],c,w,h);worst=Math.max(worst,Math.abs(o.x-l.x),Math.abs(o.y-l.y),Math.abs(o.z-l.z));}
    expect(worst).toBeLessThan(2e-5);
  });
  it('is column-major as WebGL expects: translation in elements 12..14, w row is 0,0,0,1',()=>{
    const m=viewProjection({x:100,y:50,zoom:1,rotation:0},{width:2,height:2},new Float64Array(16));
    expect([m[3],m[7],m[11],m[15]]).toEqual([0,0,0,1]);expect(m[12]).toBeCloseTo(-100,12);expect(m[13]).toBeCloseTo(50,12);expect(m[0]).toBeCloseTo(1,12);expect(m[5]).toBeCloseTo(-1,12);
  });
  it('writes into the supplied array and returns it (no allocation)',()=>{const out=new Float32Array(16);expect(viewProjection({x:0,y:0,zoom:1,rotation:0},{width:10,height:10},out)).toBe(out);});
});
