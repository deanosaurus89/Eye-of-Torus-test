// Join coplanar / coaxial CAD regions into one analytic feature (2026.0.54).
// A click on a cylinder, cone, sphere or torus includes every adjacent face of the
// same analytic surface (sameSurfaceIds). Add region still joins a face by hand.
// Two coplanar faces, or one plane with several islands, stay one plane.
import type { CadAnalytic } from '../cad/analytic';
import { fitCone, fitCylinder, fitSphere, type FitResult } from './fit';
import { facePatch, interiorIslands, type SurfTrim } from './facetrim';
import { add, basis, dot, norm, scale, sub, unit, type Vec3 } from './linalg';
import { analyticShell, analyticSphere } from './trim';

/** A fitted solid as the analytic record Add region compares. NURBS faces have no native cylinder/plane. */
export function fitAsAnalytic(fit: FitResult): CadAnalytic | null {
  if (fit.type === 'Ebene') return { type: 'Ebene', origin: fit.center, normal: fit.normal, edges: [] };
  if (fit.type === 'Zylinder' && fit.radius) {
    const L = (fit.length ?? fit.radius) / 2;
    return { type: 'Zylinder', origin: fit.center, normal: fit.normal, radius: fit.radius, t0: -L, t1: L, edges: [] };
  }
  if (fit.type === 'Kegel' && fit.apex && fit.halfAngle != null) {
    return { type: 'Kegel', origin: fit.apex, apex: fit.apex, normal: fit.normal, halfAngle: fit.halfAngle, radius: fit.radius, edges: [] };
  }
  if (fit.type === 'Kugel' && fit.radius) return { type: 'Kugel', origin: fit.center, normal: fit.normal, radius: fit.radius, edges: [] };
  if (fit.type === 'Torus' && fit.radius && fit.minorRadius != null) {
    return { type: 'Torus', origin: fit.center, normal: fit.normal, radius: fit.radius, minor: fit.minorRadius, edges: [] };
  }
  return null;
}

export interface SurfaceFace { id: number; geom?: CadAnalytic | null; /** Boundary or tessellation samples. Adjacent unsewn faces meet here. */ samples?: Vec3[]; normals?: Vec3[] }

function faceSamples(f: SurfaceFace | undefined): Vec3[] {
  if (!f) return [];
  if (f.samples?.length) return f.samples;
  const pts: Vec3[] = [];
  for (const L of f.geom?.loops ?? []) for (const p of L) pts.push(p);
  if (pts.length) return pts;
  for (const e of f.geom?.edges ?? []) {
    if (e.a) pts.push(e.a);
    if (e.b) pts.push(e.b);
    if (e.mid) pts.push(e.mid);
  }
  if (f.geom) pts.push(f.geom.origin);
  return pts;
}

/** True when two faces touch, including an unsewn seam whose samples do not land on the same vertex. Overlapping bounds of the same analytic surface count as one shell. */
export function facesAdjacent(a: SurfaceFace, b: SurfaceFace, tol: number): boolean {
  const pa = faceSamples(a), pb = faceSamples(b);
  if (pa.length < 1 || pb.length < 1) return false;
  const box = (p: Vec3[]) => {
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (const q of p) for (let k = 0; k < 3; k++) { if (q[k] < mn[k]) mn[k] = q[k]; if (q[k] > mx[k]) mx[k] = q[k]; }
    return { mn, mx };
  };
  const A = box(pa), B = box(pb);
  let gap = 0;
  for (let k = 0; k < 3; k++) {
    if (A.mx[k] < B.mn[k]) gap = Math.max(gap, B.mn[k] - A.mx[k]);
    else if (B.mx[k] < A.mn[k]) gap = Math.max(gap, A.mn[k] - B.mx[k]);
  }
  // A small gap is an unsewn seam (each half is tessellated on its own). A separate bore is much farther away.
  return gap <= tol;
}

