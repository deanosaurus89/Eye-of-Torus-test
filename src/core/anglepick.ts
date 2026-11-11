// Cursor quadrant while an angle is being created (2026.0.57).
// The two feature directions are lines through the vertex. The cursor sits in one of the
// four sectors: the acute wedges, or the adjacent 180−x wedges. Alt (and a phone double-tap)
// asks for 360−x instead. The stored inspection values stay the three separate controls.
import { cross, dot, norm, unit, type Vec3 } from './linalg';
import type { AngleVariant } from './anglevar';

const TAU = Math.PI * 2;
const wrap = (a: number) => {
  let x = a % TAU;
  if (x < 0) x += TAU;
  return x;
};

/**
 * `u` and `v` are the two legs from the vertex (not necessarily unit).
 * `offset` is the cursor minus the vertex, in the same space.
 * `alt` forces the explement.
 */
export function angleVariantFromCursor(u: Vec3, v: Vec3, offset: Vec3, alt: boolean): AngleVariant {
  if (alt) return 'explement';
  if (norm(u) < 1e-12 || norm(v) < 1e-12 || norm(offset) < 1e-12) return 'acute';
  const U = unit(u), V = unit(v);
  const n = cross(U, V);
  if (norm(n) < 1e-8) return 'acute';
  const N = unit(n);
  const side = unit(cross(N, U));
  const ang = (d: Vec3) => wrap(Math.atan2(dot(d, side), dot(d, U)));
  const cuts = [0, ang(V), wrap(Math.PI), wrap(ang(V) + Math.PI)].sort((x, y) => x - y);
  const uniq: number[] = [];
  for (const x of cuts) if (!uniq.length || x - uniq[uniq.length - 1] > 1e-6) uniq.push(x);
  if (uniq.length < 2) return 'acute';
  const c = ang(offset);
  let i = uniq.length - 1;
  for (let k = 0; k < uniq.length; k++) if (c + 1e-9 >= uniq[k]) i = k;
  const start = uniq[i];
  const end = uniq[(i + 1) % uniq.length];
  let width = end - start;
  if (width <= 1e-8) width += TAU;
  const theta = Math.acos(Math.min(1, Math.abs(dot(U, V))));
  const toAcute = Math.abs(width - theta);
  const toSupp = Math.abs(width - (Math.PI - theta));
  return toAcute <= toSupp ? 'acute' : 'supplement';
}
