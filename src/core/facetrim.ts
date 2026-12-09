// Trim an analytic fit to a face boundary (outer loop + islands) instead of drawing
// the infinite plane or the full cylinder/sphere. Loops are model-space polylines.
import type { SurfDomain } from '../cad/analytic';
import type { FitResult } from './fit';
import { Vec3, add, basis, cross, dot, norm, scale, sub, unit } from './linalg';
import { projectOnto } from './trim';

function inside(poly: [number, number][], x: number, y: number): boolean {
  let w = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-12) + xi) w = !w;
  }
  return w;
}

function paramOf(fit: FitResult, p: Vec3): [number, number] {
  const n = unit(fit.normal), c = fit.center, [u, v] = basis(n), d = sub(p, c);
  if (fit.type === 'Zylinder' || fit.type === 'Kegel') {
    const h = dot(d, n), radial = sub(d, scale(n, h));
    return [Math.atan2(dot(radial, v), dot(radial, u)), h];
  }
  if (fit.type === 'Kugel' && fit.radius) {
    const w = unit(d);
    const phi = Math.acos(Math.max(-1, Math.min(1, dot(w, n))));
    const pl = sub(w, scale(n, dot(w, n)));
    return [Math.atan2(dot(pl, v), dot(pl, u)), phi];
  }
  if (fit.type === 'Torus' && fit.radius && fit.minorRadius) {
    const radial = sub(d, scale(n, dot(d, n)));
    const major = Math.atan2(dot(radial, v), dot(radial, u));
    const m = add(c, scale(unit(radial), fit.radius));
    const tube = sub(p, m);
    const radU = unit(radial);
    return [major, Math.atan2(dot(tube, n), dot(tube, radU))];
  }
  return [dot(d, u), dot(d, v)];
}

function pointOf(fit: FitResult, s: number, t: number): Vec3 {
  const n = unit(fit.normal), c = fit.center, [u, v] = basis(n);
  if (fit.type === 'Zylinder' && fit.radius) return add(c, add(scale(n, t), add(scale(u, fit.radius * Math.cos(s)), scale(v, fit.radius * Math.sin(s)))));
  if (fit.type === 'Kegel' && fit.halfAngle != null) {
    const R = Math.max(0, (fit.radius ?? 0) + t * Math.tan(fit.halfAngle));
    return add(c, add(scale(n, t), add(scale(u, R * Math.cos(s)), scale(v, R * Math.sin(s)))));
  }
  if (fit.type === 'Kugel' && fit.radius) {
    const st = Math.sin(t);
    return add(c, scale(add(add(scale(u, st * Math.cos(s)), scale(v, st * Math.sin(s))), scale(n, Math.cos(t))), fit.radius));
  }
  if (fit.type === 'Torus' && fit.radius && fit.minorRadius) {
    const rad = add(scale(u, Math.cos(s)), scale(v, Math.sin(s)));
    const tube = add(scale(rad, Math.cos(t)), scale(n, Math.sin(t)));
    return add(c, add(scale(rad, fit.radius), scale(tube, fit.minorRadius)));
  }
  return add(c, add(scale(u, s), scale(v, t)));
}

function unwrap(fit: FitResult, loop: Vec3[]): [number, number][] {
  const raw = loop.map((p) => paramOf(fit, projectOnto(fit, p)));
  if (fit.type === 'Ebene' || raw.length < 2) return raw;
  const out: [number, number][] = [[raw[0][0], raw[0][1]]];
  let prev = raw[0][0];
  for (let i = 1; i < raw.length; i++) {
    let a = raw[i][0];
    while (a - prev > Math.PI) a -= Math.PI * 2;
    while (prev - a > Math.PI) a += Math.PI * 2;
    prev = a; out.push([a, raw[i][1]]);
  }
  return out;
}

/** Closed boundary loops of a triangle mesh: edges used by one triangle, chained.
 *  The longest loop is first (outer); the rest are islands. */
export function loopsFromMesh(pos: ArrayLike<number>, idx: ArrayLike<number>): Vec3[][] {
  const cnt = new Map<string, { a: number; b: number; n: number }>();
  const key = (a: number, b: number) => (a < b ? a + ',' + b : b + ',' + a);
  for (let i = 0; i < idx.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = idx[i + k], b = idx[i + ((k + 1) % 3)], k2 = key(a, b), e = cnt.get(k2);
    if (e) e.n++; else cnt.set(k2, { a, b, n: 1 });
  }
  const next = new Map<number, number[]>();
  for (const e of cnt.values()) if (e.n === 1) {
    (next.get(e.a) ?? next.set(e.a, []).get(e.a)!).push(e.b);
    (next.get(e.b) ?? next.set(e.b, []).get(e.b)!).push(e.a);
  }
  const used = new Set<string>();
  const loops: Vec3[][] = [];
  const P = (i: number): Vec3 => [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]];
  for (const s of next.keys()) {
    const nb = next.get(s)!;
    for (const t0 of nb) {
      const ek = key(s, t0); if (used.has(ek)) continue;
      const loop: Vec3[] = [P(s)];
      let prev = s, cur = t0; used.add(ek);
      for (let guard = 0; guard < idx.length + 4; guard++) {
        loop.push(P(cur));
        const nbs = next.get(cur) ?? [];
        const nx = nbs.find((v) => v !== prev && !used.has(key(cur, v))) ?? nbs.find((v) => v !== prev);
        if (nx == null || nx === s) break;
        const k2 = key(cur, nx); if (used.has(k2)) break;
        used.add(k2); prev = cur; cur = nx;
      }
      if (loop.length >= 3) loops.push(loop);
    }
  }
  const area = (L: Vec3[]) => { let a = 0; for (let i = 1; i + 1 < L.length; i++) a += norm(cross(sub(L[i], L[0]), sub(L[i + 1], L[0]))); return a; };
  loops.sort((a, b) => area(b) - area(a));
  return loops;
}

