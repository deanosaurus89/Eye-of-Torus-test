/**
 * Length of a deviation whisker. The requested exaggeration is kept while it
 * stays inside a fraction of the feature. A small feature with a large
 * deviation does not grow a spike across the part, and a flat face at ×50
 * does not become a wall.
 */
export function whiskerLength(deviation: number, exag: number, featureSize: number): number {
  const raw = deviation * exag;
  const size = Math.max(featureSize, Math.abs(deviation), 1e-6);
  const cap = Math.max(Math.abs(deviation) * 2, size * 0.2);
  const lim = Math.min(Math.abs(raw), cap);
  return raw < 0 ? -lim : lim;
}

/** Diagonal of an axis-aligned box of xyz positions. One sample in `step`. */
export function cloudSize(pos: ArrayLike<number>, step = 1): number {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, n = 0;
  for (let i = 0; i < pos.length; i += 3 * Math.max(1, step)) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    if (x < x0) x0 = x; if (y < y0) y0 = y; if (z < z0) z0 = z;
    if (x > x1) x1 = x; if (y > y1) y1 = y; if (z > z1) z1 = z;
    n++;
  }
  if (!n) return 1;
  return Math.hypot(x1 - x0, y1 - y0, z1 - z0) || 1;
}
