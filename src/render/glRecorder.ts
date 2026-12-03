/**
 * TEST DOUBLE, not production code: a WebGL 2 context stand-in that tracks the state which decides the picture and snapshots it
 * at every draw call. Constants are distinct numbers (read back by name through `nameOf`); buffers mirror their contents, and a
 * `bufferSubData` outside the allocated storage is recorded in `errors` as the INVALID_VALUE a real context would raise.
 */
export interface FakeBuffer {kind:'buffer';id:number;data:Float32Array;allocations:number[]}
export interface FakeTexture {kind:'texture';id:number;size:number}
export interface FakeHandle {kind:string;id:number}
export interface Attrib {enabled:boolean;buffer:FakeBuffer|null;size:number;type:string;normalized:boolean;stride:number;offset:number;divisor:number}
export interface DrawSnapshot {
 call:'drawArrays'|'drawArraysInstanced';first:number;count:number;instances:number;
 framebuffer:FakeHandle|null;viewport:number[];caps:string[];depthMask:boolean;blendFunc:string[]|null;polygonOffset:number[]|null;
 uniforms:Record<string,number|number[]>;attribs:Record<string,Attrib>;texture0:FakeTexture|null;
}

export function recordingGl(){
 const names=new Map<number,string>(),values=new Map<string,number>();
 const constant=(name:string)=>{let v=values.get(name);if(v===undefined){v=values.size+1;values.set(name,v);names.set(v,name);}return v;};
 const nameOf=(v:unknown)=>names.get(v as number)??String(v);
 const calls:{name:string;args:unknown[]}[]=[],draws:DrawSnapshot[]=[],errors:string[]=[],live=new Set<FakeHandle>();
 const attribNames:string[]=[];
 const attribs:Attrib[]=[];const attrib=(i:number)=>attribs[i]??=({enabled:false,buffer:null,size:0,type:'',normalized:false,stride:0,offset:0,divisor:0});
 const caps=new Set<string>();const uniforms:Record<string,number|number[]>={};
 const s={arrayBuffer:null as FakeBuffer|null,framebuffer:null as FakeHandle|null,viewport:[0,0,0,0],depthMask:true,blendFunc:null as string[]|null,polygonOffset:null as number[]|null,activeUnit:0,textures:[] as (FakeTexture|null)[]};
 let next=0;
 const snapshot=(call:DrawSnapshot['call'],first:number,count:number,instances:number)=>{
  const named:Record<string,Attrib>={};attribNames.forEach((n,i)=>{if(attribs[i])named[n]={...attribs[i]};});
  draws.push({call,first,count,instances,framebuffer:s.framebuffer,viewport:[...s.viewport],caps:[...caps].sort(),depthMask:s.depthMask,blendFunc:s.blendFunc,polygonOffset:s.polygonOffset,uniforms:structuredClone(uniforms),attribs:named,texture0:s.textures[0]??null});
 };
 const impl:Record<string,(...a:never[])=>unknown>={
  createBuffer:()=>{const h:FakeBuffer={kind:'buffer',id:next++,data:new Float32Array(0),allocations:[]};live.add(h);return h;},
  createTexture:()=>{const h:FakeTexture={kind:'texture',id:next++,size:0};live.add(h);return h;},
  createFramebuffer:()=>{const h={kind:'framebuffer',id:next++};live.add(h);return h;},
  createProgram:()=>{const h={kind:'program',id:next++};live.add(h);return h;},
  createShader:()=>{const h={kind:'shader',id:next++};live.add(h);return h;},
  getShaderParameter:()=>true,getProgramParameter:()=>true,checkFramebufferStatus:()=>constant('FRAMEBUFFER_COMPLETE'),
  getAttribLocation:(_p:unknown,name:string)=>{let i=attribNames.indexOf(name);if(i<0){i=attribNames.length;attribNames.push(name);}return i;},
  getUniformLocation:(_p:unknown,name:string)=>({name}),
  bindBuffer:(target:number,b:FakeBuffer|null)=>{if(nameOf(target)==='ARRAY_BUFFER')s.arrayBuffer=b;},
  bufferData:(_t:number,x:number|ArrayLike<number>)=>{
   const b=s.arrayBuffer!,bytes=typeof x==='number'?x:(x as Float32Array).byteLength;
   b.data=typeof x==='number'?new Float32Array(x/4):Float32Array.from(x as ArrayLike<number>);b.allocations.push(bytes);
  },
  bufferSubData:(_t:number,offset:number,src:Float32Array,srcOffset:number,length:number)=>{
   const b=s.arrayBuffer!;
   if(offset/4+length>b.data.length){errors.push(`INVALID_VALUE bufferSubData of ${length} floats at ${offset} into ${b.data.length}`);return;}
   b.data.set(src.subarray(srcOffset,srcOffset+length),offset/4);
  },
  vertexAttribPointer:(i:number,size:number,type:number,normalized:boolean,stride:number,offset:number)=>{Object.assign(attrib(i),{buffer:s.arrayBuffer,size,type:nameOf(type),normalized,stride,offset});},
  enableVertexAttribArray:(i:number)=>{attrib(i).enabled=true;},disableVertexAttribArray:(i:number)=>{attrib(i).enabled=false;},
  vertexAttribDivisor:(i:number,d:number)=>{attrib(i).divisor=d;},
  uniform1i:(l:{name:string},v:number)=>{uniforms[l.name]=v;},uniform1f:(l:{name:string},v:number)=>{uniforms[l.name]=v;},
  uniform2f:(l:{name:string},a:number,b:number)=>{uniforms[l.name]=[a,b];},
  uniform3fv:(l:{name:string},v:ArrayLike<number>)=>{uniforms[l.name]=Array.from(v);},
  uniformMatrix4fv:(l:{name:string},_t:boolean,v:ArrayLike<number>)=>{uniforms[l.name]=Array.from(v);},
  enable:(c:number)=>{caps.add(nameOf(c));},disable:(c:number)=>{caps.delete(nameOf(c));},
  depthMask:(b:boolean)=>{s.depthMask=b;},
  blendFunc:(a:number,b:number)=>{s.blendFunc=[nameOf(a),nameOf(b)];},
  polygonOffset:(f:number,u:number)=>{s.polygonOffset=[f,u];},
  viewport:(x:number,y:number,w:number,h:number)=>{s.viewport=[x,y,w,h];},
  bindFramebuffer:(_t:number,fb:FakeHandle|null)=>{s.framebuffer=fb;},
  activeTexture:(u:number)=>{s.activeUnit=Number(nameOf(u).replace('TEXTURE',''));},
  bindTexture:(_t:number,tex:FakeTexture|null)=>{s.textures[s.activeUnit]=tex;},
  texStorage2D:(_t:number,_l:number,_f:number,w:number)=>{const t=s.textures[s.activeUnit];if(t)t.size=w;},
  drawArrays:(_m:number,first:number,count:number)=>snapshot('drawArrays',first,count,1),
  drawArraysInstanced:(_m:number,first:number,count:number,n:number)=>snapshot('drawArraysInstanced',first,count,n),
 };
 const gl=new Proxy({} as Record<string,unknown>,{get(_,name:string){
  if(/^[A-Z][A-Z0-9_]*$/.test(name))return constant(name);
  return (...args:unknown[])=>{
   calls.push({name,args});
   if(/^delete/.test(name)){live.delete(args[0] as FakeHandle);return undefined;}
   return (impl[name] as ((...a:unknown[])=>unknown)|undefined)?.(...args);
  };
 }}) as unknown as WebGL2RenderingContext;
 return {gl,calls,draws,errors,live,nameOf,count:(name:string)=>calls.filter(c=>c.name===name).length,state:s,caps};
}
