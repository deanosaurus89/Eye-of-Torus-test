// One rigid transform (column-major 4×4) from the measured mesh onto the CAD model.
import { add, dot, norm, scale, sub, unit, type Vec3 } from './linalg';

export type Mat4 = number[];

export function eye(): Mat4 {
  return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
}

export function mul(a: Mat4, b: Mat4): Mat4 {
  const o = new Array<number>(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
}

export function invertRigid(m: Mat4): Mat4 {
  const t: Vec3 = [m[12], m[13], m[14]];
  const it: Vec3 = [
    -(m[0] * t[0] + m[1] * t[1] + m[2] * t[2]),
    -(m[4] * t[0] + m[5] * t[1] + m[6] * t[2]),
    -(m[8] * t[0] + m[9] * t[1] + m[10] * t[2]),
  ];
  return [m[0], m[4], m[8], 0, m[1], m[5], m[9], 0, m[2], m[6], m[10], 0, it[0], it[1], it[2], 1];
}

export function transformPoint(m: Mat4, p: Vec3): Vec3 {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
}

export function transformDir(m: Mat4, d: Vec3): Vec3 {
  const v: Vec3 = [
    m[0] * d[0] + m[4] * d[1] + m[8] * d[2],
    m[1] * d[0] + m[5] * d[1] + m[9] * d[2],
    m[2] * d[0] + m[6] * d[1] + m[10] * d[2],
  ];
  return norm(v) > 1e-12 ? unit(v) : v;
}

function fromRT(R: number[][], t: Vec3): Mat4 {
  return [
    R[0][0], R[1][0], R[2][0], 0,
    R[0][1], R[1][1], R[2][1], 0,
    R[0][2], R[1][2], R[2][2], 0,
    t[0], t[1], t[2], 1,
  ];
}

function det3(A: number[][]): number {
  return A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1])
    - A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0])
    + A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
}

/** Eigenvectors of a symmetric 3×3, as columns of V. */
function jacobi(S: number[][]): { values: number[]; V: number[][] } {
  const A = S.map((r) => r.slice());
  const V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let iter = 0; iter < 20; iter++) {
    let p = 0, q = 1, max = Math.abs(A[0][1]);
    if (Math.abs(A[0][2]) > max) { max = Math.abs(A[0][2]); p = 0; q = 2; }
    if (Math.abs(A[1][2]) > max) { max = Math.abs(A[1][2]); p = 1; q = 2; }
    if (max < 1e-15) break;
    const app = A[p][p], aqq = A[q][q], apq = A[p][q];
    const tau = (aqq - app) / (2 * apq || 1e-30);
    const tt = Math.sign(tau || 1) / (Math.abs(tau) + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + tt * tt), s = tt * c;
    A[p][p] = app - tt * apq; A[q][q] = aqq + tt * apq; A[p][q] = A[q][p] = 0;
    for (let k = 0; k < 3; k++) if (k !== p && k !== q) {
      const aik = A[k][p], akq = A[k][q];
      A[k][p] = A[p][k] = c * aik - s * akq;
      A[k][q] = A[q][k] = s * aik + c * akq;
    }
    for (let k = 0; k < 3; k++) {
      const vip = V[k][p], viq = V[k][q];
      V[k][p] = c * vip - s * viq;
      V[k][q] = s * vip + c * viq;
    }
  }
  return { values: [A[0][0], A[1][1], A[2][2]], V };
}

function svdR(H: number[][]): number[][] {
  const HtH = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) HtH[i][j] += H[k][i] * H[k][j];
  const { values, V } = jacobi(HtH);
  const U = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let col = 0; col < 3; col++) {
    const sig = Math.sqrt(Math.max(0, values[col]));
    if (sig < 1e-12) { U[0][col] = col === 0 ? 1 : 0; U[1][col] = col === 1 ? 1 : 0; U[2][col] = col === 2 ? 1 : 0; continue; }
    for (let r = 0; r < 3; r++) {
      let s = 0;
      for (let k = 0; k < 3; k++) s += H[r][k] * V[k][col];
      U[r][col] = s / sig;
    }
  }
  // R = V U^T
  const R = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) R[r][c] += V[r][k] * U[c][k];
  if (det3(R) < 0) {
    for (let r = 0; r < 3; r++) V[r][2] *= -1;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) { R[r][c] = 0; for (let k = 0; k < 3; k++) R[r][c] += V[r][k] * U[c][k]; }
  }
  return R;
}

