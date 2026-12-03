import {describe,it,expect,afterEach} from 'vitest';
import {IRON_VALLEY,setTerrain} from './terrain';
import {MOBILE,fastStarts,scanStarts,startsFor} from './arrivalSupport';

/**
 * The rest of the arrival scan (WP-035). arrival.test.ts runs the first seeded starts of every mobile kind; this file runs the others, so
 * together they are the full sample: 200 starts for a ship, 100 for the other kinds. Ships need the full sample because some mutants
 * are caught by only 1-9 of 200 ship starts. About a second and a half of wall time, which the fast suite's budget does not have.
 */
afterEach(()=>setTerrain(IRON_VALLEY));

describe('arrival at a waypoint, remaining seeded starts',()=>{
 it.each(MOBILE)('%s reaches a waypoint 2-40 units away from any heading and speed (starts after the fast suite\'s)',(kind)=>{
  const from=fastStarts(kind),to=startsFor(kind),failed=scanStarts(kind,from,to);
  expect(failed.length,`${kind}: ${failed.length}/${to-from} never arrive, first ${failed[0]}`).toBe(0);
 },30_000);
});
