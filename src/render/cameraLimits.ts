/**
 * The orbit camera's limits and projection constants (ADR-0025, WP-047): the only place they are written.
 * Angles are radians; distances are world units (one unit is one metre of the disclosed abstraction, ADR-0002).
 */
import {MEDIUM_HEIGHT,MEDIUM_WIDTH} from '../game/world';
const DEG = Math.PI / 180;

/** Vertical field of view. Narrow enough that the oblique ground view keeps its plan-like readability, wide enough for depth. */
export const FOV_Y = 35 * DEG;
/** Pitch is measured down from horizontal: 35 degrees is the flattest the camera goes, 80 nearly straight down. With a 35 degree
 * field of view the top ray of the frame is then never above 17.5 degrees below the horizon, so every pixel looks at ground. */
export const MIN_PITCH = 35 * DEG, MAX_PITCH = 80 * DEG;
/** Distance from the ground target to the eye. The minimum keeps the eye above the tallest ground and aircraft (about 60 units)
 * even at the flattest pitch (200 * sin 35 = 115); the maximum shows the whole Medium map with margin (a larger map is panned, not shown whole) and bounds the plan's work
 * (the opening scene at the maximum distance and minimum pitch is within `FRAME_BUDGET`, tested). */
export const MIN_DISTANCE = 200, MAX_DISTANCE = 2000;
/**
 * Near and far planes, as distances along the view axis.
 * Depth precision is what limits them: a 24-bit depth buffer resolves a view-space distance z to about z^2 / (NEAR * 2^24).
 * With NEAR = 40 that is 0.021 units at the farthest ground the camera can see (about 3750 units: at MAX_DISTANCE and MIN_PITCH
 * the top ray of the frame meets the ground there), well under the smallest offset between ground-level layers (the fog sheet,
 * 0.12 above the terrain), so terrain and fog, ore and markers do not fight. Pulling NEAR in 100 times would multiply the error
 * by 100 (2.1 units) and make them flicker. NEAR cannot be much larger: the closest thing the camera can be asked to show is an
 * aircraft 55 units from the eye at MIN_DISTANCE. FAR must clear the farthest ground; 5000 does, with margin.
 */
export const NEAR = 40, FAR = 5000;
/** Default pose: about the ground a new game showed at zoom 1 (roughly 900 x 900 units in a 886 x 770 view), looking north. */
export const DEFAULT_DISTANCE = 1200, DEFAULT_PITCH = 55 * DEG;
/** The battlefield the camera's target may be over: 0..width by 0..height, from the active layout (`cameraLimitsFor`). */
export interface CameraLimits {width:number;height:number}
export const cameraLimitsFor=(world:CameraLimits):CameraLimits=>({width:world.width,height:world.height});
/** Medium's (Iron Valley's) limits: what the camera functions use when a caller gives none. */
export const MEDIUM_LIMITS:CameraLimits=Object.freeze({width:MEDIUM_WIDTH,height:MEDIUM_HEIGHT});
/** The terrain height range any map in `terrain.ts` stays within, for marching rays (the tallest layout reaches about 31). */
export const GROUND_MIN = -35, GROUND_MAX = 35;
