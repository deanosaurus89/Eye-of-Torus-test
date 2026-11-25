// UI module: distance
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.
import { registerPickTool, installPickMode, pickModeActive } from '../ui/pickmode';

import { pickGesture } from '../ui/pointertap';


// MessWerk 3D – Benutzeroberfläche (Ribbon oben, Baumansicht links, 3D-Szene Mitte,
// Dialogbereich rechts, Prüfmerkmal-Liste unten; auf Telefonen als Overlays).
import { initCtxPanel, setCtx, CtxSpec } from '../ctxpanel';

import { initLayout, setPaneOpen, paneOpen, initPanelsMenu, showAllPanes } from '../layout';

import { docsHtml } from '../docs';

import { provenanceOf, hardParentsOf, dependentsOf } from '../core/provenance';

import { unionIndices } from '../core/region';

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

import { type Vec3, dot, norm, scale, sub, unit } from '../core/linalg';
import {
  PLANE_DOMINANCE, WORLD_FRAME, angleLegLength, applyAngleFrame, buildAngleGeom, buildProjectedDim, compsForNormal, compsForPlane,
  frameFromR, planeNormal, planeOnDrag, planeScore, placementAfterPlaneChange, proposePrincipalPlane, referencePoint,
  type PlaneId, type AngleGeom,
} from '../core/dimplane';
import {
  anglePlacementFromHit, angleSectors, angleSlide, applyHandleDrag, arcPicture, dimClickDecision, extendLineEnds, freeArcRadius, lineToHandles, moveArc, moveLine, stableSector,
  sectorByIndex, sectorMatching,
  type SectorIndex,
} from '../core/dimplace';
import { angleControlOf, angleOfVariant, angleVariantOf, angleVariantOfControl } from '../core/anglevar';
import { esc } from '../core/html';
import { applyDimView, dimViewName, planesForView, viewsForFeature, type CameraPose, type DimView } from '../core/dimview';

import type { LabelSpec } from '../overlay';

import { ICON } from '../icons';

import { CONSTRUCTIONS, CON_OUTS, Construction, accepts, conByKey, constructionIsNominal, constructionSide, constructionsFor, geometryForSide, parentFit, recomputeOrder, runConstruction, slotFor } from '../core/construct';

import { CSys, Axis, Frame, computeCSys, newCSys, toLocal as csLocal, dirLocal as csDir, usableAs, suggestOrigin, nextEmptyField, rotate90, smartAxis } from '../core/csys';

import { NurbsParams, evalSurface, fitFreeform, insideTrim, toIGES, toJSON, toSTEP } from '../core/nurbs';

import { creationSide, explicitSurfaceMiss, explicitSurfaceRejected, nominalAtPointer, nominalFromCad, nominalOnCad, nominalReexParams, nearerTarget, samplePositions, type SideMode, type TessFace } from '../core/cadnominal';

import { edgeWindowMm } from '../ui/cadpick';
import type { FitMode, DimComp, DistMode, ConMode, AnchorMode, Mode, FitParamsUI, FeatureView, PreviewAux, Preview, V3, CurveView, PeTool, SampleInfo, AnKind, CposView, AnResult, DialogProvider, PointMark, CsField } from './types';
import { MW } from './mw';



// ------------------------------------------------------------------ Abstand
MW.pickFeatureForDistance = function pickFeatureForDistance(h: Hit) {
  const f = MW.featureAtHit(h);
  if (!f) { MW.status(tt('No feature at this location.')); return; }
  MW.setDistanceSlot(f.id);
}

MW.setDistanceSlot = function setDistanceSlot(id: number) {
  const m = MW.state.mode as DistMode;
  if (m.slot === 0) { m.a = id; if (m.b === id) m.b = null; m.slot = 1; }
  else { if (id === m.a) { MW.status(tt('The second feature must be different.')); return; } m.b = id; m.slot = 0; }
  MW.updateDistancePreview();
  // Telefon: Dialog schließen, damit Vorschau (Linie + Karte) sichtbar ist
  if (MW.state.preview && MW.isPhone()) { MW.togglePanel('dialog', false); MW.togglePanel('table', false); }
  MW.renderAll();
}

MW.updateDistancePreview = function updateDistancePreview() {
  const m = MW.state.mode as DistMode;
  const a = MW.state.features.find((f) => f.id === m.a), b = MW.state.features.find((f) => f.id === m.b);
  if (!a || !b) { MW.state.preview = null; return; }
  const nominal = constructionIsNominal([a, b]);
  const fa = parentFit(a, nominal), fb = parentFit(b, nominal);
  if (!fa || !fb) { MW.state.preview = null; return; }
  const fit = computeDistance(fa, fb);
  MW.state.preview = { fit, indices: new Uint32Array(0), candidates: [], method: 'Konstruiert', refs: [a.id, b.id], role: nominal ? 'soll' : 'ist' };
  MW.proposeDimPlane(false);
}

