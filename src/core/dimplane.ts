// Principal dimension plane and the projected picture (2026.0.58).
// The measured value stays in computeDistance / the angle construction.
// This module only chooses XY, XZ or YZ of the active frame and lays the
// drawing into that plane. It does not read the camera.
import type { FitResult } from './fit';
import { add, cross, dot, norm, scale, sub, unit, solve, type Vec3 } from './linalg';
import { canonicalNormal } from './dim';
import { angleVariantFromCursor } from './anglepick';
import type { AngleVariant } from './anglevar';
export type PlaneId = 'XY' | 'XZ' | 'YZ';
export type DimComp = '3D' | 'X' | 'Y' | 'Z';

/** Another plane replaces the current one only when its |dot(view, normal)| leads by at least this much. */
export const PLANE_DOMINANCE = 0.08;

export interface AxisFrame { X: Vec3; Y: Vec3; Z: Vec3 }

export const WORLD_FRAME: AxisFrame = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };

export function frameFromR(R: [Vec3, Vec3, Vec3] | null | undefined): AxisFrame {
  if (!R) return WORLD_FRAME;
  return { X: unit(R[0]), Y: unit(R[1]), Z: unit(R[2]) };
}

/** Unit normal of a principal plane. XY → Z, XZ → Y, YZ → X, canonical sign. */
export function planeNormal(frame: AxisFrame, id: PlaneId): Vec3 {
  const n = id === 'XY' ? frame.Z : id === 'XZ' ? frame.Y : frame.X;
  return canonicalNormal(unit(n));
}

export function planeScore(viewDir: Vec3, normal: Vec3): number {
  const v = norm(viewDir) < 1e-12 ? ([0, 0, 1] as Vec3) : unit(viewDir);
  return Math.abs(dot(v, unit(normal)));
}

/**
 * Principal plane closest to the view (largest |dot(viewDir, normal)|).
 * With a current plane, a neighbour wins only when it leads by `margin`.
 */
export function proposePrincipalPlane(viewDir: Vec3, frame: AxisFrame, current: PlaneId | null, margin = PLANE_DOMINANCE): PlaneId {
  const ids: PlaneId[] = ['XY', 'XZ', 'YZ'];
  const score = (id: PlaneId) => planeScore(viewDir, planeNormal(frame, id));
  let best: PlaneId = current ?? 'XY';
  let bestS = current ? score(current) : -1;
  for (const id of ids) {
    const s = score(id);
    if (s > bestS + 1e-12) { best = id; bestS = s; }
  }
  if (!current) return best;
  if (best !== current && bestS >= score(current) + margin - 1e-12) return best;
  return current;
}

/**
 * Plane a distance drag uses. A plane the user picked in the dialog wins.
 * Until then, creation follows the plane the view faces.
 */
export function planeOnDrag(chosen: PlaneId | null, view: PlaneId, userChose: boolean): PlaneId {
  if (userChose && chosen) return chosen;
  return view;
}

/** Changing the dimension plane drops the offset that belonged to the previous plane. */
export function placementAfterPlaneChange<T extends { planeId?: PlaneId | null; height?: number; along?: number; extStart?: number; extEnd?: number }>(prev: T, next: PlaneId): T {
  if (prev.planeId === next) return { ...prev, planeId: next };
  return { ...prev, planeId: next, height: undefined, along: 0.5, extStart: 0, extEnd: 0 };
}

/** 3D plus the two axes that lie in the plane. The axis along the normal is absent. */
export function compsForPlane(id: PlaneId): DimComp[] {
  if (id === 'XY') return ['3D', 'X', 'Y'];
  if (id === 'XZ') return ['3D', 'X', 'Z'];
  return ['3D', 'Y', 'Z'];
}

export function planeIdOfNormal(n: Vec3 | null | undefined, frame: AxisFrame): PlaneId | null {
  if (!n || norm(n) < 1e-12) return null;
  let best: PlaneId | null = null;
  let bestD = 0.98;
  for (const id of ['XY', 'XZ', 'YZ'] as PlaneId[]) {
    const d = Math.abs(dot(unit(n), planeNormal(frame, id)));
    if (d > bestD) { best = id; bestD = d; }
  }
  return best;
}

