import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,expect,it} from 'vitest';
import appSource from './App.tsx?raw';
import Menu,{type MenuProps} from './Menu';
import {OFFERED_SIZES,newSandboxEngine,sizeDimensions} from './newGame';
import {defaultOptions} from './storage';
import {MEDIUM_HEIGHT,MEDIUM_WIDTH,SIZE_SCALE,type MapSize} from '../game/world';

const props=(extra:Partial<MenuProps>={}):MenuProps=>({mode:'title',save:null,canSave:false,notice:null,options:defaultOptions,onNew:()=>{},onSandbox:()=>{},onLoad:()=>{},onSave:()=>{},onResume:()=>{},onQuit:()=>{},onOptions:()=>{},...extra});
const html=(extra?:Partial<MenuProps>)=>renderToStaticMarkup(createElement(Menu,props(extra)));
const TWO_SIZES:readonly MapSize[]=['medium','large'];
const radios=(h:string)=>[...h.matchAll(/role="radio" aria-checked="(true|false)"[^>]*>([^<]*)</g)].map(m=>[m[2],m[1]]);

describe('sandbox map size (WP-065)',()=>{
 it('newSandboxEngine builds each size the menu can offer at its width, and Medium without one',()=>{
  for(const size of TWO_SIZES){const e=newSandboxEngine(()=>.5,size);expect(e.size).toBe(size);expect(e.terrain.width).toBe(MEDIUM_WIDTH*SIZE_SCALE[size]);expect(e.terrain.height).toBe(MEDIUM_HEIGHT*SIZE_SCALE[size]);expect(sizeDimensions(size)).toBe(`${e.terrain.width} × ${e.terrain.height}`);}
  expect(TWO_SIZES.map(s=>newSandboxEngine(()=>.5,s).terrain.width)).toEqual([1240,2480]);
  const d=newSandboxEngine(()=>.5);expect(d.size).toBe('medium');expect(d.terrain.width).toBe(1240);
 });
 it('offers Medium and Large (Large passed its gate after WP-034) on the title menu, Medium selected, and no X-Large',()=>{
  expect(OFFERED_SIZES).toEqual(['medium','large']);
  expect(radios(html())).toEqual([['MEDIUM','true'],['LARGE','false']]);expect(html()).not.toMatch(/X-LARGE/);
 });
 it('with two sizes offered, shows them in order with the first selected, and names the choice on the SANDBOX line',()=>{
  const h=html({sizes:TWO_SIZES});
  expect(radios(h)).toEqual([['MEDIUM','true'],['LARGE','false']]);
  expect(h).toContain('MEDIUM 1240 × 900');expect(h).not.toMatch(/X-LARGE/);
 });
 it('shows no size control when one size is offered, and none in the pause menu',()=>{
  expect(html({sizes:['medium']})).not.toContain('radiogroup');
  expect(html({mode:'pause'})).not.toContain('Sandbox map size');
 });
 it('App starts the chosen size, NEW TERRAIN keeps the game\'s size, the HUD names it, the campaign is untouched',()=>{
  expect(appSource).toContain('newSandboxEngine(undefined,size)');
  expect(appSource).toContain('newSandbox(engine.size)');
  expect(appSource).not.toMatch(/onClick=\{newSandbox\}/);
  expect(appSource).toContain('SANDBOX // {SIZE_LABEL[engine.size]} // TERRAIN #');
  expect(appSource).toContain('startGame(newCampaignEngine())');
 });
});
