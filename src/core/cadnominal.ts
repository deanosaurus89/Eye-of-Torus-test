// Nominal (Soll) from a CAD face: analytic geometry under the pointer, and which component
// (Soll / Ist) a Feature Builder hit writes. Ist extraction from a nominal reuses re-extract:
// the nominal is the seed, scan points near it are collected and fitted. The scan and the CAD
// model must already share one coordinate system — this module does not align them.
import type { CadAnalytic, CadCurve } from '../cad/analytic';
import { fitOnAssignedPlane } from './aux';
import { FitResult, GeomType, autoFit, canonical, fitPlane, fitType, signedDistance } from './fit';
import { Vec3, add, basis, dot, norm, scale, sub, unit } from './linalg';
import { ReexParams, ReexResult, normReex, reextract } from './reextract';

export type { CadAnalytic, CadCurve };
/** Session choice. There is no Auto: Nominal and Measured are explicit and stick until changed. */
export type SideMode = 'soll' | 'ist';
export interface SideHit { cad: boolean; mesh: boolean; /** CAD surface is in front of the mesh (or the mesh was missed) */ cadCloser: boolean }

/** Nominal uses the CAD hit only. Measured uses the polygon hit only. The choice is not inferred from which surface is closer. */
export function creationSide(hit: SideHit, mode: SideMode): 'soll' | 'ist' | null {
  if (mode === 'soll') return hit.cad ? 'soll' : null;
  return hit.mesh ? 'ist' : null;
}
/** Ray distances (null = miss). Equal distance prefers the CAD surface. */
export function nearerTarget(cadDist: number | null, meshDist: number | null): 'cad' | 'mesh' | 'none' {
  if (cadDist == null && meshDist == null) return 'none';
  if (cadDist == null) return 'mesh';
  if (meshDist == null) return 'cad';
  return cadDist <= meshDist ? 'cad' : 'mesh';
}

const ZERO = { rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 0 };

function distSeg(p: Vec3, a: Vec3, b: Vec3): number {
  const ab = sub(b, a), ap = sub(p, a), L2 = dot(ab, ab) || 1;
  const t = Math.max(0, Math.min(1, dot(ap, ab) / L2));
  return norm(sub(ap, scale(ab, t)));
}
/** Distance from a point to a circle curve. */
export function distCircle(p: Vec3, c: Vec3, n: Vec3, r: number): number {
  const a = unit(n), w = sub(p, c), ax = dot(w, a), rad = sub(w, scale(a, ax));
  return Math.hypot(ax, norm(rad) - r);
}

export interface SlotGeom { center: Vec3; normal: Vec3; direction: Vec3; radius: number; length: number; width: number }

/** A slot end is a semicircle: stored sweep near π, or a curve whose length is about πr. */
function semicircle(e: CadCurve): boolean {
  const r = e.radius ?? 0;
  if (!(r > 0)) return false;
  if (e.sweep != null) return Math.abs(e.sweep - Math.PI) < 0.5;
  const len = e.length ?? 0;
  return len > 0.65 * Math.PI * r && len < 1.35 * Math.PI * r;
}

/** Stadium from two equal arcs and two parallel straight edges of one face (a slot contour). */
export function detectSlot(edges: CadCurve[]): SlotGeom | null {
  if (edges.length < 4) return null;
  let nArc = 0, nLine = 0;
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    if (e.kind === 'circle' && e.center && e.normal && e.radius != null) nArc++;
    else if (e.kind === 'line' && e.a && e.b) nLine++;
  }
  if (nArc < 2 || nLine < 2) return null;
  const lines: CadCurve[] = [];
  const arcs: CadCurve[] = [];
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    if (e.kind === 'line' && e.a && e.b) lines.push(e);
    else if (e.kind === 'circle' && e.center && e.normal && e.radius != null) arcs.push(e);
  }
  for (let i = 0; i < arcs.length; i++) for (let j = i + 1; j < arcs.length; j++) {
    const A = arcs[i], B = arcs[j];
    const r = (A.radius! + B.radius!) / 2;
    if (Math.abs(A.radius! - B.radius!) > Math.max(0.05, 0.02 * r)) continue;
    const n = unit(A.normal!);
    if (Math.abs(Math.abs(dot(n, unit(B.normal!))) - 1) > 0.04) continue;
    const d = sub(B.center!, A.center!);
    if (Math.abs(dot(d, n)) > Math.max(0.3, 0.02 * r)) continue;
    const sep = norm(sub(d, scale(n, dot(d, n))));
    if (sep < Math.max(0.5, 0.25 * r)) continue;
    if (!semicircle(A) || !semicircle(B)) continue;
    const dir = unit(sub(d, scale(n, dot(d, n))));
    let parallelCount = 0;
    for (let k = 0; k < lines.length; k++) {
      const L = lines[k];
      if (Math.abs(Math.abs(dot(unit(sub(L.b!, L.a!)), dir)) - 1) < 0.08) {
        if (++parallelCount >= 2) break;
      }
    }
    if (parallelCount < 2) continue;
    return { center: add(A.center!, scale(dir, sep / 2)), normal: n, direction: canonical(dir), radius: r, width: 2 * r, length: sep + 2 * r };
  }
  return null;
}
function slotDist(p: Vec3, s: SlotGeom): number {
  const n = unit(s.normal), w = sub(p, s.center), ax = dot(w, n), pl = sub(w, scale(n, ax));
  const x = dot(pl, unit(s.direction)), yv = sub(pl, scale(unit(s.direction), x));
  const h = Math.max(0, s.length / 2 - s.radius), cx = Math.max(-h, Math.min(h, x));
  return Math.hypot(ax, Math.hypot(x - cx, norm(yv)) - s.radius);
}

