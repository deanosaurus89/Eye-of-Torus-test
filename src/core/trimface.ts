// A point belongs to a CAD face when it is within the search distance of the trimmed patch,
// not merely of the infinite plane or the full-turn cylinder.
import type { FitResult } from './fit';
import { signedDistance } from './fit';
import { basis, dot, scale, sub, unit, type Vec3 } from './linalg';

type Poly = [number, number][];
export interface FlatPoly { xs: Float64Array; ys: Float64Array; x0: number; y0: number; x1: number; y1: number }
export type FaceTrim =
  | { kind: 'none' }
  | { kind: 'plane'; n: Vec3; c: Vec3; u: Vec3; v: Vec3; polys: Poly[]; flatPolys?: FlatPoly[] }
  | { kind: 'round'; fit: FitResult; a: Vec3; c: Vec3; u: Vec3; v: Vec3; t0: number; t1: number; full: boolean; gap0: number; gap: number };

function buildFlatPoly(P: Poly): FlatPoly {
  const n = P.length;
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = P[i][0], y = P[i][1];
    xs[i] = x; ys[i] = y;
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { xs, ys, x0, y0, x1, y1 };
}

function inPolyFlat(x: number, y: number, xs: Float64Array, ys: Float64Array): boolean {
  const n = xs.length;
  let c = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const yi = ys[i], yj = ys[j];
    if ((yi > y) !== (yj > y) && x < ((xs[j] - xs[i]) * (y - yi)) / (yj - yi) + xs[i]) c = !c;
  }
  return c;
}

function distPolySqFlat(x: number, y: number, xs: Float64Array, ys: Float64Array): number {
  const n = xs.length;
  let best = Infinity;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = xs[i], yi = ys[i];
    const dx = xs[j] - xi, dy = ys[j] - yi;
    const L2 = dx * dx + dy * dy || 1;
    let t = ((x - xi) * dx + (y - yi) * dy) / L2;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    const ex = x - (xi + t * dx), ey = y - (yi + t * dy);
    const d2 = ex * ex + ey * ey;
    if (d2 < best) best = d2;
  }
  return best;
}

function inPoly(x: number, y: number, P: Poly): boolean {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, yi] = P[i], [xj, yj] = P[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

function distPoly(x: number, y: number, P: Poly): number {
  let best = Infinity;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, yi] = P[i], [xj, yj] = P[j];
    const dx = xj - xi, dy = yj - yi, L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((x - xi) * dx + (y - yi) * dy) / L2));
    const ex = x - (xi + t * dx), ey = y - (yi + t * dy);
    const d = Math.hypot(ex, ey);
    if (d < best) best = d;
  }
  return best;
}

function cloudSpan(pts: Vec3[]): number {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (const p of pts) {
    if (p[0] < x0) x0 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[2] < z0) z0 = p[2];
    if (p[0] > x1) x1 = p[0]; if (p[1] > y1) y1 = p[1]; if (p[2] > z1) z1 = p[2];
  }
  if (!isFinite(x0)) return 0;
  return Math.hypot(x1 - x0, y1 - y0, z1 - z0);
}

/** Drop a wire that is far larger than the face samples. An untrimmed rectangle would accept the neighbouring surface. */
export function loopsForSearch(loops: Vec3[][] | undefined, seeds: Vec3[]): Vec3[][] | undefined {
  const rings = (loops ?? []).filter((L) => L && L.length >= 3);
  if (!rings.length) return undefined;
  if (seeds.length < 3) return rings;
  const span = cloudSpan(seeds);
  // A wire that runs more than a few millimetres past the face samples is the untrimmed rectangle.
  const pad = 3;
  const kept = rings.filter((L) => cloudSpan(L) <= span + pad);
  return kept.length ? kept : undefined;
}

export function prepareFaceTrim(fit: FitResult, loops: Vec3[][] | undefined): FaceTrim {
  const rings = (loops ?? []).filter((L) => L && L.length >= 3);
  if (!rings.length) return { kind: 'none' };
  if (fit.type === 'Kreis' || fit.type === 'Langloch' || fit.type === 'Linie' || fit.type === 'Linienzug' || fit.type === 'Punkt') return { kind: 'none' };
  const c = fit.center, n = unit(fit.normal?.length === 3 ? fit.normal : [0, 0, 1]);
  const [u, v] = basis(n);
  if (fit.type === 'Ebene') {
    const polys = rings.map((loop) => loop.map((q) => {
      const w = sub(q, c);
      return [dot(w, u), dot(w, v)] as [number, number];
    }));
    const flatPolys = polys.map(buildFlatPoly);
    return { kind: 'plane', n, c, u, v, polys, flatPolys };
  }
  if (fit.type === 'Zylinder' || fit.type === 'Kegel') {
    let t0 = Infinity, t1 = -Infinity;
    const angs: number[] = [];
    for (const loop of rings) for (const q of loop) {
      const w = sub(q, c), t = dot(w, n);
      if (t < t0) t0 = t;
      if (t > t1) t1 = t;
      const r = sub(w, scale(n, t));
      angs.push(Math.atan2(dot(r, v), dot(r, u)));
    }
    const twopi = Math.PI * 2;
    const s = angs.map((x) => (x % twopi + twopi) % twopi).sort((p, q) => p - q);
    const gaps: { g: number; at: number }[] = [];
    for (let i = 0; i < s.length; i++) {
      const prev = i === 0 ? s[s.length - 1] - twopi : s[i - 1];
      gaps.push({ g: s[i] - prev, at: prev < 0 ? prev + twopi : prev });
    }
    gaps.sort((a, b) => a.g - b.g);
    const median = gaps.length ? gaps[gaps.length >> 1].g : twopi;
    let gap = 0, gap0 = 0;
    for (const item of gaps) if (item.g >= gap) { gap = item.g; gap0 = item.at; }
    // A gap only counts as an opening when it is much wider than the sample spacing.
    // Equal gaps around a full wall, even a coarse one, are the wall itself.
    const opening = Math.max(median * 3, 0.8);
    return { kind: 'round', fit, a: n, c, u, v, t0, t1, full: gap <= opening, gap0, gap };
  }
  return { kind: 'none' };
}

