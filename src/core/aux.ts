// Hilfsebene (Projektionsebene) für 2D-Merkmale Kreis und Langloch.
// Vorgehen wie in gängiger Messsoftware: Ebene aus der angrenzenden Planfläche, Wandpunkte (z. B. Bohrungswand)
// senkrecht in diese Ebene projizieren, Kreis bzw. Stadion-Kontur in der Ebene fitten; Mittelpunkt liegt in der Ebene,
// Orientierung = Ebenennormale.
import { FitResult, autoFit, axisFromNormals, fitCircle3D, fitLine, fitPlane, fitSlot, fitType, signedDistance } from './fit';
import { Vec3, cross, dot, norm, scale, sub, unit } from './linalg';
import { MeshData } from './mesh';
import { GrowOptions, MeshTopology, gather } from './region';

import { chooseBandSide, contourOffset, inZone, type BandChoice, type BandSide } from './auxzone';
const projOnPlane = (pl: FitResult, q: Vec3): Vec3 => sub(q, scale(pl.normal, dot(sub(q, pl.center), pl.normal)));

/** A real circle spans about its own radius. A line fitted as a circle has a radius many times the point spread. */
function plausibleCurve(fit: FitResult, pts: Vec3[], plane: FitResult): boolean {
  const q = pts.map((p) => projOnPlane(plane, p));
  const c: Vec3 = [0, 0, 0];
  for (const p of q) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
  c[0] /= q.length; c[1] /= q.length; c[2] /= q.length;
  let ext = 0;
  for (const p of q) ext = Math.max(ext, Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]));
  const R = fit.radius ?? (fit.width ?? 0) / 2;
  if (!(R > 0.05) || !(ext > 0)) return false;
  if (R > Math.max(2.2 * ext, 2)) return false;
  if (fit.rms > Math.max(0.25, 0.12 * R)) return false;
  return true;
}

/** Triangles of the bore or slot wall that contains this face. A click on the floor steps onto the wall.
 *  Faces parallel to the auxiliary plane (top, floor, chamfer) stop the walk, so the outer silhouette is not pulled in. */
function wallComponent(mesh: MeshData, topo: MeshTopology, seedTri: number, axis: Vec3, seedPoint: Vec3, span?: { lo: number; hi: number }): Uint32Array {
  const fn = mesh.faceNormals; if (!fn) return new Uint32Array(0);
  const vertical = (t: number) => Math.abs(fn[3 * t] * axis[0] + fn[3 * t + 1] * axis[1] + fn[3 * t + 2] * axis[2]) < 0.45;
  const along = (t: number) => { const c = cenTri(mesh, t); return c[0] * axis[0] + c[1] * axis[1] + c[2] * axis[2]; };
  const near = (t: number) => {
    const c = cenTri(mesh, t);
    const h = c[0] * axis[0] + c[1] * axis[1] + c[2] * axis[2];
    const dx = c[0] - seedPoint[0] - axis[0] * (h - (seedPoint[0] * axis[0] + seedPoint[1] * axis[1] + seedPoint[2] * axis[2]));
    const dy = c[1] - seedPoint[1] - axis[1] * (h - (seedPoint[0] * axis[0] + seedPoint[1] * axis[1] + seedPoint[2] * axis[2]));
    const dz = c[2] - seedPoint[2] - axis[2] * (h - (seedPoint[0] * axis[0] + seedPoint[1] * axis[1] + seedPoint[2] * axis[2]));
    return Math.hypot(dx, dy, dz) < 80;
  };
  let start = seedTri;
  if (!vertical(start)) {
    let n: number | undefined;
    for (const u of topo.neighbors(seedTri)) if (vertical(u) && near(u)) { n = u; break; }
    if (n == null) return new Uint32Array(0);
    start = n;
  }
  const nt = mesh.indices.length / 3;
  const seen = new Uint8Array(nt);
  const out: number[] = [];
  const q = [start]; seen[start] = 1;
  const seedH = seedPoint[0] * axis[0] + seedPoint[1] * axis[1] + seedPoint[2] * axis[2];
  while (q.length && out.length < 8000) {
    const t = q.pop()!;
    out.push(t);
    for (const u of topo.neighbors(t)) {
      if (seen[u] || !vertical(u) || !near(u)) continue;
      if (span) { const h = along(u); if (h < span.lo || h > span.hi) continue; }
      else if (Math.abs(along(u) - seedH) > 16) continue;
      seen[u] = 1; q.push(u);
    }
  }
  return Uint32Array.from(out);
}

/** Wall points of a bore or slot, fitted in a plane that is already chosen.
 *  The plane's position and normal are kept. Floor points (parallel to the plane) are not the wall. */
/** Circle in the plate the bore opens through. A click on the bore floor (the small disk) uses the larger
 *  face above it. A click on a pad that stands above that face keeps the pad. */
export function circleOnOpening(mesh: MeshData, topo: MeshTopology, seedTri: number, seedPoint: Vec3): AuxResult | null {
  const fn = mesh.faceNormals, fa = mesh.faceAreas;
  if (!fn || !fa) return null;
  const axis0: Vec3 = [fn[3 * seedTri], fn[3 * seedTri + 1], fn[3 * seedTri + 2]];
  const axis: Vec3 = Math.abs(axis0[2]) > 0.7 ? axis0 : [0, 0, axis0[2] < 0 ? -1 : 1];
  const wall = wallComponent(mesh, topo, seedTri, axis, seedPoint);
  if (wall.length < 8) return null;
  const nt = mesh.indices.length / 3;
  const seen = new Uint8Array(nt);
  for (const t of wall) seen[t] = 2;
  const caps: { tris: number[]; area: number; n: Vec3 }[] = [];
  const horiz = (t: number, n: Vec3) => Math.abs(fn[3 * t] * n[0] + fn[3 * t + 1] * n[1] + fn[3 * t + 2] * n[2]) > 0.92;
  const q: { t: number; d: number }[] = [];
  for (const t of wall) for (const u of topo.neighbors(t)) if (!seen[u]) { seen[u] = 1; q.push({ t: u, d: 1 }); }
  while (q.length) {
    const { t: u, d } = q.shift()!;
    const nz = Math.abs(fn[3 * u + 2]);
    if (nz > 0.9) {
      const n: Vec3 = [fn[3 * u], fn[3 * u + 1], fn[3 * u + 2]];
      const comp = [u]; let area = fa[u];
      for (let i = 0; i < comp.length && comp.length < 40000; i++) {
        for (const w of topo.neighbors(comp[i])) {
          if (seen[w] || !horiz(w, n)) continue;
          seen[w] = 1; comp.push(w); area += fa[w];
        }
      }
      if (comp.length >= 8) caps.push({ tris: comp, area, n });
      continue;
    }
    if (d >= 40) continue;
    for (const w of topo.neighbors(u)) if (!seen[w]) { seen[w] = 1; q.push({ t: w, d: d + 1 }); }
  }
  if (!caps.length) return null;
  const zOf = (c: { tris: number[] }) => cenTri(mesh, c.tris[Math.floor(c.tris.length / 2)])[2];
  const up = caps.filter((c) => c.n[2] > 0.75);
  if (up.length) caps.splice(0, caps.length, ...up);
  caps.sort((a, b) => b.area - a.area);
  const flat = caps.filter((c) => c.n[2] > 0.96 && c.tris.length >= 30);
  const pool = flat.length ? flat : caps;
  pool.sort((a, b) => Math.abs(zOf(a) - seedPoint[2]) - Math.abs(zOf(b) - seedPoint[2]) || b.area - a.area);
  for (const use of pool) {
    const plane = planeOf(mesh, topo, use.tris, use.n);
    if (!plane || plane.normal[2] < 0.9) continue;
    const hit = circleInPlane(mesh, topo, seedTri, seedPoint, plane, { maxAngleDeg: 20, radius: 0 });
    if (hit) return hit;
  }
  return null;
}

