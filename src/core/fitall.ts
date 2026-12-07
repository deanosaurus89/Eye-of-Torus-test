// Full-point fit. A short sample may start a search; the reported fit and form use every accepted index.
// The plane is the same two-pass centroid and scatter as fitPlane, in index order, so it matches that
// reference exactly. Splitting the sums across cores would change the last bits, so this pass stays ordered.
import type { FitResult, GeomType } from './fit';
import { fitType } from './fit';
import { eigSym3, type Vec3 } from './linalg';

export function fitPlaneIndexed(pos: ArrayLike<number>, idx: ArrayLike<number>, normalHint?: Vec3): FitResult {
  const n = idx.length;
  if (n < 3) throw new Error('Plane: at least 3 points');
  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < n; i++) {
    const o = 3 * idx[i];
    cx += pos[o]; cy += pos[o + 1]; cz += pos[o + 2];
  }
  cx /= n; cy /= n; cz /= n;
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < n; i++) {
    const o = 3 * idx[i];
    const dx = pos[o] - cx, dy = pos[o + 1] - cy, dz = pos[o + 2] - cz;
    m[0][0] += dx * dx; m[0][1] += dx * dy; m[0][2] += dx * dz;
    m[1][0] += dy * dx; m[1][1] += dy * dy; m[1][2] += dy * dz;
    m[2][0] += dz * dx; m[2][1] += dz * dy; m[2][2] += dz * dz;
  }
  let normal = eigSym3(m).vectors[0];
  if (normalHint && normal[0] * normalHint[0] + normal[1] * normalHint[1] + normal[2] * normalHint[2] < 0) {
    normal = [-normal[0], -normal[1], -normal[2]];
  }
  const res = new Float64Array(n);
  let s = 0, mn = Infinity, mx = -Infinity;
  for (let i = 0; i < n; i++) {
    const o = 3 * idx[i];
    const d = (pos[o] - cx) * normal[0] + (pos[o + 1] - cy) * normal[1] + (pos[o + 2] - cz) * normal[2];
    res[i] = d;
    s += d * d;
    if (d < mn) mn = d;
    if (d > mx) mx = d;
  }
  return {
    type: 'Ebene', center: [cx, cy, cz], normal, residuals: res,
    rms: Math.sqrt(s / n), form: mx - mn, maxPos: mx, maxNeg: mn, n,
  };
}

/** Least squares of every index. Planes stay on the typed path; other types use the same fitter as a point list. */
export function fitIndexed(type: GeomType, pos: ArrayLike<number>, nrm: ArrayLike<number> | null, idx: ArrayLike<number>, normalHint?: Vec3): FitResult {
  if (type === 'Ebene') return fitPlaneIndexed(pos, idx, normalHint);
  const p: Vec3[] = new Array(idx.length);
  const nn: Vec3[] = new Array(idx.length);
  const hint = normalHint ?? [0, 0, 1];
  for (let i = 0; i < idx.length; i++) {
    const o = 3 * idx[i];
    p[i] = [pos[o], pos[o + 1], pos[o + 2]];
    nn[i] = nrm ? [nrm[o], nrm[o + 1], nrm[o + 2]] : hint;
  }
  return fitType(type, p, nn, false);
}