/** Area of an indexed triangle mesh. */
export function meshArea(pos: ArrayLike<number>, idx: ArrayLike<number>): number {
  let a = 0;
  const P = (i: number): Vec3 => [pos[3 * i] || 0, pos[3 * i + 1] || 0, pos[3 * i + 2] || 0];
  for (let i = 0; i + 2 < idx.length; i += 3) a += 0.5 * norm(cross(sub(P(idx[i + 1]), P(idx[i])), sub(P(idx[i + 2]), P(idx[i]))));
  return a;
}
/** Area of a non-indexed triangle buffer (nine numbers per triangle). */
export function bufferArea(tri: ArrayLike<number>): number {
  let a = 0;
  for (let i = 0; i + 8 < tri.length; i += 9) {
    const A: Vec3 = [tri[i], tri[i + 1], tri[i + 2]];
    const B: Vec3 = [tri[i + 3], tri[i + 4], tri[i + 5]];
    const C: Vec3 = [tri[i + 6], tri[i + 7], tri[i + 8]];
    a += 0.5 * norm(cross(sub(B, A), sub(C, A)));
  }
  return a;
}
/** CAD wires only. The display-mesh boundary is not a substitute for a missing wire. */
export function trimLoops(wires: Vec3[][] | null | undefined): Vec3[][] {
  return wires && wires.length ? wires.filter((L) => L.length >= 3) : [];
}

function loopSpan(loop: Vec3[]): number {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const p of loop) for (let k = 0; k < 3; k++) { if (p[k] < mn[k]) mn[k] = p[k]; if (p[k] > mx[k]) mx[k] = p[k]; }
  return Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]);
}

function cloudAabb(pos: ArrayLike<number>): { mn: number[]; mx: number[]; span: number } {
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  const n = Math.floor(pos.length / 3);
  const step = Math.max(1, Math.floor(n / 5000));
  for (let i = 0; i < n; i += step) for (let k = 0; k < 3; k++) {
    const v = pos[3 * i + k];
    if (v < mn[k]) mn[k] = v;
    if (v > mx[k]) mx[k] = v;
  }
  return { mn, mx, span: Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) };
}

/**
 * A wire is the untrimmed surface rectangle when it runs well past the display
 * mesh. A real trim curve stays within a few millimetres of that mesh.
 * Only that wire is dropped — a smaller trim loop on the same face is kept.
 */
export function wireOversized(loop: Vec3[], meshPos: ArrayLike<number>): boolean {
  const w = loopSpan(loop), m = cloudAabb(meshPos);
  if (!(m.span > 1) || loop.length < 3) return false;
  // A few millimetres of chord error is the mesh. 14 mm of extra rectangle is not the face,
  // even on a large part where 8 % of the span would still hide that overhang.
  const pad = 4;
  if (w > m.span + pad * 2) return true;
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (const p of loop) for (let k = 0; k < 3; k++) { if (p[k] < mn[k]) mn[k] = p[k]; if (p[k] > mx[k]) mx[k] = p[k]; }
  let far = 0;
  for (let k = 0; k < 3; k++) {
    const extra = Math.max(0, m.mn[k] - mn[k]) + Math.max(0, mx[k] - m.mx[k]);
    if (extra > pad) far++;
  }
  return far >= 2;
}

/**
 * Wires used to trim a face.
 * Exact CAD curves (outer loop, then islands) win when they match the face.
 * An untrimmed surface rectangle is dropped on its own. The trim wires that
 * sit on the face stay, so a plane is cut to those curves and not to the mesh.
 * The display-mesh outline is only the fallback when every wire was untrimmed.
 */
export function wiresForFace(wires: Vec3[][] | null | undefined, meshPos?: ArrayLike<number> | null, meshIdx?: ArrayLike<number> | null): Vec3[][] {
  const clean = trimLoops(wires);
  if (!meshPos || !meshIdx || meshIdx.length < 3 || meshPos.length < 9) return clean;
  const mesh = loopsFromMesh(meshPos, meshIdx).filter((L) => L.length >= 3);
  if (!clean.length) return mesh;
  const kept = clean.filter((L) => !wireOversized(L, meshPos));
  if (kept.length) return kept;
  return mesh.length ? mesh : clean;
}

/** Largest distance from a wire vertex to the patch boundary. */
export function wireToEdgeGap(loops: Vec3[][], edges: Float32Array): number {
  let worst = 0, n = 0;
  for (const L of loops) for (const p of L) {
    let best = Infinity;
    for (let i = 0; i < edges.length; i += 6) {
      const a: Vec3 = [edges[i], edges[i + 1], edges[i + 2]];
      const b: Vec3 = [edges[i + 3], edges[i + 4], edges[i + 5]];
      const ab = sub(b, a), ap = sub(p, a), L2 = dot(ab, ab) || 1;
      const t = Math.max(0, Math.min(1, dot(ap, ab) / L2));
      best = Math.min(best, norm(sub(ap, scale(ab, t))));
    }
    if (best < Infinity) { worst = Math.max(worst, best); n++; }
  }
  return n ? worst : Infinity;
}