function planeFit(origin: Vec3, normal: Vec3, at: Vec3): FitResult {
  const n = unit(normal);
  const center = sub(at, scale(n, dot(sub(at, origin), n)));
  return { type: 'Ebene', center, normal: n, ...ZERO };
}
function circleFit(e: CadCurve): { fit: FitResult; aux: FitResult } {
  const n = unit(e.normal!);
  const fit: FitResult = { type: 'Kreis', center: e.center!, normal: n, radius: e.radius, diameter: 2 * e.radius!, ...ZERO };
  if (e.ang0 != null && e.sweep != null && e.sweep < Math.PI * 2 - 0.05) { fit.arc0 = e.ang0; fit.arcSweep = e.sweep; }
  return { fit, aux: planeFit(e.center!, n, e.center!) };
}
function slotFit(s: SlotGeom): { fit: FitResult; aux: FitResult } {
  const fit: FitResult = { type: 'Langloch', center: s.center, normal: unit(s.normal), direction: s.direction, radius: s.radius, width: s.width, length: s.length, ...ZERO };
  return { fit, aux: planeFit(s.center, s.normal, s.center) };
}

/** Slot whose arc and straight sides lie on more than one CAD face. Grows from the edge under the pointer. */
function edgeTips(e: CadCurve): Vec3[] {
  if (e.a && e.b) return [e.a, e.b];
  if (e.kind === 'circle' && e.center && e.radius && e.normal && e.ang0 != null && e.sweep != null) {
    const [u, v] = basis(unit(e.normal));
    const at = (a: number) => add(e.center!, add(scale(u, e.radius! * Math.cos(a)), scale(v, e.radius! * Math.sin(a))));
    return [at(e.ang0), at(e.ang0 + e.sweep)];
  }
  return e.mid ? [e.mid] : e.center ? [e.center] : [];
}
const packCell = (ix: number, iy: number, iz: number) => (ix * 73856093 ^ iy * 19349663 ^ iz * 83492791) | 0;
type EdgeGrid = { recs: { id: number; e: CadCurve; tips: Vec3[] }[]; hasCircles: boolean; near: (p: Vec3, rad: number) => Set<number> };
let edgeCache: { stamp: string; grid: EdgeGrid } | null = null;
let nominalStop: () => boolean = () => false;
let gridBuilds = 0;
/** The nominal worker sets this so Cancel can abandon a grid build or a click search. */
export function setNominalStop(fn: () => boolean) { nominalStop = fn; }
/** How many times the edge grid was actually built. A repeat click on the same model stays at the same count. */
export function nominalGridBuilds(): number { return gridBuilds; }
/** One grid for the loaded model. A click reuses it; a new face list drops it. */
export function clearNominalIndex() { faceIndex = null; edgeCache = null; }
function edgeGrid(faces: NominalFaceRef[]): EdgeGrid | null {
  const cell = 4;
  const recs: { id: number; e: CadCurve; tips: Vec3[] }[] = [];
  const bins = new Map<number, number[]>();
  const add = (idx: number, p: Vec3) => {
    const k = packCell(Math.floor(p[0] / cell), Math.floor(p[1] / cell), Math.floor(p[2] / cell));
    const a = bins.get(k);
    if (!a) bins.set(k, [idx]);
    else if (a[a.length - 1] !== idx) a.push(idx);
  };
  let seen = 0, circleCount = 0;
  for (const f of faces) for (const e of f.geom?.edges ?? []) {
    if ((++seen & 2047) === 0 && nominalStop()) return null;
    if (e.kind !== 'line' && e.kind !== 'circle') continue;
    if (e.kind === 'circle') circleCount++;
    const tips = edgeTips(e);
    const idx = recs.length;
    recs.push({ id: f.id, e, tips });
    for (const p of tips) add(idx, p);
  }
  if (nominalStop()) return null;
  gridBuilds++;
  const near = (p: Vec3, rad: number) => {
    const r = Math.max(0, Math.ceil(rad / cell));
    const ix = Math.floor(p[0] / cell), iy = Math.floor(p[1] / cell), iz = Math.floor(p[2] / cell);
    const hit = new Set<number>();
    for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) {
      const b = bins.get(packCell(ix + dx, iy + dy, iz + dz));
      if (b) for (let k = 0; k < b.length; k++) hit.add(b[k]);
    }
    return hit;
  };
  return { recs, hasCircles: circleCount >= 2, near };
}
const EMPTY_EDGES: EdgeGrid = { recs: [], hasCircles: false, near: () => new Set() };
function cachedEdges(faces: NominalFaceRef[]): EdgeGrid {
  const stamp = faceStamp(faces);
  if (edgeCache?.stamp === stamp) return edgeCache.grid;
  const grid = edgeGrid(faces);
  if (!grid) return EMPTY_EDGES;
  edgeCache = { stamp, grid };
  return grid;
}
/** Build the face and edge indexes once. Safe to call again; a repeat is free. */
export function indexNominalFaces(faces: NominalFaceRef[]) {
  ensureFaceIndex(faces);
  cachedEdges(faces);
}
export function slotAcross(faces: NominalFaceRef[], point: Vec3, edgeTol: number): { id: number; pick: NominalPick } | null {
  const g = cachedEdges(faces);
  if (g.recs.length < 4 || !g.hasCircles) return null;
  const seedTol = Math.max(edgeTol, 1.2);
  let seed = -1, bd = Infinity, seen = 0;
  for (const i of g.near(point, seedTol + 4)) {
    if ((++seen & 2047) === 0 && nominalStop()) return null;
    const e = g.recs[i].e;
    const d = e.kind === 'line' && e.a && e.b ? distSeg(point, e.a, e.b)
      : e.kind === 'circle' && e.center && e.normal && e.radius != null ? distCircle(point, e.center, e.normal, e.radius) : Infinity;
    if (d < bd) { bd = d; seed = i; }
  }
  if (seed < 0 || !(bd <= seedTol)) return null;
  const join = Math.max(2.5, Math.abs(edgeTol));
  // A tessellated cylinder can chain thousands of short edges. Stay near the click.
  const cap = Math.max(30, Math.abs(edgeTol) * 4);
  const nearClick = (tips: Vec3[]) => tips.some((p) => norm(sub(p, point)) <= cap);
  const used = new Set<number>([seed]);
  const qq = [seed];
  while (qq.length && used.size < 400) {
    if (nominalStop()) return null;
    const i = qq.pop()!;
    const cand = new Set<number>();
    for (const p of g.recs[i].tips) for (const j of g.near(p, join)) cand.add(j);
    for (const j of cand) {
      if (used.has(j) || !nearClick(g.recs[j].tips)) continue;
      const tb = g.recs[j].tips;
      if (g.recs[i].tips.some((p) => tb.some((r) => norm(sub(p, r)) <= join))) { used.add(j); qq.push(j); }
    }
  }
  const slot = detectSlot([...used].map((i) => g.recs[i].e));
  if (!slot || slotDist(point, slot) > Math.max(edgeTol, 1.5)) return null;
  return { id: g.recs[seed].id, pick: slotFit(slot) };
}
function surfaceFit(face: CadAnalytic, at: Vec3): FitResult | null {
  const n = unit(face.normal);
  if (face.type === 'Ebene') return planeFit(face.origin, n, at);
  if (face.type === 'Zylinder' && face.radius != null) {
    const t0 = face.t0 ?? 0, t1 = face.t1 ?? t0, mid = (t0 + t1) / 2;
    // Keep the face axis. canonical() would flip a downward axis and drop the stored orientation.
    return { type: 'Zylinder', center: add(face.origin, scale(n, mid)), normal: n, radius: face.radius, diameter: 2 * face.radius, length: Math.abs(t1 - t0) || face.radius, ...ZERO };
  }
  if (face.type === 'Kegel' && face.halfAngle != null && face.apex) {
    const d = n, t0 = face.t0 ?? 0, t1 = face.t1 ?? 0, tm = (t0 + t1) / 2;
    const r = Math.abs(tm * Math.tan(face.halfAngle));
    return { type: 'Kegel', center: add(face.apex, scale(d, tm)), normal: d, apex: face.apex, halfAngle: face.halfAngle, radius: r, diameter: 2 * r, length: Math.abs(t1 - t0), ...ZERO };
  }
  if (face.type === 'Kugel' && face.radius != null) {
    const nn = norm(sub(at, face.origin)) > 1e-9 ? unit(sub(at, face.origin)) : n;
    return { type: 'Kugel', center: face.origin, normal: nn, radius: face.radius, diameter: 2 * face.radius, ...ZERO };
  }
  if (face.type === 'Torus' && face.radius != null && face.minor != null)
    return { type: 'Torus', center: face.origin, normal: n, radius: face.radius, diameter: 2 * face.radius, minorRadius: face.minor, ...ZERO };
  if (face.type === 'NURBS')
    return { type: 'Freiformfläche', center: face.origin, normal: n, ...ZERO };
  return null;
}

