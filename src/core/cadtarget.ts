// CAD surface samples for best fit. The page copies triangle buffers in short slices and the
// calculation thread walks them. A single face must not be one long task on the page.

const CHUNK = 262144;

/** Copy a typed array, yielding between slices. `longest` is the longest uninterrupted copy. */
export async function cloneTyped<T extends Float32Array | Uint32Array>(src: T, stop: () => boolean): Promise<{ copy: T; longest: number }> {
  const copy = new (src.constructor as new (n: number) => T)(src.length);
  let longest = 0;
  if (!src.length) return { copy, longest };
  for (let i = 0; i < src.length; i += CHUNK) {
    if (stop()) throw new Error('Cancelled');
    const t0 = performance.now();
    copy.set(src.subarray(i, Math.min(src.length, i + CHUNK)) as T, i);
    longest = Math.max(longest, performance.now() - t0);
    await new Promise((r) => setTimeout(r, 0));
  }
  return { copy, longest };
}

/** Append triangle centroids and unit normals. `step` skips triangles. Returns the new write index (floats). */
export function sampleTriangles(pos: ArrayLike<number>, ix: ArrayLike<number>, step: number, out: Float32Array, at: number, stop: () => boolean): number {
  const tris = (ix.length / 3) | 0;
  const cap = out.length;
  const jump = Math.max(1, step | 0);
  for (let t = 0, n = 0; t < tris; t += jump, n++) {
    if ((n & 2047) === 0 && stop()) return at;
    const a = ix[3 * t], b = ix[3 * t + 1], c = ix[3 * t + 2];
    if (a == null || b == null || c == null) continue;
    const a3 = 3 * a, b3 = 3 * b, c3 = 3 * c;
    const ax = pos[a3], ay = pos[a3 + 1], az = pos[a3 + 2];
    const bx = pos[b3], by = pos[b3 + 1], bz = pos[b3 + 2];
    const cx = pos[c3], cy = pos[c3 + 1], cz = pos[c3 + 2];
    const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay);
    const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    const nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    const ln = Math.hypot(nx, ny, nz);
    if (ln < 1e-12) continue;
    if (at + 6 > cap) return at;
    out[at] = (ax + bx + cx) / 3;
    out[at + 1] = (ay + by + cy) / 3;
    out[at + 2] = (az + bz + cz) / 3;
    out[at + 3] = nx / ln;
    out[at + 4] = ny / ln;
    out[at + 5] = nz / ln;
    at += 6;
  }
  return at;
}
