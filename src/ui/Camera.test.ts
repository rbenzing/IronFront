import {describe,it,expect} from 'vitest';
import {defaultCamera,projectPoint,screenToGround,surfaceHeight,panCamera,zoomCamera,clampCamera,minZoomFor,MIN_ZOOM,MAX_ZOOM,WORLD_WIDTH,WORLD_HEIGHT} from './Camera';
describe('camera projection',()=>{for(const rotation of [0,.7,2.4])for(const zoom of [.35,1,2.5])it(`round trips terrain at ${rotation}/${zoom}`,()=>{const c={...defaultCamera(),rotation,zoom};for(const [x,y] of [[620,450],[200,150],[900,800]]){const p=projectPoint(x,y,surfaceHeight(x,y),c),q=screenToGround(p.x,p.y,c,true);expect(q.x).toBeCloseTo(x,4);expect(q.y).toBeCloseTo(y,4);}});});
describe('camera navigation',()=>{
 for(const rotation of [0,.7,2.4])it(`pans in screen space at rotation ${rotation}`,()=>{const c={...defaultCamera(),rotation,zoom:1.5};const target=screenToGround(60,-40,c);panCamera(c,60,-40);expect(c.x).toBeCloseTo(target.x,6);expect(c.y).toBeCloseTo(target.y,6);});
 it('zooms about the cursor, keeping the ground under it fixed',()=>{const c={...defaultCamera(),rotation:.7};const before=screenToGround(120,80,c);zoomCamera(c,1.6,120,80);expect(c.zoom).toBeCloseTo(1.6);const after=screenToGround(120,80,c);expect(after.x).toBeCloseTo(before.x,6);expect(after.y).toBeCloseTo(before.y,6);});
 it('clamps zoom and keeps the camera over the battlefield',()=>{const c=defaultCamera();zoomCamera(c,100);expect(c.zoom).toBe(MAX_ZOOM);zoomCamera(c,.0001);expect(c.zoom).toBe(MIN_ZOOM);panCamera(c,-1e6,-1e6);expect(c.x).toBe(0);expect(c.y).toBe(0);panCamera(c,1e7,1e7);expect(c.x).toBe(WORLD_WIDTH);expect(c.y).toBe(WORLD_HEIGHT);});
});
describe('view-bounded camera',()=>{
 const view={width:886,height:770};
 it('never zooms out past the whole battlefield fitting the view',()=>{const c=defaultCamera();zoomCamera(c,.01,200,100,view);expect(c.zoom).toBeCloseTo(minZoomFor(view));expect(c.zoom).toBeCloseTo(886/WORLD_WIDTH);});
 it('centres the map on any axis where it is smaller than the view, so zooming out cannot strand it off-centre',()=>{const c=defaultCamera();c.x=50;c.y=50;c.zoom=minZoomFor(view);clampCamera(c,view);expect(c.x).toBeCloseTo(WORLD_WIDTH/2);expect(c.y).toBeCloseTo(WORLD_HEIGHT/2);});
 it('keeps the visible area inside the map when zoomed in',()=>{const c={...defaultCamera(),zoom:2};panCamera(c,-1e5,-1e5,view);expect(c.x).toBeCloseTo(view.width/2/2);expect(c.y).toBeCloseTo(view.height/2/2);});
});
