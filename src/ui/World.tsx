import {clampCamera,defaultCamera,newGroundPoint,orbitCamera,panCamera,zoomCamera,type View} from '../render/Camera';
import {MAX_DISTANCE,MIN_DISTANCE,cameraLimitsFor} from '../render/cameraLimits';
import type {TerrainLayout} from '../game/terrain';
import {HOME_KEY,PAN_STEP,ROTATE_STEP,TILT_STEP,footprintOutline,groundAt,groundToCanvas,lineSites,marqueeContains,orbitKeys,panKeys} from './worldInput';
import {useCallback,useEffect,useRef,useState,type PointerEvent} from 'react';
import type {Actor,OreField} from '../game/engine';
import {type Projectile,type ImpactEffect} from '../game/combat';
import {openScene,type PresentedScene,type Presentation} from './presentation';

/** Active build order: `spacing` is set for line infrastructure (drag to lay); `check` returns why a site is invalid, or null. */
export interface Placement {spacing?:number;cost:number;check:(x:number,y:number)=>string|null}
type Point={x:number;y:number};
type Drag={mode:'select'|'pan'|'orbit'|'place';button:number;start:Point;current:Point;ground:Point|null};
const DRAG_THRESHOLD=6,ZOOM_STEP=1.25,WHEEL_RATE=.0015,ZOOM_EASE_MS=90,ORBIT_YAW_RATE=.006,ORBIT_PITCH_RATE=.004,OUTLINE_POINTS=24;
const clampDistance=(d:number)=>Math.max(MIN_DISTANCE,Math.min(MAX_DISTANCE,d));

