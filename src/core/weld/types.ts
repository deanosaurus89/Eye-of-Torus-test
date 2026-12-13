// Weld seam inspection data model (Phases A, B, and C — ISO 2553 / ISO 5817 / ISO 6520-1).
import type { Vec3 } from '../linalg';

export type WeldType = 'fillet' | 'butt';
export type NominalLetter = 'a' | 'z';
export type ArrowSide = 'A' | 'B' | 'both';
export type QualityLevel = 'B' | 'C' | 'D';
export type WeldCharacteristic = 'a' | 'z1' | 'z2' | 'h' | 'undercut' | 'toeAngle' | 'misalignment';
export type WeldStatus = 'pass' | 'near' | 'fail' | 'gap' | 'not_evaluable' | 'info';

export type WeldSource =
  | { kind: 'cad_faces'; faceA: number; faceB: number }
  | { kind: 'mesh_polyline'; points: Vec3[] };

export interface WeldSpec {
  name: string;
  type: WeldType;
  source: WeldSource;
  /** ISO 2553 throat thickness 'a' or leg length 'z' (letter is mandatory for fillet). */
  nominalLetter: NominalLetter;
  nominalSize: number;
  nominalLength: number;
  arrowSide: ArrowSide;
  /** Offset distances along plate A and plate B from the foot line (mm). */
  offsetA: number;
  offsetB: number;
  /** Minimum uninterrupted gap length counted as a weld gap (mm, default 2.0). */
  gapThreshold: number;
  /** Distance between perpendicular cross-sections along the foot line (mm, default 2.0). */
  sectionSpacing: number;
  /** Base plate thickness t (mm), used for ISO 5817 undercut / misalignment limits. */
  plateThickness: number;
  /** ISO 5817 quality level. */
  qualityLevel: QualityLevel;
}

export interface FootStation {
  /** 3D point on the foot line. */
  p: Vec3;
  /** Arc-length coordinate along the foot line from 0 (mm). */
  s: number;
  /** Unit tangent along the foot line. */
  t: Vec3;
  /** Unit normal of base plate A (pointing into the weld side). */
  nA: Vec3;
  /** Unit normal of base plate B (pointing into the weld side). */
  nB: Vec3;
  /** Unit tangent direction running along plate A away from the root. */
  dirA: Vec3;
  /** Unit tangent direction running along plate B away from the root. */
  dirB: Vec3;
  /** Outward bisector pointing from root through the weld face. */
  bisect: Vec3;
  /** Included dihedral angle between plate A and plate B (radians, ~pi/2 for T-joint, ~pi for butt). */
  plateAngle: number;
}

export interface FootLine {
  stations: FootStation[];
  totalLength: number;
  closed: boolean;
  /** Dihedral angle (degrees) between the two base plates. */
  plateAngleDeg: number;
}

/** Open nominal surface bridging the weld corridor between offset curves on plate A and plate B. */
export interface NominalBridge {
  positions: Float32Array;
  indices: Uint32Array;
  offsetCurveA: Vec3[];
  offsetCurveB: Vec3[];
}

export interface WeldGap {
  s0: number;
  s1: number;
  length: number;
}

export interface WeldPresence {
  stations: number[];
  heights: Float32Array;
  present: Uint8Array;
  effectiveLength: number;
  totalLength: number;
  gaps: WeldGap[];
}

export interface Line2D {
  /** Origin point on the line in section 2D coordinates. */
  o: [number, number];
  /** Unit direction along the plate away from root. */
  d: [number, number];
  rms: number;
  n: number;
}

