import {actorRadius,drawnParts} from '../render/MeshLOD';
import {type Vec,transformPart} from '../render/EquipmentMeshes';
import {surfaceHeight,type Camera} from '../render/Camera';
import {NEAR,FAR} from '../render/cameraLimits';
import {pixelsPerUnit,projectToScreen,transformPoint,viewProjection,type ClipPoint,type ProjectionView,type ScreenPoint} from '../render/math';
import type {Actor} from '../game/engine';

/** Depths (distances along the view axis) closer than this are a tie: coincident faces differ only by float rounding (about 1e-12
 * at the far plane), so the first actor listed wins; a gap of 1e-8 or more is a real difference and the nearer wins (WP-045). */
export const TIE = 1e-9;
/** Does a face at `depth` beat the nearest so far? Only by more than the tie tolerance, so a tie keeps the first. */
export const nearer = (depth: number, nearest: number): boolean => depth < nearest - TIE;
interface Corner { x: number; y: number; w: number }
const matrix = new Float64Array(16), clip: ClipPoint = { x: 0, y: 0, z: 0, w: 0 };
const centre: ScreenPoint = { x: 0, y: 0, depth: 0 };
const p: Corner = { x: 0, y: 0, w: 0 }, q: Corner = { x: 0, y: 0, w: 0 }, r: Corner = { x: 0, y: 0, w: 0 };

/** The distance in pixels from the projection of a bounding sphere's centre, at `depth` along the view axis, within which every point
 * of the sphere projects. A point within `radius` of the centre moves on screen by at most f * radius * (1 + t) / (depth - radius),
 * where f is the pixels per unit at depth 1 and t the tangent of the view angle to the centre, below 1 for any view up to about
 * 3 : 1; so twice f * radius / (depth - radius) bounds it, with two pixels for rounding. Infinite when the
 * camera is inside the sphere. */
export const screenReach = (depth: number, radius: number, view: ProjectionView): number =>
  depth > radius ? 2 * pixelsPerUnit(1, view) * radius / (depth - radius) + 2 : Infinity;

/**
 * Perspective ray intersection via projected triangle barycentric coordinates, through the renderer's own matrix
 * (`viewProjection` for the real view). (x, y) are centred screen pixels, y down. Of the triangles under the pixel the one
 * NEAREST the camera wins: the distance along the view axis is interpolated perspective-correctly (1/w is linear in screen
 * space), and the GL depth test keeps the smaller of the same quantity, so the pick agrees with what is drawn. A triangle with a
 * corner behind the near plane or beyond the far plane is not pickable, and neither is anything off the view.
 */
export function pickMesh(actors: Actor[], x: number, y: number, camera: Camera, view: ProjectionView, time: number): Actor | undefined {
  const hw = view.width / 2, hh = view.height / 2;
  if (!(Math.abs(x) <= hw && Math.abs(y) <= hh)) return undefined;
  const m = viewProjection(camera, view, matrix);
  let best: Actor | undefined, nearest = Infinity;
  for (const a of actors) {
    if (a.embarkedIn) continue;
    const cos = Math.cos(a.angle), sin = Math.sin(a.angle), base = surfaceHeight(a.x, a.y);
    // Cheap reject: the pixel must lie within the screen circle that encloses the actor's bounding sphere (see `screenReach`).
    const c0 = projectToScreen(m, view, a.x, a.y, base, centre), radius = actorRadius(a, time);
    if (!c0) continue;
    if (Math.hypot(x - c0.x, y - c0.y) > screenReach(c0.depth, radius, view)) continue;
    for (const { part } of drawnParts(a, time, m, view, base)) {
      const corner = (v: Vec, out: Corner) => {
        const l = transformPart(part, v), c = transformPoint(m, a.x + l[0] * cos - l[1] * sin, a.y + l[0] * sin + l[1] * cos, base + l[2], clip);
        out.w = c.w; out.x = c.x / c.w * hw; out.y = -c.y / c.w * hh;
      };
      for (const f of part.faces) {
        corner(f.a, p); corner(f.b, q); corner(f.c, r);
        if (Math.min(p.w, q.w, r.w) < NEAR || Math.max(p.w, q.w, r.w) > FAR) continue;
        const det = (q.y - r.y) * (p.x - r.x) + (r.x - q.x) * (p.y - r.y);
        if (Math.abs(det) < 1e-9) continue;
        const u = ((q.y - r.y) * (x - r.x) + (r.x - q.x) * (y - r.y)) / det, v = ((r.y - p.y) * (x - r.x) + (p.x - r.x) * (y - r.y)) / det, w = 1 - u - v;
        if (Math.min(u, v, w) < -1e-8) continue;
        const depth = 1 / (u / p.w + v / q.w + w / r.w);
        if (nearer(depth, nearest)) { nearest = depth; best = a; }
      }
    }
  }
  return best;
}
