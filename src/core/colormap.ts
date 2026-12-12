// Signed distance from scan vertices to CAD triangles. Positive is outside the CAD normal.
import { dot, norm, sub, type Vec3 } from './linalg';

export interface Tri { a: Vec3; b: Vec3; c: Vec3 }

function closestOnTri(p: Vec3, t: Tri): { q: Vec3; n: Vec3; d2: number } {
  const ab = sub(t.b, t.a), ac = sub(t.c, t.a), ap = sub(p, t.a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  const n: Vec3 = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
  const nl = norm(n) || 1;
  const nn: Vec3 = [n[0] / nl, n[1] / nl, n[2] / nl];
  if (d1 <= 0 && d2 <= 0) { const w = sub(p, t.a); return { q: t.a, n: nn, d2: dot(w, w) }; }
  const bp = sub(p, t.b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) { const w = sub(p, t.b); return { q: t.b, n: nn, d2: dot(w, w) }; }
  const cp = sub(p, t.c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) { const w = sub(p, t.c); return { q: t.c, n: nn, d2: dot(w, w) }; }
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    const q: Vec3 = [t.a[0] + ab[0] * v, t.a[1] + ab[1] * v, t.a[2] + ab[2] * v];
    const w = sub(p, q); return { q, n: nn, d2: dot(w, w) };
  }
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const wgt = d2 / (d2 - d6);
    const q: Vec3 = [t.a[0] + ac[0] * wgt, t.a[1] + ac[1] * wgt, t.a[2] + ac[2] * wgt];
    const w = sub(p, q); return { q, n: nn, d2: dot(w, w) };
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && (d4 - d3) >= 0 && (d5 - d6) >= 0) {
    const bc = sub(t.c, t.b), wgt = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    const q: Vec3 = [t.b[0] + bc[0] * wgt, t.b[1] + bc[1] * wgt, t.b[2] + bc[2] * wgt];
    const w = sub(p, q); return { q, n: nn, d2: dot(w, w) };
  }
  const denom = 1 / (va + vb + vc);
  const v = vb * denom, wgt = vc * denom;
  const q: Vec3 = [t.a[0] + ab[0] * v + ac[0] * wgt, t.a[1] + ab[1] * v + ac[1] * wgt, t.a[2] + ab[2] * v + ac[2] * wgt];
  const w = sub(p, q);
  return { q, n: nn, d2: dot(w, w) };
}

export interface DistanceQuery {
  tris: Tri[];
  cell: number;
  maxDist: number;
  grid: Map<string, number[]>;
  broad: number[];
  boxes: { mn: Vec3; mx: Vec3 }[];
}

/** Triangle index used by a per-vertex distance. The grid only finds candidate triangles. */
export function prepareDistanceQuery(tris: Tri[], maxDist: number): DistanceQuery {
  const cell = Math.max(maxDist, 0.5);
  const key = (x: number, y: number, z: number) => `${x}|${y}|${z}`;
  const grid = new Map<string, number[]>();
  const put = (p: Vec3, i: number) => {
    const k = key(Math.floor(p[0] / cell), Math.floor(p[1] / cell), Math.floor(p[2] / cell));
    const a = grid.get(k); if (a) a.push(i); else grid.set(k, [i]);
  };
  const boxes = tris.map((t) => {
    const xs = [t.a[0], t.b[0], t.c[0]], ys = [t.a[1], t.b[1], t.c[1]], zs = [t.a[2], t.b[2], t.c[2]];
    return { mn: [Math.min(...xs), Math.min(...ys), Math.min(...zs)] as Vec3, mx: [Math.max(...xs), Math.max(...ys), Math.max(...zs)] as Vec3 };
  });
  const broad: number[] = [];
  tris.forEach((t, i) => {
    put(t.a, i); put(t.b, i); put(t.c, i);
    const b = boxes[i];
    const x0 = Math.floor(b.mn[0] / cell), x1 = Math.floor(b.mx[0] / cell);
    const y0 = Math.floor(b.mn[1] / cell), y1 = Math.floor(b.mx[1] / cell);
    const z0 = Math.floor(b.mn[2] / cell), z1 = Math.floor(b.mx[2] / cell);
    const cells = (x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1);
    if (cells > 4096) { broad.push(i); return; }
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) put([x * cell, y * cell, z * cell], i);
  });
  return { tris, cell, maxDist, grid, broad, boxes };
}