function centroid(p: Vec3[]): Vec3 {
  const c: Vec3 = [0, 0, 0];
  for (const q of p) { c[0] += q[0]; c[1] += q[1]; c[2] += q[2]; }
  return scale(c, 1 / Math.max(1, p.length));
}

function covFrame(points: Vec3[], c: Vec3): { axes: Vec3[]; ext: number[] } {
  const S = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const p of points) {
    const d = sub(p, c);
    for (let r = 0; r < 3; r++) for (let col = 0; col < 3; col++) S[r][col] += d[r] * d[col];
  }
  const { values, V } = jacobi(S);
  const ord = [0, 1, 2].sort((a, b) => values[b] - values[a]);
  const axes = ord.map((k) => unit([V[0][k], V[1][k], V[2][k]]));
  axes[2] = unit(cross(axes[0], axes[1]));
  return { axes, ext: ord.map((k) => Math.abs(values[k])) };
}

/**
 * Rough scan-to-CAD pose from centroids and principal axes.
 * Tries the right-handed sign flips and keeps the one with the smallest point distance.
 */
export function pcaPrealign(src: Vec3[], dst: Vec3[]): Mat4 {
  if (src.length < 3 || dst.length < 3) throw new Error('Auto pre-alignment needs points on the scan and on the CAD model');
  const cs = centroid(src), cd = centroid(dst);
  const A = covFrame(src, cs).axes, B = covFrame(dst, cd).axes;
  const stepS = Math.max(1, Math.floor(src.length / 80));
  const stepD = Math.max(1, Math.floor(dst.length / 140));
  const ps = src.filter((_, i) => i % stepS === 0);
  const pd = dst.filter((_, i) => i % stepD === 0);
  let best = eye(), bestD = Infinity;
  for (let mask = 0; mask < 4; mask++) {
    const b0 = scale(B[0], mask & 1 ? -1 : 1);
    const b1 = scale(B[1], mask & 2 ? -1 : 1);
    const b2 = unit(cross(b0, b1));
    const cols = [b0, b1, b2];
    const R = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) R[r][c] += cols[k][r] * A[k][c];
    const Rc: Vec3 = [
      R[0][0] * cs[0] + R[0][1] * cs[1] + R[0][2] * cs[2],
      R[1][0] * cs[0] + R[1][1] * cs[1] + R[1][2] * cs[2],
      R[2][0] * cs[0] + R[2][1] * cs[1] + R[2][2] * cs[2],
    ];
    const M = fromRT(R, sub(cd, Rc));
    let acc = 0;
    for (const p of ps) {
      const q = transformPoint(M, p);
      let bd = 1e18;
      for (const d of pd) {
        const e = (q[0] - d[0]) ** 2 + (q[1] - d[1]) ** 2 + (q[2] - d[2]) ** 2;
        if (e < bd) bd = e;
      }
      acc += Math.sqrt(bd);
    }
    if (acc < bestD) { bestD = acc; best = M; }
  }
  return best;
}

function poseFromAxes(srcAxes: Vec3[], dstAxes: Vec3[], cs: Vec3, cd: Vec3, mask: number): Mat4 {
  const b0 = scale(dstAxes[0], mask & 1 ? -1 : 1);
  const b1 = scale(dstAxes[1], mask & 2 ? -1 : 1);
  const b2 = unit(cross(b0, b1));
  const cols = [b0, b1, b2];
  const R = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) R[r][c] += cols[k][r] * srcAxes[k][c];
  const Rc: Vec3 = [
    R[0][0] * cs[0] + R[0][1] * cs[1] + R[0][2] * cs[2],
    R[1][0] * cs[0] + R[1][1] * cs[1] + R[1][2] * cs[2],
    R[2][0] * cs[0] + R[2][1] * cs[1] + R[2][2] * cs[2],
  ];
  return fromRT(R, sub(cd, Rc));
}

