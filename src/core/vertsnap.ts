// Snap a click to a mesh node. The hit triangle's three vertices are the only candidates.
import type { Vec3 } from './linalg';

export interface VertexSnap { index: number; point: Vec3 }

/** Closest vertex of triangle `tri` to `point`. Returns null when the triangle is missing. */
export function nearestTriangleVertex(positions: ArrayLike<number>, indices: ArrayLike<number>, tri: number, point: Vec3): VertexSnap | null {
  if (tri < 0 || indices.length < 3 * (tri + 1)) return null;
  let best = -1;
  let bd = Infinity;
  let at: Vec3 = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const i = indices[3 * tri + k];
    if (i < 0 || 3 * i + 2 >= positions.length) continue;
    const p: Vec3 = [positions[3 * i], positions[3 * i + 1], positions[3 * i + 2]];
    const d = (p[0] - point[0]) ** 2 + (p[1] - point[1]) ** 2 + (p[2] - point[2]) ** 2;
    if (d < bd) { bd = d; best = i; at = p; }
  }
  return best < 0 ? null : { index: best, point: at };
}
