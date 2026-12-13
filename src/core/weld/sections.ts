// Phase A (length & gap detection) + Phase B (fast corridor-indexed cross-section slicing
// and 2D weld metrology for fillet and butt welds).
import { add, cross, dot, norm, scale, sub, unit, type Vec3 } from '../linalg';
import type {
  FootLine,
  FootStation,
  Line2D,
  SectionProfile2D,
  WeldGap,
  WeldPresence,
  WeldSection,
  WeldSpec,
} from './types';

export interface ScanMeshInput {
  positions: Float32Array;
  indices: Uint32Array;
}

interface CorridorIndex {
  binStep: number;
  nBins: number;
  /** Triangle indices (into scan.indices / 3) per arc-length bin, or vertex indices when point cloud. */
  bins: Uint32Array[];
  isMesh: boolean;
}

/**
 * Filter scan triangles (or points) to the weld corridor in a single linear pass and bin by arc-length s.
 * Slicing 125+ sections on a 3M-triangle scan then touches only ~300 local triangles per section.
 */
function buildCorridorIndex(scan: ScanMeshInput, footLine: FootLine, reach: number): CorridorIndex {
  const sts = footLine.stations;
  const total = Math.max(footLine.totalLength, 1);
  const binStep = Math.max(2.0, reach * 0.5);
  const nBins = Math.max(1, Math.ceil(total / binStep) + 1);
  const pos = scan.positions;
  const ix = scan.indices;
  const isMesh = ix.length >= 3;

  let gx0 = Infinity, gy0 = Infinity, gz0 = Infinity;
  let gx1 = -Infinity, gy1 = -Infinity, gz1 = -Infinity;
  for (let i = 0; i < sts.length; i++) {
    const p = sts[i].p;
    if (p[0] < gx0) gx0 = p[0]; if (p[1] < gy0) gy0 = p[1]; if (p[2] < gz0) gz0 = p[2];
    if (p[0] > gx1) gx1 = p[0]; if (p[1] > gy1) gy1 = p[1]; if (p[2] > gz1) gz1 = p[2];
  }
  const pad = reach + 2.0;
  gx0 -= pad; gy0 -= pad; gz0 -= pad;
  gx1 += pad; gy1 += pad; gz1 += pad;

  const m = Math.max(1, sts.length - 1);
  const ax = new Float32Array(m), ay = new Float32Array(m), az = new Float32Array(m);
  const bx = new Float32Array(m), by = new Float32Array(m), bz = new Float32Array(m);
  const s0A = new Float32Array(m), segLenA = new Float32Array(m), invL2 = new Float32Array(m);
  for (let i = 0; i < m; i++) {
    const a = sts[i].p, b = sts[Math.min(i + 1, sts.length - 1)].p;
    ax[i] = a[0]; ay[i] = a[1]; az[i] = a[2];
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    bx[i] = dx; by[i] = dy; bz[i] = dz;
    const l2 = dx * dx + dy * dy + dz * dz;
    s0A[i] = sts[i].s;
    segLenA[i] = Math.sqrt(l2);
    invL2[i] = l2 > 1e-12 ? 1 / l2 : 0;
  }

  const reach2 = pad * pad;
  const buckets: number[][] = Array.from({ length: nBins }, () => []);

  // Fast path: check if foot line is straight (within 0.1 mm of chord p0 -> pLast) for O(1) projection.
  const p0 = sts[0].p, pLast = sts[sts.length - 1].p;
  const cdx = pLast[0] - p0[0], cdy = pLast[1] - p0[1], cdz = pLast[2] - p0[2];
  const chordLen2 = cdx * cdx + cdy * cdy + cdz * cdz;
  const chordLen = Math.sqrt(chordLen2);
  let isStraight = chordLen > 1e-6 && !footLine.closed;
  if (isStraight) {
    const invC2 = 1 / chordLen2;
    for (let i = 1; i < sts.length - 1; i++) {
      const p = sts[i].p;
      const dx = p[0] - p0[0], dy = p[1] - p0[1], dz = p[2] - p0[2];
      const t = (dx * cdx + dy * cdy + dz * cdz) * invC2;
      const rx = dx - cdx * t, ry = dy - cdy * t, rz = dz - cdz * t;
      if (rx * rx + ry * ry + rz * rz > 0.01) { isStraight = false; break; }
    }
  }
  const invChord2 = chordLen2 > 1e-12 ? 1 / chordLen2 : 0;
  const coarseStep = m > 16 ? Math.max(2, Math.floor(Math.sqrt(m))) : 1;

  const nearestS = (px: number, py: number, pz: number): number => {
    if (isStraight) {
      const dx = px - p0[0], dy = py - p0[1], dz = pz - p0[2];
      let t = (dx * cdx + dy * cdy + dz * cdz) * invChord2;
      if (t < 0) t = 0; else if (t > 1) t = 1;
      const rx = dx - cdx * t, ry = dy - cdy * t, rz = dz - cdz * t;
      return (rx * rx + ry * ry + rz * rz <= reach2) ? t * chordLen : -1;
    }
    let bestD2 = reach2;
    let bestS = -1;
    if (coarseStep > 1) {
      let bestI = 0, coarseD2 = Infinity;
      for (let i = 0; i < m; i += coarseStep) {
        const dx = px - ax[i], dy = py - ay[i], dz = pz - az[i];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < coarseD2) { coarseD2 = d2; bestI = i; }
      }
      const lo = Math.max(0, bestI - coarseStep);
      const hi = Math.min(m - 1, bestI + coarseStep);
      for (let i = lo; i <= hi; i++) {
        const dx = px - ax[i], dy = py - ay[i], dz = pz - az[i];
        let t = (dx * bx[i] + dy * by[i] + dz * bz[i]) * invL2[i];
        if (t < 0) t = 0; else if (t > 1) t = 1;
        const rx = dx - bx[i] * t, ry = dy - by[i] * t, rz = dz - bz[i] * t;
        const d2 = rx * rx + ry * ry + rz * rz;
        if (d2 <= bestD2) { bestD2 = d2; bestS = s0A[i] + segLenA[i] * t; }
      }
      return bestS;
    }
    for (let i = 0; i < m; i++) {
      const dx = px - ax[i], dy = py - ay[i], dz = pz - az[i];
      let t = (dx * bx[i] + dy * by[i] + dz * bz[i]) * invL2[i];
      if (t < 0) t = 0; else if (t > 1) t = 1;
      const rx = dx - bx[i] * t, ry = dy - by[i] * t, rz = dz - bz[i] * t;
      const d2 = rx * rx + ry * ry + rz * rz;
      if (d2 <= bestD2) {
        bestD2 = d2;
        bestS = s0A[i] + segLenA[i] * t;
      }
    }
    return bestS;
  };

  if (isMesh) {
    const nt = (ix.length / 3) | 0;
    for (let t = 0; t < nt; t++) {
      const t3 = t * 3;
      const a3 = ix[t3] * 3, b3 = ix[t3 + 1] * 3, c3 = ix[t3 + 2] * 3;
      const cx = (pos[a3] + pos[b3] + pos[c3]) / 3;
      if (cx < gx0 || cx > gx1) continue;
      const cy = (pos[a3 + 1] + pos[b3 + 1] + pos[c3 + 1]) / 3;
      if (cy < gy0 || cy > gy1) continue;
      const cz = (pos[a3 + 2] + pos[b3 + 2] + pos[c3 + 2]) / 3;
      if (cz < gz0 || cz > gz1) continue;
      const s = nearestS(cx, cy, cz);
      if (s < 0) continue;
      const bi = Math.max(0, Math.min(nBins - 1, Math.floor(s / binStep)));
      buckets[bi].push(t);
    }
  } else {
    const nv = (pos.length / 3) | 0;
    for (let v = 0; v < nv; v++) {
      const v3 = v * 3;
      const px = pos[v3], py = pos[v3 + 1], pz = pos[v3 + 2];
      if (px < gx0 || px > gx1 || py < gy0 || py > gy1 || pz < gz0 || pz > gz1) continue;
      const s = nearestS(px, py, pz);
      if (s < 0) continue;
      const bi = Math.max(0, Math.min(nBins - 1, Math.floor(s / binStep)));
      buckets[bi].push(v);
    }
  }

  return { binStep, nBins, bins: buckets.map((b) => Uint32Array.from(b)), isMesh };
}