function cenTri(mesh: MeshData, t: number): Vec3 {
  const P = mesh.positions, F = mesh.indices;
  const a = 3 * F[3 * t], b = 3 * F[3 * t + 1], c = 3 * F[3 * t + 2];
  return [(P[a] + P[b] + P[c]) / 3, (P[a + 1] + P[b + 1] + P[c + 1]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3];
}

function planeOf(mesh: MeshData, topo: MeshTopology, tris: number[], nHint: Vec3): FitResult | null {
  const v = topo.regionVertices(Uint32Array.from(tris));
  const use = v.interior.length >= 20 ? v.interior : v.all;
  if (use.length < 8) return null;
  const P = mesh.positions;
  const step = Math.max(1, Math.floor(use.length / 4000));
  const pts: Vec3[] = [];
  for (let i = 0; i < use.length; i += step) { const k = use[i]; pts.push([P[3 * k], P[3 * k + 1], P[3 * k + 2]]); }
  let plane = fitType('Ebene', pts, pts.map(() => nHint));
  if (dot(plane.normal, nHint) < 0) plane = { ...plane, normal: scale(plane.normal, -1) };
  delete plane.residuals;
  return plane;
}

export function circleInPlane(mesh: MeshData, topo: MeshTopology, wallTri: number, wallPoint: Vec3, plane: FitResult, _o: GrowOptions): AuxResult | null {
  const seedH = wallPoint[0] * plane.normal[0] + wallPoint[1] * plane.normal[1] + wallPoint[2] * plane.normal[2];
  const planeH = plane.center[0] * plane.normal[0] + plane.center[1] * plane.normal[1] + plane.center[2] * plane.normal[2];
  const gt = wallComponent(mesh, topo, wallTri, plane.normal, wallPoint, { lo: Math.min(seedH, planeH) - 4, hi: Math.max(seedH, planeH) + 1.5 });
  if (gt.length < 8) return null;
  const idx = topo.regionVertices(gt).all;
  const P = mesh.positions, nn = mesh.vertexNormals;
  const wall: number[] = [];
  for (const i of idx) {
    if (nn) {
      const d = Math.abs(nn[3 * i] * plane.normal[0] + nn[3 * i + 1] * plane.normal[1] + nn[3 * i + 2] * plane.normal[2]);
      if (d > 0.55) continue;
    }
    wall.push(i);
  }
  if (wall.length < 12) return null;
  const pts = wall.map((i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]] as Vec3);
  let fit = fitInPlane('Kreis', pts, plane, false);
  try {
    const slot = fitInPlane('Langloch', pts, plane, false);
    if (slot.rms < 0.6 * fit.rms && (slot.length ?? 0) - (slot.width ?? 0) > 0.2 * (slot.width ?? 1)) fit = slot;
  } catch { /* a circle is enough */ }
  if (!plausibleCurve(fit, pts, plane)) return null;
  delete fit.residuals; fit.n = wall.length; fit.outliers = 0;
  return { fit, plane, wallIdx: Uint32Array.from(wall), planeIdx: new Uint32Array(0) };
}

/** Kreis/Langloch in einer gegebenen Ebene fitten (robust, 3σ-Ausreißer iterativ). */
/** robust = drop > 3σ outliers iteratively (selection intelligence); raw (robust = false) = every point counts (Create, 0.30) */
export function fitInPlane(type: 'Kreis' | 'Langloch', p: Vec3[], plane: FitResult, robust = true): FitResult {
  const n = plane.normal;
  const run = (pp: Vec3[]): FitResult => {
    const f = type === 'Kreis' ? fitCircle3D(pp, n) : fitSlot(pp, n);
    return { ...f, center: projOnPlane(plane, f.center), normal: n };
  };
  let r = run(p), P = p;
  for (let it = 0; robust && it < 3; it++) {
    const res = r.residuals!, abs = Array.from(res, Math.abs).sort((a, b) => a - b);
    const thr = Math.max(3 * 1.4826 * abs[abs.length >> 1], 1e-9);
    const keep = P.filter((_, i) => Math.abs(res[i]) <= thr);
    if (keep.length === P.length || keep.length < 10) break;
    P = keep; r = run(P);
  }
  r.outliers = p.length - P.length;
  return r;
}

/** Fit a curve on a plane the user already created. Wall points are projected into that plane, so the result's height is the plane's. */
export function fitOnAssignedPlane(type: 'Kreis' | 'Langloch' | 'Linie' | 'Zylinder', pts: Vec3[], plane: FitResult): FitResult {
  if (type === 'Linie') {
    const f = fitLine(pts.map((p) => projOnPlane(plane, p)), plane);
    f.n = pts.length;
    return f;
  }
  const fit = fitInPlane(type === 'Langloch' ? 'Langloch' : 'Kreis', pts, plane, false);
  fit.n = pts.length;
  if (type !== 'Zylinder') return fit;
  const n = unit(plane.normal);
  let lo = Infinity, hi = -Infinity;
  for (const p of pts) {
    const t = dot(sub(p, plane.center), n);
    if (t < lo) lo = t;
    if (t > hi) hi = t;
  }
  return { ...fit, type: 'Zylinder', normal: n, length: Math.max(hi - lo, 0.01), diameter: (fit.radius ?? 0) * 2 };
}

/** Local aux plane: a band `gap` mm from the contour, `width` mm wide, on the side that has the face. */
export interface AuxRing { gap: number; width: number; side?: BandChoice }
export interface AuxResult {
  fit: FitResult;              // Kreis/Langloch in der Hilfsebene
  plane: FitResult;            // Hilfsebene
  wallIdx: Uint32Array;        // Knoten der Wand (Merkmalspunkte)
  planeIdx: Uint32Array;       // Knoten der Hilfsebene (leer bei vorhandener Ebene)
  /** Which side of the contour the band used. */
  bandSide?: BandSide;
}

interface Region { tris: Uint32Array; verts: Uint32Array; p: Vec3[]; n: Vec3[] }

/** Planar, wenn die Ausgleichsebene die Punkte eng beschreibt (RMS klein im Verhältnis zur Ausdehnung). */
const _env: any = Object.assign(((globalThis as any).__mwEnv ??= {}), (globalThis as any).process?.env); // Browser: Debug-Schalter über Worker-Op 'env'
const WALL_GAP = +(_env.WALL_GAP ?? 3), WALL_RB = +(_env.WALL_RB ?? 80);
export const AXIS_TRACK = (_env.AXIS_TRACK ?? '1') !== '0';
export const CONTOUR = (_env.CONTOUR ?? '1') !== '0'; const WALL_DEG = +(_env.WALL_DEG ?? 15);
let H = 0; // mittlere Kantenlänge des Netzes (Rausch-/Auflösungsmaßstab)
function isPlanar(r: Region): { ok: boolean; normal: Vec3 } {
  let x = 0, y = 0, z = 0; for (const q of r.n) { x += q[0]; y += q[1]; z += q[2]; }
  const l = Math.hypot(x, y, z) || 1; const m: Vec3 = [x / l, y / l, z / l];
  if (r.p.length < 3) return { ok: false, normal: m };
  const f = fitPlane(r.p);
  let ext = 0; for (const q of r.p) ext = Math.max(ext, Math.hypot(q[0] - f.center[0], q[1] - f.center[1], q[2] - f.center[2]));
  const nn = dot(f.normal, m) < 0 ? scale(f.normal, -1) : f.normal;
  return { ok: f.rms < Math.max(0.03, 0.002 * ext, 0.12 * H) && l / r.n.length > 0.9, normal: nn };
}

/** Smart Detect: the pick circle covers both a wall and a face when two normal clusters inside it are each ≥ 10 % of the area and meet at ≥ ~60°. */
export function pickCoversEdge(mesh: MeshData, topo: MeshTopology, seedTri: number, seedPoint: Vec3, o: GrowOptions, diag: number): boolean {
  const T = o.seedR && o.seedR > 0 ? Math.max(o.seedR, 0.05) : Math.min(3, Math.max(0.5, 0.015 * diag));
  const tris = topo.growRegion(seedTri, seedPoint, { maxAngleDeg: 179, radius: T, legacy: true, noCurv: true });
  const fn = mesh.faceNormals; if (!fn || tris.length < 4) return false;
  const fa = mesh.faceAreas; const cl: { n: Vec3; a: number }[] = []; let tot = 0;
  for (const t of tris) {
    const n: Vec3 = [fn[3 * t], fn[3 * t + 1], fn[3 * t + 2]], a = fa?.[t] ?? 1; tot += a;
    let c = cl.find((k) => Math.abs(dot(k.n, n)) > 0.965); if (!c) cl.push((c = { n, a: 0 })); c.a += a;
  }
  for (let i = 0; i < cl.length; i++) if (cl[i].a >= 0.1 * tot)
    for (let j = i + 1; j < cl.length; j++) if (cl[j].a >= 0.1 * tot && Math.abs(dot(cl[i].n, cl[j].n)) < 0.5) return true;
  return false;
}

/** Aux plane on the clicked end of a wall. If the plane already found sits at the far end, take the planar face that
 *  touches that end (walk across a chamfer). The nearest face wins; size only breaks a tie. A larger face a few
 *  millimetres past the rim (the base under a pad) must not replace the face the wall actually meets. */
