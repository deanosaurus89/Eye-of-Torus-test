// Fixed dimension plane and engineering-drawing witness lines (2026.0.56).
// The plane is chosen once and stored with the feature. Geometry here does not read the camera.
import type { FitResult } from './fit';
import { add, cross, dot, norm, scale, sub, unit, type Vec3 } from './linalg';

export type DimComp = '3D' | 'X' | 'Y' | 'Z';

/** One readout for a distance. Annotation, dialog, tree, status and controls all use this.
 *  X/Y/Z are components of p2−p1 in the active coordinate system (world axes when `axes` is omitted). */
export function distanceComponent(delta: Vec3, comp: DimComp, axes?: { X: Vec3; Y: Vec3; Z: Vec3 } | null): number {
  const d = delta ?? [0, 0, 0];
  if (comp === '3D') return Math.hypot(d[0], d[1], d[2]);
  const u = axes?.[comp] ?? (comp === 'X' ? [1, 0, 0] : comp === 'Y' ? [0, 1, 0] : [0, 0, 1]);
  return Math.abs(d[0] * u[0] + d[1] * u[1] + d[2] * u[2]);
}

/** Unit normal with a stable sign (first non-zero component positive). */
export function canonicalNormal(n: Vec3): Vec3 {
  const u = unit(n);
  const k = Math.abs(u[0]) > 1e-8 ? 0 : Math.abs(u[1]) > 1e-8 ? 1 : 2;
  return (u[k] < 0 ? [-u[0], -u[1], -u[2]] : u) as Vec3;
}

function planeOf(f: FitResult): { o: Vec3; n: Vec3 } | null {
  if (f.type === 'Ebene' || f.type === 'Kreis' || f.type === 'Langloch') return { o: f.center, n: unit(f.normal) };
  return null;
}
function lineOf(f: FitResult): { o: Vec3; d: Vec3 } | null {
  if (f.type === 'Linie' || f.type === 'Zylinder' || f.type === 'Kegel') return { o: f.center, d: unit(f.direction ?? f.normal) };
  return null;
}
function pointOf(f: FitResult): Vec3 | null {
  if (f.type === 'Punkt' || f.type === 'Kugel') return f.center;
  return null;
}
const onPlane = (p: Vec3, pl: { o: Vec3; n: Vec3 }) => Math.abs(dot(sub(p, pl.o), pl.n)) < 1e-4;

/** Unique plane that contains both parent elements, or null when they do not share one. */
export function commonElementPlane(a: FitResult, b: FitResult): Vec3 | null {
  const pa = planeOf(a), pb = planeOf(b);
  if (pa && pb) {
    if (Math.abs(dot(pa.n, pb.n)) > 1 - 1e-6 && onPlane(pb.o, pa)) return canonicalNormal(pa.n);
    return null;
  }
  const la = lineOf(a), lb = lineOf(b);
  if (la && lb) {
    const n = cross(la.d, lb.d);
    if (norm(n) < 1e-8) {
      const n2 = cross(la.d, sub(lb.o, la.o));
      return norm(n2) > 1e-8 ? canonicalNormal(unit(n2)) : null;
    }
    const nU = unit(n);
    if (Math.abs(dot(sub(lb.o, la.o), nU)) < 1e-4) return canonicalNormal(nU);
    return null;
  }
  if (pa && lb && Math.abs(dot(lb.d, pa.n)) < 1e-4 && onPlane(lb.o, pa)) return canonicalNormal(pa.n);
  if (pb && la && Math.abs(dot(la.d, pb.n)) < 1e-4 && onPlane(la.o, pb)) return canonicalNormal(pb.n);
  const qa = pointOf(a), qb = pointOf(b);
  if (pa && qb && onPlane(qb, pa)) return canonicalNormal(pa.n);
  if (pb && qa && onPlane(qa, pb)) return canonicalNormal(pb.n);
  if (la && qb) { const n = cross(la.d, sub(qb, la.o)); if (norm(n) > 1e-8) return canonicalNormal(unit(n)); }
  if (lb && qa) { const n = cross(lb.d, sub(qa, lb.o)); if (norm(n) > 1e-8) return canonicalNormal(unit(n)); }
  return null;
}

/**
 * Default dimension plane.
 * 3D: the plane that contains both elements, otherwise the active view plane.
 * X/Y/Z: a plane that contains the measurement axis (the shared element plane when
 * the axis lies in it, otherwise the plane of the axis and both measured points).
 */