/** Build an orthonormal 2D frame (u, v) in the cross-section plane perpendicular to `st.t`. */
function sectionFrame(st: FootStation): { u: Vec3; v: Vec3 } {
  const u = unit(st.dirA);
  let v = cross(st.t, u);
  if (norm(v) < 1e-6) v = sub(st.bisect, scale(u, dot(st.bisect, u)));
  v = norm(v) > 1e-6 ? unit(v) : ([0, 0, 1] as Vec3);
  if (dot(v, st.bisect) < 0) v = [-v[0], -v[1], -v[2]];
  return { u, v };
}

/** Intersect corridor mesh triangles with the plane `(origin, normal)` and return ordered 2D profile points. */
function sliceStation(
  scan: ScanMeshInput,
  index: CorridorIndex,
  st: FootStation,
  u: Vec3,
  v: Vec3,
  reach: number,
  isButt: boolean,
): [number, number][] {
  const pos = scan.positions;
  const ix = scan.indices;
  const ox = st.p[0], oy = st.p[1], oz = st.p[2];
  const nx = st.t[0], ny = st.t[1], nz = st.t[2];
  const ux = u[0], uy = u[1], uz = u[2];
  const vx = v[0], vy = v[1], vz = v[2];
  const reach2 = reach * reach;

  const bCenter = Math.max(0, Math.min(index.nBins - 1, Math.floor(st.s / index.binStep)));
  const b0 = Math.max(0, bCenter - 1);
  const b1 = Math.min(index.nBins - 1, bCenter + 1);

  const raw: [number, number][] = [];

  if (index.isMesh) {
    const pushHit = (px: number, py: number, pz: number) => {
      const dx = px - ox, dy = py - oy, dz = pz - oz;
      if (dx * dx + dy * dy + dz * dz > reach2) return;
      raw.push([dx * ux + dy * uy + dz * uz, dx * vx + dy * vy + dz * vz]);
    };
    const lerpEdge = (a3: number, b3: number, da: number, db: number) => {
      const denom = da - db;
      const t = Math.abs(denom) > 1e-12 ? da / denom : 0.5;
      pushHit(
        pos[a3] + (pos[b3] - pos[a3]) * t,
        pos[a3 + 1] + (pos[b3 + 1] - pos[a3 + 1]) * t,
        pos[a3 + 2] + (pos[b3 + 2] - pos[a3 + 2]) * t,
      );
    };
    for (let bi = b0; bi <= b1; bi++) {
      const list = index.bins[bi];
      for (let k = 0; k < list.length; k++) {
        const t3 = list[k] * 3;
        const a3 = ix[t3] * 3, b3 = ix[t3 + 1] * 3, c3 = ix[t3 + 2] * 3;
        const da = (pos[a3] - ox) * nx + (pos[a3 + 1] - oy) * ny + (pos[a3 + 2] - oz) * nz;
        const db = (pos[b3] - ox) * nx + (pos[b3 + 1] - oy) * ny + (pos[b3 + 2] - oz) * nz;
        const dc = (pos[c3] - ox) * nx + (pos[c3 + 1] - oy) * ny + (pos[c3 + 2] - oz) * nz;
        if ((da > 0 && db > 0 && dc > 0) || (da < 0 && db < 0 && dc < 0)) continue;
        // Collect intersection midpoints/endpoints cleanly.
        const hitsBefore = raw.length;
        if ((da <= 0 && db > 0) || (da > 0 && db <= 0)) lerpEdge(a3, b3, da, db);
        if ((db <= 0 && dc > 0) || (db > 0 && dc <= 0)) lerpEdge(b3, c3, db, dc);
        if ((dc <= 0 && da > 0) || (dc > 0 && da <= 0)) lerpEdge(c3, a3, dc, da);
        if (raw.length === hitsBefore + 2) {
          // Keep segment midpoint for clean uniform sampling along the contour, plus endpoints if sparse.
          const p0 = raw[hitsBefore], p1 = raw[hitsBefore + 1];
          raw[hitsBefore] = [(p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5];
          raw.pop();
        }
      }
    }
  } else {
    const slab = Math.max(0.6, index.binStep * 0.3);
    for (let bi = b0; bi <= b1; bi++) {
      const list = index.bins[bi];
      for (let k = 0; k < list.length; k++) {
        const v3 = list[k] * 3;
        const dx = pos[v3] - ox, dy = pos[v3 + 1] - oy, dz = pos[v3 + 2] - oz;
        const along = dx * nx + dy * ny + dz * nz;
        if (Math.abs(along) > slab) continue;
        if (dx * dx + dy * dy + dz * dz > reach2) continue;
        raw.push([dx * ux + dy * uy + dz * uz, dx * vx + dy * vy + dz * vz]);
      }
    }
  }

  if (raw.length < 3) return raw;

  // Order profile points monotonically: by X for butt welds, or by fan angle from an outward pole
  // along the bisector for fillet welds (monotonic across Plate A -> undercut -> weld -> Plate B without noise scrambling).
  if (isButt) {
    raw.sort((a, b) => a[0] - b[0]);
  } else {
    const bis2x = dot(st.bisect, u);
    const bis2y = dot(st.bisect, v);
    const bl = Math.hypot(bis2x, bis2y) || 1;
    const bx = bis2x / bl, by = bis2y / bl;
    const poleR = reach * 4;
    const px = bx * poleR, py = by * poleR;
    // Basis at pole: eX points from pole toward root (-bis); eY points from Plate A (+u) toward Plate B (+v).
    const exX = -bx, exY = -by;
    let eyX = -exY, eyY = exX;
    // Ensure Plate A (+1, 0) has negative eY so sorting ascending walks Plate A -> weld -> Plate B.
    if (eyX > 0) { eyX = -eyX; eyY = -eyY; }
    const keyOf = (p: [number, number]) => {
      const dx = p[0] - px, dy = p[1] - py;
      return Math.atan2(dx * eyX + dy * eyY, dx * exX + dy * exY);
    };
    raw.sort((a, b) => keyOf(a) - keyOf(b));
  }

  // Light spatial deduplication (0.04 mm) to remove coincident shared-edge hits.
  const clean: [number, number][] = [raw[0]];
  for (let i = 1; i < raw.length; i++) {
    const prev = clean[clean.length - 1];
    const cur = raw[i];
    if (Math.hypot(cur[0] - prev[0], cur[1] - prev[1]) >= 0.04) clean.push(cur);
  }
  return clean;
}

/** Robust 2D total-least-squares line fit (trimmed median pass so spatter does not tilt the plate line). */
function fitLine2D(pts: [number, number][], dirHint: [number, number]): Line2D | null {
  if (pts.length < 2) return null;
  const fitOnce = (set: [number, number][]): { o: [number, number]; d: [number, number]; rms: number } => {
    let cx = 0, cy = 0;
    for (let i = 0; i < set.length; i++) { cx += set[i][0]; cy += set[i][1]; }
    cx /= set.length; cy /= set.length;
    let sxx = 0, sxy = 0, syy = 0;
    for (let i = 0; i < set.length; i++) {
      const dx = set[i][0] - cx, dy = set[i][1] - cy;
      sxx += dx * dx; sxy += dx * dy; syy += dy * dy;
    }
    const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    let dx = Math.cos(ang), dy = Math.sin(ang);
    if (dx * dirHint[0] + dy * dirHint[1] < 0) { dx = -dx; dy = -dy; }
    const nx = -dy, ny = dx;
    let sse = 0;
    for (let i = 0; i < set.length; i++) {
      const e = (set[i][0] - cx) * nx + (set[i][1] - cy) * ny;
      sse += e * e;
    }
    return { o: [cx, cy], d: [dx, dy], rms: Math.sqrt(sse / set.length) };
  };

  let cur = fitOnce(pts);
  if (pts.length >= 6) {
    // Keep inner 80% closest points to reject weld spatter on the plate tail.
    const nx = -cur.d[1], ny = cur.d[0];
    const errs = pts.map((p, i) => ({ i, e: Math.abs((p[0] - cur.o[0]) * nx + (p[1] - cur.o[1]) * ny) }));
    errs.sort((a, b) => a.e - b.e);
    const keepN = Math.max(4, Math.floor(pts.length * 0.8));
    const trimmed = errs.slice(0, keepN).map((r) => pts[r.i]);
    cur = fitOnce(trimmed);
  }
  return { o: cur.o, d: cur.d, rms: cur.rms, n: pts.length };
}

/** Intersect two 2D lines. Returns null if nearly parallel. */
function intersectLines2D(a: Line2D, b: Line2D): [number, number] | null {
  const det = a.d[0] * b.d[1] - a.d[1] * b.d[0];
  if (Math.abs(det) < 1e-5) return null;
  const rx = b.o[0] - a.o[0], ry = b.o[1] - a.o[1];
  const t = (rx * b.d[1] - ry * b.d[0]) / det;
  return [a.o[0] + a.d[0] * t, a.o[1] + a.d[1] * t];
}

/** Signed perpendicular distance from point p to line (o, d), positive along unit normal n. */
function signedLineDist(p: [number, number], o: [number, number], n: [number, number]): number {
  return (p[0] - o[0]) * n[0] + (p[1] - o[1]) * n[1];
}

/** 2D polygon area via shoelace formula (always >= 0). */
function polygonArea2D(poly: [number, number][]): number {
  if (poly.length < 3) return 0;
  let a = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    a += poly[j][0] * poly[i][1] - poly[i][0] * poly[j][1];
  }
  return Math.abs(a) * 0.5;
}

