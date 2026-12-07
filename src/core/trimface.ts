// A point belongs to a CAD face when it is within the search distance of the trimmed patch,
// not merely of the infinite plane or the full-turn cylinder.
import type { FitResult } from './fit';
import { signedDistance } from './fit';
import { basis, dot, scale, sub, unit, type Vec3 } from './linalg';

type Poly = [number, number][];
export type FaceTrim =
  | { kind: 'none' }
  | { kind: 'plane'; n: Vec3; c: Vec3; u: Vec3; v: Vec3; polys: Poly[] }
  | { kind: 'round'; fit: FitResult; a: Vec3; c: Vec3; u: Vec3; v: Vec3; t0: number; t1: number; full: boolean; gap0: number; gap: number };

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
  const pad = Math.max(4, span * 0.25);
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
    return { kind: 'plane', n, c, u, v, polys };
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

/** Euclidean distance from the point to the trimmed patch is at most maxDist. */
export function inFaceTrim(t: FaceTrim, p: Vec3, maxDist: number): boolean {
  if (t.kind === 'none') return true;
  if (t.kind === 'plane') {
    const w = sub(p, t.c);
    const h = dot(w, t.n);
    const x = dot(w, t.u), y = dot(w, t.v);
    const outer = inPoly(x, y, t.polys[0]);
    let hole = false;
    if (outer) for (let k = 1; k < t.polys.length; k++) if (inPoly(x, y, t.polys[k])) { hole = true; break; }
    if (outer && !hole) return Math.abs(h) <= maxDist;
    let e = Infinity;
    for (const poly of t.polys) e = Math.min(e, distPoly(x, y, poly));
    return Math.hypot(h, e) <= maxDist;
  }
  const radial = Math.abs(signedDistance(t.fit, p));
  const w = sub(p, t.c), tp = dot(w, t.a);
  const axial = tp < t.t0 ? t.t0 - tp : tp > t.t1 ? tp - t.t1 : 0;
  let arc = 0;
  if (!t.full) {
    const r = sub(w, scale(t.a, tp));
    const ang = Math.atan2(dot(r, t.v), dot(r, t.u));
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
  return Math.hypot(radial, axial, arc) <= maxDist;
}