type Uv = [number, number];
const cross2 = (a: Uv, b: Uv, c: Uv) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
/** Closed-loop Douglas–Peucker. Sag is measured on the real 3D curve, so a bowed NURBS trim is not flattened onto the plane. */
function dpOpen(pts: Vec3[], tol: number): Vec3[] {
  if (pts.length < 3) return pts.map((p) => [p[0], p[1], p[2]]);
  const a = pts[0], b = pts[pts.length - 1], ab = sub(b, a);
  const L2 = dot(ab, ab) || 1;
  let im = 1, dm = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const ap = sub(pts[i], a);
    const t = Math.max(0, Math.min(1, dot(ap, ab) / L2));
    const d = norm(sub(ap, scale(ab, t)));
    if (d > dm) { dm = d; im = i; }
  }
  if (dm <= tol) return [[a[0], a[1], a[2]], [b[0], b[1], b[2]]];
  const L = dpOpen(pts.slice(0, im + 1), tol);
  const R = dpOpen(pts.slice(im), tol);
  return [...L.slice(0, -1), ...R];
}
function dpClosed(loop: Vec3[], tol: number): Vec3[] {
  if (loop.length < 4) return loop.map((p) => [p[0], p[1], p[2]]);
  const a = loop[0];
  let im = 1, dm = 0;
  for (let i = 1; i < loop.length; i++) {
    const d = norm(sub(loop[i], a));
    if (d > dm) { dm = d; im = i; }
  }
  if (im < 1 || im >= loop.length - 1) return dpOpen(loop, tol);
  const A = dpOpen(loop.slice(0, im + 1), tol);
  const B = dpOpen([...loop.slice(im), a], tol);
  const out = [...A.slice(0, -1), ...B.slice(0, -1)];
  return out.length >= 3 ? out : loop.map((p) => [p[0], p[1], p[2]]);
}
function dedupeUv(loop: Uv[]): Uv[] {
  const out: Uv[] = [];
  for (const p of loop) {
    const q = out[out.length - 1];
    if (q && Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-8) continue;
    out.push([p[0], p[1]]);
  }
  if (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 1e-8) out.pop();
  return out;
}
/** Drop samples that already lie on the chord of their neighbours (straight CAD edges collapse to their endpoints). */
function thinUv(fit: FitResult, loop: Uv[], tol: number): Uv[] {
  const pts = dedupeUv(loop);
  let guard = pts.length;
  while (pts.length > 3 && guard-- > 0) {
    let removed = false;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[(i + pts.length - 1) % pts.length], b = pts[i], c = pts[(i + 1) % pts.length];
      const turn = Math.abs(Math.atan2(cross2(a, b, c), (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])));
      // A few degrees of arc is the face boundary. Straightening it inflates a concave edge.
      if (turn > 5 * Math.PI / 180) continue;
      const pa = pointOf(fit, a[0], a[1]), pb = pointOf(fit, b[0], b[1]), pc = pointOf(fit, c[0], c[1]);
      const mid = scale(add(pa, pc), 0.5);
      const on = pointOf(fit, (a[0] + c[0]) / 2, (a[1] + c[1]) / 2);
      if (norm(sub(on, mid)) <= tol && norm(sub(pb, mid)) <= tol) { pts.splice(i, 1); removed = true; break; }
    }
    if (!removed) break;
  }
  return pts;
}
function segsCross(a: Uv, b: Uv, c: Uv, d: Uv): boolean {
  const d1 = cross2(a, b, c), d2 = cross2(a, b, d), d3 = cross2(c, d, a), d4 = cross2(c, d, b);
  return ((d1 > 1e-12 && d2 < -1e-12) || (d1 < -1e-12 && d2 > 1e-12)) && ((d3 > 1e-12 && d4 < -1e-12) || (d3 < -1e-12 && d4 > 1e-12));
}
const nearUv = (a: Uv, b: Uv) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-7;
/** Strict interior. A sample that only touches an edge does not block the ear. */
function pointInTri(a: Uv, b: Uv, c: Uv, p: Uv): boolean {
  const c1 = cross2(a, b, p), c2 = cross2(b, c, p), c3 = cross2(c, a, p);
  if (Math.abs(c1) <= 1e-9 || Math.abs(c2) <= 1e-9 || Math.abs(c3) <= 1e-9) return false;
  return (c1 > 0 && c2 > 0 && c3 > 0) || (c1 < 0 && c2 < 0 && c3 < 0);
}
function onSeg(a: Uv, b: Uv, p: Uv): boolean {
  if (nearUv(p, a) || nearUv(p, b)) return false;
  if (Math.abs(cross2(a, b, p)) > 1e-7) return false;
  const dot = (p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1]);
  const len2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
  return dot > 1e-8 && dot < len2 - 1e-8;
}
function visible(poly: Uv[], i: number, p: Uv): boolean {
  const a = poly[i], n = poly.length;
  for (let k = 0; k < n; k++) {
    const k2 = (k + 1) % n;
    if (k === i || k2 === i) continue;
    if (segsCross(a, p, poly[k], poly[k2])) return false;
  }
  return inside(poly, (a[0] + p[0]) / 2, (a[1] + p[1]) / 2);
}
/** Splice each hole into the outer ring so one ear-clip covers islands. */
function bridgeHoles(outer: Uv[], holes: Uv[][]): Uv[] {
  let poly = outer.slice();
  const hs = holes.map((h) => h.slice()).sort((a, b) => Math.max(...b.map((p) => p[0])) - Math.max(...a.map((p) => p[0])));
  for (const hole of hs) {
    if (hole.length < 3) continue;
    let hi = 0;
    for (let i = 1; i < hole.length; i++) if (hole[i][0] > hole[hi][0]) hi = i;
    const hp = hole[hi];
    let best = -1, bestD = Infinity;
    const consider = (requireRight: boolean) => {
      for (let i = 0; i < poly.length; i++) {
        if (requireRight && poly[i][0] < hp[0] - 1e-9) continue;
        if (!visible(poly, i, hp)) continue;
        const d = Math.hypot(poly[i][0] - hp[0], poly[i][1] - hp[1]);
        if (d < bestD) { bestD = d; best = i; }
      }
    };
    consider(true); if (best < 0) consider(false);
    if (best < 0) continue;
    const seq: Uv[] = [];
    for (let k = 0; k <= hole.length; k++) seq.push(hole[(hi + k) % hole.length]);
    poly.splice(best + 1, 0, ...seq, poly[best]);
  }
  return poly;
}
function visibleSplit(poly: Uv[]): [number, number] | null {
  const n = poly.length;
  let best: [number, number] | null = null, bestD = Infinity;
  const step = Math.max(1, Math.floor(n / 80));
  for (let i = 0; i < n; i += step) for (let j = i + 2; j < n; j += step) {
    if (i === 0 && j >= n - 1) continue;
    if (!visible(poly, i, poly[j]) || !visible(poly, j, poly[i])) continue;
    const d = Math.hypot(poly[i][0] - poly[j][0], poly[i][1] - poly[j][1]);
    if (d < bestD) { bestD = d; best = [i, j]; }
  }
  return best;
}
function earClip(poly: Uv[]): Uv[][] {
  const tris: Uv[][] = [];
  const rec = (src: Uv[], depth: number) => {
    const pts = src.map((p) => [p[0], p[1]] as Uv);
    if (pts.length < 3 || depth > 24) return;
    const ccw = signedArea(pts) >= 0;
    let guard = pts.length * pts.length + 4;
    while (pts.length > 3 && guard-- > 0) {
      let cut = false;
      for (let i = 0; i < pts.length; i++) {
        const n = pts.length;
        const prev = pts[(i + n - 1) % n], cur = pts[i], next = pts[(i + 1) % n];
        const cr = cross2(prev, cur, next);
        if (Math.abs(cr) <= 1e-9) {
          const dotp = (cur[0] - prev[0]) * (next[0] - prev[0]) + (cur[1] - prev[1]) * (next[1] - prev[1]);
          const len2 = (next[0] - prev[0]) ** 2 + (next[1] - prev[1]) ** 2;
          if (dotp >= -1e-6 && dotp <= len2 + 1e-6) { pts.splice(i, 1); cut = true; break; }
          continue;
        }
        if (ccw ? cr <= 1e-9 : cr >= -1e-9) continue;
        let ear = true;
        for (let j = 0; j < n; j++) {
          if (j === i || j === (i + n - 1) % n || j === (i + 1) % n) continue;
          if (nearUv(pts[j], prev) || nearUv(pts[j], cur) || nearUv(pts[j], next)) continue;
          if (pointInTri(prev, cur, next, pts[j]) || onSeg(prev, next, pts[j])) { ear = false; break; }
        }
        if (!ear) continue;
        tris.push([[prev[0], prev[1]], [cur[0], cur[1]], [next[0], next[1]]]);
        pts.splice(i, 1); cut = true; break;
      }
      if (!cut) break;
    }
    if (pts.length === 3) { tris.push([[pts[0][0], pts[0][1]], [pts[1][0], pts[1][1]], [pts[2][0], pts[2][1]]]); return; }
    if (pts.length < 4) return;
    const sp = visibleSplit(pts);
    if (!sp) return;
    const [i, j] = sp;
    const A = pts.slice(i, j + 1);
    const B = pts.slice(j).concat(pts.slice(0, i + 1));
    if (A.length < 3 || B.length < 3 || A.length >= pts.length || B.length >= pts.length) return;
    rec(A, depth + 1);
    rec(B, depth + 1);
  };
  rec(poly, 0);
  return tris;
}
/**
 * In (u, v), the outer loop is the largest one that contains the others. A smaller loop
 * inside it is a hole, even when the two areas differ by less than 2 % (a thin ring).
 * Wire order is not used: the kernel's outer wire is sometimes the hole. A loop outside
 * every outer is another face's outer.
 */
