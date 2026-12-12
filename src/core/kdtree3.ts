// Flat typed-array 3D KD-tree for fast exact nearest-neighbor queries with normals.
// Points and unit normals are reordered into leaf-contiguous layout so leaf scans stay in L1 cache.

const LEAF_SIZE = 16;

export interface KdTree3 {
  /** Reordered xyz coordinates (3 floats per point). */
  readonly P: Float32Array;
  /** Reordered unit normals (3 floats per point). */
  readonly N: Float32Array;
  /** Original index for each reordered point. */
  readonly origIdx: Uint32Array;
  readonly count: number;
  /** Bounding box of all target points. */
  readonly x0: number;
  readonly y0: number;
  readonly z0: number;
  readonly x1: number;
  readonly y1: number;
  readonly z1: number;
  /** -1 = leaf; 0/1/2 = split axis x/y/z. */
  readonly axis: Int8Array;
  readonly split: Float32Array;
  /** Leaf: start point index; Internal: left child node index. */
  readonly a: Int32Array;
  /** Leaf: end point index; Internal: right child node index. */
  readonly b: Int32Array;
}

/**
 * Build a balanced 3D KD-tree from interleaved xyz positions and xyz normals.
 * Normals are unit-normalized once during construction.
 */
export function buildKdTree3(srcP: Float32Array, srcN: Float32Array, count: number): KdTree3 {
  const n = Math.max(0, count | 0);
  const P = new Float32Array(n * 3);
  const N = new Float32Array(n * 3);
  const origIdx = new Uint32Array(n);
  if (n === 0) {
    return {
      P, N, origIdx, count: 0,
      x0: Infinity, y0: Infinity, z0: Infinity, x1: -Infinity, y1: -Infinity, z1: -Infinity,
      axis: new Int8Array(0), split: new Float32Array(0), a: new Int32Array(0), b: new Int32Array(0),
    };
  }

  let gx0 = Infinity, gy0 = Infinity, gz0 = Infinity;
  let gx1 = -Infinity, gy1 = -Infinity, gz1 = -Infinity;
  const order = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    order[i] = i;
    const o = i * 3;
    const x = srcP[o], y = srcP[o + 1], z = srcP[o + 2];
    if (x < gx0) gx0 = x; if (y < gy0) gy0 = y; if (z < gz0) gz0 = z;
    if (x > gx1) gx1 = x; if (y > gy1) gy1 = y; if (z > gz1) gz1 = z;
  }

  const maxNodes = Math.max(4, Math.ceil(n / 4) * 2 + 16);
  const axis = new Int8Array(maxNodes);
  const split = new Float32Array(maxNodes);
  const nodeA = new Int32Array(maxNodes);
  const nodeB = new Int32Array(maxNodes);
  let nodeCount = 0;

  // Quickselect partition of order[lo..hi-1] so order[mid] is the median along `ax`.
  const partitionMedian = (lo: number, hi: number, mid: number, ax: number) => {
    let l = lo, r = hi - 1;
    while (l < r) {
      const pivIdx = order[(l + r) >> 1];
      const piv = srcP[pivIdx * 3 + ax];
      let i = l, j = r;
      while (i <= j) {
        while (srcP[order[i] * 3 + ax] < piv) i++;
        while (srcP[order[j] * 3 + ax] > piv) j--;
        if (i <= j) {
          const tmp = order[i]; order[i] = order[j]; order[j] = tmp;
          i++; j--;
        }
      }
      if (j < mid) l = i;
      if (mid < i) r = j;
    }
  };

  const build = (lo: number, hi: number): number => {
    const id = nodeCount++;
    if (hi - lo <= LEAF_SIZE) {
      axis[id] = -1;
      nodeA[id] = lo;
      nodeB[id] = hi;
      return id;
    }
    let x0 = Infinity, y0 = Infinity, z0 = Infinity;
    let x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = lo; i < hi; i++) {
      const o = order[i] * 3;
      const x = srcP[o], y = srcP[o + 1], z = srcP[o + 2];
      if (x < x0) x0 = x; if (y < y0) y0 = y; if (z < z0) z0 = z;
      if (x > x1) x1 = x; if (y > y1) y1 = y; if (z > z1) z1 = z;
    }
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    if (dx <= 1e-12 && dy <= 1e-12 && dz <= 1e-12) {
      axis[id] = -1;
      nodeA[id] = lo;
      nodeB[id] = hi;
      return id;
    }
    const ax = dx >= dy && dx >= dz ? 0 : dy >= dz ? 1 : 2;
    const mid = (lo + hi) >> 1;
    partitionMedian(lo, hi, mid, ax);
    const spVal = srcP[order[mid] * 3 + ax];
    axis[id] = ax;
    split[id] = spVal;
    const left = build(lo, mid);
    const right = build(mid, hi);
    nodeA[id] = left;
    nodeB[id] = right;
    return id;
  };

  build(0, n);

  // Reorder points and unit-normalized normals into leaf-contiguous layout.
  for (let i = 0; i < n; i++) {
    const src = order[i];
    origIdx[i] = src;
    const s3 = src * 3, d3 = i * 3;
    P[d3] = srcP[s3]; P[d3 + 1] = srcP[s3 + 1]; P[d3 + 2] = srcP[s3 + 2];
    const nx = srcN[s3], ny = srcN[s3 + 1], nz = srcN[s3 + 2];
    const nl = Math.hypot(nx, ny, nz) || 1;
    N[d3] = nx / nl; N[d3 + 1] = ny / nl; N[d3 + 2] = nz / nl;
  }

  return {
    P, N, origIdx, count: n,
    x0: gx0, y0: gy0, z0: gz0, x1: gx1, y1: gy1, z1: gz1,
    axis: axis.subarray(0, nodeCount),
    split: split.subarray(0, nodeCount),
    a: nodeA.subarray(0, nodeCount),
    b: nodeB.subarray(0, nodeCount),
  };
}