MW.recomputeDistances = function recomputeDistances() {
  // all derived features (distances, constructions) in parent-first order, so chains update completely
  const byId = new Map(MW.state.features.map((f) => [f.id, f]));
  const order = recomputeOrder(MW.state.features.map((f) => ({ id: f.id, refs: hardParentsOf(f) })).filter((x) => x.refs.length));
  for (const id of order) {
    const f = byId.get(id)!;
    const side = constructionSide(f);
    const ps = hardParentsOf(f).map((r) => { const p = byId.get(r); return p ? geometryForSide(p, side, !f.cons?.side) : undefined; });
    if (ps.some((x) => !x)) { if (f.cons) f.cons.error = tt('Parent feature missing'); if (f.derived) f.derived.error = tt('Parent feature missing'); continue; }
    if (f.derived) { const par = byId.get(f.derived.parent)!, P = MW.featPoints(par.id), hit = MW.deriveSrc.get(f);
      if (hit && hit.m === par.measured && hit.P === P) continue;
      try { f.measured = runDerive(f.derived.key, par, P); f.derived.error = undefined; MW.deriveSrc.set(f, { m: par.measured, P }); } catch (e: any) { f.derived.error = tt(e.message); }
      continue; }
    if (f.type === 'Abstand' && !f.cons) {
      const r = computeDistance(ps[0]!, ps[1]!);
      if (side === 'soll' && f.soll) f.soll.fit = r; else f.measured = r;
      MW.refreshNominals(f); continue;
    }
    if (f.cons) {
      try {
        const r = runConstruction(f.cons.key, ps as FitResult[], f.cons.params);
        if (side === 'soll') f.soll = { ...(f.soll ?? { source: 'constructed', method: 'Konstruiert' }), source: 'constructed', method: 'Konstruiert', fit: r };
        else f.measured = r;
        MW.refreshNominals(f);
        f.cons.error = undefined;
      }
      catch (e: any) { f.cons.error = tt(e.message); }
    }
  }
}

/** Messrichtung u und vorzeichenbehafteter Betrag entlang u (3D: Verbindungsrichtung, X/Y/Z: Achse des aktiven Koordinatensystems). */
MW.dimDir = function dimDir(fit: FitResult, comp: DimComp): { u: Vec3; L: number } {
  const d = fit.delta!; if (comp === '3D') { const L = Math.hypot(...d) || 1e-12; return { u: [d[0] / L, d[1] / L, d[2] / L], L }; }
  const fr = MW.activeFrame(); const u = fr ? fr.R['XYZ'.indexOf(comp)] : MW.COMP_VEC[comp]; return { u, L: d[0] * u[0] + d[1] * u[1] + d[2] * u[2] };
}

MW.cameraViewDir = function cameraViewDir(): Vec3 {
  MW.viewer.camera.updateMatrixWorld();
  const e = MW.viewer.camera.matrixWorld.elements;
  return [-e[8], -e[9], -e[10]];
}

MW.dimFrame = function dimFrame() {
  const fr = MW.activeFrame();
  return fr ? frameFromR(fr.R) : WORLD_FRAME;
}

/** XY / XZ / YZ of the active coordinate system. During creation the choice follows the view until another plane leads. A stored feature is not touched. An angle keeps the plane of its two features. */
MW.proposeDimPlane = function proposeDimPlane(allowSwitch: boolean) {
  const m = MW.state.mode;
  if (!m || m.kind !== 'dist') return;
  const frame = MW.dimFrame();
  const current = m.planeId ?? null;
  const id = (!allowSwitch && current) ? current : proposePrincipalPlane(MW.cameraViewDir(), frame, allowSwitch ? current : null);
  m.planeId = id;
  m.plane = planeNormal(frame, id);
  if (m.kind === 'dist' && !compsForPlane(id).includes(m.comp)) m.comp = '3D';
}

MW.setDimPlaneId = function setDimPlaneId(id: PlaneId) {
  const m = MW.state.mode;
  if (!m || m.kind !== 'dist') return;
  const next = placementAfterPlaneChange(m, id);
  m.planeUser = true;
  m.planeId = next.planeId;
  m.height = next.height;
  m.along = next.along;
  m.extStart = next.extStart;
  m.extEnd = next.extEnd;
  m.plane = planeNormal(MW.dimFrame(), id);
  if (!compsForPlane(id).includes(m.comp)) m.comp = '3D';
  MW.renderAll();
}

/** Snapshot kept for older callers. New dimensions use a principal plane, not this element plane. */
MW.captureDimPlane = function captureDimPlane(fit: FitResult, comp: DimComp, _parents?: [FitResult, FitResult] | null): Vec3 {
  const m = MW.state.mode;
  if ((m?.kind === 'dist' || (m?.kind === 'con' && m.out === 'Winkel')) && m.plane) return m.plane;
  const id = proposePrincipalPlane(MW.cameraViewDir(), MW.dimFrame(), null);
  return planeNormal(MW.dimFrame(), id);
}