export interface NominalPick { fit: FitResult; aux?: FitResult; /** NURBS: fit is only a frame until the face samples are fitted */ freeform?: boolean }

function nearestLine(face: CadAnalytic, point: Vec3): { e: CadCurve | null; d: number } {
  const lines = face.edges.filter((e) => e.kind === 'line' && e.a && e.b);
  let e: CadCurve | null = null, d = Infinity;
  for (const L of lines) { const dd = distSeg(point, L.a!, L.b!); if (dd < d) { d = dd; e = L; } }
  return { e, d };
}
/**
 * Analytic nominal under a hit on a CAD face.
 * Smart Detect: an edge hit (within edgeTol) is a curve — slot, circle or line.
 * A face hit is the analytic surface. Freeform is not an Auto result — only the explicit Freeform type.
 * Polyline is only the explicit Polyline type:
 * line segments joined while they stay tangent (G1), stopping at a corner.
 * An explicit type uses that geometry when the face has it.
 * `edgeTol < 0` means “this face, anywhere” for a line or a polyline (same as an explicit circle).
 */
export function curveProximity(face: CadAnalytic, point: Vec3): { circle: number; line: number; slot: number } {
  let circle = Infinity;
  for (const e of face.edges) {
    if (e.kind === 'circle' && e.center && e.normal && e.radius != null)
      circle = Math.min(circle, distCircle(point, e.center, e.normal, e.radius));
  }
  const slot = detectSlot(face.edges);
  const line = nearestLine(face, point);
  return { circle, line: line.e ? line.d : Infinity, slot: slot ? slotDist(point, slot) : Infinity };
}
const CURVE_WANT = new Set(['Kreis', 'Langloch', 'Linie', 'Linienzug']);
function isCurveGeom(t: string): boolean { return CURVE_WANT.has(t); }
function wantedDist(face: CadAnalytic, point: Vec3, want: string): number {
  const p = curveProximity(face, point);
  if (want === 'Kreis') return p.circle;
  if (want === 'Langloch') return p.slot;
  return p.line;
}
export interface NominalFaceRef { id: number; geom: CadAnalytic | null }
/**
 * Nominal under a pointer. Auto prefers a curve within `edgeTol` on the hit face, then on a
 * neighbour (the ray often lands beside the edge the finger covered). An explicit curve uses
 * the nearest match within `edgeTol`, and otherwise the hit face’s own geometry.
 * Surfaces and curves both return a pick the confirm step can commit.
 */
const packFace = (ix: number, iy: number, iz: number) => (ix * 73856093 ^ iy * 19349663 ^ iz * 83492791) | 0;
let faceIndex: { stamp: string; cell: number; bins: Map<number, number[]>; byId: Map<number, NominalFaceRef> } | null = null;
function faceStamp(faces: NominalFaceRef[]): string {
  const n = faces.length;
  const a = faces[0], b = faces[n - 1];
  return `${n}:${a?.id ?? 0}:${b?.id ?? 0}:${a?.geom?.edges?.length ?? 0}:${b?.geom?.edges?.length ?? 0}`;
}
/** Grid of edge and origin samples so a hover does not walk every face. */
function ensureFaceIndex(faces: NominalFaceRef[]): { cell: number; bins: Map<number, number[]>; byId: Map<number, NominalFaceRef> } {
  const stamp = faceStamp(faces);
  if (faceIndex && faceIndex.stamp === stamp) return faceIndex;
  const cell = 8;
  const bins = new Map<number, number[]>();
  const byId = new Map<number, NominalFaceRef>();
  const add = (id: number, p: Vec3) => {
    const k = packFace(Math.floor(p[0] / cell), Math.floor(p[1] / cell), Math.floor(p[2] / cell));
    const a = bins.get(k);
    if (!a) bins.set(k, [id]);
    else if (a[a.length - 1] !== id) a.push(id);
  };
  for (let i = 0; i < faces.length; i++) {
    const f = faces[i];
    if (!byId.has(f.id)) byId.set(f.id, f);
    const g = f.geom;
    if (g) add(f.id, g.origin);
  }
  faceIndex = { stamp, cell, bins, byId };
  return faceIndex;
}
/** Faces that own an edge or an origin near the pointer, plus the face under the pointer.
 *  The window is the picked face's own size, not a fixed 150 mm (that covers a 140 mm part entirely). */
