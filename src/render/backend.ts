import type {FramePlan} from './plan';

/**
 * What executes a `FramePlan` on a GPU API (ADR-0023). A backend decides nothing about what is drawn: the plan fixed the batches and
 * counts. Opening one may be asynchronous (a WebGPU device is acquired with promises), so backends are built by an async opener
 * that rejects with an Error whose message says what the player must enable.
 */
export interface FrameExecutor {
 /** Draws `plan` into a canvas that is `width` by `height` device pixels. */
 execute(plan:FramePlan,width:number,height:number):void;
 /** Releases every GPU resource this executor created. */
 dispose():void;
}