MW.dimParents = function dimParents(refs?: number[] | null): [FitResult, FitResult] | null {
  if (!refs || refs.length < 2) return null;
  const feats = refs.map((id) => MW.state.features.find((g) => g.id === id)).filter((g): g is FeatureView => !!g);
  if (feats.length < 2) return null;
  const a = MW.shownFit(feats[0]), b = MW.shownFit(feats[1]);
  return a && b ? [a, b] : null;
}

/** Dimension projected into the stored plane. Witnesses start at the reference points; the drop onto the plane is dashed. */
MW.dimGeometry = function dimGeometry(fit: FitResult, comp: DimComp, place?: { height?: number; along?: number; labelAlong?: number; plane?: Vec3; planeId?: PlaneId; ext1?: number; ext2?: number; extStart?: number; extEnd?: number } | null, parents?: [FitResult, FitResult] | null) {
  const { u, L } = MW.dimDir(fit, comp);
  const p1 = fit.p1 ?? fit.center, p2 = fit.p2 ?? [p1[0] + u[0] * L, p1[1] + u[1] * L, p1[2] + u[2] * L];
  const n = place?.plane ?? MW.captureDimPlane(fit, comp, parents ?? null);
  const height = place?.height ?? Math.max(6, Math.abs(L) * 0.18);
  const anchorT = place?.along ?? 0.5;
  const labelT = place?.labelAlong ?? anchorT;
  const rad = MW.viewer?.radius || 50;
  const gap = Math.max(0.25, Math.min(Math.abs(L) * 0.035, rad * 0.012));
  const overshoot = Math.max(0.3, gap * 1.15);
  const ref1 = parents ? referencePoint(parents[0], parents[1]) : p1;
  const ref2 = parents ? referencePoint(parents[1], parents[0]) : p2;
  const g = buildProjectedDim(ref1, ref2, p1, p2, u, L, n, height, anchorT, gap, overshoot);
  // Witnesses follow the dimension line. They are not lengthened on their own.
  const w1 = g.w1, w2 = g.w2;
  const span = Math.hypot(g.d2[0] - g.d1[0], g.d2[1] - g.d1[1], g.d2[2] - g.d1[2]);
  const cover = lineToHandles(labelT, anchorT, span);
  const [draw1, draw2] = extendLineEnds(g.d1, g.d2, Math.max(0, place?.extStart ?? 0, cover.extStart), Math.max(0, place?.extEnd ?? 0, cover.extEnd));
  const valueAt: Vec3 = [
    g.d1[0] + (g.d2[0] - g.d1[0]) * labelT,
    g.d1[1] + (g.d2[1] - g.d1[1]) * labelT,
    g.d1[2] + (g.d2[2] - g.d1[2]) * labelT,
  ];
  return { ...g, w1, w2, draw1, draw2, valueAt, along: labelT };
}

MW.dimComps = function dimComps(plane: Vec3 | undefined, planeId?: PlaneId | null): DimComp[] {
  if (planeId) return compsForPlane(planeId);
  if (plane) return compsForNormal(plane, MW.dimFrame());
  return compsForPlane('XY');
}

/** Buttons 3D, X, Y, Z. The axis perpendicular to the dimension plane stays in the DOM but is not offered. */
MW.dimCompButtons = function dimCompButtons(comp: DimComp, plane: Vec3 | undefined, planeId?: PlaneId | null): string {
  const allow = new Set(MW.dimComps(plane, planeId));
  return `<span class="cp-seg" id="d-comps">${(['3D', 'X', 'Y', 'Z'] as DimComp[]).map((c) => `<button type="button" data-comp="${c}" class="${comp === c ? 'on' : ''}" ${allow.has(c) ? '' : 'hidden disabled'}>${c}</button>`).join('')}</span>`;
}

MW.dimPlaneSelect = function dimPlaneSelect(id: PlaneId | null | undefined): string {
  const cur = id ?? 'XY';
  return `<select id="d-dim-plane" title="${tt('Dimension plane of the active coordinate system. Chosen when the dimension is created and then kept.')}">${(['XY', 'XZ', 'YZ'] as PlaneId[]).map((p) => `<option value="${p}" ${p === cur ? 'selected' : ''}>${p}</option>`).join('')}</select>`;
}

/** Drag: perpendicular moves the dimension line, parallel slides the value along it. `off` is from the current label anchor. */
MW.nudgeDim = function nudgeDim(fit: FitResult, comp: DimComp, place: { height?: number; along?: number; plane?: Vec3; planeId?: PlaneId } | null | undefined, off: V3, parents?: [FitResult, FitResult] | null) {
  const g = MW.dimGeometry(fit, comp, place, parents);
  const span = Math.hypot(g.d2[0] - g.d1[0], g.d2[1] - g.d1[1], g.d2[2] - g.d1[2]) || 1;
  const height = (place?.height ?? Math.max(6, Math.abs(MW.dimDir(fit, comp).L) * 0.18)) + dot(off, g.side);
  const along = Math.max(-0.65, Math.min(1.65, (place?.along ?? 0.5) + dot(off, g.u) / span));
  return { height, along };
}