function groupLoops(loops: Uv[][]): { outer: Uv[]; holes: Uv[][] }[] {
  const groups: { outer: Uv[]; holes: Uv[][] }[] = [];
  const cent = (L: Uv[]): Uv => {
    let x = 0, y = 0;
    for (const p of L) { x += p[0]; y += p[1]; }
    return [x / L.length, y / L.length];
  };
  const usable = loops.filter((L) => L.length >= 3 && Math.abs(signedArea(L)) > 1e-8);
  const order = usable.map((_, i) => i).sort((a, b) => Math.abs(signedArea(usable[b])) - Math.abs(signedArea(usable[a])));
  for (const i of order) {
    const L = usable[i];
    const c = cent(L);
    let host = -1;
    for (let g = 0; g < groups.length; g++) if (inside(groups[g].outer, c[0], c[1])) { host = g; break; }
    if (host >= 0) groups[host].holes.push(orient(L, false));
    else groups.push({ outer: orient(L, true), holes: [] });
  }
  return groups;
}
function signedArea(p: Uv[]): number {
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1];
  return a / 2;
}
function orient(loop: Uv[], ccw: boolean): Uv[] {
  const p = loop.slice();
  if (ccw ? signedArea(p) < 0 : signedArea(p) > 0) p.reverse();
  return p;
}
interface SurfV { s: number; t: number; p: Vec3 }
function chordSag(fit: FitResult, a: SurfV, b: SurfV): { sag: number; s: number; t: number; on: Vec3 } {
  const s = (a.s + b.s) / 2, t = (a.t + b.t) / 2, on = pointOf(fit, s, t);
  const mid = scale(add(a.p, b.p), 0.5);
  return { sag: norm(sub(on, mid)), s, t, on };
}
/** Split edges whose chord leaves the analytic surface, without moving the wire vertices. */
function refineSurface(fit: FitResult, uvTris: Uv[][], chord: number): { p: Vec3[]; tris: number[] } {
  const verts: SurfV[] = [];
  const idx: number[] = [];
  const keyOf = (s: number, t: number) => s.toFixed(6) + ',' + t.toFixed(6);
  const id = new Map<string, number>();
  const addV = (s: number, t: number) => {
    const k = keyOf(s, t); const hit = id.get(k); if (hit != null) return hit;
    const n = verts.length; verts.push({ s, t, p: pointOf(fit, s, t) }); id.set(k, n); return n;
  };
  for (const tr of uvTris) idx.push(addV(tr[0][0], tr[0][1]), addV(tr[1][0], tr[1][1]), addV(tr[2][0], tr[2][1]));
  if (fit.type === 'Ebene' || !Number.isFinite(chord)) return { p: verts.map((v) => v.p), tris: idx };
  let tris = idx;
  for (let pass = 0; pass < 8 && tris.length / 3 < 8000; pass++) {
    const edgeMid = new Map<string, number>();
    const next: number[] = [];
    let grew = false;
    const ek = (i: number, j: number) => (i < j ? i + ',' + j : j + ',' + i);
    const mid = (i: number, j: number) => {
      const k = ek(i, j); const hit = edgeMid.get(k); if (hit != null) return hit;
      const c = chordSag(fit, verts[i], verts[j]);
      if (c.sag <= chord) return -1;
      // Fallback when the face has no pcurve. An edge that jumps more than half a turn is the seam;
      // the pcurve path splits that seam in (u, v) and does not refine across it.
      const du = Math.abs(verts[i].s - verts[j].s), dv = Math.abs(verts[i].t - verts[j].t);
      if (du > Math.PI || dv > Math.PI) return -1;
      const n = verts.length; verts.push({ s: c.s, t: c.t, p: c.on }); edgeMid.set(k, n); grew = true; return n;
    };
    for (let t = 0; t < tris.length; t += 3) {
      const a = tris[t], b = tris[t + 1], c = tris[t + 2];
      const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
      if (ab < 0 && bc < 0 && ca < 0) { next.push(a, b, c); continue; }
      if (ab >= 0 && bc >= 0 && ca >= 0) { next.push(a, ab, ca, b, bc, ab, c, ca, bc, ab, bc, ca); continue; }
      if (ab >= 0 && bc >= 0) { next.push(a, ab, c, ab, bc, c, ab, b, bc); continue; }
      if (bc >= 0 && ca >= 0) { next.push(b, bc, a, bc, ca, a, bc, c, ca); continue; }
      if (ca >= 0 && ab >= 0) { next.push(c, ca, b, ca, ab, b, ca, a, ab); continue; }
      if (ab >= 0) { next.push(a, ab, c, ab, b, c); continue; }
      if (bc >= 0) { next.push(b, bc, a, bc, c, a); continue; }
      next.push(c, ca, b, ca, a, b);
    }
    tris = next;
    if (!grew) break;
  }
  return { p: verts.map((v) => v.p), tris };
}

