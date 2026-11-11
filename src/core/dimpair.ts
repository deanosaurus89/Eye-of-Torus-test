// Which two features a distance is between, and how it should be drawn (2026.0.57).
// Point-like: circle or slot centre, point, sphere. Vector: plane, cylinder or cone axis, line.
// The measured points stay the same as the 0.56 rules wherever those rules already are the
// closest points (so locked distances do not move). Skew and tilted pairs draw a short
// connector; pairs that lie in one plane keep witness lines.
import type { FitResult } from './fit';
import { add, cross, dot, norm, scale, sub, unit, type Vec3 } from './linalg';
import { canonicalNormal } from './dim';

export type DimStyle = 'witness' | 'connector';
export type FeatureRole = 'point' | 'plane' | 'axis' | 'circle';

const PARALLEL = 1 - 1e-6;
const COPLANAR = 1e-4;

export function featureRole(f: FitResult): FeatureRole {
  if (f.type === 'Ebene') return 'plane';
  if (f.type === 'Linie' || f.type === 'Zylinder' || f.type === 'Kegel') return 'axis';
  if (f.type === 'Kreis' || f.type === 'Langloch') return 'circle';
  return 'point';
}

export interface PairMeasure {
  p1: Vec3;
  p2: Vec3;
  rule: string;
  pair: string;
  style: DimStyle;
  /** Unit normal of the plane the dimension wants, or null to keep the view plane. */
  plane: Vec3 | null;
}

const axisDir = (f: FitResult): Vec3 => unit((f.type === 'Linie' || f.type === 'Langloch') && f.direction ? f.direction : f.normal);

function projPlane(pl: FitResult, q: Vec3): Vec3 {
  const n = unit(pl.normal);
  return sub(q, scale(n, dot(sub(q, pl.center), n)));
}

function footOnAxis(f: FitResult, q: Vec3): Vec3 {
  const d = axisDir(f);
  return add(f.center, scale(d, dot(sub(q, f.center), d)));
}

function planeThrough(dir: Vec3): Vec3 {
  const n = unit(dir);
  const side: Vec3 = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  return canonicalNormal(cross(n, side));
}

function pack(p1: Vec3, p2: Vec3, rule: string, pair: string, style: DimStyle, plane: Vec3 | null): PairMeasure {
  return { p1, p2, rule, pair, style, plane };
}

function closestAxes(a: FitResult, b: FitResult): [Vec3, Vec3] {
  const d1 = axisDir(a), d2 = axisDir(b);
  if (Math.abs(dot(d1, d2)) > PARALLEL) {
    const off = sub(b.center, a.center);
    return [a.center, add(a.center, sub(off, scale(d1, dot(off, d1))))];
  }
  const r = sub(a.center, b.center);
  const B = dot(d1, d2), D = dot(d1, r), E = dot(d2, r), den = 1 - B * B;
  const s = (B * E - D) / den, t = (E - B * D) / den;
  return [add(a.center, scale(d1, s)), add(b.center, scale(d2, t))];
}

function axesCoplanar(a: FitResult, b: FitResult): boolean {
  const d1 = axisDir(a), d2 = axisDir(b);
  if (Math.abs(dot(d1, d2)) > PARALLEL) return true;
  return Math.abs(dot(sub(b.center, a.center), unit(cross(d1, d2)))) < COPLANAR;
}

function orderedPlane(planeIsA: boolean, foot: Vec3, point: Vec3): [Vec3, Vec3] {
  return planeIsA ? [foot, point] : [point, foot];
}

