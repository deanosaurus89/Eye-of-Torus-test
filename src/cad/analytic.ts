// Serializable analytic geometry of a CAD face (no OpenCascade objects). Filled when a STEP/IGES model is read.
export type V3 = [number, number, number];
export interface CadCurve {
  kind: 'line' | 'circle' | 'other';
  mid: V3;
  length: number;
  /** line segment */
  a?: V3; b?: V3;
  /** circle */
  center?: V3; normal?: V3; radius?: number;
  /** Circle edge, angle of the start about `normal` (basis) and sweep in (0, 2π]. Omitted on a full turn. */
  ang0?: number;
  sweep?: number;
}
export interface CadAnalytic {
  type: 'Ebene' | 'Zylinder' | 'Kegel' | 'Kugel' | 'Torus' | 'NURBS';
  /** point on the surface: plane origin, a point on the axis, sphere/torus centre, or a NURBS sample */
  origin: V3;
  /** plane normal or axis direction */
  normal: V3;
  radius?: number;
  /** cone half-angle, radians */
  halfAngle?: number;
  apex?: V3;
  /** torus tube radius */
  minor?: number;
  /** extent along the axis, measured from `origin` (cylinder) or from the apex (cone) */
  t0?: number; t1?: number;
  edges: CadCurve[];
  /** Outer loop first, then islands. Polylines on the face, used to trim the analytic patch. */
  loops?: V3[][];
  /** Pcurve samples, parallel to `loops`. (u, v) on the face, so a periodic surface is trimmed in its own domain. */
  uv?: [number, number][][];
  /** 0 when that parameter is not periodic. */
  uPeriod?: number;
  vPeriod?: number;
  /** Surface X direction (u = 0). Together with `origin` and `normal` it maps (u, v) back to 3D. */
  uAxis?: V3;
  /** OCCT parameter frame. Pcurve (u, v) maps through this, not through a fitted centre. */
  domain?: SurfDomain;
}

/** Analytic surface in its own (u, v), matching BRepAdaptor_Surface::Value. */
export interface SurfDomain {
  kind: 'plane' | 'cylinder' | 'cone' | 'sphere' | 'torus';
  origin: V3;
  axis: V3;
  uAxis: V3;
  /** Cylinder radius, cone reference radius, sphere radius, or torus major radius. */
  radius?: number;
  /** Cone semi-angle, radians, with the sign of the surface. */
  semi?: number;
  /** Torus tube radius. */
  minor?: number;
}