export interface SurfTrim {
  /** Pcurve samples parallel to the 3D loops. */
  uv?: [number, number][][];
  uPeriod?: number;
  vPeriod?: number;
  /** Analytic (u, v) frame. Interior samples are evaluated here, on the surface. */
  domain?: SurfDomain;
}
const ANG = 6 * Math.PI / 180;
/** Pcurve (u, v) to 3D, in the surface's own frame (BRepAdaptor_Surface::Value). */
function domainPoint(dom: SurfDomain, u: number, v: number): Vec3 | null {
  const o = dom.origin, ax = unit(dom.axis), x = unit(dom.uAxis);
  const y = unit(cross(ax, x));
  const arm = (ang: number, r: number): Vec3 => add(scale(x, r * Math.cos(ang)), scale(y, r * Math.sin(ang)));
  if (dom.kind === 'cylinder' && dom.radius) return add(o, add(scale(ax, v), arm(u, dom.radius)));
  if (dom.kind === 'cone' && dom.radius != null && dom.semi != null) {
    // OCCT V runs along the generatrix: radius grows with sin(semi), the axis with cos(semi).
    const R = dom.radius + v * Math.sin(dom.semi);
    return add(o, add(scale(ax, v * Math.cos(dom.semi)), arm(u, R)));
  }
  if (dom.kind === 'sphere' && dom.radius) {
    const cv = Math.cos(v), sv = Math.sin(v);
    return add(o, add(arm(u, dom.radius * cv), scale(ax, dom.radius * sv)));
  }
  if (dom.kind === 'torus' && dom.radius != null && dom.minor != null) {
    return add(o, add(arm(u, dom.radius + dom.minor * Math.cos(v)), scale(ax, dom.minor * Math.sin(v))));
  }
  if (dom.kind === 'plane') return add(o, add(scale(x, u), scale(y, v)));
  return null;
}
function domainAgrees(dom: SurfDomain, uv: Uv[], pts: Vec3[]): boolean {
  if (uv.length < 3 || uv.length !== pts.length) return false;
  const step = Math.max(1, Math.floor(uv.length / 8));
  for (let i = 0; i < uv.length; i += step) {
    if (!Number.isFinite(uv[i][0]) || !Number.isFinite(uv[i][1])) return false;
    const q = domainPoint(dom, uv[i][0], uv[i][1]);
    if (!q) return false;
    const p = pts[i];
    if (Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) > 0.05) return false;
  }
  return true;
}
function jumped(a: Uv, b: Uv, pu: number, pv: number): boolean {
  return (pu > 0 && Math.abs(a[0] - b[0]) > pu / 2) || (pv > 0 && Math.abs(a[1] - b[1]) > pv / 2);
}
/** Continuous pieces of a pcurve: split at a seam and at a corner between an iso-u side and an iso-v side. */
function paramChains(loop: Uv[], pu: number, pv: number): Uv[][] {
  if (loop.length < 2) return [];
  const corner = (i: number) => {
    const prev = loop[(i + loop.length - 1) % loop.length], cur = loop[i], next = loop[(i + 1) % loop.length];
    const d1u = cur[0] - prev[0], d1v = cur[1] - prev[1], d2u = next[0] - cur[0], d2v = next[1] - cur[1];
    const n1 = Math.hypot(d1u, d1v), n2 = Math.hypot(d2u, d2v);
    if (n1 < 1e-8 || n2 < 1e-8) return false;
    return (d1u * d2u + d1v * d2v) / (n1 * n2) < 0.5;
  };
  const chains: Uv[][] = [];
  let cur: Uv[] = [];
  for (let i = 0; i < loop.length; i++) {
    const prev = loop[(i + loop.length - 1) % loop.length];
    if (cur.length && jumped(prev, loop[i], pu, pv)) { chains.push(cur); cur = []; }
    else if (cur.length && corner(i)) { chains.push([...cur, loop[i]]); cur = []; }
    cur.push(loop[i]);
  }
  if (cur.length) chains.push(cur);
  if (chains.length > 1 && !jumped(loop[loop.length - 1], loop[0], pu, pv) && !corner(0)) {
    const last = chains.pop()!;
    chains[0] = last.concat(chains[0]);
  }
  return chains.filter((c) => c.length >= 2);
}
/** Occupied interval. A periodic parameter folds on its largest gap, so a seam crossing stays a short span. */
function occupiedInterval(vals: number[], period: number): { lo: number; hi: number } | null {
  if (!vals.length) return null;
  if (!(period > 0)) return { lo: Math.min(...vals), hi: Math.max(...vals) };
  const m = vals.map((v) => ((v % period) + period) % period).sort((a, b) => a - b);
  let maxGap = -1, minGap = Infinity, at = 0;
  for (let i = 0; i < m.length; i++) {
    const nxt = i + 1 === m.length ? m[0] + period : m[i + 1];
    const g = nxt - m[i];
    if (g > maxGap) { maxGap = g; at = i; }
    if (g > 1e-9 && g < minGap) minGap = g;
  }
  const lo = m[(at + 1) % m.length];
  let hi = m[at];
  if (hi < lo) hi += period;
  if (m.length > 8 && maxGap <= minGap * 1.8) return { lo, hi: lo + period };
  return { lo, hi };
}
/**
 * A face bounded by iso-parameter sides (two generators and two arcs, or a full tube).
 * The window is that rectangle, split at the seam, not a chord across it.
 */
