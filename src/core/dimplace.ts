// Free CAD-style placement of a distance or an angle (2026.0.60).
// The measured number stays in computeDistance / the angle construction.
// This module only decides where the picture sits: which of the four wedges,
// how far the arc or the dimension line is pulled, and how far a witness,
// a leg or the anchor moves. Nothing here reads the camera, and nothing
// clamps the pull-out to the size of the part.
import { add, cross, dot, norm, scale, sub, unit, type Vec3 } from './linalg';
import type { AngleVariant } from './anglevar';

const TAU = Math.PI * 2;
const wrap = (a: number) => {
  let x = a % TAU;
  if (x < 0) x += TAU;
  return x;
};

export type SectorIndex = 0 | 1 | 2 | 3;

export interface RaySector {
  /** 0..3 around the arc normal, starting at the first leg and going CCW. */
  index: SectorIndex;
  start: Vec3;
  end: Vec3;
  /** Positive sweep from `start` to `end`, CCW around the arc normal. */
  sweep: number;
  /** Acute wedges (including the opposite vertical angle) or the adjacent 180−x wedges. */
  variant: 'acute' | 'supplement';
  /** The opposite wedge of the same variant. The vertical angle is acute with flip set. */
  flip: boolean;
}

export function rotateAround(v: Vec3, axis: Vec3, ang: number): Vec3 {
  const c = Math.cos(ang), s = Math.sin(ang);
  const k = unit(norm(axis) > 1e-12 ? axis : [0, 0, 1]);
  return add(add(scale(v, c), scale(cross(k, v), s)), scale(k, dot(k, v) * (1 - c)));
}

/** Smallest radius that still reads as an arc. There is no upper bound. */
export function minArcRadius(scene: number): number {
  const span = Math.max(Number.isFinite(scene) ? scene : 0, 10);
  return Math.max(0.35, span * 0.003);
}

/** Radius follows the pointer. A far pull stays far; only a vanishing arc is lifted to the minimum. */
export function freeArcRadius(r: number, scene: number): number {
  const min = minArcRadius(scene);
  if (!Number.isFinite(r)) return min;
  return Math.max(min, r);
}