/** Compute effective nominal a and z from ISO 2553 spec and dihedral angle theta. */
export function nominalAZ(spec: WeldSpec, plateAngleRad = Math.PI / 2): { a: number; z: number } {
  const half = Math.max(0.15, Math.min(Math.PI * 0.48, plateAngleRad * 0.5));
  const cosHalf = Math.cos(half); // For 90 deg: cos(45 deg) = 1 / sqrt(2) -> a = z / sqrt(2)
  if (spec.nominalLetter === 'a') {
    return { a: spec.nominalSize, z: spec.nominalSize / cosHalf };
  }
  return { a: spec.nominalSize * cosHalf, z: spec.nominalSize };
}

/** Analyze one fillet-weld 2D cross-section (Phase B metrology). */
function analyzeFilletSection(
  pts: [number, number][],
  st: FootStation,
  u: Vec3,
  v: Vec3,
  spec: WeldSpec,
  index: number,
): WeldSection {
  const baseSec: WeldSection = {
    index, s: st.s, origin: st.p, tangent: st.t, u, v,
    present: false, pointCount: pts.length, evaluable: false,
    a: 0, z1: 0, z2: 0, b: 0, h: 0, undercut: 0, toeAngle: 180, misalignment: 0, area: 0,
  };
  if (pts.length < 8) {
    baseSec.reason = 'Too few scan points in cross-section';
    return baseSec;
  }

  // Nominal plate directions in 2D section coordinates.
  const dA0: [number, number] = [1, 0];
  const nA0: [number, number] = [0, 1];
  const dB0: [number, number] = [dot(st.dirB, u), dot(st.dirB, v)];
  const dB0L = Math.hypot(dB0[0], dB0[1]) || 1;
  dB0[0] /= dB0L; dB0[1] /= dB0L;
  let nB0: [number, number] = [-dB0[1], dB0[0]];
  if (nB0[0] * dA0[0] + nB0[1] * dA0[1] < 0) nB0 = [-nB0[0], -nB0[1]];

  const nom = nominalAZ(spec, st.plateAngle);
  const offA = Math.max(spec.offsetA, nom.z * 1.15, 3.0);
  const offB = Math.max(spec.offsetB, nom.z * 1.15, 3.0);

  // Separate outer base-plate tails to fit Plate A and Plate B lines directly from the scan.
  const tailA: [number, number][] = [];
  const tailB: [number, number][] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const tA = p[0] * dA0[0] + p[1] * dA0[1];
    const hA = p[0] * nA0[0] + p[1] * nA0[1];
    const tB = p[0] * dB0[0] + p[1] * dB0[1];
    const hB = p[0] * nB0[0] + p[1] * nB0[1];
    if (tA >= offA * 0.72 && Math.abs(hA) <= 2.5 && tB < offB * 0.5) tailA.push(p);
    if (tB >= offB * 0.72 && Math.abs(hB) <= 2.5 && tA < offA * 0.5) tailB.push(p);
  }

  const fitA = fitLine2D(tailA, dA0) ?? { o: [0, 0] as [number, number], d: dA0, rms: 0, n: tailA.length };
  const fitB = fitLine2D(tailB, dB0) ?? { o: [0, 0] as [number, number], d: dB0, rms: 0, n: tailB.length };
  const platesVisible = tailA.length >= 3 && tailB.length >= 3;

  const root = intersectLines2D(fitA, fitB) ?? ([0, 0] as [number, number]);
  let nA: [number, number] = [-fitA.d[1], fitA.d[0]];
  if (nA[0] * fitB.d[0] + nA[1] * fitB.d[1] < 0) nA = [-nA[0], -nA[1]];
  let nB: [number, number] = [-fitB.d[1], fitB.d[0]];
  if (nB[0] * fitA.d[0] + nB[1] * fitA.d[1] < 0) nB = [-nB[0], -nB[1]];

  const bisX = fitA.d[0] + fitB.d[0], bisY = fitA.d[1] + fitB.d[1];
  const bisL = Math.hypot(bisX, bisY) || 1;
  const bis: [number, number] = [bisX / bisL, bisY / bisL];

  // Detect weld toes walking inward along the ordered profile from Plate A end (index 0) and Plate B end (index N-1).
  const thrA = Math.max(0.18, Math.min(0.6, fitA.rms * 3.0 + 0.14));
  const thrB = Math.max(0.18, Math.min(0.6, fitB.rms * 3.0 + 0.14));

  let idxToeA = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const tA = (p[0] - root[0]) * fitA.d[0] + (p[1] - root[1]) * fitA.d[1];
    const hA = signedLineDist(p, root, nA);
    if (tA <= offA * 1.4 && hA > thrA) {
      idxToeA = Math.max(0, i - 1);
      break;
    }
  }

  let idxToeB = pts.length - 1;
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    const tB = (p[0] - root[0]) * fitB.d[0] + (p[1] - root[1]) * fitB.d[1];
    const hB = signedLineDist(p, root, nB);
    if (tB <= offB * 1.4 && hB > thrB) {
      idxToeB = Math.min(pts.length - 1, i + 1);
      break;
    }
  }

  // Measure protrusion near the root along bisector to detect gaps (no weld deposited).
  let minBis = Infinity;
  let maxBis = 0;
  let faceCount = 0;
  const startIdx = Math.min(idxToeA, idxToeB);
  const endIdx = Math.max(idxToeA, idxToeB);
  let throatEnd: [number, number] = root;

  for (let i = startIdx; i <= endIdx; i++) {
    const p = pts[i];
    const rx = p[0] - root[0], ry = p[1] - root[1];
    const alongA = rx * fitA.d[0] + ry * fitA.d[1];
    const alongB = rx * fitB.d[0] + ry * fitB.d[1];
    if (alongA < -0.5 || alongB < -0.5) continue;
    const hBis = rx * bis[0] + ry * bis[1];
    if (hBis > maxBis) maxBis = hBis;
    if (hBis < minBis) {
      minBis = hBis;
      throatEnd = p;
    }
    faceCount++;
  }

  const toeA: [number, number] = pts[startIdx];
  const toeB: [number, number] = pts[endIdx];
  const z1 = Math.max(0, (toeA[0] - root[0]) * fitA.d[0] + (toeA[1] - root[1]) * fitA.d[1]);
  const z2 = Math.max(0, (toeB[0] - root[0]) * fitB.d[0] + (toeB[1] - root[1]) * fitB.d[1]);

  // Gap check: if the profile drops right into the corner root (minBis < 0.35 mm), no weld bead exists here.
  const present = faceCount >= 2 && minBis < Infinity && minBis >= 0.35 && z1 >= 0.4 && z2 >= 0.4;

  // Largest inscribed isosceles triangle altitude a (excludes convexity per ISO 2553!).
  const halfAng = Math.acos(Math.max(-1, Math.min(1, fitA.d[0] * fitB.d[0] + fitA.d[1] * fitB.d[1]))) * 0.5;
  const legCapA = Math.min(z1, z2) * Math.cos(halfAng);
  const aVal = present ? Math.max(0, Math.min(minBis, legCapA)) : 0;

  // Weld face width b and convexity h above straight toeA-toeB chord.
  const cx = toeB[0] - toeA[0], cy = toeB[1] - toeA[1];
  const bVal = present ? Math.hypot(cx, cy) : 0;
  let hVal = 0;
  let convexityBase: [number, number] | undefined;
  let convexityPeak: [number, number] | undefined;
  if (present && bVal > 1e-4) {
    let chNx = -cy / bVal, chNy = cx / bVal;
    if (chNx * bis[0] + chNy * bis[1] < 0) { chNx = -chNx; chNy = -chNy; }
    for (let i = startIdx; i <= endIdx; i++) {
      const p = pts[i];
      const h = (p[0] - toeA[0]) * chNx + (p[1] - toeA[1]) * chNy;
      if (h > hVal) {
        hVal = h;
        convexityPeak = p;
        const proj = ((p[0] - toeA[0]) * cx + (p[1] - toeA[1]) * cy) / (bVal * bVal);
        convexityBase = [toeA[0] + cx * proj, toeA[1] + cy * proj];
      }
    }
  }

  // Undercut depth just outside toeA (0..3.5 mm along plate A) and toeB (0..3.5 mm along plate B).
  let undercut = 0;
  let undercutPoint: [number, number] | undefined;
  let undercutRef: [number, number] | undefined;
  if (present) {
    for (let i = 0; i <= startIdx; i++) {
      const p = pts[i];
      const tA = (p[0] - root[0]) * fitA.d[0] + (p[1] - root[1]) * fitA.d[1];
      if (tA < z1 - 0.1 || tA > z1 + 3.5) continue;
      const dip = -signedLineDist(p, root, nA);
      if (dip > undercut) {
        undercut = dip;
        undercutPoint = p;
        undercutRef = [root[0] + fitA.d[0] * tA, root[1] + fitA.d[1] * tA];
      }
    }
    for (let i = endIdx; i < pts.length; i++) {
      const p = pts[i];
      const tB = (p[0] - root[0]) * fitB.d[0] + (p[1] - root[1]) * fitB.d[1];
      if (tB < z2 - 0.1 || tB > z2 + 3.5) continue;
      const dip = -signedLineDist(p, root, nB);
      if (dip > undercut) {
        undercut = dip;
        undercutPoint = p;
        undercutRef = [root[0] + fitB.d[0] * tB, root[1] + fitB.d[1] * tB];
      }
    }
  }

  // Weld toe transition angle alpha at toeA and toeB (180 deg = flat, 135 deg = 45 deg fillet).
  const toeAngleAt = (toeIdx: number, stepDir: 1 | -1, plateDir: [number, number]): number => {
    const toe = pts[toeIdx];
    let pick: [number, number] | null = null;
    for (let k = toeIdx + stepDir; k >= 0 && k < pts.length; k += stepDir) {
      const d = Math.hypot(pts[k][0] - toe[0], pts[k][1] - toe[1]);
      if (d >= 0.4) { pick = pts[k]; break; }
    }
    if (!pick) return 180;
    const wx = pick[0] - toe[0], wy = pick[1] - toe[1];
    const wl = Math.hypot(wx, wy) || 1;
    const cosA = Math.max(-1, Math.min(1, (wx / wl) * plateDir[0] + (wy / wl) * plateDir[1]));
    return (Math.acos(cosA) * 180) / Math.PI;
  };
  const toeAngle = present
    ? Math.min(toeAngleAt(startIdx, 1, fitA.d), toeAngleAt(endIdx, -1, fitB.d))
    : 180;

  // Cross-section weld deposit area (mm^2).
  let area = 0;
  if (present) {
    const poly: [number, number][] = [root];
    for (let i = startIdx; i <= endIdx; i++) poly.push(pts[i]);
    area = polygonArea2D(poly);
  }

  const nomToeA: [number, number] = [root[0] + fitA.d[0] * nom.z, root[1] + fitA.d[1] * nom.z];
  const nomToeB: [number, number] = [root[0] + fitB.d[0] * nom.z, root[1] + fitB.d[1] * nom.z];
  const throatFoot: [number, number] = [root[0] + bis[0] * aVal, root[1] + bis[1] * aVal];

  const profile2d: SectionProfile2D = {
    pts, root, plateA: fitA, plateB: fitB, toeA, toeB,
    nomToeA, nomToeB,
    throatStart: root,
    throatEnd: present ? throatFoot : throatEnd,
    convexityBase, convexityPeak, undercutPoint, undercutRef,
  };

  const profile3d: Vec3[] = pts.map(([x, y]) => add(st.p, add(scale(u, x), scale(v, y))));

  const evaluable = !present || (platesVisible && faceCount >= 3);
  const reason = !platesVisible && present ? 'Base plate tails not sufficiently visible in scan' : undefined;

  return {
    index, s: st.s, origin: st.p, tangent: st.t, u, v,
    present, pointCount: pts.length, evaluable, reason,
    a: aVal, z1: present ? z1 : 0, z2: present ? z2 : 0,
    b: bVal, h: hVal, undercut, toeAngle, misalignment: 0, area,
    profile2d, profile3d,
  };
}

