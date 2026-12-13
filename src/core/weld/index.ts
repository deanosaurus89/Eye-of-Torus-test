// Barrel export for the Weld Seam Inspection core (Phases A, B, and C)
// plus deterministic synthetic T-joint / butt-joint weld mesh generators for testing and demos.
export * from './types';
export * from './footline';
export * from './sections';
export * from './iso5817';

import type { CadAnalytic } from '../../cad/analytic';
import type { Vec3 } from '../linalg';
import type { WeldCadFaceInput } from './footline';
import type { ScanMeshInput } from './sections';

export interface SyntheticFilletOptions {
  /** Seam length along Z (mm, default 120). */
  length?: number;
  /** Base plate width along X and height along Y (mm, default 32). */
  plateSpan?: number;
  /** Nominal throat thickness a (mm, default 4.0). */
  throat?: number;
  /** Default convexity h above the flat triangle chord (mm, default 0.5). */
  convexity?: number;
  /** Optional gap intervals [s0, s1] in mm where no weld bead is deposited. */
  gaps?: [number, number][];
  /** Optional local thin-throat zone { s0, s1, throat }. */
  thinZone?: { s0: number; s1: number; throat: number };
  /** Optional local undercut zone { s0, s1, depth } on plate A toe. */
  undercutZone?: { s0: number; s1: number; depth: number };
  /** Number of lengthwise slices (default 240). */
  nz?: number;
  /** Number of cross-profile samples across the L-corner (default 72). */
  nu?: number;
  /** Deterministic Gaussian-like jitter amplitude (mm, default 0.02). */
  noise?: number;
}

export interface SyntheticJointResult {
  cadFaces: WeldCadFaceInput[];
  scan: ScanMeshInput;
  footPoints: Vec3[];
}

/**
 * Deterministic L-profile / T-joint fillet weld scan + matching 2-face CAD reference.
 * Plate A lies in y = 0 (x in [0, plateSpan], z in [0, length]), normal +Y.
 * Plate B lies in x = 0 (y in [0, plateSpan], z in [0, length]), normal +X.
 * Foot line runs along x = 0, y = 0, z in [0, length].
 */
export function generateSyntheticFilletJoint(opts: SyntheticFilletOptions = {}): SyntheticJointResult {
  const L = opts.length ?? 120;
  const span = opts.plateSpan ?? 32;
  const baseA = opts.throat ?? 4.0;
  const baseH = opts.convexity ?? 0.5;
  const gaps = opts.gaps ?? [];
  const thin = opts.thinZone;
  const uc = opts.undercutZone;
  const nz = Math.max(20, opts.nz ?? 240);
  const nu = Math.max(24, opts.nu ?? 72);
  const noiseAmp = opts.noise ?? 0.02;

  const hashNoise = (i: number, j: number) => {
    const v = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453;
    return ((v - Math.floor(v)) * 2 - 1) * noiseAmp;
  };

  // Parameterize the L-corner from (0, span) down plate B to (0, 0) and out plate A to (span, 0).
  // Use signed parameter p in [-span, +span]: p < 0 -> plate B (x=0, y=-p); p > 0 -> plate A (x=p, y=0).
  const ptsPerRow = nu + 1;
  const rows = nz + 1;
  const positions = new Float32Array(rows * ptsPerRow * 3);

  for (let iz = 0; iz < rows; iz++) {
    const s = (iz / nz) * L;
    const inGap = gaps.some(([g0, g1]) => s >= g0 && s <= g1);
    let a = baseA;
    if (thin && s >= thin.s0 && s <= thin.s1) {
      // Smooth blend over 2 mm edges
      const blend = Math.min(1, (s - thin.s0) / 2, (thin.s1 - s) / 2);
      a = baseA + (thin.throat - baseA) * Math.max(0, blend);
    }
    const zLeg = a * Math.SQRT2;
    const h = baseH;
    let ucDepth = 0;
    if (uc && s >= uc.s0 && s <= uc.s1) {
      const blend = Math.min(1, (s - uc.s0) / 2, (uc.s1 - s) / 2);
      ucDepth = uc.depth * Math.max(0, blend);
    }

    for (let iu = 0; iu < ptsPerRow; iu++) {
      const u = iu / nu; // 0..1
      const p = -span + u * 2 * span;
      let x: number;
      let y: number;

      if (inGap || Math.abs(p) >= zLeg) {
        if (p < 0) {
          x = 0;
          y = -p;
        } else {
          x = p;
          y = 0;
        }
        // Optional undercut groove just outside the plate A toe
        if (!inGap && ucDepth > 0 && p > zLeg && p < zLeg + 3.0) {
          const t = (p - zLeg) / 3.0;
          const groove = Math.sin(Math.PI * t);
          y -= ucDepth * groove * groove;
        }
      } else {
        // Inside the weld bead between toeB (0, zLeg) and toeA (zLeg, 0).
        // Map p in [-zLeg, +zLeg] to q in [0, 1] along the chord.
        const q = (p + zLeg) / (2 * zLeg);
        const cx = q * zLeg;
        const cy = (1 - q) * zLeg;
        // Outward bisector for 90-deg corner is (1/sqrt2, 1/sqrt2).
        const bump = h * Math.sin(Math.PI * q);
        x = cx + bump * Math.SQRT1_2;
        y = cy + bump * Math.SQRT1_2;
      }

      const n = hashNoise(iz, iu);
      const idx = (iz * ptsPerRow + iu) * 3;
      positions[idx] = x + n * 0.5;
      positions[idx + 1] = y + n * 0.5;
      positions[idx + 2] = s;
    }
  }

  const indices = new Uint32Array(nz * nu * 6);
  let k = 0;
  for (let iz = 0; iz < nz; iz++) {
    for (let iu = 0; iu < nu; iu++) {
      const a0 = iz * ptsPerRow + iu;
      const b0 = a0 + 1;
      const a1 = (iz + 1) * ptsPerRow + iu;
      const b1 = a1 + 1;
      indices[k++] = a0; indices[k++] = a1; indices[k++] = b0;
      indices[k++] = b0; indices[k++] = a1; indices[k++] = b1;
    }
  }

  // Two analytic CAD faces forming the 90-degree T-joint
  const faceAPos = new Float32Array([
    0, 0, 0,
    span, 0, 0,
    span, 0, L,
    0, 0, L,
  ]);
  const faceAIdx = new Uint32Array([0, 1, 2, 0, 2, 3]);
  const faceALoops: Vec3[][] = [[[0, 0, 0], [span, 0, 0], [span, 0, L], [0, 0, L]]];
  const geomA: CadAnalytic = { type: 'Ebene', origin: [span * 0.5, 0, L * 0.5], normal: [0, 1, 0], edges: [], loops: faceALoops };

  const faceBPos = new Float32Array([
    0, 0, 0,
    0, span, 0,
    0, span, L,
    0, 0, L,
  ]);
  const faceBIdx = new Uint32Array([0, 2, 1, 0, 3, 2]);
  const faceBLoops: Vec3[][] = [[[0, 0, 0], [0, span, 0], [0, span, L], [0, 0, L]]];
  const geomB: CadAnalytic = { type: 'Ebene', origin: [0, span * 0.5, L * 0.5], normal: [1, 0, 0], edges: [], loops: faceBLoops };

  const cadFaces: WeldCadFaceInput[] = [
    { id: 0, geom: geomA, positions: faceAPos, indices: faceAIdx, loops: faceALoops },
    { id: 1, geom: geomB, positions: faceBPos, indices: faceBIdx, loops: faceBLoops },
  ];

  const footPoints: Vec3[] = [[0, 0, 0], [0, 0, L]];
  return { cadFaces, scan: { positions, indices }, footPoints };
}

