import {FAR,FOV_Y,NEAR} from './cameraLimits';

/** The one projection of the battlefield: world (x, y, z) to clip space, as a column-major 4x4 matrix with a perspective divide.
 * Every vertex shader, `worldToScreen`, the frustum planes, the level-of-detail scale and `pickMesh` go through `viewProjection`;
 * no other code repeats the formula. `screenRay` is its inverse, built from the same `cameraBasis` and constants. */
export type Mat4 = Float32Array | Float64Array;
/** The orbit camera: a ground target (z = 0), the distance from it to the eye, yaw about the vertical (radians, 0 looks toward
 * decreasing world y) and pitch down from horizontal. Structurally satisfied by `Camera`. */
export interface ProjectionCamera { x: number; y: number; distance: number; yaw: number; pitch: number }
/** Canvas size in CSS pixels. */
export interface ProjectionView { width: number; height: number }
/** A point in clip space before the divide: NDC is (x, y, z) / w, and w is the distance along the view axis. */
export interface ClipPoint { x: number; y: number; z: number; w: number }
/** A point in centred screen pixels (origin at the view centre, y down) and its distance along the view axis. */
export interface ScreenPoint { x: number; y: number; depth: number }

/** The camera's eye position and orthonormal axes (right, up, forward), world space. */
export interface Basis { ex: number; ey: number; ez: number; rx: number; ry: number; rz: number; ux: number; uy: number; uz: number; fx: number; fy: number; fz: number }
export const newBasis = (): Basis => ({ ex: 0, ey: 0, ez: 0, rx: 0, ry: 0, rz: 0, ux: 0, uy: 0, uz: 0, fx: 0, fy: 0, fz: 0 });

/** Fills `b` from the camera. At yaw 0 right is +x and forward points toward -y and down; yaw turns the view clockwise seen from above. */
export function cameraBasis(c: ProjectionCamera, b: Basis): Basis {
  const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw), sp = Math.sin(c.pitch), cp = Math.cos(c.pitch);
  b.rx = cy; b.ry = -sy; b.rz = 0;
  b.fx = -sy * cp; b.fy = -cy * cp; b.fz = -sp;
  b.ux = -sy * sp; b.uy = -cy * sp; b.uz = cp;
  b.ex = c.x - b.fx * c.distance; b.ey = c.y - b.fy * c.distance; b.ez = -b.fz * c.distance;
  return b;
}

const basis = newBasis();
/** Writes the view-projection matrix into `out` (allocated once by the caller) and returns it.
 * clip.x = ax * right.(p - eye), clip.y = ay * up.(p - eye), clip.w = fwd.(p - eye), clip.z = A * w + B, with ay = 1 / tan(fov / 2),
 * ax = ay * H / W, and A, B chosen so NDC depth is -1 at the near plane and +1 at the far plane (the GL depth test is LESS). */
export function viewProjection(camera: ProjectionCamera, view: ProjectionView, out: Mat4): Mat4 {
  const b = cameraBasis(camera, basis);
  const ay = 1 / Math.tan(FOV_Y / 2), ax = ay * view.height / view.width, A = (FAR + NEAR) / (FAR - NEAR), B = -2 * FAR * NEAR / (FAR - NEAR);
  out[0] = ax * b.rx; out[1] = ay * b.ux; out[2] = A * b.fx; out[3] = b.fx;
  out[4] = ax * b.ry; out[5] = ay * b.uy; out[6] = A * b.fy; out[7] = b.fy;
  out[8] = ax * b.rz; out[9] = ay * b.uz; out[10] = A * b.fz; out[11] = b.fz;
  const re = b.rx * b.ex + b.ry * b.ey + b.rz * b.ez, ue = b.ux * b.ex + b.uy * b.ey + b.uz * b.ez, fe = b.fx * b.ex + b.fy * b.ey + b.fz * b.ez;
  out[12] = -ax * re; out[13] = -ay * ue; out[14] = -A * fe + B; out[15] = -fe;
  return out;
}

/** The overlay pass's matrix: vertices are centred screen pixels (x right, y down, z = 0), clip = pixels / half the view. */
export function screenProjection(view: ProjectionView, out: Mat4): Mat4 {
  out.fill(0);
  out[0] = 2 / view.width; out[5] = -2 / view.height; out[10] = 1; out[15] = 1;
  return out;
}

/** Transforms a world point by `m` into `out`. */
export function transformPoint(m: Mat4, x: number, y: number, z: number, out: ClipPoint): ClipPoint {
  out.x = m[0] * x + m[4] * y + m[8] * z + m[12];
  out.y = m[1] * x + m[5] * y + m[9] * z + m[13];
  out.z = m[2] * x + m[6] * y + m[10] * z + m[14];
  out.w = m[3] * x + m[7] * y + m[11] * z + m[15];
  return out;
}

const clip: ClipPoint = { x: 0, y: 0, z: 0, w: 0 };
/** Centred screen pixels of a world point through `m` (built by `viewProjection` for the same `view`), or null when the point is
 * nearer than the near plane (behind the camera included) or beyond the far plane. The point may still lie outside the view. */
export function projectToScreen(m: Mat4, view: ProjectionView, x: number, y: number, z: number, out: ScreenPoint): ScreenPoint | null {
  const p = transformPoint(m, x, y, z, clip);
  if (!(p.w >= NEAR) || p.w > FAR) return null;
  out.x = p.x / p.w * view.width / 2; out.y = -p.y / p.w * view.height / 2; out.depth = p.w;
  return out;
}

/** Pixels per world unit, perpendicular to the view axis, at a point `depth` along it. */
export const pixelsPerUnit = (depth: number, view: ProjectionView): number => view.height / (2 * Math.tan(FOV_Y / 2) * depth);

/** The scale level of detail is chosen at for a world point: pixels per unit at its distance along the view axis (never closer
 * than the near plane). The plan and picking both call this, so they keep the same parts. */
export function detailScale(m: Mat4, view: ProjectionView, x: number, y: number, z: number): number {
  return pixelsPerUnit(Math.max(NEAR, transformPoint(m, x, y, z, clip).w), view);
}

/** The six frustum planes of `m` as normalised (nx, ny, nz, d) quadruples: left, right, bottom, top, near, far. A point is inside
 * a plane when nx*x + ny*y + nz*z + d >= 0 (Gribb and Hartmann: sums and differences of the matrix rows). */
export function frustumPlanes(m: Mat4, out: Float64Array): Float64Array {
  for (let i = 0; i < 6; i++) {
    const row = i >> 1, sign = i & 1 ? -1 : 1, o = i * 4;
    // plane = row3 + sign * row`row`; row r of a column-major matrix is m[r], m[4 + r], m[8 + r], m[12 + r]
    let a = m[3] + sign * m[row], b = m[7] + sign * m[4 + row], c = m[11] + sign * m[8 + row], d = m[15] + sign * m[12 + row];
    const n = Math.hypot(a, b, c);
    a /= n; b /= n; c /= n; d /= n;
    out[o] = a; out[o + 1] = b; out[o + 2] = c; out[o + 3] = d;
  }
  return out;
}

/** Is any part of the sphere inside all six planes. Conservative at the corners, as every plane test is. */
export function sphereInFrustum(planes: Float64Array, x: number, y: number, z: number, radius: number): boolean {
  for (let i = 0; i < 24; i += 4) if (planes[i] * x + planes[i + 1] * y + planes[i + 2] * z + planes[i + 3] < -radius) return false;
  return true;
}