const DIST_KIND: Record<string, DimComp> = { 'Abstand 3D': '3D', 'Abstand X': 'X', 'Abstand Y': 'Y', 'Abstand Z': 'Z' };

/** Show this axis. The line starts between the witnesses again; the user can pull it back out. */
MW.showDistanceComp = function showDistanceComp(f: FeatureView, comp: DimComp) {
  let planeId = f.dim?.planeId ?? 'XY';
  if (comp !== '3D' && !compsForPlane(planeId).includes(comp)) {
    const hold = (['XY', 'XZ', 'YZ'] as PlaneId[]).filter((p) => compsForPlane(p).includes(comp));
    const view = MW.cameraViewDir(), frame = MW.dimFrame();
    planeId = hold.slice().sort((a, b) => planeScore(view, planeNormal(frame, b)) - planeScore(view, planeNormal(frame, a)))[0];
  }
  f.dim = { ...(f.dim ?? { comp }), comp, planeId, plane: planeNormal(MW.dimFrame(), planeId), along: 0.5, extStart: 0, extEnd: 0 };
};

/** Exactly one angle control, and the arc shows that wedge. */
MW.showAngleVariant = function showAngleVariant(f: FeatureView, variant: import('../core/anglevar').AngleVariant, reflexOfSupplement = false) {
  const flip = variant === 'explement' ? !!reflexOfSupplement : false;
  f.ang = { ...(f.ang ?? {}), variant, supplement: variant === 'supplement', flip, sector: undefined };
};

MW.syncAngleControl = function syncAngleControl(f: FeatureView, variant: import('../core/anglevar').AngleVariant) {
  const kind = angleControlOf(variant, !!f.ang?.flip) as ControlKind;
  MW.state.controls = MW.state.controls.filter((c) => !(c.featureIds[0] === f.id && angleVariantOfControl(c.kind) && c.kind !== kind));
  if (!MW.state.controls.some((c) => c.kind === kind && c.featureIds[0] === f.id)) MW.addControl(kind, f.id);
};

/** Exactly one distance control, matching the displayed component. */
MW.syncDistanceControl = function syncDistanceControl(f: FeatureView, comp: DimComp) {
  const kind = (comp === '3D' ? 'Abstand 3D' : `Abstand ${comp}`) as ControlKind;
  MW.state.controls = MW.state.controls.filter((c) => !(c.featureIds[0] === f.id && DIST_KIND[c.kind] && c.kind !== kind));
  if (!MW.state.controls.some((c) => c.kind === kind && c.featureIds[0] === f.id)) MW.addControl(kind, f.id);
};

MW.setDistComp = function setDistComp(c: DimComp) {
  const m = MW.state.mode as DistMode;
  m.comp = c;
  if (c !== '3D') {
    const frame = MW.dimFrame();
    const hold = (['XY', 'XZ', 'YZ'] as PlaneId[]).filter((p) => compsForPlane(p).includes(c));
    if (!m.planeId || !compsForPlane(m.planeId).includes(c)) {
      let best = hold[0], bestS = -1;
      for (const p of hold) {
        const s = planeScore(MW.cameraViewDir(), planeNormal(frame, p));
        if (s > bestS) { best = p; bestS = s; }
      }
      m.planeId = best;
      m.plane = planeNormal(frame, best);
    }
  }
  MW.updateDistancePreview(); MW.renderAll();
}

MW.defaultArcRadius = function defaultArcRadius(): number {
  return Math.max(8, (MW.viewer?.radius || 50) * 0.08);
}

/** Parents of the angle being created, when that is the current mode. */
MW.angleParents = function angleParents(): [FitResult, FitResult] | null {
  const m = MW.state.mode;
  if (m?.kind !== 'con' || m.out !== 'Winkel') return null;
  return MW.dimParents(m.refs.filter((id): id is number => id != null));
}

MW.angleGeom = function angleGeom(fit: FitResult, place?: { variant?: import('../core/anglevar').AngleVariant; supplement?: boolean; flip?: boolean; along?: number; radius?: number; plane?: Vec3 } | null, parents?: [FitResult, FitResult] | null): AngleGeom {
  const ps = parents === undefined ? MW.angleParents() : parents;
  const framed = ps ? applyAngleFrame(fit, ps[0], ps[1]) : fit;
  const variant = angleVariantOf(place);
  const shown = angleOfVariant(framed.angle ?? 0, variant);
  const u = sub(framed.p1 ?? [framed.center[0] + 1, framed.center[1], framed.center[2]], framed.center);
  const v = sub(framed.p2 ?? [framed.center[0], framed.center[1] + 1, framed.center[2]], framed.center);
  const plane = framed.normal ?? place?.plane ?? [0, 0, 1];
  const longSide = variant === 'supplement' || variant === 'explement';
  return buildAngleGeom(framed.center, u, v, plane, shown, place?.radius ?? MW.defaultArcRadius(), place?.along ?? 0.5, !!place?.flip, longSide);
}