/** Axes of `frame` that lie in the plane (perpendicular to its normal), plus 3D. */
export function compsForNormal(n: Vec3, frame: AxisFrame): DimComp[] {
  const id = planeIdOfNormal(n, frame);
  if (id) return compsForPlane(id);
  const N = unit(n);
  const out: DimComp[] = ['3D'];
  const axes: [DimComp, Vec3][] = [['X', frame.X], ['Y', frame.Y], ['Z', frame.Z]];
  const lying = axes.filter(([, a]) => Math.abs(dot(a, N)) < 0.25).map(([c]) => c);
  const pick = lying.length >= 2 ? lying : axes.slice().sort((a, b) => Math.abs(dot(a[1], N)) - Math.abs(dot(b[1], N))).slice(0, 2).map(([c]) => c);
  for (const c of pick) if (!out.includes(c)) out.push(c);
  return out;
}

const axisLike = (f: FitResult) => f.type === 'Linie' || f.type === 'Zylinder' || f.type === 'Kegel';

function axisDir(f: FitResult): Vec3 {
  return unit((f.type === 'Linie' || f.type === 'Langloch') && f.direction ? f.direction : (f.direction ?? f.normal));
}

function closestOnAxis(a: FitResult, b: FitResult): Vec3 {
  const d1 = axisDir(a), d2 = axisDir(b);
  if (Math.abs(dot(d1, d2)) > 1 - 1e-6) return a.center;
  const r = sub(a.center, b.center);
  const B = dot(d1, d2), D = dot(d1, r), E = dot(d2, r), den = 1 - B * B;
  const s = (B * E - D) / (den || 1);
  return add(a.center, scale(d1, s));
}

/**
 * Where a witness line starts.
 * Plane: centroid. Circle, slot, sphere, point: centre.
 * Cylinder, cone, line: the point on the axis closest to the other feature
 * (to the other axis, or to the other centre).
 */
export function referencePoint(f: FitResult, other: FitResult): Vec3 {
  if (!axisLike(f)) return [f.center[0], f.center[1], f.center[2]];
  if (axisLike(other)) return closestOnAxis(f, other);
  const d = axisDir(f);
  return add(f.center, scale(d, dot(sub(other.center, f.center), d)));
}

export interface WitnessParts {
  /** In the dimension plane, from the projected reference (with a gap) to past the dimension line. */
  solid: [Vec3, Vec3];
  /** Drop from the real reference point onto the plane, when that drop is not zero. Dashed. */
  dash: [Vec3, Vec3] | null;
}

export interface ProjDim {
  d1: Vec3; d2: Vec3; label: Vec3;
  side: Vec3; u: Vec3; normal: Vec3;
  ref1: Vec3; ref2: Vec3;
  w1: [Vec3, Vec3]; w2: [Vec3, Vec3];
  dash1: [Vec3, Vec3] | null; dash2: [Vec3, Vec3] | null;
}

/**
 * Dimension line in `normal`'s plane. The line follows the measured direction
 * and, when that direction lies in the plane, has length `L` (the calculated
 * value, signed). Witnesses start at the reference points. The part of a
 * witness that only exists to reach the plane is returned separately so it
 * can be dashed. A small angle between real planes does not change the
 * construction: both points are projected, nothing is divided by the angle.
 */