/**
 * Reusable query scratch buffers so nearest-neighbor searches allocate zero objects.
 */
export class KdQuery3 {
  private readonly stackNode = new Int32Array(128);
  private readonly stackDist = new Float32Array(128);
  lastBest = -1;
  lastDist2 = 0;

  /**
   * Exact nearest point index in `tree.P` within `maxDist2` (inclusive), or -1 if none.
   * Uses `hintIdx` (e.g. previous point's match) to tighten the pruning radius before descent.
   */
  nearest(tree: KdTree3, px: number, py: number, pz: number, maxDist2: number, hintIdx = -1): number {
    if (tree.count === 0) return -1;
    const P = tree.P;
    const axis = tree.axis;
    const split = tree.split;
    const nodeA = tree.a;
    const nodeB = tree.b;
    const sNode = this.stackNode;
    const sDist = this.stackDist;

    let bestD2 = maxDist2;
    let bestIdx = -1;

    // Spatial coherence upper-bound seeding: check previous match first.
    if (hintIdx >= 0 && hintIdx < tree.count) {
      const h3 = hintIdx * 3;
      const dx = px - P[h3], dy = py - P[h3 + 1], dz = pz - P[h3 + 2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 <= bestD2) {
        bestD2 = d2;
        bestIdx = hintIdx;
      }
    }

    let sp = 1;
    sNode[0] = 0;
    sDist[0] = 0;

    while (sp > 0) {
      sp--;
      if (sDist[sp] > bestD2) continue;
      const node = sNode[sp];
      const ax = axis[node];
      if (ax < 0) {
        const end = nodeB[node];
        for (let j = nodeA[node]; j < end; j++) {
          const j3 = j * 3;
          const dx = px - P[j3];
          const dy = py - P[j3 + 1];
          const dz = pz - P[j3 + 2];
          const d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < bestD2 || (bestIdx < 0 && d2 <= bestD2)) {
            bestD2 = d2;
            bestIdx = j;
          }
        }
      } else {
        const diff = (ax === 0 ? px : ax === 1 ? py : pz) - split[node];
        const diff2 = diff * diff;
        let nearC: number, farC: number;
        if (diff <= 0) {
          nearC = nodeA[node];
          farC = nodeB[node];
        } else {
          nearC = nodeB[node];
          farC = nodeA[node];
        }
        if (diff2 <= bestD2) {
          sNode[sp] = farC;
          sDist[sp] = diff2;
          sp++;
        }
        sNode[sp] = nearC;
        sDist[sp] = 0;
        sp++;
      }
    }

    this.lastBest = bestIdx;
    this.lastDist2 = bestD2;
    return bestIdx;
  }
}
