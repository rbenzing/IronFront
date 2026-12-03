/**
 * The GL layer (ADR-0023): the only code that calls `gl` for the battlefield. It executes a `FramePlan` and decides nothing:
 * what to draw, in which batches, and how many of each, were fixed by `planFrame`. Uniform and attribute locations are looked up
 * once; per-frame uploads orphan the buffer then `bufferSubData` it.
 */
import type {Face} from './EquipmentMeshes';
import type {FrameExecutor} from './backend';
import {INSTANCE_FLOATS,VERTEX_FLOATS,PARTICLE_KINDS,type FramePlan,type VertexRange} from './plan';

const VERTEX_SHADER='#version 300 es\n in vec3 pos; in vec3 color; in vec4 instancePose; in float instancePitch; uniform bool instanced; uniform bool shadowPass; uniform mat4 lightMatrix; out vec3 c; out vec3 worldPosition; uniform mat4 viewProj; void main(){vec3 world=pos; if(instanced){float a=instancePose.w;vec3 v=vec3(pos.x*cos(instancePitch)+pos.z*sin(instancePitch),pos.y,-pos.x*sin(instancePitch)+pos.z*cos(instancePitch));world=vec3(instancePose.xy+vec2(v.x*cos(a)-v.y*sin(a),v.x*sin(a)+v.y*cos(a)),v.z+instancePose.z);} gl_Position=viewProj*vec4(world,1.0);if(shadowPass)gl_Position=lightMatrix*vec4(world,1.0);c=color;worldPosition=world;}';
const FRAGMENT_SHADER='#version 300 es\n precision highp float; in vec3 c; in vec3 worldPosition; uniform vec3 sunDirection; uniform vec2 lightStrength; uniform bool unlit; uniform float opacity; uniform bool shadowPass; uniform mat4 lightMatrix; uniform highp sampler2DShadow shadowMap; out vec4 frag; void main(){if(shadowPass){frag=vec4(1.0);return;}vec3 n=cross(dFdx(worldPosition),dFdy(worldPosition)); float len=length(n); n=len>0.00001?n/len:vec3(0.0,0.0,1.0); if(n.z<0.0)n=-n; float diffuse=max(0.0,dot(n,sunDirection)); vec3 q=(lightMatrix*vec4(worldPosition,1.0)).xyz*0.5+0.5; float visibility=1.0; if(!unlit && all(greaterThan(q,vec3(0.0))) && all(lessThan(q,vec3(1.0)))){visibility=0.0;for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)visibility+=texture(shadowMap,vec3(q.xy+vec2(float(x),float(y))/2048.0,q.z-0.001));visibility/=9.0;} frag=vec4(c*(unlit?1.0:lightStrength.x+lightStrength.y*diffuse*visibility),opacity);}';
const SHADOW_SIZE=2048;
const VERTEX_STRIDE=VERTEX_FLOATS*4,INSTANCE_STRIDE=INSTANCE_FLOATS*4;

/** Opens the WebGL 2 executor for a canvas, uploading the static `terrain`. Rejects with "WebGL 2 is required…" when the browser gives no context. */
export async function openGl(canvas:HTMLCanvasElement,terrain:Float32Array):Promise<FrameExecutor>{
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:true});
 if(!gl)throw Error('WebGL 2 is required: enable it in the browser and reload');
 return createGlRenderer(gl,terrain);
}