/** Write signed distances for points [from, to). Each point gets its own value. */
export function writeSignedDistances(points: Vec3[], q: DistanceQuery, out: Float32Array, from = 0, to = points.length) {
  if (!q.tris.length) return;
  const { tris, cell, grid, broad, boxes, maxDist } = q;
  const key = (x: number, y: number, z: number) => `${x}|${y}|${z}`;
  const max2 = maxDist * maxDist;
  const stamp = new Int32Array(tris.length);
  let mark = 1;
  const end = Math.min(to, points.length);
  for (let i = from; i < end; i++) {
    const p = points[i];
    const ix = Math.floor(p[0] / cell), iy = Math.floor(p[1] / cell), iz = Math.floor(p[2] / cell);
    let best = max2, nrm: Vec3 = [0, 0, 1], hitQ: Vec3 = p, found = false;
    if (++mark === 0x7fffffff) { stamp.fill(0); mark = 1; }
    const take = (ti: number) => {
      if (stamp[ti] === mark) return;
      stamp[ti] = mark;
      const hit = closestOnTri(p, tris[ti]);
      if (hit.d2 < best) { best = hit.d2; nrm = hit.n; hitQ = hit.q; found = true; }
    };
    for (const ti of broad) {
      const b = boxes[ti];
      let gap = 0;
      for (let k = 0; k < 3; k++) {
        if (p[k] < b.mn[k]) gap = Math.max(gap, b.mn[k] - p[k]);
        else if (p[k] > b.mx[k]) gap = Math.max(gap, p[k] - b.mx[k]);
      }
      if (gap <= maxDist) take(ti);
    }
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const bucket = grid.get(key(ix + dx, iy + dy, iz + dz));
      if (!bucket) continue;
      for (const ti of bucket) take(ti);
    }
    if (found && best <= max2 + 1e-8) {
      const w = sub(p, hitQ);
      out[i] = (dot(w, nrm) >= 0 ? 1 : -1) * Math.sqrt(Math.max(0, best));
    }
  }
}

/** Signed distance of each point to the nearest triangle. NaN when farther than maxDist. */
export function signedDistances(points: Vec3[], tris: Tri[], maxDist: number): Float32Array {
  const out = new Float32Array(points.length);
  out.fill(Number.NaN);
  if (!tris.length || !points.length) return out;
  writeSignedDistances(points, prepareDistanceQuery(tris, maxDist), out);
  return out;
}

/** A named end colour, `hide`, or any `#rrggbb` from the colour picker. */
export type OutColor = 'black' | 'yellow' | 'hide' | (string & {});

export function outRgb(c: OutColor | undefined): [number, number, number] | null {
  if (c === 'hide') return null;
  if (c === 'yellow') return [0.95, 0.82, 0.08];
  const hex = typeof c === 'string' && /^#([0-9a-f]{6})$/i.exec(c);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  return [0.08, 0.08, 0.08];
}

function stepped(t: number, steps?: number): number {
  const u = Math.min(1, Math.max(0, t));
  if (!steps || steps < 2) return u;
  const i = Math.min(steps - 1, Math.floor(u * steps));
  return (i + 0.5) / steps;
}

/** Blue under −tol, green inside ±tol, red above +tol. Outside the limits, the end colour, or null when that end is hidden. */
export function colorOf(d: number, vmin: number, vmax: number, tol: number, opt?: { fixed?: number; under?: OutColor; over?: OutColor; steps?: number; ends?: 'limits' }): [number, number, number] | null {
  if (!Number.isFinite(d)) return null;
  if (opt?.ends === 'limits') {
    if (d < vmin) return outRgb(opt.under ?? 'black');
    if (d > vmax) return outRgb(opt.over ?? 'black');
  } else {
    const fixed = opt?.fixed;
    if (fixed != null && fixed > 0 && d < -fixed) return outRgb(opt?.under ?? 'black');
    if (fixed != null && fixed > 0 && d > fixed) return outRgb(opt?.over ?? 'black');
  }
  if (Math.abs(d) <= tol) {
    const t = Math.abs(d) / Math.max(tol, 1e-9);
    return [0.2 + 0.45 * t, 0.62, 0.28];
  }
  if (d > 0) {
    const t = stepped((d - tol) / Math.max(vmax - tol, 1e-6), opt?.steps);
    return [0.75 + 0.2 * t, 0.28 * (1 - t), 0.12];
  }
  const t = stepped((-d - tol) / Math.max(-vmin - tol, 1e-6), opt?.steps);
  return [0.12, 0.28 * (1 - t), 0.75 + 0.2 * t];
}