/**
 * Pre-alignment for a block-like part. Principal-axis sign flips, plus axis swaps when two
 * extents are similar. Each candidate is refined by a short point-to-plane fit; the lowest
 * inlier RMS wins.
 */
export function autoPrealign(src: Vec3[], dst: { p: Vec3; n: Vec3 }[]): { matrix: Mat4; rms: number; n: number } {
  if (src.length < 3 || dst.length < 3) throw new Error('Auto pre-alignment needs points on the scan and on the CAD model');
  const dstPts = dst.map((d) => d.p);
  const cs = centroid(src), cd = centroid(dstPts);
  const A = covFrame(src, cs), B = covFrame(dstPts, cd);
  const frames: Vec3[][] = [B.axes];
  const similar = (i: number, j: number) => {
    const a = B.ext[i], b = B.ext[j];
    const hi = Math.max(a, b, 1e-9);
    return Math.min(a, b) / hi > 0.72;
  };
  if (similar(0, 1)) frames.push([B.axes[1], B.axes[0], B.axes[2]]);
  if (similar(0, 2)) frames.push([B.axes[2], B.axes[1], B.axes[0]]);
  if (similar(1, 2)) frames.push([B.axes[0], B.axes[2], B.axes[1]]);
  const stepS = Math.max(1, Math.floor(src.length / 500));
  const stepD = Math.max(1, Math.floor(dst.length / 400));
  const ps = src.filter((_, i) => i % stepS === 0);
  const pd = dst.filter((_, i) => i % stepD === 0);
  let best = { matrix: eye(), rms: Infinity, n: 0 };
  for (const fr of frames) for (let mask = 0; mask < 4; mask++) {
    const guess = poseFromAxes(A.axes, fr, cs, cd, mask);
    const moved = ps.map((p) => transformPoint(guess, p));
    const icp = icpPointToPlane(moved, pd, { maxDist: 25, iters: 10, step: 1 });
    const score = icp.n >= 30 ? icp.rms : icp.rms + 1e6;
    if (score < best.rms) best = { matrix: mul(icp.matrix, guess), rms: icp.rms, n: icp.n };
  }
  return best;
}

/** Rigid map of `src` onto `dst` (same length, ≥ 3). Rotation and translation, no scale. */
export function kabsch(src: Vec3[], dst: Vec3[]): Mat4 {
  if (src.length < 3 || src.length !== dst.length) throw new Error('Kabsch needs at least 3 pairs');
  const cs = centroid(src), cd = centroid(dst);
  const H = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < src.length; i++) {
    const p = sub(src[i], cs), q = sub(dst[i], cd);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) H[r][c] += p[r] * q[c];
  }
  const R = svdR(H);
  const Rp = [
    R[0][0] * cs[0] + R[0][1] * cs[1] + R[0][2] * cs[2],
    R[1][0] * cs[0] + R[1][1] * cs[1] + R[1][2] * cs[2],
    R[2][0] * cs[0] + R[2][1] * cs[1] + R[2][2] * cs[2],
  ];
  return fromRT(R, sub(cd, Rp as Vec3));
}

function solve6(A: number[][], b: number[]): number[] | null {
  const n = 6;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let col = 0; col < n; col++) {
    let piv = col, best = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) if (Math.abs(M[r][col]) > best) { best = Math.abs(M[r][col]); piv = r; }
    if (best < 1e-14) return null;
    if (piv !== col) { const tmp = M[col]; M[col] = M[piv]; M[piv] = tmp; }
    const div = M[col][col];
    for (let c = col; c <= n; c++) M[col][c] /= div;
    for (let r = 0; r < n; r++) if (r !== col) {
      const f = M[r][col];
      for (let c = col; c <= n; c++) M[r][c] -= f * M[col][c];
    }
  }
  return M.map((r) => r[n]);
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/** Rotation by the vector w (axis × angle, radians). */
function rodrigues(w: Vec3): number[][] {
  const th = Math.hypot(w[0], w[1], w[2]);
  if (th < 1e-12) return [[1, -w[2], w[1]], [w[2], 1, -w[0]], [-w[1], w[0], 1]];
  const k = [w[0] / th, w[1] / th, w[2] / th];
  const c = Math.cos(th), s = Math.sin(th), C = 1 - c;
  const K = [[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]];
  const R = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let r = 0; r < 3; r++) for (let c0 = 0; c0 < 3; c0++) {
    let k2 = 0;
    for (let i = 0; i < 3; i++) k2 += K[r][i] * K[i][c0];
    R[r][c0] = (r === c0 ? 1 : 0) + s * K[r][c0] + C * k2;
  }
  return R;
}