export function buildProjectedDim(
  ref1: Vec3, ref2: Vec3, meas1: Vec3, meas2: Vec3,
  u: Vec3, L: number, normal: Vec3,
  height: number, along: number, gap: number, overshoot: number,
): ProjDim {
  const n = unit(normal);
  let up = sub(unit(norm(u) > 1e-12 ? u : [1, 0, 0]), scale(n, dot(unit(norm(u) > 1e-12 ? u : [1, 0, 0]), n)));
  if (norm(up) < 1e-8) {
    const alt: Vec3 = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    up = unit(cross(n, alt));
  } else up = unit(up);
  let side = cross(n, up);
  side = scale(side, 1 / (norm(side) || 1));
  const anchor = scale(add(meas1, meas2), 0.5);
  const proj = (p: Vec3): Vec3 => sub(p, scale(n, dot(sub(p, anchor), n)));
  const a = proj(meas1), b = proj(meas2);
  // In the plane the line has the calculated length. Out of the plane (a 3D value on XZ, tilted
  // circles) the witnesses meet the line at the projected separation, which is shorter than L.
  // Drawing L anyway leaves a residual overhang with the arrowheads past the witnesses.
  const dirU = unit(norm(u) > 1e-12 ? u : [1, 0, 0]);
  const inPlane = Math.abs(dot(dirU, n)) < 1e-3;
  const span = inPlane ? L : dot(sub(b, a), up);
  const d1 = add(a, scale(side, height));
  const d2 = add(d1, scale(up, span));
  // Drag follows the drawn line. A negative axis component runs d2 back along `up`, so the handle direction is that way too.
  const drawn = Math.abs(span) < 1e-9 ? up : (span > 0 ? up : scale(up, -1));
  const label = add(d1, scale(sub(d2, d1), Math.max(-0.65, Math.min(1.65, along))));
  const footOf = (p: Vec3): Vec3 => add(d1, scale(up, dot(sub(p, d1), up)));
  const one = (ref: Vec3): WitnessParts => {
    const on = proj(ref);
    const foot = footOf(on);
    const drop = sub(on, ref);
    const dropLen = norm(drop);
    let dash: [Vec3, Vec3] | null = null;
    if (dropLen > 1e-4) {
      const dir = scale(drop, 1 / dropLen);
      const g = Math.min(Math.max(0, gap), dropLen * 0.45);
      dash = [add(ref, scale(dir, g)), on];
    }
    const v = sub(foot, on);
    const len = norm(v);
    if (len < 1e-9) {
      const g = dash ? 0 : Math.min(gap, 0.2);
      return { solid: [add(on, scale(side, g)), add(foot, scale(side, overshoot))], dash };
    }
    const dir = scale(v, 1 / len);
    const g = dash ? 0 : Math.min(Math.max(0, gap), len * 0.45);
    return { solid: [add(on, scale(dir, g)), add(foot, scale(dir, overshoot))], dash };
  };
  const w1 = one(ref1), w2 = one(ref2);
  return {
    d1, d2, label, side, u: drawn, normal: n, ref1, ref2,
    w1: w1.solid, w2: w2.solid, dash1: w1.dash, dash2: w2.dash,
  };
}

export interface AngleGeom {
  vertex: Vec3;
  /** Unit axis of the sweep. Parallel to the dimension plane. */
  axis: Vec3;
  /** Unit start leg, in the plane. */
  a: Vec3;
  /** Unit projected second leg, in the plane (the feature direction, not the end of a long sweep). */
  leg: Vec3;
  sweep: number;
  radius: number;
  along: number;
  label: Vec3;
  normal: Vec3;
}

export interface AngleFrame {
  /** Fixed point: on the intersection, or the closest common-perpendicular point. Dragging does not move it. */
  vertex: Vec3;
  /** Unit normal of the arc plane. For two planes this is the intersection direction. */
  normal: Vec3;
  /** Unit leg from the vertex along the first feature, lying in the arc plane. */
  legA: Vec3;
  /** Unit leg from the vertex along the second feature, lying in the arc plane. */
  legB: Vec3;
}

const LINE_TYPES = new Set(['Linie', 'Zylinder', 'Kegel', 'Kreis', 'Langloch', 'Torus']);

/** Direction that defines the angle: a plane normal, otherwise the axis (line, slot, circle, cylinder, cone, torus). */
export function angleDir(f: FitResult): Vec3 {
  if ((f.type === 'Linie' || f.type === 'Langloch') && f.direction && norm(f.direction) > 1e-12) return unit(f.direction);
  if (f.direction && LINE_TYPES.has(f.type) && f.type !== 'Kreis' && f.type !== 'Torus' && norm(f.direction) > 1e-12) return unit(f.direction);
  return unit(norm(f.normal) > 1e-12 ? f.normal : [0, 0, 1]);
}

