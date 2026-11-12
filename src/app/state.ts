// Application state object (formerly a top-level const in main.ts).
import { GENTOL_DEFAULT, type GenTol } from '../core/tolerances';
import type { FitCrit } from '../core/chebyshev';
import type { DatumAssoc } from '../core/datumsim';
import type { IslandChoice } from '../core/fillplane';
import type { Control } from '../core/features';
import type { FitResult } from '../core/fit';
import type { CSys } from '../core/csys';
import type { Report } from '../core/report';
import type { NurbsParams } from '../core/nurbs';
import type { SideMode } from '../core/cadnominal';
import type { Vec3 } from '../core/linalg';
import type { DimView } from '../core/dimview';
import type { FeatureView, Mode, Preview, AnKind, AnResult, CurveView, V3, CsField } from './types';

export const state = {
  data: null as null | { name: string; vertexCount: number; triCount: number; diag: number },
  features: [] as FeatureView[],
  controls: [] as Control[],
  sel: [] as number[],
  selControl: null as number | null,
  mode: null as Mode,
  preview: null as Preview | null,
  opts: { genTol: { ...GENTOL_DEFAULT } as GenTol, maxAngleDeg: 20, radius: 0, pick: Number(localStorage.getItem('mw3d-pick') ?? 0) || 0, brush: 3, aux: 'auto' as 'auto' | 'ring' | 'none' | number, lineSide: 0 as 0 | 1, ring: { gap: 0.5, width: 3 } as { gap: number; width: number; side?: 'auto' | 'out' | 'in' }, multi: false, /** Remove region (0.32): next tap removes a grown region from the selection */ sub: false, datumAssoc: 'iso' as DatumAssoc, datumFilter: true, newDatum: '' as string, fill: { on: true, band: null as number | null, exRaised: false, isl: [] as IslandChoice[], /** 0.33: islands added by a tap (disc of brush radius) */ man: [] as { c: Vec3; r: number }[] }, /** next tap adds an island */ addIsl: false,
    /** unified extraction parameters (Creation Panel = Re-extraction): islands, boundary exclusion distance, normal angle criterion, outlier removal */
    crit: 'lsq' as FitCrit,
    ex: { islands: true, inset: 0, angleOn: false, angleDeg: 30, outlierOn: false, outlierK: 3, // Phase 1 step 3: Create = raw fit of the selection; filters optional
       zoneSrc: 'geom' as 'points' | 'geom' },
    /** Nominal (CAD) or Measured (scan). Sticks for the next feature. Never inferred from a data object. No Auto. */
    side: (localStorage.getItem('mw3d-side') === 'soll' ? 'soll' : 'ist') as SideMode },
  an: { on: false, kind: 'form' as AnKind, ids: [] as number[], res: null as AnResult | null, whisk: false, exag: 50, axExag: 0, axLoc: 1, axHide: false, axEnv: true, axZones: true, otherLabels: false, axLab: { zone: true, env: true, nom: true, dev: true } as Record<'zone' | 'env' | 'nom' | 'dev', boolean>, derivePrev: null as { key: string; parent: number; fit: FitResult } | null, ctrl: null as number | null, trans: localStorage.getItem('mw3d-trans') === '1', scale: 0, steps: 0, center: 'zone' as 'zone' | 'zero' | 'custom', c0: 0, zones: false },
  hidden: new Set<number>(), modelVisible: true, showLabels: true,
  /** per-feature: annotation hidden (geometry stays) */
  hiddenLabels: new Set<number>(),
  /** model node selected in tree / 3D (dialog shows the polygon model) */
  selModel: false,
  /** annotation contents (optional rows) and screen layout (auto / spread / grid). A dragged label stays pinned in every layout. */
  annot: { pts: false, std: false, layout: 'auto' as 'auto' | 'spread' | 'grid' },
  /** feature colors: sequential palette or one uniform color */
  colorMode: 'sequential' as 'sequential' | 'uniform', uniformColor: 0x1f77b4,
  /** filter of the All Controls list */
  ctrlFilter: false,
  labelOffsets: new Map<number, V3>(),
  /** local coordinate systems (3-2-1); activeCs null = global WCS */
  csys: [] as CSys[], activeCs: null as number | null, nextCs: 1, csSel: null as number | null, showCs: true,
  csEdit: null as null | { draft: CSys; orig: CSys | null; field: CsField | null; activate: boolean },
  reports: [] as Report[], nextReport: 1, openReport: null as number | null,
  /** camera + dimension planes, one distance or a set, kept in the project for reporting */
  dimViews: [] as DimView[], nextDimView: 1,
  ctab: 'katalog' as 'katalog' | 'liste',
  brushMask: null as Uint8Array | null,
  brushCount: 0,
  showPrims: true, /** 0.32: one display – always the feature's boundary (the Geometry/Trimmed toggle is gone) */ trimGeo: true, /** “Used points” for all features (View ribbon) */ colorPts: false, /** 0.32: aux-plane points of all features (View ribbon) / per feature */ colorAux: false, usedAux: new Set<number>(), /** “Show used points” per feature (tree right-click) */ usedPts: new Set<number>(), devMap: true, ctrlNet: true,
  nurbs: { nu: 12, nv: 12, deg: 3, smooth: 1e-4 } as NurbsParams,
  nextId: 1, nextCtrl: 1, typeCount: {} as Record<string, number>,
  addFeat: null as number | null,
  curves: [] as CurveView[], nextCurve: 1, curveSel: null as number | null, showLayout: false,
  layout: null as null | { nodes: { p: number[]; degree: number; v: number }[]; corners: { v: number; kind: string; p: number[] }[]; suggestions: (CurveView & { reason: string; region: number })[]; regions: { faces: number; sides: number; loops: number; area: number; center: number[] }[]; regionOf: Int32Array; tJunctions: number; foursided: number },
};

export type AppState = typeof state;
