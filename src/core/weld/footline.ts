// Phase A: Foot line from CAD face A ∩ face B (or mesh polyline), offset curves,
// open nominal bridging surface, and Scan-to-CAD color-map exclusion mask.
import type { CadAnalytic } from '../../cad/analytic';
import { add, cross, dot, norm, scale, sub, unit, type Vec3 } from '../linalg';
import type { FootLine, FootStation, NominalBridge, WeldType } from './types';

export interface WeldCadFaceInput {
  id: number;
  geom?: CadAnalytic | null;
  positions: ArrayLike<number>;
  indices?: ArrayLike<number>;
  loops?: Vec3[][];
}

function sampleFacePoints(f: WeldCadFaceInput, max = 400): Vec3[] {
  const out: Vec3[] = [];
  if (f.loops?.length) {
    for (const L of f.loops) for (const p of L) out.push([p[0], p[1], p[2]]);
  }
  const n = Math.floor(f.positions.length / 3);
  if (n > 0) {
    const step = Math.max(1, Math.ceil(n / max));
    for (let i = 0; i < n; i += step) {
      out.push([f.positions[3 * i], f.positions[3 * i + 1], f.positions[3 * i + 2]]);
    }
  }
  return out;
}

function faceCentroid(pts: Vec3[], fallback: Vec3): Vec3 {
  if (!pts.length) return fallback;
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < pts.length; i++) { x += pts[i][0]; y += pts[i][1]; z += pts[i][2]; }
  return [x / pts.length, y / pts.length, z / pts.length];
}

/** Estimate plane normal from face analytic geometry or tessellation PCA fallback. */
function faceNormalAt(f: WeldCadFaceInput, p: Vec3): Vec3 {
  const g = f.geom;
  if (g) {
    const n = unit(g.normal);
    if (g.type === 'Ebene') return n;
    if (g.type === 'Zylinder') {
      const w = sub(p, g.origin);
      const rad = sub(w, scale(n, dot(w, n)));
      return norm(rad) > 1e-6 ? unit(rad) : n;
    }
    if (g.type === 'Kugel') {
      const w = sub(p, g.origin);
      return norm(w) > 1e-6 ? unit(w) : n;
    }
    if (g.type === 'Kegel' && g.apex && g.halfAngle != null) {
      const w = sub(p, g.apex);
      const ax = dot(w, n);
      const rad = sub(w, scale(n, ax));
      const ru = norm(rad) > 1e-6 ? unit(rad) : ([1, 0, 0] as Vec3);
      return unit(add(scale(ru, Math.cos(g.halfAngle)), scale(n, -Math.sin(g.halfAngle))));
    }
    return n;
  }
  // Fallback: first non-degenerate triangle normal
  const pos = f.positions, ix = f.indices;
  if (ix && ix.length >= 3) {
    for (let i = 0; i + 2 < ix.length; i += 3) {
      const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3;
      const u: Vec3 = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]];
      const v: Vec3 = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]];
      const cr = cross(u, v);
      if (norm(cr) > 1e-8) return unit(cr);
    }
  }
  return [0, 0, 1];
}

/** Project a point onto the plane defined by (origin, normal). */
function projectPlane(p: Vec3, o: Vec3, n: Vec3): Vec3 {
  return sub(p, scale(n, dot(sub(p, o), n)));
}

/** Resample an ordered 3D polyline uniformly at spacing `stepMm`. */
export function resamplePolyline(pts: Vec3[], stepMm = 2.0): { pts: Vec3[]; s: number[]; total: number; closed: boolean } {
  if (pts.length < 2) return { pts: pts.slice(), s: pts.map(() => 0), total: 0, closed: false };
  const clean: Vec3[] = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    if (norm(sub(pts[i], clean[clean.length - 1])) > 1e-5) clean.push(pts[i]);
  }
  if (clean.length < 2) return { pts: clean, s: [0], total: 0, closed: false };
  const closed = clean.length >= 4 && norm(sub(clean[0], clean[clean.length - 1])) < Math.max(1.5, stepMm * 1.5);
  const cum: number[] = [0];
  for (let i = 1; i < clean.length; i++) cum.push(cum[i - 1] + norm(sub(clean[i], clean[i - 1])));
  const total = cum[cum.length - 1];
  if (total < 1e-6) return { pts: clean, s: cum, total: 0, closed };
  const step = Math.max(0.25, stepMm);
  const count = Math.max(2, Math.round(total / step) + 1);
  const outPts: Vec3[] = [];
  const outS: number[] = [];
  let seg = 0;
  for (let k = 0; k < count; k++) {
    const targetS = k === count - 1 ? total : (k * total) / (count - 1);
    while (seg + 1 < cum.length - 1 && cum[seg + 1] < targetS) seg++;
    const segLen = Math.max(1e-9, cum[seg + 1] - cum[seg]);
    const frac = Math.max(0, Math.min(1, (targetS - cum[seg]) / segLen));
    const a = clean[seg], b = clean[seg + 1];
    outPts.push([
      a[0] + (b[0] - a[0]) * frac,
      a[1] + (b[1] - a[1]) * frac,
      a[2] + (b[2] - a[2]) * frac,
    ]);
    outS.push(targetS);
  }
  return { pts: outPts, s: outS, total, closed };
}

