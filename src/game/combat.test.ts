import {describe,expect,it} from 'vitest';
import {advanceProjectile,ammunitionLoadout,armorRating,createProjectile,impactZone,resolveArmor,subsystemDamage,weaponProfile} from './combat';
import {GameEngine} from './engine';

describe('Build 1.1 combat model',()=>{
 it('uses distinct ammunition and projectile characteristics for real platform roles',()=>{
  expect(weaponProfile('mainTank').ammo).toBe('apfsds');
  expect(weaponProfile('artillery').ammo).toBe('he');
  expect(weaponProfile('submarine').ammo).toBe('torpedo');
  expect(weaponProfile('helicopter','mainTank').guided).toBe(true);
  expect(weaponProfile('artillery').arcHeight).toBeGreaterThan(0);
 });
 it('distinguishes impact zones and front armor from side and rear armor',()=>{
  expect(impactZone(200,100,100,100,0,'apfsds')).toBe('front');
  expect(impactZone(0,100,100,100,0,'apfsds')).toBe('rear');
  expect(armorRating('mainTank','front')).toBeGreaterThan(armorRating('mainTank','side'));
  expect(armorRating('mainTank','side')).toBeGreaterThan(armorRating('mainTank','rear'));
 });
 it('resolves penetration without pretending game indices are real armor thickness',()=>{
  expect(resolveArmor('mainTank','front',40).penetrated).toBe(false);
  expect(resolveArmor('mainTank','rear',40).penetrated).toBe(true);
  expect(resolveArmor('mainTank','front',100).damageFactor).toBeGreaterThan(resolveArmor('mainTank','front',40).damageFactor);
 });
 it('applies different subsystem consequences by impact aspect',()=>{
  const rear=subsystemDamage('rear','apfsds',true,100);
  const front=subsystemDamage('front','apfsds',true,100);
  expect(rear.engine).toBeGreaterThan(front.engine);
  expect(front.weapon+front.sensor).toBeGreaterThan(rear.weapon+rear.sensor);
  expect(subsystemDamage('side','he',true,100).fire).toBeGreaterThan(0);
 });
 it('advances a projectile over time and lets guided weapons update their aimpoint',()=>{
  const shooter={id:1,kind:'mainTank' as const,team:'blue' as const,x:0,y:0};
  const target={id:2,x:100,y:0,kind:'mainTank' as const};
  const shot=createProjectile(1,shooter,target,100);
  const moved=advanceProjectile(shot,100,undefined);
  expect(moved.projectile.x).toBeGreaterThan(0);
  expect(moved.impact).toBe(false);
  const missile=createProjectile(2,{...shooter,kind:'helicopter'},target,100);
  advanceProjectile(missile,50,{x:100,y:100});
  expect(missile.targetY).toBe(100);
  expect(missile.heading).toBeGreaterThan(0);
 });
 it('applies a rear penetration to engine condition in the live simulation',()=>{
  const game=new GameEngine();
  const shooter=game.spawn('mainTank','blue',400,400);
  const target=game.spawn('mainTank','red',500,400);
  target.angle=0;shooter.cooldown=10000;target.cooldown=10000;
  game.projectiles.push(createProjectile(900,shooter,{id:target.id,x:target.x,y:target.y,kind:target.kind},180));
  for(let i=0;i<5;i++)game.step(50);
  expect(target.engineCondition).toBeLessThan(1);
  expect(target.hp).toBeLessThan(target.maxHp);
 });

});