/**
 * One-shot arc placement. The radius is the pointer's distance from the vertex
 * (no upper bound). The wedge is the one the pointer sits in, including the
 * opposite vertical angle. Alt keeps 360−x. The vertex and the plane stay put.
 */
MW.dragAngle = function dragAngle(fit: FitResult, place: { variant?: import('../core/anglevar').AngleVariant; supplement?: boolean; flip?: boolean; along?: number; radius?: number; plane?: Vec3; sector?: SectorIndex } | null | undefined, off: V3, expLock = false, pointer?: { x: number; y: number; alt?: boolean } | null, parents?: [FitResult, FitResult] | null) {
  const ps = parents === undefined ? MW.angleParents() : parents;
  const framed = ps ? applyAngleFrame(fit, ps[0], ps[1]) : fit;
  const g = MW.angleGeom(fit, place, parents);
  const legA = sub(framed.p1 ?? [framed.center[0] + 1, framed.center[1], framed.center[2]], framed.center);
  const legB = sub(framed.p2 ?? [framed.center[0], framed.center[1] + 1, framed.center[2]], framed.center);
  const normal = (framed.normal ?? g.normal) as Vec3;
  let hit: Vec3 | null = pointer ? MW.viewer.pointOnPlane(pointer.x, pointer.y, framed.center, normal) as Vec3 | null : null;
  if (!hit) {
    const raw: Vec3 = [g.label[0] + off[0], g.label[1] + off[1], g.label[2] + off[2]];
    hit = sub(raw, scale(normal, dot(sub(raw, framed.center), normal)));
  }
  if (pointer && MW.viewer) {
    const view = MW.cameraViewDir();
    const onView = MW.viewer.pointOnPlane(pointer.x, pointer.y, framed.center, view) as Vec3 | null;
    if (onView) hit = onView;
  }
  const step = anglePlacementFromHit(framed.center, legA, legB, normal, hit, MW.viewer?.radius || 80, {
    along: place?.along ?? g.along, expLock, alt: !!pointer?.alt, current: place?.sector,
  });
  if (pointer && hit) step.radius = freeArcRadius(Math.hypot(hit[0] - framed.center[0], hit[1] - framed.center[1], hit[2] - framed.center[2]), MW.viewer?.radius || 80);
  return { radius: step.radius, along: step.along, variant: step.variant, supplement: step.supplement, flip: step.flip, sector: step.sector };
}

/** Bare number drawn on the dimension. The feature id itself stays the annotation box. */
export const DIM_VALUE_BASE = 3_000_000;
MW.dimValueId = (id: number) => DIM_VALUE_BASE + id;
MW.isDimValue = (id: number) => id === -1 || id === -2 || id >= DIM_VALUE_BASE;
MW.dimIdOfValue = (id: number) => (id === -1 || id === -2 ? id : id - DIM_VALUE_BASE);

type DimKind = 'witness' | 'leg' | 'line' | 'arc' | 'anchor' | 'value';
interface DimGesture {
  kind: DimKind; id: number; which: 0 | 1; hit0: Vec3;
  height0: number; radius0: number; along0: number;
  ext10: number; ext20: number; extStart0: number; extEnd0: number; leg0: number; labelAlong0: number;
  grabT: number; side: Vec3; u: Vec3; normal: Vec3; outward: Vec3; sx: number; sy: number;
  vertex: Vec3; legA: Vec3; legB: Vec3; sweep: number; span: number;
  origin: Vec3; controls: boolean; noted?: boolean;
}
MW.dimGesture = null as DimGesture | null;

function dimTarget(id: number): { ang: boolean; fit: FitResult; place: Record<string, unknown> & { comp?: DimComp; height?: number; along?: number; labelAlong?: number; radius?: number; plane?: Vec3; ext1?: number; ext2?: number; extStart?: number; extEnd?: number; leg?: number; sector?: SectorIndex; flip?: boolean; variant?: import('../core/anglevar').AngleVariant; supplement?: boolean; expLock?: boolean }; parents: [FitResult, FitResult] | null } | null {
  if (id === -1 && MW.state.mode?.kind === 'dist' && MW.state.preview?.fit?.type === 'Abstand') {
    return { ang: false, fit: MW.state.preview.fit, place: MW.state.mode as DimGesture extends never ? never : DistMode, parents: MW.dimParents(MW.state.preview.refs) };
  }
  if (id === -2 && MW.state.mode?.kind === 'con' && MW.state.mode.out === 'Winkel' && MW.state.preview?.fit?.type === 'Winkel') {
    return { ang: true, fit: MW.state.preview.fit, place: MW.state.mode, parents: MW.dimParents(MW.state.preview.refs) };
  }
  if (id < 0) return null;
  const f = MW.state.features.find((x) => x.id === id);
  const fit = f ? MW.shownFit(f) : null;
  if (!f || !fit) return null;
  if (f.type === 'Abstand') { if (!f.dim) f.dim = { comp: '3D' }; return { ang: false, fit, place: f.dim, parents: MW.dimParents(f.refs) }; }
  if (f.type === 'Winkel') { if (!f.ang) f.ang = {}; return { ang: true, fit, place: f.ang, parents: MW.dimParents(f.refs) }; }
  return null;
}

