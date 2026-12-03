import {useState,type ReactNode} from 'react';
import {optionChoices,type Options,type SaveInfo} from './storage';
import type {MapSize} from '../game/world';
import {OFFERED_SIZES,SIZE_LABEL,sizeDimensions} from './newGame';

/** Title screen and in-game pause menu share one component: the title offers New/Continue, the pause menu Resume/Save/Quit. */
export type MenuMode='title'|'pause';
type Page='main'|'options'|'help';

export interface MenuProps {
 mode:MenuMode;save:SaveInfo|null;canSave:boolean;notice:string|null;options:Options;
 onNew:()=>void;onSandbox:(size:MapSize)=>void;
 /** Sandbox sizes to offer; the first is the default. One size shows no choice. */
 sizes?:readonly MapSize[];onLoad:()=>void;onSave:()=>void;onResume:()=>void;onQuit:()=>void;onOptions:(o:Options)=>void;
}

const describeSave=(s:SaveInfo)=>[s.battleNumber!==undefined&&`OPERATION ${s.battleNumber}`,s.campaignWins!==undefined&&`${s.campaignWins} WINS`,s.savedAt!==undefined&&new Date(s.savedAt).toLocaleString()].filter(Boolean).join(' · ')||'SAVED CAMPAIGN';

export default function Menu(props:MenuProps){
 const [page,setPage]=useState<Page>('main');
 const sizes=props.sizes??OFFERED_SIZES,[picked,setPicked]=useState<MapSize>(sizes[0]),size=sizes.includes(picked)?picked:sizes[0];
 const {mode,save,notice}=props,title=mode==='title';
 const body=page==='options'?<OptionsPage options={props.options} onChange={props.onOptions}/>:page==='help'?<HowToPlay/>:
  <nav className="menulist" aria-label={title?'Main menu':'Pause menu'}>
   {title?<>
    <MenuButton primary onClick={props.onNew} detail="Start Operation 1 with a fresh base">NEW CAMPAIGN</MenuButton>
    <MenuButton onClick={props.onLoad} disabled={!save} detail={save?describeSave(save):'No saved campaign on this device'}>CONTINUE CAMPAIGN</MenuButton>
    <MenuButton onClick={()=>props.onSandbox(size)} detail={`Random terrain, empty map, unlimited credits, everything unlocked${sizes.length>1?` · ${SIZE_LABEL[size]} ${sizeDimensions(size)}`:''}`}>SANDBOX</MenuButton>
    {sizes.length>1&&<div className="optionrow sizerow"><div><b>SANDBOX MAP SIZE</b><small>Larger maps are wider and hold more of everything.</small></div>
     <div className="segmented" role="radiogroup" aria-label="Sandbox map size">{sizes.map(z=><button key={z} role="radio" aria-checked={z===size} className={z===size?'on':''} title={sizeDimensions(z)} onClick={()=>setPicked(z)}>{SIZE_LABEL[z]}</button>)}</div></div>}
   </>:<>
    <MenuButton primary onClick={props.onResume} detail="Return to the battlefield (Esc)">RESUME</MenuButton>
    <MenuButton onClick={props.onSave} disabled={!props.canSave} detail={!props.canSave?'Sandbox sessions are not saved':save?`Overwrites: ${describeSave(save)}`:'Stores the campaign in this browser'}>SAVE CAMPAIGN</MenuButton>
    <MenuButton onClick={props.onLoad} disabled={!save} detail={save?describeSave(save):'No saved campaign on this device'}>LOAD CAMPAIGN</MenuButton>
   </>}
   <MenuButton onClick={()=>setPage('help')} detail="Goal, economy and controls">HOW TO PLAY</MenuButton>
   <MenuButton onClick={()=>setPage('options')} detail="Game speed, camera and guidance">OPTIONS</MenuButton>
   {!title&&<MenuButton onClick={props.onQuit} detail="Unsaved progress is lost">QUIT TO TITLE</MenuButton>}
  </nav>;
 return <div className={title?'menuscreen title':'menuscreen pause'} role="dialog" aria-modal="true" aria-label={title?'IRONFRONT main menu':'Paused'}>
  <div className="menupanel">
   <header className="menuhead">
    <div className="sigil">IF</div>
    <div><h1>IRONFRONT</h1><p>{title?'COMBINED-ARMS REAL-TIME STRATEGY':'OPERATION PAUSED'}</p></div>
   </header>
   {page!=='main'&&<button className="menuback" onClick={()=>setPage('main')}>← BACK</button>}
   {body}
   {notice&&page==='main'&&<p className="menunotice" role="status">{notice}</p>}
  </div>
 </div>;
}