function basis(legA: Vec3, normal: Vec3): { N: Vec3; A: Vec3; S: Vec3 } {
  const N = unit(norm(normal) > 1e-12 ? normal : [0, 0, 1]);
  let A = sub(legA, scale(N, dot(legA, N)));
  if (norm(A) < 1e-8) {
    const alt: Vec3 = Math.abs(N[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    A = cross(N, alt);
  }
  A = unit(A);
  const S = unit(cross(N, A));
  return { N, A, S };
}

export function dirAngle(d: Vec3, legA: Vec3, normal: Vec3): number {
  const { N, A, S } = basis(legA, normal);
  const p = sub(d, scale(N, dot(d, N)));
  if (norm(p) < 1e-10) return 0;
  const u = unit(p);
  return wrap(Math.atan2(dot(u, S), dot(u, A)));
}

/**
 * The two legs are lines through the vertex, so each runs both ways.
 * They cut the plane into four wedges: the measured angle, its opposite
 * (vertical) angle, and the two adjacent 180−x wedges.
 */
export function angleSectors(legA: Vec3, legB: Vec3, normal: Vec3): RaySector[] {
  const { N, A, S } = basis(legA, normal);
  const rawB = sub(legB, scale(N, dot(legB, N)));
  const B = norm(rawB) > 1e-8 ? unit(rawB) : S;
  const theta = Math.acos(Math.min(1, Math.max(-1, dot(A, B))));
  const rays: Vec3[] = [A, B, scale(A, -1), scale(B, -1)];
  const angs = rays.map((r) => dirAngle(r, A, N));
  const order = [0, 1, 2, 3].sort((i, j) => angs[i] - angs[j] || i - j);
  const sectors: RaySector[] = [];
  for (let k = 0; k < 4; k++) {
    const i0 = order[k];
    const i1 = order[(k + 1) % 4];
    let sweep = k === 3 ? wrap(angs[order[0]] + TAU - angs[i0]) : angs[i1] - angs[i0];
    if (sweep < 1e-4) sweep = 1e-4;
    const toAcute = Math.abs(sweep - theta);
    const toSupp = Math.abs(sweep - (Math.PI - theta));
    const variant: 'acute' | 'supplement' = Math.abs(theta - Math.PI / 2) < 1e-3
      ? 'acute'
      : (toAcute <= toSupp ? 'acute' : 'supplement');
    sectors.push({ index: k as SectorIndex, start: rays[i0], end: rays[i1], sweep, variant, flip: false });
  }
  const right = Math.abs(theta - Math.PI / 2) < 1e-3;
  if (right) {
    const acuteMid = unit(add(A, B));
    for (const s of sectors) {
      const mid = rotateAround(s.start, N, s.sweep / 2);
      if (dot(mid, acuteMid) > 0.5) { s.variant = 'acute'; s.flip = false; }
      else if (dot(mid, scale(acuteMid, -1)) > 0.5) { s.variant = 'acute'; s.flip = true; }
      else {
        s.variant = 'supplement';
        s.flip = dot(cross(acuteMid, mid), N) < 0;
      }
    }
    return sectors;
  }
  for (const variant of ['acute', 'supplement'] as const) {
    const group = sectors.filter((s) => s.variant === variant);
    let best = 0;
    let bestScore = -Infinity;
    group.forEach((s, i) => {
      const mid = rotateAround(s.start, N, s.sweep / 2);
      const score = dot(mid, A) + dot(mid, B);
      if (score > bestScore) { bestScore = score; best = i; }
    });
    group.forEach((s, i) => { s.flip = i !== best; });
  }
  return sectors;
}

export function sectorByIndex(sectors: RaySector[], index: number | null | undefined): RaySector {
  if (index == null) return sectors[0];
  return sectors.find((s) => s.index === index) ?? sectors[0];
}

export function sectorMatching(sectors: RaySector[], variant: 'acute' | 'supplement', flip: boolean): RaySector {
  return sectors.find((s) => s.variant === variant && s.flip === flip)
    ?? sectors.find((s) => s.variant === variant)
    ?? sectors[0];
}

/** Radians. Inside this band past a leg the current wedge stays, so the preview does not flicker on the boundary. */
export const SECTOR_DEAD = 8 * Math.PI / 180;

/**
 * Wedge under the pointer, with a dead zone around the legs.
 * `current` is kept until the pointer is clearly inside another wedge.
 */
export function stableSector(sectors: RaySector[], dir: Vec3, normal: Vec3, legA: Vec3, current?: number | null, dead = SECTOR_DEAD): RaySector {
  const raw = sectorContaining(sectors, dir, normal, legA);
  if (current == null || raw.index === current) return raw;
  const cur = sectors.find((s) => s.index === current);
  if (!cur) return raw;
  const rel = wrap(dirAngle(dir, legA, normal) - dirAngle(cur.start, legA, normal));
  const pastEnd = rel - cur.sweep;
  const beforeStart = TAU - rel;
  if (pastEnd < dead || beforeStart < dead) return cur;
  return raw;
}

/** Wedge that contains `dir` (a vector from the vertex). On a leg, the wedge that starts on that leg wins. */
export function sectorContaining(sectors: RaySector[], dir: Vec3, normal: Vec3, legA: Vec3): RaySector {
  if (!sectors.length) {
    const A = unit(norm(legA) > 1e-12 ? legA : [1, 0, 0]);
    return { index: 0, start: A, end: A, sweep: 1e-3, variant: 'acute', flip: false };
  }
  const a = dirAngle(dir, legA, normal);
  for (const s of sectors) {
    const a0 = dirAngle(s.start, legA, normal);
    const rel = wrap(a - a0);
    if (rel <= s.sweep + 1e-3) return s;
  }
  return sectors[0];
}

/** `t` 0..1 is the chosen wedge. Outside that the arc continues past a leg; the measured angle does not change. */
export function sectorPoint(vertex: Vec3, sector: RaySector, normal: Vec3, radius: number, t: number): Vec3 {
  const dir = rotateAround(sector.start, normal, sector.sweep * t);
  return add(vertex, scale(unit(dir), Math.max(0, radius)));
}

export interface AnglePlacement {
  radius: number;
  along: number;
  variant: AngleVariant;
  supplement: boolean;
  flip: boolean;
  sector: SectorIndex | null;
}

/**
 * One-shot placement from a hit in the arc plane. The radius is the distance
 * from the vertex (no upper bound). The wedge is the one the hit sits in.
 * Alt or a locked 360−x keeps the explement and does not pick a wedge.
 */
export function anglePlacementFromHit(
  vertex: Vec3, legA: Vec3, legB: Vec3, normal: Vec3, hit: Vec3, scene: number,
  opts: { alt?: boolean; expLock?: boolean; along?: number; current?: number | null },
): AnglePlacement {
  const along = opts.along ?? 0.5;
  const radius = freeArcRadius(norm(sub(hit, vertex)), scene);
  if (opts.alt || opts.expLock) return { radius, along, variant: 'explement', supplement: false, flip: false, sector: null };
  const sectors = angleSectors(legA, legB, normal);
  const sec = stableSector(sectors, sub(hit, vertex), normal, legA, opts.current);
  return { radius, along, variant: sec.variant, supplement: sec.variant === 'supplement', flip: sec.flip, sector: sec.index };
}

/**
 * Radius change during a drag. `hit0` is the pointer at the start, so the
 * first sample does not jump and a later sample cannot explode: the radius
 * changes only by how much the pointer's distance from the vertex changed.
 */
export function moveArc(radius0: number, hit0: Vec3, hit: Vec3, vertex: Vec3, scene: number): number {
  const r0 = norm(sub(hit0, vertex));
  const r1 = norm(sub(hit, vertex));
  return freeArcRadius(radius0 + (r1 - r0), scene);
}

export function moveWitness(ext0: number, delta: Vec3, outward: Vec3): number {
  return Math.max(0, (Number.isFinite(ext0) ? ext0 : 0) + dot(delta, outward));
}

export interface LineGesture {
  height0: number;
  extStart0: number;
  extEnd0: number;
  side: Vec3;
  u: Vec3;
  /** 0 at the first foot, 1 at the second. Outside that, the grab is on an extension. */
  grabT: number;
}

/** Perpendicular moves the dimension line with no limit. A grab near an end also lengthens that end. */
export function moveLine(g: LineGesture, delta: Vec3): { height: number; extStart: number; extEnd: number } {
  const height = g.height0 + dot(delta, g.side);
  const along = dot(delta, g.u);
  let extStart = Math.max(0, g.extStart0);
  let extEnd = Math.max(0, g.extEnd0);
  if (g.grabT >= 0.72 || g.grabT > 1) extEnd = Math.max(0, g.extEnd0 + along);
  else if (g.grabT <= 0.28 || g.grabT < 0) extStart = Math.max(0, g.extStart0 - along);
  return { height, extStart, extEnd };
}

/** Anchor fraction along the dimension line. It may ride onto an extension past either foot. */
export function moveAnchor(along0: number, delta: Vec3, u: Vec3, span: number): number {
  const s = Math.max(Math.abs(span), 1e-6);
  const t = along0 + dot(delta, u) / s;
  return Math.max(-0.65, Math.min(1.65, t));
}

/** Anchor fraction along an arc, from the change in angle about the vertex. */
export function moveArcAnchor(along0: number, hit0: Vec3, hit: Vec3, vertex: Vec3, legA: Vec3, normal: Vec3, sweep: number): number {
  const t = arcFraction(along0, hit0, hit, vertex, legA, normal, sweep);
  return Math.max(0.02, Math.min(0.98, t));
}

/** The value may leave the arc and sit past either leg. The measured angle stays the stored wedge. */
export function moveArcValue(along0: number, hit0: Vec3, hit: Vec3, vertex: Vec3, legA: Vec3, normal: Vec3, sweep: number): number {
  return Math.max(-1.5, Math.min(2.5, arcFraction(along0, hit0, hit, vertex, legA, normal, sweep)));
}

function arcFraction(along0: number, hit0: Vec3, hit: Vec3, vertex: Vec3, legA: Vec3, normal: Vec3, sweep: number): number {
  const a0 = dirAngle(sub(hit0, vertex), legA, normal);
  const a1 = dirAngle(sub(hit, vertex), legA, normal);
  let d = a1 - a0;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return along0 + d / Math.max(sweep, 0.2);
}

/**
 * The number and the anchor are different handles.
 * Dragging the number slides only `labelAlong`. Dragging the anchor slides only `along`.
 * Dragging the dimension line changes only its offset. Neither handle moves the other.
 */
export function applyHandleDrag(
  kind: 'value' | 'anchor' | 'line',
  state: { along: number; labelAlong: number; height: number },
  delta: Vec3, u: Vec3, side: Vec3, span: number,
): { along: number; labelAlong: number; height: number } {
  if (kind === 'value') return { ...state, labelAlong: moveValueAlong(state.labelAlong, delta, u, span) };
  if (kind === 'anchor') return { ...state, along: moveAnchor(state.along, delta, u, span) };
  return { ...state, height: state.height + dot(delta, side) };
}

/** The number slides along the dimension line and may pass either witness. */
export function moveValueAlong(along0: number, delta: Vec3, u: Vec3, span: number): number {
  const s = Math.max(Math.abs(span), 1e-6);
  return Math.max(-2.5, Math.min(3.5, along0 + dot(delta, u) / s));
}

/** How far the dimension line must run past each foot so it still carries a value at `along`. */
/** Arc parameter range. Inside the legs this is 0..1; past a leg it grows, and it shrinks again when the value comes back. */
export function arcEnds(along: number): [number, number] {
  return [Math.min(0, along), Math.max(1, along)];
}

export function extensionsForValue(along: number, span: number): { extStart: number; extEnd: number } {
  const s = Math.max(0, Math.abs(span));
  return {
    extStart: along < 0 ? -along * s : 0,
    extEnd: along > 1 ? (along - 1) * s : 0,
  };
}

export type ArrowSense = 'outward' | 'inward';

/** Inside the witnesses, with room for the text: arrows point outward. Outside, or a short span: arrows sit outside and point inward. */
export function arrowSense(along: number, span: number, minInside = 8): ArrowSense {
  if (along < -0.02 || along > 1.02) return 'inward';
  if (Math.abs(span) < minInside) return 'inward';
  return 'outward';
}

/** One arrowhead, in millimetres. The outside tail is exactly this long and does not grow with the overhang. */
export const DIM_ARROW = 2.5;

/** A press that stays inside this many pixels confirms the dimension. Beyond it, the handle moves. */
export const DIM_CLICK_PX = 4;

/** Click creates a ready distance or angle. A real drag only moves the handle. */
export function dimClickDecision(dx: number, dy: number, ready: boolean, threshold = DIM_CLICK_PX): 'create' | 'move' | 'ignore' {
  if (Math.hypot(dx, dy) > threshold) return 'move';
  return ready ? 'create' : 'ignore';
}

/**
 * How far the dimension line runs past each witness intersection.
 * The arrow tips themselves stay on the intersections. Inside, with room, there is no overhang.
 * Outside, or a short span, the line reaches the value on that side and keeps one arrow length on the other.
 */
export function dimensionLine(along: number, span: number, arrow = DIM_ARROW): { sense: ArrowSense; extStart: number; extEnd: number } {
  const s = Math.max(0, Math.abs(span));
  const sense = arrowSense(along, s);
  if (sense === 'outward') return { sense, extStart: 0, extEnd: 0 };
  const toStart = along < 0 ? -along * s : 0;
  const toEnd = along > 1 ? (along - 1) * s : 0;
  return { sense, extStart: Math.max(arrow, toStart), extEnd: Math.max(arrow, toEnd) };
}

/** The line reaches both the value and the anchor. Arrows follow the value: inside they point outward, outside they point inward. */
export function lineToHandles(labelAlong: number, anchorAlong: number, span: number, arrow = DIM_ARROW): { sense: ArrowSense; extStart: number; extEnd: number } {
  const value = dimensionLine(labelAlong, span, arrow);
  const knot = dimensionLine(anchorAlong, span, arrow);
  return { sense: value.sense, extStart: Math.max(value.extStart, knot.extStart), extEnd: Math.max(value.extEnd, knot.extEnd) };
}

/** Arrow tips are the witness intersections, never the free ends of an overhang. */
export function arrowTips(d1: Vec3, d2: Vec3): [Vec3, Vec3] {
  return [[d1[0], d1[1], d1[2]], [d2[0], d2[1], d2[2]]];
}

/** Arc parameter range. 0 and 1 stay the legs (where the arrowheads sit). A tail is one arrow length of arc. */
export function arcDrawRange(along: number, sweep: number, radius: number, arrow = DIM_ARROW): [number, number] {
  const span = Math.abs(radius * sweep);
  const lay = dimensionLine(along, span, arrow);
  const s = Math.max(span, 1e-6);
  return [-lay.extStart / s, 1 + lay.extEnd / s];
}

/** Push the far end of a witness further along its own direction. */
export function extendPastEnd(seg: [Vec3, Vec3], extra: number): [Vec3, Vec3] {
  if (!(extra > 0)) return seg;
  const d = sub(seg[1], seg[0]);
  const L = norm(d);
  if (L < 1e-9) return seg;
  return [seg[0], add(seg[1], scale(d, extra / L))];
}

/** Lengthen the dimension line past the feet. The feet themselves stay put. */
export function extendLineEnds(d1: Vec3, d2: Vec3, extStart: number, extEnd: number): [Vec3, Vec3] {
  const d = sub(d2, d1);
  const L = norm(d);
  if (L < 1e-9) return [d1, d2];
  const u = scale(d, 1 / L);
  const a = extStart > 0 ? extStart : 0;
  const b = extEnd > 0 ? extEnd : 0;
  return [add(d1, scale(u, -a)), add(d2, scale(u, b))];
}

/** Extra length at each end when the measured span is too short to carry the value. */
export function autoLinePad(span: number): number {
  if (!(span < 8)) return 0;
  return (8 - Math.max(0, span)) / 2;
}

/** How far an extension line runs past the arc. It grows with the arc and is never a fixed cap. */
export function arcOvershoot(radius: number): number {
  return Math.max(1.2, Math.abs(radius) * 0.08);
}

/**
 * Extension line on the ray `vertex + t * dir`, t ≥ 0.
 * It runs from the feature to just past the arc and always covers the arc radius.
 * It never continues through the vertex onto the opposite ray.
 */
export function extensionOnRay(vertex: Vec3, dir: Vec3, feature: Vec3 | null, normal: Vec3, radius: number, overshoot = arcOvershoot(radius), minOuter = 0): [Vec3, Vec3] {
  const u = unit(norm(dir) > 1e-12 ? dir : [1, 0, 0]);
  const n = unit(norm(normal) > 1e-12 ? normal : [0, 0, 1]);
  const past = Math.abs(radius) + Math.max(0.4, overshoot);
  let feat = -1;
  if (feature) {
    const rel = sub(feature, vertex);
    const inP = sub(rel, scale(n, dot(rel, n)));
    feat = dot(inP, u);
  }
  let inner: number;
  let outer: number;
  if (feat > Math.abs(radius)) {
    inner = Math.max(0, Math.abs(radius) - Math.max(0.4, overshoot));
    outer = feat;
  } else if (feat > 0) {
    inner = feat;
    outer = past;
  } else {
    inner = 0;
    outer = past;
  }
  if (outer < Math.abs(radius)) outer = past;
  if (outer < minOuter) outer = minOuter;
  if (inner > Math.abs(radius)) inner = Math.abs(radius);
  return [add(vertex, scale(u, inner)), add(vertex, scale(u, outer))];
}

/** How far past the vertex an extension must reach so a handle at `t` on this end still sits on the line. */
export function extensionReach(radius: number, sweep: number, t: number, end: 0 | 1): number {
  const base = Math.abs(radius) + arcOvershoot(radius);
  const len = Math.max(Math.abs(radius) * Math.max(sweep, 0.05), 1e-3);
  if (end === 0 && t < 0) return Math.abs(radius) + (-t) * len + arcOvershoot(radius);
  if (end === 1 && t > 1) return Math.abs(radius) + (t - 1) * len + arcOvershoot(radius);
  return base;
}

/**
 * Extension of one angle leg. The leg already runs from the vertex out to `legLength`.
 * The arc meets that leg at `radius`. A witness is drawn only when the arc is past the leg:
 * from the leg end to a small overshoot beyond the arc, collinear with the leg.
 * The anchor's position along the arc is not an input: moving it cannot aim or lengthen this line.
 */
export function legExtensionSegment(vertex: Vec3, dir: Vec3, legLength: number, radius: number, overshoot = arcOvershoot(radius)): [Vec3, Vec3] | null {
  const R = Math.abs(radius);
  const leg = Math.max(0, legLength);
  if (!(R > leg + 1e-6)) return null;
  const u = unit(norm(dir) > 1e-12 ? dir : [1, 0, 0]);
  const outer = R + Math.max(0.4, overshoot);
  if (!(outer > leg + 1e-6)) return null;
  return [add(vertex, scale(u, leg)), add(vertex, scale(u, outer))];
}

/** How far each parent lies along its own leg. A center that is not on that leg does not extend it. */
export function legLengthsOnRays(vertex: Vec3, ray0: Vec3, ray1: Vec3, normal: Vec3, features: Vec3[]): [number, number] {
  const n = unit(norm(normal) > 1e-12 ? normal : [0, 0, 1]);
  const rays = [unit(norm(ray0) > 1e-12 ? ray0 : [1, 0, 0]), unit(norm(ray1) > 1e-12 ? ray1 : [0, 1, 0])];
  const lens: [number, number] = [0, 0];
  const taken = [-1, -1];
  const cands: { i: number; side: 0 | 1; align: number; len: number }[] = [];
  features.forEach((ft, i) => {
    const rel = sub(ft, vertex);
    const inP = sub(rel, scale(n, dot(rel, n)));
    const d = norm(inP);
    if (d < 1e-6) return;
    const u = scale(inP, 1 / d);
    rays.forEach((ray, side) => {
      const align = dot(u, ray);
      if (align > 0.85) cands.push({ i, side: side as 0 | 1, align, len: d * align });
    });
  });
  cands.sort((a, b) => b.align - a.align);
  for (const c of cands) {
    if (taken[c.side] >= 0 || taken.includes(c.i)) continue;
    taken[c.side] = c.i;
    lens[c.side] = c.len;
  }
  return lens;
}

/** Both extension lines. `along` is accepted so a drag of the anchor can be passed in; it does not change the lines. */
export function angleExtensionLines(
  vertex: Vec3, ray0: Vec3, ray1: Vec3, radius: number, leg0: number, leg1: number,
  _along = 0.5, _labelAlong = _along,
): ([Vec3, Vec3] | null)[] {
  void _along; void _labelAlong;
  return [legExtensionSegment(vertex, ray0, leg0, radius), legExtensionSegment(vertex, ray1, leg1, radius)];
}

export type AnglePictureKind = 'acute' | 'supplement' | 'reflex-acute' | 'reflex-supplement';

export interface ArcPicture {
  ray0: Vec3;
  ray1: Vec3;
  sweep: number;
  normal: Vec3;
  sector: SectorIndex;
  flip: boolean;
  kind: AnglePictureKind;
}

/** The arc that belongs to this type. Flip on 360−x draws 360−(180−x); otherwise flip is the opposite wedge of the same value. */
export function arcPicture(legA: Vec3, legB: Vec3, normal: Vec3, variant: AngleVariant, flip: boolean, sector: number | null | undefined): ArcPicture {
  const sectors = angleSectors(legA, legB, normal);
  const N = unit(norm(normal) > 1e-12 ? normal : [0, 0, 1]);
  if (variant === 'explement') {
    const family: 'acute' | 'supplement' = flip ? 'supplement' : 'acute';
    let wedge = sector != null ? sectorByIndex(sectors, sector) : sectorMatching(sectors, family, false);
    if (wedge.variant !== family) wedge = sectorMatching(sectors, family, false);
    const sweep = Math.max(1e-3, TAU - wedge.sweep);
    return { ray0: wedge.end, ray1: wedge.start, sweep, normal: N, sector: wedge.index, flip, kind: family === 'acute' ? 'reflex-acute' : 'reflex-supplement' };
  }
  const want: 'acute' | 'supplement' = variant === 'supplement' ? 'supplement' : 'acute';
  let wedge = sector != null ? sectorByIndex(sectors, sector) : sectorMatching(sectors, want, flip);
  if (wedge.variant !== want) wedge = sectorMatching(sectors, want, flip);
  return { ray0: wedge.start, ray1: wedge.end, sweep: wedge.sweep, normal: N, sector: wedge.index, flip: wedge.flip, kind: want };
}

/** Degrees printed on this arc. Acute and its opposite share a value; so do the two supplements. */
export function arcDegrees(raw: number, kind: AnglePictureKind): number {
  if (kind === 'supplement') return 180 - raw;
  if (kind === 'reflex-acute') return 360 - raw;
  if (kind === 'reflex-supplement') return 180 + raw;
  return raw;
}

export function pointOnArc(vertex: Vec3, ray0: Vec3, normal: Vec3, sweep: number, radius: number, t: number): Vec3 {
  const dir = rotateAround(ray0, normal, sweep * Math.max(0, Math.min(1, t)));
  return add(vertex, scale(unit(norm(dir) > 1e-12 ? dir : ray0), Math.max(0, radius)));
}

const ANGLE_T_MIN = -4;
const ANGLE_T_MAX = 5;

/** Point on the circle, including past either leg. `t` 0 and 1 are the legs; outside that the same arc continues. */
export function pointOnAnglePath(vertex: Vec3, ray0: Vec3, _ray1: Vec3, normal: Vec3, sweep: number, radius: number, t: number): Vec3 {
  const dir = rotateAround(ray0, normal, sweep * t);
  return add(vertex, scale(unit(norm(dir) > 1e-12 ? dir : ray0), Math.max(0, Math.abs(radius))));
}

/** Slide a handle along the arc. Past a leg, `t` leaves 0..1 and the arc continues on the same circle. */
export function angleSlide(vertex: Vec3, ray0: Vec3, _ray1: Vec3, normal: Vec3, sweep: number, _radius: number, hit: Vec3): number {
  const N = unit(norm(normal) > 1e-12 ? normal : [0, 0, 1]);
  const rel = sub(hit, vertex);
  const inP = sub(rel, scale(N, dot(rel, N)));
  const ang = dirAngle(inP, ray0, N);
  const sw = Math.max(sweep, 1e-4);
  let t: number;
  if (ang <= sw) t = ang / sw;
  else {
    const before = TAU - ang;
    const after = ang - sw;
    t = before < after ? -before / sw : 1 + after / sw;
  }
  return Math.max(ANGLE_T_MIN, Math.min(ANGLE_T_MAX, t));
}

function alongOf(dir: Vec3, ray0: Vec3, normal: Vec3, sweep: number): number {
  let rel = dirAngle(dir, ray0, normal);
  if (rel > sweep) rel = (TAU - rel) < (rel - sweep) ? 0 : sweep;
  return Math.max(0.02, Math.min(0.98, rel / Math.max(sweep, 1e-3)));
}

export interface AngleFollow {
  sector: SectorIndex;
  flip: boolean;
  labelAlong: number;
  radius: number;
  kind: AnglePictureKind;
  sweep: number;
}

/**
 * Put the arc in the wedge under the pointer without changing the angle type.
 * Acute stays acute, including the opposite vertical angle. 360−x stays on its reflex.
 */
export function followAngleLabel(
  legA: Vec3, legB: Vec3, normal: Vec3, vertex: Vec3, hit: Vec3,
  variant: AngleVariant, flip: boolean, sector: number | null | undefined,
): AngleFollow {
  const sectors = angleSectors(legA, legB, normal);
  const N = unit(norm(normal) > 1e-12 ? normal : [0, 0, 1]);
  const radius = norm(sub(hit, vertex));
  const dir = sub(hit, vertex);
  if (variant === 'explement') {
    const family: 'acute' | 'supplement' = flip ? 'supplement' : 'acute';
    const pool = sectors.filter((s) => s.variant === family);
    let best = pool[0] ?? sectors[0];
    let bestD = Infinity;
    for (const w of pool) {
      const sweep = Math.max(1e-3, TAU - w.sweep);
      const mid = rotateAround(w.end, N, sweep / 2);
      const u = norm(dir) > 1e-8 ? unit(dir) : mid;
      const d = Math.acos(Math.min(1, Math.max(-1, dot(u, unit(mid)))));
      if (d < bestD) { bestD = d; best = w; }
    }
    const sweep = Math.max(1e-3, TAU - best.sweep);
    return { sector: best.index, flip, labelAlong: alongOf(dir, best.end, N, sweep), radius, kind: family === 'acute' ? 'reflex-acute' : 'reflex-supplement', sweep };
  }
  const want: 'acute' | 'supplement' = variant === 'supplement' ? 'supplement' : 'acute';
  const hitSec = sectorContaining(sectors, dir, N, legA);
  const wedge = hitSec.variant === want ? hitSec : (sector != null && sectorByIndex(sectors, sector).variant === want ? sectorByIndex(sectors, sector) : sectorMatching(sectors, want, flip));
  return { sector: wedge.index, flip: wedge.flip, labelAlong: alongOf(dir, wedge.start, N, wedge.sweep), radius, kind: want, sweep: wedge.sweep };
}