function angleBits(fit: FitResult, place: { sector?: SectorIndex; flip?: boolean; variant?: import('../core/anglevar').AngleVariant; supplement?: boolean; plane?: Vec3 }, parents: [FitResult, FitResult] | null) {
  const framed = parents ? applyAngleFrame(fit, parents[0], parents[1]) : fit;
  const legA = sub(framed.p1 ?? [framed.center[0] + 1, framed.center[1], framed.center[2]], framed.center);
  const legB = sub(framed.p2 ?? [framed.center[0], framed.center[1] + 1, framed.center[2]], framed.center);
  const normal = (framed.normal ?? place.plane ?? [0, 0, 1]) as Vec3;
  const sectors = angleSectors(legA, legB, normal);
  const variant = angleVariantOf(place);
  const sec = variant === 'explement' ? null
    : place.sector != null ? sectorByIndex(sectors, place.sector)
    : sectorMatching(sectors, variant === 'supplement' ? 'supplement' : 'acute', !!place.flip);
  return { vertex: framed.center as Vec3, legA, legB, normal, sectors, sec };
}

/** Start a handle drag. The first sample only records the pointer, so the picture does not jump. */
MW.beginDimGesture = function beginDimGesture(kind: DimKind, id: number, x: number, y: number, which: 0 | 1 = 0): boolean {
  const t = dimTarget(id);
  if (!t || !MW.viewer) return false;
  const scene = MW.viewer.radius || 80;
  let origin: Vec3, normal: Vec3, side: Vec3 = [0, 0, 1], u: Vec3 = [1, 0, 0], outward: Vec3 = [1, 0, 0];
  let vertex: Vec3 = t.fit.center, legA: Vec3 = [1, 0, 0], legB: Vec3 = [0, 1, 0], sweep = Math.PI, grabT = 0.5, span = 1;
  if (t.ang) {
    const b = angleBits(t.fit, t.place, t.parents);
    origin = b.vertex; normal = b.normal; vertex = b.vertex; legA = b.legA; legB = b.legB;
    sweep = b.sec?.sweep ?? Math.PI * 1.5;
    outward = unit(norm(legA) > 1e-8 ? legA : [1, 0, 0]);
  } else {
    const frame = MW.dimFrame();
    const view = proposePrincipalPlane(MW.cameraViewDir(), frame, null);
    const chosen = (t.place.planeId ?? null) as PlaneId | null;
    const seated = planeOnDrag(chosen, view, t.place.planeUser === true || id >= 0);
    t.place.planeId = seated;
    t.place.plane = planeNormal(frame, seated);
    const comp = (t.place.comp ?? '3D') as DimComp;
    const g = MW.dimGeometry(t.fit, comp, t.place, t.parents);
    origin = g.d1; normal = g.normal; side = g.side; u = g.u; vertex = g.d1;
    span = Math.hypot(g.d2[0] - g.d1[0], g.d2[1] - g.d1[1], g.d2[2] - g.d1[2]) || 1;
    const w = which ? g.w2 : g.w1;
    const wd = sub(w[1], w[0]);
    outward = norm(wd) > 1e-8 ? unit(wd) : g.side;
  }
  let hit = MW.viewer.pointOnPlane(x, y, origin, normal) as Vec3 | null;
  if (!hit) hit = MW.viewer.pointOnPlane(x, y, origin, MW.cameraViewDir()) as Vec3 | null;
  if (!hit) return false;
  if (!t.ang) {
    const comp = (t.place.comp ?? '3D') as DimComp;
    const g = MW.dimGeometry(t.fit, comp, t.place, t.parents);
    grabT = dot(sub(hit, g.d1), g.u) / (Math.abs(dot(sub(g.d2, g.d1), g.u)) || 1);
  } else {
    const rel = sub(hit, vertex);
    if (norm(rel) > 1e-6) outward = unit(rel);
  }
  const controls = MW.dimGesture?.controls ?? MW.viewer.controls.enabled;
  MW.viewer.controls.enabled = false;
  const height0 = t.ang ? 0 : (t.place.height ?? Math.max(6, Math.abs(MW.dimDir(t.fit, (t.place.comp ?? '3D') as DimComp).L) * 0.18));
  MW.dimGesture = {
    kind, id, which, hit0: hit, height0, radius0: t.place.radius ?? MW.defaultArcRadius(), along0: t.place.along ?? 0.5,
    ext10: t.place.ext1 ?? 0, ext20: t.place.ext2 ?? 0, extStart0: t.place.extStart ?? 0, extEnd0: t.place.extEnd ?? 0,
    labelAlong0: t.place.labelAlong ?? t.place.along ?? 0.5,
    leg0: t.place.leg ?? 0, grabT, side, u, normal, outward, vertex, legA, legB, sweep, span, origin, controls, sx: x, sy: y,
  };
  return true;
};