function parameterRect(loop: Uv[], pu: number, pv: number): { u0: number; u1: number; v0: number; v1: number } | null {
  const chains = paramChains(loop, pu, pv);
  if (chains.length < 3) return null;
  const isoU: Uv[][] = [], isoV: Uv[][] = [];
  for (const c of chains) {
    let du = 0, dv = 0;
    for (let i = 1; i < c.length; i++) { du = Math.max(du, Math.abs(c[i][0] - c[0][0])); dv = Math.max(dv, Math.abs(c[i][1] - c[0][1])); }
    if (du <= 0.02 && dv > 0.02) isoU.push(c);
    else if (dv <= 0.02 && du > 0.02) isoV.push(c);
    else return null;
  }
  if (isoU.length < 1 || isoV.length < 1) return null;
  const u = occupiedInterval(isoV.flat().map((p) => p[0]), pu);
  const v = occupiedInterval(isoU.flat().map((p) => p[1]), pv);
  if (!u || !v || u.hi - u.lo < 1e-4 || v.hi - v.lo < 1e-4) return null;
  if (pu > 0 && u.hi - u.lo > pu + 0.05) return null;
  if (pv > 0 && v.hi - v.lo > pv + 0.05) return null;
  return { u0: u.lo, u1: u.hi, v0: v.lo, v1: v.hi };
}
/** An axis-aligned parameter rectangle (a cylinder, cone, sphere or torus sector). */
function rectangular(loop: Uv[], pu: number, pv: number): boolean {
  let umn = Infinity, umx = -Infinity, vmn = Infinity, vmx = -Infinity;
  for (const p of loop) {
    if (p[0] < umn) umn = p[0]; if (p[0] > umx) umx = p[0];
    if (p[1] < vmn) vmn = p[1]; if (p[1] > vmx) vmx = p[1];
  }
  const box = (umx - umn) * (vmx - vmn);
  if (!(box > 1e-8)) return false;
  if (pu > 0 && umx - umn > pu + 0.05) return false;
  if (pv > 0 && vmx - vmn > pv + 0.05) return false;
  return Math.abs(signedArea(loop)) / box > 0.98;
}
function unwrapLoop(loop: Uv[], pu: number, pv: number): Uv[] {
  if (!loop.length) return [];
  const out: Uv[] = [[loop[0][0], loop[0][1]]];
  for (let i = 1; i < loop.length; i++) {
    let u = loop[i][0], v = loop[i][1];
    const prev = out[out.length - 1];
    if (pu > 0) { while (u - prev[0] > pu / 2) u -= pu; while (prev[0] - u > pu / 2) u += pu; }
    if (pv > 0) { while (v - prev[1] > pv / 2) v -= pv; while (prev[1] - v > pv / 2) v += pv; }
    out.push([u, v]);
  }
  return out;
}
/**
 * Triangulate the pcurve. The seam is a cut in (u, v), then each small cell is mapped
 * with the surface frame, so a chord never crosses the solid.
 */
