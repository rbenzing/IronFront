import {describe,it,expect} from 'vitest';
import {SIM_STEP_MS} from '../game/engine';
import {pace} from './simPacing';

const run=(frames:number,frameMs:number,speed:number)=>{let bank=0,steps=0;for(let i=0;i<frames;i++){const r=pace(bank,frameMs,speed);bank=r.bank;steps+=r.steps;}return steps;};

describe('pace',()=>{
 it('runs 20 steps for one second of 60 Hz frames at speed 1',()=>{expect(Math.abs(run(60,1000/60,1)-20)).toBeLessThanOrEqual(1);});
 it('scales steps with game speed',()=>{
  for(const [speed,expected] of [[.5,10],[1,20],[1.5,30],[2,40]] as const)expect(Math.abs(run(60,1000/60,speed)-expected),`speed ${speed}`).toBeLessThanOrEqual(1);
 });
 it('returns exact steps, bank and alpha',()=>{
  expect(pace(0,49,1)).toEqual({steps:0,bank:49,alpha:.98});
  expect(pace(0,50,1)).toEqual({steps:1,bank:0,alpha:0});
  expect(pace(30,30,1)).toEqual({steps:1,bank:10,alpha:.2});
  expect(pace(0,20,.5)).toEqual({steps:0,bank:10,alpha:.2});
  expect(pace(0,40,2)).toEqual({steps:1,bank:30,alpha:.6});
 });
 it('clamps a long frame to one step of wall time before the game speed applies, at speed 0.5',()=>{
  expect(pace(0,5000,.5)).toEqual({steps:0,bank:25,alpha:.5});
  expect(pace(30,5000,.5)).toEqual({steps:1,bank:5,alpha:.1});
 });
 it('clamps a long frame at speed 1.5 and speed 2',()=>{
  expect(pace(0,5000,1.5)).toEqual({steps:1,bank:25,alpha:.5});
  expect(pace(40,5000,1.5)).toEqual({steps:2,bank:15,alpha:.3});
  expect(pace(0,5000,2)).toEqual({steps:2,bank:0,alpha:0});
  expect(pace(49,5000,2)).toEqual({steps:2,bank:49,alpha:.98});
 });
 it('never runs more than ceil(speed) steps in a frame, however long the frame, and keeps alpha in [0,1)',()=>{
  // 28,000 frames: the violations are collected with plain comparisons and asserted once, because an expect() call per property per frame costs more than the pacing itself.
  const violations:string[]=[];
  for(const speed of [.25,.5,1,1.5,2,3,4]){
   let bank=0;
   for(let i=0;i<4000;i++){
    const r=pace(bank,[0,1,16.7,33,49.9,50,51,200,5000,1e9][i%10],speed);bank=r.bank;
    const at=`speed ${speed} frame ${i}`;
    if(!(r.steps<=Math.ceil(speed)))violations.push(`${at}: ${r.steps} steps, cap ${Math.ceil(speed)}`);
    if(!(r.bank>=0&&r.bank<SIM_STEP_MS))violations.push(`${at}: bank ${r.bank}`);
    if(!(r.alpha>=0&&r.alpha<1))violations.push(`${at}: alpha ${r.alpha}`);
    if(r.alpha!==r.bank/SIM_STEP_MS)violations.push(`${at}: alpha ${r.alpha} is not bank ${r.bank} / step`);
   }
  }
  expect(violations.slice(0,5)).toEqual([]);
 });
 it('banks nothing for a negative frame and never goes negative',()=>{expect(pace(10,-30,1)).toEqual({steps:0,bank:10,alpha:.2});expect(pace(0,-1,2)).toEqual({steps:0,bank:0,alpha:0});expect(pace(-5,0,1)).toEqual({steps:0,bank:0,alpha:0});});
 it('banks nothing at speed 0 or a negative speed',()=>{expect(pace(0,50,0)).toEqual({steps:0,bank:0,alpha:0});expect(pace(20,50,-1)).toEqual({steps:0,bank:20,alpha:.4});});
});