/** Build consistent station frames (tangent, plate normals, outward plate directions, bisector). */
function buildStations(
  pts: Vec3[],
  sVals: number[],
  faceA: WeldCadFaceInput | null,
  faceB: WeldCadFaceInput | null,
  centA: Vec3,
  centB: Vec3,
  weldType: WeldType,
  fallbackNormal: Vec3 = [0, 0, 1],
): FootStation[] {
  const n = pts.length;
  const stations: FootStation[] = new Array(n);
  let prevDirA: Vec3 | null = null;
  let prevDirB: Vec3 | null = null;
  let prevNA: Vec3 | null = null;
  let prevNB: Vec3 | null = null;

  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const pPrev = pts[Math.max(0, i - 1)];
    const pNext = pts[Math.min(n - 1, i + 1)];
    let t = sub(pNext, pPrev);
    t = norm(t) > 1e-9 ? unit(t) : ([1, 0, 0] as Vec3);

    let nA = faceA ? faceNormalAt(faceA, p) : fallbackNormal;
    let nB = faceB ? faceNormalAt(faceB, p) : fallbackNormal;
    // Remove any component along tangent t so normals stay strictly in the cross-section plane.
    const nAProj = sub(nA, scale(t, dot(nA, t)));
    if (norm(nAProj) > 1e-6) nA = unit(nAProj);
    const nBProj = sub(nB, scale(t, dot(nB, t)));
    if (norm(nBProj) > 1e-6) nB = unit(nBProj);

    // Direction along plate A away from foot line toward plate A's interior centroid.
    let rawA = sub(centA, p);
    rawA = sub(rawA, scale(t, dot(rawA, t)));
    rawA = sub(rawA, scale(nA, dot(rawA, nA)));
    let dirA: Vec3;
    if (norm(rawA) > 1e-5) {
      dirA = unit(rawA);
    } else {
      const cA = cross(nA, t);
      dirA = norm(cA) > 1e-6 ? unit(cA) : ([1, 0, 0] as Vec3);
    }

    let rawB = sub(centB, p);
    rawB = sub(rawB, scale(t, dot(rawB, t)));
    rawB = sub(rawB, scale(nB, dot(rawB, nB)));
    let dirB: Vec3;
    if (norm(rawB) > 1e-5) {
      dirB = unit(rawB);
    } else {
      const cB = cross(t, nB);
      dirB = norm(cB) > 1e-6 ? unit(cB) : ([-dirA[0], -dirA[1], -dirA[2]] as Vec3);
    }

    // For a butt weld where both faces are coplanar, orient both normals to the same weld-face side
    // and ensure dirA and dirB point opposite ways across the joint.
    if (weldType === 'butt') {
      if (dot(nA, nB) < 0) nB = [-nB[0], -nB[1], -nB[2]];
      if (dot(dirA, dirB) > 0) dirB = [-dirA[0], -dirA[1], -dirA[2]];
    } else {
      // Fillet weld: orient nA so it points toward plate B's interior (into the corner pocket)
      // and nB so it points toward plate A's interior!
      if (dot(nA, dirB) < 0) nA = [-nA[0], -nA[1], -nA[2]];
      if (dot(nB, dirA) < 0) nB = [-nB[0], -nB[1], -nB[2]];
    }

    // Enforce smooth frame continuity along curved seams.
    if (prevDirA && dot(dirA, prevDirA) < 0) dirA = [-dirA[0], -dirA[1], -dirA[2]];
    if (prevDirB && dot(dirB, prevDirB) < 0) dirB = [-dirB[0], -dirB[1], -dirB[2]];
    if (prevNA && dot(nA, prevNA) < 0) nA = [-nA[0], -nA[1], -nA[2]];
    if (prevNB && dot(nB, prevNB) < 0) nB = [-nB[0], -nB[1], -nB[2]];
    prevDirA = dirA; prevDirB = dirB; prevNA = nA; prevNB = nB;

    const bisRaw = weldType === 'butt' ? add(nA, nB) : add(dirA, dirB);
    const bisect = norm(bisRaw) > 1e-6 ? unit(bisRaw) : nA;
    const cosAng = Math.max(-1, Math.min(1, dot(dirA, dirB)));
    const plateAngle = Math.acos(cosAng);

    stations[i] = { p, s: sVals[i], t, nA, nB, dirA, dirB, bisect, plateAngle };
  }
  return stations;
}