/** Share of finite samples in each bin, plus the two out-of-range ends. */
export function deviationHistogram(dist: ArrayLike<number>, vmin: number, vmax: number, bins = 8): { bins: number[]; under: number; over: number; n: number } {
  const nBin = Math.max(2, bins);
  const counts = new Array<number>(nBin).fill(0);
  let n = 0, under = 0, over = 0;
  const span = Math.max(vmax - vmin, 1e-9);
  for (let i = 0; i < dist.length; i++) {
    const d = dist[i];
    if (!Number.isFinite(d)) continue;
    n++;
    if (d < vmin) under++;
    else if (d > vmax) over++;
    else counts[Math.min(nBin - 1, Math.floor(((d - vmin) / span) * nBin))]++;
  }
  const share = (k: number) => n ? 100 * k / n : 0;
  return { bins: counts.map(share), under: share(under), over: share(over), n };
}

/** Gaussian curve through the bin shares, so the legend is not only hard bars. */
export function distributionCurve(bins: number[]): number[] {
  const w = [0.06, 0.24, 0.4, 0.24, 0.06];
  return bins.map((_, i) => {
    let acc = 0, wt = 0;
    for (let k = -2; k <= 2; k++) {
      const v = bins[i + k];
      if (v == null) continue;
      acc += w[k + 2] * v; wt += w[k + 2];
    }
    return wt ? acc / wt : 0;
  });
}

/**
 * Per-vertex Gaussian smooth. Positions are a flat xyz array. The grid only finds
 * neighbours; the weight is the Euclidean distance, so one cell does not share a colour.
 * At most 24 neighbours are used, so a multi-million-point scan stays near a second.
 */
