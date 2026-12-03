import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import World from './World';
import Menu,{type MenuMode} from './Menu';
import UnitCard from './UnitCard';
import {GameEngine,catalog,lineKinds,type Kind,type Domain} from '../game/engine';
import {setTerrain} from '../game/terrain';
import {guideBaseline,guideSteps,type GuideProgress} from './guide';
import {advanceFrame,issueMove,presentationOf} from './presentation';
import {newCampaignEngine,newSandboxEngine,SIZE_LABEL} from './newGame';
import type {MapSize} from '../game/world';
import {loadCampaign,loadOptions,saveCampaign,saveInfo,saveOptions,type Options} from './storage';

const domains:Domain[]=['structure','infrastructure','infantry','vehicle','aircraft','naval'];
const names:Record<Domain,string>={structure:'BASE',infrastructure:'INFRA',infantry:'TROOPS',vehicle:'LAND',aircraft:'AIR',naval:'NAVAL'};
const glyph:Record<Domain,string>={structure:'▦',infrastructure:'⌗',infantry:'♟',vehicle:'▰',aircraft:'✈',naval:'⚓︎'};
const tabHelp:Record<Domain,string>={
 structure:'Base structures: click a card, then click the map inside your command radius.',
 infrastructure:'Infrastructure: click a card, then click to place one piece or drag to lay roads, walls and conduits.',
 infantry:'Infantry train at the Barracks and deploy beside it.',
 vehicle:'Vehicles roll out of the Vehicle Works.',
 aircraft:'Aircraft need an Air Command.',
 naval:'Ships need a Naval Yard on the southern coast.',
};
const clock=(ms:number)=>`${Math.floor(ms/60000).toString().padStart(2,'0')}:${Math.floor(ms/1000%60).toString().padStart(2,'0')}`;