/**
 * Compute the foot line from two CAD faces (Phase A, W1).
 * Handles planar T-joints/corner joints/butt joints analytically AND curved seams
 * (e.g. cylinder-plane) via closest boundary-chain intersection.
 */
export function footLineFromCadFaces(
  faceA: WeldCadFaceInput,
  faceB: WeldCadFaceInput,
  weldType: WeldType,
  stepMm = 2.0,
): FootLine {
  const ptsA = sampleFacePoints(faceA);
  const ptsB = sampleFacePoints(faceB);
  const centA = faceCentroid(ptsA, faceA.geom?.origin ?? [0, 0, 0]);
  const centB = faceCentroid(ptsB, faceB.geom?.origin ?? [0, 0, 0]);

  const gA = faceA.geom, gB = faceB.geom;
  // Case 1: Analytic Plane ∩ Plane (non-parallel) — exact intersection line clipped to shared overlap!
  if (gA?.type === 'Ebene' && gB?.type === 'Ebene') {
    const n1 = unit(gA.normal), n2 = unit(gB.normal);
    const dir = cross(n1, n2);
    const dLen = norm(dir);
    if (dLen > 0.05) {
      const u = scale(dir, 1 / dLen);
      // Point on both planes: solve n1·x = d1, n2·x = d2, u·x = 0 via 2x2 Gram matrix.
      const d1 = dot(n1, gA.origin), d2 = dot(n2, gB.origin);
      const n12 = dot(n1, n2);
      const det = 1 - n12 * n12;
      const c1 = (d1 - d2 * n12) / det;
      const c2 = (d2 - d1 * n12) / det;
      const lineOrigin = add(scale(n1, c1), scale(n2, c2));

      // Clip to the overlapping extent of faceA and faceB along u.
      const spanOf = (pts: Vec3[]) => {
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < pts.length; i++) {
          const t = dot(sub(pts[i], lineOrigin), u);
          if (t < lo) lo = t;
          if (t > hi) hi = t;
        }
        return [lo, hi] as [number, number];
      };
      const [a0, a1] = spanOf(ptsA);
      const [b0, b1] = spanOf(ptsB);
      let s0 = Math.max(a0, b0), s1 = Math.min(a1, b1);
      if (!(s1 > s0 + 0.1)) {
        // Faces do not overlap cleanly along u: use the shorter face span.
        s0 = (a1 - a0 <= b1 - b0) ? a0 : b0;
        s1 = (a1 - a0 <= b1 - b0) ? a1 : b1;
      }
      const p0 = add(lineOrigin, scale(u, s0));
      const p1 = add(lineOrigin, scale(u, s1));
      const res = resamplePolyline([p0, p1], stepMm);
      const stations = buildStations(res.pts, res.s, faceA, faceB, centA, centB, weldType);
      const avgAng = stations.reduce((acc, st) => acc + st.plateAngle, 0) / Math.max(1, stations.length);
      return { stations, totalLength: res.total, closed: false, plateAngleDeg: (avgAng * 180) / Math.PI };
    }
  }

  // Case 2: Coplanar butt joint OR curved face intersection (e.g., cylinder ∩ plane, NURBS).
  // Collect boundary points of faceA that lie close to faceB (and project onto shared interface).
  const bA = (faceA.loops?.length ? faceA.loops.flat() : ptsA);
  const bB = (faceB.loops?.length ? faceB.loops.flat() : ptsB);
  const nearPts: { p: Vec3; d: number }[] = [];
  for (let i = 0; i < bA.length; i++) {
    const p = bA[i];
    let bd = Infinity;
    let bestQ = bB[0];
    for (let j = 0; j < bB.length; j++) {
      const q = bB[j];
      const d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      if (d < bd) { bd = d; bestQ = q; }
    }
    if (bestQ && bd < Infinity) {
      nearPts.push({ p: [(p[0] + bestQ[0]) * 0.5, (p[1] + bestQ[1]) * 0.5, (p[2] + bestQ[2]) * 0.5], d: bd });
    }
  }
  if (nearPts.length < 2) throw new Error('The two CAD faces do not share a detectable seam interface.');
  nearPts.sort((x, y) => x.d - y.d);
  const minD = nearPts[0].d;
  const tol = Math.max(minD * 2.5 + 1.0, 2.0);
  const seamCloud = nearPts.filter((x) => x.d <= tol).map((x) => x.p);
  if (seamCloud.length < 2) throw new Error('Too few shared interface points between the two CAD faces.');

  // Order seamCloud by nearest-neighbor chaining starting from an endpoint.
  const ordered = orderCurvePoints(seamCloud);
  const res = resamplePolyline(ordered, stepMm);
  const stations = buildStations(res.pts, res.s, faceA, faceB, centA, centB, weldType);
  const avgAng = stations.reduce((acc, st) => acc + st.plateAngle, 0) / Math.max(1, stations.length);
  return { stations, totalLength: res.total, closed: res.closed, plateAngleDeg: (avgAng * 180) / Math.PI };
}

