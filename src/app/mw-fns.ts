// UI startup: state, DOM wiring, saved preferences
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.
import { registerPickTool, installPickMode, pickModeActive } from '../ui/pickmode';

import { pickGesture } from '../ui/pointertap';

import { gunzipSync } from 'fflate';

// MessWerk 3D – Benutzeroberfläche (Ribbon oben, Baumansicht links, 3D-Szene Mitte,
// Dialogbereich rechts, Prüfmerkmal-Liste unten; auf Telefonen als Overlays).
import { initCtxPanel, setCtx, CtxSpec } from '../ctxpanel';

import { initLayout, setPaneOpen, paneOpen, initPanelsMenu, showAllPanes } from '../layout';

import { docsHtml } from '../docs';

import { provenanceOf, hardParentsOf, dependentsOf } from '../core/provenance';

import { unionIndices } from '../core/region';
import type { InteriorState } from '../core/section';

import { AxisAnalysis, analyzeAxis, axisNominal } from '../core/axisan';

import { sideView } from '../ui/axisview';

import { getDec, setDec, decFor, DEC_MIN, DEC_MAX } from '../core/display';

import { TRIM_TYPES, trimmedSurface, analyticShell, analyticSphere, CURVE_TRIM_TYPES, trimmedCurve } from '../core/trim';

import { smoothedBoundary, loopSegments, rawLoops, dropSealedLoops, openingFans, selectionHoles, type SealMark } from '../core/boundary';

import { zoneLoops } from '../core/auxzone';

import type { Island, IslandChoice } from '../core/fillplane';

import { normReex, lateralOf } from '../core/reextract';

import { freezeBoundary, sealedFans, type FrozenBoundary, type HoleSeal } from '../core/frozen';

import { installNumFields, parseNum } from '../ui/numfield';

import { asNode, migrateFeatures, nodeToJSON, FEATURE_MODEL } from '../core/featuremodel';

import { REEX_TYPES, bindReex, clearReexPreview, initReexUI, reexHTML, reexPreview, reexPreviewPts, setSearchDistDefault } from '../ui/reexui';

import { REEX_DEFAULT, zoneFitAcceptable } from '../core/reextract';

import { OverlayManager } from '../ui/overlays';

import { initRibbonSections, installFitRibbon } from '../ui/ribbonsec';

import { GENTOL_DEFAULT, GenTol, TolKind, generalTol, iso286 } from '../core/tolerances';

import { FIT_CRITS, FitCrit, critSupported } from '../core/chebyshev';

import { t as tt, typeName, kindName, methodName } from '../i18n';

import { bindSwipeClose, bindEscClose, scrollWithin, pinLayout } from '../ui/overlay';

import { showWhatsNew, versionText, maybeShowWhatsNew } from '../changelog';

import { initProgress, progressBegin, progressEnd, progressUpdate } from '../progress';

import { Engine, PolyEngine } from '../engine';

import { Viewer, Hit } from '../viewer';

import { FitResult, GeomType, anchorFit, signedDistance } from '../core/fit';

import { boundaryKind, coneDisplayShell, cylinderDisplayShell, drawsPointHighlight, zoneSrcFor } from '../core/geombound';

import { SURFACE_HIGHLIGHT, TREE_GROUPS, attachCadAux, boundaryExclusionFor, compactStatHtml, creationLines, detectBadge, fbActionOn, featureBuilderHost, featureBuilderLayout, featureClassWord, featureTreeParts, islandDrawerStaysOpen, measuredPointByGrow, modeAfterConfirm, nominalAdvancedControls, nominalCanConfirm, nominalHighlightsFace, nominalMethodRow, orientationText, pathEnabled, resolveSide, roleWord, showPickRing, sideChoices, slotCaption, stickySide } from '../core/nominalui';

import { facePatch, trimLoops, wiresForFace } from '../core/facetrim';

import { canJoin, fitAsAnalytic, joinedFit, joinLoops, nominalSurface } from '../core/cadjoin';

import { applyComputedNominal, controlsSeededOnCreate, editNominal, nominalIsModified, nominalOfFit, resetNominal } from '../core/nominalvalue';

import { importTarget } from '../core/importpath';

import { resolveTess, type TessTol } from '../cad/tesspolicy';