export function facesNear(faces: NominalFaceRef[], hitId: number, point: Vec3, tol: number): NominalFaceRef[] {
  if (faces.length < 80) return faces;
  const ix = ensureFaceIndex(faces);
  const hitFace = ix.byId.get(hitId) ?? null;
  // Local to the click. A long cylinder's own diagonal is the whole part and must not be the window.
  const reach = Math.max(Math.abs(tol) * 2, 12);
  const r = Math.max(1, Math.ceil(reach / ix.cell));
  const hit = new Set<number>();
  if (hitId >= 0) hit.add(hitId);
  const x = Math.floor(point[0] / ix.cell), y = Math.floor(point[1] / ix.cell), z = Math.floor(point[2] / ix.cell);
  for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) {
    const bucket = ix.bins.get(packFace(x + dx, y + dy, z + dz));
    if (bucket) for (let k = 0; k < bucket.length; k++) hit.add(bucket[k]);
  }
  const edges = cachedEdges(faces);
  for (const i of edges.near(point, reach)) hit.add(edges.recs[i].id);
  const near: NominalFaceRef[] = [];
  for (const id of hit) {
    const f = ix.byId.get(id);
    if (f) near.push(f);
  }
  if (near.length) return near;
  return hitFace ? [hitFace] : [];
}
/** Curve tests on a dense face use the edges next to the pointer. The surface itself still comes from the analytic. */
function geomForPick(face: NominalFaceRef, point: Vec3, edgeTol: number, want: GeomType | 'auto'): CadAnalytic | null {
  const g0 = face.geom;
  if (!g0) return null;
  const nEdge = g0.edges?.length ?? 0;
  if (nEdge < 96 || edgeTol < 0 || !edgeCache) return g0;
  const rad = want === 'Linienzug'
    ? Math.max(30, Math.abs(edgeTol) * 4)
    : Math.max(Math.abs(edgeTol), 1.2) + 4;
  const edges: CadCurve[] = [];
  for (const i of edgeCache.grid.near(point, rad)) {
    const rec = edgeCache.grid.recs[i];
    if (rec.id === face.id) edges.push(rec.e);
  }
  return { ...g0, edges };
}
function nearestCurveAuto(face: CadAnalytic, point: Vec3, edgeTol: number): { pick: NominalPick; d: number } | null {
  if (face.type === 'Kugel' || face.type === 'Torus' || !face.edges.length) return null;
  let bestC: CadCurve | null = null, bestCD = Infinity;
  let bestL: CadCurve | null = null, bestLD = Infinity;
  let nCircle = 0, nLine = 0;
  for (let i = 0; i < face.edges.length; i++) {
    const e = face.edges[i];
    if (e.kind === 'circle' && e.center && e.normal && e.radius != null) {
      nCircle++;
      const d = distCircle(point, e.center, e.normal, e.radius);
      if (d < bestCD) { bestCD = d; bestC = e; }
    } else if (e.kind === 'line' && e.a && e.b) {
      nLine++;
      const d = distSeg(point, e.a, e.b);
      if (d < bestLD) { bestLD = d; bestL = e; }
    }
  }
  const slot = nCircle >= 2 && nLine >= 2 ? detectSlot(face.edges) : null;
  const slotD = slot ? slotDist(point, slot) : Infinity;
  const dMin = Math.min(bestCD, bestLD, slotD);
  if (!(dMin <= edgeTol)) return null;
  if (slot && slotD <= edgeTol && slotD <= bestCD + 0.5 && slotD <= bestLD + 0.5) return { pick: slotFit(slot), d: dMin };
  if (bestC && bestCD <= edgeTol && bestCD <= bestLD + 1e-6) return { pick: circleFit(bestC), d: dMin };
  if (bestL && bestLD <= edgeTol) return { pick: lineFit(bestL), d: dMin };
  return null;
}