MW.moveDimGesture = function moveDimGesture(x: number, y: number, alt = false) {
  const g = MW.dimGesture;
  const t = g ? dimTarget(g.id) : null;
  if (!g || !t || !MW.viewer) return;
  if (dimClickDecision(x - g.sx, y - g.sy, true) !== 'move') return;
  if (!g.noted) {
    g.noted = true;
    const label = g.kind === 'anchor' ? tt('Move anchor') : g.kind === 'value' ? tt('Move dimension value') : g.kind === 'arc' ? tt('Move angle arc') : tt('Move dimension');
    MW.checkpoint(label);
  }
  let hit = MW.viewer.pointOnPlane(x, y, g.origin, g.normal) as Vec3 | null;
  if (!hit) hit = MW.viewer.pointOnPlane(x, y, g.origin, MW.cameraViewDir()) as Vec3 | null;
  if (!hit) return;
  const delta = sub(hit, g.hit0);
  const scene = MW.viewer.radius || 80;
  if (g.kind === 'line') {
    const m = moveLine({ height0: g.height0, extStart0: g.extStart0, extEnd0: g.extEnd0, side: g.side, u: g.u, grabT: g.grabT }, delta);
    t.place.height = m.height; t.place.extStart = m.extStart; t.place.extEnd = m.extEnd;
  } else if (g.kind === 'witness') {
    // A witness is not a separate handle. Pulling it moves the dimension line; the witness follows.
    t.place.height = g.height0 + dot(delta, g.side);
  } else if (g.kind === 'value' && !t.ang) {
    const next = applyHandleDrag('value', { along: g.along0, labelAlong: g.labelAlong0, height: g.height0 }, delta, g.u, g.side, g.span);
    t.place.labelAlong = next.labelAlong;
    const cover = lineToHandles(next.labelAlong, t.place.along ?? next.labelAlong, g.span);
    t.place.extStart = cover.extStart;
    t.place.extEnd = cover.extEnd;
  } else if (g.kind === 'value') {
    const pic = arcPicture(g.legA, g.legB, g.normal, angleVariantOf(t.place), !!t.place.flip, t.place.sector);
    const radius = t.place.radius ?? g.radius0;
    t.place.labelAlong = angleSlide(g.vertex, pic.ray0, pic.ray1, pic.normal, pic.sweep, radius, hit);
  } else if (g.kind === 'anchor' && !t.ang) {
    t.place.along = applyHandleDrag('anchor', { along: g.along0, labelAlong: g.labelAlong0, height: g.height0 }, delta, g.u, g.side, g.span).along;
    const knot = lineToHandles(t.place.labelAlong ?? t.place.along, t.place.along, g.span);
    t.place.extStart = knot.extStart;
    t.place.extEnd = knot.extEnd;
  } else if (g.kind === 'anchor') {
    const pic = arcPicture(g.legA, g.legB, g.normal, angleVariantOf(t.place), !!t.place.flip, t.place.sector);
    const radius = t.place.radius ?? g.radius0;
    t.place.along = angleSlide(g.vertex, pic.ray0, pic.ray1, pic.normal, pic.sweep, radius, hit);
  } else if (g.kind === 'arc') {
    // Radius only. The wedge (acute, opposite, 180−x) stays what the dialog stored.
    t.place.radius = moveArc(g.radius0, g.hit0, hit, g.vertex, scene);
    void alt;
  } else if (g.kind === 'leg') {
    const base = angleLegLength(t.place.radius ?? MW.defaultArcRadius(), scene);
    const start = Math.max(base, g.leg0 || 0);
    t.place.leg = Math.max(base, start + dot(delta, unit(norm(g.outward) > 1e-8 ? g.outward : g.legA)));
  }
  MW.renderScene();
  if (g.id >= 0) MW.scheduleAutosave();
};

MW.endDimGesture = function endDimGesture() {
  const g = MW.dimGesture;
  MW.dimGesture = null;
  MW.dimGestureEndedAt = performance.now();
  if (g && MW.viewer) MW.viewer.controls.enabled = g.controls;
  if (g) MW.renderDialog();
};

/** Pointer released on a dimension. A click creates a ready preview; a drag only moved the handle. */
MW.finishDimPointer = function finishDimPointer(x: number, y: number) {
  const g = MW.dimGesture;
  if (!g) return;
  const decision = dimClickDecision(x - g.sx, y - g.sy, g.id < 0);
  MW.endDimGesture();
  if (decision === 'create') MW.confirmActiveDim();
};

/** Continue a drag started on the bare value or on a scene handle. The opening call only records the pointer. */
MW.stepDimGesture = function stepDimGesture(kind: DimKind, id: number, pointer: { x: number; y: number; alt?: boolean }, which: 0 | 1 = 0) {
  if (!MW.dimGesture || MW.dimGesture.id !== id || MW.dimGesture.kind !== kind) { MW.beginDimGesture(kind, id, pointer.x, pointer.y, which); return; }
  MW.moveDimGesture(pointer.x, pointer.y, !!pointer.alt);
};

