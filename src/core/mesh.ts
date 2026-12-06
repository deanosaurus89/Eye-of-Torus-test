// Polygonmodell (Ist-Daten): verschweißte Knoten, Dreiecke, Normalen, Nachbarschaften.
export interface MeshData {
  name: string;
  positions: Float32Array;   // 3*nv
  indices: Uint32Array;      // 3*nt (leer bei Punktwolke)
  vertexNormals?: Float32Array;
  faceNormals?: Float32Array; // 3*nt, Einheitsvektoren
  faceAreas?: Float32Array;
}

/** Merge duplicate vertices on a grid. The key is a number, not a string, so a multi-million triangle STL does not allocate one string per corner. */
export function weld(tri: Float32Array, tol = 1e-5): { positions: Float32Array; indices: Uint32Array } {
  const n = tri.length / 3;
  const inv = 1 / tol;
  const idx = new Uint32Array(n);
  const pos: number[] = [];
  const qxA: number[] = [];
  const qyA: number[] = [];
  const qzA: number[] = [];
  const next: number[] = [];
  const heads = new Map<number, number>();
  const hash = (x: number, y: number, z: number) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0;
  for (let i = 0; i < n; i++) {
    const x = tri[3 * i], y = tri[3 * i + 1], z = tri[3 * i + 2];
    const qx = Math.round(x * inv), qy = Math.round(y * inv), qz = Math.round(z * inv);
    const h = hash(qx, qy, qz);
    let id = -1;
    for (let at = heads.get(h) ?? -1; at >= 0; at = next[at]) {
      if (qxA[at] === qx && qyA[at] === qy && qzA[at] === qz) { id = at; break; }
    }
    if (id < 0) {
      id = pos.length / 3;
      qxA.push(qx); qyA.push(qy); qzA.push(qz);
      next.push(heads.get(h) ?? -1);
      heads.set(h, id);
      pos.push(x, y, z);
    }
    idx[i] = id;
  }
  return { positions: new Float32Array(pos), indices: idx };
}

export function computeNormals(m: MeshData): void {
  const p = m.positions, f = m.indices, nt = f.length / 3, nv = p.length / 3;
  const fn = new Float32Array(3 * nt), fa = new Float32Array(nt), vn = new Float32Array(3 * nv);
  for (let t = 0; t < nt; t++) {
    const a = 3 * f[3 * t], b = 3 * f[3 * t + 1], c = 3 * f[3 * t + 2];
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    fa[t] = 0.5 * l;
    if (l > 0) { fn[3 * t] = nx / l; fn[3 * t + 1] = ny / l; fn[3 * t + 2] = nz / l; }
    for (const v of [a, b, c]) { vn[v] += nx; vn[v + 1] += ny; vn[v + 2] += nz; }
  }
  for (let v = 0; v < nv; v++) {
    const l = Math.hypot(vn[3 * v], vn[3 * v + 1], vn[3 * v + 2]) || 1;
    vn[3 * v] /= l; vn[3 * v + 1] /= l; vn[3 * v + 2] /= l;
  }
  m.faceNormals = fn; m.faceAreas = fa; m.vertexNormals = vn;
}

/** CSR: Knoten -> anliegende Dreiecke. */
export function vertexTriangles(m: MeshData): { offsets: Uint32Array; tris: Uint32Array } {
  const nv = m.positions.length / 3, f = m.indices;
  const cnt = new Uint32Array(nv + 1);
  for (let i = 0; i < f.length; i++) cnt[f[i] + 1]++;
  for (let i = 0; i < nv; i++) cnt[i + 1] += cnt[i];
  const fill = cnt.slice(0, nv);
  const tris = new Uint32Array(f.length);
  for (let i = 0; i < f.length; i++) tris[fill[f[i]]++] = (i / 3) | 0;
  return { offsets: cnt, tris };
}

export function bounds(m: MeshData) {
  const p = m.positions;
  const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) {
    if (p[i + k] < mn[k]) mn[k] = p[i + k]; if (p[i + k] > mx[k]) mx[k] = p[i + k];
  }
  return { min: mn, max: mx, diag: Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) };
}
