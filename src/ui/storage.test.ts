import {describe,it,expect} from 'vitest';
import {GameEngine} from '../game/engine';
import {defaultOptions,loadCampaign,loadOptions,saveCampaign,saveInfo,saveOptions,type Store} from './storage';

const memory=():Store&{data:Map<string,string>}=>{const data=new Map<string,string>();return {data,getItem:k=>data.get(k)??null,setItem:(k,v)=>{data.set(k,v);}};};

describe('campaign saves',()=>{
 it('round-trips a campaign and reports save metadata',()=>{
  const store=memory(),game=new GameEngine();
  game.credits=1234;
  expect(saveInfo(store)).toBeNull();
  expect(saveCampaign(game,store,1000)).toBe(true);
  expect(saveInfo(store)).toEqual({savedAt:1000,battleNumber:1,campaignWins:0});
  const restored=new GameEngine();
  expect(loadCampaign(restored,store)).toBe('loaded');
  expect(restored.credits).toBe(1234);
 });
 it('distinguishes a missing save from a corrupt one',()=>{
  const store=memory();
  expect(loadCampaign(new GameEngine(),store)).toBe('missing');
  store.setItem('ironfront-save-v1','{not json');
  expect(loadCampaign(new GameEngine(),store)).toBe('invalid');
 });
 it('reports failure instead of throwing when storage is full or unavailable',()=>{
  const full:Store={getItem:()=>null,setItem:()=>{throw new Error('QuotaExceededError');}};
  expect(saveCampaign(new GameEngine(),full)).toBe(false);
  expect(saveCampaign(new GameEngine(),null)).toBe(false);
  expect(saveOptions(defaultOptions,full)).toBe(false);
 });
 it('keeps explored terrain across save and load',()=>{
  const store=memory(),game=new GameEngine();
  game.explored[0]=1;
  saveCampaign(game,store);
  const restored=new GameEngine();
  loadCampaign(restored,store);
  expect(restored.isExplored(5,5)).toBe(true);
 });
});

describe('options',()=>{
 it('defaults when nothing or garbage is stored and keeps valid values',()=>{
  const store=memory();
  expect(loadOptions(store)).toEqual(defaultOptions);
  store.setItem('ironfront-options-v1','{oops');
  expect(loadOptions(store)).toEqual(defaultOptions);
  store.setItem('ironfront-options-v1',JSON.stringify({gameSpeed:2,panSpeed:99,showGuide:false,smoothZoom:'yes'}));
  expect(loadOptions(store)).toEqual({...defaultOptions,gameSpeed:2,showGuide:false});
 });
 it('round-trips saved options',()=>{
  const store=memory(),options={...defaultOptions,zoomSpeed:2,smoothZoom:false};
  saveOptions(options,store);
  expect(loadOptions(store)).toEqual(options);
 });
});
