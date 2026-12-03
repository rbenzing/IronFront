import {describe,expect,it} from 'vitest';
import type {FrameExecutor} from './backend';
import {createGlRenderer} from './gl';
import {recordingGl} from './glRecorder';
import {FramePlan,buildTerrainVertices} from './plan';

const sources=import.meta.glob('../**/*.{ts,tsx}',{query:'?raw',import:'default',eager:true}) as Record<string,string>;

describe('the frame executor seam',()=>{
 it('the GL executor is a FrameExecutor: it executes a plan and releases everything it created',()=>{
  const rec=recordingGl(),executor:FrameExecutor=createGlRenderer(rec.gl,buildTerrainVertices());
  expect(typeof executor.execute).toBe('function');expect(typeof executor.dispose).toBe('function');
  executor.execute(new FramePlan(),800,600);
  expect(rec.draws.length).toBeGreaterThan(0);
  executor.dispose();expect(rec.live.size).toBe(0);
 });
 it('nothing outside the executor acquires or names a WebGL context',()=>{
  const allowed=/(^|\/)(gl|glRecorder)\.ts$/,test=/\.test\.tsx?$/;
  const offenders=Object.entries(sources).filter(([path,text])=>!allowed.test(path)&&!test.test(path)&&/webgl2|WebGL2RenderingContext|getContext\(/.test(text)).map(([path])=>path);
  expect(Object.keys(sources).length).toBeGreaterThan(50);
  expect(offenders).toEqual([]);
 });
});