function orthonormal(m: Mat4): Mat4 {
  let a: Vec3 = unit([m[0], m[1], m[2]]);
  let b: Vec3 = sub([m[4], m[5], m[6]], scale(a, dot([m[4], m[5], m[6]], a)));
  b = norm(b) < 1e-12 ? [0, 1, 0] : unit(b);
  const c = cross(a, b);
  return [a[0], a[1], a[2], 0, b[0], b[1], b[2], 0, c[0], c[1], c[2], 0, m[12], m[13], m[14], 1];
}

export interface IcpOpts {
  maxDist: number;
  iters?: number;
  /** Skip a degree of freedom when true. */
  lock?: Partial<Record<'tx' | 'ty' | 'tz' | 'rx' | 'ry' | 'rz', boolean>>;
  /** Use every n-th source point. */
  step?: number;
  /** Called between iterations so the UI can show percent and Cancel. */
  onStep?: (frac: number) => void;
}

export interface IcpResult { matrix: Mat4; rms: number; max: number; n: number; stopped?: boolean }

/** One point-to-plane ICP. Source points move onto the target cloud. `start` continues a previous pose so the UI can yield between iterations. */
export function icpPointToPlane(src: Vec3[], tgt: { p: Vec3; n: Vec3 }[], opt: IcpOpts, start?: Mat4, stop?: () => boolean): IcpResult {
  const step = Math.max(1, opt.step ?? 1);
  const moving = src.filter((_, i) => i % step === 0);
  let pose = start ? start.slice() : eye();
  let rms = 0, max = 0, used = 0;
  const locks = ['rx', 'ry', 'rz', 'tx', 'ty', 'tz'].map((k) => !!opt.lock?.[k as 'tx']);
  const cell = Math.max(opt.maxDist, 0.5);
  const bins = new Map<number, number[]>();
  const pack = (ix: number, iy: number, iz: number) => (ix * 73856093 ^ iy * 19349663 ^ iz * 83492791) | 0;
  tgt.forEach((t, i) => {
    const k = pack(Math.floor(t.p[0] / cell), Math.floor(t.p[1] / cell), Math.floor(t.p[2] / cell));
    const a = bins.get(k); if (a) a.push(i); else bins.set(k, [i]);
  });
  const nearest = (p: Vec3) => {
    const ix = Math.floor(p[0] / cell), iy = Math.floor(p[1] / cell), iz = Math.floor(p[2] / cell);
    let best = 1e18, q = tgt[0];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const bucket = bins.get(pack(ix + dx, iy + dy, iz + dz));
      if (!bucket) continue;
      for (const i of bucket) {
        const t = tgt[i];
        const d = (p[0] - t.p[0]) ** 2 + (p[1] - t.p[1]) ** 2 + (p[2] - t.p[2]) ** 2;
        if (d < best) { best = d; q = t; }
      }
    }
    return { best, q };
  };
  for (let iter = 0; iter < (opt.iters ?? 15); iter++) {
    const AtA = Array.from({ length: 6 }, () => new Array<number>(6).fill(0));
    const Atb = new Array<number>(6).fill(0);
    let sse = 0, n = 0, mx = 0, seen = 0;
    for (const p0 of moving) {
      if ((seen++ & 255) === 0 && stop?.()) return { matrix: pose, rms, max, n: used, stopped: true };
      const p = transformPoint(pose, p0);
      const { best, q } = nearest(p);
      const dist = Math.sqrt(best);
      if (dist > opt.maxDist) continue;
      const nn = unit(q.n);
      const pxn = cross(p, nn);
      const row = [pxn[0], pxn[1], pxn[2], nn[0], nn[1], nn[2]];
      const rhs = dot(nn, sub(q.p, p));
      for (let i = 0; i < 6; i++) if (!locks[i]) {
        Atb[i] += row[i] * rhs;
        for (let j = 0; j < 6; j++) if (!locks[j]) AtA[i][j] += row[i] * row[j];
      }
      const e = Math.abs(dot(nn, sub(p, q.p)));
      sse += e * e; mx = Math.max(mx, e); n++;
    }
    rms = n ? Math.sqrt(sse / n) : 0; max = mx; used = n;
    if (n < 6) break;
    for (let i = 0; i < 6; i++) if (locks[i]) AtA[i][i] = 1;
    const x = solve6(AtA, Atb);
    if (!x) break;
    const inc = fromRT(rodrigues([x[0], x[1], x[2]]), [x[3], x[4], x[5]]);
    pose = orthonormal(mul(inc, pose));
    if (Math.hypot(x[0], x[1], x[2], x[3], x[4], x[5]) < 1e-7) break;
  }
  return { matrix: pose, rms, max, n: used };
}

