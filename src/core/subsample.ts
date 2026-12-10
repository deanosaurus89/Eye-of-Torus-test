/** Even stride: 10 % of 3 million points is about 300 000 points, spread through the cloud. 100 keeps every point. */
export function strideIndices(pos: ArrayLike<number>, percent: number): Uint32Array | null {
  const n = Math.floor(pos.length / 3);
  if (n <= 0) return new Uint32Array(0);
  if (!(percent > 0) || percent >= 100) return null;
  const want = Math.max(1, Math.min(n, Math.round(n * percent / 100)));
  if (want >= n) return null;
  const out = new Uint32Array(want);
  const step = n / want;
  for (let k = 0; k < want; k++) out[k] = Math.min(n - 1, Math.floor(k * step));
  return out;
}

/** Best-fit source thinning. 100 keeps every point. Any smaller percent keeps about that share, one point per voxel, lowest index in each voxel. */
export function voxelIndices(pos: ArrayLike<number>, percent: number): Uint32Array | null {
  const n = Math.floor(pos.length / 3);
  if (n <= 0) return new Uint32Array(0);
  if (!(percent > 0) || percent >= 100) return null;
  const want = Math.max(1, Math.min(n, Math.round(n * percent / 100)));
  if (want >= n) return null;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  const touch = (i: number) => {
    const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2];
    if (x < x0) x0 = x; if (y < y0) y0 = y; if (z < z0) z0 = z;
    if (x > x1) x1 = x; if (y > y1) y1 = y; if (z > z1) z1 = z;
  };
  const step = Math.max(1, Math.floor(n / 20000));
  for (let i = 0; i < n; i += step) touch(i);
  touch(n - 1);
  const dx = Math.max(x1 - x0, 0), dy = Math.max(y1 - y0, 0), dz = Math.max(z1 - z0, 0);
  const span = Math.max(dx, dy, dz, 1e-9);
  const axes = [dx, dy, dz].filter((v) => v > span * 1e-8);
  const dim = Math.max(1, axes.length);
  const vol = (axes.length ? axes : [span]).reduce((a, v) => a * v, 1);
  let cell = Math.pow(vol / want, 1 / dim);
  if (!Number.isFinite(cell) || cell <= 0) cell = span;
  const map = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2];
    const key = `${Math.floor((x - x0) / cell)},${Math.floor((y - y0) / cell)},${Math.floor((z - z0) / cell)}`;
    if (!map.has(key)) map.set(key, i);
  }
  let ids = [...map.values()];
  if (ids.length > want) {
    ids.sort((a, b) => a - b);
    const st = ids.length / want;
    const out: number[] = [];
    for (let k = 0; k < want; k++) out.push(ids[Math.min(ids.length - 1, Math.floor(k * st))]!);
    ids = out;
  }
  ids.sort((a, b) => a - b);
  return Uint32Array.from(ids);
}