export interface PlaneMesh {
  n: Vec3; c: Vec3; u: Vec3; v: Vec3;
  h: number; x0: number; y0: number; M: number; W: number; H: number; cells: Uint8Array;
  /** Span of the face samples in the plane, before any grid padding. */
  span: number;
}

/**
 * Occupancy of a CAD face mesh on its plane. The search then follows the triangles,
 * so a coplanar point in a notch or past an oversized wire is not accepted.
 */
export function preparePlaneMesh(fit: FitResult, pos?: ArrayLike<number> | null, idx?: ArrayLike<number> | null, maxDist = 2): PlaneMesh | null {
  if (fit.type !== 'Ebene' || !pos || !idx || idx.length < 3 || pos.length < 9) return null;
  const c = fit.center, n = unit(fit.normal?.length === 3 ? fit.normal : [0, 0, 1]);
  const [u, v] = basis(n);
  const px = (i: number) => (pos[3 * i] - c[0]) * u[0] + (pos[3 * i + 1] - c[1]) * u[1] + (pos[3 * i + 2] - c[2]) * u[2];
  const py = (i: number) => (pos[3 * i] - c[0]) * v[0] + (pos[3 * i + 1] - c[1]) * v[1] + (pos[3 * i + 2] - c[2]) * v[2];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const ntri = Math.floor(idx.length / 3);
  const step = Math.max(1, Math.floor(ntri / 40000));
  for (let t = 0; t < ntri; t += step) {
    for (let k = 0; k < 3; k++) {
      const i = idx[3 * t + k];
      if (i < 0 || 3 * i + 2 >= pos.length) continue;
      const x = px(i), y = py(i);
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (!isFinite(x0)) return null;
  // No lateral pad. Max distance is the band normal to the plane, applied in inPlaneMesh.
  let h = 1;
  while (((x1 - x0) / h + 4) * ((y1 - y0) / h + 4) > 1.2e6) h *= 1.4;
  const M = 0;
  const W = Math.ceil((x1 - x0) / h) + 2 * M + 2;
  const Hg = Math.ceil((y1 - y0) / h) + 2 * M + 2;
  if (W < 2 || Hg < 2 || W * Hg > 1.6e6) return null;
  const cells = new Uint8Array(W * Hg);
  for (let t = 0; t < ntri; t++) {
    const a = idx[3 * t], b = idx[3 * t + 1], d = idx[3 * t + 2];
    if (a < 0 || b < 0 || d < 0 || 3 * a + 2 >= pos.length || 3 * b + 2 >= pos.length || 3 * d + 2 >= pos.length) continue;
    const ax = (px(a) - x0) / h + M, ay = (py(a) - y0) / h + M;
    const bx = (px(b) - x0) / h + M, by = (py(b) - y0) / h + M;
    const dx = (px(d) - x0) / h + M, dy = (py(d) - y0) / h + M;
    const i0 = Math.max(0, Math.floor(Math.min(ax, bx, dx))), i1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, dx)));
    const j0 = Math.max(0, Math.floor(Math.min(ay, by, dy))), j1 = Math.min(Hg - 1, Math.floor(Math.max(ay, by, dy)));
    const den = (by - dy) * (ax - dx) + (dx - bx) * (ay - dy);
    if (Math.abs(den) < 1e-12) continue;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const qx = i + 0.5, qy = j + 0.5;
      const l1 = ((by - dy) * (qx - dx) + (dx - bx) * (qy - dy)) / den;
      const l2 = ((dy - ay) * (qx - dx) + (ax - dx) * (qy - dy)) / den;
      if (l1 >= -1e-6 && l2 >= -1e-6 && l1 + l2 <= 1 + 1e-6) cells[j * W + i] = 1;
    }
  }
  return { n, c, u, v, h, x0, y0, M, W, H: Hg, cells, span: Math.hypot(x1 - x0, y1 - y0) };
}