export function averageDistancesAt(positions: Float32Array, dist: Float32Array, radius: number, onProgress?: (frac: number) => void): Float32Array {
  const n = dist.length;
  const out = new Float32Array(n);
  out.set(dist);
  if (!(radius > 0) || positions.length < n * 3) return out;
  const cell = Math.max(radius / 2, 0.2);
  const ix = new Int32Array(n);
  const iy = new Int32Array(n);
  const iz = new Int32Array(n);
  const finite = new Uint8Array(n);
  let nFinite = 0;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(dist[i])) continue;
    const x = positions[3 * i], y = positions[3 * i + 1], z = positions[3 * i + 2];
    const a = Math.floor(x / cell), b = Math.floor(y / cell), c = Math.floor(z / cell);
    ix[i] = a; iy[i] = b; iz[i] = c; finite[i] = 1; nFinite++;
    if (a < x0) x0 = a; if (b < y0) y0 = b; if (c < z0) z0 = c;
    if (a > x1) x1 = a; if (b > y1) y1 = b; if (c > z1) z1 = c;
  }
  if (!nFinite) return out;
  const nx = (x1 - x0 + 1) | 0, ny = (y1 - y0 + 1) | 0, nz = (z1 - z0 + 1) | 0;
  const nCell = nx * ny * nz;
  const flat = nCell > 0 && nCell < 8_000_000;
  const count = flat ? new Int32Array(nCell) : null;
  const sparse = flat ? null : new Map<number, number[]>();
  const pack = (a: number, b: number, c: number) => {
    const X = a - x0, Y = b - y0, Z = c - z0;
    if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) return -1;
    return X + nx * (Y + ny * Z);
  };
  const hash = (a: number, b: number, c: number) => (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) | 0;
  if (flat && count) {
    for (let i = 0; i < n; i++) if (finite[i]) count[pack(ix[i], iy[i], iz[i])]++;
  } else {
    for (let i = 0; i < n; i++) {
      if (!finite[i]) continue;
      const k = hash(ix[i], iy[i], iz[i]);
      const a = sparse!.get(k); if (a) a.push(i); else sparse!.set(k, [i]);
    }
  }
  const off = flat && count ? new Int32Array(nCell + 1) : null;
  const ids = flat ? new Int32Array(nFinite) : null;
  if (flat && count && off && ids) {
    for (let i = 0; i < nCell; i++) off[i + 1] = off[i] + count[i];
    const cursor = off.slice();
    for (let i = 0; i < n; i++) if (finite[i]) ids[cursor[pack(ix[i], iy[i], iz[i])]++] = i;
  }
  const invNegSigma2 = -1 / (2 * (radius / 2) * (radius / 2));
  const r2 = radius * radius;
  const offs: [number, number, number][] = [];
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) offs.push([dx, dy, dz]);
  offs.sort((a, b) => a[0] * a[0] + a[1] * a[1] + a[2] * a[2] - (b[0] * b[0] + b[1] * b[1] + b[2] * b[2]));
  const odx = new Int8Array(27);
  const ody = new Int8Array(27);
  const odz = new Int8Array(27);
  for (let o = 0; o < 27; o++) { odx[o] = offs[o][0]; ody[o] = offs[o][1]; odz[o] = offs[o][2]; }
  const report = Math.max(1, Math.floor(n / 20));
  if (flat && off && ids) {
    const nxy = nx * ny;
    for (let i = 0; i < n; i++) {
      if (onProgress && i % report === 0) onProgress(i / n);
      if (!finite[i]) continue;
      const i3 = i * 3;
      const px = positions[i3], py = positions[i3 + 1], pz = positions[i3 + 2];
      const cx0 = ix[i] - x0, cy0 = iy[i] - y0, cz0 = iz[i] - z0;
      let sum = dist[i], wsum = 1, used = 0;
      for (let o = 0; o < 27 && used < 24; o++) {
        const X = cx0 + odx[o], Y = cy0 + ody[o], Z = cz0 + odz[o];
        if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue;
        const k = X + nx * Y + nxy * Z;
        const start = off[k], end = off[k + 1];
        const len = end - start;
        if (len === 0) continue;
        const stride = len > 4 ? ((len + 3) >> 2) : 1;
        for (let j = start; j < end && used < 24; j += stride) {
          const id = ids[j];
          if (id === i) continue;
          const id3 = id * 3;
          const dx = px - positions[id3], dy = py - positions[id3 + 1], dz = pz - positions[id3 + 2];
          const dd = dx * dx + dy * dy + dz * dz;
          if (dd > r2 || dd === 0) continue;
          const w = Math.exp(dd * invNegSigma2);
          sum += w * dist[id]; wsum += w; used++;
        }
      }
      if (wsum) out[i] = sum / wsum;
    }
  } else {
    for (let i = 0; i < n; i++) {
      if (onProgress && i % report === 0) onProgress(i / n);
      if (!finite[i]) continue;
      const i3 = i * 3;
      const px = positions[i3], py = positions[i3 + 1], pz = positions[i3 + 2];
      const axi = ix[i], ayi = iy[i], azi = iz[i];
      let sum = dist[i], wsum = 1, used = 0;
      for (let o = 0; o < 27 && used < 24; o++) {
        const cellPts = sparse!.get(hash(axi + odx[o], ayi + ody[o], azi + odz[o]));
        if (!cellPts) continue;
        const len = cellPts.length;
        const stride = len > 4 ? ((len + 3) >> 2) : 1;
        for (let j = 0; j < len && used < 24; j += stride) {
          const id = cellPts[j];
          if (id === i) continue;
          const id3 = id * 3;
          const dx = px - positions[id3], dy = py - positions[id3 + 1], dz = pz - positions[id3 + 2];
          const dd = dx * dx + dy * dy + dz * dz;
          if (dd > r2 || dd === 0) continue;
          const w = Math.exp(dd * invNegSigma2);
          sum += w * dist[id]; wsum += w; used++;
        }
      }
      if (wsum) out[i] = sum / wsum;
    }
  }
  onProgress?.(1);
  return out;
}

/** Per-vertex Gaussian smooth. The grid only finds neighbours. */
export function averageDistances(points: Vec3[], dist: Float32Array, radius: number): Float32Array {
  const pos = new Float32Array(points.length * 3);
  for (let i = 0; i < points.length; i++) { const p = points[i]; pos[3 * i] = p[0]; pos[3 * i + 1] = p[1]; pos[3 * i + 2] = p[2]; }
  return averageDistancesAt(pos, dist, radius);
}

