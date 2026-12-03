import {MAX_ZOOM,clampCamera,defaultCamera,minZoomFor,panCamera,projectPoint,screenToGround,surfaceHeight,zoomCamera,type View} from '../render/Camera';
import {useCallback,useEffect,useRef,useState,type PointerEvent} from 'react';
import {lineSegments,type Actor,type OreField} from '../game/engine';
import {type Projectile,type ImpactEffect} from '../game/combat';
import {openScene,type PresentedScene,type Presentation} from './presentation';

/** Active build order: `spacing` is set for line infrastructure (drag to lay); `check` returns why a site is invalid, or null. */
export interface Placement {spacing?:number;cost:number;check:(x:number,y:number)=>string|null}
type Point={x:number;y:number};
type Drag={mode:'select'|'pan'|'place';button:number;start:Point;current:Point;ground:Point};
const PAN_STEP=120,DRAG_THRESHOLD=6,ZOOM_STEP=1.25,WHEEL_RATE=.0015,ZOOM_EASE_MS=90;
const panKeys:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};

export default function World({presentation,simulationTime,actors,visionSources,explored,oreFields,projectiles,effects,placement,panSpeed=1,zoomSpeed=1,smoothZoom=true,active=true,onSelect,onCommand,onAreaSelect,onPlace,onPlaceLine,onCancelPlacement}:{presentation:Presentation;simulationTime:number;actors:Actor[];projectiles:Projectile[];effects:ImpactEffect[];visionSources:{x:number;y:number;radius:number}[];explored:(x:number,y:number)=>boolean;oreFields:OreField[];placement:Placement|null;panSpeed?:number;zoomSpeed?:number;smoothZoom?:boolean;active?:boolean;onSelect:(x:number,y:number,add:boolean,id?:number)=>void;onCommand:(x:number,y:number)=>void;onAreaSelect:(contains:(x:number,y:number)=>boolean,add:boolean)=>void;onPlace:(x:number,y:number)=>void;onPlaceLine:(x0:number,y0:number,x1:number,y1:number)=>void;onCancelPlacement:()=>void}){
 const presentationRef=useRef(presentation),scene=useRef<PresentedScene|null>(null);presentationRef.current=presentation;
 const simulationTimeRef=useRef(simulationTime);simulationTimeRef.current=simulationTime;
 const camera=useRef(defaultCamera()),meshTime=useRef(0);
 const [error,setError]=useState<string|null>(null);
 const [,redraw]=useState(0);
 const canvas=useRef<HTMLCanvasElement>(null),actorsRef=useRef(actors),visionRef=useRef(visionSources),oreRef=useRef(oreFields),projectileRef=useRef(projectiles),effectRef=useRef(effects);
 const drag=useRef<Drag|null>(null),hover=useRef<Point|null>(null),exploredRef=useRef(explored),smoothRef=useRef(smoothZoom);
 /** Pending eased zoom: target level and the screen anchor (relative to view centre) to zoom about. */
 const zoomGoal=useRef<{zoom:number;sx:number;sy:number}|null>(null);
 exploredRef.current=explored;smoothRef.current=smoothZoom;
 const panSpeedRef=useRef(panSpeed),zoomSpeedRef=useRef(zoomSpeed);panSpeedRef.current=panSpeed;zoomSpeedRef.current=zoomSpeed;
 const activeRef=useRef(active);activeRef.current=active;
 const view=useCallback(():View=>({width:canvas.current?.clientWidth||1,height:canvas.current?.clientHeight||1}),[]);
 /** Zoom by `factor` about a screen anchor; eased over a few frames when smooth zoom is on, so wheel notches don't snap. */
 const requestZoom=useCallback((factor:number,sx=0,sy=0)=>{const base=zoomGoal.current?.zoom??camera.current.zoom,zoom=Math.max(minZoomFor(view()),Math.min(MAX_ZOOM,base*factor));if(smoothRef.current)zoomGoal.current={zoom,sx,sy};else{zoomGoal.current=null;zoomCamera(camera.current,zoom/camera.current.zoom,sx,sy,view());}},[view]);
 const stepCamera=useCallback((dt:number)=>{const goal=zoomGoal.current,c=camera.current;if(goal){const remaining=Math.log(goal.zoom/c.zoom),k=Math.abs(remaining)<.002?1:1-Math.exp(-dt/ZOOM_EASE_MS);zoomCamera(c,Math.exp(remaining*k),goal.sx,goal.sy,view());if(k===1)zoomGoal.current=null;}clampCamera(c,view());},[view]);
 actorsRef.current=actors;visionRef.current=visionSources;oreRef.current=oreFields;projectileRef.current=projectiles;effectRef.current=effects;
 useEffect(()=>{let opened:PresentedScene;try{opened=openScene(canvas.current!);}catch(e){setError(String(e));return;}scene.current=opened;let raf=0,last=performance.now();const draw=(t:number)=>{const dt=Math.min(100,t-last);last=t;stepCamera(dt);meshTime.current=t;opened.draw(presentationRef.current,{actors:actorsRef.current,projectiles:projectileRef.current,effects:effectRef.current,vision:visionRef.current,ore:oreRef.current,simulationTime:simulationTimeRef.current,explored:exploredRef.current},t,camera.current);raf=requestAnimationFrame(draw);};raf=requestAnimationFrame(draw);return()=>{cancelAnimationFrame(raf);scene.current=null;opened.dispose();};},[stepCamera]);
 // Native non-passive listener: React's wheel handler is passive, so it cannot stop the page scrolling while zooming.
 // Line-based wheel deltas (Firefox) are scaled to ~33px per line.
 useEffect(()=>{const el=canvas.current;if(!el)return;const wheel=(e:WheelEvent)=>{e.preventDefault();const r=el.getBoundingClientRect(),delta=e.deltaY*(e.deltaMode===1?33:1);requestZoom(Math.exp(-delta*WHEEL_RATE*zoomSpeedRef.current),e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2);};el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel);},[requestZoom]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{const step=panKeys[e.key];if(!step||!activeRef.current||e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement)return;e.preventDefault();panCamera(camera.current,step[0]*PAN_STEP*panSpeedRef.current,step[1]*PAN_STEP*panSpeedRef.current,view());redraw(v=>v+1);};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[view]);
 if(error)return <div role="alert" className="rendererror">3D renderer unavailable: {error}. Enable WebGL 2 and reload.</div>;

 const size=()=>({w:canvas.current?.clientWidth??0,h:canvas.current?.clientHeight??0});
 const local=(e:{clientX:number;clientY:number}):Point=>{const r=canvas.current!.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};};
 const toGround=(p:Point)=>{const {w,h}=size();return screenToGround(p.x-w/2,p.y-h/2,camera.current,true);};
 const toScreen=(x:number,y:number):Point=>{const {w,h}=size(),p=projectPoint(x,y,surfaceHeight(x,y),camera.current);return {x:p.x+w/2,y:p.y+h/2};};
 const moved=(d:Drag)=>Math.hypot(d.current.x-d.start.x,d.current.y-d.start.y)>DRAG_THRESHOLD;

 const down=(e:PointerEvent<HTMLCanvasElement>)=>{if(e.button!==0&&e.button!==1)return;if(e.button===1)e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);const p=local(e);drag.current={mode:e.button===1?'pan':placement?'place':'select',button:e.button,start:p,current:p,ground:toGround(p)};redraw(v=>v+1);};
 const move=(e:PointerEvent<HTMLCanvasElement>)=>{const p=local(e),d=drag.current;hover.current=p;if(d){if(d.mode==='pan')panCamera(camera.current,d.current.x-p.x,d.current.y-p.y,view());d.current=p;}redraw(v=>v+1);};
 const up=(e:PointerEvent<HTMLCanvasElement>)=>{const d=drag.current;if(!d||e.button!==d.button)return;drag.current=null;d.current=local(e);const end=toGround(d.current);
  if(d.mode==='place'){if(placement?.spacing&&moved(d))onPlaceLine(d.ground.x,d.ground.y,end.x,end.y);else onPlace(end.x,end.y);}
  else if(d.mode==='select'){if(moved(d)){const x0=Math.min(d.start.x,d.current.x),x1=Math.max(d.start.x,d.current.x),y0=Math.min(d.start.y,d.current.y),y1=Math.max(d.start.y,d.current.y);onAreaSelect((x,y)=>{const s=toScreen(x,y);return s.x>=x0&&s.x<=x1&&s.y>=y0&&s.y<=y1;},e.shiftKey);}else{const {w,h}=size(),hit=scene.current?.pick(d.current.x-w/2,d.current.y-h/2,camera.current,meshTime.current);onSelect(end.x,end.y,e.shiftKey,hit?.team==='blue'?hit.id:-1);}}
  redraw(v=>v+1);};
 const cancelDrag=()=>{drag.current=null;redraw(v=>v+1);};
 const context=(e:{preventDefault:()=>void;clientX:number;clientY:number})=>{e.preventDefault();if(drag.current)return;if(placement){onCancelPlacement();return;}const g=toGround(local(e));onCommand(g.x,g.y);};

 const d=drag.current;let overlay=null;
 if(d?.mode==='select'&&moved(d))overlay=<rect className="marquee" x={Math.min(d.start.x,d.current.x)} y={Math.min(d.start.y,d.current.y)} width={Math.abs(d.current.x-d.start.x)} height={Math.abs(d.current.y-d.start.y)}/>;
 else if(placement&&(d?.mode==='place'||(!d&&hover.current))){
  const cursor=d?d.current:hover.current!,end=toGround(cursor),laying=!!(d&&placement.spacing&&moved(d));
  const sites=laying?lineSegments(d!.ground.x,d!.ground.y,end.x,end.y,placement.spacing!):[end];
  const errors=sites.map(s=>placement.check(s.x,s.y)),points=sites.map(s=>toScreen(s.x,s.y));
  const radius=(placement.spacing?10:28)*camera.current.zoom,valid=errors.filter(x=>!x).length;
  const label=laying&&valid?`${valid} / ${sites.length} SEGMENTS · +◆ ${(valid-1)*placement.cost}`:errors.find(Boolean)??(placement.spacing?'CLICK TO PLACE · DRAG TO LAY LINE':'CLICK TO PLACE');
  overlay=<>{laying&&<line className="layline" x1={points[0].x} y1={points[0].y} x2={points[points.length-1].x} y2={points[points.length-1].y}/>}
   {points.map((p,i)=><circle key={i} className={errors[i]?'site bad':'site ok'} cx={p.x} cy={p.y} r={radius}/>)}
   <text className={errors.every(Boolean)?'sitelabel bad':'sitelabel'} x={cursor.x+16} y={cursor.y-14}>{label}</text></>;
 }
 const {w,h}=size(),mode=d?.mode==='pan'?'panning':placement?'placing':'';
 return <>
  <canvas ref={canvas} className={mode} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancelDrag} onLostPointerCapture={cancelDrag} onPointerLeave={()=>{hover.current=null;}} onContextMenu={context} onAuxClick={e=>e.preventDefault()}/>
  <svg className="overlay" width={w} height={h} aria-hidden="true">{overlay}</svg>
  <div className="camctl" role="toolbar" aria-label="Camera controls">
   {([['←','Pan left',-1,0],['→','Pan right',1,0],['↑','Pan up',0,-1],['↓','Pan down',0,1]] as const).map(([glyph,label,x,y])=><button key={label} title={`${label} (arrow keys / middle-drag)`} aria-label={label} onClick={()=>panCamera(camera.current,x*PAN_STEP*panSpeed,y*PAN_STEP*panSpeed,view())}>{glyph}</button>)}
   <span className="sep"/>
   <button title="Zoom in (mouse wheel)" aria-label="Zoom in" onClick={()=>requestZoom(ZOOM_STEP)}>+</button>
   <button title="Zoom out (mouse wheel)" aria-label="Zoom out" onClick={()=>requestZoom(1/ZOOM_STEP)}>−</button>
   <span className="sep"/>
   <button title="Rotate left" aria-label="Rotate left" onClick={()=>{camera.current.rotation-=Math.PI/12;}}>⟲</button>
   <button title="Rotate right" aria-label="Rotate right" onClick={()=>{camera.current.rotation+=Math.PI/12;}}>⟳</button>
   <button title="Reset view" aria-label="Reset view" onClick={()=>{zoomGoal.current=null;camera.current=defaultCamera();}}>⌂</button>
  </div>
 </>;
}