function patchFromUv(loops: Vec3[][], uv: Uv[][], pu: number, pv: number, dom?: SurfDomain): { tri: Float32Array; edges: Float32Array } | null {
  const flat = uv.map((L, i) => ({ uv: unwrapLoop(L, pu, pv), p: loops[i] })).filter((x) => x.uv.length >= 3 && x.p.length === x.uv.length);
  if (!flat.length) return null;
  const key = (q: Uv) => q[0].toFixed(5) + ',' + q[1].toFixed(5);
  const at = new Map<string, Vec3>();
  for (const part of flat) part.uv.forEach((q, i) => at.set(key(q), part.p[i]));
  const curved = !!dom && dom.kind !== 'plane' && flat.some((part) => domainAgrees(dom, part.uv, part.p));
  const groups = groupLoops(flat.map((x) => x.uv));
  const tri: number[] = [];
  const pushTri = (a: Vec3, b: Vec3, c: Vec3) => {
    if (0.5 * norm(cross(sub(b, a), sub(c, a))) < 1e-12) return;
    tri.push(...a, ...b, ...c);
  };
  const on = (q: Uv): Vec3 | null => (dom ? domainPoint(dom, q[0], q[1]) : null);
  /** Ruled or angular grid over a parameter rectangle. Rulings stay one step; angles stay at 6°. */
  const grid = (umn: number, umx: number, vmn: number, vmx: number) => {
    if (!dom) return;
    const vAngular = dom.kind === 'sphere' || dom.kind === 'torus';
    const nu = Math.min(240, Math.max(1, Math.ceil((umx - umn) / ANG - 1e-9)));
    const nv = Math.min(240, Math.max(1, Math.ceil((vmx - vmn) / (vAngular ? ANG : Math.max(vmx - vmn, 1e-6)) - 1e-9)));
    const uvAt = (i: number, j: number): Uv => [umn + (umx - umn) * (i / nu), vmn + (vmx - vmn) * (j / nv)];
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = on(uvAt(i, j)), b = on(uvAt(i + 1, j)), c = on(uvAt(i, j + 1)), d = on(uvAt(i + 1, j + 1));
      if (!a || !b || !c || !d) continue;
      pushTri(a, b, d);
      pushTri(a, d, c);
    }
  };
  const win = curved && uv.length === 1 ? parameterRect(uv[0], pu, pv) : null;
  /** Split an ear until every edge is a short chord on the surface, then map it. */
  const emit = (a: Uv, b: Uv, c: Uv, depth: number) => {
    const span = Math.max(Math.abs(a[0] - b[0]), Math.abs(b[0] - c[0]), Math.abs(c[0] - a[0]));
    const vSpan = dom && (dom.kind === 'sphere' || dom.kind === 'torus')
      ? Math.max(Math.abs(a[1] - b[1]), Math.abs(b[1] - c[1]), Math.abs(c[1] - a[1])) : 0;
    if ((span > ANG || vSpan > ANG) && depth < 8 && tri.length / 9 < 8000) {
      const edges: [Uv, Uv, Uv][] = [[a, b, c], [b, c, a], [c, a, b]];
      let longest = -1, li = 0;
      for (let i = 0; i < 3; i++) {
        const d = Math.hypot(edges[i][1][0] - edges[i][0][0], edges[i][1][1] - edges[i][0][1]);
        if (d > longest) { longest = d; li = i; }
      }
      const [p, q, r] = edges[li];
      const m: Uv = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      emit(p, m, r, depth + 1);
      emit(m, q, r, depth + 1);
      return;
    }
    const A = on(a), B = on(b), C = on(c);
    if (A && B && C) pushTri(A, B, C);
  };
  let usedWin = false;
  for (const g of groups) {
    if (!usedWin && win && curved && !g.holes.length) { grid(win.u0, win.u1, win.v0, win.v1); usedWin = true; continue; }
    if (curved && !g.holes.length && rectangular(g.outer, pu, pv)) {
      let umn = Infinity, umx = -Infinity, vmn = Infinity, vmx = -Infinity;
      for (const p of g.outer) {
        if (p[0] < umn) umn = p[0]; if (p[0] > umx) umx = p[0];
        if (p[1] < vmn) vmn = p[1]; if (p[1] > vmx) vmx = p[1];
      }
      grid(umn, umx, vmn, vmx); continue;
    }
    const raw = earClip(bridgeHoles(g.outer, g.holes)).filter((tr) => {
      const c: Uv = [(tr[0][0] + tr[1][0] + tr[2][0]) / 3, (tr[0][1] + tr[1][1] + tr[2][1]) / 3];
      return inside(g.outer, c[0], c[1]) && g.holes.every((h) => !inside(h, c[0], c[1]));
    });
    const before = tri.length;
    if (curved && !g.holes.length) {
      for (const tr of raw) emit(tr[0], tr[1], tr[2], 0);
      continue;
    }
    for (const tr of raw) {
      const pts = tr.map((q) => at.get(key(q)));
      if (pts.some((p) => !p)) continue;
      pushTri(pts[0]!, pts[1]!, pts[2]!);
    }
    const polyArea = (pts: Vec3[]) => {
      const n = [0, 0, 0];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        n[0] += (a[1] - b[1]) * (a[2] + b[2]);
        n[1] += (a[2] - b[2]) * (a[0] + b[0]);
        n[2] += (a[0] - b[0]) * (a[1] + b[1]);
      }
      return 0.5 * Math.hypot(...n);
    };
    let ear = 0;
    for (let i = before; i + 8 < tri.length; i += 9) {
      const A: Vec3 = [tri[i], tri[i + 1], tri[i + 2]];
      const B: Vec3 = [tri[i + 3], tri[i + 4], tri[i + 5]];
      const C: Vec3 = [tri[i + 6], tri[i + 7], tri[i + 8]];
      ear += 0.5 * norm(cross(sub(B, A), sub(C, A)));
    }
    const outerPts = g.outer.map((q) => at.get(key(q))).filter((p): p is Vec3 => !!p);
    const holePts = g.holes.length === 1 ? g.holes[0].map((q) => at.get(key(q))).filter((p): p is Vec3 => !!p) : [];
    const expect = holePts.length >= 3 ? Math.abs(polyArea(outerPts) - polyArea(holePts)) : 0;
    // A thin ring's ear clip collapses to slivers. A strip between the outer wire and its one hole does not.
    if (g.holes.length === 1 && expect > 0 && ear < expect * 0.5) {
      const outer = outerPts;
      const hole = holePts;
      if (outer.length >= 3 && hole.length >= 3) {
        tri.length = before;
        let shift = 0, best = Infinity;
        for (let s = 0; s < hole.length; s++) {
          const d = Math.hypot(hole[s][0] - outer[0][0], hole[s][1] - outer[0][1], hole[s][2] - outer[0][2]);
          if (d < best) { best = d; shift = s; }
        }
        const steps = Math.max(outer.length, hole.length);
        for (let k = 0; k < steps; k++) {
          const a = outer[Math.round(k * outer.length / steps) % outer.length];
          const b = outer[Math.round((k + 1) * outer.length / steps) % outer.length];
          const c = hole[(shift + Math.round(k * hole.length / steps)) % hole.length];
          const d = hole[(shift + Math.round((k + 1) * hole.length / steps)) % hole.length];
          pushTri(a, b, c);
          pushTri(b, d, c);
        }
      }
    }
  }
  if (!tri.length) return null;
  const edges: number[] = [];
  for (const L of loops) for (let i = 0; i < L.length; i++) edges.push(...L[i], ...L[(i + 1) % L.length]);
  return { tri: new Float32Array(tri), edges: new Float32Array(edges) };
}
/**
 * Analytic face bounded by the true outer wire and its islands.
 * Triangle edges lie on those wires (a plane keeps the straight CAD edges; a curved
 * face is refined until each chord stays on the surface). This is not a grid of
 * cells kept by their centres — that fill stepped off the model curves.
 */
