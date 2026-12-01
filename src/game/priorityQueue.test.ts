import {describe,it,expect} from 'vitest';
import {PriorityQueue,minBy} from './priorityQueue';
describe('stable priority queue',()=>{
 it('matches stable sorting across repeated priorities',()=>{const q=new PriorityQueue<number>();const entries=Array.from({length:10000},(_,i)=>({i,p:(i*7919)%137}));for(const e of entries)q.push(e.i,e.p);expect(entries.map(()=>q.pop())).toEqual(entries.sort((a,b)=>a.p-b.p).map(e=>e.i));expect(q.pop()).toBeUndefined();});
 it('preserves ties and empty selection',()=>{expect(minBy([3,1,-1],Math.abs)).toBe(1);expect(minBy([],()=>0)).toBeUndefined();});
});