export function nominalAtPointer(faces: NominalFaceRef[], hitId: number, point: Vec3, want: GeomType | 'auto', edgeTol: number): { id: number; pick: NominalPick } | null {
  const all = faces;
  if (all.length >= 80) indexNominalFaces(all);
  if (nominalStop()) return null;
  const nearFaces = faces.length >= 80 ? facesNear(faces, hitId, point, edgeTol) : faces;
  const hit = (faceIndex?.byId.get(hitId) ?? nearFaces.find((f) => f.id === hitId) ?? all.find((f) => f.id === hitId)) ?? null;
  const hitGeom = hit ? geomForPick(hit, point, edgeTol, want) : null;
  if (want === 'auto' || want === 'Langloch') {
    const across = slotAcross(all, point, edgeTol < 0 ? 1e6 : edgeTol);
    if (across && (want === 'Langloch' || across.pick.fit.type === 'Langloch')) return across;
  }
  if (want === 'auto') {
    const direct = hitGeom ? nominalFromCad(hitGeom, point, 'auto', edgeTol) : null;
    if (direct && isCurveGeom(direct.fit.type)) return { id: hitId, pick: direct };
    let best: { id: number; pick: NominalPick; d: number } | null = null;
    for (let i = 0; i < nearFaces.length; i++) {
      const f = nearFaces[i];
      if (f.id === hitId) continue;
      const geom = geomForPick(f, point, edgeTol, want);
      if (!geom) continue;
      const got = nearestCurveAuto(geom, point, edgeTol);
      if (!got) continue;
      if (!best || got.d < best.d) best = { id: f.id, pick: got.pick, d: got.d };
    }
    if (best) return { id: best.id, pick: best.pick };
    return direct && hit ? { id: hit.id, pick: direct } : null;
  }
  if (CURVE_WANT.has(want)) {
    let best: { id: number; pick: NominalPick; d: number } | null = null;
    for (let i = 0; i < nearFaces.length; i++) {
      const f = nearFaces[i];
      const geom = geomForPick(f, point, edgeTol, want);
      if (!geom) continue;
      const n = nominalFromCad(geom, point, want, edgeTol);
      if (!n) continue;
      const d = wantedDist(geom, point, want);
      if (!(d <= edgeTol)) continue;
      if (!best || d < best.d) best = { id: f.id, pick: n, d };
    }
    if (best) return { id: best.id, pick: best.pick };
    // A miss is a miss. The face under the cursor is not a circle, slot, line or polyline.
    return null;
  }
  const direct = hitGeom ? nominalFromCad(hitGeom, point, want, edgeTol) : null;
  return direct && hit ? { id: hit.id, pick: direct } : null;
}
export function nominalFromCad(face: CadAnalytic, point: Vec3, want: GeomType | 'auto', edgeTol: number): NominalPick | null {
  if (want === 'Punkt') return { fit: { type: 'Punkt', center: [point[0], point[1], point[2]], normal: unit(face.normal), ...ZERO } };
  if (want === 'Linienzug') return nominalPolyline(face, point, edgeTol);
  const circles = face.edges.filter((e) => e.kind === 'circle' && e.center && e.normal && e.radius != null);
  let best: CadCurve | null = null, bestD = Infinity;
  for (const e of circles) { const d = distCircle(point, e.center!, e.normal!, e.radius!); if (d < bestD) { bestD = d; best = e; } }
  const slot = detectSlot(face.edges);
  const slotD = slot ? slotDist(point, slot) : Infinity;
  const surf = surfaceFit(face, point);
  const seamOnly = face.type === 'Kugel' || face.type === 'Torus';
  const line = nearestLine(face, point);
  if (want === 'auto') {
    const edge = !seamOnly && ((slot && slotD <= edgeTol) || (best && bestD <= edgeTol) || (line.e && line.d <= edgeTol));
    if (edge) {
      if (slot && slotD <= edgeTol && slotD <= bestD + 0.5 && slotD <= line.d + 0.5) return slotFit(slot);
      if (best && bestD <= edgeTol && bestD <= line.d + 1e-6) return circleFit(best);
      if (line.e && line.d <= edgeTol) return lineFit(line.e);
      return null;
    }
    if (!surf || surf.type === 'Freiformfläche') return null;
    return { fit: surf };
  }
  if (want === 'Kreis') {
    if (!best) return null;
    if (edgeTol >= 0 && bestD > edgeTol) return null;
    return circleFit(best);
  }
  if (want === 'Langloch') {
    if (!slot) return null;
    if (edgeTol >= 0 && slotD > edgeTol) return null;
    return slotFit(slot);
  }
  if (want === 'Freiformfläche') return surf ? { fit: { ...surf, type: 'Freiformfläche' }, freeform: face.type === 'NURBS' || surf.type !== 'Freiformfläche' } : null;
  if (surf && surf.type === want) return { fit: surf };
  if (want === 'Linie') {
    if (!line.e) return null;
    // Negative tolerance: the face has a line, same as an explicit circle anywhere on its face.
    if (edgeTol < 0 || line.d <= edgeTol) return lineFit(line.e);
    return null;
  }
  return null;
}
/** Polyline along CAD edges: the hit segment, extended through tangent (G1) joints, stopped at a corner. */
export function nominalPolyline(face: CadAnalytic, point: Vec3, edgeTol: number): NominalPick | null {
  const lines = face.edges.filter((e) => e.kind === 'line' && e.a && e.b);
  let seedI = -1, bd = Infinity;
  for (let i = 0; i < lines.length; i++) { const d = distSeg(point, lines[i].a!, lines[i].b!); if (d < bd) { bd = d; seedI = i; } }
  if (seedI < 0 || (edgeTol >= 0 && bd > edgeTol)) return null;
  const ang = Math.cos((12 * Math.PI) / 180);
  const tol = Math.max(0.05, 0.002 * (lines[seedI].length || 1));
  const same = (p: Vec3, q: Vec3) => norm(sub(p, q)) < tol;
  /** Next segment leaving `from` along `dir` (away from the chain). Returns the far point. */
  const step = (from: Vec3, dir: Vec3, used: Set<number>): Vec3 | null => {
    for (let i = 0; i < lines.length; i++) {
      if (used.has(i)) continue;
      const e = lines[i], d = unit(sub(e.b!, e.a!));
      if (same(e.a!, from) && dot(d, dir) >= ang) { used.add(i); return e.b!; }
      if (same(e.b!, from) && dot(scale(d, -1), dir) >= ang) { used.add(i); return e.a!; }
    }
    return null;
  };
  const used = new Set<number>([seedI]);
  const seed = lines[seedI];
  const fwd: Vec3[] = [seed.b!];
  let from = seed.b!, dir = unit(sub(seed.b!, seed.a!));
  for (;;) { const n = step(from, dir, used); if (!n) break; dir = unit(sub(n, from)); from = n; fwd.push(n); }
  const back: Vec3[] = [seed.a!];
  from = seed.a!; dir = unit(sub(seed.a!, seed.b!));
  for (;;) { const n = step(from, dir, used); if (!n) break; dir = unit(sub(n, from)); from = n; back.push(n); }
  const pts = [...back.reverse(), ...fwd];
  const center = pts.reduce((s, q) => add(s, q), [0, 0, 0] as Vec3).map((v) => v / pts.length) as Vec3;
  const span = norm(sub(pts[pts.length - 1], pts[0]));
  return { fit: { type: 'Linienzug', center, normal: unit(face.normal), direction: span > 1e-9 ? unit(sub(pts[pts.length - 1], pts[0])) : [1, 0, 0], pts, length: span, ...ZERO } };
}
function lineFit(e: CadCurve): NominalPick {
  const a = e.a!, b = e.b!, d = unit(sub(b, a));
  const center = add(a, scale(d, norm(sub(b, a)) / 2));
  const dir = unit(d);
  const n = faceNormalForLine(e);
  return { fit: { type: 'Linie', center, normal: dir, direction: dir, length: norm(sub(b, a)), ...ZERO }, aux: { type: 'Ebene', center, normal: n, ...ZERO } };
}
function faceNormalForLine(e: CadCurve): Vec3 {
  const d = unit(sub(e.b!, e.a!));
  const up: Vec3 = Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  return unit([d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]]);
}

