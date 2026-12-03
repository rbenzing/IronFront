import {describe,it,expect,afterEach} from 'vitest';
import {IRON_VALLEY,elevationAt,randomTerrain,setTerrain,terrainAt} from './terrain';
import type {TerrainLayout} from './terrain';
import {fogGrid,pathGrid,sizedCoast,SIZE_SCALE} from './world';
import type {MapSize} from './world';

afterEach(()=>setTerrain(IRON_VALLEY));

const fnv=(t:string)=>{let h=2166136261;for(let i=0;i<t.length;i++){h^=t.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}return h.toString(16).padStart(8,'0');};
const WORLD_KEYS=new Set(['width','height','coast']);
const stripWorld=(l:TerrainLayout)=>Object.fromEntries(Object.entries(l).filter(([k])=>!WORLD_KEYS.has(k)));

/** FNV-1a of JSON.stringify(randomTerrain(seed) without width/height/coast), seeds 0..199, captured on the code before
 * WP-020a (the Medium oracle: the generator must keep its draw order and count at k = 1). */
const MEDIUM_HASHES=[
 '1c1c77c5', '1c1c77c5', '0fc4e0ef', '0d1c38f0', '1be28e62', '5ab99a03', 'e994c883', '6258e3ab',
 '2bb143db', '387cf110', 'cff3c9ad', '1ed5f4d4', '707c81e3', '25987f3e', '2fb1fa8e', 'bffd555b',
 'ef4cf83a', '136eb8c7', '3b42a4b2', 'e778d2ba', '6c66c7a0', '9667e96c', '21b8f5b7', 'db13ff88',
 '66459f7d', 'd1d01924', '420ca12d', 'fad55d8b', '2cd4fa3c', '3a183b53', 'c9dd6690', 'e539578e',
 '43f39c96', 'fe63cf8c', '6ff981fc', 'ca9a071a', '0e32f2c7', '0d25117c', 'b2823069', 'fbad8de4',
 'be39072b', '1f74eb00', '02b9ebde', '46f89586', 'f4633408', 'd1558934', 'ed463be6', '962535d4',
 '76834ff5', '3cca960b', '222e553f', '9472e5dd', '2ae49b8b', '91f2be4d', 'd24fe2c6', '69a45e2c',
 '41717d1a', '3dca06ec', 'ca814567', 'c00b278d', 'caa23889', '9fa67290', 'cc80b02c', 'b5947468',
 '4af5c6ad', '291eb206', 'c1d7d95b', '445bf83a', '4069ef7f', '3bee15e2', 'b8c2b97b', '03a6654b',
 'c6d1e7f2', '95cf392f', '7944966b', 'a8ffd2c7', '35704343', 'dab4d1e8', '82046e41', '7a9902e5',
 '98019f7c', 'c677ba09', 'e6218aaf', 'fb75b9ca', '0d387341', '94310b72', 'c246952d', '94ade0c0',
 'fb76f459', '4dc08be4', '75c89463', 'aa1e6834', '1e6d234a', '14b24ca0', '830a7a2a', 'cfa64974',
 'f38d6243', '60e8104f', '5a96ee87', '81753286', 'e0355e60', '88b98d5b', 'd14c12f8', '78b7000d',
 '457d278c', '25a2463a', 'f216d2c2', '3a7282c4', '9521462c', 'a4e2a082', '73376f03', 'b929d581',
 'a4788bf6', '0bdc0482', 'd52297ac', '6cd37a30', '34cce81e', 'a6430ba1', '7d50afef', 'a34c6dc2',
 '87669c02', '831eefde', '90c7ee62', '01274f60', '73c9e0f9', '698f98da', '43f8e51e', '7099628e',
 '99fd6549', '89780996', 'f0c751a3', '207d50a0', '92d29468', '0fb8e139', '7619f949', '1a2961fb',
 'b9efe735', 'b664cc72', '9977e4e5', '93b58c00', '1d88e131', '0106e638', '45399a92', '892f2245',
 '87dd1521', '02ec1f20', '0075489b', '4f6898a5', '3eee2c21', '422667bc', 'be8e8e53', 'c07855ec',
 'd66ba6e9', 'd4af3233', '661db4e4', '07637402', 'c565d168', '9b22b27d', '22880865', 'ceeb9e42',
 'e6a31dba', '65e49533', '7b42dbe1', '4cee57d1', 'b314f794', '03c730cd', '2cd296f6', '5287cefc',
 'b237228e', 'd6241b4a', 'e840cfa0', '46ce041f', '0722600f', '80597f5a', '995d3794', 'a06945e5',
 '1a383a85', 'ef6ee71e', '42cdcc28', 'c92c6135', '21b21efa', '94a8a4e0', 'aa246e31', '939e6d53',
 'c2e17a28', 'b0446c31', 'af90afc7', '6996550f', 'ec82d720', '77ce6dd5', '896ac0e5', '4a816f4e',
 'f0d613e9', '6c78138f', '84c2e5ca', 'eda46e0e', 'd97ada14', '2b96a014', '5560df09', 'e7dc4825',
];
/** FNV-1a of terrainAt type initial + elevationAt(9 decimals) over x 0..1240, y 0..900 step 7, captured before WP-020a. */
const MEDIUM_SAMPLE_HASH={ironValley:'67d43de1',seed7:'04162d2c',seed91:'b8920b8a'};
const sampleHash=(l:TerrainLayout)=>{setTerrain(l);let t='';for(let y=0;y<=900;y+=7)for(let x=0;x<=1240;x+=7)t+=terrainAt(x,y)[0]+elevationAt(x,y).toFixed(9)+',';return fnv(t);};