/** Most samples of a 180° NURBS half lie on the clicked analytic surface, even when that half's own fit drifted by a few tenths of a millimetre. */
export function pointsOnShell(fit: FitResult, pts: Vec3[], tol = 0.45): boolean {
  if (pts.length < 6) return false;
  const step = Math.max(1, Math.floor(pts.length / 48));
  const axis = unit(fit.normal?.length === 3 ? fit.normal : [0, 0, 1]);
  const c = fit.center;
  let ok = 0, n = 0;
  for (let i = 0; i < pts.length; i += step) {
    const p = pts[i]; n++;
    const band = Math.max(tol, 0.025 * (fit.radius || 1));
    if (fit.type === 'Zylinder' && fit.radius) {
      const w = sub(p, c), ax = dot(w, axis), radial = norm(sub(w, scale(axis, ax)));
      if (Math.abs(radial - fit.radius) <= band) ok++;
    } else if (fit.type === 'Kugel' && fit.radius) {
      if (Math.abs(norm(sub(p, c)) - fit.radius) <= band) ok++;
    } else if (fit.type === 'Kegel' && fit.apex && fit.halfAngle != null) {
      const w = sub(p, fit.apex), ax = dot(w, axis);
      const radial = norm(sub(w, scale(axis, ax)));
      const expect = Math.abs(ax) * Math.tan(fit.halfAngle);
      if (ax > -band && Math.abs(radial - expect) <= Math.max(band, 0.04 * (expect || 1))) ok++;
    } else if (fit.type === 'Torus' && fit.radius && fit.minorRadius != null) {
      const w = sub(p, c), ax = dot(w, axis), radial = sub(w, scale(axis, ax));
      const tube = Math.abs(norm(radial) - fit.radius);
      if (Math.hypot(tube, Math.abs(ax)) <= Math.max(band, 0.2)) ok++;
    }
  }
  return n >= 6 && ok / n >= 0.72;
}

function take(pts: Vec3[], n = 100): Vec3[] {
  if (pts.length <= n) return pts;
  const step = Math.ceil(pts.length / n);
  const out: Vec3[] = [];
  for (let i = 0; i < pts.length; i += step) out.push(pts[i]);
  return out;
}

/** A 180° NURBS fit can tilt. The two clouds still belong together when one cylinder, cone or sphere fits both tightly. */
export function jointShell(kind: FitResult['type'], hint: FitResult, a: Vec3[], b: Vec3[]): FitResult | null {
  const pts = take(a.concat(b));
  if (pts.length < 8) return null;
  try {
    let fit: FitResult;
    const axis = unit(hint.normal?.length === 3 ? hint.normal : [0, 0, 1]);
    if (kind === 'Zylinder') fit = fitCylinder(pts, axis);
    else if (kind === 'Kugel') fit = fitSphere(pts);
    else if (kind === 'Kegel') {
      const apex = hint.apex ?? hint.center;
      const ha = hint.halfAngle ?? 0.3;
      const nrm = pts.map((p) => {
        const w = sub(p, apex), ax = dot(w, axis), radial = sub(w, scale(axis, ax));
        const ru = norm(radial) > 1e-6 ? unit(radial) : ([1, 0, 0] as Vec3);
        return unit(add(scale(ru, Math.cos(ha)), scale(axis, -Math.sin(ha))));
      });
      fit = fitCone(pts, nrm);
    } else return null;
    const scaleR = Math.max(hint.radius || fit.radius || 1, 1);
    if (!(fit.rms <= Math.max(0.25, 0.02 * scaleR))) return null;
    if ((kind === 'Zylinder' || kind === 'Kegel') && Math.abs(Math.abs(dot(unit(fit.normal), axis)) - 1) > 0.35) return null;
    return fit;
  } catch {
    return null;
  }
}

/** One face's normals mostly agree about inside versus outside. The other half may be flipped. */
function normalsCoherent(fit: FitResult, pts: Vec3[], nrm?: Vec3[]): boolean {
  if (!nrm || nrm.length < 6 || (fit.type !== 'Zylinder' && fit.type !== 'Kegel')) return true;
  const axis = unit(fit.normal);
  const origin = fit.type === 'Kegel' && fit.apex ? fit.apex : fit.center;
  let pos = 0, neg = 0;
  const step = Math.max(1, Math.floor(Math.min(pts.length, nrm.length) / 24));
  for (let i = 0; i < pts.length && i < nrm.length; i += step) {
    const radial = sub(pts[i], origin);
    const r = sub(radial, scale(axis, dot(radial, axis)));
    if (norm(r) < 1e-6) continue;
    const s = dot(nrm[i], r);
    if (s > 0.15) pos++;
    else if (s < -0.15) neg++;
  }
  const n = pos + neg;
  return n < 4 || Math.max(pos, neg) / n >= 0.7;
}

