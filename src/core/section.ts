// Display-only interior view: back-face test and clipping planes.
// Nothing here reads or writes a feature, a fit, or a Prüfmerkmal.
import type { Vec3 } from './linalg';

/** Keep the half-space n·p + d >= 0. */
export interface ClipPlane { n: Vec3; d: number }

export interface BBox { min: Vec3; max: Vec3 }

export type SectionAxis = 'X' | 'Y' | 'Z' | 'view';

/** Per-view section. Not stored in a project or a measurement result. */
export interface InteriorState {
  backHide: boolean;
  mode: 'off' | 'plane' | 'box';
  axis: SectionAxis;
  flip: boolean;
  /** 0 = min corner of the bounds, 1 = max, along the section axis. */
  t: number;
  /** Camera look direction captured when the user picks Blick. Not updated while orbiting. */
  viewDir: Vec3 | null;
  /** Six fractions of the bounds: minX, minY, minZ, maxX, maxY, maxZ. */
  box: [number, number, number, number, number, number];
}

export function keepPoint(p: Vec3, planes: readonly ClipPlane[], eps = 1e-6): boolean {
  for (const pl of planes) {
    if (pl.n[0] * p[0] + pl.n[1] * p[1] + pl.n[2] * p[2] + pl.d < -eps) return false;
  }
  return true;
}

/** The triangle front faces the camera when the normal points against the ray (rayDir leaves the camera). */
export function frontFacing(normal: Vec3, rayDir: Vec3): boolean {
  return normal[0] * rayDir[0] + normal[1] * rayDir[1] + normal[2] * rayDir[2] <= 0;
}

/** A ray hit is drawable. Back-face hiding applies only when a face normal exists (not to a point cloud). */
export function acceptHit(normal: Vec3 | null, rayDir: Vec3, point: Vec3, planes: readonly ClipPlane[], backHide: boolean): boolean {
  if (!keepPoint(point, planes)) return false;
  if (backHide && normal && !frontFacing(normal, rayDir)) return false;
  return true;
}

function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}

/** World-axis plane. flip false keeps the positive side of the axis (coord >= position). */
export function axisSection(box: BBox, axis: 0 | 1 | 2, t: number, flip: boolean): ClipPlane {
  const pos = lerp(box.min[axis], box.max[axis], t);
  const n: Vec3 = [0, 0, 0];
  n[axis] = flip ? -1 : 1;
  return { n, d: flip ? pos : -pos };
}

function unitDir(d: Vec3): Vec3 {
  const l = Math.hypot(d[0], d[1], d[2]);
  if (l < 1e-12) return [0, 0, -1];
  return [d[0] / l, d[1] / l, d[2] / l];
}

/** Plane across the bounds along the camera look direction. flip false keeps the far side (the side the camera looks toward). */
export function viewSection(box: BBox, dir: Vec3, t: number, flip: boolean): ClipPlane {
  const u = unitDir(dir);
  let lo = Infinity, hi = -Infinity;
  for (const x of [box.min[0], box.max[0]]) for (const y of [box.min[1], box.max[1]]) for (const z of [box.min[2], box.max[2]]) {
    const s = u[0] * x + u[1] * y + u[2] * z;
    if (s < lo) lo = s;
    if (s > hi) hi = s;
  }
  const s = lo + (hi - lo) * clamp01(t);
  const sign = flip ? -1 : 1;
  return { n: [sign * u[0], sign * u[1], sign * u[2]], d: -sign * s };
}

/** Six inward planes. A fraction pair at 0 and 1 is the full bounds and keeps the surface. */
export function boxSection(box: BBox, minT: Vec3, maxT: Vec3): ClipPlane[] {
  const planes: ClipPlane[] = [];
  for (let a = 0; a < 3; a++) {
    let loT = minT[a], hiT = maxT[a];
    if (loT > hiT) { const s = loT; loT = hiT; hiT = s; }
    const lo = lerp(box.min[a], box.max[a], loT);
    const hi = lerp(box.min[a], box.max[a], hiT);
    const nLo: Vec3 = [0, 0, 0]; nLo[a] = 1;
    const nHi: Vec3 = [0, 0, 0]; nHi[a] = -1;
    planes.push({ n: nLo, d: -lo }, { n: nHi, d: hi });
  }
  return planes;
}

export function sectionPlanes(s: Pick<InteriorState, 'mode' | 'axis' | 'flip' | 't' | 'viewDir' | 'box'>, box: BBox): ClipPlane[] {
  if (s.mode === 'off') return [];
  if (s.mode === 'box') return boxSection(box, [s.box[0], s.box[1], s.box[2]], [s.box[3], s.box[4], s.box[5]]);
  if (s.axis === 'view') return [viewSection(box, s.viewDir ?? [0, 0, -1], s.t, s.flip)];
  const axis = s.axis === 'X' ? 0 : s.axis === 'Y' ? 1 : 2;
  return [axisSection(box, axis, s.t, s.flip)];
}
