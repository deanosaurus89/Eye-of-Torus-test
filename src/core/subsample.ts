/** Best-fit source thinning. 1 keeps every point. 4, 16 and 64 keep about one point per that many, one per voxel, lowest index in each voxel. */
export function voxelIndices(pos: ArrayLike<number>, every: number): Uint32Array | null {
  const n = Math.floor(pos.length / 3);
  if (n <= 0) return new Uint32Array(0);
  if (!(every > 1)) return null;
  const want = Math.max(1, Math.floor(n / every));
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  const touch = (i: number) => {
    const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2];
    if (x < x0) x0 = x; if (y < y0) y0 = y; if (z < z0) z0 = z;
    if (x > x1) x1 = x; if (y > y1) y1 = y; if (z > z1) z1 = z;
  };
  const step = Math.max(1, Math.floor(n / 20000));
  for (let i = 0; i < n; i += step) touch(i);
  touch(n - 1);
  const dx = Math.max(x1 - x0, 1e-9), dy = Math.max(y1 - y0, 1e-9), dz = Math.max(z1 - z0, 1e-9);
  const cell = Math.cbrt((dx * dy * dz) / want);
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
