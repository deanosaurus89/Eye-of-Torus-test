// UI types
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.


// MessWerk 3D – Benutzeroberfläche (Ribbon oben, Baumansicht links, 3D-Szene Mitte,
// Dialogbereich rechts, Prüfmerkmal-Liste unten; auf Telefonen als Overlays).


import { AxisAnalysis } from '../core/axisan';


import { type SealMark } from '../core/boundary';


import type { Island, IslandChoice } from '../core/fillplane';


import { type FrozenBoundary } from '../core/frozen';


import { FitCrit } from '../core/chebyshev';


import { Hit } from '../viewer';

import { FitResult, GeomType } from '../core/fit';


import { Feature,
} from '../core/features';


import { type Vec3 } from '../core/linalg';


import type { AngleVariant } from '../core/anglevar';
import type { PlaneId } from '../core/dimplane';


export type FitMode = { kind: 'fit'; type: GeomType | 'auto'; method: 'Klick' | 'Pinsel' };

export type DimComp = '3D' | 'X' | 'Y' | 'Z';

export type DistMode = { kind: 'dist'; a: number | null; b: number | null; slot: 0 | 1; comp: DimComp; /** the user picked the dimension plane; a drag keeps it */ planeUser?: boolean; /** dimension line offset in the stored plane, mm */ height?: number; /** anchor fraction along the dimension line; 0.5 sits between the feet */ along?: number; /** value-label fraction, independent of the anchor */ labelAlong?: number; /** unit normal of the fixed dimension plane */ plane?: V3; /** principal plane of the active coordinate system */ planeId?: PlaneId; /** extra witness length past the default overshoot, mm */ ext1?: number; ext2?: number; /** dimension line extension past each foot, mm */ extStart?: number; extEnd?: number };

export type ConMode = { kind: 'con'; out: GeomType; key: string; refs: (number | null)[]; slot: number; params: Record<string, number>; supplement?: boolean; variant?: AngleVariant; flip?: boolean; along?: number; labelAlong?: number; /** phone double-tap keeps 360−x until the next double-tap or an explicit variant button */ expLock?: boolean; /** arc radius in the dimension plane, mm. No upper bound. */ radius?: number; plane?: V3; planeId?: PlaneId; /** leg length from the vertex, both ways, mm */ leg?: number; /** 0..3 wedge under the pointer. Absent: taken from variant and flip. */ sector?: 0 | 1 | 2 | 3 };

export type AnchorMode = { kind: 'anchor'; out: GeomType | 'Abstand'; /** mesh vertices, or CAD edges and vertices */ src: 'mesh' | 'cad'; pts: Vec3[]; nrm: Vec3[]; /** mesh vertex index of each pick; -1 on a CAD pick */ vi?: number[] };

export type Mode = FitMode | DistMode | ConMode | AnchorMode | null;

export interface FitParamsUI { /** fit criterion (default Gauss) */ crit?: FitCrit; /** Boundary from: 'geom' = zone around the fitted cylinder/cone/sphere/torus (not the grown triangles); zoneBand = its ± search distance */ zoneSrc?: 'points' | 'geom'; zoneBand?: number; /** dismissed islands on a curved surface: the opening is filled in the drawn geometry */ seals?: SealMark[]; fill?: { on: boolean; band: number; exRaised?: boolean; islands?: boolean; /** 0.31: per-island choices (not an island / refine) */ isl?: IslandChoice[] }; /** planes: boundary exclusion distance [mm] */ inset?: number; k: number; nf: { on: boolean; angleDeg: number; maxPct: number }; maxAngleDeg: number; radius: number; aux: 'auto' | 'ring' | 'none' | number; ring?: { gap: number; width: number }; }

export interface FeatureView extends Feature { color: number; /** 0.33: frozen boundary (planes, set at ✓) */ frozen?: FrozenBoundary; /** 0.35: the frozen point set (creation selection) */ frozenIdx?: Uint32Array; colorSet?: boolean; /** feature surface opacity 0–1; unset = the default overlay */ alpha?: number; dim?: { comp: DimComp; height?: number; along?: number; labelAlong?: number; /** unit normal of the fixed dimension plane */ plane?: V3; /** XY, XZ or YZ of the coordinate system that was active when the plane was chosen */ planeId?: PlaneId; ext1?: number; ext2?: number; extStart?: number; extEnd?: number }; /** angle arc: variant selects acute / 180−x / 360−x, flip draws the opposite wedge, along slides the anchor on the arc, radius is the arc size, sector is the wedge */ ang?: { supplement?: boolean; variant?: AngleVariant; flip?: boolean; along?: number; labelAlong?: number; radius?: number; plane?: V3; planeId?: PlaneId; leg?: number; sector?: 0 | 1 | 2 | 3 }; indices: Uint32Array; candidates?: { type: string; rms: number }[]; auxIndices?: Uint32Array; /** measured feature taken from a CAD face (no scan points) */ cadFace?: number; /** alignment that was active when the measured geometry was created */ alignId?: number;
  src?: Uint32Array; hit?: Hit; fp?: FitParamsUI; dev?: Float32Array; }