/** Allocation-free check for (px, py, pz) against a PlaneMesh. */
export function inPlaneMeshXYZ(g: PlaneMesh, px: number, py: number, pz: number, maxDist: number): boolean {
  const wx = px - g.c[0], wy = py - g.c[1], wz = pz - g.c[2];
  const h = wx * g.n[0] + wy * g.n[1] + wz * g.n[2];
  if (h < -maxDist || h > maxDist) return false;
  const i = Math.floor((wx * g.u[0] + wy * g.u[1] + wz * g.u[2] - g.x0) / g.h) + g.M;
  const j = Math.floor((wx * g.v[0] + wy * g.v[1] + wz * g.v[2] - g.y0) / g.h) + g.M;
  return i >= 0 && j >= 0 && i < g.W && j < g.H && g.cells[j * g.W + i] === 1;
}

/** The point lies within maxDist of the face mesh, in the plane and across it. */
export function inPlaneMesh(g: PlaneMesh, p: Vec3, maxDist: number): boolean {
  return inPlaneMeshXYZ(g, p[0], p[1], p[2], maxDist);
}

const pScratch: Vec3 = [0, 0, 0];

/** Allocation-free version of `inFaceTrim` for tight scan-vertex loops. */
export function inFaceTrimXYZ(t: FaceTrim, px: number, py: number, pz: number, maxDist: number, margin = 0): boolean {
  if (t.kind === 'none') return true;
  if (t.kind === 'plane') {
    const wx = px - t.c[0], wy = py - t.c[1], wz = pz - t.c[2];
    const h = wx * t.n[0] + wy * t.n[1] + wz * t.n[2];
    if (h < -maxDist || h > maxDist) return false;
    const x = wx * t.u[0] + wy * t.u[1] + wz * t.u[2];
    const y = wx * t.v[0] + wy * t.v[1] + wz * t.v[2];
    const fps = t.flatPolys;
    if (fps) {
      if (!fps.length) return false;
      const outer = fps[0];
      const eps = 1e-4;
      if (x < outer.x0 - eps || x > outer.x1 + eps || y < outer.y0 - eps || y > outer.y1 + eps) return false;
      if (!inPolyFlat(x, y, outer.xs, outer.ys)) {
        if (distPolySqFlat(x, y, outer.xs, outer.ys) > 1e-8) return false;
      }
      for (let k = 1; k < fps.length; k++) {
        const hole = fps[k];
        if (x >= hole.x0 && x <= hole.x1 && y >= hole.y0 && y <= hole.y1 && inPolyFlat(x, y, hole.xs, hole.ys)) return false;
      }
      if (margin > 1e-9) {
        const m2 = margin * margin;
        for (let k = 0; k < fps.length; k++) {
          const fp = fps[k];
          if (x < fp.x0 - margin || x > fp.x1 + margin || y < fp.y0 - margin || y > fp.y1 + margin) continue;
          if (distPolySqFlat(x, y, fp.xs, fp.ys) < m2) return false;
        }
      }
      return true;
    }
    if (!t.polys.length) return false;
    const onOuter = distPoly(x, y, t.polys[0]) <= 1e-4;
    if (!inPoly(x, y, t.polys[0]) && !onOuter) return false;
    for (let k = 1; k < t.polys.length; k++) if (inPoly(x, y, t.polys[k])) return false;
    if (margin > 1e-9) {
      let e = Infinity;
      for (const poly of t.polys) e = Math.min(e, distPoly(x, y, poly));
      if (e < margin) return false;
    }
    return true;
  }
  const wx = px - t.c[0], wy = py - t.c[1], wz = pz - t.c[2];
  const tp = wx * t.a[0] + wy * t.a[1] + wz * t.a[2];
  const axial = tp < t.t0 ? t.t0 - tp : tp > t.t1 ? tp - t.t1 : 0;
  if (axial > maxDist) return false;
  pScratch[0] = px; pScratch[1] = py; pScratch[2] = pz;
  const radial = Math.abs(signedDistance(t.fit, pScratch));
  if (radial > maxDist) return false;
  let arc = 0;
  if (!t.full) {
    const rx = wx - t.a[0] * tp, ry = wy - t.a[1] * tp, rz = wz - t.a[2] * tp;
    const ang = Math.atan2(rx * t.v[0] + ry * t.v[1] + rz * t.v[2], rx * t.u[0] + ry * t.u[1] + rz * t.u[2]);
    const twopi = Math.PI * 2;
    const aa = (ang % twopi + twopi) % twopi;
    let from = aa - t.gap0;
    if (from < 0) from += twopi;
    if (from <= t.gap) {
      const into = Math.min(from, t.gap - from);
      const rad = t.fit.radius || 1;
      arc = into * rad;
    }
  }
  return radial * radial + axial * axial + arc * arc <= maxDist * maxDist;
}

/**
 * A plane point is inside the outer loop, outside every hole, and within maxDist of the plane.
 * `margin` moves that boundary inward. It does not grow the face, and maxDist does not either,
 * so a hole stays open and a point past the edge stays out.
 */
export function inFaceTrim(t: FaceTrim, p: Vec3, maxDist: number, margin = 0): boolean {
  return inFaceTrimXYZ(t, p[0], p[1], p[2], maxDist, margin);
}
