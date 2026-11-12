// Snap a navigation-cube click to an axis-aligned view of the active coordinate system.
// The direction is the CS axis (or combination) closest to the clicked face.
// The up vector is the remaining CS axis that needs the least roll from the current camera.
import { add, dot, norm, scale, sub, unit, type Vec3 } from './linalg';

export type AxisTrio = [Vec3, Vec3, Vec3];

const WORLD: AxisTrio = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

/** Camera offset (target → eye) and up after clicking a cube face, edge or corner. */
export function snapAxisView(clicked: Vec3, fromTarget: Vec3, camUp: Vec3, axes?: AxisTrio | null): { dir: Vec3; up: Vec3 } {
  const A = (axes ?? WORLD).map((a) => unit(norm(a) > 1e-8 ? a : [0, 0, 1])) as AxisTrio;
  const click = norm(clicked) > 1e-8 ? unit(clicked) : [0, 0, 1] as Vec3;
  const view = norm(fromTarget) > 1e-8 ? unit(fromTarget) : click;
  const parts: Vec3[] = [];
  for (let k = 0; k < 3; k++) {
    if (Math.abs(clicked[k]) < 0.5) continue;
    const w: Vec3 = [0, 0, 0];
    w[k] = Math.sign(clicked[k]) || 1;
    let best = 0, bestD = -1, sign = 1;
    for (let i = 0; i < 3; i++) {
      const dp = dot(w, A[i]);
      if (Math.abs(dp) > bestD) { bestD = Math.abs(dp); best = i; sign = dp >= 0 ? 1 : -1; }
    }
    parts.push(scale(A[best], sign));
  }
  let dir = parts.length ? parts.reduce((s, p) => add(s, p), [0, 0, 0] as Vec3) : view;
  if (norm(dir) < 1e-8) dir = view;
  dir = unit(dir);
  // A face click that is the view we are already near must not flip 180°.
  if (parts.length === 1 && dot(dir, view) < 0 && dot(click, view) > 0.2) dir = scale(dir, -1);
  const up0 = norm(camUp) > 1e-8 ? unit(camUp) : [0, 0, 1] as Vec3;
  let up: Vec3 = [0, 0, 1];
  let best = -Infinity;
  for (const a of A) {
    if (Math.abs(dot(unit(a), dir)) > 0.85) continue;
    for (const s of [1, -1]) {
      const c = scale(a, s);
      const score = dot(c, up0);
      if (score > best) { best = score; up = c; }
    }
  }
  const proj = sub(up, scale(dir, dot(up, dir)));
  if (norm(proj) > 1e-6) up = unit(proj);
  return { dir, up };
}