/** Order an unordered cloud of points along a curve via farthest-endpoint + greedy nearest-neighbor walk. */
function orderCurvePoints(pts: Vec3[]): Vec3[] {
  if (pts.length <= 2) return pts.slice();
  // Deduplicate very close points first.
  const uniq: Vec3[] = [];
  for (const p of pts) {
    if (!uniq.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.15)) uniq.push(p);
  }
  if (uniq.length <= 2) return uniq;
  // Find an extreme endpoint by two-pass farthest-point search.
  let far = 0, bestD = -1;
  for (let i = 1; i < uniq.length; i++) {
    const d = norm(sub(uniq[i], uniq[0]));
    if (d > bestD) { bestD = d; far = i; }
  }
  const used = new Uint8Array(uniq.length);
  const chain: Vec3[] = [uniq[far]];
  used[far] = 1;
  let cur = far;
  for (let step = 1; step < uniq.length; step++) {
    let next = -1, nd = Infinity;
    for (let i = 0; i < uniq.length; i++) {
      if (used[i]) continue;
      const d = norm(sub(uniq[i], uniq[cur]));
      if (d < nd) { nd = d; next = i; }
    }
    if (next < 0) break;
    used[next] = 1;
    chain.push(uniq[next]);
    cur = next;
  }
  return chain;
}

/** Build a FootLine directly from a user-drawn mesh polyline (no CAD required). */
export function footLineFromPolyline(
  points: Vec3[],
  weldType: WeldType,
  stepMm = 2.0,
  surfaceNormal: Vec3 = [0, 0, 1],
): FootLine {
  if (points.length < 2) throw new Error('Draw at least 2 points along the weld seam.');
  const res = resamplePolyline(points, stepMm);
  const n0 = norm(surfaceNormal) > 1e-6 ? unit(surfaceNormal) : ([0, 0, 1] as Vec3);
  const mid = res.pts[(res.pts.length / 2) | 0];
  const t0 = res.pts.length >= 2 ? unit(sub(res.pts[1], res.pts[0])) : ([1, 0, 0] as Vec3);
  const side = norm(cross(n0, t0)) > 1e-6 ? unit(cross(n0, t0)) : ([0, 1, 0] as Vec3);
  const centA = add(mid, scale(side, 20));
  const centB = add(mid, scale(side, -20));
  const stations = buildStations(res.pts, res.s, null, null, centA, centB, weldType, n0);
  const avgAng = stations.reduce((acc, st) => acc + st.plateAngle, 0) / Math.max(1, stations.length);
  return { stations, totalLength: res.total, closed: res.closed, plateAngleDeg: (avgAng * 180) / Math.PI };
}

/**
 * Build the Phase A open nominal bridging surface between the offset curves on plate A and plate B.
 * For a fillet weld, this is an open diagonal face connecting (p + offsetA*dirA) to (p + offsetB*dirB).
 * For a butt weld, it bridges smoothly across the seam corridor.
 */
