/** The one projection of the battlefield: world (x, y, z) to clip space, as a column-major 4x4 matrix.
 * Every vertex shader, `projectPoint` and `pickMesh` go through this; no other code repeats the formula. */
export type Mat4 = Float32Array | Float64Array;
/** The camera fields the projection reads (structurally satisfied by the UI's Camera). */
export interface ProjectionCamera { x: number; y: number; zoom: number; rotation: number }
/** Canvas size in CSS pixels. */
export interface ProjectionView { width: number; height: number }
/** A point in clip space; `z` is NDC depth, smaller is nearer (the GL depth test is LESS). */
export interface ClipPoint { x: number; y: number; z: number }

/** Ground metres of height shown as screen pixels of vertical lift (the oblique projection's tilt). */
export const HEIGHT_TILT = 0.25;
/** World height divided by this is NDC depth, negated: higher ground is nearer. */
export const DEPTH_RANGE = 200;

/** Writes the view-projection matrix into `out` (allocated once by the caller) and returns it.
 * clip.x = 2*zoom/W * R(p - c).x, clip.y = -2*zoom/H * (R(p - c).y - TILT*z), clip.z = -z/RANGE, clip.w = 1,
 * where R rotates by camera.rotation about the camera centre. */
export function viewProjection(camera: ProjectionCamera, view: ProjectionView, out: Mat4): Mat4 {
  const s = Math.sin(camera.rotation), t = Math.cos(camera.rotation);
  const a = 2 * camera.zoom / view.width, b = 2 * camera.zoom / view.height;
  // column 0 (world x), column 1 (world y), column 2 (world z), column 3 (translation)
  out[0] = a * t;  out[1] = -b * s; out[2] = 0;                 out[3] = 0;
  out[4] = -a * s; out[5] = -b * t; out[6] = 0;                 out[7] = 0;
  out[8] = 0;      out[9] = b * HEIGHT_TILT; out[10] = -1 / DEPTH_RANGE; out[11] = 0;
  out[12] = -a * (t * camera.x - s * camera.y);
  out[13] = b * (s * camera.x + t * camera.y);
  out[14] = 0;
  out[15] = 1;
  return out;
}

/** Transforms a world point by `m` into `out` (the projection is affine, so w stays 1 and no divide is needed). */
export function transformPoint(m: Mat4, x: number, y: number, z: number, out: ClipPoint): ClipPoint {
  out.x = m[0] * x + m[4] * y + m[8] * z + m[12];
  out.y = m[1] * x + m[5] * y + m[9] * z + m[13];
  out.z = m[2] * x + m[6] * y + m[10] * z + m[14];
  return out;
}
