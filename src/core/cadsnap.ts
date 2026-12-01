// Snap a CAD pick onto an edge curve or a vertex. The surface is the fallback.
import { add, basis, dot, norm, scale, sub, unit, type Vec3 } from './linalg';

export interface SnapEdge {
  kind: 'line' | 'circle' | 'other';
  a?: Vec3; b?: Vec3;
  center?: Vec3; normal?: Vec3; radius?: number;
  ang0?: number; sweep?: number;
}

export interface CadSnap { point: Vec3; kind: 'vertex' | 'curve'; normal?: Vec3; dist: number }

function dist(a: Vec3, b: Vec3): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function onSegment(p: Vec3, a: Vec3, b: Vec3): { point: Vec3; end: boolean } {
  const ab = sub(b, a);
  const L2 = dot(ab, ab) || 1;
  let t = dot(sub(p, a), ab) / L2;
  t = Math.max(0, Math.min(1, t));
  return { point: add(a, scale(ab, t)), end: t < 0.02 || t > 0.98 };
}

function onCircle(p: Vec3, c: Vec3, normal: Vec3, radius: number, ang0?: number, sweep?: number): { point: Vec3; end: boolean } {
  const n = unit(normal);
  const rel = sub(p, c);
  const h = dot(rel, n);
  const plane = sub(rel, scale(n, h));
  const [u, v] = basis(n);
  let ang = Math.atan2(dot(plane, v), dot(plane, u));
  let end = false;
  if (sweep != null && ang0 != null && sweep < Math.PI * 2 - 1e-3) {
    let d = ang - ang0;
    while (d < 0) d += Math.PI * 2;
    while (d >= Math.PI * 2) d -= Math.PI * 2;
    if (d > sweep) {
      const use = (d - sweep) < (Math.PI * 2 - d) ? sweep : 0;
      ang = ang0 + use;
      end = true;
    } else if (d < 0.04 || sweep - d < 0.04) end = true;
  }
  const dir = add(scale(u, Math.cos(ang)), scale(v, Math.sin(ang)));
  return { point: add(c, scale(unit(norm(plane) < 1e-9 ? u : dir), radius)), end };
}

/** Nearest edge point within `tol` millimetres, or null so the caller keeps the surface hit. */
export function snapToCadEdges(point: Vec3, edges: SnapEdge[], tol: number): CadSnap | null {
  let best: CadSnap | null = null;
  for (const e of edges) {
    let hit: { point: Vec3; end: boolean } | null = null;
    let normal: Vec3 | undefined;
    if (e.kind === 'line' && e.a && e.b) hit = onSegment(point, e.a, e.b);
    else if (e.kind === 'circle' && e.center && e.normal && e.radius) {
      hit = onCircle(point, e.center, e.normal, e.radius, e.ang0, e.sweep);
      normal = unit(e.normal);
    }
    if (!hit) continue;
    const d = dist(point, hit.point);
    if (d > tol) continue;
    if (!best || d < best.dist) best = { point: hit.point, kind: hit.end ? 'vertex' : 'curve', normal, dist: d };
  }
  return best;
}