const packCell = (ix: number, iy: number, iz: number) => (ix * 73856093 ^ iy * 19349663 ^ iz * 83492791) | 0;

/** Point-to-plane ICP on a raw coordinate buffer. `world` is the current alignment; the returned matrix is the delta from that pose. No global search. */
export async function icpPointToPlaneRaw(xyz: Float32Array, index: Uint32Array | null, world: Mat4, tgt: { p: Vec3; n: Vec3 }[], opt: IcpOpts, stop: () => boolean): Promise<IcpResult> {
  const count = index ? index.length : (xyz.length / 3) | 0;
  const nt = tgt.length;
  const P = new Float32Array(nt * 3), Nn = new Float32Array(nt * 3);
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < nt; i++) {
    const p = tgt[i].p, q = tgt[i].n;
    P[3 * i] = p[0]; P[3 * i + 1] = p[1]; P[3 * i + 2] = p[2];
    Nn[3 * i] = q[0]; Nn[3 * i + 1] = q[1]; Nn[3 * i + 2] = q[2];
    if (p[0] < x0) x0 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[2] < z0) z0 = p[2];
    if (p[0] > x1) x1 = p[0]; if (p[1] > y1) y1 = p[1]; if (p[2] > z1) z1 = p[2];
  }
  const cell = Math.max(opt.maxDist, 0.5);
  const bins = new Map<number, Uint32Array>();
  const fill = new Map<number, number>();
  const keys = new Int32Array(nt);
  for (let i = 0; i < nt; i++) {
    const k = packCell(Math.floor(P[3 * i] / cell), Math.floor(P[3 * i + 1] / cell), Math.floor(P[3 * i + 2] / cell));
    keys[i] = k; fill.set(k, (fill.get(k) ?? 0) + 1);
  }
  for (const [k, c] of fill) bins.set(k, new Uint32Array(c));
  fill.clear();
  for (let i = 0; i < nt; i++) {
    const k = keys[i], a = bins.get(k)!;
    const at = fill.get(k) ?? 0; a[at] = i; fill.set(k, at + 1);
  }
  const max2 = opt.maxDist * opt.maxDist;
  const pad = opt.maxDist;
  const locks = ['rx', 'ry', 'rz', 'tx', 'ty', 'tz'].map((k) => !!opt.lock?.[k as 'tx']);
  let pose = eye();
  let rms = 0, max = 0, used = 0;
  const stages = count > 80000
    ? [{ stride: 32, iters: 4 }, { stride: 4, iters: 3 }, { stride: 1, iters: 1 }]
    : [{ stride: Math.max(1, opt.step ?? 1), iters: opt.iters ?? 12 }];
  let stageDone = 0;
  const stageWeight = stages.reduce((s, st) => s + st.iters, 0);
  for (const stage of stages) {
    for (let iter = 0; iter < stage.iters; iter++) {
      await new Promise((r) => setTimeout(r, 0));
      if (stop()) return { matrix: pose, rms, max, n: used, stopped: true };
      opt.onStep?.((stageDone + iter) / stageWeight);
      const M = mul(pose, world);
      const AtA = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      const Atb = [0, 0, 0, 0, 0, 0];
      let sse = 0, n = 0, mx = 0;
      let lastPost = performance.now();
      let seen = 0;
      for (let k = 0; k < count; k += stage.stride) {
        if ((++seen & 255) === 0 && performance.now() - lastPost > 40) {
          lastPost = performance.now();
          const walked = k / Math.max(count, 1);
          opt.onStep?.(Math.min(0.99, (stageDone + iter + walked) / stageWeight));
          if (stop()) return { matrix: pose, rms, max, n: used, stopped: true };
        }
        const i = index ? index[k] : k;
        const x = xyz[3 * i], y = xyz[3 * i + 1], z = xyz[3 * i + 2];
        const px = M[0] * x + M[4] * y + M[8] * z + M[12];
        const py = M[1] * x + M[5] * y + M[9] * z + M[13];
        const pz = M[2] * x + M[6] * y + M[10] * z + M[14];
        if (px < x0 - pad || px > x1 + pad || py < y0 - pad || py > y1 + pad || pz < z0 - pad || pz > z1 + pad) continue;
        const ix = Math.floor(px / cell), iy = Math.floor(py / cell), iz = Math.floor(pz / cell);
        let best = 1e18, bi = 0;
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
          const bucket = bins.get(packCell(ix + dx, iy + dy, iz + dz));
          if (!bucket) continue;
          for (let b = 0; b < bucket.length; b++) {
            const j = bucket[b];
            const ddx = px - P[3 * j], ddy = py - P[3 * j + 1], ddz = pz - P[3 * j + 2];
            const d = ddx * ddx + ddy * ddy + ddz * ddz;
            if (d < best) { best = d; bi = j; }
          }
        }
        if (best > max2) continue;
        const nx = Nn[3 * bi], ny = Nn[3 * bi + 1], nz = Nn[3 * bi + 2];
        const nl = Math.hypot(nx, ny, nz) || 1;
        const ux = nx / nl, uy = ny / nl, uz = nz / nl;
        const qx = P[3 * bi], qy = P[3 * bi + 1], qz = P[3 * bi + 2];
        const cx = py * uz - pz * uy, cy = pz * ux - px * uz, cz = px * uy - py * ux;
        const row0 = cx, row1 = cy, row2 = cz, row3 = ux, row4 = uy, row5 = uz;
        const rhs = ux * (qx - px) + uy * (qy - py) + uz * (qz - pz);
        const row = [row0, row1, row2, row3, row4, row5];
        for (let a = 0; a < 6; a++) if (!locks[a]) {
          Atb[a] += row[a] * rhs;
          for (let b = 0; b < 6; b++) if (!locks[b]) AtA[a * 6 + b] += row[a] * row[b];
        }
        const e = Math.abs(ux * (px - qx) + uy * (py - qy) + uz * (pz - qz));
        sse += e * e; if (e > mx) mx = e; n++;
      }
      rms = n ? Math.sqrt(sse / n) : 0; max = mx; used = n;
      if (n < 6) break;
      const A = Array.from({ length: 6 }, (_, r) => Array.from({ length: 6 }, (__, c) => AtA[r * 6 + c]));
      for (let a = 0; a < 6; a++) if (locks[a] || Math.abs(A[a][a]) < 1e-6) A[a][a] = 1;
      const sol = solve6(A, Atb);
      if (!sol) break;
      const inc = fromRT(rodrigues([sol[0], sol[1], sol[2]]), [sol[3], sol[4], sol[5]]);
      pose = orthonormal(mul(inc, pose));
      if (Math.hypot(sol[0], sol[1], sol[2], sol[3], sol[4], sol[5]) < 1e-6) break;
    }
    stageDone += stage.iters;
    opt.onStep?.(Math.min(1, stageDone / stageWeight));
  }
  return { matrix: pose, rms, max, n: used };
}