function planeOnClickedSide(mesh: MeshData, topo: MeshTopology, wall: Region, planeReg: Region, plane: FitResult, seedPoint: Vec3, _o: GrowOptions): Region | undefined {
  const axN = axisFromNormals(wall.n);
  let axis = axN.ratio < 0.05 ? axN.axis : plane.normal;
  if (dot(axis, plane.normal) < 0) axis = scale(axis, -1);
  let tMin = Infinity, tMax = -Infinity;
  for (const q of wall.p) { const t = dot(q, axis); if (t < tMin) tMin = t; if (t > tMax) tMax = t; }
  const span = tMax - tMin; if (!(span > 0.5)) { if (_env.AUXSIDE) console.log('SIDE short', { span, ratio: +axN.ratio.toFixed(3) }); return undefined; }
  const tClick = dot(seedPoint, axis);
  const near = Math.abs(tClick - tMin) <= Math.abs(tClick - tMax) ? tMin : tMax;
  const far = near === tMin ? tMax : tMin;
  let pc = 0; for (const q of planeReg.p) pc += dot(q, axis); pc /= Math.max(1, planeReg.p.length);
  if (Math.abs(pc - near) <= Math.abs(pc - far) + Math.max(0.5, 0.15 * span)) { if (_env.AUXSIDE) console.log('SIDE keep', { near, far, pc, span }); return undefined; }
  const P = mesh.positions, F = mesh.indices, fn = mesh.faceNormals!, nt = F.length / 3;
  const cen = (t: number): Vec3 => { const a = 3 * F[3 * t], b = 3 * F[3 * t + 1], c = 3 * F[3 * t + 2]; return [(P[a] + P[b] + P[c]) / 3, (P[a + 1] + P[b + 1] + P[c + 1]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3]; };
  const align = (t: number) => Math.abs(fn![3 * t] * plane.normal[0] + fn![3 * t + 1] * plane.normal[1] + fn![3 * t + 2] * plane.normal[2]);
  const axOf = (t: number) => { const c = cen(t); return c[0] * axis[0] + c[1] * axis[1] + c[2] * axis[2]; };
  // Parallel to the face already found, in a band at the clicked end, and close to that rim (not the base plate
  // several millimetres past a pad). One scan — no region grow from the wall click.
  const rim: Vec3[] = [];
  for (const q of wall.p) if (Math.abs(dot(q, axis) - near) <= 2) rim.push(q);
  if (rim.length < 3) return undefined;
  const lateral = (c: Vec3) => {
    let best = Infinity;
    const step = Math.max(1, Math.floor(rim.length / 80));
    for (let i = 0; i < rim.length; i += step) {
      const e = rim[i], w0 = c[0] - e[0], w1 = c[1] - e[1], w2 = c[2] - e[2];
      const t = w0 * axis[0] + w1 * axis[1] + w2 * axis[2];
      const r = Math.hypot(w0 - t * axis[0], w1 - t * axis[1], w2 - t * axis[2]);
      if (r < best) best = r;
    }
    return best;
  };
  const cand: { t: number; lat: number }[] = [];
  for (let t = 0; t < nt; t++) {
    if (topo.sliver[t] || align(t) < 0.95) continue;
    const c = cen(t), tc = c[0] * axis[0] + c[1] * axis[1] + c[2] * axis[2];
    if (Math.abs(tc - near) > 3) continue;
    const lat = lateral(c); if (lat > 8) continue;
    cand.push({ t, lat });
  }
  cand.sort((a, b) => a.lat - b.lat);
  if (!cand.length) { if (_env.AUXSIDE) console.log('SIDE noface', { near: +near.toFixed(2), far: +far.toFixed(2), click: +tClick.toFixed(2), rim: rim.length }); return undefined; }
  let best: Region | undefined, bestDist = Infinity, grows = 0; const claimed = new Uint8Array(nt);
  for (const { t: u } of cand) {
    if (best && bestDist < 1.2 && best.verts.length > 40) break;
    if (claimed[u] || align(u) < 0.95) continue;
    grows++;
    const n0x = fn![3 * u], n0y = fn![3 * u + 1], n0z = fn![3 * u + 2];
    const comp = [u]; claimed[u] = 1;
    for (let i = 0; i < comp.length && comp.length < 20000; i++) {
      for (const w of topo.neighbors(comp[i])) {
        if (claimed[w] || topo.sliver[w]) continue;
        const d = Math.abs(fn![3 * w] * n0x + fn![3 * w + 1] * n0y + fn![3 * w + 2] * n0z);
        if (d < 0.985 || align(w) < 0.95) continue;
        claimed[w] = 1; comp.push(w);
      }
    }
    if (comp.length < 8) continue;
    const gt = Uint32Array.from(comp);
    const v = topo.regionVertices(gt), verts = v.interior.length >= 20 ? v.interior : v.all;
    if (verts.length < 20) continue;
    const gth = gather(mesh, verts, 8000), reg: Region = { tris: gt, verts, p: gth.p, n: gth.n };
    const q = isPlanar(reg);
    if (!q.ok || Math.abs(dot(q.normal, plane.normal)) < 0.95) continue;
    let mean = 0; for (const t of comp) mean += axOf(t); mean /= comp.length;
    const dist = Math.abs(mean - near);
    if (!best || dist < bestDist - 0.5 || (dist <= bestDist + 0.5 && reg.verts.length > best.verts.length)) { best = reg; bestDist = dist; }
  }
  if (_env.AUXSIDE) console.log('SIDE', { near: +near.toFixed(2), far: +far.toFixed(2), pc: +pc.toFixed(2), cand: cand.length, grows, best: best?.verts.length, bestDist: best ? +bestDist.toFixed(2) : undefined });
  return best;
}

export function extractWithAuxPlane(mesh: MeshData, topo: MeshTopology, seedTri: number, seedPoint: Vec3, o: GrowOptions,
  type: 'Kreis' | 'Langloch' | 'auto', givenPlane?: FitResult, maxDist = Infinity, ring?: AuxRing): AuxResult {
  const r = tryExtractWithAuxPlane(mesh, topo, seedTri, seedPoint, o, type, givenPlane, maxDist, ring);
  if (!r) throw new Error('No plane/hole transition near the click point');
  return r;
}

/** Wie extractWithAuxPlane; mit maxDist: nur wenn der Klick näher als maxDist am Übergang Ebene/Wand liegt, sonst null.
 *  type 'auto': Kreis oder Langloch anhand der Konturfits in der Ebene. */
export function tryExtractWithAuxPlane(mesh: MeshData, topo: MeshTopology, seedTri: number, seedPoint: Vec3, o: GrowOptions,
  type: 'Kreis' | 'Langloch' | 'auto', givenPlane?: FitResult, maxDist = Infinity, ring?: AuxRing): AuxResult | null {
  H = topo.localEdge(seedTri) * 0.4; const nt = mesh.indices.length / 3;
  const visited = new Uint8Array(nt);
  const mk = (tris: Uint32Array): Region => {
    for (const t of tris) visited[t] = 1;
    const v = topo.regionVertices(tris);
    const verts = v.interior.length >= 20 ? v.interior : v.all;
    const g = gather(mesh, verts, 20000);
    return { tris, verts, p: g.p, n: g.n };
  };
  // Klick auf Splitterdreieck (häufig an Kanten): auf benachbartes reguläres Dreieck mit ähnlicher Normale ausweichen
  if (topo.sliver[seedTri]) {
    const fn = mesh.faceNormals!, n0 = [fn[3 * seedTri], fn[3 * seedTri + 1], fn[3 * seedTri + 2]];
    let best = -1, bd = -2; const ring = new Set<number>([seedTri]);
    for (let k = 0; k < 3; k++) for (const t of [...ring]) for (const u of topo.neighbors(t)) ring.add(u);
    for (const u of ring) if (!topo.sliver[u]) { const d = fn[3 * u] * n0[0] + fn[3 * u + 1] * n0[1] + fn[3 * u + 2] * n0[2]; if (d > bd) { bd = d; best = u; } }
    if (best >= 0) seedTri = best;
  }
  let r1 = mk(topo.growRegion(seedTri, seedPoint, { ...o, radius: 0 }));
  const P = mesh.positions, F = mesh.indices;
  const triDist = (t: number) => { let d = Infinity; for (let k = 0; k < 3; k++) { const v = F[3 * t + k];
    d = Math.min(d, Math.hypot(P[3 * v] - seedPoint[0], P[3 * v + 1] - seedPoint[1], P[3 * v + 2] - seedPoint[2])); } return d; };
  /** Erste Nachbarregion (über die Regionsgrenze, nach Abstand zum Klickpunkt sortiert), die das Kriterium erfüllt. */
  const findAround = (r: Region, ok: (g: Region) => boolean, maxD = Infinity, go: Partial<GrowOptions> = {}): Region | undefined => {
    const cand = new Map<number, number>();
    for (const t of r.tris) for (const u of topo.neighbors(t)) if (!visited[u] && !topo.sliver[u] && !cand.has(u)) cand.set(u, triDist(u));
    const order = [...cand.entries()].sort((a, b) => a[1] - b[1]);
    let tried = 0; let budget = 0.6; let backup: Region | undefined; let work = 0; const NT = mesh.indices.length / 3;
    for (let oi = 0; oi < order.length; oi++) { const [u, du] = order[oi];
      if (du > maxD) continue; // (Liste wächst hinten nach – nicht abbrechen)
      if (visited[u]) continue;
      const big = NT > 80000;
      let gt = big
        ? topo.growFit(u, seedPoint, { ...o, radius: 0, ...go })
        : topo.growRegion(u, seedPoint, { ...o, radius: 0, legacy: true, legacyCap: budget, ...go });
      // ausgelaufen (Scan mit Verrundungen): lokales fit-geführtes Wachstum statt des Kantenwachstums
      let viaFit = big; if (!gt.length) { budget = Math.max(0.02, budget / 3); gt = big ? topo.growRegion(u, seedPoint, { ...o, radius: 0, legacy: true, legacyCap: 0.02, ...go }) : topo.growFit(u, seedPoint, { ...o, radius: 0, ...go }); viaFit = !big ? true : viaFit; }
      // 0.36: Kandidat am Rand der Ausgangsregion wächst nur wieder in dieselbe Fläche (isotropes Netz: Randband mit hoher
      // Krümmung gehört nicht zur Region) -> markieren, Budget nicht belasten
      let seenBefore = 0; for (const t of gt) if (visited[t]) seenBefore++;
      if (gt.length && seenBefore > 0.8 * gt.length) { const fresh: number[] = [u]; for (const t of gt) if (!visited[t]) { visited[t] = 1; fresh.push(t); } visited[u] = 1;
        // Frontier über den neu belegten Randstreifen hinaus fortsetzen (nicht nur um u): dahinter liegt die Nachbarfläche
        for (const t of fresh) for (const w of topo.neighbors(t)) if (!visited[w] && !topo.sliver[w] && !cand.has(w)) { const dw = triDist(w); cand.set(w, dw); order.push([w, dw]); }
        continue; }
      work += gt.length + 0.01 * NT; if (work > (big ? 0.35 : 3) * NT) break; // Rechenbudget (deterministisch, nach Dreiecken)
      if (!gt.length) { visited[u] = 1; if (++tried > 400) break; continue; }
      const g = mk(gt);
      // fit-geführte Ersatzregion nur nehmen, wenn kein sauberes Kantenwachstum passt. On a large scan the local fit is the result.
      if (g.verts.length >= 8 && ok(g)) { if (!viaFit || big) return g; backup ??= g; }
      if (++tried > 400) break;
    }
    return backup;
  };
  /** Von der Klickstelle über die Fläche zur nächsten Wand (Normale ⟂ Ebenennormale) laufen und dort prismatisch wachsen. */
  const wallByWalk = (N: Vec3): Region | undefined => {
    const seen = new Set<number>([seedTri]); let q = [seedTri]; const lim = Math.min(maxDist, 60 * topo.localEdge(seedTri));
    for (let it = 0; it < 4000 && q.length; it++) { const nq: number[] = [];
      for (const t of q) for (const u of topo.neighbors(t)) { if (seen.has(u)) continue; seen.add(u); if (triDist(u) > lim) continue;
        const sn = topo.NF(u); if (Math.abs(sn[3 * u] * N[0] + sn[3 * u + 1] * N[1] + sn[3 * u + 2] * N[2]) < 0.15) {
          let gt = topo.growRegion(u, seedPoint, { ...o, radius: 0, legacy: true, legacyCap: 0.1 });
          if (!gt.length) gt = topo.growFit(u, seedPoint, { ...o, radius: 0, prismAxis: N });
          // 0.38: einzelnes Kanten-Dreieck (Normale schon ⟂, Nachbarn noch nicht) -> weiterlaufen statt aufgeben
          if (!gt.length) return undefined; const g = mk(gt); if (g.verts.length < 8) { nq.push(u); continue; } return !isPlanar(g).ok && prismatic(g, N) ? g : undefined; }
        nq.push(u); }
      q = nq; }
    return undefined;
  };
  const prismatic = (r: Region, axis: Vec3) => { const a = axisFromNormals(r.n); return a.ratio < 0.05 && Math.abs(dot(a.axis, axis)) > 0.95; };
  /** 0.39 (Martin, Langloch auf Multi-Feature): Wand entlang ihrer Kontur ganz herum verfolgen – alle zusammenhängenden
   *  Dreiecke, deren (kantenbewusste) Normale ⟂ zur Ebenennormale steht. Läuft über Bögen und Geraden gleichermaßen,
   *  stoppt an Verrundung/Kante zur Ebene (Normale kippt Richtung Achse). Für Kreis und Langloch gleich. */
  const contourWall = (seeds: Uint32Array, axis: Vec3, useGap = false): Region | undefined => {
    const lim = Math.sin((WALL_DEG * Math.PI) / 180), inW = new Uint8Array(nt), q: number[] = [];
    const ok = (u: number) => { const n = topo.N(u); return Math.abs(n[3 * u] * axis[0] + n[3 * u + 1] * axis[1] + n[3 * u + 2] * axis[2]) < lim; };
    for (const t of seeds) if (!inW[t] && ok(t)) { inW[t] = 1; q.push(t); }
    // 0.40: zusätzlich über kleine Lücken springen (räumliche Nachbarn ≤ gap): schmale, von Verrundungen unterbrochene
    // Wandbänder (Wand nicht ⟂ zur Fläche, kurze senkrechte Wand) bleiben zusammenhängend. Kandidaten nur nahe der Saat.
    const gap = useGap && WALL_GAP > 0 ? Math.max(2 * topo.medianEdge(), WALL_GAP) : 0, Pp = mesh.positions, Ff = mesh.indices;
    const cen = (t: number): Vec3 => { const a = 3 * Ff[3 * t], b = 3 * Ff[3 * t + 1], c = 3 * Ff[3 * t + 2]; return [(Pp[a] + Pp[b] + Pp[c]) / 3, (Pp[a + 1] + Pp[b + 1] + Pp[c + 1]) / 3, (Pp[a + 2] + Pp[b + 2] + Pp[c + 2]) / 3]; };
    let grid: Map<string, number[]> | null = null; const key = (x: number, y: number, z: number) => `${Math.floor(x / gap)},${Math.floor(y / gap)},${Math.floor(z / gap)}`;
    if (gap > 0) { grid = new Map(); const R2 = WALL_RB * WALL_RB;
      for (let t = 0; t < nt; t++) { const c = cen(t); if ((c[0] - seedPoint[0]) ** 2 + (c[1] - seedPoint[1]) ** 2 + (c[2] - seedPoint[2]) ** 2 > R2 || !ok(t)) continue; const k = key(c[0], c[1], c[2]); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(t); } }
    for (let i = 0; i < q.length && q.length < 0.3 * nt; i++) { for (const u of topo.neighbors(q[i])) if (!inW[u]) { inW[u] = 1; if (ok(u)) q.push(u); else inW[u] = 2; }
      if (grid) { const c = cen(q[i]); const gx = Math.floor(c[0] / gap), gy = Math.floor(c[1] / gap), gz = Math.floor(c[2] / gap);
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (const u of grid.get(`${gx + dx},${gy + dy},${gz + dz}`) ?? []) {
          if (inW[u] === 1) continue; const d = cen(u); if ((d[0] - c[0]) ** 2 + (d[1] - c[1]) ** 2 + (d[2] - c[2]) ** 2 > gap * gap) continue; inW[u] = 1; q.push(u); } } }
    if (_env.DBGW) { const h = [0, 0, 0, 0, 0]; for (let t = 0; t < nt; t++) if (inW[t] === 2) { const n = topo.N(t); const d = Math.abs(n[3 * t] * axis[0] + n[3 * t + 1] * axis[1] + n[3 * t + 2] * axis[2]); h[d < 0.3 ? 0 : d < 0.4 ? 1 : d < 0.6 ? 2 : d < 0.9 ? 3 : 4]++; } console.log('CW', q.length, axis.map((x) => x.toFixed(2)).join(','), 'rej', h.join(' ')); }
    if (q.length < 8) return undefined; const r = mk(Uint32Array.from(q.sort((a, b) => a - b))); return r.verts.length >= 8 ? r : undefined;
  };
  /** 0.39: Klick auf die Wand, keine Ebene direkt daneben (breite Verrundung dazwischen): in der Umgebung die flächengrößte
   *  Richtung ⟂ zur Wandnormale suchen und dort als Ebene wachsen. */
  const planeNearWall = (minV: number): Region | undefined => {
    const n0 = topo.N(seedTri), sn: Vec3 = [n0[3 * seedTri], n0[3 * seedTri + 1], n0[3 * seedTri + 2]];
    const D = Math.max(8 * topo.medianEdge(), 6 * topo.localEdge(seedTri), 3 * (o.seedR ?? 0), 10);
    const fa = mesh.faceAreas!, fnn = mesh.faceNormals!; const seen = new Uint8Array(nt); const qq = [seedTri]; seen[seedTri] = 1; const cand: number[] = [];
    for (let i = 0; i < qq.length; i++) for (const u of topo.neighbors(qq[i])) { if (seen[u]) continue; seen[u] = 1; if (triDist(u) > D) continue; qq.push(u);
      const d = Math.abs(fnn[3 * u] * sn[0] + fnn[3 * u + 1] * sn[1] + fnn[3 * u + 2] * sn[2]); if (d < 0.2 && !topo.sliver[u]) cand.push(u); }
    // Richtungscluster (±n) nach Fläche
    const cl: { n: Vec3; a: number; t: number[] }[] = [];
    for (const u of cand) { const n: Vec3 = [fnn[3 * u], fnn[3 * u + 1], fnn[3 * u + 2]]; let c = cl.find((k) => Math.abs(dot(k.n, n)) > 0.996);
      if (!c) cl.push((c = { n, a: 0, t: [] })); c.a += fa[u]; c.t.push(u); }
    cl.sort((a, b) => b.a - a.a);
    if (_env.DBGW) console.log('PNW', D.toFixed(1), cand.length, cl.slice(0, 4).map((c) => c.n.map((x) => x.toFixed(2)).join(',') + ':' + c.a.toFixed(0)).join(' | '));
    // die größte gewachsene Planfläche gewinnt (kleine Fasen-/Verrundungsfacetten am Rand verlieren)
    let best: Region | undefined;
    for (const c of cl.slice(0, 3)) { c.t.sort((a, b) => fa[b] - fa[a]);
      for (const u of c.t.slice(0, 3)) { const v = F[3 * u]; const g = mk(topo.growRegion(u, [P[3 * v], P[3 * v + 1], P[3 * v + 2]], { ...o, radius: 0, seedR: 0, type: 'Ebene' }));
        const q = isPlanar(g); if (_env.DBGW) console.log('PNWtry', u, g.verts.length, q.ok); if (q.ok && g.verts.length >= minV && (!best || g.verts.length > best.verts.length)) best = g; } }
    if (best) return best;
    return undefined;
  };

  let p1 = isPlanar(r1);
  // Kleines ebenes Fragment am Kantenübergang getroffen: zur großen, parallelen Nachbarfläche wechseln
  if (p1.ok && r1.verts.length < 200) {
    const n1 = p1.normal;
    const big = findAround(r1, (r) => { const q = isPlanar(r); return q.ok && r.verts.length >= 200 && dot(q.normal, n1) > 0.98; });
    if (big) { visited.fill(0); for (const t of big.tris) visited[t] = 1; r1 = big; p1 = isPlanar(big); }
    else { visited.fill(0); for (const t of r1.tris) visited[t] = 1; }
  }
  let wall: Region | undefined, planeReg: Region | undefined;
  if (p1.ok && !givenPlane) {
    planeReg = r1;
    wall = wallByWalk(p1.normal) ?? findAround(r1, (r) => !isPlanar(r).ok && prismatic(r, p1.normal), maxDist, { prismAxis: p1.normal });
    // 0.39: angeklickte ebene Fläche ist selbst die gerade Wand eines Langlochs (kein Wandstück daneben) -> Ebene dazu suchen
    if (!wall && CONTOUR && type === 'Langloch') { const pl = planeNearWall(60); if (pl && Math.abs(dot(isPlanar(pl).normal, p1.normal)) < 0.2) { wall = r1; planeReg = pl; } }
    if (!wall) { if (isFinite(maxDist)) return null; throw new Error('No wall (hole/slot) found next to the clicked plane'); }
  } else if (p1.ok && givenPlane) {
    // A single flat facet of a bore is not the wall. Walk to the prismatic surface, as before 0.71.
    wall = findAround(r1, (r) => !isPlanar(r).ok && prismatic(r, givenPlane.normal), maxDist, { prismAxis: givenPlane.normal });
    if (!wall) { if (isFinite(maxDist)) return null; } if (!wall) throw new Error('No matching wall found next to the clicked face');
  } else {
    wall = r1;
    if (!givenPlane) {
      const ax = axisFromNormals(r1.n).axis;
      // ausreichend große Planfläche verlangen (kleine Splitter-Fragmente am Kantenübergang überspringen)
      const minV = Math.max(60, Math.min(2000, 0.1 * r1.verts.length));
      const prismOk = axisFromNormals(r1.n).ratio < 0.05;
      // 0.39: Wandregion über Fase/Verrundung ausgelaufen (nicht prismatisch): Ebene in der Nähe suchen, Wand folgt der Kontur
      if (!prismOk && CONTOUR && type !== 'auto') planeReg = planeNearWall(60);
      if (!prismOk && !planeReg) { if (isFinite(maxDist)) return null; throw new Error('Clicked face is neither a plane nor a prismatic wall'); }
      if (!planeReg) planeReg = findAround(r1, (r) => { const q = isPlanar(r); return q.ok && r.verts.length >= minV && Math.abs(dot(q.normal, ax)) > 0.95; }, maxDist);
      if (!planeReg && CONTOUR) planeReg = planeNearWall(Math.min(minV, 60));
      if (!planeReg && isFinite(maxDist)) return null;
      if (!planeReg) throw new Error('No adjacent plane found for the auxiliary plane – choose an existing plane');
    }
  }
  let plane = givenPlane ?? fitType('Ebene', planeReg!.p, planeReg!.n);
  // Normale aus dem Material heraus (Richtung der Flächennormalen der Ebenenpunkte)
  if (planeReg) { const pn = isPlanar(planeReg).normal; if (dot(pn, plane.normal) < 0) plane = { ...plane, normal: scale(plane.normal, -1) }; }
  // 0.39: Wand immer entlang der Kontur vervollständigen (Klick auf Gerade, Bogen oder Teilstück -> ganze Wand)
  const t2f = type === 'auto' ? 'Kreis' : type, limF = Math.max(0.05, 0.5 * topo.localEdge(seedTri));
  // 0.40: Rohfit (ohne Ausreißerunterdrückung) – das fertige Merkmal wird roh gefittet (rawFinal); ein robuster Fit übersah mitgenommene Fremdpunkte (Welle Ø50: Einstichring)
  const fitOk = (r: Region) => { try { const f = fitInPlane(t2f, r.p, plane, false); return f.rms < limF && (t2f !== 'Langloch' || (f.width ?? 0) > 0.1 * (f.length ?? 0)) ? f : null; } catch { return null; } };
  /** Kontur-Wand; mit Lückensprung nur, wenn der Fit damit plausibel bleibt (sonst z. B. Stufe/zweiter Ring mitgenommen) */
  // Gap-bridging prefers the larger wall, but only when that wall still contains the click (inner vs outer edge).
  // Completing the same slot also moves the centroid; the seed-on-fit test keeps that, and rejects a bridge onto a different contour.
  // Inner vs outer: the contour nearest the click wins. Size only breaks a near-tie, so a click on the outer edge
  // does not jump to the larger inner wall (stepped slot, boss vs hole).
  const contourBest = (seeds: Uint32Array, axis: Vec3) => {
    const a = contourWall(seeds, axis); if (!WALL_GAP) return a;
    const g = contourWall(seeds, axis, true);
    const fa = a ? fitOk(a) : null, fg = g ? fitOk(g) : null;
    if (!g || !fg) return a;
    if (!a || !fa) return g;
    const da = Math.abs(signedDistance(fa, seedPoint)), dg = Math.abs(signedDistance(fg, seedPoint));
    const tol = Math.max(0.6, 2 * topo.medianEdge());
    if (dg + tol < da) return g;
    if (da + tol < dg) return a;
    return g.verts.length > a.verts.length ? g : a;
  };
  if (_env.DBGW) console.log('AX0', wall.verts.length, plane.normal.map((x) => x.toFixed(5)).join(','), planeReg?.verts.length, limF);
  if (CONTOUR) { const full = contourBest(wall.tris, plane.normal); if (_env.DBGW) console.log('AX1', full?.verts.length);
    if (full && full !== wall) { // größere Kontur-Wand gewinnt; ist die bisherige Wand ausgelaufen (Fase/Verrundung), die besser passende
      const t2 = type === 'auto' ? 'Kreis' : type; const rms = (r: Region) => { try { return fitInPlane(t2, r.p, plane).rms; } catch { return Infinity; } };
      if (full.verts.length > wall.verts.length || rms(full) < 0.5 * rms(wall)) wall = full; }
    // 0.40: Wand nicht ⟂ zur Fläche (z. B. senkrecht in eine Schräge gefräst): Prismenachse aus den Normalen der gefundenen
    // Wand schätzen (nur wenn sie gekrümmt genug ist, Achse ≤ 45° von der Ebenennormale) und mit dieser Achse erneut der
    // Kontur folgen. Gewählt wird die vollständigste Wand, deren Kreis/Langloch-Fit plausibel bleibt – ein Auslaufen in
    // andere Wände (schlechter Fit) wird so verworfen. Für Kreis und Langloch gleich.
    if (AXIS_TRACK) {
      let cur = wall, ax = plane.normal;
      for (let it = 0; it < 3; it++) { const a = axisFromNormals(cur.n); if (!(a.ratio < 0.05)) break;
        const na = dot(a.axis, ax) < 0 ? scale(a.axis, -1) : a.axis; if (Math.abs(dot(na, plane.normal)) < Math.cos(Math.PI / 4) || dot(na, ax) > 0.9998) break;
        const c = contourBest(cur.tris, na); if (!c || c.verts.length <= cur.verts.length || c.verts.length > 20 * wall.verts.length || !fitOk(c)) break;
        cur = c; ax = na; }
      if (_env.DBGW) console.log('AX2', cur.verts.length, ax.map((x) => x.toFixed(4)).join(','));
      if (cur !== wall) wall = cur; } }
  if (_env.AUXSIDE) console.log('SIDE enter', { plane: !!planeReg, wall: wall?.verts.length, given: !!givenPlane });
  if (!givenPlane && planeReg && wall) {
    const alt = planeOnClickedSide(mesh, topo, wall, planeReg, plane, seedPoint, o);
    if (alt) {
      let np = fitType('Ebene', alt.p, alt.n); const pn = isPlanar(alt).normal; if (dot(pn, np.normal) < 0) np = { ...np, normal: scale(np.normal, -1) };
      const t2 = type === 'auto' ? 'Kreis' : type;
      let keep = false; let rms = -1; try { const f = fitInPlane(t2, wall.p, np); rms = f.rms; keep = f.rms < Math.max(0.05, 0.5 * topo.localEdge(seedTri)) && (t2 !== 'Langloch' || (f.width ?? 0) > 0.1 * (f.length ?? 0)); } catch { /* keep the plane already found */ }
      if (_env.AUXSIDE) console.log('SIDE fit', { keep, rms: +rms.toFixed(3) });
      if (keep) { planeReg = alt; plane = np; }
    }
  }
  let fit: FitResult;
  if (type === 'auto') {
    const fc = fitInPlane('Kreis', wall.p, plane);
    let fs: FitResult | null = null; try { fs = fitInPlane('Langloch', wall.p, plane); } catch { /* */ }
    fit = fs && fs.rms < 0.6 * fc.rms && fs.length! - fs.width! > 0.2 * fs.width! ? fs : fc;
  } else fit = fitInPlane(type, wall.p, plane);
  fit.n = wall.verts.length; if (_env.DBGW) console.log('AX3', fit.type, fit.radius, fit.rms);
  // Plausibilität (relativ zur Netzauflösung): Wand passt nicht zu Kreis/Langloch -> keine Hilfsebenen-Lösung
  if (!(fit.rms < Math.max(0.05, 0.5 * topo.localEdge(seedTri)))) { if (isFinite(maxDist)) return null; throw new Error(`Wall does not match ${type === 'auto' ? 'circle/slot' : type === 'Kreis' ? 'circle' : 'slot'} (RMS ${fit.rms.toFixed(2)} mm)`); }
  let planeIdx = planeReg ? planeReg.verts : new Uint32Array(0);
  let bandSide: BandSide | undefined;
  // Band: only the plane points in the strip on the side that actually has the face (inside a counterbore, outside a slot).
  if (ring && planeReg && !givenPlane) {
    const Pp = mesh.positions, Nn = mesh.vertexNormals;
    const xyz = (v: number): Vec3 => [Pp[3 * v], Pp[3 * v + 1], Pp[3 * v + 2]];
    const offs = Array.from(planeReg.verts, (v) => contourOffset(fit, plane, xyz(v)));
    let chosen = chooseBandSide(offs, ring.gap, ring.width, ring.side ?? 'auto');
    let keep = planeReg.verts.filter((v) => inZone(fit, plane, xyz(v), ring.gap, ring.width, chosen.side));
    if (keep.length < 20 && (ring.side ?? 'auto') === 'auto') {
      const other: BandSide = chosen.side === 'out' ? 'in' : 'out';
      const alt = planeReg.verts.filter((v) => inZone(fit, plane, xyz(v), ring.gap, ring.width, other));
      if (alt.length > keep.length) { keep = alt; chosen = { ...chosen, side: other }; }
    }
    if (keep.length < 20) throw new Error(`Local ring: only ${keep.length} plane points – increase the ring width or reduce the gap`);
    const pts = Array.from(keep, xyz), nrm = Nn ? Array.from(keep, (v) => [Nn[3 * v], Nn[3 * v + 1], Nn[3 * v + 2]] as Vec3) : pts.map(() => plane.normal);
    let pl = fitType('Ebene', pts, nrm); if (dot(pl.normal, plane.normal) < 0) pl = { ...pl, normal: scale(pl.normal, -1) };
    plane = pl; const f2 = fitInPlane(fit.type === 'Langloch' ? 'Langloch' : 'Kreis', wall.p, plane); f2.n = wall.verts.length; fit = f2;
    planeIdx = Uint32Array.from(keep);
    bandSide = chosen.side;
  }
  delete fit.residuals; delete plane.residuals;
  if ((fit.type === 'Kreis' || fit.type === 'Langloch') && !plausibleCurve(fit, wall.p, plane)) {
    if (isFinite(maxDist)) return null;
    throw new Error(`Wall does not match ${type === 'auto' ? 'circle/slot' : type === 'Kreis' ? 'circle' : 'slot'} (radius)`);
  }
  return { fit, plane, wallIdx: wall.verts, planeIdx, bandSide };
}

/** Automatik-Modus: Region wachsen + Typ erkennen; liegt der Klick nahe am Übergang Ebene/Bohrung bzw. auf einer
 *  Langlochwand, wird Kreis/Langloch in der Hilfsebene bestimmt. Reine Ebenen bleiben Ebenen (ohne Hilfsebene). */
export function autoExtract(mesh: MeshData, topo: MeshTopology, seedTri: number, seedPoint: Vec3, o: GrowOptions, diag: number) {
  const tris = topo.growRegion(seedTri, seedPoint, o);
  const v = topo.regionVertices(tris);
  const use = v.interior.length >= 20 ? v.interior : v.all;
  const g = gather(mesh, use);
  if (g.p.length < 3) throw new Error('Too few points selected');
  const r = autoFit(g.p, g.n);
  const base = { indices: use, fit: r.best, candidates: r.candidates.map((c) => ({ type: c.type, rms: c.rms })) };
  const curve = (t: string) => t === 'Kreis' || t === 'Langloch' || t === 'Linie';
  // Curve features only when the pick covers BOTH the wall and the adjacent face. A click in the middle of a face stays a surface feature.
  const edge = pickCoversEdge(mesh, topo, seedTri, seedPoint, o, diag);
  const largePlane = r.best.type === 'Ebene' && use.length >= 4000;
  // Large scans only: a click on a bore floor or its rim belongs in the plate the hole opens through.
  // Smaller meshes keep the previous path so stored reference parts do not move.
  const bigMesh = mesh.indices.length / 3 > 80000;
  // Only a click on the rim or on the bore floor. A click in the middle of a wall stays a cylinder.
  const floorClick = r.best.type === 'Ebene' && use.length < 4000;
  if (bigMesh && !largePlane && (edge || floorClick)) {
    const opening = circleOnOpening(mesh, topo, seedTri, seedPoint);
    if (opening && (opening.fit.type === 'Kreis' || opening.fit.type === 'Langloch')) {
      const n = opening.plane.normal, c = opening.plane.center;
      const dist = Math.abs((seedPoint[0] - c[0]) * n[0] + (seedPoint[1] - c[1]) * n[1] + (seedPoint[2] - c[2]) * n[2]);
      if (seedPoint[2] < c[2] + 1.2 && dist < 20) {
        return { ...base, indices: opening.wallIdx, fit: opening.fit, aux: { plane: opening.plane, indices: opening.planeIdx } };
      }
    }
  }
  if (edge && ['Ebene', 'Zylinder', 'Kreis', 'Langloch', 'Kugel', 'Torus', 'Kegel'].includes(r.best.type)) {
    const T = o.seedR && o.seedR > 0 ? Math.max(o.seedR, 0.05) : Math.min(3, Math.max(0.5, 0.015 * diag)); // pick circle: plane/wall transition must lie inside it
    const maxD = r.best.type === 'Langloch' ? diag : T;
    try {
      const a = tryExtractWithAuxPlane(mesh, topo, seedTri, seedPoint, { ...o, radius: 0 }, 'auto', undefined, maxD);
      if (_env.DBGW) console.log('AUTO-A', !!a, a?.fit.radius, a?.fit.rms);
      if (a) return { ...base, indices: a.wallIdx, fit: a.fit, aux: { plane: a.plane, indices: a.planeIdx } };
    } catch (e) { if (_env.DBGW) console.log('AUTO-ERR', String(e)); /* keine Hilfsebene */ }
    // Click on the rim between aux plane and hole wall (e.g. viewed at ~45°): segment the neighborhood into the
    // planar part and the wall, restart from the nearest planar triangle and fit the circle/slot in that plane.
    if (r.best.type !== 'Ebene') {
      const seg = segmentedRim(mesh, topo, seedTri, seedPoint, o, T);
      if (_env.DBGW) console.log('AUTO-SEG', seg?.fit.radius, seg?.fit.rms, r.best.type, r.best.rms);
      if (seg && (seg.fit.rms < r.best.rms || seg.fit.rms < 0.05)) return { ...base, indices: seg.wallIdx, fit: seg.fit, aux: { plane: seg.plane, indices: seg.planeIdx } };
    }
  }
  let best = r.best;
  if (curve(best.type)) {
    const z = r.candidates.find((c) => c.type === 'Zylinder' && isFinite(c.rms));
    const surf = z ?? r.candidates.filter((c) => !curve(c.type) && isFinite(c.rms)).sort((a, b) => a.rms - b.rms)[0];
    if (surf) best = surf;
  }
  return { indices: use, fit: best, candidates: base.candidates, aux: undefined as undefined | { plane: FitResult; indices: Uint32Array } };
}

/** Neighborhood segmentation plane + wall: dominant face-normal direction N in a disc around the click; restart the
 *  aux-plane extraction from the nearest triangle whose normal is parallel to N. */
export function segmentedRim(mesh: MeshData, topo: MeshTopology, seedTri: number, seedPoint: Vec3, o: GrowOptions, T: number): AuxResult | null {
  const R = Math.max(3 * topo.localEdge(seedTri), T);
  const tris = topo.growRegion(seedTri, seedPoint, { maxAngleDeg: 179, radius: R, legacy: true, noCurv: true });
  const fn = mesh.faceNormals!; if (!fn || tris.length < 10) return null;
  const N_: Vec3[] = Array.from(tris, (t) => [fn[3 * t], fn[3 * t + 1], fn[3 * t + 2]] as Vec3);
  // mode of the normal directions (most neighbors within ~10°), sampled
  let best = -1, bc = -1; const step = Math.max(1, Math.floor(N_.length / 200));
  for (let i = 0; i < N_.length; i += step) { let c = 0; for (let j = 0; j < N_.length; j += step) if (dot(N_[i], N_[j]) > 0.985) c++; if (c > bc) { bc = c; best = i; } }
  const N = N_[best]; let wallN = 0; for (const n of N_) if (Math.abs(dot(n, N)) < 0.2) wallN++;
  if (wallN < 5) return null;
  // the clicked facet itself lies in the dominant direction (e.g. a flat facet strip of a hole wall) → no rim
  if (Math.abs(fn[3 * seedTri] * N[0] + fn[3 * seedTri + 1] * N[1] + fn[3 * seedTri + 2] * N[2]) > 0.97) return null;
  const P = mesh.positions, F = mesh.indices, cand: [number, number][] = [];
  tris.forEach((t, i) => { if (dot(N_[i], N) < 0.97 || topo.sliver[t] || t === seedTri) return; const v = F[3 * t];
    cand.push([t, Math.hypot(P[3 * v] - seedPoint[0], P[3 * v + 1] - seedPoint[1], P[3 * v + 2] - seedPoint[2])]); });
  cand.sort((x, y) => x[1] - y[1]);
  // only a click AT the rim (plane within a few edges of the click) is segmented; mid-wall clicks stay cylinders
  if (!cand.length || cand[0][1] > Math.max(4 * topo.localEdge(seedTri), o.seedR ?? 0)) return null;
  // planar triangles at increasing distance (the ones right at the rim often grow into the edge chamfer)
  const tries = [0, 0.15, 0.3, 0.5, 0.7].map((q) => cand[Math.floor(q * (cand.length - 1))]).filter(Boolean);
  for (const [t] of tries) {
    const v = F[3 * t]; const sp: Vec3 = [P[3 * v], P[3 * v + 1], P[3 * v + 2]];
    try { const r = tryExtractWithAuxPlane(mesh, topo, t, sp, { ...o, radius: 0 }, 'auto', undefined, 2 * R); if (r) return r; } catch { /* next */ }
  }
  return null;
}

/** Typed circle/slot Click & grow (0.28): the tap only has to lie roughly at the rim (pick circle across the transition).
 *  1) aux extraction from the tapped face; 2) restart from triangles on the OTHER side of the edge inside the pick
 *  circle (e.g. tap on a flat facet strip of the wall → restart on the plane, tap on the plane → restart on the wall);
 *  3) rim segmentation like Auto. The first plausible result with wall AND aux-plane points wins. */
export function extractAtRim(mesh: MeshData, topo: MeshTopology, seedTri: number, seedPoint: Vec3, o: GrowOptions,
  type: 'Kreis' | 'Langloch', diag: number, ring?: AuxRing): AuxResult {
  // 0.39: plausibel = Wand- und Ebenenpunkte vorhanden UND keine entartete Form (Langloch mit Breite ≈ 0 = nur ein Wandstreifen)
  const sane = (f: FitResult) => f.type !== 'Langloch' || (f.width ?? 0) > Math.max(4 * topo.medianEdge(), 0.1 * (f.length ?? 0));
  const ok = (r: AuxResult | null): r is AuxResult => !!r && r.planeIdx.length >= 20 && r.wallIdx.length >= 20 && sane(r.fit);
  const go = { ...o, radius: 0 };
  let err: unknown = null;
  try { const r = tryExtractWithAuxPlane(mesh, topo, seedTri, seedPoint, go, type, undefined, Infinity, ring); if (_env.DBGW) console.log('RIM1', r?.fit.type, r?.fit.length, r?.fit.width, r?.planeIdx.length, r?.wallIdx.length); if (ok(r)) return r; } catch (e) { err = e; if (_env.DBGW) console.log('RIM1 err', String(e)); }
  const T = o.seedR && o.seedR > 0 ? Math.max(o.seedR, 0.05) : Math.min(3, Math.max(0.5, 0.015 * diag));
  const R = Math.max(3 * topo.localEdge(seedTri), 1.5 * T); // a little beyond the pick circle: a tap at its edge still counts
  const tris = topo.growRegion(seedTri, seedPoint, { maxAngleDeg: 179, radius: R, legacy: true, noCurv: true });
  const fn = mesh.faceNormals!, P = mesh.positions, F = mesh.indices;
  const sn: Vec3 = [fn[3 * seedTri], fn[3 * seedTri + 1], fn[3 * seedTri + 2]];
  const cand: [number, number][] = [];
  for (const t of tris) {
    if (t === seedTri) continue; // slivers allowed (long facet strips of a coarse hole wall), but tried last
    if (Math.abs(fn[3 * t] * sn[0] + fn[3 * t + 1] * sn[1] + fn[3 * t + 2] * sn[2]) > 0.5) continue; // same side of the edge
    let cx = 0, cy = 0, cz = 0; for (let k = 0; k < 3; k++) { const v = F[3 * t + k]; cx += P[3 * v]; cy += P[3 * v + 1]; cz += P[3 * v + 2]; }
    cand.push([t, Math.hypot(cx / 3 - seedPoint[0], cy / 3 - seedPoint[1], cz / 3 - seedPoint[2]) + (topo.sliver[t] ? 1e3 : 0)]);
  }
  cand.sort((a, b) => a[1] - b[1]);
  // nearest first, then spread out (the triangles right at the edge often grow into a chamfer)
  const tries = cand.length <= 12 ? cand : [...cand.slice(0, 6), ...[0.15, 0.3, 0.5, 0.7, 0.85, 1].map((q) => cand[Math.floor(q * (cand.length - 1))])];
  for (const [t] of new Map(tries)) {
    const v = F[3 * t]; const sp: Vec3 = [P[3 * v], P[3 * v + 1], P[3 * v + 2]];
    // restart seed is a single triangle on the other face: no pick circle there (it would pull in the tapped side again)
    try { const r = tryExtractWithAuxPlane(mesh, topo, t, sp, { ...go, seedR: 0 }, type, undefined, 2 * R, ring); if (ok(r)) return r; } catch (e) { err ??= e; }
  }
  try { const r = segmentedRim(mesh, topo, seedTri, seedPoint, o, T); if (ok(r) && r.fit.type === type) return r; } catch { /* */ }
  throw err instanceof Error ? err : new Error('No plane/hole transition near the tap – place the pick circle across the edge');
}

export interface LineResult {
  fit: FitResult; plane: FitResult;
  wallIdx: Uint32Array; planeIdx: Uint32Array;
  /** beide angrenzenden Flächen (0 = angeklickte, 1 = Nachbar) für die Vorschau/Auswahl der Hilfsebene */
  faces: [Uint32Array, Uint32Array];
  bandSide?: BandSide;
}

/** Linie mit Hilfsebene an einer Kante: angeklickte Fläche + nächstgelegene Nachbarfläche. auxSide wählt, welche der beiden
 *  die Hilfsebene ist; die Punkte der anderen Fläche werden in die Hilfsebene projiziert und eine Gerade gefittet. */
export function extractLine(mesh: MeshData, topo: MeshTopology, seedTri: number, seedPoint: Vec3, o: GrowOptions,
  auxSide: 0 | 1, givenPlane?: FitResult, ring?: AuxRing): LineResult {
  H = topo.localEdge(seedTri) * 0.4;
  const visited = new Uint8Array(mesh.indices.length / 3);
  const mk = (tris: Uint32Array): Region => {
    for (const t of tris) visited[t] = 1;
    const v = topo.regionVertices(tris); const verts = v.interior.length >= 20 ? v.interior : v.all;
    const g = gather(mesh, verts, 20000); return { tris, verts, p: g.p, n: g.n };
  };
  const P = mesh.positions, F = mesh.indices;
  const triDist = (t: number) => { let d = Infinity; for (let k = 0; k < 3; k++) { const v = F[3 * t + k];
    d = Math.min(d, Math.hypot(P[3 * v] - seedPoint[0], P[3 * v + 1] - seedPoint[1], P[3 * v + 2] - seedPoint[2])); } return d; };
  const r1 = mk(topo.growRegion(seedTri, seedPoint, { ...o, radius: 0 }));
  if (r1.verts.length < 3) throw new Error('Too few points on the clicked face');
  const n1 = isPlanar(r1).normal;
  // Nachbarfläche: über die Regionsgrenze, nach Abstand zum Klickpunkt; Normale deutlich verschieden (echte Kante)
  const cand = new Map<number, number>();
  for (const t of r1.tris) for (const u of topo.neighbors(t)) if (!visited[u] && !cand.has(u)) cand.set(u, triDist(u));
  let r2: Region | undefined; let tried = 0;
  for (const [u] of [...cand.entries()].sort((a, b) => a[1] - b[1])) {
    if (visited[u] || topo.sliver[u]) continue;
    let gt = topo.growRegion(u, seedPoint, { ...o, radius: 0, legacy: true, legacyCap: 0.3 });
    if (!gt.length) gt = topo.growFit(u, seedPoint, { ...o, radius: 0 });
    if (!gt.length) { visited[u] = 1; if (++tried > 300) break; continue; }
    const g = mk(gt);
    if (g.verts.length >= 8 && Math.abs(dot(isPlanar(g).normal, n1)) < 0.985) { r2 = g; break; }
    if (++tried > 300) break;
  }
  if (!r2 && !givenPlane) throw new Error('No adjacent face found – click closer to an edge');
  if (!givenPlane && r2 && !isPlanar(r1).ok) {
    const pl = fitType('Ebene', r2.p, r2.n);
    const alt = planeOnClickedSide(mesh, topo, r1, r2, pl, seedPoint, o);
    if (alt) r2 = alt;
  }
  const [auxR, wallR] = givenPlane ? [undefined, r1] : auxSide === 0 ? [r1, r2!] : [r2!, r1];
  let plane = givenPlane ?? fitType('Ebene', auxR!.p, auxR!.n);
  if (auxR) { const pn = isPlanar(auxR).normal; if (dot(pn, plane.normal) < 0) plane = { ...plane, normal: scale(plane.normal, -1) }; }
  // robuster Geradenfit in der Ebene
  let pts = wallR.p, fit = fitLine(pts, plane);
  for (let it = 0; it < 3; it++) {
    const res = fit.residuals!, abs = Array.from(res, Math.abs).sort((a, b) => a - b);
    const thr = Math.max(3 * 1.4826 * abs[abs.length >> 1], 1e-9);
    const keep = pts.filter((_, i) => Math.abs(res[i]) <= thr);
    if (keep.length === pts.length || keep.length < 10) break;
    pts = keep; fit = fitLine(pts, plane);
  }
  // local band (item 7 for lines): only aux-plane points at in-plane distance gap … gap+width from the line,
  // within the line's extent; refit the plane, then the line in the new plane
  let planeIdx = auxR ? auxR.verts : new Uint32Array(0);
  let lineSide: BandSide | undefined;
  if (ring && auxR) {
    const d = unit(fit.direction!), c = fit.center, half = (fit.length || 0) / 2 + ring.width;
    const sideDir = unit(cross(plane.normal, d));
    const signed = auxR.p.map((q) => { const w = sub(q, c), t = dot(w, d); return { t, s: dot(sub(w, scale(d, t)), sideDir) }; });
    const offs = signed.map((v) => v.s);
    let chosen = chooseBandSide(offs, ring.gap, ring.width, ring.side ?? 'auto');
    const take = (side: BandSide) => signed.map((v, i) => ({ i, ...v })).filter((v) => Math.abs(v.t) <= half && (side === 'in' ? v.s <= -ring.gap && v.s >= -(ring.gap + ring.width) : v.s >= ring.gap && v.s <= ring.gap + ring.width));
    let rows = take(chosen.side);
    if (rows.length < 20 && (ring.side ?? 'auto') === 'auto') {
      const other: BandSide = chosen.side === 'out' ? 'in' : 'out';
      const alt = take(other);
      if (alt.length > rows.length) { rows = alt; chosen = { ...chosen, side: other }; }
    }
    const keepI = rows.map((v) => v.i), keepP = keepI.map((i) => auxR.p[i]), keepN = keepI.map((i) => auxR.n[i]);
    lineSide = chosen.side;
    if (keepP.length < 20) throw new Error('Local band: fewer than 20 plane points – increase the width or reduce the gap');
    let pl = fitType('Ebene', keepP, keepN); if (dot(pl.normal, plane.normal) < 0) pl = { ...pl, normal: scale(pl.normal, -1) };
    plane = pl; fit = fitLine(pts, plane);
    planeIdx = Uint32Array.from(keepI.filter((i) => i < auxR.verts.length).map((i) => auxR.verts[i]));
  }
  fit.outliers = wallR.p.length - pts.length; fit.n = wallR.verts.length;
  delete fit.residuals; delete plane.residuals;
  return { fit, plane, wallIdx: wallR.verts, planeIdx, bandSide: lineSide, faces: [r1.verts, r2 ? r2.verts : new Uint32Array(0)] };
}

/** Circle, slot or line in a plane the user selected, from a second click on the wall.
 *  The plane click and the wall click are independent: the feature lies in the selected plane,
 *  and its normal points to the same side as that face. */
export function curveFromPlaneAndWall(mesh: MeshData, topo: MeshTopology, planeTri: number, planePoint: Vec3, wallTri: number, wallPoint: Vec3, o: GrowOptions): AuxResult | null {
  H = topo.localEdge(planeTri) * 0.4;
  const tris = topo.growRegion(planeTri, planePoint, { ...o, radius: 0 });
  if (!tris.length) return null;
  const v = topo.regionVertices(tris);
  const verts = v.interior.length >= 20 ? v.interior : v.all;
  if (verts.length < 8) return null;
  const g = gather(mesh, verts, 20000);
  let plane = fitType('Ebene', g.p, g.n);
  const fn = mesh.faceNormals;
  if (fn) {
    let sx = 0, sy = 0, sz = 0;
    for (const t of tris) { sx += fn[3 * t]; sy += fn[3 * t + 1]; sz += fn[3 * t + 2]; }
    if (sx * plane.normal[0] + sy * plane.normal[1] + sz * plane.normal[2] < 0) plane = { ...plane, normal: scale(plane.normal, -1) };
  }
  if (plane.rms > Math.max(0.2, 0.01 * (plane.form || 1))) return null;
  delete plane.residuals;
  const hit = circleInPlane(mesh, topo, wallTri, wallPoint, plane, { ...o, radius: 0 });
  if (hit && (hit.fit.type === 'Kreis' || hit.fit.type === 'Langloch')) {
    return { fit: hit.fit, plane, wallIdx: hit.wallIdx, planeIdx: verts };
  }
  try {
    const line = extractLine(mesh, topo, wallTri, wallPoint, { ...o, radius: 0 }, 0, plane);
    const fit = { ...line.fit, normal: plane.normal, center: projOnPlane(plane, line.fit.center) };
    delete fit.residuals;
    return { fit, plane, wallIdx: line.wallIdx, planeIdx: verts };
  } catch { return null; }
}

/** 0.39 Add Region für Kreis/Langloch: Wand an der neuen Klickstelle (in der bestehenden Hilfsebene) bestimmen, mit der
 *  bisherigen Wand vereinigen und in der Ebene neu fitten – z. B. zweiter Bogen eines Langlochs -> ein vollständiges Langloch. */
export function mergeAuxWall(mesh: MeshData, topo: MeshTopology, seedTri: number, seedPoint: Vec3, o: GrowOptions,
  type: 'Kreis' | 'Langloch', plane: FitResult, wallIdx: Uint32Array): AuxResult {
  let add: Uint32Array;
  try { add = extractWithAuxPlane(mesh, topo, seedTri, seedPoint, { ...o, radius: 0 }, type, plane).wallIdx; }
  catch { // Klick direkt auf die Wand ohne erkennbare Ebene daneben: Wand an der Klickstelle prismatisch (Achse = Ebenennormale)
    const tr = topo.growFit(seedTri, seedPoint, { ...o, radius: 0, prismAxis: plane.normal }); add = topo.regionVertices(tr).all; }
  const P = mesh.positions;
  const ptsOf = (id: Uint32Array) => Array.from(id, (v) => [P[3 * v], P[3 * v + 1], P[3 * v + 2]] as Vec3);
  const rad = (f: FitResult) => f.radius ?? (f.width ?? 0) / 2;
  if (wallIdx.length >= 8 && add.length >= 8) {
    try {
      const oldF = fitInPlane(type, ptsOf(wallIdx), plane, false), addF = fitInPlane(type, ptsOf(add), plane, false);
      const ro = Math.max(rad(oldF), 1);
      const span = Math.max(oldF.length ?? 0, addF.length ?? 0, ro * 2);
      // Opposite end of the SAME slot/circle: centres may sit a length apart, widths stay close.
      // Inner vs outer (or hole vs boss): the width changes. A wild fit is ignored and the points are united as before.
      const sane = span < 400 && span > 0.5;
      const same = !sane || (Math.hypot(addF.center[0] - oldF.center[0], addF.center[1] - oldF.center[1], addF.center[2] - oldF.center[2]) < Math.max(8, 0.65 * span)
        && Math.abs(rad(addF) - rad(oldF)) < Math.max(2, 0.4 * ro));
      if (!same) {
        // Other contour (inner vs outer, hole vs boss): keep only points that still lie on the current feature.
        const near: number[] = []; const lim = Math.max(1.2, 0.08 * ro);
        for (const v of add) { const q: Vec3 = [P[3 * v], P[3 * v + 1], P[3 * v + 2]]; if (Math.abs(signedDistance(oldF, q)) <= lim) near.push(v); }
        if (near.length < 8) throw new Error('That click is the other contour (inner/outer) — not added');
        add = Uint32Array.from(near);
      }
    } catch (e) { if (e instanceof Error && /other contour/.test(e.message)) throw e; }
  }
  const set = new Set<number>(wallIdx); for (const v of add) set.add(v);
  const idx = Uint32Array.from(set).sort();
  const fit = fitInPlane(type, ptsOf(idx), plane); fit.n = idx.length; delete fit.residuals;
  return { fit, plane, wallIdx: idx, planeIdx: new Uint32Array(0) };
}
