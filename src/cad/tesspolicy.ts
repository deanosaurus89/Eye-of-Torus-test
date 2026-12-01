// Display mesh versus analytic create.
// The mesher builds a triangle mesh for the 3D view, ray picking and a future
// scan-to-CAD colour map. Nominal create and fits use the OpenCascade analytic
// face (plane, cylinder, cone, sphere, torus) or, for a NURBS face, a sample
// cloud taken from the surface — not the coarse display triangles.
// Orbit and zoom reuse the mesh already on the GPU; only a tolerance change
// asks the worker to remesh the shape it still holds (no second IGES/STEP read).

export interface TessTol { linear: number; angular: number; relative: boolean }

/** Chord ~0.0005 × the bounding-box diagonal, clamped to 0.01…0.15 mm.
 *  Angular deflection stays near 0.15 rad (~8.6°) so fillets and bores stay round.
 *  A huge assembly relaxes the chord, never past 0.15 mm. */
export function defaultDisplayDeflection(diag: number, faces = 1): { linear: number; angular: number } {
  const d = Number.isFinite(diag) && diag > 0 ? diag : 1;
  let linear = Math.min(0.15, Math.max(0.01, d * 0.0005));
  const angular = 0.15;
  const around = Math.ceil((2 * Math.PI) / angular);
  const rows = Math.max(1, d / linear);
  const est = Math.max(1, faces) * around * rows * 0.25;
  if (est > 1_500_000) linear = Math.min(0.15, linear * est / 1_500_000);
  return { linear, angular };
}

export function resolveTess(diag: number, stored: Partial<TessTol> | null | undefined): TessTol {
  const d = defaultDisplayDeflection(diag);
  // Tolerances saved before 2026.0.78.1 were the coarse display mesh. Do not keep them.
  const legacy = !!stored && ((stored.linear ?? 0) > 0.5 || (stored.angular ?? 0) > 0.5);
  const use = legacy ? null : stored;
  const linear = Math.min(0.5, Math.max(0.01, use?.linear ?? d.linear));
  const angular = Math.min(0.5, Math.max(0.12, use?.angular ?? d.angular));
  return { linear, angular, relative: !!use?.relative };
}

/** True when create can ignore the display mesh and use the stored analytic face. */
export function createFromAnalytic(geomType: string | null | undefined): boolean {
  return !!geomType && geomType !== 'NURBS';
}
