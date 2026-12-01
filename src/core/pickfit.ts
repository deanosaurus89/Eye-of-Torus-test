// Point-pick construction. Cylinder and cone are not a free best-fit:
// the first three points are a circle, and the fourth sets the length (cylinder)
// or the length and the second radius (cone).
import type { FitResult, GeomType } from './fit';
import { canonical, fitCircle3D } from './fit';
import { add, dot, norm, scale, sub, unit, type Vec3 } from './linalg';

const ZERO = { rms: 0, form: 0, maxPos: 0, maxNeg: 0 };

/** How many picks Create needs. Cylinder and cone are 3 + 1, not a 5- or 6-point fit. */
export const PICK_NEED: Partial<Record<GeomType | 'Abstand', number>> = {
  Punkt: 1, Linie: 2, Ebene: 3, Kreis: 3, Kugel: 4, Zylinder: 4, Kegel: 4, Abstand: 2,
};

/** Live sentence in the create dialog. X is how many picks are already placed. */
export function pickGuide(type: string, picked: number): string {
  const n = Math.max(0, picked);
  if (type === 'Punkt') return 'Pick 1 point';
  if (type === 'Linie') return `Pick 2 points for the line — ${Math.min(n, 2)}/2`;
  if (type === 'Ebene') return `Pick 3 points on the plane — ${Math.min(n, 3)}/3`;
  if (type === 'Kreis') return `Pick 3 points on the circle — ${Math.min(n, 3)}/3`;
  if (type === 'Kugel') return `Pick 4 points on the sphere — ${Math.min(n, 4)}/4`;
  if (type === 'Zylinder') return `Pick 3 points for the circle (${Math.min(n, 3)}/3), then 1 point for the length`;
  if (type === 'Kegel') return `Pick 3 points for the base circle (${Math.min(n, 3)}/3), then 1 point for length & second radius`;
  return 'Pick points on the model';
}

function tipOf(pts: Vec3[]): Vec3 {
  return pts[pts.length - 1];
}

/** Circle from points 1–3, length from the last point projected onto that axis. */
export function cylinderFromPicks(pts: Vec3[]): FitResult {
  if (pts.length < 4) throw new Error('Cylinder: 3 points for the circle, then 1 point for the length');
  const circ = fitCircle3D(pts.slice(0, 3));
  let axis = unit(circ.normal);
  const base = circ.center;
  let h = dot(sub(tipOf(pts), base), axis);
  if (Math.abs(h) < 1e-4) throw new Error('The length point lies in the circle plane.');
  if (h < 0) { axis = scale(axis, -1); h = -h; }
  const r = circ.radius ?? 0;
  return {
    type: 'Zylinder', center: add(base, scale(axis, h / 2)), normal: canonical(axis),
    radius: r, diameter: 2 * r, length: h, n: pts.length, ...ZERO,
  };
}

/** Circle from points 1–3 (R1). The last point sets the height and R2. */
export function coneFromPicks(pts: Vec3[]): FitResult {
  if (pts.length < 4) throw new Error('Cone: 3 points for the base circle, then 1 point for length and second radius');
  const circ = fitCircle3D(pts.slice(0, 3));
  const R1 = circ.radius ?? 0;
  const n0 = unit(circ.normal);
  const base = circ.center;
  const tip = tipOf(pts);
  const hSigned = dot(sub(tip, base), n0);
  if (Math.abs(hSigned) < 1e-4) throw new Error('The fourth point lies in the base plane.');
  const R2 = norm(sub(sub(tip, base), scale(n0, hSigned)));
  if (Math.abs(R1 - R2) < 1e-4) throw new Error('The fourth point has the same radius as the base circle.');
  const end1 = base;
  const end2 = add(base, scale(n0, hSigned));
  const small = R1 <= R2 ? end1 : end2;
  const large = R1 <= R2 ? end2 : end1;
  const Rs = Math.min(R1, R2), Rl = Math.max(R1, R2);
  const axis = unit(sub(large, small));
  const length = norm(sub(large, small));
  const halfAngle = Math.atan2(Rl - Rs, length);
  const apex = add(small, scale(axis, -Rs / Math.tan(halfAngle)));
  return {
    type: 'Kegel', center: add(small, scale(axis, length / 2)), normal: axis, apex,
    radius: (Rs + Rl) / 2, diameter: Rs + Rl, length, halfAngle, n: pts.length, ...ZERO,
  };
}