/** Analyze one butt-weld 2D cross-section (Phase B metrology). */
function analyzeButtSection(
  pts: [number, number][],
  st: FootStation,
  u: Vec3,
  v: Vec3,
  spec: WeldSpec,
  index: number,
): WeldSection {
  const baseSec: WeldSection = {
    index, s: st.s, origin: st.p, tangent: st.t, u, v,
    present: false, pointCount: pts.length, evaluable: false,
    a: 0, z1: 0, z2: 0, b: 0, h: 0, undercut: 0, toeAngle: 180, misalignment: 0, area: 0,
  };
  if (pts.length < 8) {
    baseSec.reason = 'Too few scan points in cross-section';
    return baseSec;
  }

  const offA = Math.max(spec.offsetA, 3.0);
  const offB = Math.max(spec.offsetB, 3.0);
  const tailRight: [number, number][] = [];
  const tailLeft: [number, number][] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p[0] >= offA * 0.72 && Math.abs(p[1]) <= 3.5) tailRight.push(p);
    if (p[0] <= -offB * 0.72 && Math.abs(p[1]) <= 3.5) tailLeft.push(p);
  }
  const fitR = fitLine2D(tailRight, [1, 0]) ?? { o: [offA, 0] as [number, number], d: [1, 0] as [number, number], rms: 0, n: tailRight.length };
  const fitL = fitLine2D(tailLeft, [-1, 0]) ?? { o: [-offB, 0] as [number, number], d: [-1, 0] as [number, number], rms: 0, n: tailLeft.length };
  const platesVisible = tailRight.length >= 3 && tailLeft.length >= 3;

  // Evaluate plate line y at x = 0 for linear misalignment (ISO 6520-1 507).
  const yAt = (L: Line2D, x: number) => Math.abs(L.d[0]) > 1e-5 ? L.o[1] + ((x - L.o[0]) / L.d[0]) * L.d[1] : L.o[1];
  const yR0 = yAt(fitR, 0), yL0 = yAt(fitL, 0);
  const misalignment = Math.abs(yR0 - yL0);
  const root: [number, number] = [0, (yR0 + yL0) * 0.5];

  const thrL = Math.max(0.18, fitL.rms * 3.0 + 0.14);
  const thrR = Math.max(0.18, fitR.rms * 3.0 + 0.14);

  // Walk inward from left (-x) and right (+x) to locate weld toes.
  let idxL = 0;
  for (let i = 0; i < pts.length; i++) {
    if (pts[i][0] >= -offB * 1.3 && pts[i][1] - yAt(fitL, pts[i][0]) > thrL) {
      idxL = Math.max(0, i - 1);
      break;
    }
  }
  let idxR = pts.length - 1;
  for (let i = pts.length - 1; i >= 0; i--) {
    if (pts[i][0] <= offA * 1.3 && pts[i][1] - yAt(fitR, pts[i][0]) > thrR) {
      idxR = Math.min(pts.length - 1, i + 1);
      break;
    }
  }

  const startIdx = Math.min(idxL, idxR);
  const endIdx = Math.max(idxL, idxR);
  const toeB = pts[startIdx]; // Left toe
  const toeA = pts[endIdx];   // Right toe
  const bVal = Math.max(0, toeA[0] - toeB[0]);

  let hMax = 0;
  let convexityPeak: [number, number] | undefined;
  let convexityBase: [number, number] | undefined;
  let area = 0;
  for (let i = startIdx; i <= endIdx; i++) {
    const p = pts[i];
    const frac = bVal > 1e-5 ? (p[0] - toeB[0]) / bVal : 0.5;
    const baseY = toeB[1] + (toeA[1] - toeB[1]) * frac;
    const h = p[1] - baseY;
    if (h > hMax) {
      hMax = h;
      convexityPeak = p;
      convexityBase = [p[0], baseY];
    }
    if (i > startIdx) {
      const prev = pts[i - 1];
      const fPrev = bVal > 1e-5 ? (prev[0] - toeB[0]) / bVal : 0.5;
      const bPrev = toeB[1] + (toeA[1] - toeB[1]) * fPrev;
      const dx = Math.max(0, p[0] - prev[0]);
      area += dx * Math.max(0, ((p[1] - baseY) + (prev[1] - bPrev)) * 0.5);
    }
  }

  const present = bVal >= 0.8 && hMax >= 0.25;

  // Undercut outside left & right toes.
  let undercut = 0;
  let undercutPoint: [number, number] | undefined;
  let undercutRef: [number, number] | undefined;
  if (present) {
    for (let i = 0; i <= startIdx; i++) {
      const p = pts[i];
      if (p[0] < toeB[0] - 3.5 || p[0] > toeB[0] + 0.1) continue;
      const yRef = yAt(fitL, p[0]);
      const dip = yRef - p[1];
      if (dip > undercut) { undercut = dip; undercutPoint = p; undercutRef = [p[0], yRef]; }
    }
    for (let i = endIdx; i < pts.length; i++) {
      const p = pts[i];
      if (p[0] > toeA[0] + 3.5 || p[0] < toeA[0] - 0.1) continue;
      const yRef = yAt(fitR, p[0]);
      const dip = yRef - p[1];
      if (dip > undercut) { undercut = dip; undercutPoint = p; undercutRef = [p[0], yRef]; }
    }
  }

  const toeAngleAt = (toeIdx: number, stepDir: 1 | -1, plateDir: [number, number]): number => {
    const toe = pts[toeIdx];
    let pick: [number, number] | null = null;
    for (let k = toeIdx + stepDir; k >= 0 && k < pts.length; k += stepDir) {
      if (Math.hypot(pts[k][0] - toe[0], pts[k][1] - toe[1]) >= 0.4) { pick = pts[k]; break; }
    }
    if (!pick) return 180;
    const wx = pick[0] - toe[0], wy = pick[1] - toe[1];
    const wl = Math.hypot(wx, wy) || 1;
    const cosA = Math.max(-1, Math.min(1, (wx / wl) * plateDir[0] + (wy / wl) * plateDir[1]));
    return (Math.acos(cosA) * 180) / Math.PI;
  };
  const toeAngle = present
    ? Math.min(toeAngleAt(startIdx, 1, [-1, 0]), toeAngleAt(endIdx, -1, [1, 0]))
    : 180;

  const profile2d: SectionProfile2D = {
    pts, root, plateA: fitR, plateB: fitL, toeA, toeB,
    nomToeA: [offA * 0.5, yAt(fitR, offA * 0.5)],
    nomToeB: [-offB * 0.5, yAt(fitL, -offB * 0.5)],
    throatStart: root,
    throatEnd: convexityPeak ?? root,
    convexityBase, convexityPeak, undercutPoint, undercutRef,
  };
  const profile3d: Vec3[] = pts.map(([x, y]) => add(st.p, add(scale(u, x), scale(v, y))));

  return {
    index, s: st.s, origin: st.p, tangent: st.t, u, v,
    present, pointCount: pts.length, evaluable: !present || platesVisible,
    reason: !platesVisible && present ? 'Base plate tails not sufficiently visible in scan' : undefined,
    a: present ? spec.plateThickness : 0,
    z1: 0, z2: 0, b: present ? bVal : 0, h: present ? hMax : 0,
    undercut, toeAngle, misalignment, area: present ? area : 0,
    profile2d, profile3d,
  };
}