function MenuButton({children,detail,primary,disabled,onClick}:{children:ReactNode;detail:string;primary?:boolean;disabled?:boolean;onClick:()=>void}){
 return <button className={primary?'menubutton primary':'menubutton'} disabled={disabled} onClick={onClick}><span>{children}</span><small>{detail}</small></button>;
}

function Choice<T extends number>({label,help,value,choices,format,onChange}:{label:string;help:string;value:T;choices:readonly T[];format:(v:T)=>string;onChange:(v:T)=>void}){
 return <div className="optionrow"><div><b>{label}</b><small>{help}</small></div>
  <div className="segmented" role="radiogroup" aria-label={label}>{choices.map(c=><button key={c} role="radio" aria-checked={c===value} className={c===value?'on':''} onClick={()=>onChange(c)}>{format(c)}</button>)}</div></div>;
}
function Toggle({label,help,value,onChange}:{label:string;help:string;value:boolean;onChange:(v:boolean)=>void}){
 return <div className="optionrow"><div><b>{label}</b><small>{help}</small></div>
  <div className="segmented" role="radiogroup" aria-label={label}>{[true,false].map(v=><button key={String(v)} role="radio" aria-checked={v===value} className={v===value?'on':''} onClick={()=>onChange(v)}>{v?'ON':'OFF'}</button>)}</div></div>;
}

function OptionsPage({options:o,onChange}:{options:Options;onChange:(o:Options)=>void}){
 const times=(v:number)=>`${v}×`;
 return <section className="menupage" aria-label="Options"><h2>OPTIONS</h2>
  <Choice label="GAME SPEED" help="Simulation speed relative to real time." value={o.gameSpeed} choices={optionChoices.gameSpeed} format={times} onChange={v=>onChange({...o,gameSpeed:v})}/>
  <Choice label="CAMERA PAN SPEED" help="Arrow keys and the pan buttons." value={o.panSpeed} choices={optionChoices.panSpeed} format={times} onChange={v=>onChange({...o,panSpeed:v})}/>
  <Choice label="ZOOM SENSITIVITY" help="How far each mouse-wheel notch zooms." value={o.zoomSpeed} choices={optionChoices.zoomSpeed} format={times} onChange={v=>onChange({...o,zoomSpeed:v})}/>
  <Toggle label="SMOOTH ZOOM" help="Ease the camera between zoom levels." value={o.smoothZoom} onChange={v=>onChange({...o,smoothZoom:v})}/>
  <Toggle label="MISSION GUIDE" help="Step-by-step objectives in the sidebar." value={o.showGuide} onChange={v=>onChange({...o,showGuide:v})}/>
  <p className="menufoot">Options are saved in this browser automatically.</p>
 </section>;
}

export const controls:[string,string][]=[
 ['Left click','Select a unit, or place a building in build mode'],
 ['Left drag','Box-select units · in build mode with roads, walls or conduits: lay a line'],
 ['Shift + click / drag','Add to the current selection'],
 ['Right click','Move or attack with the selection · cancel build mode (refunded)'],
 ['Mouse wheel','Zoom toward the cursor'],
 ['Middle drag · arrow keys','Pan the camera'],
 ['Q / E','Rotate the view left / right'],
 ['Page Up / Page Down','Tilt the view flatter / steeper'],
 ['Shift + middle drag','Orbit: turn and tilt the view'],
 ['Home','Reset the view'],
 ['A','Select all combat units'],
 ['Space','Pause or resume'],
 ['Esc','Cancel build mode, or open this menu'],
 ['Ctrl + S','Quick-save the campaign'],
];

function HowToPlay(){
 return <section className="menupage help" aria-label="How to play"><h2>HOW TO PLAY</h2>
  <p><b>Goal.</b> Destroy the hostile command headquarters hidden in the shroud to the south-east. Each victory deploys a harder operation; your veterans carry over.</p>
  <p><b>Economy.</b> Harvesters mine ore and deliver it to refineries for credits. Structures need power: if use exceeds generation, powered defenses, radar and repair shut down, so build Power Stations as you grow.</p>
  <p><b>Building.</b> Pick a card in BASE or INFRA, then click the map inside your command radius. A green marker means the site is valid; red tells you why not. Units from TROOPS, LAND, AIR and NAVAL train in the production queue.</p>
  <p><b>Scouting.</b> Dark ground has never been seen. Once explored it stays revealed, but enemies are only visible while your units can see them.</p>
  <table className="controls"><tbody>{controls.map(([k,v])=><tr key={k}><th>{k}</th><td>{v}</td></tr>)}</tbody></table>
 </section>;
}
