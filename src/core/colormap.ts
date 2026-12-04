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

/** Signed distance of each point to the nearest triangle. NaN when farther than maxDist. */
export function signedDistances(points: Vec3[], tris: Tri[], maxDist: number): Float32Array {
  const out = new Float32Array(points.length);
  out.fill(Number.NaN);
  if (!tris.length || !points.length) return out;
  const cell = Math.max(maxDist, 0.5);
  const key = (x: number, y: number, z: number) => `${x}|${y}|${z}`;
  const grid = new Map<string, number[]>();
  const put = (p: Vec3, i: number) => {
    const k = key(Math.floor(p[0] / cell), Math.floor(p[1] / cell), Math.floor(p[2] / cell));
    const a = grid.get(k); if (a) a.push(i); else grid.set(k, [i]);
  };
  const span = (t: Tri, k: number) => [t.a[k], t.b[k], t.c[k]];
  const box = (t: Tri) => {
    const xs = span(t, 0), ys = span(t, 1), zs = span(t, 2);
    return {
      mn: [Math.min(...xs), Math.min(...ys), Math.min(...zs)] as Vec3,
      mx: [Math.max(...xs), Math.max(...ys), Math.max(...zs)] as Vec3,
    };
  };
  // A planar CAD face can be one large triangle. Index its whole box, and keep a short list
  // of the few that are too big for the grid so a point in the middle is still measured.
  const broad: number[] = [];
  tris.forEach((t, i) => {
    put(t.a, i); put(t.b, i); put(t.c, i);
    const b = box(t);
    const x0 = Math.floor(b.mn[0] / cell), x1 = Math.floor(b.mx[0] / cell);
    const y0 = Math.floor(b.mn[1] / cell), y1 = Math.floor(b.mx[1] / cell);
    const z0 = Math.floor(b.mn[2] / cell), z1 = Math.floor(b.mx[2] / cell);
    const cells = (x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1);
    if (cells > 4096) { broad.push(i); return; }
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) put([x * cell, y * cell, z * cell], i);
  });
  const nearBox = (p: Vec3, t: Tri) => {
    const b = box(t);
    let gap = 0;
    for (let k = 0; k < 3; k++) {
      if (p[k] < b.mn[k]) gap = Math.max(gap, b.mn[k] - p[k]);
      else if (p[k] > b.mx[k]) gap = Math.max(gap, p[k] - b.mx[k]);
    }
    return gap <= maxDist;
  };
  const max2 = maxDist * maxDist;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const ix = Math.floor(p[0] / cell), iy = Math.floor(p[1] / cell), iz = Math.floor(p[2] / cell);
    let best = max2, nrm: Vec3 = [0, 0, 1], q: Vec3 = p, found = false;
    const seen = new Set<number>();
    for (const ti of broad) {
      if (seen.has(ti) || !nearBox(p, tris[ti])) continue;
      seen.add(ti);
      const hit = closestOnTri(p, tris[ti]);
      if (hit.d2 < best) { best = hit.d2; nrm = hit.n; q = hit.q; found = true; }
    }
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const bucket = grid.get(key(ix + dx, iy + dy, iz + dz));
      if (!bucket) continue;
      for (const ti of bucket) {
        if (seen.has(ti)) continue;
        seen.add(ti);
        const hit = closestOnTri(p, tris[ti]);
        if (hit.d2 < best) { best = hit.d2; nrm = hit.n; q = hit.q; found = true; }
      }
    }
    if (found && best <= max2 + 1e-8) {
      const w = sub(p, q);
      const sign = dot(w, nrm) >= 0 ? 1 : -1;
      out[i] = sign * Math.sqrt(Math.max(0, best));
    }
  }
  return out;
}

export type OutColor = 'black' | 'yellow' | 'hide';

function outRgb(c: OutColor | undefined): [number, number, number] | null {
  if (c === 'hide') return null;
  if (c === 'yellow') return [0.95, 0.82, 0.08];
  return [0.08, 0.08, 0.08];
}

/** Blue under −tol, green inside ±tol, red above +tol. Beyond `fixed`, the end box colour, or null when that box is hidden. */
export function colorOf(d: number, vmin: number, vmax: number, tol: number, opt?: { fixed?: number; under?: OutColor; over?: OutColor }): [number, number, number] | null {
  if (!Number.isFinite(d)) return null;
  const fixed = opt?.fixed;
  if (fixed != null && fixed > 0 && d < -fixed) return outRgb(opt?.under ?? 'black');
  if (fixed != null && fixed > 0 && d > fixed) return outRgb(opt?.over ?? 'black');
  if (Math.abs(d) <= tol) {
    const t = Math.abs(d) / Math.max(tol, 1e-9);
    return [0.2 + 0.45 * t, 0.62, 0.28];
  }
  if (d > 0) {
    const t = Math.min(1, (d - tol) / Math.max(vmax - tol, 1e-6));
    return [0.75 + 0.2 * t, 0.28 * (1 - t), 0.12];
  }
  const t = Math.min(1, (-d - tol) / Math.max(-vmin - tol, 1e-6));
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

/** Replace each distance with the mean of the neighbourhood cells around it. One pass, so a large scan stays responsive and single-vertex spikes stop looking like a patchwork. */
export function averageDistances(points: Vec3[], dist: Float32Array, radius: number): Float32Array {
  const out = new Float32Array(dist.length);
  out.set(dist);
  if (!(radius > 0) || points.length !== dist.length) return out;
  const cell = Math.max(radius, 0.25);
  const key = (x: number, y: number, z: number) => `${x}|${y}|${z}`;
  const acc = new Map<string, { sum: number; n: number }>();
  const ix = new Int32Array(points.length), iy = new Int32Array(points.length), iz = new Int32Array(points.length);
  for (let i = 0; i < points.length; i++) {
    if (!Number.isFinite(dist[i])) continue;
    const p = points[i];
    const x = Math.floor(p[0] / cell), y = Math.floor(p[1] / cell), z = Math.floor(p[2] / cell);
    ix[i] = x; iy[i] = y; iz[i] = z;
    const k = key(x, y, z);
    const a = acc.get(k);
    if (a) { a.sum += dist[i]; a.n++; } else acc.set(k, { sum: dist[i], n: 1 });
  }
  for (let i = 0; i < points.length; i++) {
    if (!Number.isFinite(dist[i])) continue;
    let sum = 0, n = 0;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      const a = acc.get(key(ix[i] + dx, iy[i] + dy, iz[i] + dz));
      if (a) { sum += a.sum; n += a.n; }
    }
    if (n) out[i] = sum / n;
  }
  return out;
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
