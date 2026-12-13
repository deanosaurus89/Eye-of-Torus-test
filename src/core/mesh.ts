// Polygonmodell (Ist-Daten): verschweißte Knoten, Dreiecke, Normalen, Nachbarschaften.
export interface MeshData {
  name: string;
  positions: Float32Array;   // 3*nv
  indices: Uint32Array;      // 3*nt (leer bei Punktwolke)
  vertexNormals?: Float32Array;
  faceNormals?: Float32Array; // 3*nt, Einheitsvektoren
  faceAreas?: Float32Array;
}

/** Merge duplicate vertices on a grid. Open addressing, integer keys, no per-vertex string or Map entry. */
export function weld(tri: Float32Array, tol = 1e-5): { positions: Float32Array; indices: Uint32Array } {
  const n = tri.length / 3;
  const inv = 1 / tol;
  const idx = new Uint32Array(n);
  const hash = (x: number, y: number, z: number) => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0;
  let cap = 1024;
  while (cap < Math.max(16, n / 3)) cap <<= 1;
  let mask = cap - 1;
  let growAt = (cap * 0.65) | 0;
  let qxA = new Int32Array(cap);
  let qyA = new Int32Array(cap);
  let qzA = new Int32Array(cap);
  let idA = new Int32Array(cap);
  let used = new Uint8Array(cap);
  const pos = new Float32Array(n * 3);
  let nv = 0;
  const rehash = () => {
    const ncap = cap << 1;
    const nmask = ncap - 1;
    const nqx = new Int32Array(ncap), nqy = new Int32Array(ncap), nqz = new Int32Array(ncap), nid = new Int32Array(ncap), nu = new Uint8Array(ncap);
    for (let i = 0; i < cap; i++) {
      if (!used[i]) continue;
      let at = hash(qxA[i], qyA[i], qzA[i]) & nmask;
      while (nu[at]) at = (at + 1) & nmask;
      nu[at] = 1; nqx[at] = qxA[i]; nqy[at] = qyA[i]; nqz[at] = qzA[i]; nid[at] = idA[i];
    }
    cap = ncap; mask = nmask; growAt = (cap * 0.65) | 0; qxA = nqx; qyA = nqy; qzA = nqz; idA = nid; used = nu;
  };
  for (let i = 0; i < n; i++) {
    const i3 = i * 3;
    const x = tri[i3], y = tri[i3 + 1], z = tri[i3 + 2];
    const qx = Math.round(x * inv), qy = Math.round(y * inv), qz = Math.round(z * inv);
    if (nv >= growAt) rehash();
    let at = hash(qx, qy, qz) & mask;
    let id = -1;
    while (used[at]) {
      if (qxA[at] === qx && qyA[at] === qy && qzA[at] === qz) { id = idA[at]; break; }
      at = (at + 1) & mask;
    }
    if (id < 0) {
      id = nv;
      used[at] = 1; qxA[at] = qx; qyA[at] = qy; qzA[at] = qz; idA[at] = id;
      pos[3 * nv] = x; pos[3 * nv + 1] = y; pos[3 * nv + 2] = z;
      nv++;
    }
    idx[i] = id;
  }
  return { positions: pos.slice(0, nv * 3), indices: idx };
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
    if (l > 0) { const inv = 1 / l; fn[3 * t] = nx * inv; fn[3 * t + 1] = ny * inv; fn[3 * t + 2] = nz * inv; }
    vn[a] += nx; vn[a + 1] += ny; vn[a + 2] += nz;
    vn[b] += nx; vn[b + 1] += ny; vn[b + 2] += nz;
    vn[c] += nx; vn[c + 1] += ny; vn[c + 2] += nz;
  }
  for (let v = 0; v < nv; v++) {
    const v3 = v * 3;
    const l = Math.hypot(vn[v3], vn[v3 + 1], vn[v3 + 2]) || 1;
    const inv = 1 / l;
    vn[v3] *= inv; vn[v3 + 1] *= inv; vn[v3 + 2] *= inv;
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