export interface PreviewAux { plane: FitResult; indices: Uint32Array; source: string; refId?: number; bandSide?: 'out' | 'in'; locked?: boolean; }

export interface Preview { fit: FitResult; indices: Uint32Array; candidates: { type: string; rms: number }[]; method: 'Klick' | 'Pinsel' | 'Konstruiert'; refs?: number[];
  /** Soll = analytic CAD nominal; Ist = fitted to the polygon (default for mesh previews) */
  role?: 'soll' | 'ist'; cadFace?: number; cadIds?: number[]; cadSeed?: Vec3[]; cadPoint?: Vec3;
  /** CAD face boundary (outer loop, then islands) the analytic patch is trimmed to */
  loops?: Vec3[][];
  /** Trimmed follows the CAD face. Untrimmed is the full analytic surface. */
  extent?: 'trimmed' | 'full';
  aux?: PreviewAux; hit?: Hit; dev?: Float32Array; /** Wall points are kept, but the curve still needs an existing plane. */ needsPlane?: boolean; /** multi-seed plane: index sets of the merged regions */ regions?: Uint32Array[]; /** zone from the fitted geometry (Boundary from: Fitted geometry) */ zone?: import("../core/reextract").SearchRegion; /** raw region-growing result (before extraction parameters) */ grown?: Uint32Array; /** All inside boundary: search distance used (auto = 3 × RMS) */ bandUsed?: number; /** region-grown points before 'capture all inside outer boundary' */ seed?: Uint32Array; filled?: number; /** All inside boundary: raised-feature points and the outer contour loops */ raised?: Uint32Array; contour?: number[][][]; /** All inside boundary: detected islands (0.31) */ islands?: Island[]; /** aux plane captured with All inside boundary */ auxFill?: boolean; }

export type V3 = [number, number, number];

export interface CurveView { id: number; name: string; kind: 'Kante' | 'Tangente' | 'Übergang' | 'Benutzer' | 'Vorschlag'; visible: boolean; chain: number[]; closed: boolean; ctrl: number[][]; pts: number[][]; length: number; }

export type PeTool = 'reduce' | 'subdiv' | 'smooth' | 'erase' | 'curve' | 'curveopts';

// ---------- Beispielteile (Auswahl mit Vorschaubild)
export interface SampleInfo { key: string; name: string; file: string; description: string; triangles: number; bytes: number; thumb: string; kind: string; hidden?: boolean; default?: boolean; cad?: boolean }


// ------------------------------------------------------------------ Analyze (deviation color map, whiskers)
// Architektur: eine Abweichungsquelle liefert Knotenindizes + vorzeichenbehaftete Abweichungen (+ optional Lage/Richtung
// für Whisker). Quellen heute: Formabweichung je Merkmal (Punkte ↔ Ausgleichselement) und Polygon ↔ Original;
// eine CAD-Quelle (Netz ↔ Sollgeometrie) lässt sich als weiterer Eintrag in AN_SOURCES ergänzen.
export type AnKind = 'form' | 'mesh' | 'axis' | 'cpos';

/** Position of a circle/slot centre: nominal point (foot on the zone axis), actual centre, zone axis ⟂ aux plane. */
export interface CposView { fid: number; nom: Vec3; act: Vec3; dir: Vec3; tol: number; val: number; bonus: number; mod?: boolean; radius: number; status: string; flag?: string }

export interface AnResult { cpos?: CposView; idx: Uint32Array; dev: Float32Array; pos?: Float32Array; dir?: Float32Array; label: string; feats?: { id: number; lo: number; hi: number }[]; axes?: AxisAnalysis[] }

/** Extensible dialog system: the first provider whose when() is true renders the dialog area.
 *  Active tools come first, then the selected object (tree or 3D pick); nothing selected → hint. */
export interface DialogProvider { id: string; when: () => boolean; render: (d: HTMLElement) => boolean | void; }

export type PointMark = { idx: ArrayLike<number>; rgb: number[]; label: string; dev?: Float32Array; devR?: number };


// ------------------------------------------------------------------ Coordinate systems (3-2-1)
// Definitions reference features; the frame is recomputed from the current features on every use (dependency recompute).
// Only one system is active; all coordinate outputs (feature X/Y/Z/IJK, position, angle and distance components,
// annotations, report) are expressed in it. Data are never transformed.
export type CsField = 'p' | 's' | 't' | 'X' | 'Y' | 'Z';