function stablePerp(d: Vec3): Vec3 {
  const u = unit(norm(d) > 1e-12 ? d : [0, 0, 1]);
  const alt: Vec3 = Math.abs(u[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  return unit(cross(u, alt));
}

function truePlaneNormal(dirA: Vec3, dirB: Vec3): Vec3 {
  const c = cross(unit(norm(dirA) > 1e-12 ? dirA : [1, 0, 0]), unit(norm(dirB) > 1e-12 ? dirB : [0, 1, 0]));
  return norm(c) > 1e-8 ? canonicalNormal(unit(c)) : stablePerp(dirA);
}

/** Acute angle between the two features, in degrees. A plane and a line use 90° minus the angle to the normal. */
export function acuteAngleDeg(a: FitResult, b: FitResult): number {
  const da = a.type === 'Ebene' ? unit(a.normal) : angleDir(a);
  const db = b.type === 'Ebene' ? unit(b.normal) : angleDir(b);
  let t = Math.acos(Math.min(1, Math.abs(dot(da, db)))) * 180 / Math.PI;
  if ((a.type === 'Ebene') !== (b.type === 'Ebene')) t = 90 - t;
  return t;
}

function pointOnBothPlanes(a: FitResult, b: FitResult, target: Vec3): Vec3 | null {
  const d = cross(unit(a.normal), unit(b.normal));
  if (norm(d) < 1e-9) return null;
  const u = unit(d);
  const x = solve(
    [unit(a.normal).slice(), unit(b.normal).slice(), u.slice()],
    [dot(unit(a.normal), a.center), dot(unit(b.normal), b.center), dot(u, target)],
  );
  return x && x.every((v) => isFinite(v)) ? x as Vec3 : null;
}

function closestAxisPoints(a: FitResult, b: FitResult): [Vec3, Vec3] {
  const d1 = angleDir(a), d2 = angleDir(b), r = sub(a.center, b.center);
  const B = dot(d1, d2), D = dot(d1, r), E = dot(d2, r), den = 1 - B * B;
  if (Math.abs(den) < 1e-10) {
    const q = add(b.center, scale(d2, dot(sub(a.center, b.center), d2)));
    return [a.center, q];
  }
  const s = (B * E - D) / den, t = (E - B * D) / den;
  return [add(a.center, scale(d1, s)), add(b.center, scale(d2, t))];
}

function rawLeg(f: FitResult, vertex: Vec3, arcN: Vec3): Vec3 {
  if (f.type === 'Ebene') {
    const t = cross(unit(f.normal), arcN);
    if (norm(t) > 1e-8) return unit(t);
    const toward = sub(f.center, vertex);
    const inP = sub(toward, scale(arcN, dot(toward, arcN)));
    return norm(inP) > 1e-8 ? unit(inP) : stablePerp(arcN);
  }
  const d = angleDir(f);
  const p = sub(d, scale(arcN, dot(d, arcN)));
  return norm(p) > 1e-8 ? unit(p) : stablePerp(arcN);
}

function orientPair(a0: Vec3, b0: Vec3, vertex: Vec3, ca: Vec3, cb: Vec3, targetDeg: number): { legA: Vec3; legB: Vec3 } {
  const target = targetDeg * Math.PI / 180;
  const span = norm(sub(ca, vertex)) + norm(sub(cb, vertex)) + 1e-9;
  let bestS = -1e9;
  let best = { legA: unit(a0), legB: unit(b0) };
  for (const sa of [1, -1]) for (const sb of [1, -1]) {
    const legA = scale(unit(a0), sa), legB = scale(unit(b0), sb);
    const ang = Math.acos(Math.min(1, Math.max(-1, dot(legA, legB))));
    const toward = (dot(sub(ca, vertex), legA) + dot(sub(cb, vertex), legB)) / span;
    const score = -Math.abs(ang - target) + toward * 0.2;
    if (score > bestS) { bestS = score; best = { legA, legB }; }
  }
  return best;
}

/**
 * Fixed vertex and arc plane of two features.
 * Plane–plane: the point on the intersection closest to the two centroids; the arc plane is perpendicular to that line.
 * Plane–axis and axis–axis: the intersection, or the midpoint of the common perpendicular when they do not meet.
 * Lines, slot axes, circle normals and cylinder, cone and torus axes use the same rule.
 */
export function angleFrame(a: FitResult, b: FitResult): AngleFrame {
  const mean = scale(add(a.center, b.center), 0.5);
  const planeA = a.type === 'Ebene', planeB = b.type === 'Ebene';
  let vertex: Vec3;
  let normal: Vec3;
  if (planeA && planeB) {
    const hit = pointOnBothPlanes(a, b, mean);
    if (hit) {
      vertex = hit;
      normal = canonicalNormal(unit(cross(unit(a.normal), unit(b.normal))));
    } else {
      vertex = mean;
      normal = truePlaneNormal(a.normal, b.normal);
    }
  } else if (planeA !== planeB) {
    const plane = planeA ? a : b;
    const line = planeA ? b : a;
    const d = angleDir(line), n = unit(plane.normal);
    const den = dot(d, n);
    if (Math.abs(den) > 1e-6) vertex = add(line.center, scale(d, dot(sub(plane.center, line.center), n) / den));
    else {
      const onAxis = add(line.center, scale(d, dot(sub(mean, line.center), d)));
      vertex = sub(onAxis, scale(n, dot(sub(onAxis, plane.center), n)));
    }
    const c = cross(d, n);
    normal = norm(c) > 1e-8 ? canonicalNormal(unit(c)) : stablePerp(d);
  } else {
    const [p, q] = closestAxisPoints(a, b);
    vertex = norm(sub(p, q)) < 1e-4 ? p : scale(add(p, q), 0.5);
    normal = truePlaneNormal(angleDir(a), angleDir(b));
  }
  const rawA = rawLeg(a, vertex, normal), rawB = rawLeg(b, vertex, normal);
  const legs = orientPair(rawA, rawB, vertex, a.center, b.center, acuteAngleDeg(a, b));
  return { vertex, normal, ...legs };
}

/** Copy the fixed vertex, the arc plane and both legs onto a fit. The measured angle is unchanged. */
export function applyAngleFrame(fit: FitResult, a: FitResult, b: FitResult): FitResult {
  const fr = angleFrame(a, b);
  return { ...fit, center: fr.vertex, normal: fr.normal, p1: add(fr.vertex, fr.legA), p2: add(fr.vertex, fr.legB) };
}

/** Radius stays between a small fraction of the part and half of it, so a drag cannot explode the arc. */
export function clampArcRadius(r: number, scene: number): number {
  const span = Math.max(isFinite(scene) ? scene : 0, 10);
  const min = Math.max(1, span * 0.012);
  const max = Math.max(min + 1, span * 0.5);
  if (!isFinite(r)) return min;
  return Math.min(max, Math.max(min, r));
}

/** Leg length past the arc: the witness runs from the vertex out beyond where the arc meets it. */
export function angleLegLength(radius: number, scene: number): number {
  const overshoot = Math.max(radius * 0.18, Math.min(Math.max(scene, 1) * 0.025, Math.max(radius, 1) * 0.45));
  return radius + overshoot;
}

function projectDir(d: Vec3, n: Vec3): Vec3 | null {
  const p = sub(d, scale(n, dot(d, n)));
  return norm(p) < 1e-8 ? null : unit(p);
}

/**
 * Arc in the dimension plane. Legs are the feature directions projected into
 * the plane. The sweep is the labelled angle (acute, 180−x or 360−x) so the
 * symbol matches the value. `flip` draws the opposite side.
 * A direction parallel to the requested plane is dropped: the arc then uses the
 * plane perpendicular to the two directions (the intersection), so neither leg vanishes.
 */
export function buildAngleGeom(
  vertex: Vec3, dirA: Vec3, dirB: Vec3, planeN: Vec3,
  shownDeg: number, radius: number, along: number, flip: boolean, longSide = false,
): AngleGeom {
  const fallback = truePlaneNormal(dirA, dirB);
  let n0 = unit(norm(planeN) > 1e-12 ? planeN : fallback);
  let a = projectDir(dirA, n0);
  let leg = projectDir(dirB, n0);
  if (!a || !leg) {
    n0 = fallback;
    a = projectDir(dirA, n0);
    leg = projectDir(dirB, n0);
  }
  if (!a) a = stablePerp(n0);
  if (!leg) leg = unit(cross(n0, a));
  if (norm(cross(a, leg)) < 1e-8 && norm(cross(dirA, dirB)) > 1e-6) {
    n0 = fallback;
    a = projectDir(dirA, n0) ?? stablePerp(n0);
    leg = projectDir(dirB, n0) ?? unit(cross(n0, a));
  }
  if (flip) { a = scale(a, -1); leg = scale(leg, -1); }
  let axis = cross(a, leg);
  if (norm(axis) < 1e-8) axis = n0;
  else axis = unit(axis);
  // cross(a, leg) already sweeps the short way from the first leg onto the second, inside the plane.
  // 180−x and 360−x go the other way. Forcing the axis onto the plane normal would reverse that short sweep.
  const between = Math.acos(Math.min(1, Math.max(-1, dot(a, leg)))) * 180 / Math.PI;
  const sweepDeg = Math.max(0.5, Math.min(359.5, shownDeg));
  const wide = shownDeg > between + 1 && shownDeg > 90 + 1e-6;
  // A 90° supplement is still 90°, so the degree value alone cannot pick the adjacent wedge.
  if (wide || (longSide && !wide)) axis = scale(axis, -1);
  const sweep = sweepDeg * Math.PI / 180;
  const r = Math.max(0.5, radius);
  const t = Math.max(0.02, Math.min(0.98, along));
  const label = add(vertex, scale(rotate(a, axis, sweep * t), r));
  return { vertex, axis, a, leg, sweep, radius: r, along: t, label, normal: axis };
}

function rotate(v: Vec3, axis: Vec3, ang: number): Vec3 {
  const c = Math.cos(ang), s = Math.sin(ang);
  const k = unit(axis);
  // Rodrigues
  return add(add(scale(v, c), scale(cross(k, v), s)), scale(k, dot(k, v) * (1 - c)));
}

/**
 * Drag in the arc plane. The radius follows the pointer. Crossing a leg switches
 * acute and 180−x. Alt keeps 360−x. The fraction along the arc, the vertex and
 * the plane are left as they were.
 */
export function angleDragStep(
  geom: AngleGeom, hit: Vec3, scene: number,
  opts: { variant: AngleVariant; along?: number; expLock?: boolean; alt?: boolean },
): { radius: number; along: number; variant: AngleVariant } {
  const along = opts.along ?? geom.along;
  const rel = sub(hit, geom.vertex);
  const inP = sub(rel, scale(geom.normal, dot(rel, geom.normal)));
  const radial = norm(inP);
  if (radial < 1e-6) return { radius: clampArcRadius(geom.radius, scene), along, variant: opts.alt ? 'explement' : opts.variant };
  const radius = clampArcRadius(radial, scene);
  let variant = opts.variant;
  if (opts.alt) variant = 'explement';
  else if (!opts.expLock && variant !== 'explement') {
    const next = angleVariantFromCursor(geom.a, geom.leg, inP, false);
    if (next === 'acute' || next === 'supplement') variant = next;
  }
  return { radius, along, variant };
}

/** Radius and label fraction for a pointer that was dragged in the dimension plane. The fraction is no longer applied by a drag. */
export function anglePlacement(geom: AngleGeom, hit: Vec3, scene = 80): { radius: number; along: number } {
  const step = angleDragStep(geom, hit, scene, { variant: 'acute', along: geom.along });
  return { radius: step.radius, along: geom.along };
}