export interface SectionProfile2D {
  /** Ordered 2D scan profile points in section coordinates (origin = nominal root, +x = plate A, +y = outward). */
  pts: [number, number][];
  /** Fitted root (intersection of fitted plate A and plate B lines; or nominal root for butt). */
  root: [number, number];
  plateA: Line2D;
  plateB: Line2D;
  toeA: [number, number];
  toeB: [number, number];
  /** Nominal weld outline (for fillet: triangle root -> nomToeA -> nomToeB). */
  nomToeA: [number, number];
  nomToeB: [number, number];
  /** Inscribed throat thickness segment (from root to weld face). */
  throatStart: [number, number];
  throatEnd: [number, number];
  /** Peak convexity point above toeA-toeB chord. */
  convexityBase?: [number, number];
  convexityPeak?: [number, number];
  /** Deepest undercut location on either plate. */
  undercutPoint?: [number, number];
  undercutRef?: [number, number];
}

export interface SectionEval {
  overall: WeldStatus;
  byChar: Record<WeldCharacteristic, WeldStatus>;
}

export interface WeldSection {
  index: number;
  s: number;
  origin: Vec3;
  tangent: Vec3;
  /** Section 2D X-axis (along plate A away from root). */
  u: Vec3;
  /** Section 2D Y-axis (normal to plate A toward weld side). */
  v: Vec3;
  /** True when weld material is present at this station. */
  present: boolean;
  /** Number of 2D profile samples extracted on this plane. */
  pointCount: number;
  /** False when scan visibility or point density is insufficient to judge tolerances. */
  evaluable: boolean;
  reason?: string;
  /** Throat thickness a (mm) — largest inscribed isosceles triangle altitude (fillet). */
  a: number;
  /** Leg length z1 along plate A (mm). */
  z1: number;
  /** Leg length z2 along plate B (mm). */
  z2: number;
  /** Weld face width b between toes (mm). */
  b: number;
  /** Convexity / excess weld metal height h (mm). */
  h: number;
  /** Maximum undercut depth across both toes (mm). */
  undercut: number;
  /** Minimum (worst) weld toe transition angle alpha in degrees (90..180). */
  toeAngle: number;
  /** Linear misalignment between plate A and plate B (mm, butt welds). */
  misalignment: number;
  /** Cross-sectional weld deposit area (mm^2). */
  area: number;
  profile2d?: SectionProfile2D;
  /** 3D coordinates of the sliced profile curve for viewport display. */
  profile3d?: Vec3[];
  eval?: SectionEval;
}

export interface WeldReportRow {
  characteristic: WeldCharacteristic | 'length' | 'volume';
  label: string;
  isoRef: string;
  nominal: string;
  min: string;
  max: string;
  limit: string;
  status: WeldStatus;
  resultText: string;
  /** True if the limit is marked for verification against the official ISO 5817 text. */
  verifyLimit?: boolean;
}

export interface WeldEvaluation {
  qualityLevel: QualityLevel;
  overall: WeldStatus;
  passCount: number;
  nearCount: number;
  failCount: number;
  gapCount: number;
  notEvaluableCount: number;
  /** Effective nominal throat thickness a_nom (mm) derived via ISO 2553. */
  nominalA: number;
  /** Effective nominal leg length z_nom (mm) derived via ISO 2553. */
  nominalZ: number;
  /** Estimated total weld volume (mm^3) integrated across sections. */
  volumeMm3: number;
  rows: WeldReportRow[];
  notes: string[];
}

export interface WeldSeam {
  id: number;
  spec: WeldSpec;
  visible: boolean;
  showFootLine: boolean;
  showNominalSurface: boolean;
  showSections: boolean;
  /** Exclude weld corridor from Scan-to-CAD color maps (W4). */
  maskColorMap: boolean;
  activeChar: WeldCharacteristic;
  activeSection: number;
  footLine: FootLine | null;
  bridge: NominalBridge | null;
  presence: WeldPresence | null;
  sections: WeldSection[];
  evaluation: WeldEvaluation | null;
}

/** Serializable snapshot of a WeldSeam for .mw3d project save/load (derived arrays recomputed on demand). */
export interface WeldSeamSave {
  id: number;
  spec: WeldSpec;
  visible: boolean;
  showFootLine: boolean;
  showNominalSurface: boolean;
  showSections: boolean;
  maskColorMap: boolean;
  activeChar: WeldCharacteristic;
  activeSection: number;
}