export default function World({presentation,terrain,simulationTime,actors,visionSources,explored,oreFields,projectiles,effects,placement,panSpeed=1,zoomSpeed=1,smoothZoom=true,active=true,onSelect,onCommand,onAreaSelect,onPlace,onPlaceLine,onCancelPlacement}:{presentation:Presentation;terrain:TerrainLayout;simulationTime:number;actors:Actor[];projectiles:Projectile[];effects:ImpactEffect[];visionSources:{x:number;y:number;radius:number}[];explored:(x:number,y:number)=>boolean;oreFields:OreField[];placement:Placement|null;panSpeed?:number;zoomSpeed?:number;smoothZoom?:boolean;active?:boolean;onSelect:(x:number,y:number,add:boolean,id?:number)=>void;onCommand:(x:number,y:number)=>void;onAreaSelect:(contains:(a:Actor)=>boolean,add:boolean)=>void;onPlace:(x:number,y:number)=>void;onPlaceLine:(x0:number,y0:number,x1:number,y1:number)=>void;onCancelPlacement:()=>void}){
 const presentationRef=useRef(presentation),scene=useRef<PresentedScene|null>(null);presentationRef.current=presentation;
 const simulationTimeRef=useRef(simulationTime);simulationTimeRef.current=simulationTime;
 const terrainRef=useRef(terrain),limitsRef=useRef(cameraLimitsFor(terrain));terrainRef.current=terrain;limitsRef.current=cameraLimitsFor(terrain);
 const camera=useRef(defaultCamera(terrain));
 const [error,setError]=useState<string|null>(null);
 const [,redraw]=useState(0);
 const canvas=useRef<HTMLCanvasElement>(null),actorsRef=useRef(actors),visionRef=useRef(visionSources),oreRef=useRef(oreFields),projectileRef=useRef(projectiles),effectRef=useRef(effects);
 const drag=useRef<Drag|null>(null),hover=useRef<Point|null>(null),exploredRef=useRef(explored),smoothRef=useRef(smoothZoom);
 /** Pending eased zoom: target distance and the screen anchor (relative to view centre) to zoom about. */
 const zoomGoal=useRef<{distance:number;sx:number;sy:number}|null>(null);
 const cursorGround=useRef(newGroundPoint()),siteScreen=useRef({x:0,y:0}),outline=useRef(new Float64Array(OUTLINE_POINTS*2));
 exploredRef.current=explored;smoothRef.current=smoothZoom;
 const panSpeedRef=useRef(panSpeed),zoomSpeedRef=useRef(zoomSpeed);panSpeedRef.current=panSpeed;zoomSpeedRef.current=zoomSpeed;
 const activeRef=useRef(active);activeRef.current=active;
 const view=useCallback(():View=>({width:canvas.current?.clientWidth||1,height:canvas.current?.clientHeight||1}),[]);
 /** Zoom by `factor` about a screen anchor; eased over a few frames when smooth zoom is on, so wheel notches don't snap. */
 const requestZoom=useCallback((factor:number,sx=0,sy=0)=>{const base=zoomGoal.current?.distance??camera.current.distance,distance=clampDistance(base/factor);if(smoothRef.current)zoomGoal.current={distance,sx,sy};else{zoomGoal.current=null;zoomCamera(camera.current,camera.current.distance/distance,sx,sy,view(),limitsRef.current);}},[view]);
 const stepCamera=useCallback((dt:number)=>{const goal=zoomGoal.current,c=camera.current;if(goal){const remaining=Math.log(c.distance/goal.distance),k=Math.abs(remaining)<.002?1:1-Math.exp(-dt/ZOOM_EASE_MS);zoomCamera(c,Math.exp(remaining*k),goal.sx,goal.sy,view(),limitsRef.current);if(k===1)zoomGoal.current=null;}clampCamera(c,limitsRef.current);},[view]);
 actorsRef.current=actors;visionRef.current=visionSources;oreRef.current=oreFields;projectileRef.current=projectiles;effectRef.current=effects;
 useEffect(()=>{let opened:PresentedScene;try{opened=openScene(canvas.current!,terrainRef.current);}catch(e){setError(String(e));return;}scene.current=opened;let raf=0,last=performance.now();const draw=(t:number)=>{const dt=Math.min(100,t-last);last=t;stepCamera(dt);opened.draw(presentationRef.current,{actors:actorsRef.current,projectiles:projectileRef.current,effects:effectRef.current,vision:visionRef.current,ore:oreRef.current,simulationTime:simulationTimeRef.current,explored:exploredRef.current},t,camera.current);raf=requestAnimationFrame(draw);};raf=requestAnimationFrame(draw);return()=>{cancelAnimationFrame(raf);scene.current=null;opened.dispose();};},[stepCamera,terrain]);
 // Native non-passive listener: React's wheel handler is passive, so it cannot stop the page scrolling while zooming.
 // Line-based wheel deltas (Firefox) are scaled to ~33px per line.
 useEffect(()=>{const el=canvas.current;if(!el)return;const wheel=(e:WheelEvent)=>{e.preventDefault();const r=el.getBoundingClientRect(),delta=e.deltaY*(e.deltaMode===1?33:1);requestZoom(Math.exp(-delta*WHEEL_RATE*zoomSpeedRef.current),e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2);};el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel);},[requestZoom]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(!activeRef.current||e.ctrlKey||e.metaKey||e.altKey||e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement)return;const step=panKeys[e.key],turn=orbitKeys[e.key.length===1?e.key.toLowerCase():e.key];if(step)panCamera(camera.current,step[0]*PAN_STEP*panSpeedRef.current,step[1]*PAN_STEP*panSpeedRef.current,view(),0,0,limitsRef.current);else if(turn)orbitCamera(camera.current,turn[0],turn[1],limitsRef.current);else if(e.key===HOME_KEY){zoomGoal.current=null;camera.current=defaultCamera(terrainRef.current);}else return;e.preventDefault();redraw(v=>v+1);};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[view]);
 if(error)return <div role="alert" className="rendererror">3D renderer unavailable: {error}. Enable WebGL 2 and reload.</div>;

 const local=(e:{clientX:number;clientY:number}):Point=>{const r=canvas.current!.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};};
 /** The ground under a canvas pixel, in a scratch point that the next call overwrites; null if the pixel sees no ground. */
 const toGround=(p:Point)=>groundAt(p,camera.current,view(),cursorGround.current);
 const moved=(d:Drag)=>Math.hypot(d.current.x-d.start.x,d.current.y-d.start.y)>DRAG_THRESHOLD;

 const down=(e:PointerEvent<HTMLCanvasElement>)=>{if(e.button!==0&&e.button!==1)return;if(e.button===1)e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);const p=local(e);const g=toGround(p);drag.current={mode:e.button===1?(e.shiftKey?'orbit':'pan'):placement?'place':'select',button:e.button,start:p,current:p,ground:g&&{x:g.x,y:g.y}};redraw(v=>v+1);};
 const move=(e:PointerEvent<HTMLCanvasElement>)=>{const p=local(e),d=drag.current;hover.current=p;if(d){const v=view();if(d.mode==='pan')panCamera(camera.current,d.current.x-p.x,d.current.y-p.y,v,p.x-v.width/2,p.y-v.height/2,limitsRef.current);else if(d.mode==='orbit')orbitCamera(camera.current,(d.current.x-p.x)*ORBIT_YAW_RATE,(p.y-d.current.y)*ORBIT_PITCH_RATE,limitsRef.current);d.current=p;}redraw(v=>v+1);};
 const up=(e:PointerEvent<HTMLCanvasElement>)=>{const d=drag.current;if(!d||e.button!==d.button)return;drag.current=null;d.current=local(e);const end=toGround(d.current);
  if(d.mode==='place'){if(end){if(placement?.spacing&&moved(d)&&d.ground)onPlaceLine(d.ground.x,d.ground.y,end.x,end.y);else onPlace(end.x,end.y);}}
  else if(d.mode==='select'){if(moved(d))onAreaSelect(marqueeContains(d.start,d.current,camera.current,view()),e.shiftKey);else if(end){const hit=scene.current?.pick(d.current.x,d.current.y);onSelect(end.x,end.y,e.shiftKey,hit?.team==='blue'?hit.id:-1);}}
  redraw(v=>v+1);};
 const cancelDrag=()=>{drag.current=null;redraw(v=>v+1);};
 const context=(e:{preventDefault:()=>void;clientX:number;clientY:number})=>{e.preventDefault();if(drag.current)return;if(placement){onCancelPlacement();return;}const g=toGround(local(e));if(g)onCommand(g.x,g.y);};

 const d=drag.current;let overlay=null;
 if(d?.mode==='select'&&moved(d))overlay=<rect className="marquee" x={Math.min(d.start.x,d.current.x)} y={Math.min(d.start.y,d.current.y)} width={Math.abs(d.current.x-d.start.x)} height={Math.abs(d.current.y-d.start.y)}/>;
 else if(placement&&(d?.mode==='place'||(!d&&hover.current))){
  const cursor=d?d.current:hover.current!,end=toGround(cursor),laying=!!(d&&placement.spacing&&moved(d)&&d.ground);
  if(end){
   const sites=laying?lineSites(d!.start,cursor,placement.spacing!,camera.current,view()):[{x:end.x,y:end.y}];
   const errors=sites.map(s=>placement.check(s.x,s.y)),radius=placement.spacing?10:28,valid=errors.filter(x=>!x).length;
   // Each site's footprint is a ground circle seen in perspective: an outline that follows the slope, not a fixed pixel radius.
   const outlines=sites.map(s=>footprintOutline(s.x,s.y,radius,OUTLINE_POINTS,camera.current,view(),outline.current)?Array.from({length:OUTLINE_POINTS},(_,k)=>`${outline.current[k*2].toFixed(1)},${outline.current[k*2+1].toFixed(1)}`).join(' '):null);
   const first=groundToCanvas(sites[0].x,sites[0].y,camera.current,view(),{x:0,y:0}),last=groundToCanvas(sites[sites.length-1].x,sites[sites.length-1].y,camera.current,view(),siteScreen.current);
   const label=laying&&valid?`${valid} / ${sites.length} SEGMENTS · +◆ ${(valid-1)*placement.cost}`:errors.find(Boolean)??(placement.spacing?'CLICK TO PLACE · DRAG TO LAY LINE':'CLICK TO PLACE');
   overlay=<>{laying&&first&&last&&<line className="layline" x1={first.x} y1={first.y} x2={last.x} y2={last.y}/>}
    {outlines.map((points,i)=>points&&<polygon key={i} className={errors[i]?'site bad':'site ok'} points={points}/>)}
    <text className={errors.every(Boolean)?'sitelabel bad':'sitelabel'} x={cursor.x+16} y={cursor.y-14}>{label}</text></>;
  }
 }
 const {width:w,height:h}=view(),mode=d?.mode==='pan'||d?.mode==='orbit'?'panning':placement?'placing':'';
 return <>
  <canvas ref={canvas} className={mode} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancelDrag} onLostPointerCapture={cancelDrag} onPointerLeave={()=>{hover.current=null;}} onContextMenu={context} onAuxClick={e=>e.preventDefault()}/>
  <svg className="overlay" width={w} height={h} aria-hidden="true">{overlay}</svg>
  <div className="camctl" role="toolbar" aria-label="Camera controls">
   {([['←','Pan left',-1,0],['→','Pan right',1,0],['↑','Pan up',0,-1],['↓','Pan down',0,1]] as const).map(([glyph,label,x,y])=><button key={label} title={`${label} (arrow keys / middle-drag)`} aria-label={label} onClick={()=>panCamera(camera.current,x*PAN_STEP*panSpeed,y*PAN_STEP*panSpeed,view(),0,0,limitsRef.current)}>{glyph}</button>)}
   <span className="sep"/>
   <button title="Zoom in (mouse wheel)" aria-label="Zoom in" onClick={()=>requestZoom(ZOOM_STEP)}>+</button>
   <button title="Zoom out (mouse wheel)" aria-label="Zoom out" onClick={()=>requestZoom(1/ZOOM_STEP)}>−</button>
   <span className="sep"/>
   <button title="Rotate left (Q)" aria-label="Rotate left" onClick={()=>orbitCamera(camera.current,-ROTATE_STEP,0,limitsRef.current)}>⟲</button>
   <button title="Rotate right (E)" aria-label="Rotate right" onClick={()=>orbitCamera(camera.current,ROTATE_STEP,0,limitsRef.current)}>⟳</button>
   <button title="Tilt up, look flatter (Page Up / Shift + middle-drag)" aria-label="Tilt up" onClick={()=>orbitCamera(camera.current,0,-TILT_STEP,limitsRef.current)}>◢</button>
   <button title="Tilt down, look from above (Page Down / Shift + middle-drag)" aria-label="Tilt down" onClick={()=>orbitCamera(camera.current,0,TILT_STEP,limitsRef.current)}>◥</button>
   <button title="Reset view (Home)" aria-label="Reset view" onClick={()=>{zoomGoal.current=null;camera.current=defaultCamera(terrainRef.current);}}>⌂</button>
  </div>
 </>;
}