/** Compiles the shaders, uploads the static `terrain` vertices and returns the executor; throws if a shader or framebuffer fails. */
export function createGlRenderer(gl:WebGL2RenderingContext,terrain:Float32Array):FrameExecutor {
 const shader=(type:number,source:string)=>{const s=gl.createShader(type)!;gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s)||'shader');return s;};
 const program=gl.createProgram()!,vs=shader(gl.VERTEX_SHADER,VERTEX_SHADER),fs=shader(gl.FRAGMENT_SHADER,FRAGMENT_SHADER);
 gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('WebGL link failed');
 gl.useProgram(program);
 // Locations, looked up once.
 const uniform=(name:string)=>gl.getUniformLocation(program,name);
 const posLoc=gl.getAttribLocation(program,'pos'),colorLoc=gl.getAttribLocation(program,'color'),poseLoc=gl.getAttribLocation(program,'instancePose'),pitchLoc=gl.getAttribLocation(program,'instancePitch');
 const viewProjLoc=uniform('viewProj'),lightMatrixLoc=uniform('lightMatrix'),sunDirectionLoc=uniform('sunDirection'),lightStrengthLoc=uniform('lightStrength');
 const unlitLoc=uniform('unlit'),opacityLoc=uniform('opacity'),shadowPassLoc=uniform('shadowPass'),shadowMapLoc=uniform('shadowMap'),instancedLoc=uniform('instanced');

 const bind=(b:WebGLBuffer)=>{gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.vertexAttribPointer(posLoc,3,gl.FLOAT,false,VERTEX_STRIDE,0);gl.vertexAttribPointer(colorLoc,3,gl.FLOAT,false,VERTEX_STRIDE,12);};
 gl.enableVertexAttribArray(posLoc);gl.enableVertexAttribArray(colorLoc);gl.enable(gl.DEPTH_TEST);

 const depthTexture=(size:number)=>{const t=gl.createTexture()!;gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,size,size);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);return t;};
 const shadowTexture=depthTexture(SHADOW_SIZE),shadowDummy=depthTexture(1),shadowFramebuffer=gl.createFramebuffer()!;
 gl.bindFramebuffer(gl.FRAMEBUFFER,shadowFramebuffer);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadowTexture,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Shadow framebuffer incomplete');
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);

 const terrainBuffer=gl.createBuffer()!;gl.bindBuffer(gl.ARRAY_BUFFER,terrainBuffer);gl.bufferData(gl.ARRAY_BUFFER,terrain,gl.STATIC_DRAW);
 const terrainCount=terrain.length/VERTEX_FLOATS;
 // Dynamic buffers, re-specified and refilled every frame (see `upload`).
 const dynamicBuffer=gl.createBuffer()!,instanceBuffer=gl.createBuffer()!;
 // Immutable local geometry, one buffer per distinct mesh (keyed by the face list the plan batches on).
 const meshes=new Map<readonly Face[],{buffer:WebGLBuffer;count:number}>();
 const meshFor=(faces:readonly Face[])=>{
  let mesh=meshes.get(faces);
  if(!mesh){
   const vertices=new Float32Array(faces.flatMap(f=>[...f.a,...f.color,...f.b,...f.color,...f.c,...f.color]));
   const buffer=gl.createBuffer()!;gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STATIC_DRAW);
   mesh={buffer,count:vertices.length/VERTEX_FLOATS};meshes.set(faces,mesh);
  }
  return mesh;
 };

 /** Replaces the buffer's storage with the first `floats` of `data`. The storage is re-specified (orphaned) first, so the driver
  * never stalls the upload on a draw of the previous frame that still reads the old storage; the cost is one allocation of the
  * bytes actually used per buffer per frame. */
 const upload=(buffer:WebGLBuffer,data:Float32Array,floats:number)=>{
  if(floats===0)return;
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  gl.bufferData(gl.ARRAY_BUFFER,floats*4,gl.DYNAMIC_DRAW);
  gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,floats);
 };
 const drawRange=(range:VertexRange)=>{gl.uniform1f(opacityLoc,range.opacity);gl.drawArrays(gl.TRIANGLES,range.first,range.count);};

 /** Terrain, the first `vertices` of the dynamic stream, then every instanced batch: the shadow and colour passes' draws. */
 const drawScene=(plan:FramePlan,vertices:number)=>{
  gl.uniform1i(instancedLoc,0);gl.disableVertexAttribArray(poseLoc);
  bind(terrainBuffer);gl.drawArrays(gl.TRIANGLES,0,terrainCount);
  if(vertices>0){bind(dynamicBuffer);gl.drawArrays(gl.TRIANGLES,0,vertices);}
  gl.uniform1i(instancedLoc,1);gl.enableVertexAttribArray(poseLoc);gl.vertexAttribDivisor(poseLoc,1);gl.enableVertexAttribArray(pitchLoc);gl.vertexAttribDivisor(pitchLoc,1);
  for(let i=0;i<plan.batchCount;i++){
   const batch=plan.batches[i],mesh=meshFor(batch.faces);
   bind(mesh.buffer);gl.bindBuffer(gl.ARRAY_BUFFER,instanceBuffer);
   gl.vertexAttribPointer(poseLoc,4,gl.FLOAT,false,INSTANCE_STRIDE,batch.first*INSTANCE_STRIDE);
   gl.vertexAttribPointer(pitchLoc,1,gl.FLOAT,false,INSTANCE_STRIDE,batch.first*INSTANCE_STRIDE+16);
   gl.drawArraysInstanced(gl.TRIANGLES,0,mesh.count,batch.count);
  }
  gl.vertexAttribDivisor(pitchLoc,0);gl.disableVertexAttribArray(pitchLoc);gl.vertexAttribDivisor(poseLoc,0);gl.disableVertexAttribArray(poseLoc);gl.uniform1i(instancedLoc,0);
 };

 return {
  execute(plan,width,height){
   upload(dynamicBuffer,plan.vertices,plan.vertexFloats);
   upload(instanceBuffer,plan.instances,plan.instanceCount*INSTANCE_FLOATS);
   gl.viewport(0,0,width,height);gl.clearColor(.12,.17,.15,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.uniformMatrix4fv(viewProjLoc,false,plan.viewProj);gl.uniform3fv(sunDirectionLoc,plan.sun.direction);gl.uniform2f(lightStrengthLoc,plan.sun.ambient,plan.sun.intensity);
   gl.uniform1i(unlitLoc,0);gl.uniform1f(opacityLoc,1);

   // Shadow pass: the same terrain, casters and batches, from the light.
   gl.uniformMatrix4fv(lightMatrixLoc,false,plan.lightMatrix);gl.uniform1i(shadowMapLoc,0);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,shadowDummy);
   gl.bindFramebuffer(gl.FRAMEBUFFER,shadowFramebuffer);gl.viewport(0,0,SHADOW_SIZE,SHADOW_SIZE);gl.clear(gl.DEPTH_BUFFER_BIT);
   gl.uniform1i(shadowPassLoc,1);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,2);
   drawScene(plan,0);
   gl.disable(gl.POLYGON_OFFSET_FILL);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,width,height);

   // Colour pass.
   gl.uniform1i(shadowPassLoc,0);gl.bindTexture(gl.TEXTURE_2D,shadowTexture);
   drawScene(plan,plan.sceneVertices);

   // Transparent selection markers, particles and rain, depth-tested against the opaque scene.
   gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);gl.uniform1i(unlitLoc,1);
   bind(dynamicBuffer);
   if(plan.selection.count>0)drawRange(plan.selection);
   for(let k=0;k<PARTICLE_KINDS.length;k++)if(plan.particleRanges[k].count>0)drawRange(plan.particleRanges[k]);
   if(plan.rain.count>0)drawRange(plan.rain);
   gl.depthMask(true);gl.disable(gl.BLEND);gl.uniform1f(opacityLoc,1);

   // Screen-space overlays over everything: their vertices are pixels, so they use the pixel matrix, not the camera's.
   if(plan.overlay.count>0||plan.lineCount>0){
    gl.uniformMatrix4fv(viewProjLoc,false,plan.overlayProj);gl.uniform1i(unlitLoc,1);gl.disable(gl.DEPTH_TEST);
    // Move-order lines fade, so each is blended at its own opacity. They go first, so a fading line never covers a health or cargo bar.
    if(plan.lineCount>0){gl.enable(gl.BLEND);for(let k=0;k<plan.lineCount;k++)drawRange(plan.lines[k]);gl.disable(gl.BLEND);gl.uniform1f(opacityLoc,1);}
    if(plan.overlay.count>0)drawRange(plan.overlay);
    gl.enable(gl.DEPTH_TEST);
   }
  },
  dispose(){
   gl.deleteFramebuffer(shadowFramebuffer);gl.deleteTexture(shadowTexture);gl.deleteTexture(shadowDummy);
   for(const mesh of meshes.values())gl.deleteBuffer(mesh.buffer);
   meshes.clear();
   gl.deleteBuffer(instanceBuffer);gl.deleteBuffer(terrainBuffer);gl.deleteBuffer(dynamicBuffer);
   gl.deleteProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);
  },
 };
}