export interface SyntheticButtOptions {
  length?: number;
  plateSpan?: number;
  beadWidth?: number;
  reinforcement?: number;
  misalignment?: number;
  nz?: number;
  nu?: number;
}

/**
 * Deterministic butt weld scan along z in [0, length] with plates on x < 0 (y = misalignment)
 * and x > 0 (y = 0), joined by a raised crown of width `beadWidth` and height `reinforcement`.
 */
export function generateSyntheticButtJoint(opts: SyntheticButtOptions = {}): SyntheticJointResult {
  const L = opts.length ?? 100;
  const span = opts.plateSpan ?? 30;
  const w = opts.beadWidth ?? 10;
  const h = opts.reinforcement ?? 1.8;
  const e = opts.misalignment ?? 1.2;
  const nz = Math.max(20, opts.nz ?? 160);
  const nu = Math.max(24, opts.nu ?? 80);

  const ptsPerRow = nu + 1;
  const rows = nz + 1;
  const positions = new Float32Array(rows * ptsPerRow * 3);
  const halfW = w * 0.5;

  for (let iz = 0; iz < rows; iz++) {
    const s = (iz / nz) * L;
    for (let iu = 0; iu < ptsPerRow; iu++) {
      const u = iu / nu;
      const x = -span + u * 2 * span;
      let y: number;
      if (x < -halfW) {
        y = e;
      } else if (x > halfW) {
        y = 0;
      } else {
        const q = (x + halfW) / w; // 0..1 from plate B (y=e) to plate A (y=0)
        const base = e * (1 - q);
        y = base + h * Math.sin(Math.PI * q);
      }
      const idx = (iz * ptsPerRow + iu) * 3;
      positions[idx] = x;
      positions[idx + 1] = y;
      positions[idx + 2] = s;
    }
  }

  const indices = new Uint32Array(nz * nu * 6);
  let k = 0;
  for (let iz = 0; iz < nz; iz++) {
    for (let iu = 0; iu < nu; iu++) {
      const a0 = iz * ptsPerRow + iu;
      const b0 = a0 + 1;
      const a1 = (iz + 1) * ptsPerRow + iu;
      const b1 = a1 + 1;
      indices[k++] = a0; indices[k++] = b0; indices[k++] = a1;
      indices[k++] = b0; indices[k++] = b1; indices[k++] = a1;
    }
  }

  const faceAPos = new Float32Array([0, 0, 0, span, 0, 0, span, 0, L, 0, 0, L]);
  const faceBPos = new Float32Array([-span, 0, 0, 0, 0, 0, 0, 0, L, -span, 0, L]);
  const fIdx = new Uint32Array([0, 1, 2, 0, 2, 3]);
  const loopsA: Vec3[][] = [[[0, 0, 0], [span, 0, 0], [span, 0, L], [0, 0, L]]];
  const loopsB: Vec3[][] = [[[-span, 0, 0], [0, 0, 0], [0, 0, L], [-span, 0, L]]];
  const cadFaces: WeldCadFaceInput[] = [
    { id: 0, geom: { type: 'Ebene', origin: [span * 0.5, 0, L * 0.5], normal: [0, 1, 0], edges: [], loops: loopsA }, positions: faceAPos, indices: fIdx, loops: loopsA },
    { id: 1, geom: { type: 'Ebene', origin: [-span * 0.5, 0, L * 0.5], normal: [0, 1, 0], edges: [], loops: loopsB }, positions: faceBPos, indices: fIdx, loops: loopsB },
  ];

  return { cadFaces, scan: { positions, indices }, footPoints: [[0, 0, 0], [0, 0, L]] };
}