export function buildNominalBridge(
  footLine: FootLine,
  offsetA: number,
  offsetB: number,
  weldType: WeldType,
): NominalBridge {
  const sts = footLine.stations;
  const m = sts.length;
  const oA = Math.max(0.5, offsetA);
  const oB = Math.max(0.5, offsetB);
  const offsetCurveA: Vec3[] = new Array(m);
  const offsetCurveB: Vec3[] = new Array(m);

  // 3 vertices per station across the bridge (edgeA, mid, edgeB) so butt welds can carry a slight crown if needed.
  const cols = 3;
  const positions = new Float32Array(m * cols * 3);
  for (let i = 0; i < m; i++) {
    const st = sts[i];
    const pA = add(st.p, scale(st.dirA, oA));
    const pB = add(st.p, scale(st.dirB, oB));
    const pMid = weldType === 'butt'
      ? add(scale(add(pA, pB), 0.5), scale(st.bisect, 0.0))
      : scale(add(pA, pB), 0.5);
    offsetCurveA[i] = pA;
    offsetCurveB[i] = pB;
    const base = i * cols * 3;
    positions[base] = pA[0]; positions[base + 1] = pA[1]; positions[base + 2] = pA[2];
    positions[base + 3] = pMid[0]; positions[base + 4] = pMid[1]; positions[base + 5] = pMid[2];
    positions[base + 6] = pB[0]; positions[base + 7] = pB[1]; positions[base + 8] = pB[2];
  }

  const quads = Math.max(0, m - 1) * (cols - 1);
  const indices = new Uint32Array(quads * 6);
  let w = 0;
  for (let i = 0; i < m - 1; i++) {
    for (let c = 0; c < cols - 1; c++) {
      const v00 = i * cols + c;
      const v01 = v00 + 1;
      const v10 = (i + 1) * cols + c;
      const v11 = v10 + 1;
      indices[w++] = v00; indices[w++] = v10; indices[w++] = v11;
      indices[w++] = v00; indices[w++] = v11; indices[w++] = v01;
    }
  }
  return { positions, indices, offsetCurveA, offsetCurveB };
}

/**
 * Mark scan vertices lying inside the weld seam corridor (for Scan-to-CAD color-map suppression, W4).
 * Returns a Uint8Array mask (1 = inside weld corridor, 0 = outside).
 */
export function weldCorridorMask(
  scanPositions: Float32Array,
  footLine: FootLine,
  offsetA: number,
  offsetB: number,
  padMm = 1.0,
): Uint8Array {
  const n = (scanPositions.length / 3) | 0;
  const mask = new Uint8Array(n);
  const sts = footLine.stations;
  if (!n || sts.length < 2) return mask;

  const rMax = Math.max(offsetA, offsetB) + padMm;
  const rMax2 = rMax * rMax;

  // Compute global AABB around the foot line + rMax for fast O(1) rejection of distant scan vertices.
  let x0 = Infinity, y0 = Infinity, z0 = Infinity;
  let x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < sts.length; i++) {
    const p = sts[i].p;
    if (p[0] < x0) x0 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[2] < z0) z0 = p[2];
    if (p[0] > x1) x1 = p[0]; if (p[1] > y1) y1 = p[1]; if (p[2] > z1) z1 = p[2];
  }
  x0 -= rMax; y0 -= rMax; z0 -= rMax;
  x1 += rMax; y1 += rMax; z1 += rMax;

  // Pre-pack foot segments for fast point-to-segment projection.
  const m = sts.length - 1;
  const ax = new Float32Array(m), ay = new Float32Array(m), az = new Float32Array(m);
  const bx = new Float32Array(m), by = new Float32Array(m), bz = new Float32Array(m);
  const invL2 = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    const a = sts[i].p, b = sts[i + 1].p;
    ax[i] = a[0]; ay[i] = a[1]; az[i] = a[2];
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    bx[i] = dx; by[i] = dy; bz[i] = dz;
    const l2 = dx * dx + dy * dy + dz * dz;
    invL2[i] = l2 > 1e-12 ? 1 / l2 : 0;
  }

  for (let v = 0; v < n; v++) {
    const v3 = v * 3;
    const px = scanPositions[v3], py = scanPositions[v3 + 1], pz = scanPositions[v3 + 2];
    if (px < x0 || px > x1 || py < y0 || py > y1 || pz < z0 || pz > z1) continue;
    for (let i = 0; i < m; i++) {
      const dx = px - ax[i], dy = py - ay[i], dz = pz - az[i];
      let t = (dx * bx[i] + dy * by[i] + dz * bz[i]) * invL2[i];
      if (t < 0) t = 0; else if (t > 1) t = 1;
      const rx = dx - bx[i] * t, ry = dy - by[i] * t, rz = dz - bz[i] * t;
      if (rx * rx + ry * ry + rz * rz <= rMax2) {
        mask[v] = 1;
        break;
      }
    }
  }
  return mask;
}

/** Helper to project a 3D point onto plane (origin, normal) — re-exported for section analysis. */
export { projectPlane };
