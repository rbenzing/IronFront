/**
 * The open/cancel protocol of an asynchronous resource owned by a component (the battlefield renderer). Pure: no DOM, no React, so
 * its orderings are tested in Node. It lives in `src/ui/` because it serves the shell's mount lifecycle; `src/render/` knows
 * nothing of mounts.
 *
 * `open` starts the resource. Exactly one of these then happens, whatever the order of resolve, reject and cancel:
 *  - it resolves while mounted: `opened` runs once and may return a teardown; `cancel` later runs the teardown, then disposes the resource;
 *  - it resolves after `cancel`: the resource is disposed at once, `opened` never runs;
 *  - it rejects while mounted: `failed` receives the Error's own message; after `cancel` the rejection is dropped.
 * The resource is disposed at most once, and no callback runs after `cancel`.
 */
export interface Disposable {dispose():void}
export interface OpenHandlers<T> {
 /** The resource is open and the component is still mounted. Return a teardown (stop the frame loop) to run before disposal. */
 opened(resource:T):void|(()=>void);
 failed(message:string):void;
}

export function openWhileMounted<T extends Disposable>(open:()=>Promise<T>,handlers:OpenHandlers<T>):()=>void{
 let cancelled=false,live:{resource:T;teardown:void|(()=>void)}|null=null;
 // `new Promise` turns a synchronous throw from `open` into a rejection too.
 new Promise<T>(resolve=>{resolve(open());}).then(resource=>{
  if(cancelled){resource.dispose();return;}
  try{live={resource,teardown:handlers.opened(resource)};}
  catch(error){resource.dispose();handlers.failed(error instanceof Error?error.message:String(error));}
 },error=>{
  if(!cancelled)handlers.failed(error instanceof Error?error.message:String(error));
 });
 return()=>{
  if(cancelled)return;
  cancelled=true;
  if(live){const {resource,teardown}=live;live=null;if(teardown)teardown();resource.dispose();}
 };
}