/** Same fit as icpPointToPlane. Yields between iterations so Cancel is seen, not on every point. */
export async function icpPointToPlaneLive(src: Vec3[], tgt: { p: Vec3; n: Vec3 }[], opt: IcpOpts, start: Mat4 | undefined, stop: () => boolean): Promise<IcpResult> {
  const n = src.length;
  const xyz = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { xyz[3 * i] = src[i][0]; xyz[3 * i + 1] = src[i][1]; xyz[3 * i + 2] = src[i][2]; }
  const world = start ?? eye();
  const got = await icpPointToPlaneRaw(xyz, null, world, tgt, opt, stop);
  return { ...got, matrix: mul(got.matrix, world) };
}

export interface FrameEl { kind: 'plane' | 'axis' | 'point'; origin: Vec3; dir: Vec3 }

function frameOf(pri: FrameEl, sec: FrameEl, ter: FrameEl): { o: Vec3; x: Vec3; y: Vec3; z: Vec3 } {
  const z = unit(pri.dir);
  let o: Vec3 = [...pri.origin];
  let raw = sub(sec.dir, scale(z, dot(sec.dir, z)));
  if (norm(raw) < 1e-8) raw = Math.abs(z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const x = unit(raw);
  const y = unit(cross(z, x));
  if (sec.kind === 'plane') {
    const n = unit(sec.dir);
    const dist = dot(sub(sec.origin, o), n);
    const dx = dot(x, n);
    if (Math.abs(dx) > 1e-8) o = add(o, scale(x, dist / dx));
  } else if (sec.kind === 'axis') {
    o = add(o, scale(x, dot(sub(sec.origin, o), x)));
  }
  const tn = ter.kind === 'point' ? y : unit(ter.dir);
  const td = dot(sub(ter.origin, o), tn);
  const dy = dot(y, tn) || 1;
  o = add(o, scale(y, td / dy));
  return { o, x, y, z };
}

/** Transform that carries the actual 3-2-1 frame onto the nominal frame. */
export function frame321(actual: [FrameEl, FrameEl, FrameEl], nominal: [FrameEl, FrameEl, FrameEl]): Mat4 {
  const a = frameOf(actual[0], actual[1], actual[2]);
  const n = frameOf(nominal[0], nominal[1], nominal[2]);
  const na = [n.x, n.y, n.z], aa = [a.x, a.y, a.z];
  const R = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) R[r][c] += na[k][r] * aa[k][c];
  const Ra: Vec3 = [
    R[0][0] * a.o[0] + R[0][1] * a.o[1] + R[0][2] * a.o[2],
    R[1][0] * a.o[0] + R[1][1] * a.o[1] + R[1][2] * a.o[2],
    R[2][0] * a.o[0] + R[2][1] * a.o[1] + R[2][2] * a.o[2],
  ];
  return fromRT(R, sub(n.o, Ra));
}

export interface FeatSample { name: string; center: Vec3; dir?: Vec3 }

/** Least squares of actual/nominal centers (and a second point along an axis or normal). */
export function featureBestFit(actual: FeatSample[], nominal: FeatSample[]): { matrix: Mat4; residuals: { name: string; residual: number }[] } {
  const src: Vec3[] = [], dst: Vec3[] = [];
  for (let i = 0; i < actual.length; i++) {
    src.push(actual[i].center); dst.push(nominal[i].center);
    if (actual[i].dir && nominal[i].dir) {
      src.push(add(actual[i].center, actual[i].dir!));
      dst.push(add(nominal[i].center, nominal[i].dir!));
    }
  }
  const matrix = kabsch(src, dst);
  const residuals = actual.map((a, i) => ({
    name: a.name,
    residual: norm(sub(transformPoint(matrix, a.center), nominal[i].center)),
  }));
  return { matrix, residuals };
}