export default function App(){
 const [engine,setEngine]=useState(()=>new GameEngine());
 const [gameId,setGameId]=useState(0);
 const [screen,setScreen]=useState<'title'|'game'>('title');
 const [menu,setMenu]=useState<MenuMode|null>('title');
 const [notice,setNotice]=useState<string|null>(null);
 const [options,setOptions]=useState<Options>(loadOptions);
 const [paused,setPaused]=useState(false);
 const [tab,setTab]=useState<Domain>('structure');
 const [hoverKind,setHoverKind]=useState<Kind|null>(null);
 const [guideOpen,setGuideOpen]=useState(false);
 const [,refresh]=useState(0);
 const progress=useRef<GuideProgress>({selected:false,commanded:false});
 const [baseline,setBaseline]=useState(()=>guideBaseline(engine));
 const halted=paused||menu!==null;
 /** Render-side poses and the banked fraction of a step; one per engine, so a new or loaded game never inherits poses (ADR-0022). */
 const presentation=useMemo(()=>presentationOf(engine),[engine]);
 const move=(x:number,y:number)=>issueMove(engine,presentation,x,y);

 /** Swap in a new or loaded campaign: fresh camera (World remount), guide and HUD state. */
 const startGame=(next:GameEngine)=>{setTerrain(next.terrain);setEngine(next);setGameId(v=>v+1);setBaseline(guideBaseline(next));progress.current={selected:false,commanded:false};setPaused(false);setHoverKind(null);setScreen('game');setMenu(null);setNotice(null);};
 const newCampaign=()=>startGame(newCampaignEngine());
 const newSandbox=(size:MapSize)=>startGame(newSandboxEngine(undefined,size));
 const loadSaved=()=>{const next=new GameEngine(),result=loadCampaign(next);if(result==='loaded')startGame(next);else setNotice(result==='missing'?'No saved campaign found.':'The saved campaign is corrupt or from an incompatible build.');};
 const save=useCallback(()=>{if(engine.sandbox){engine.message='Sandbox sessions are not saved.';setNotice('Sandbox sessions are not saved.');refresh(v=>v+1);return;}const ok=saveCampaign(engine);engine.message=ok?'Campaign saved locally, including every unit career record.':'Save failed: browser storage is unavailable or full.';setNotice(ok?'Campaign saved.':'Save failed: browser storage is unavailable or full.');refresh(v=>v+1);},[engine]);
 const changeOptions=(o:Options)=>{setOptions(o);saveOptions(o);};

 // Simulation loop (ADR-0021): whole SIM_STEP_MS steps only. The banked remainder lives in `presentation`, so it survives
 // pause, menus and speed changes and alpha resumes where it froze; only the frame clock restarts with the effect.
 useEffect(()=>{
  if(screen!=='game')return;
  let frame=0,last=performance.now();
  const loop=(now:number)=>{advanceFrame(engine,presentation,now-last,options.gameSpeed,halted);last=now;refresh(v=>v+1);frame=requestAnimationFrame(loop);};
  frame=requestAnimationFrame(loop);return()=>cancelAnimationFrame(frame);
 },[engine,presentation,screen,halted,options.gameSpeed]);

 useEffect(()=>{
  if(screen!=='game')return;
  const key=(e:KeyboardEvent)=>{
   if(e.key==='Escape'){if(engine.placement)engine.cancelPlacement();else{setNotice(null);setMenu(m=>m?null:'pause');}return;}
   if(menu)return;
   if(e.code==='Space'){e.preventDefault();setPaused(v=>!v);}
   else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();save();}
   else if(e.key.toLowerCase()==='a'&&!e.ctrlKey&&!e.metaKey){engine.selectAll();}
  };
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[engine,screen,menu,save]);

 const menuView=menu&&<Menu mode={menu} save={saveInfo()} canSave={!engine.sandbox} notice={notice} options={options} onNew={newCampaign} onSandbox={newSandbox} onLoad={loadSaved} onSave={save} onResume={()=>setMenu(null)} onQuit={()=>{setScreen('title');setMenu('title');setNotice(null);}} onOptions={changeOptions}/>;
 if(screen==='title')return <main className="shell titleshell">{menuView}</main>;

 const actors=engine.actors,chosen=actors.filter(a=>a.selected),placing=engine.placement;
 if(chosen.some(a=>a.team==='blue'))progress.current.selected=true;
 const items=(Object.keys(catalog) as Kind[]).filter(k=>catalog[k].domain===tab&&(engine.sandbox||k!=='command'));
 const req=(k:Kind)=>catalog[k].requires?catalog[catalog[k].requires!].label:null;
 const steps=guideSteps(engine,progress.current,baseline),current=steps.find(s=>!s.done),doneCount=steps.filter(s=>s.done).length;
 const info=hoverKind&&catalog[hoverKind];
 const outcome=engine.battleResult;

 return <main className="shell">
  <header className="top">
   <div className="brand"><div className="sigil">IF</div><div><strong>IRONFRONT</strong><small>JOINT OPERATIONS COMMAND // BUILD 1.6.0</small></div></div>
   <div className="status">
    <span className={paused?'paused':''}><i className={`dot ${paused?'amber':'green'}`}/> {paused?'SIMULATION PAUSED':'THEATER ACTIVE'}</span>
    {engine.sandbox?<span>SANDBOX // {SIZE_LABEL[engine.size]} // TERRAIN #{engine.terrainSeed}</span>:<><span>OPERATION: IRON VALLEY // {engine.battleNumber}</span><span>CAMPAIGN WINS {engine.campaignWins}</span></>}
    {options.gameSpeed!==1&&<span>SPEED {options.gameSpeed}×</span>}
   </div>
   <button className="pause" onClick={()=>setPaused(!paused)} title="Pause or resume (Space)">{paused?'▶ RESUME':'Ⅱ PAUSE'}</button>
   <button className="pause" onClick={()=>{setNotice(null);setMenu('pause');}} title="Menu: save, load, options (Esc)">☰ MENU</button>
  </header>
  <section className="resourcebar">
   <div title="Spent on structures and units. Harvesters earn more by delivering ore to a refinery."><small>REQUISITION CREDITS</small><strong className="money">◆ {engine.sandbox?'∞ UNLIMITED':engine.credits.toLocaleString()}</strong></div>
   <div title="Structures draw power. Below 100%, powered defenses, radar and repair shut down."><small>POWER GRID</small><strong className={!engine.powerOnline?'danger':''}>ϟ {engine.sandbox?'UNLIMITED':`${engine.powerGeneration} GEN / ${engine.powerUse} USE`} {!engine.powerOnline?'// BROWNOUT — BUILD POWER':'// ONLINE'}</strong><div className="meter"><span style={{width:`${engine.sandbox?100:Math.min(100,engine.powerGeneration/Math.max(1,engine.powerUse)*100)}%`}}/></div></div>
   <div><small>FORCE STRENGTH</small><strong>{actors.filter(a=>a.team==='blue'&&catalog[a.kind].speed>0&&a.hp>0).length} FRIENDLY UNITS</strong></div>
   <div><small>ELAPSED</small><strong>{clock(engine.tick)}</strong></div>
  </section>
  <section className="layout">
   <div className="battle">
    <div className="battlehead"><span><b>◈</b> THEATER MAP / {engine.sandbox?'SANDBOX':'IRON VALLEY'}</span><span>SECTOR 07 <em className={halted?'paused':''}>● {halted?'PAUSED':'LIVE SIMULATION'}</em></span></div>
    <div className="worldwrap">
     <World key={gameId} presentation={presentation} terrain={engine.terrain} simulationTime={engine.tick} actors={engine.visibleActors} projectiles={engine.visibleProjectiles} effects={engine.visibleEffects} visionSources={engine.visionSources} explored={(x,y)=>engine.isExplored(x,y)} oreFields={engine.oreFields.filter(f=>engine.isExplored(f.x,f.y))}
      panSpeed={options.panSpeed} zoomSpeed={options.zoomSpeed} smoothZoom={options.smoothZoom} active={menu===null}
      placement={placing?{spacing:lineKinds[placing],cost:catalog[placing].cost,check:(x,y)=>engine.placementError(placing,x,y)}:null}
      onSelect={(x,y,add,id)=>{if(id!==undefined)engine.selectById(id,add);else engine.selectAt(x,y,add);refresh(v=>v+1);}}
      onCommand={(x,y)=>{if(engine.actors.some(a=>a.selected&&a.team==='blue'&&catalog[a.kind].speed>0))progress.current.commanded=true;move(x,y);}}
      onAreaSelect={(contains,add)=>engine.selectInArea(contains,add)} onPlace={(x,y)=>engine.place(x,y)} onPlaceLine={(x0,y0,x1,y1)=>engine.placeLine(x0,y0,x1,y1)} onCancelPlacement={()=>engine.cancelPlacement()}/>
     <div className="maptag">N ↑</div>
     <div className="hint">{placing?(engine.sandbox?'LMB PLACE (REPEATS)':'LMB PLACE')+(lineKinds[placing]?' · DRAG TO LAY LINE':'')+(engine.sandbox?' · RMB / ESC STOP':' · RMB / ESC CANCEL'):'DRAG SELECT · SHIFT ADD · RMB MOVE · WHEEL ZOOM · MMB/ARROWS PAN · ESC MENU'}</div>
     {outcome&&<div className="outcome" role="alertdialog" aria-label={outcome==='blue'?'Operation complete':'Operation failed'}>
      <h2 className={outcome==='blue'?'win':'loss'}>{outcome==='blue'?'OPERATION COMPLETE':'OPERATION FAILED'}</h2>
      <p>{outcome==='blue'?'The hostile command is destroyed. Your surviving units keep their rank for the next operation.':'Your headquarters has fallen.'}</p>
      <div>{outcome==='blue'?<>
        <button className="menubutton primary" onClick={()=>{engine.nextBattle();setBaseline(guideBaseline(engine));refresh(v=>v+1);}}><span>DEPLOY NEXT OPERATION</span></button>
        <button className="menubutton" onClick={save}><span>SAVE CAMPAIGN</span></button>
       </>:<>
        <button className="menubutton primary" disabled={!saveInfo()} onClick={loadSaved}><span>LOAD LAST SAVE</span></button>
        <button className="menubutton" onClick={newCampaign}><span>NEW CAMPAIGN</span></button>
       </>}</div>
     </div>}
    </div>
    <div className={`alert${placing?' building':''}`}><span>{placing?'BUILD MODE':'COMMAND INTEL'}</span>{engine.message}</div>
   </div>
   <aside className="sidebar">
    {engine.sandbox&&<section className="guide sandboxcard" aria-label="Sandbox tools">
     <div className="guidehead"><small>SANDBOX · {SIZE_LABEL[engine.size]} · TERRAIN #{engine.terrainSeed}</small><strong>Build anything, anywhere</strong></div>
     <p>Pick a card, then click the map as often as you like. RMB or Esc stops placing.</p>
     <div className="sandboxrow"><span>PLACE AS</span><div className="segmented" role="radiogroup" aria-label="Place as">{(['blue','red'] as const).map(t=><button key={t} role="radio" aria-checked={engine.placementTeam===t} className={engine.placementTeam===t?'on':''} onClick={()=>{engine.placementTeam=t;refresh(v=>v+1);}}>{t==='blue'?'FRIENDLY':'HOSTILE'}</button>)}</div>
      <button className="pause" onClick={()=>newSandbox(engine.size)} title="Generate a new random battlefield of the same size">NEW TERRAIN</button></div>
    </section>}
    {!engine.sandbox&&options.showGuide&&current&&<section className={`guide${guideOpen?' open':''}`} aria-label="Mission guide">
     <button className="guidehead" onClick={()=>setGuideOpen(!guideOpen)} aria-expanded={guideOpen}>
      <small>NEXT OBJECTIVE · {doneCount}/{steps.length}</small><span className="guidetoggle">{guideOpen?'▾':'▸'}</span>
      <strong>{current.title}</strong>
     </button>
     <p>{current.hint}</p>
     {guideOpen&&<ol>{steps.map(s=><li key={s.id} className={s.done?'done':s===current?'current':''}>{s.done?'✓':s===current?'▸':'·'} {s.title}</li>)}</ol>}
    </section>}
    <div className="paneltitle">FORCE GENERATION <span>{engine.buildQueue.length.toString().padStart(2,'0')} QUEUED</span></div>
    <div className="tabs">{domains.map(d=><button key={d} className={tab===d?'active':''} onClick={()=>setTab(d)} title={names[d]} aria-pressed={tab===d}>{glyph[d]}<small>{names[d]}</small></button>)}</div>
    <div className="buildgrid" onMouseLeave={()=>setHoverKind(null)}>{items.map(k=>{const s=catalog[k],ready=engine.prerequisites(k),locked=!ready||engine.credits<s.cost;
     return <button className={`build${placing===k?' active':''}`} key={k} onClick={()=>{engine.buy(k);refresh(v=>v+1);}} onMouseEnter={()=>setHoverKind(k)} onFocus={()=>setHoverKind(k)} disabled={locked} aria-describedby="buildinfo">
      <span className="buildicon">{glyph[tab]}</span><span className="buildname">{s.label}</span><small>◆ {s.cost.toLocaleString()}</small>
      {!ready?<i className="lock">LOCKED</i>:engine.credits<s.cost&&<i className="lock">NO FUNDS</i>}
     </button>;})}</div>
    <div className="buildinfo" id="buildinfo">{info?<><b>{info.label}</b> {info.description}{req(hoverKind!)&&<em className={engine.prerequisites(hoverKind!)?'':'need'}> Requires {req(hoverKind!)}.</em>}</>:engine.sandbox?'Sandbox: click a card, then click the map to place it instantly. Placement repeats until RMB or Esc.':tabHelp[tab]}</div>
    <div className="queue"><div className="paneltitle">PRODUCTION QUEUE</div>{engine.buildQueue.length?engine.buildQueue.slice(0,4).map((q,i)=><div className="queueitem" key={i}><span>{catalog[q.kind].label}</span><div className="meter"><span style={{width:`${(1-q.remaining/q.total)*100}%`}}/></div><small>{Math.ceil(q.remaining/1000)}s</small></div>):<div className="empty compact">{engine.sandbox?'Sandbox units deploy instantly where you click.':'Nothing training. Pick a unit in TROOPS, LAND, AIR or NAVAL.'}</div>}</div>
    <div className="selection">
     <div className="paneltitle">UNIT / STRUCTURE INSPECTOR <span>{chosen.length.toString().padStart(2,'0')}</span></div>
     {chosen.length?<>{chosen.slice(0,4).map(a=><UnitCard key={a.id} actor={a} engine={engine}/>)}{chosen.length>4&&<div className="empty compact">+{chosen.length-4} MORE SELECTED · SHOWING FIRST 4</div>}</>
      :<div className="empty compact">Nothing selected. Click a unit or drag a box on the map to inspect health, veterancy and kills.</div>}
    </div>
    <div className="orders"><div className="paneltitle">TACTICAL ORDERS</div>
     <button title="Select all combat forces" onClick={()=>engine.selectAll()}>SELECT ALL <kbd>A</kbd></button>
     <button title="Move selected forces to the central ridge" onClick={()=>move(610,440)}>TO RIDGE</button>
     <button title="Embark selected infantry into adjacent transports" onClick={()=>{engine.loadSelected();refresh(v=>v+1);}}>EMBARK</button>
     <button title="Disembark troops from selected transports" onClick={()=>{engine.unloadSelected();refresh(v=>v+1);}}>DISEMBARK</button>
     <button title={engine.sandbox?'Sandbox sessions are not saved':'Quick-save the campaign'} disabled={engine.sandbox} onClick={save}>SAVE <kbd>CTRL+S</kbd></button>
     <button title="Cancel the pending build and refund it" disabled={!placing} onClick={()=>{engine.cancelPlacement();refresh(v=>v+1);}}>CANCEL BUILD <kbd>ESC</kbd></button>
    </div>
   </aside>
  </section>
  <footer><span>IRONFRONT RTS // COMBINED ARMS PROTOTYPE</span><span>SIMULATION LOCAL · ORIGINAL FICTIONAL SETTING</span><span>BUILD 1.6.0</span></footer>
  {menuView}
 </main>;
}