/**
 * Extract all perpendicular cross-sections (Phase B) and compute effective length & gaps (Phase A).
 */
export function extractWeldSections(
  scan: ScanMeshInput,
  footLine: FootLine,
  spec: WeldSpec,
): { sections: WeldSection[]; presence: WeldPresence } {
  const sts = footLine.stations;
  if (!sts.length) {
    return {
      sections: [],
      presence: { stations: [], heights: new Float32Array(0), present: new Uint8Array(0), effectiveLength: 0, totalLength: 0, gaps: [] },
    };
  }

  const reach = Math.max(spec.offsetA, spec.offsetB, spec.nominalSize * 2, 6.0) * 2.2 + 4.0;
  const idx = buildCorridorIndex(scan, footLine, reach);
  const isButt = spec.type === 'butt';

  const sections: WeldSection[] = new Array(sts.length);
  const heights = new Float32Array(sts.length);
  const presentArr = new Uint8Array(sts.length);
  const sArr: number[] = new Array(sts.length);

  for (let i = 0; i < sts.length; i++) {
    let st = sts[i];
    // Slightly inset exact start/end planes (1e-3 mm) so mesh boundaries do not drop to 0 crossings.
    if (sts.length >= 2 && (i === 0 || i === sts.length - 1)) {
      const eps = i === 0 ? 1e-3 : -1e-3;
      st = { ...st, p: add(st.p, scale(st.t, eps)) };
    }
    const { u, v } = sectionFrame(st);
    const pts = sliceStation(scan, idx, st, u, v, reach, isButt);
    const sec = isButt
      ? analyzeButtSection(pts, st, u, v, spec, i)
      : analyzeFilletSection(pts, st, u, v, spec, i);
    sections[i] = sec;
    sArr[i] = st.s;
    heights[i] = isButt ? sec.h : sec.a;
    presentArr[i] = sec.present ? 1 : 0;
  }

  // Phase A: Effective weld length and gap detection using spec.gapThreshold (default 2.0 mm).
  const gaps: WeldGap[] = [];
  const gapThr = Math.max(0.1, spec.gapThreshold);
  let i = 0;
  while (i < sts.length) {
    if (presentArr[i]) { i++; continue; }
    const start = i;
    while (i < sts.length && !presentArr[i]) i++;
    const end = i - 1;
    // Only interior gaps or end drop-offs wider than gapThreshold are reported as gaps.
    const s0 = start > 0 ? (sArr[start - 1] + sArr[start]) * 0.5 : sArr[start];
    const s1 = end + 1 < sts.length ? (sArr[end] + sArr[end + 1]) * 0.5 : sArr[end];
    const len = Math.max(0, s1 - s0);
    if (len >= gapThr) {
      gaps.push({ s0, s1, length: len });
    } else if (start > 0 && end + 1 < sts.length) {
      // Micro-dropout shorter than gapThreshold does not split the continuous weld length.
      for (let k = start; k <= end; k++) presentArr[k] = 1;
    }
  }

  let effectiveLength = 0;
  for (let k = 0; k < sts.length - 1; k++) {
    if (presentArr[k] && presentArr[k + 1]) {
      effectiveLength += sArr[k + 1] - sArr[k];
    } else if (presentArr[k] || presentArr[k + 1]) {
      effectiveLength += (sArr[k + 1] - sArr[k]) * 0.5;
    }
  }

  const presence: WeldPresence = {
    stations: sArr,
    heights,
    present: presentArr,
    effectiveLength,
    totalLength: footLine.totalLength,
    gaps,
  };

  return { sections, presence };
}