/** Search parameters for an extraction whose seed is the nominal, not a previous measured fit. */
export function nominalReexParams(fit: FitResult, maxDist = 1): ReexParams {
  const curve = fit.type === 'Kreis' || fit.type === 'Langloch' || fit.type === 'Linie';
  return normReex({
    maxDist, sigma: 3, sigmaOn: true, maxAngleDeg: 20, angleOn: true,
    margin: curve ? maxDist : 0, iterations: 5, fill: false, pointBound: false, frozen: null, frozenIdx: null,
  });
}
/**
 * Ist from a CAD nominal: same search region + fit as re-extract, seeded by the nominal
 * (and optional CAD face samples). Throws a clear error when the scan has nothing near the nominal.
 */
/** Distance from a point to the nominal curve, including height. A circle's in-plane residual ignores a measured feature that has moved along its axis. */
export function distanceToNominal(nominal: FitResult, p: Vec3): number {
  const curve = nominal.type === 'Kreis' || nominal.type === 'Langloch' || nominal.type === 'Linie' || nominal.type === 'Linienzug';
  const radial = Math.abs(signedDistance(nominal, p));
  if (!curve) return radial;
  const n = unit(nominal.normal?.length === 3 ? nominal.normal : [0, 0, 1]);
  const axial = Math.abs(dot(sub(p, nominal.center), n));
  return Math.hypot(axial, radial);
}

/** Points the extraction may use: near the nominal, never near a measured feature that has since moved. */
export function pointsNearNominal(nominal: FitResult, pts: Vec3[], maxDist: number): Vec3[] {
  return pts.filter((p) => distanceToNominal(nominal, p) <= maxDist);
}

/**
 * Measured size is implausible when it leaves the nominal by more than 0.3 mm
 * or by more than 15 %. The relative test is what catches a small radius
 * (0.60 mm against a 0.30 mm pin) that an absolute 0.3 mm gate misses.
 */
export function radiusGap(nominalR: number | undefined, measuredR: number | undefined): number | null {
  if (!(nominalR != null && nominalR > 0) || !(measuredR != null && measuredR > 0)) return null;
  const d = Math.abs(measuredR - nominalR);
  return d > 0.3 || d > 0.15 * nominalR ? d : null;
}

/**
 * Search distance for a sized feature. It is the user's max distance.
 * A tighter band dropped circles that sit slightly off the nominal. Points
 * that do not belong are removed by the robust refit, not by a special radius rule.
 */
export function sizedSearchDist(_nominalR: number | undefined, maxDist: number): number {
  return maxDist;
}

/** A circle or slot from CAD is a hole unless the nominal says it is a pin. A line is a pin (outer). */
export function defaultOrient(type: string): 'inner' | 'outer' {
  return type === 'Kreis' || type === 'Langloch' ? 'inner' : 'outer';
}

export interface CurveSideOpt {
  maxDist: number;
  band: number;
  ring: number;
  maxAngleDeg: number;
  orient: 'inner' | 'outer';
  /** When false, a point near the curve is kept even if its normal faces the other way. */
  ignoreSide?: boolean;
}

function axisOf(nominal: FitResult): Vec3 {
  return unit(nominal.normal?.length === 3 ? nominal.normal : [0, 0, 1]);
}

/**
 * A scan point belongs to the curve when it is close to the nominal plane (maxDist),
 * close to the curve in that plane (band), and its normal faces the hole or the pin.
 * Hole (inner): the normal points toward the axis. Pin (outer): the normal points away.
 * A missing normal skips only the side test.
 */
export function curvePointOk(nominal: FitResult, p: Vec3, normal: Vec3 | null, opt: CurveSideOpt): boolean {
  const axis = axisOf(nominal);
  const rel = sub(p, nominal.center);
  const along = dot(rel, axis);
  if (Math.abs(along) > opt.maxDist) return false;
  if (Math.abs(signedDistance(nominal, p)) > opt.band) return false;
  if (opt.ignoreSide) return true;
  if (!normal || norm(normal) < 1e-6) return true;
  const n = unit(normal);
  const nAxial = dot(n, axis);
  const nRad = sub(n, scale(axis, nAxial));
  const nRadLen = norm(nRad);
  // A normal along the axis belongs to the face, not to the hole or the pin wall.
  if (nRadLen < 0.25) return true;
  const radialVec = sub(rel, scale(axis, along));
  const radial = norm(radialVec);
  const away = radial > 1e-6 ? scale(radialVec, 1 / radial) : unit(nominal.direction ?? [1, 0, 0]);
  const outward = dot(scale(nRad, 1 / nRadLen), away);
  const agree = opt.orient === 'outer' ? outward : -outward;
  return agree >= Math.cos((Math.min(90, Math.max(0, opt.maxAngleDeg)) * Math.PI) / 180);
}

/** Support plane whose normal is the nominal normal. Only the offset along that normal is fitted. */
export function planeLockedToNormal(nominal: FitResult, pts: Vec3[]): FitResult {
  const axis = axisOf(nominal);
  let s = 0;
  for (const p of pts) s += dot(sub(p, nominal.center), axis);
  const off = pts.length ? s / pts.length : 0;
  return { type: 'Ebene', center: add(nominal.center, scale(axis, off)), normal: [axis[0], axis[1], axis[2]], rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: pts.length };
}

/** Split scan vertices into the support-plane ring and the feature points. The plane ignores the side test. */
export function splitCurveIndices(nominal: FitResult, positions: ArrayLike<number>, normals: ArrayLike<number> | null, indices: ArrayLike<number>, opt: CurveSideOpt): { feat: number[]; plane: number[] } {
  const axis = axisOf(nominal);
  const feat: number[] = [];
  const plane: number[] = [];
  for (let k = 0; k < indices.length; k++) {
    const i = indices[k];
    const p: Vec3 = [positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]];
    const rel = sub(p, nominal.center);
    const axial = Math.abs(dot(rel, axis));
    const inplane = Math.abs(signedDistance(nominal, p));
    if (axial <= opt.ring && inplane <= opt.band) plane.push(i);
    const n = normals ? [normals[3 * i], normals[3 * i + 1], normals[3 * i + 2]] as Vec3 : null;
    if (curvePointOk(nominal, p, n, opt)) feat.push(i);
  }
  return { feat, plane };
}