/** A click that did not drag creates the distance or the angle. A drag never does. */
MW.confirmActiveDim = function confirmActiveDim() {
  const m = MW.state.mode;
  const distReady = m?.kind === 'dist' && m.a != null && m.b != null && MW.state.preview?.fit.type === 'Abstand';
  const angReady = m?.kind === 'con' && m.out === 'Winkel' && MW.state.preview?.fit.type === 'Winkel' && m.refs.filter((x) => x != null).length >= 2;
  if (distReady || angReady) MW.commitPreview();
};

MW.distSpec = function distSpec(m: DistMode): CtxSpec {
  const p = MW.state.preview;
  const chip = (slot: 0 | 1, id: number | null) => `<button data-slot="${slot}" class="cp-chip ${m.slot === slot ? 'on' : ''}" title="${tt('Pick in 3D view or tree')}">${slot ? 'B' : 'A'}: ${id != null ? esc(MW.nameOf(id)) : '…'}</button>`;
  const seg = `<span class="cp-seg">${(['3D', 'X', 'Y', 'Z'] as DimComp[]).map((c) => `<button data-comp="${c}" class="${m.comp === c ? 'on' : ''}">${c}</button>`).join('')}</span>`;
  return {
    title: `${ICON['Abstand 3D']} ${tt('Distance')}`,
    controls: `${chip(0, m.a)}${chip(1, m.b)}${seg}`,
    stats: p ? `<span class="cp-kv"><small>${tt('Distance')} ${m.comp}</small><b>${MW.fmt(MW.distValue(p.fit, m.comp), 3)} mm</b></span><span class="cp-hint">${tt('Click to create · drag to move label/anchor · Enter')}</span>`
      : `<span class="cp-hint">${m.a == null ? tt('Pick the first feature') : tt('Pick the second feature')}</span>`,
    bind: (el) => {
      el.querySelectorAll<HTMLButtonElement>('[data-comp]').forEach((b) => (b.onclick = () => MW.setDistComp(b.dataset.comp as DimComp)));
      el.querySelectorAll<HTMLButtonElement>('[data-slot]').forEach((b) => (b.onclick = () => { m.slot = Number(b.dataset.slot) as 0 | 1; MW.renderModeBar(); }));
    },
    ok: { run: MW.commitPreview, disabled: !p, title: tt('Create distance (Enter)') },
    undo: { run: () => { if (m.b != null) { m.b = null; m.slot = 1; } else { m.a = null; m.slot = 0; } MW.updateDistancePreview(); MW.renderAll(); }, disabled: m.a == null && m.b == null, title: tt('Undo last pick') },
    cancel: { run: MW.stopMode, title: tt('Exit (Esc)') },
  };
}

MW.dimViews = (): DimView[] => MW.state.dimViews;

/** Remember the camera and the dimension planes of one distance, or of every selected distance. */
MW.saveDimView = function saveDimView(featureId: number, set: boolean) {
  const distances = MW.state.features.filter((f) => f.type === 'Abstand' && f.dim);
  const chosen = set
    ? distances.filter((f) => MW.state.sel.includes(f.id) || f.id === featureId)
    : distances.filter((f) => f.id === featureId);
  const rows = (chosen.length ? chosen : distances.filter((f) => f.id === featureId)).map((f) => ({ id: f.id, name: f.name, plane: f.dim?.plane }));
  if (!rows.length || rows.some((r) => !r.plane)) { MW.toast(tt('Create the dimension first. Its plane is stored with the view.')); return; }
  const cam = MW.viewer.getCamera() as CameraPose;
  const view: DimView = {
    id: MW.state.nextDimView++,
    name: dimViewName(rows.map((r) => r.name), rows.length > 1),
    featureIds: rows.map((r) => r.id),
    camera: { position: [...cam.position], target: [...cam.target], near: cam.near, far: cam.far, up: cam.up ? [...cam.up] : undefined },
    planes: planesForView(rows),
  };
  MW.state.dimViews.push(view);
  MW.scheduleAutosave();
  MW.toast(tt('View “{0}” saved with the project.', view.name));
  MW.renderDialog();
}

/** Put the camera back and restore the dimension planes this view stored. */
MW.recallDimView = function recallDimView(viewId: number) {
  const view = MW.state.dimViews.find((v) => v.id === viewId);
  if (!view) return;
  const hit = applyDimView(view, MW.state.features);
  MW.viewer.setCamera(view.camera);
  MW.state.sel = hit.length ? hit : view.featureIds.filter((id) => MW.state.features.some((f) => f.id === id));
  MW.renderAll();
  MW.scheduleAutosave();
  MW.toast(tt('View “{0}” recalled.', view.name));
}

MW.dimViewOptions = function dimViewOptions(featureId: number): string {
  const list = viewsForFeature(MW.state.dimViews, featureId);
  if (!list.length) return `<option value="">${tt('No saved view')}</option>`;
  return `<option value="">${tt('Saved views…')}</option>` + list.map((v) => `<option value="${v.id}">${esc(v.name)}</option>`).join('');
}