/** One ramp per color map. `classic` is the blue–green–red ramp in colorOf. */
export const COLOR_SCALES: { id: string; name: string; stops: string[] }[] = [
  { id: 'classic', name: 'Blue–green–red', stops: ['#1a3cff', '#3c9e48', '#d23a1e'] },
  { id: 'jet', name: 'Rainbow', stops: ['#00007f', '#0000ff', '#00ffff', '#00ff00', '#ffff00', '#ff0000', '#7f0000'] },
  { id: 'bwr', name: 'Blue–white–red', stops: ['#2166ac', '#f7f7f7', '#b2182b'] },
  { id: 'viridis', name: 'Viridis', stops: ['#440154', '#3b528b', '#21918c', '#5ec962', '#fde725'] },
  { id: 'cividis', name: 'Cividis', stops: ['#00204c', '#003f6d', '#575c6d', '#a69d45', '#ffea46'] },
  { id: 'magma', name: 'Magma', stops: ['#000004', '#3b0f70', '#8c2981', '#de4968', '#fe9f6d', '#fcfdbf'] },
  { id: 'coolwarm', name: 'Cool–warm', stops: ['#3b4cc0', '#b8c3f0', '#f7f7f7', '#f2b6a0', '#b40426'] },
  { id: 'traffic', name: 'Traffic light', stops: ['#1a9850', '#fee08b', '#d73027'] },
  { id: 'gray', name: 'Grayscale', stops: ['#f7f7f7', '#252525'] },
  { id: 'safe', name: 'Color-blind safe', stops: ['#0072b2', '#f7f7f7', '#e69f00'] },
];