/** Refit a curve onto a support plane. A null plane means "fit the plane from these points". */
export function refitMeasuredCurve(nominal: FitResult, pts: Vec3[], plane: FitResult | null): FitResult {
  if (pts.length < 3) return nominal;
  const pl = plane && plane.type === 'Ebene' ? plane : fitPlane(pts);
  if (nominal.type === 'Linie' || nominal.type === 'Linienzug') {
    const line = fitOnAssignedPlane('Linie', pts, pl);
    return nominal.type === 'Linienzug' ? { ...line, type: 'Linienzug' } : line;
  }
  if (nominal.type === 'Langloch') return fitOnAssignedPlane('Langloch', pts, pl);
  if (nominal.type === 'Kreis') return fitOnAssignedPlane('Kreis', pts, pl);
  return nominal;
}

export function extractFromNominal(fit: FitResult, seed: Vec3[], pos: ArrayLike<number>, nrm: ArrayLike<number> | null, tris: ArrayLike<number> | null = null, aux: FitResult | null = null, maxDist = 1): ReexResult {
  const seedPts = seed.length ? seed : [fit.center];
  try {
    return reextract(fit, pos, nrm, new Uint32Array(0), nominalReexParams(fit, maxDist), seedPts, tris, aux);
  } catch (e: any) {
    const m = String(e?.message ?? e);
    if (m.includes('Too few points')) throw new Error('Too few scan points near the nominal. Align the scan to the CAD model first (same coordinate system). This prototype does not run an alignment.');
    throw e;
  }
}

export function samplePositions(positions: ArrayLike<number>, max = 240): Vec3[] {
  const n = Math.floor(positions.length / 3); if (!n) return [];
  const step = Math.max(1, Math.ceil(n / max)); const out: Vec3[] = [];
  for (let i = 0; i < n; i += step) out.push([positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]]);
  return out;
}

const ANALYTIC_SURF = new Set<string>(['Ebene', 'Zylinder', 'Kegel', 'Kugel', 'Torus']);

/**
 * Explicit Plane / Cylinder / Cone / Sphere / Torus only accepts a face of that
 * analytic type. A sphere or a cylinder is not a plane, even if a local patch
 * is nearly flat. NURBS (IGES splines) is not rejected here — the tessellation
 * fit still has to come out as the requested type.
 * Later, not in this release: fit some other solid through tessellated Soll
 * triangles of a face that is only a mesh (for example a sphere stored as triangles).
 */
export function explicitSurfaceRejected(want: GeomType | 'auto', faceType: string | null | undefined): boolean {
  if (want === 'auto' || !ANALYTIC_SURF.has(want)) return false;
  if (!faceType || !ANALYTIC_SURF.has(faceType)) return false;
  return faceType !== want;
}
/** Explicit analytic type with no matching fit: do not highlight and do not create. Auto is never a miss. */
export function explicitSurfaceMiss(want: GeomType | 'auto', fitType: string | null | undefined): boolean {
  if (want === 'auto' || !ANALYTIC_SURF.has(want)) return false;
  return fitType !== want;
}

function cloudExtent(p: Vec3[]): number {
  const mn: Vec3 = [Infinity, Infinity, Infinity], mx: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const q of p) for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], q[i]); mx[i] = Math.max(mx[i], q[i]); }
  return norm(sub(mx, mn));
}
/** A tessellated face is this analytic type when the residual stays inside the CAD chord (not a freeform shell). */
export function analyticAccept(fit: FitResult, extent: number): boolean {
  if (!ANALYTIC_SURF.has(fit.type) || !isFinite(fit.rms)) return false;
  const lim = Math.max(0.75, Math.min(1.25, 0.004 * Math.max(extent, 1)));
  if (fit.rms > lim) return false;
  const r = fit.radius ?? 0;
  if (fit.type === 'Zylinder' || fit.type === 'Kugel') {
    if (!(r > 0.2) || r > Math.max(4 * extent, 1)) return false;
  }
  if (fit.type === 'Kegel') {
    const ha = fit.halfAngle ?? 0;
    if (ha < 0.03 || ha > 1.35) return false;
  }
  if (fit.type === 'Torus') {
    const tube = fit.minorRadius ?? 0;
    if (!(r > 0.2) || !(tube > 0.15) || r > Math.max(4 * extent, 1) || tube > extent) return false;
  }
  return true;
}
function stripFit(f: FitResult): FitResult {
  const { residuals: _r, ...rest } = f;
  void _r;
  return rest;
}
/**
 * Fit a plane, cylinder, cone, sphere or torus through a face tessellation.
 * Auto never returns freeform: a face that is not one of those surfaces is null.
 * An explicit Freeform type is handled by the caller, not here.
 */
/** A NURBS / unsewn IGES face becomes a plane, cylinder, cone, sphere or torus when its samples lie on one. */
export function nurbsToAnalytic(points: Vec3[], normals: Vec3[], edges: CadCurve[] = [], loops?: Vec3[][]): CadAnalytic | null {
  const pick = analyticFromSamples(points, normals, 'auto');
  if (!pick || !ANALYTIC_SURF.has(pick.fit.type)) return null;
  const f = pick.fit;
  const base: CadAnalytic = { type: 'Ebene', origin: f.center, normal: unit(f.normal), edges, loops };
  if (f.type === 'Ebene') return base;
  if (f.type === 'Zylinder' && f.radius) {
    const L = Math.max(f.length ?? f.radius, 1e-3) / 2;
    return { ...base, type: 'Zylinder', radius: f.radius, t0: -L, t1: L };
  }
  if (f.type === 'Kegel' && f.apex && f.halfAngle != null) {
    return { ...base, type: 'Kegel', origin: f.apex, apex: f.apex, halfAngle: f.halfAngle, radius: f.radius, t0: 0, t1: f.length };
  }
  if (f.type === 'Kugel' && f.radius) return { ...base, type: 'Kugel', radius: f.radius };
  if (f.type === 'Torus' && f.radius && f.minorRadius != null) return { ...base, type: 'Torus', radius: f.radius, minor: f.minorRadius };
  return null;
}