function aabbOf(pts: Vec3[]) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (const p of pts) {
    if (p[0] < x0) x0 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[2] < z0) z0 = p[2];
    if (p[0] > x1) x1 = p[0]; if (p[1] > y1) y1 = p[1]; if (p[2] > z1) z1 = p[2];
  }
  return { x0, y0, z0, x1, y1, z1 };
}

type Box3D = { x0: number; y0: number; z0: number; x1: number; y1: number; z1: number };
type SurfaceMeta = { f: SurfaceFace; samples: Vec3[]; box: Box3D };
const surfaceMetaCache = new WeakMap<SurfaceFace[], { len: number; meta: SurfaceMeta[]; byId: Map<number, SurfaceMeta> }>();

function boxesAdjacent(A: Box3D, B: Box3D, tol: number): boolean {
  let gap = 0;
  if (A.x1 < B.x0) gap = Math.max(gap, B.x0 - A.x1);
  else if (B.x1 < A.x0) gap = Math.max(gap, A.x0 - B.x1);
  if (A.y1 < B.y0) gap = Math.max(gap, B.y0 - A.y1);
  else if (B.y1 < A.y0) gap = Math.max(gap, A.y0 - B.y1);
  if (A.z1 < B.z0) gap = Math.max(gap, B.z0 - A.z1);
  else if (B.z1 < A.z0) gap = Math.max(gap, A.z0 - B.z1);
  return gap <= tol;
}

function getSurfaceMeta(faces: SurfaceFace[]): { meta: SurfaceMeta[]; byId: Map<number, SurfaceMeta> } {
  const cached = surfaceMetaCache.get(faces);
  if (cached && cached.len === faces.length) return cached;
  const meta: SurfaceMeta[] = new Array(faces.length);
  const byId = new Map<number, SurfaceMeta>();
  for (let i = 0; i < faces.length; i++) {
    const f = faces[i];
    const samples = faceSamples(f);
    const m: SurfaceMeta = { f, samples, box: aabbOf(samples) };
    meta[i] = m;
    byId.set(f.id, m);
  }
  surfaceMetaCache.set(faces, { len: faces.length, meta, byId });
  return { meta, byId };
}

const surfaceGridCache = new WeakMap<SurfaceFace[], Map<number, { bins: Map<number, number[]>; big: number[] }>>();

/**
 * Faces of one cylinder, cone, sphere or torus. A click includes every adjacent face of that surface, sewn or not.
 * `budgetMs` stops the search and returns the faces already accepted, so a part with thousands of faces cannot hang the click.
 */