function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function sampleRamp(stops: string[], t: number): [number, number, number] {
  const u = Math.min(1, Math.max(0, t));
  if (stops.length === 1) return hexRgb(stops[0]);
  const x = u * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const f = x - i;
  const a = hexRgb(stops[i]), b = hexRgb(stops[i + 1]);
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

/** Colour for a deviation on a named scale. Classic keeps the tolerance green band. */
export function scaleColor(scale: string | undefined, d: number, vmin: number, vmax: number, tol: number, opt?: { under?: OutColor; over?: OutColor; steps?: number; ends?: 'limits' }): [number, number, number] | null {
  if (!scale || scale === 'classic') return colorOf(d, vmin, vmax, tol, opt);
  if (!Number.isFinite(d)) return null;
  if (opt?.ends === 'limits') {
    if (d < vmin) return outRgb(opt.under ?? 'black');
    if (d > vmax) return outRgb(opt.over ?? 'black');
  }
  const stops = COLOR_SCALES.find((s) => s.id === scale)?.stops ?? COLOR_SCALES[0].stops;
  let t = (d - vmin) / Math.max(vmax - vmin, 1e-9);
  if (opt?.steps && opt.steps >= 2) t = (Math.min(opt.steps - 1, Math.floor(Math.min(1, Math.max(0, t)) * opt.steps)) + 0.5) / opt.steps;
  return sampleRamp(stops, t);
}

/** Zero-allocation batch paint of vertex colours from deviations. Identical colours to `scaleColor`. */
export function writeScaleColors(
  colors: Float32Array,
  dist: ArrayLike<number>,
  scale: string | undefined,
  vmin: number,
  vmax: number,
  tol: number,
  opt?: { under?: OutColor; over?: OutColor; steps?: number; ends?: 'limits' },
): void {
  const n = Math.min(dist.length, (colors.length / 3) | 0);
  const useLimits = opt?.ends === 'limits';
  const uRgb = outRgb(opt?.under ?? 'black');
  const oRgb = outRgb(opt?.over ?? 'black');
  const steps = opt?.steps && opt.steps >= 2 ? opt.steps : 0;

  if (!scale || scale === 'classic') {
    const tolSafe = Math.max(tol, 1e-9);
    const posDen = Math.max(vmax - tol, 1e-6);
    const negDen = Math.max(-vmin - tol, 1e-6);
    for (let i = 0; i < n; i++) {
      const d = dist[i];
      if (!Number.isFinite(d)) continue;
      const o = i * 3;
      if (useLimits) {
        if (d < vmin) { if (uRgb) { colors[o] = uRgb[0]; colors[o + 1] = uRgb[1]; colors[o + 2] = uRgb[2]; } continue; }
        if (d > vmax) { if (oRgb) { colors[o] = oRgb[0]; colors[o + 1] = oRgb[1]; colors[o + 2] = oRgb[2]; } continue; }
      }
      const ad = d < 0 ? -d : d;
      if (ad <= tol) {
        const t = ad / tolSafe;
        colors[o] = 0.2 + 0.45 * t; colors[o + 1] = 0.62; colors[o + 2] = 0.28;
      } else if (d > 0) {
        let t = (d - tol) / posDen;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        if (steps) t = (Math.min(steps - 1, Math.floor(t * steps)) + 0.5) / steps;
        colors[o] = 0.75 + 0.2 * t; colors[o + 1] = 0.28 * (1 - t); colors[o + 2] = 0.12;
      } else {
        let t = (-d - tol) / negDen;
        if (t < 0) t = 0; else if (t > 1) t = 1;
        if (steps) t = (Math.min(steps - 1, Math.floor(t * steps)) + 0.5) / steps;
        colors[o] = 0.12; colors[o + 1] = 0.28 * (1 - t); colors[o + 2] = 0.75 + 0.2 * t;
      }
    }
    return;
  }

  const stops = COLOR_SCALES.find((s) => s.id === scale)?.stops ?? COLOR_SCALES[0].stops;
  const rgbs = stops.map(hexRgb);
  const last = rgbs.length - 1;
  const span = Math.max(vmax - vmin, 1e-9);
  for (let i = 0; i < n; i++) {
    const d = dist[i];
    if (!Number.isFinite(d)) continue;
    const o = i * 3;
    if (useLimits) {
      if (d < vmin) { if (uRgb) { colors[o] = uRgb[0]; colors[o + 1] = uRgb[1]; colors[o + 2] = uRgb[2]; } continue; }
      if (d > vmax) { if (oRgb) { colors[o] = oRgb[0]; colors[o + 1] = oRgb[1]; colors[o + 2] = oRgb[2]; } continue; }
    }
    let t = (d - vmin) / span;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    if (steps) t = (Math.min(steps - 1, Math.floor(t * steps)) + 0.5) / steps;
    if (last <= 0) {
      colors[o] = rgbs[0][0]; colors[o + 1] = rgbs[0][1]; colors[o + 2] = rgbs[0][2];
    } else {
      const x = t * last;
      const k = x >= last ? last - 1 : Math.floor(x);
      const f = x - k;
      const a = rgbs[k], b = rgbs[k + 1];
      colors[o] = a[0] + (b[0] - a[0]) * f;
      colors[o + 1] = a[1] + (b[1] - a[1]) * f;
      colors[o + 2] = a[2] + (b[2] - a[2]) * f;
    }
  }
}

export function colorStats(dist: ArrayLike<number>, tol: number): { min: number; max: number; mean: number; std: number; inside: number; n: number } {
  let n = 0, min = Infinity, max = -Infinity, sum = 0, sum2 = 0, inside = 0;
  for (let i = 0; i < dist.length; i++) {
    const d = dist[i];
    if (!Number.isFinite(d)) continue;
    n++; sum += d; sum2 += d * d;
    if (d < min) min = d;
    if (d > max) max = d;
    if (Math.abs(d) <= tol) inside++;
  }
  const mean = n ? sum / n : 0;
  return { min: n ? min : 0, max: n ? max : 0, mean, std: n ? Math.sqrt(Math.max(0, sum2 / n - mean * mean)) : 0, inside: n ? 100 * inside / n : 0, n };
}

export interface ColorMapSave {
  id: number;
  name: string;
  visible: boolean;
  maxDist: number;
  tol: number;
  vmin: number;
  vmax: number;
  scale: string;
}

/** Autosave keeps the colour-map settings only. Distances are derived from the scan, the CAD model and the alignment. */
export function colorMapPayload(maps: { id: number; name: string; visible: boolean; maxDist: number; tol: number; vmin: number; vmax: number; scale?: string; dist?: unknown }[]): ColorMapSave[] {
  return maps.map((m) => ({
    id: m.id, name: m.name, visible: m.visible, maxDist: m.maxDist, tol: m.tol, vmin: m.vmin, vmax: m.vmax, scale: m.scale || 'classic',
  }));
}
