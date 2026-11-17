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

const WORLD_AXES: AxisTrio = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

/** True when the triad is the world frame, within a small tolerance. */
export function isWorldAxes(axes?: AxisTrio | null): boolean {
  if (!axes) return true;
  for (let i = 0; i < 3; i++) {
    const d = Math.abs(axes[i][0] - WORLD_AXES[i][0]) + Math.abs(axes[i][1] - WORLD_AXES[i][1]) + Math.abs(axes[i][2] - WORLD_AXES[i][2]);
    if (d > 1e-6) return false;
  }
  return true;
}

/**
 * Camera offset (target → eye) and up for a named view of the active coordinate system.
 * +Z looks down the CS Z axis. Iso is the same corner as the world isometric, in that frame.
 */
export function standardViewDir(name: '+X' | '-X' | '+Y' | '-Y' | '+Z' | '-Z' | 'iso', axes?: AxisTrio | null): { dir: Vec3; up: Vec3 } {
  const A = (axes && !isWorldAxes(axes) ? axes : WORLD_AXES).map((a) => unit(norm(a) > 1e-8 ? a : [0, 0, 1])) as AxisTrio;
  const signed = (i: 0 | 1 | 2, s: number): Vec3 => scale(A[i], s);
  let dir: Vec3;
  if (name === 'iso') dir = unit(add(add(signed(0, 1), scale(signed(1, 1), -1.3)), scale(signed(2, 1), 1.1)));
  else {
    const sign = name.startsWith('-') ? -1 : 1;
    const axis = name.endsWith('X') ? 0 : name.endsWith('Y') ? 1 : 2;
    dir = signed(axis as 0 | 1 | 2, sign);
  }
  let up: Vec3 = Math.abs(dot(dir, A[2])) > 0.9 ? A[1] : A[2];
  const proj = sub(up, scale(dir, dot(up, dir)));
  up = norm(proj) > 1e-6 ? unit(proj) : A[0];
  return { dir, up };
}