export function sameSurfaceIds(faces: SurfaceFace[], seed: number, fit: FitResult, half = false, budgetMs = 200): number[] {
  const ids = [seed];
  if (half) return ids;
  if (fit.type !== 'Zylinder' && fit.type !== 'Kegel' && fit.type !== 'Kugel' && fit.type !== 'Torus') return ids;
  const tol = Math.max(4, 0.15 * (fit.radius || 8));
  // Quantise cell size so repeated clicks on similar radii reuse the spatial grid.
  const cell = Math.max(Math.round(tol * 2), 1);
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const { meta, byId } = getSurfaceMeta(faces);
  const pack = (ix: number, iy: number, iz: number) => (ix * 73856093 ^ iy * 19349663 ^ iz * 83492791) | 0;
  const cover = (box: Box3D, pad: number, visit: (k: number) => void) => {
    const x0 = Math.floor((box.x0 - pad) / cell), x1 = Math.floor((box.x1 + pad) / cell);
    const y0 = Math.floor((box.y0 - pad) / cell), y1 = Math.floor((box.y1 + pad) / cell);
    const z0 = Math.floor((box.z0 - pad) / cell), z1 = Math.floor((box.z1 + pad) / cell);
    let n = 0;
    for (let ix = x0; ix <= x1 && n < 64; ix++) for (let iy = y0; iy <= y1 && n < 64; iy++) for (let iz = z0; iz <= z1 && n < 64; iz++) { visit(pack(ix, iy, iz)); n++; }
  };
  let byCell = surfaceGridCache.get(faces);
  if (!byCell) { byCell = new Map(); surfaceGridCache.set(faces, byCell); }
  let grid = byCell.get(cell);
  if (!grid) {
    const bins = new Map<number, number[]>();
    const big: number[] = [];
    for (let i = 0; i < meta.length; i++) {
      const m = meta[i];
      if (!m.samples.length) continue;
      const nx = Math.floor(m.box.x1 / cell) - Math.floor(m.box.x0 / cell) + 1;
      const ny = Math.floor(m.box.y1 / cell) - Math.floor(m.box.y0 / cell) + 1;
      const nz = Math.floor(m.box.z1 / cell) - Math.floor(m.box.z0 / cell) + 1;
      if (nx * ny * nz > 64) { big.push(i); continue; }
      cover(m.box, 0, (k) => { const a = bins.get(k); if (a) a.push(i); else bins.set(k, [i]); });
    }
    grid = { bins, big };
    if (byCell.size > 6) byCell.clear();
    byCell.set(cell, grid);
  }
  const { bins, big } = grid;
  const used = new Set<number>([seed]);
  const q = [seed];
  let hint = fit;
  while (q.length) {
    if ((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0 > budgetMs) break;
    const id = q.pop()!;
    const a = byId.get(id);
    if (!a || !a.samples.length) continue;
    const cand = new Set<number>(big);
    cover(a.box, tol, (k) => { const hit = bins.get(k); if (hit) for (let h = 0; h < hit.length; h++) cand.add(hit[h]); });
    for (const i of cand) {
      const m = meta[i];
      const f = m.f;
      if (used.has(f.id) || !m.samples.length) continue;
      if (!boxesAdjacent(a.box, m.box, tol)) continue;
      const otherR = f.geom && 'radius' in f.geom ? f.geom.radius : undefined;
      if (hint.radius && otherR && Math.abs(hint.radius - otherR) > Math.max(0.5, 0.12 * hint.radius)) continue;
      const samples = m.samples;
      const named = !!(f.geom && canJoin(hint, f.geom, tol));
      const cloud = pointsOnShell(hint, samples, 0.5);
      if (!named && !cloud) {
        const joint = jointShell(hint.type, hint, a.samples, samples);
        if (!joint || !normalsCoherent(joint, samples, f.normals) || !normalsCoherent(joint, a.samples, a.f.normals)) continue;
        hint = { ...hint, normal: joint.normal, center: joint.center, radius: joint.radius, apex: joint.apex, halfAngle: joint.halfAngle };
      }
      used.add(f.id); ids.push(f.id); q.push(f.id);
    }
  }
  return ids;
}

export function canJoin(fit: FitResult, face: CadAnalytic, tol = 0.6): boolean {
  if (fit.type === 'Ebene' && face.type === 'Ebene') {
    const n = unit(fit.normal), m = unit(face.normal);
    if (Math.abs(Math.abs(dot(n, m)) - 1) > 0.02) return false;
    return Math.abs(dot(sub(face.origin, fit.center), n)) <= Math.max(tol, 0.5);
  }
  if (fit.type === 'Zylinder' && face.type === 'Zylinder' && fit.radius && face.radius) {
    if (Math.abs(fit.radius - face.radius) > Math.max(1.5, 0.06 * fit.radius, tol)) return false;
    const n = unit(fit.normal), m = unit(face.normal);
    // A flipped axis (dot < 0) is the same cylinder.
    if (Math.abs(Math.abs(dot(n, m)) - 1) > 0.12) return false;
    const w = sub(face.origin, fit.center), ax = dot(w, n);
    return norm(sub(w, scale(n, ax))) <= Math.max(2, 0.08 * fit.radius, tol);
  }
  if (fit.type === 'Kegel' && face.type === 'Kegel' && fit.apex && face.apex && fit.halfAngle != null && face.halfAngle != null) {
    if (Math.abs(fit.halfAngle - face.halfAngle) > 0.08) return false;
    if (norm(sub(fit.apex, face.apex)) > Math.max(2, tol)) return false;
    return Math.abs(Math.abs(dot(unit(fit.normal), unit(face.normal))) - 1) < 0.12;
  }
  if (fit.type === 'Kugel' && face.type === 'Kugel' && fit.radius && face.radius) {
    if (Math.abs(fit.radius - face.radius) > Math.max(tol, 0.015 * fit.radius)) return false;
    return norm(sub(fit.center, face.origin)) <= Math.max(tol, 0.04 * fit.radius);
  }
  if (fit.type === 'Torus' && face.type === 'Torus' && fit.radius && face.radius && fit.minorRadius != null && face.minor != null) {
    if (Math.abs(fit.radius - face.radius) > Math.max(tol, 0.02 * fit.radius)) return false;
    if (Math.abs(fit.minorRadius - face.minor) > Math.max(tol, 0.02 * fit.minorRadius)) return false;
    return norm(sub(fit.center, face.origin)) <= Math.max(tol, 0.5);
  }
  return false;
}

export function joinLoops(a: Vec3[][] | undefined, b: Vec3[][] | undefined): Vec3[][] {
  return [...(a ?? []), ...(b ?? [])].filter((L) => L.length >= 3);
}

function rangeAlong(origin: Vec3, axis: Vec3, loops: Vec3[][]): [number, number] | null {
  const n = unit(axis);
  let t0 = Infinity, t1 = -Infinity, k = 0;
  for (const L of loops) for (const p of L) {
    const t = dot(sub(p, origin), n);
    if (t < t0) t0 = t;
    if (t > t1) t1 = t;
    k++;
  }
  return k >= 2 && t1 > t0 ? [t0, t1] : null;
}

/** Fit after another face of the same surface is added. Length and centre follow the union of the wires. */
export function joinedFit(base: FitResult, face: CadAnalytic, loops: Vec3[][]): FitResult {
  const fit: FitResult = { ...base };
  if (fit.type === 'Ebene') {
    const n = unit(fit.normal);
    let c: Vec3 = [0, 0, 0]; let k = 0;
    const src = loops[0] ?? [];
    for (const p of src) { c = add(c, p); k++; }
    if (k) {
      c = scale(c, 1 / k);
      fit.center = sub(c, scale(n, dot(sub(c, base.center), n)));
    }
    return fit;
  }
  if (fit.type === 'Zylinder') {
    const n = unit(fit.normal);
    const span = rangeAlong(base.center, n, loops);
    if (!span) return fit;
    const mid = (span[0] + span[1]) / 2;
    fit.center = add(base.center, scale(n, mid));
    fit.length = Math.max(span[1] - span[0], 1e-3);
    if (interiorIslands(fit, loops) === 0 && wallClosed(fit, loops)) fit.closedSolid = true;
    return fit;
  }
  if (fit.type === 'Kegel' && fit.apex && fit.halfAngle != null) {
    const n = unit(fit.normal);
    const span = rangeAlong(fit.apex, n, loops);
    if (!span) return fit;
    const mid = (span[0] + span[1]) / 2;
    fit.center = add(fit.apex, scale(n, mid));
    fit.length = Math.max(Math.abs(span[1] - span[0]), 1e-3);
    fit.radius = Math.abs(mid * Math.tan(fit.halfAngle));
    fit.diameter = 2 * (fit.radius ?? 0);
    if (interiorIslands(fit, loops) === 0 && wallClosed(fit, loops)) fit.closedSolid = true;
    return fit;
  }
  if (face.type === 'Kugel' && face.radius) {
    fit.radius = face.radius; fit.diameter = 2 * face.radius; fit.center = face.origin;
    if (dot(unit(base.normal), unit(face.normal)) < 0.35) fit.closedSolid = true;
  }
  return fit;
}

/** Largest empty angle around the axis, in degrees. */
export function angularGapDeg(fit: FitResult, loops: Vec3[][], bins = 72): number {
  const n = unit(fit.normal), c = fit.center, [u, v] = basis(n);
  const occ = new Uint8Array(bins);
  let hit = 0;
  for (const L of loops) for (const p of L) {
    const radial = sub(sub(p, c), scale(n, dot(sub(p, c), n)));
    if (norm(radial) < 1e-4) continue;
    const a = Math.atan2(dot(radial, v), dot(radial, u));
    occ[Math.min(bins - 1, Math.floor(((a + Math.PI) / (2 * Math.PI)) * bins))] = 1;
    hit++;
  }
  if (hit < 4) return 360;
  let best = 0, run = 0;
  for (let i = 0; i < bins * 2; i++) {
    if (!occ[i % bins]) { run++; if (run > best && run <= bins) best = run; }
    else run = 0;
  }
  return (best / bins) * 360;
}

/** The wires together go around the axis (a second half closed the shell). */
export function wallClosed(fit: FitResult, loops: Vec3[][], gapDeg = 25): boolean {
  if (fit.type !== 'Zylinder' && fit.type !== 'Kegel') return false;
  return angularGapDeg(fit, loops) <= gapDeg;
}

/** Loop samples sit in every octant around the centre — both hemispheres are present. */
export function sphereCovered(fit: FitResult, loops: Vec3[][]): boolean {
  if (fit.type !== 'Kugel') return false;
  const oct = new Set<number>();
  for (const L of loops) for (const p of L) {
    const d = sub(p, fit.center);
    if (norm(d) < 1e-6) continue;
    oct.add((d[0] >= 0 ? 1 : 0) | (d[1] >= 0 ? 2 : 0) | (d[2] >= 0 ? 4 : 0));
  }
  return oct.size >= 7;
}

function fullTurn(fit: FitResult) {
  const nBin = 48;
  const pos: number[] = [], idx: number[] = [];
  const axis = unit(fit.normal), [u, v] = basis(axis);
  const L = Math.max(fit.length ?? fit.radius ?? 1, 1e-3) / 2;
  for (const t of [-L, 0, L]) for (let i = 0; i < nBin; i++) {
    const a = (i / nBin) * Math.PI * 2;
    const R = fit.type === 'Kegel' ? Math.max(0, (fit.radius ?? 0) + t * Math.tan(fit.halfAngle ?? 0)) : (fit.radius ?? 1);
    const p = add(fit.center, add(scale(axis, t), add(scale(u, R * Math.cos(a)), scale(v, R * Math.sin(a)))));
    idx.push(pos.length / 3);
    pos.push(...p);
  }
  return analyticShell(fit, new Float32Array(pos), Uint32Array.from(idx));
}

/**
 * What a nominal surface draws. A closed cylinder or cone (the second half was added,
 * and there is no island) is the full analytic wall. A half stays the wire trim.
 * A sphere that the wires surround is the whole sphere. Everything else is the wire patch,
 * including a plane that spans several regions and keeps its islands.
 */
export function nominalSurface(fit: FitResult, loops: Vec3[][], trim?: SurfTrim): { tri: Float32Array; edges: Float32Array } | null {
  if (!loops.length) return null;
  // Trimmed follows the face. A parameter loop is that face, including a partial wall,
  // even when a joined flag would otherwise draw the whole solid.
  if (trim?.uv?.some((L) => L?.some((q) => Number.isFinite(q[0])))) return facePatch(fit, loops, 24, trim);
  const holes = interiorIslands(fit, loops);
  // No pcurve: two halves that really close the solid are the full analytic wall.
  if ((fit.closedSolid || wallClosed(fit, loops)) && holes === 0 && (fit.type === 'Zylinder' || fit.type === 'Kegel')) {
    const s = fullTurn(fit);
    return { tri: s.tri, edges: s.edges };
  }
  if ((fit.closedSolid || sphereCovered(fit, loops)) && holes === 0 && fit.type === 'Kugel' && fit.radius) return analyticSphere(fit);
  return facePatch(fit, loops);
}