export function analyticFromSamples(points: Vec3[], normals: Vec3[], want: GeomType | 'auto'): NominalPick | null {
  if (want === 'Freiformfläche' || want === 'Punkt' || want === 'Linie' || want === 'Kreis' || want === 'Langloch' || want === 'Linienzug') return null;
  if (points.length < 6) return null;
  const step = Math.max(1, Math.ceil(points.length / 320));
  const p: Vec3[] = [], n: Vec3[] = [];
  for (let i = 0; i < points.length; i += step) {
    p.push(points[i]);
    if (normals.length === points.length) n.push(normals[i]);
  }
  const ext = cloudExtent(p);
  const nn = n.length === p.length ? n : p.map(() => [0, 0, 1] as Vec3);
  try {
    if (want === 'auto') {
      const r = autoFit(p, nn);
      const pool = [r.best, ...r.candidates].filter((c) => analyticAccept(c, ext));
      if (!pool.length) return null;
      const best = analyticAccept(r.best, ext) ? r.best : pool.reduce((a, b) => (a.rms <= b.rms ? a : b));
      return { fit: stripFit(best) };
    }
    if (!ANALYTIC_SURF.has(want)) return null;
    const fit = fitType(want, p, nn, false);
    if (!analyticAccept(fit, ext)) return null;
    return { fit: stripFit(fit) };
  } catch { return null; }
}

export interface TessFace { id: number; geom: CadAnalytic | null; positions?: ArrayLike<number>; normals?: ArrayLike<number> }
const surfaceMemo = new Map<string, NominalPick | null>();
function sampleCloud(positions: ArrayLike<number>, normals: ArrayLike<number> | undefined, max = 320): { p: Vec3[]; n: Vec3[] } {
  const nPts = Math.floor(positions.length / 3);
  if (!nPts) return { p: [], n: [] };
  const step = Math.max(1, Math.ceil(nPts / max));
  const p: Vec3[] = [], n: Vec3[] = [];
  const hasN = !!normals && normals.length >= positions.length;
  for (let i = 0; i < nPts; i += step) {
    p.push([positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]]);
    if (hasN) n.push([normals![3 * i] || 0, normals![3 * i + 1] || 0, normals![3 * i + 2] || 1]);
  }
  return { p, n };
}
/**
 * Nominal or measured geometry for one CAD hit.
 * Curves stay on edges. Surfaces that OpenCascade stored as NURBS are fitted through the tessellation.
 * Auto does not offer Freeform. Point is the hit itself, on any face.
 */
/** Middle dimension of a face (a flat face ignores its thickness). Used so a finger window cannot eat a whole wall. */
export function faceSpan(positions?: ArrayLike<number>): number {
  if (!positions || positions.length < 9) return 0;
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  const step = Math.max(1, Math.floor(positions.length / 3 / 80));
  for (let i = 0; i < positions.length / 3; i += step) for (let k = 0; k < 3; k++) {
    const v = positions[3 * i + k]; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v;
  }
  const s = [0, 1, 2].map((k) => mx[k] - mn[k]).sort((a, b) => a - b);
  return s[1] || 0;
}
/** Auto keeps an edge band, but not so wide that the middle of a small face becomes a curve. */
export function cappedEdgeTol(edgeTol: number, span: number, auto = false): number {
  const tol = auto ? edgeTol * 1.4 : edgeTol;
  if (!(span > 1) || !(tol > 0)) return tol;
  const frac = auto ? 0.42 : 0.28;
  const floor = auto ? 1.2 : 0.6;
  return Math.min(tol, Math.max(floor, span * frac));
}
export function nominalOnCad(faces: TessFace[], hitId: number, point: Vec3, want: GeomType | 'auto', edgeTol: number, hitNormal?: Vec3): { id: number; pick: NominalPick } | null {
  // A point is the cursor. Curves and surfaces must not take this pick.
  if (want === 'Punkt') {
    const face = faces.find((f) => f.id === hitId);
    const n = hitNormal && norm(hitNormal) > 1e-9 ? hitNormal : (face?.geom?.normal ?? [0, 0, 1]);
    return { id: hitId, pick: { fit: { type: 'Punkt', center: [point[0], point[1], point[2]], normal: unit(n), ...ZERO } } };
  }
  const face0 = faces.find((f) => f.id === hitId);
  if (explicitSurfaceRejected(want, face0?.geom?.type)) return null;
  const tol = want === 'auto' ? cappedEdgeTol(edgeTol, faceSpan(face0?.positions), true) : edgeTol;
  const found = nominalAtPointer(faces.map((f) => ({ id: f.id, geom: f.geom })), hitId, point, want, tol);
  if (found && !found.pick.freeform) return found;
  if (want === 'Freiformfläche') return found;
  if (want === 'Linie' || want === 'Kreis' || want === 'Langloch' || want === 'Linienzug') return found;
  const face = faces.find((f) => f.id === hitId);
  if (!face?.positions || face.positions.length < 9) return want === 'auto' ? null : found;
  const key = `${hitId}|${want}|${face.positions.length}|${face.positions[0] ?? 0}|${face.positions[face.positions.length - 1] ?? 0}`;
  const cloud = sampleCloud(face.positions, face.normals);
  if (!surfaceMemo.has(key)) surfaceMemo.set(key, analyticFromSamples(cloud.p, cloud.n, want === 'auto' ? 'auto' : want));
  const fitted = surfaceMemo.get(key) ?? null;
  if (fitted && want !== 'auto' && ANALYTIC_SURF.has(want)) {
    // NURBS: accept only when the face classifies as the requested surface.
    // Fitting a different solid from the triangles (a sphere that is only a mesh) stays out of scope.
    if (!face.geom || face.geom.type === 'NURBS') {
      const auto = analyticFromSamples(cloud.p, cloud.n, 'auto');
      if (auto && ANALYTIC_SURF.has(auto.fit.type) && auto.fit.type !== want) return null;
    }
    if (fitted.fit.type !== want) return null;
  }
  if (fitted) return { id: hitId, pick: fitted };
  return want === 'auto' ? null : (found?.pick.freeform ? null : found);
}