import { treeMenuIds, type TreeTarget } from '../core/treemenu';

import {
  Control, ControlKind, Feature, availableControls, computeDistance, controlLabel, controlsCSV,
  defaultTolerance, evaluate, featureCSV, DEG, FORM_NAME, AuxPlane, controlCatalog,
} from '../core/features';

import { Report, buildReport, reportCSV, reportHTML, reportTablesHTML } from '../core/report';

import { evalBSpline } from '../core/curves';

import { initCad, cad, cadOpen, cadPickHit, cadTree, cadDialog, cadActive, setCadEdges, cadEdgesOn, setCadOpacity, cadHighlight, cadPaint, cadClear, cadDropFace, cadCenter } from '../cadui';

import { referenceOpacity } from '../core/cadview';

import { simulateDatums, DatumAssoc } from '../core/datumsim';

import { DERIVES, derivesFor, runDerive } from '../core/derive';

import { axisColorScale } from '../core/axisan';

import { defaultDia } from '../core/median';

import type { BonusInfo } from '../core/datum';

import { DATUM_COUNT, DATUM_LETTERS, buildDRF, datumKind, dirLocal, isDatumControl, toLocal, NOMINAL_MISSING, NOMINAL_UNCONFIRMED, isPattern, tedSpec, resolveBasic, TedField } from '../core/datum';

import { datumText, isZoneControl, MOD_SYM, ControlResult } from '../core/features';

import { statusText } from '../core/report';

import { idbDel, idbGet, idbSet, packIndices, readProject, unpackIndex, writeProject } from '../project';

import { Tour, TourStep } from '../training';

import { type Vec3, sub, scale, dot, norm, add, basis, cross, unit } from '../core/linalg';

import type { LabelSpec } from '../overlay';

import { ICON } from '../icons';

import { CONSTRUCTIONS, CON_OUTS, Construction, accepts, conByKey, constructionIsNominal, constructionSide, constructionsFor, geometryForSide, parentFit, recomputeOrder, runConstruction, slotFor } from '../core/construct';

import { CSys, Axis, Frame, computeCSys, newCSys, toLocal as csLocal, dirLocal as csDir, usableAs, suggestOrigin, nextEmptyField, rotate90, smartAxis } from '../core/csys';

import { NurbsParams, evalSurface, fitFreeform, insideTrim, toIGES, toJSON, toSTEP } from '../core/nurbs';

import { creationSide, explicitSurfaceMiss, explicitSurfaceRejected, nominalAtPointer, nominalFromCad, nominalOnCad, nominalReexParams, nearerTarget, samplePositions, type SideMode, type TessFace } from '../core/cadnominal';

import { edgeWindowMm } from '../ui/cadpick';
import type { FitMode, DimComp, DistMode, ConMode, AnchorMode, Mode, FitParamsUI, FeatureView, PreviewAux, Preview, V3, CurveView, PeTool, SampleInfo, AnKind, CposView, AnResult, DialogProvider, PointMark, CsField } from './types';