/** Measured points, the pair name, and whether witness lines are honest. */
export function measurePair(a: FitResult, b: FitResult): PairMeasure {
  const ra = featureRole(a), rb = featureRole(b);

  if (ra === 'plane' && rb === 'plane') {
    const na = unit(a.normal), nb = unit(b.normal);
    const parallel = Math.abs(dot(na, nb)) > PARALLEL;
    const dBA = Math.abs(dot(sub(b.center, a.center), na));
    const dAB = Math.abs(dot(sub(a.center, b.center), nb));
    const useA = parallel || dBA <= dAB + 1e-9;
    const p2 = useA ? b.center : a.center;
    const p1 = useA ? projPlane(a, b.center) : projPlane(b, a.center);
    if (parallel) return pack(p1, p2, 'parallel planes — normal distance', 'plane-plane', 'witness', planeThrough(na));
    const nCross = cross(na, nb);
    const seg = sub(p2, p1);
    const clean = norm(nCross) > 1e-8 && norm(seg) > 1e-9 && Math.abs(dot(unit(nCross), unit(seg))) < 1e-3;
    return pack(p1, p2, 'non-parallel planes — closest', 'plane-plane', clean ? 'witness' : 'connector',
      clean ? canonicalNormal(nCross) : (norm(seg) > 1e-9 ? planeThrough(seg) : null));
  }

  if (ra === 'plane' || rb === 'plane') {
    const pl = ra === 'plane' ? a : b;
    const other = ra === 'plane' ? b : a;
    const planeIsA = ra === 'plane';
    const ro = featureRole(other);
    const point = other.center;
    const foot = projPlane(pl, point);
    const [p1, p2] = orderedPlane(planeIsA, foot, point);
    const pn = unit(pl.normal);
    if (ro === 'axis') {
      const parallel = Math.abs(dot(axisDir(other), pn)) < 1e-3;
      let plane: Vec3 | null = planeThrough(pn);
      if (parallel) {
        const n = cross(axisDir(other), pn);
        if (norm(n) > 1e-8) plane = canonicalNormal(n);
      }
      // A non-parallel axis meets the plane. The value stays the distance of the axis
      // point (the centre) so an existing centre-to-plane result does not collapse to 0.
      return pack(p1, p2, parallel ? 'axis to plane' : 'axis point to plane', 'plane-axis', parallel ? 'witness' : 'connector', plane);
    }
    if (ro === 'circle') {
      const tilted = Math.abs(dot(unit(other.normal), pn)) < PARALLEL;
      return pack(p1, p2, tilted ? 'plane to tilted circle' : 'plane to circle', 'plane-circle', tilted ? 'connector' : 'witness', planeThrough(pn));
    }
    return pack(p1, p2, 'point to plane', 'point-plane', 'witness', planeThrough(pn));
  }

  if (ra === 'axis' && rb === 'axis') {
    const [q1, q2] = closestAxes(a, b);
    const skew = !axesCoplanar(a, b);
    let plane: Vec3 | null = null;
    if (!skew) {
      const n = cross(axisDir(a), sub(q2, q1));
      plane = norm(n) > 1e-8 ? canonicalNormal(n) : planeThrough(axisDir(a));
    } else {
      const seg = sub(q2, q1);
      plane = norm(seg) > 1e-9 ? planeThrough(seg) : null;
    }
    return pack(q1, q2, skew ? 'skew axes — closest' : 'axis to axis', 'axis-axis', skew ? 'connector' : 'witness', plane);
  }

  if (ra === 'axis' || rb === 'axis') {
    const ax = ra === 'axis' ? a : b;
    const pt = ra === 'axis' ? b : a;
    const foot = footOnAxis(ax, pt.center);
    const p1 = ra === 'axis' ? foot : pt.center;
    const p2 = ra === 'axis' ? pt.center : foot;
    const n = cross(axisDir(ax), sub(pt.center, ax.center));
    const plane = norm(n) > 1e-8 ? canonicalNormal(n) : null;
    const circle = featureRole(pt) === 'circle';
    const circleHoldsAxis = circle && Math.abs(dot(axisDir(ax), unit(pt.normal))) < 1e-3
      && Math.abs(dot(sub(ax.center, pt.center), unit(pt.normal))) < COPLANAR;
    const style: DimStyle = circle && !circleHoldsAxis ? 'connector' : 'witness';
    return pack(p1, p2, 'axis to point', 'axis-point', style, plane);
  }

  if (ra === 'circle' && rb === 'circle') {
    const na = unit(a.normal), nb = unit(b.normal);
    const parallel = Math.abs(dot(na, nb)) > PARALLEL;
    const height = Math.abs(dot(sub(b.center, a.center), na));
    const p1 = a.center, p2 = b.center;
    if (parallel && height < COPLANAR) return pack(p1, p2, 'coplanar circles', 'circle-circle', 'witness', canonicalNormal(na));
    if (parallel) {
      const lateral = sub(sub(p2, p1), scale(na, dot(sub(p2, p1), na)));
      const n = cross(na, lateral);
      const plane = norm(n) > 1e-8 ? canonicalNormal(n) : planeThrough(na);
      return pack(p1, p2, 'offset circles — height', 'circle-offset', 'connector', plane);
    }
    const seg = sub(p2, p1);
    const n = cross(seg, na);
    return pack(p1, p2, 'tilted circles — closest centres', 'circle-tilted', 'connector', norm(n) > 1e-8 ? canonicalNormal(n) : planeThrough(seg));
  }

  const circle = ra === 'circle' ? a : rb === 'circle' ? b : null;
  if (circle) {
    const other = circle === a ? b : a;
    const inside = Math.abs(dot(sub(other.center, circle.center), unit(circle.normal))) < COPLANAR;
    return pack(a.center, b.center, inside ? 'center to center' : 'offset from circle', 'point-point',
      inside ? 'witness' : 'connector', inside ? canonicalNormal(circle.normal) : null);
  }
  return pack(a.center, b.center, 'center to center', 'point-point', 'witness', null);
}