export function facePatch(fit: FitResult, loops: Vec3[][], div = 24, trim?: SurfTrim): { tri: Float32Array; edges: Float32Array } | null {
  const clean = loops.filter((L) => L.length >= 3);
  if (!clean.length) return null;
  if (trim?.uv && trim.uv.length === loops.length) {
    const paired = loops.map((L, i) => ({ L, uv: trim.uv![i] })).filter((x) => x.L.length >= 3 && x.uv && x.uv.length === x.L.length && x.uv.some((q) => Number.isFinite(q[0])));
    if (paired.length === clean.length) {
      const drawn = patchFromUv(paired.map((x) => x.L), paired.map((x) => x.uv), trim.uPeriod || 0, trim.vPeriod || 0, trim.domain);
      if (drawn) return drawn;
    }
  }
  const chord = Math.max(0.05, 2 / Math.max(4, div));
  const plane = fit.type === 'Ebene';
  const nrm = unit(fit.normal);
  const bow = plane ? Math.max(...clean.map((L) => L.reduce((m, p) => Math.max(m, Math.abs(dot(sub(p, fit.center), nrm))), 0))) : 0;
  // A true plane wire sits on the plane (projected). A NURBS face that only fits as a plane can bow off it;
  // that trim is drawn on the curve, not flattened.
  const followCurve = plane && bow > 0.35;
  const clipOf = (loops: Vec3[][]): Uv[][] => {
    const uv = loops.map((L) => (followCurve ? dedupeUv(L.map((p) => paramOf(fit, p))) : thinUv(fit, unwrap(fit, L), chord))).filter((L) => L.length >= 3);
    const groups = groupLoops(uv);
    const raw: Uv[][] = [];
    for (const g of groups) {
      raw.push(...earClip(bridgeHoles(g.outer, g.holes)).filter((tr) => {
        const c: Uv = [(tr[0][0] + tr[1][0] + tr[2][0]) / 3, (tr[0][1] + tr[1][1] + tr[2][1]) / 3];
        return inside(g.outer, c[0], c[1]) && g.holes.every((h) => !inside(h, c[0], c[1]));
      }));
    }
    return raw;
  };
  // A plane keeps the 3D trim curve (a NURBS face stored as a spline can bow off the fitted plane).
  let src = followCurve ? clean.map((L) => dpClosed(L, 0.12)) : clean;
  let raw = clipOf(src);
  if (followCurve) {
    const n = src.reduce((s, L) => s + L.length, 0);
    if (raw.length < Math.max(4, n / 6)) { src = clean.map((L) => dpClosed(L, 0.45)); raw = clipOf(src); }
  }
  if (!raw.length) return null;
  let mesh = refineSurface(fit, raw, plane ? Infinity : chord);
  if (fit.type !== 'Ebene') {
    const limit = Math.max(...clean.map(loopSpan)) * 1.05 + 1;
    const drawn = loopSpan(mesh.p);
    // Refinement walked off the face (a parameter seam). The wire triangulation stays inside the boundary.
    if (drawn > limit) mesh = refineSurface(fit, raw, Infinity);
  }
  if (followCurve) {
    const nodes = src.flatMap((L) => L.map((p) => ({ uv: paramOf(fit, p), p })));
    mesh = {
      ...mesh,
      p: mesh.p.map((q) => {
        const [s, t] = paramOf(fit, q);
        let best = q, bd = 2e-3;
        for (const n of nodes) {
          const d = Math.hypot(n.uv[0] - s, n.uv[1] - t);
          if (d < bd) { bd = d; best = n.p; }
        }
        return bd < 2e-3 ? best : q;
      }),
    };
  }
  const tri: number[] = [];
  for (let i = 0; i < mesh.tris.length; i += 3) {
    const a = mesh.p[mesh.tris[i]], b = mesh.p[mesh.tris[i + 1]], c = mesh.p[mesh.tris[i + 2]];
    if (norm(cross(sub(b, a), sub(c, a))) < 1e-8) continue;
    tri.push(...a, ...b, ...c);
  }
  if (!tri.length) return null;
  const cnt = new Map<string, [number, number, number]>();
  for (let i = 0; i < mesh.tris.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = mesh.tris[i + k], b = mesh.tris[i + ((k + 1) % 3)];
    const key = a < b ? a + ',' + b : b + ',' + a;
    const e = cnt.get(key); if (e) e[2]++; else cnt.set(key, [a, b, 1]);
  }
  const edges: number[] = [];
  for (const [a, b, n] of cnt.values()) if (n === 1) edges.push(...mesh.p[a], ...mesh.p[b]);
  return { tri: new Float32Array(tri), edges: new Float32Array(edges) };
}

/** Islands (holes) inside an outer wire. A second coplanar region is an outer, not an island. */
export function interiorIslands(fit: FitResult, loops: Vec3[][]): number {
  const clean = loops.filter((L) => L.length >= 3);
  if (clean.length < 2) return 0;
  const uv = clean.map((L) => thinUv(fit, unwrap(fit, L), 0.2)).filter((L) => L.length >= 3);
  return groupLoops(uv).reduce((n, g) => n + g.holes.length, 0);
}