describe('the world on the layout',()=>{
 it('Iron Valley is the Medium world: 1240 x 900, shore from 676, water from 700',()=>{
  expect(IRON_VALLEY.width).toBe(1240);expect(IRON_VALLEY.height).toBe(900);expect(IRON_VALLEY.coast).toEqual({shore:676,water:700});
 });
 it('randomTerrain(seed) is randomTerrain(seed,"medium"), and its patches are unchanged from before the world was data',()=>{
  expect(MEDIUM_HASHES).toHaveLength(200);
  for(let s=0;s<200;s++){
   const m=randomTerrain(s);
   expect(m).toEqual(randomTerrain(s,'medium'));
   expect([m.width,m.height,m.coast]).toEqual([1240,900,{shore:676,water:700}]);
   expect(fnv(JSON.stringify(stripWorld(m))),`seed ${s}`).toBe(MEDIUM_HASHES[s]);
  }
 });
 it('Medium terrain samples are unchanged over a dense grid (Iron Valley and two seeded maps)',()=>{
  expect(sampleHash(IRON_VALLEY)).toBe(MEDIUM_SAMPLE_HASH.ironValley);
  expect(sampleHash(randomTerrain(7))).toBe(MEDIUM_SAMPLE_HASH.seed7);
  expect(sampleHash(randomTerrain(91))).toBe(MEDIUM_SAMPLE_HASH.seed91);
 });
 it.each([['large',2480,1800,1376,1400],['xlarge',4960,3600,2776,2800]] as [MapSize,number,number,number,number][])('randomTerrain(seed,%s) is sized, and every patch and the ridge lie inside it',(size,w,h,shore,water)=>{
  const k=SIZE_SCALE[size];
  for(let s=0;s<60;s++){
   const l=randomTerrain(s,size);
   expect([l.width,l.height,l.coast]).toEqual([w,h,{shore,water}]);
   expect(l.ridge.x).toBeGreaterThanOrEqual(280);expect(l.ridge.x).toBeLessThanOrEqual(w-280);
   expect(l.mud.length).toBeGreaterThanOrEqual(k*k);expect(l.mud.length).toBeLessThanOrEqual(3*k*k);
   expect(l.scrub.length).toBeGreaterThanOrEqual(2*k*k);expect(l.scrub.length).toBeLessThanOrEqual(4*k*k);
   for(const p of [...l.mud,...l.scrub]){
    expect(p.x).toBeGreaterThanOrEqual(90);expect(p.x).toBeLessThanOrEqual(w-90);
    expect(p.y).toBeGreaterThanOrEqual(90);expect(p.y).toBeLessThanOrEqual(shore-46);
   }
  }
 });
 it('Large patches reach beyond the Medium extent (the ranges really scale)',()=>{
  let maxX=0,maxY=0;
  for(let s=0;s<60;s++)for(const p of randomTerrain(s,'large').scrub){maxX=Math.max(maxX,p.x);maxY=Math.max(maxY,p.y);}
  expect(maxX).toBeGreaterThan(1240);expect(maxY).toBeGreaterThan(676);
 });
 it('the coast follows the active layout',()=>{
  setTerrain(randomTerrain(3,'large'));
  expect(terrainAt(100,1000)).not.toBe('water');expect(terrainAt(100,1000)).not.toBe('shore');
  expect(terrainAt(100,1375.9)).not.toBe('shore');expect(terrainAt(100,1376)).toBe('shore');
  expect(terrainAt(100,1399.9)).toBe('shore');expect(terrainAt(100,1400)).toBe('water');
  expect(terrainAt(100,1750)).toBe('water');
  setTerrain(IRON_VALLEY);
  expect(terrainAt(100,1000)).toBe('water');expect(terrainAt(100,675.9)).not.toBe('shore');expect(terrainAt(100,676)).toBe('shore');
 });
});

describe('world grids',()=>{
 const medium=IRON_VALLEY,large=randomTerrain(1,'large'),xlarge=randomTerrain(1,'xlarge');
 it('fogGrid is width/20 by height/20',()=>{
  expect(fogGrid(medium)).toEqual({cols:62,rows:45});expect(fogGrid(large)).toEqual({cols:124,rows:90});expect(fogGrid(xlarge)).toEqual({cols:248,rows:180});
 });
 it('fogGrid throws for a side that is not a whole number of cells',()=>{
  expect(()=>fogGrid({...medium,width:1250})).toThrow(/fog cells/);
  expect(()=>fogGrid({...medium,height:910})).toThrow(/fog cells/);
 });
 it('pathGrid rounds: Medium is 39 x 28 (floor would give 38 x 28, ceil 39 x 29)',()=>{
  expect(pathGrid(medium)).toEqual({cols:39,rows:28});expect(pathGrid(large)).toEqual({cols:78,rows:56});expect(pathGrid(xlarge)).toEqual({cols:155,rows:113});
  expect(Math.floor(1240/32)).toBe(38);expect(Math.ceil(900/32)).toBe(29);
 });
 it('sizedCoast gives Medium 676/700 and keeps a 24-unit shore band',()=>{
  expect(sizedCoast(900,1)).toEqual({shore:676,water:700});expect(sizedCoast(1800,2)).toEqual({shore:1376,water:1400});expect(sizedCoast(3600,4)).toEqual({shore:2776,water:2800});
 });
});
