import {describe,it,expect} from 'vitest';
import {ParticleSystem} from './Particles';
import type {ImpactEffect} from '../game/combat';
const effect={x:100,y:100,radius:12,remaining:360,duration:360,ammo:'he'} as ImpactEffect;
describe('particles',()=>{it('emits once per impact and expires',()=>{const p=new ParticleSystem();p.update(0,[],[effect],()=>true);const n=p.particles.length;expect(n).toBeGreaterThan(0);p.update(10,[],[effect],()=>true);expect(p.particles.length).toBe(n);for(let t=100;t<5000;t+=100)p.update(t,[],[],()=>true);expect(p.particles.length).toBe(0);});it('respects visibility and capacity',()=>{const p=new ParticleSystem(3);p.update(0,[],[effect],()=>false);expect(p.particles.length).toBe(0);p.update(100,[],[],()=>true);p.update(200,[],[effect],()=>true);expect(p.particles.length).toBe(3);});});
