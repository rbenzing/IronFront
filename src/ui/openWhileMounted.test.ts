import {describe,expect,it} from 'vitest';
import worldSource from './World.tsx?raw';
import {openScene} from './presentation';
import {openWhileMounted,type Disposable} from './openWhileMounted';

/** Renderers that count their disposals and draws, opened by promises the test settles whenever it likes. */
function rig(){
 let nextId=0;
 const renderers:{id:number;disposed:number;draws:number}[]=[];
 const opens:{resolve:()=>void;reject:(e:unknown)=>void}[]=[];
 const open=()=>new Promise<Disposable&{id:number}>((resolve,reject)=>{
  const r={id:nextId++,disposed:0,draws:0};renderers.push(r);
  opens.push({resolve:()=>resolve({id:r.id,dispose:()=>{r.disposed++;}}),reject});
 });
 /** A mounted component: its frame loop starts on `opened`, so a draw after unmount is a loop that was started and not stopped. */
 const mount=()=>{
  const state={error:null as string|null,looping:false,opened:0,callbacksAfterUnmount:0,unmounted:false};
  const cancel=openWhileMounted(open,{
   opened:r=>{state.opened++;if(state.unmounted)state.callbacksAfterUnmount++;state.looping=true;renderers[r.id].draws++;return()=>{state.looping=false;};},
   failed:m=>{if(state.unmounted)state.callbacksAfterUnmount++;state.error=m;},
  });
  return {state,unmount:()=>{state.unmounted=true;cancel();}};
 };
 return {renderers,opens,mount};
}
const settle=()=>new Promise<void>(r=>setTimeout(r,0));
const live=(renderers:{disposed:number}[])=>renderers.filter(r=>r.disposed===0).length;

describe('openWhileMounted: one mount',()=>{
 it('resolves while mounted: opened runs once and the renderer lives until unmount, then is disposed once with the loop stopped',async()=>{
  const t=rig(),m=t.mount();t.opens[0].resolve();await settle();
  expect(m.state.opened).toBe(1);expect(m.state.looping).toBe(true);expect(t.renderers[0].disposed).toBe(0);
  m.unmount();m.unmount(); // a second cancel must not dispose again
  expect(t.renderers[0].disposed).toBe(1);expect(m.state.looping).toBe(false);
 });
 it('unmount before the open resolves: disposed exactly once, never drawn, no state set',async()=>{
  const t=rig(),m=t.mount();m.unmount();
  expect(t.renderers[0].disposed).toBe(0); // not open yet
  t.opens[0].resolve();await settle();
  expect(t.renderers[0].disposed).toBe(1);expect(t.renderers[0].draws).toBe(0);expect(m.state.opened).toBe(0);expect(m.state.looping).toBe(false);
 });
 it('a rejection while mounted reaches the error state with the Error own message',async()=>{
  const t=rig(),m=t.mount();t.opens[0].reject(new Error('WebGL 2 is required: enable it'));await settle();
  expect(m.state.error).toBe('WebGL 2 is required: enable it');expect(m.state.opened).toBe(0);
 });
 it('a non-Error rejection is shown as text',async()=>{
  const t=rig(),m=t.mount();t.opens[0].reject('no device');await settle();expect(m.state.error).toBe('no device');
 });
 it('a rejection after unmount sets no state',async()=>{
  const t=rig(),m=t.mount();m.unmount();t.opens[0].reject(new Error('late'));await settle();
  expect(m.state.error).toBeNull();expect(m.state.callbacksAfterUnmount).toBe(0);
 });
 it('an open that throws synchronously is a rejection, not an exception from mount',async()=>{
  const errors:string[]=[];
  openWhileMounted<Disposable>(()=>{throw new Error('sync boom');},{opened:()=>undefined,failed:m=>errors.push(m)});
  await settle();expect(errors).toEqual(['sync boom']);
 });
 it('an opened handler that throws does not leak the renderer: it is disposed once and the failure reported',async()=>{
  let disposed=0;const errors:string[]=[];
  const cancel=openWhileMounted(()=>Promise.resolve({dispose:()=>{disposed++;}}),{opened:()=>{throw new Error('first frame');},failed:m=>errors.push(m)});
  await settle();expect(disposed).toBe(1);expect(errors).toEqual(['first frame']);
  cancel();expect(disposed).toBe(1);
 });
});

describe('openWhileMounted: React StrictMode double mount (mount, unmount, mount) swept over resolve orders',()=>{
 const orders:[string,number[]][]=[['first then second',[0,1]],['second then first',[1,0]]];
 it.each(orders)('both resolve, %s: exactly one renderer is left live and it is the second',async(_,order)=>{
  const t=rig(),first=t.mount();first.unmount();const second=t.mount();
  for(const i of order){t.opens[i].resolve();await settle();}
  expect(live(t.renderers)).toBe(1);expect(t.renderers[1].disposed).toBe(0);expect(t.renderers[0].disposed).toBe(1);
  expect(t.renderers[0].draws).toBe(0);expect(second.state.looping).toBe(true);expect(first.state.opened).toBe(0);
  second.unmount();expect(live(t.renderers)).toBe(0);
  expect(t.renderers.every(r=>r.disposed===1)).toBe(true);
 });
 it('the first open fails after unmount and the second succeeds: no error shown, one live renderer',async()=>{
  const t=rig(),first=t.mount();first.unmount();const second=t.mount();
  t.opens[0].reject(new Error('stale'));t.opens[1].resolve();await settle();
  expect(first.state.error).toBeNull();expect(second.state.error).toBeNull();expect(t.renderers[1].disposed).toBe(0);expect(second.state.looping).toBe(true);
 });
 it('re-entering a game many times leaves nothing live and nothing disposed twice',async()=>{
  const t=rig();
  for(let i=0;i<6;i++){const m=t.mount();if(i%2===0){t.opens[i].resolve();await settle();m.unmount();}else{m.unmount();t.opens[i].resolve();await settle();}}
  expect(live(t.renderers)).toBe(0);expect(t.renderers.map(r=>r.disposed)).toEqual([1,1,1,1,1,1]);
 });
});

describe('the shell reports an open failure in the backend own words',()=>{
 it('openScene rejects with an Error that says WebGL 2 is required',async()=>{
  const canvas={getContext:()=>null} as unknown as HTMLCanvasElement;
  const failure=await openScene(canvas).then(()=>null,e=>e);
  expect(failure).toBeInstanceOf(Error);expect(failure.message).toContain('WebGL 2 is required');
 });
 it('World.tsx opens through the helper, shows the error text as given and names no backend',()=>{
  expect(worldSource).toContain('openWhileMounted(');
  const shown=worldSource.match(/className="rendererror">[^<]*/)![0];
  expect(shown).toContain('{error}');expect(shown).not.toMatch(/webgl|webgpu|gpu/i);
 });
});