export interface MwFns {
  ctrlAnalysisKind(c: Control): 'axis' | 'form' | 'cpos' | null;
  axisFor(f: FeatureView, C: Control | null): AxisAnalysis;
  analyzeControl(cid: number, keepView?: any): any;
  analyzeItems(f: FeatureView): [string, (() => void) | null][];
  analyze(kind: AnKind, keepView?: any, fromControl?: any): any;
  analyzeOff(): any;
  anTol(r: AnResult): number | null;
  anRange(r: AnResult): { c: number; h: number };
  axisExag(r: AnResult): any;
  axisLabels(x: AxisAnalysis): any;
  paintAnalysis(): boolean;
  ctrlPanel(): { html: string; bind: (el: HTMLElement) => void };
  deriveParent(): FeatureView | undefined;
  anFocusIds(): Set<number> | null;
  deriveHtml(): string;
  bindDerive(el: HTMLElement): any;
  addDerived(key: string, p: FeatureView): any;
  axViewRow(cpos: boolean): string;
  bindAxView(el: HTMLElement): any;
  analysisSpec(): CtxSpec | null;
  axisButton(e: MouseEvent): any;
  renderAnPicker(): any;
  showDatumInfo(): any;
  featMap(): any;
  dialogVisible(): any;
  zoneAlive(id: number): any;
  fmt(v: number | null | undefined, d?: any): any;
  sgn(v: number, d?: any): any;
  hex(c: number): any;
  rgb(c: number): [number, number, number];
  nameOf(id: number | null): any;
  isPhone(): any;
  rbIco(t: string): any;
  rbCol(items: HTMLElement[], sep?: any): any;
  typeTitle(t: GeomType | 'auto'): any;
  typeSmall(t: GeomType): any;
  csSelected(): any;
  isTyping(t: EventTarget | null): any;
  brushActive(): any;
  areaMode(): any;
  typeOptions(cur: string, withAuto?: any): any;
  formName(t: GeomType): any;
  patchKind(k: string): any;
  istBoundaryTip(): any;
  bfromTip(): any;
  islIcon(I: Island): any;
  islKind(I: Island): any;
  islCanInc(_I: Island): any;
  islHoleWarn(I: Island): any;
  usesAux(t: GeomType | 'auto'): any;
  exclTip(): any;
  extractActive(): any;
  defaultFp(): FitParamsUI;
  baseRegions(pv: Preview): Uint32Array[];
  distValue(fit: FitResult, comp: DimComp): any;
  ctrlTitle(c: Control): any;
  offsetLabel(x: AxisAnalysis): any;
  zoneShapeHTML(x: { planeN?: unknown }): any;
  anControl(): Control | undefined;
  otherLabelsHtml(): any;
  datumFeatures(): FeatureView[];
  dependents(fid: number): any;
  nextFreeLetter(): any;
  modApplies(c: Control, f?: FeatureView): any;
  frameMods(c: Control, f?: FeatureView): any;
  raisedTip(): any;
  raisedHelp(): any;
  bonusText(c: Control, r: ControlResult): any;
  fitApplies(c: Control): any;
  lvl(el: HTMLElement): any;
  tolLoOf(x: number | null, raw: string): any;
  kv(rows: [string, string][]): any;
  auxSourceText(a: AuxPlane): any;
  dsec(id: string, title: string, body: string, def?: any): any;
  CTRL_SYMBOL(c: Control, f?: Feature): any;
  featureDialogOpen(): any;
  ovm(): any;
  shownFit(f: FeatureView): FitResult | undefined;
  esc(x: string): any;
  worldToScreen(p: Vec3): any;
  findF(pred: (f: FeatureView) => boolean): any;
  isTop(f: FeatureView): any;
  isFront(f: FeatureView): any;
  isLeft(f: FeatureView): any;
  isHole(f: FeatureView): any;
  pv(pred: (m: FitResult) => boolean): any;
  tab(t: string): any;
  tolToRange(t: number): any;
  rangeToTol(r: number): any;
  csStep(k: CsField): any;
  axisSel(id: string, cur: Axis, flip: boolean): any;
  slotRef(cs: CSys, k: 'p' | 's' | 't'): any;
  status(t: string): any;
  hint(t: string): any;
  toast(t: string): any;
  busy<T>(p: Promise<T>, label?: any): Promise<T>;
  startConstruct(out: GeomType, key?: string): any;
  setConstruction(key: string): any;
  conPick(id: number): any;
  updateConPreview(): any;
  conStats(fit: FitResult): string;
  conSpec(m: ConMode): CtxSpec;
  methodSeg(out: GeomType | 'auto' | 'Abstand', cur: 'mesh' | 'con' | 'anchor'): any;
  bindMethodSeg(d: HTMLElement, out: GeomType | 'auto' | 'Abstand'): any;
  startAnchor(out: GeomType | 'Abstand', src?: 'mesh' | 'cad'): any;
  anchorPick(h: Hit): any;
  anchorPickCad(h: { id: number; p: V3; normal: V3 }): any;
  anchorHover(x: number, y: number): any;
  updateAnchorPreview(): any;
  anchorCommit(): any;
  anchorSpec(): CtxSpec;
  renderAnchorDialog(d: HTMLElement): any;
  conPanelSpec(m: ConMode): CtxSpec;
  renderConDialog(d: HTMLElement): any;
  conRows(fit: FitResult): [string, string][];
  provenanceHTML(f: FeatureView): string;
  conDefinitionHTML(f: FeatureView): string;
  setConRefs(f: FeatureView, refs: number[]): any;
  bindConDefinition(d: HTMLElement, f: FeatureView): any;
  showMenu(x: number, y: number, items: ([string, (() => void) | null] | null)[]): any;
  propertiesHTML(f: FeatureView): string;
  openFeatureProps(f: FeatureView): any;
  showProperties(f: FeatureView): any;
  toggleFeatureAlpha(f: FeatureView): any;
  openTreeMenu(x: number, y: number, target: TreeTarget, id: number | null): any;
  openContext(x: number, y: number, fid: number | null): any;
  attachContext(el: HTMLElement, fid: number | null): any;
  csFieldName(k: CsField): any;
  outwardOf(fid: number): Vec3 | null;
  csSlotSet(cs: CSys, k: 'p' | 's' | 't', fid: number | null): any;
  csById(id: number | null): any;
  csResult(cs: CSys): any;
  activeFrame(): Frame | null;
  activeCsName(): any;
  csActivate(id: number | null): any;
  csNew(): any;
  csEditStart(id: number): any;
  csPick(fid: number): any;
  csOk(): any;
  csCancel(): any;
  csDelete(id: number): any;
  csViewZ(id: number | null): any;
  csSelect(id: number): any;
  featOptions(step: 'primary' | 'secondary' | 'tertiary' | 'origin', cur: number | null): any;
  dofAllowed(cs: CSys, step: 'p' | 's' | 't'): Axis[];
  dofSection(cs: CSys, step: 'p' | 's' | 't'): string;
  renderCsEdit(d: HTMLElement): any;
  csSpec(): CtxSpec;
  renderCsDialog(d: HTMLElement): any;
  csTree(node: (html: string, cls: string, onClick?: (e: MouseEvent) => void, sel?: boolean, fid?: number, eye?: HTMLElement) => HTMLElement): any;
  openCsContext(x: number, y: number, id: number): any;
  setWcsVisible(on: boolean): any;
  centerOnWcs(): any;
  renderCsTriads(): any;
  renderCsIndicator(): any;
  curveSnapshot(): any;
  curveUndo(): any;
  curveById(id: number | null): CurveView | null;
  sampleCtrl(ctrl: number[][], closed: boolean): number[][];
  curveApplyCtrl(c: CurveView, ctrl: number[][]): any;
  curveSelect(id: number | null): any;
  curveClick(x: number, y: number): Promise<boolean>;
  curveHover(x: number, y: number): any;
  curveDragStart(x: number, y: number): boolean;
  curveDragMove(x: number, y: number): any;
  curveDragEnd(): any;
  acceptSuggestions(): any;
  curvesReset(): any;
  renderCurves(): any;
  paintLayout(): boolean;
  hsl(h: number, s: number, l: number): number[];
  updateLayout(): any;
  detectCurvesUI(): any;
  curveAddPoint(h: Hit): any;
  curveFinish(): any;
  curveDelete(id?: any): any;
  renderCurveOpts(d: HTMLElement): any;
  renderCurveSel(d: HTMLElement, c: CurveView): any;
  renderCurveDialog(d: HTMLElement): any;
  setDatum(f: FeatureView, letter: string | null): any;
  defaultDatums(kind: ControlKind, fid: number): number[];
  diaInfo(c: Control, f?: FeatureView): { applies: boolean; on: boolean };
  diaButton(c: Control, f: FeatureView, after: () => void): HTMLButtonElement;
  datumSlots(c: Control, f: FeatureView, after: () => void): HTMLElement;
  stHtml(r: { status: string; flag?: string }): string;
  drfControl(): Control | undefined;
  renderDrfTriad(): any;
  dirName(w: number[]): string;
  tedLabel(t: TedField): string;
  tedDirTip(t: TedField): string;
  tedEl(c: Control, t: TedField, after: () => void, inline?: any): HTMLElement;
  tedConfirmAll(c: Control, spec: TedField[], after: () => void): HTMLButtonElement | null;
  tedInputs(c: Control, f: FeatureView, lab: (t: string, el: HTMLElement) => void): any;
  modButton(c: Control, after: () => void): HTMLButtonElement;
  czButton(c: Control, after: () => void): HTMLButtonElement;
  membersHtml(c: Control, r: ControlResult, open?: any): string;
  tolSum(c: Control, r: ControlResult, d?: any): string | null;
  bonusTip(bx?: BonusInfo): string;
  seedNominalControls(f: FeatureView): any;
  refreshNominals(f: FeatureView): any;
  addControl(kind: ControlKind, id: number, quiet?: boolean): any;
  pickFeatureForDistance(h: Hit): any;
  setDistanceSlot(id: number): any;
  updateDistancePreview(): any;
  recomputeDistances(): any;
  dimDir(fit: FitResult, comp: DimComp): { u: Vec3; L: number };
  dimGeometry(fit: FitResult, comp: DimComp, place?: { height?: number; along?: number; plane?: Vec3; ext1?: number; ext2?: number; extStart?: number; extEnd?: number } | null, parents?: [FitResult, FitResult] | null): { d1: Vec3; d2: Vec3; label: Vec3; side: Vec3; u: Vec3; normal: Vec3; w1: [Vec3, Vec3]; w2: [Vec3, Vec3]; ref1: Vec3; ref2: Vec3; draw1: Vec3; draw2: Vec3; valueAt: Vec3; connector?: boolean; dash1?: [Vec3, Vec3] | null; dash2?: [Vec3, Vec3] | null };
  captureDimPlane(fit: FitResult, comp: DimComp, parents?: [FitResult, FitResult] | null): Vec3;
  cameraViewDir(): Vec3;
  dimFrame(): import('../core/dimplane').AxisFrame;
  proposeDimPlane(allowSwitch: boolean): void;
  setDimPlaneId(id: import('../core/dimplane').PlaneId): void;
  dimParents(refs?: number[] | null): [FitResult, FitResult] | null;
  dimComps(plane: Vec3 | undefined, planeId?: import('../core/dimplane').PlaneId | null): DimComp[];
  dimCompButtons(comp: DimComp, plane: Vec3 | undefined, planeId?: import('../core/dimplane').PlaneId | null): string;
  dimPlaneSelect(id: import('../core/dimplane').PlaneId | null | undefined): string;
  defaultArcRadius(): number;
  angleParents(): [FitResult, FitResult] | null;
  angleGeom(fit: FitResult, place?: { radius?: number; along?: number; plane?: Vec3; flip?: boolean; variant?: import('../core/anglevar').AngleVariant; supplement?: boolean } | null, parents?: [FitResult, FitResult] | null): import('../core/dimplane').AngleGeom;
  dragAngle(fit: FitResult, place: { radius?: number; along?: number; plane?: Vec3; flip?: boolean; variant?: import('../core/anglevar').AngleVariant; supplement?: boolean } | null | undefined, off: V3, expLock?: boolean, pointer?: { x: number; y: number; alt?: boolean } | null, parents?: [FitResult, FitResult] | null): { radius: number; along: number; variant: import('../core/anglevar').AngleVariant; supplement: boolean; flip: boolean };
  setDistComp(c: DimComp): any;
  showDistanceComp(f: FeatureView, comp: DimComp): any;
  syncDistanceControl(f: FeatureView, comp: DimComp): any;
  showAngleVariant(f: FeatureView, variant: import('../core/anglevar').AngleVariant, reflexOfSupplement?: boolean): any;
  syncAngleControl(f: FeatureView, variant: import('../core/anglevar').AngleVariant): any;
  syncAngleChoice(): any;
  migrateDistanceControls(): any;
  distSpec(m: DistMode): CtxSpec;
  curveTrimFor(f: FeatureView): any;
  previewAnalytic(p: Preview): boolean;
  drawAnalyticPreview(p: Preview): any;
  previewCone(fit: FitResult, pos: ArrayLike<number>, idx: Uint32Array): any;
  shellFor(f: FeatureView): any;
  trimFor(f: FeatureView): any;
  shade(color: number, k?: any): number;
  selectionDraw(fit: FitResult, indices: Uint32Array, seals: SealMark[]): any;
  setSmoothTol(v: number | null): any;
  boundaryLoops(f: FitResult | null, pos: ArrayLike<number>, tris: ArrayLike<number>, verts: ArrayLike<number>): any;
  previewLoops(p: { fit: FitResult; indices: Uint32Array }): any;
  featPoints(fid: number): Vec3[] | null;
  featNormals(fid: number): Vec3[] | null;
  setShowZone(on: boolean): any;
  showDocs(sec?: string): any;
  showQuickstart(first?: boolean): void;
  maybeQuickstart(): void;
  clearAuxHover(): any;
  edgeTol(touch?: any): number;
  nominalPointerNote(): string;
  creationAim(x: number, y: number, soften?: any): any;
  cadTessFaces(): TessFace[];
  faceLoopsOf(face: { geom?: { loops?: Vec3[][] } | null; tess?: { positions: ArrayLike<number>; indices: ArrayLike<number> }; res?: { tess: { positions: ArrayLike<number>; indices: ArrayLike<number> } } | null }): Vec3[][];
  scheduleCadHover(c: { id: number; p: V3; normal: V3 }): any;
  freeformNominal(positions: ArrayLike<number>, normals: ArrayLike<number>): FitResult;
  previewFromCad(c: { id: number; p: V3; normal?: V3 }, touch?: any): any;
  sideBadge(role: 'soll' | 'ist' | null | undefined, type?: string): string;
  scheduleAuxHover(h: Hit | null): any;
  featureAtHit(h: Hit): FeatureView | null;
  brushAt(h: Hit): any;
  undoBrush(): any;
  scheduleBrushFit(): any;
  brushIndices(): Uint32Array;
  brushCreate(): any;
  clearBrush(): any;
  clearSelectionAll(): any;
  brushAddToPreview(): any;
  setMethod(m: 'Klick' | 'Pinsel'): any;
  showRecognised(): void;
  combineAutoClick(pv: Preview, h: Hit): Promise<boolean>;
  sizeRows(f: FitResult): [string, string][];
  previewStats(p: Preview): string;
  renderModeBar(): any;
  ctxSpec(): CtxSpec | null;
  smoothCtl(id: string, disabled?: any): any;
  bindSmooth(el: ParentNode, id: string): any;
  islandChip(I: Island, i: number, title: string): string;
  islandChips(list: Island[]): string;
  islandsHTML(list: Island[]): any;
  islandChoice(I: Island): IslandChoice;
  bindIslands(el: ParentNode): any;
  islandAt(h: Hit): number;
  togglePanel(p: string, on?: boolean): any;
  setNavPause(on: boolean): any;
  pickR(): number;
  setPickR(v: number | 0): any;
  setBrushRadius(v: number): any;
  peReset(): any;
  curMesh(): any;
  peExit(): any;
  renderPolyRibbon(): any;
  tolRow(id: string, label: string, val: number): any;
  bindTol(d: HTMLElement, id: string, set: (v: number) => void): any;
  renderPolyDialog(d: HTMLElement): any;
  setLive(html: string): any;
  peRun(): any;
  pePaint(h: Hit): any;
  peClearSel(): any;
  peUndoStroke(): any;
  peErase(): any;
  applyEditedMesh(positions: Float32Array, indices: Uint32Array, label: string | null, pushUndo?: any): any;
  peCompute(): any;
  peToggleCompare(): any;
  peUndo(): any;
  checkpoint(label: string, copyMesh?: boolean): void;
  historyUndo(): Promise<void>;
  historyRedo(): Promise<void>;
  historyClear(): void;
  syncHistButtons(): void;
  canUndo(): boolean;
  canRedo(): boolean;
  peResetOriginal(): any;
  peScale(): any;
  paintPolyCompare(): boolean;
  auxPlaneSel(ao: unknown): string;
  auxCall(tri: number, point: Vec3, maxAngleDeg: number, type: GeomType, ref?: FeatureView, ring?: { gap: number; width: number }, fill?: { band: number; excludeRaised: boolean } | null, extra?: object): Promise<any>;
  previewWithAux(h: Hit, type: 'Kreis' | 'Langloch' | 'Linie'): Promise<any>;
  previewNurbs(src: { indices?: Uint32Array; hit?: Hit }, method: 'Klick' | 'Pinsel', params?: NurbsParams): any;
  previewMeasuredPoint(h: Hit, add: boolean): any;
  previewByClick(h: Hit, add?: any): any;
  attachSurfaceIslands(): any;
  setContour(on: boolean): any;
  extractParams(type: GeomType): import('../worker').FitParams;
  applyExtract(keep?: Uint32Array): any;
  geomZoneExtract(fit: FitResult, indices: Uint32Array, seed: Vec3 | undefined, band: number | undefined, x: { k: number; angleOn: boolean; angleDeg: number; inset: number }, crit?: FitCrit): any;
  extractLive(): any;
  flashUpdated(sel: string, pending?: any): any;
  addPlaneRegion(h: Hit): any;
  addAuxRegion(h: Hit): any;
  ensureKeep(keep: Uint32Array): any;
  refitRegions(regions: Uint32Array[], hit?: Hit, type?: GeomType): any;
  seedFeedback(h: Hit): any;
  previewByClickAs(h: Hit, t: GeomType | 'auto'): any;
  previewFromBrush(): any;
  refitPreview(t: GeomType | 'auto'): any;
  confirmNominal(): any;
  commitNominal(p: Preview): any;
  extractActualFromNominal(f: FeatureView, quiet?: boolean): any;
  commitConstruction(p: Preview): any;
  commitPreview(): any;
  refitFeature(f: FeatureView, type?: GeomType): any;
  resetIslands(): any;
  minusRemoved(idx: Uint32Array): Uint32Array;
  removeRegion(h: Hit): any;
  discardPreview(): any;
  projectJSON(): any;
  featureIndexBlob(): any;
  meshArrays(): any;
  saveProject(): any;
  applyProject(json: any, mesh: { positions: Float32Array; indices: Uint32Array }, idx: { offsets: any; data: Uint32Array }): any;
  openProjectFile(buf: ArrayBuffer, name: string): any;
  storeMeshForAutosave(name: string): any;
  scheduleAutosave(): any;
  restoreLast(): any;
  refreshProps(): any;
  renderAll(): any;
  renderRibbon(): any;
  renderHint(): any;
  eyeBtn(visible: boolean, onToggle: () => void, label?: any): any;
  toggleTreeGroup(k: string): any;
  applyTreeGroups(t: HTMLElement): any;
  renderTree(): any;
  selectModel(): any;
  clearSelection(): any;
  nominalEditor(c: Control, f?: FeatureView): HTMLElement;
  numInput(v: number | null, onChange: (x: number | null, raw: string) => void, kind?: 'abs' | 'signed' | 'neg' | 'any'): any;
  fitRows(m: FitResult, pointCount: number, full?: any): [string, string][];
  auxStats(p: Preview): string;
  registerDialog(p: DialogProvider, before?: any): any;
  renderDialog(): any;
  renderModelDialog(d: HTMLElement): any;
  renderDistDialog(d: HTMLElement): any;
  mountFeatureBuilder(d: HTMLElement, spec: CtxSpec): any;
  renderFitDialog(d: HTMLElement): any;
  creationHtml(f: FeatureView): string;
  renderFeatureDialog(d: HTMLElement, f: FeatureView): any;
  nurbsParamsHTML(f: FeatureView): any;
  bindNurbsParams(d: HTMLElement, f: FeatureView): any;
  bindDsec(d: HTMLElement): any;
  selectionParamsHTML(f: FeatureView): any;
  filterParamsHTML(f: FeatureView): any;
  fitParamsHTML(f: FeatureView): any;
  bindFitParams(d: HTMLElement, f: FeatureView): any;
  renderTable(): any;
  labelHTML(f: FeatureView, fm: Map<number, Feature>): string;
  devRange(dev: Float32Array): any;
  renderDevLegend(dev: Float32Array | null): any;
  lassoPick(): Promise<{ m: number[]; poly: [number, number][] } | null>;
  applySharedOpacity(): any;
  applyCadOpacity(): any;
  setViewTrans(on: boolean, amt?: number): any;
  setCadTrans(on: boolean, amt?: number): any;
  interior: InteriorState;
  interiorHtml(): string;
  bindInterior(root: ParentNode): void;
  syncInteriorUi(): void;
  setBackHide(on: boolean): void;
  setSection(patch: Partial<InteriorState>): void;
  resetSection(): void;
  applyInterior(): void;
  keepVisiblePreview(): Promise<void>;
  syncTransUi(): any;
  bindSharedTrans(el: ParentNode): any;
  auxDisplayIndices(f: FeatureView): Uint32Array | undefined;
  placeFloaters(): any;
  paintExAt(h: Hit): any;
  commitPaintEx(): any;
  lassoExclude(): any;
  paintExclude(h: Hit): any;
  touchProject(): any;
  markClean(): any;
  confirmBox(title: string, body: string, buttons: { id: string; label: string; primary?: boolean }[]): Promise<string>;
  confirmDiscard(): Promise<boolean>;
  requestLoad(): Promise<boolean>;
  deleteDataObject(): any;
  emptyProject(): any;
  newProject(): any;
  pointMarks(): PointMark[];
  syncPointMarks(): any;
  renderPointLegend(marks: PointMark[]): any;
  exitPointColoring(): any;
  drawBounded(fit: FitResult, loops: Vec3[][] | undefined, color: number, opacity?: number): any;
  drawNominalGeom(fit: FitResult, loops: Vec3[][] | undefined, color: number, opacity?: number, bold?: boolean): any;
  renderScene(): any;
  textLabelId(key: string): number;
  resetLabelPositions(): any;
  makeReport(): any;
  renderReport(): any;
  deleteSelected(): any;
  syncGenTolUI(): any;
  rbSmall(icon: string, label: string, title: string, id?: string, cls?: any): HTMLButtonElement;
  rbSplit(b: HTMLButtonElement, menu: (dd: HTMLElement) => void): any;
  closeRbPops(): any;
  splitMenu(anchorEl: HTMLElement, t: GeomType | 'Abstand', at?: DOMRect): any;
  dataFlags(): any;
  syncSideToData(): any;
  setCreationSide(side: SideMode): any;
  stayAfterConfirm(): any;
  sidePathHtml(active: 'create' | 'construct'): string;
  openCreatePath(): any;
  openConstructPath(): any;
  bindSidePath(el: ParentNode): any;
  startFitMode(t: GeomType | 'auto', side?: SideMode): any;
  startDistanceMode(): any;
  stopMode(): any;
  loadSample(s: SampleInfo): any;
  openSamples(): any;
  propsSelection(): any;
  deleteSelection(): any;
  download(name: string, text: string, type?: any): any;
  unitDialog(b: { min: number[]; max: number[] }): Promise<number>;
  loadBuffer(name: string, buf: ArrayBuffer, askUnit?: any, scale?: any): Promise<void>;
  setAuxPlane(id: number): any;
  selectFeature(id: number, additive?: any): any;
  tolKindOf(c: Control, f?: FeatureView): TolKind | null;
  featExtent(f?: FeatureView): number;
  applyTol(c: Control, force?: any): void;
  reapplyAllTol(): any;
  tolSrcEl(c: Control): HTMLElement;
  fitInput(c: Control): HTMLInputElement;
  toggleControl(kind: ControlKind, id: number, on: boolean): any;
  hitAt(p: Vec3, n: Vec3): Hit | null;
  ensureSample(): any;
  ensurePreview(type: GeomType, p: Vec3, n: Vec3, pred: (f: FeatureView) => boolean): any;
  ensureFeature(type: GeomType, p: Vec3, n: Vec3, pred: (f: FeatureView) => boolean): any;
  ensureDatum(letter: string, pred: (f: FeatureView) => boolean): any;
  ensurePosition(): any;
  datumSteps(letter: string, pred: (f: FeatureView) => boolean, what: string): TourStep;
  planeSteps(name: string, p: Vec3, dir: [number, number, number] | null, pred: (f: FeatureView) => boolean, nPred: (m: FitResult) => boolean, n?: Vec3): TourStep[];
  startTraining(): any;
  nurbsAccuracy(fit: FitResult): any;
  toggleWire(): any;
  toggleCurves(): any;
  syncViewToggles(): any;
  setAnnot(k: 'pts' | 'std', on: boolean): any;
  setAnnotLayout(mode: 'auto' | 'spread' | 'grid'): any;
  placeGear(): any;
  showBBoxInfo(b: { min: number[]; max: number[] } | null): any;
  openOptions(): any;
  applyColorMode(): any;
  saveViewPrefs(): any;
  setDecimals(n: number): any;
  syncPrefsUI(): any;
  featureRadius(f: FeatureView): number;
  viewDir(f: FeatureView): [number, number, number] | undefined;
  centerOn(id?: number | null): any;
}