export function defaultDimPlane(p1: Vec3, p2: Vec3, u: Vec3, viewNormal: Vec3, comp: DimComp, parents: [FitResult, FitResult] | null): Vec3 {
  const axis = unit(u);
  const shared = parents ? commonElementPlane(parents[0], parents[1]) : null;
  if (comp === '3D') {
    if (shared && Math.abs(dot(shared, axis)) < 0.98) return shared;
    return canonicalNormal(viewNormal);
  }
  if (shared && Math.abs(dot(shared, axis)) < 1e-3) return shared;
  const spanned = cross(axis, sub(p2, p1));
  if (norm(spanned) > 1e-8) return canonicalNormal(unit(spanned));
  const tilt = cross(axis, unit(viewNormal));
  if (norm(tilt) > 1e-6) return canonicalNormal(unit(tilt));
  const up: Vec3 = Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0];
  return canonicalNormal(unit(cross(axis, up)));
}

/** Flip the stored normal once so the offset side initially points toward `upHint` (the camera up at creation). */
export function orientDimNormal(n: Vec3, u: Vec3, upHint: Vec3): Vec3 {
  let dir = sub(u, scale(n, dot(u, n)));
  if (norm(dir) < 1e-8) return n;
  dir = unit(dir);
  const side = cross(n, dir);
  return (dot(side, upHint) < 0 ? [-n[0], -n[1], -n[2]] : n) as Vec3;
}

export interface DimGeom {
  d1: Vec3; d2: Vec3; label: Vec3;
  side: Vec3; u: Vec3; normal: Vec3;
  p1: Vec3; p2: Vec3;
  /** feet of the real points on the dimension line */
  f1: Vec3; f2: Vec3;
  /** witness segments: gap at the point, overshoot past the dimension line */
  w1: [Vec3, Vec3]; w2: [Vec3, Vec3];
  /** Skew or tilted pair: the line is the short connector between the closest points. No witness lines. */
  connector?: boolean;
}

/**
 * Dimension line in the stored plane, parallel to the measurement direction.
 * Witness lines are the perpendiculars from the real measured points to that line.
 * `L` is the signed length along `u` (the axis component for X/Y/Z).
 */
export function buildDimGeometry(p1: Vec3, p2: Vec3, u: Vec3, L: number, normal: Vec3, height: number, along: number, gap: number, overshoot: number, style: 'witness' | 'connector' = 'witness'): DimGeom {
  const n = unit(normal);
  let up = sub(u, scale(n, dot(u, n)));
  if (norm(up) < 1e-8) {
    const alt: Vec3 = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    up = unit(cross(n, alt));
  } else up = unit(up);
  let side = cross(n, up);
  side = scale(side, 1 / (norm(side) || 1));
  if (style === 'connector') {
    const span = sub(p2, p1);
    const dir = norm(span) > 1e-9 ? unit(span) : up;
    const label = add(p1, scale(span, along));
    return { d1: p1, d2: p2, label, side, u: dir, normal: n, p1, p2, f1: p1, f2: p2, w1: [p1, p1], w2: [p2, p2], connector: true };
  }
  const mid = scale(add(p1, p2), 0.5);
  const proj = (p: Vec3): Vec3 => sub(p, scale(n, dot(sub(p, mid), n)));
  const a = proj(p1), b = proj(p2);
  const axisInPlane = Math.abs(dot(unit(u), n)) < 1e-4;
  const span = axisInPlane ? L : dot(sub(b, a), up);
  const d1 = add(a, scale(side, height));
  const d2 = add(d1, scale(up, span));
  const label = add(d1, scale(sub(d2, d1), along));
  const foot = (p: Vec3): Vec3 => add(d1, scale(up, dot(sub(p, d1), up)));
  const f1 = foot(p1), f2 = foot(p2);
  const witness = (point: Vec3, footP: Vec3): [Vec3, Vec3] => {
    const v = sub(footP, point);
    const len = norm(v);
    if (len < 1e-9) return [point, add(point, scale(side, overshoot))];
    const dir = scale(v, 1 / len);
    const g = Math.min(Math.max(0, gap), len * 0.45);
    return [add(point, scale(dir, g)), add(footP, scale(dir, overshoot))];
  };
  return { d1, d2, label, side, u: up, normal: n, p1, p2, f1, f2, w1: witness(p1, f1), w2: witness(p2, f2) };
}

/** Line opacity from |dot(plane normal, view direction)|. 1 is face-on, near 0 is edge-on. */
export function dimLineOpacity(facing: number): number {
  const c = Math.max(0, Math.min(1, facing));
  if (c >= 0.35) return 1;
  if (c <= 0.05) return 0.12;
  const t = (c - 0.05) / 0.3;
  return 0.12 + 0.88 * t * t * (3 - 2 * t);
}
