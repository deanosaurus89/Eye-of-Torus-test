// UI module: geomdraw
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
import { MW } from './mw';


/** covered arc / segment of a circle, slot or line (null = whole closed curve → normal display) */
MW.curveTrimFor = function curveTrimFor(f: FeatureView) {
  const key = f.measured!.center.join(',') + '|' + f.measured!.radius + '|' + f.indices.length;
  const c = MW.curveCache.get(f.id); if (c && c.key === key) return c.seg;
  const pts = MW.featPoints(f.id); const seg = pts ? trimmedCurve(f.measured!, pts) : null; MW.curveCache.set(f.id, { key, seg }); return seg;
}

/** Preview cone: full mesh frustum, cached so orbiting does not rescan the mesh every frame. */
MW.previewAnalytic = function previewAnalytic(p: Preview): boolean {
  if (p.role === 'soll') return false;
  return boundaryKind(p.fit.type, MW.state.opts.ex.zoneSrc) === 'analytic';
}

MW.drawAnalyticPreview = function drawAnalyticPreview(p: Preview) {
  const pos = MW.viewer.model?.geometry.getAttribute('position').array as Float32Array | undefined;
  if (p.fit.type === 'Kegel' && pos) {
    const s = MW.previewCone(p.fit, pos, p.indices);
    MW.viewer.addTrimmed(s.tri, s.edges, MW.PREVIEW_COLOR, true); MW.viewer.addPrimitiveMarkers(p.fit, MW.PREVIEW_COLOR); return;
  }
  if (p.fit.type === 'Zylinder' && pos) {
    const s = cylinderDisplayShell(p.fit, pos, p.indices);
    MW.viewer.addTrimmed(s.tri, s.edges, MW.PREVIEW_COLOR, true); MW.viewer.addPrimitiveMarkers(p.fit, MW.PREVIEW_COLOR); return;
  }
  if (p.fit.type === 'Kugel' && p.fit.radius) {
    const s = analyticSphere(p.fit); MW.viewer.addTrimmed(s.tri, s.edges, MW.PREVIEW_COLOR, true); MW.viewer.addPrimitiveMarkers(p.fit, MW.PREVIEW_COLOR); return;
  }
  // Torus (and any other analytic primitive): the full fitted solid, not the clicked patch.
  MW.viewer.addPrimitive(p.fit, MW.PREVIEW_COLOR, true); MW.viewer.addPrimitiveMarkers(p.fit, MW.PREVIEW_COLOR);
}

MW.previewCone = function previewCone(fit: FitResult, pos: ArrayLike<number>, idx: Uint32Array) {
  const key = fit.center.join(',') + '|' + fit.radius + '|' + fit.halfAngle + '|' + fit.length + '|' + idx.length + '|' + pos.length + '|disp';
  if (MW.conePrev?.key === key) return MW.conePrev.s;
  const s = coneDisplayShell(fit, pos, idx);
  MW.conePrev = { key, s }; return s;
}

MW.shellFor = function shellFor(f: FeatureView) {
  const cone = f.type === 'Kegel';
  const key = f.measured!.center.join(',') + '|' + f.measured!.radius + '|' + f.measured!.length + '|' + f.indices.length + (cone ? '|cone' : '|wall');
  const c = MW.shellCache.get(f.id); if (c && c.key === key) return c;
  const pos = MW.viewer.model!.geometry.getAttribute('position').array as Float32Array;
  const r = cone ? coneDisplayShell(f.measured!, pos, f.indices) : cylinderDisplayShell(f.measured!, pos, f.indices);
  const e = { key, ...r }; MW.shellCache.set(f.id, e); return e;
}

MW.trimFor = function trimFor(f: FeatureView) {
  const seals = f.fp?.seals?.length ?? 0;
  const key = f.measured!.center.join(',') + '|' + f.measured!.radius + '|' + f.indices.length + '|' + (f.frozen?.sealed?.length ?? 0) + '|' + seals + '|' + (f.fp?.zoneSrc ?? '');
  const c = MW.trimCache.get(f.id); if (c && c.key === key) return c;
  const g = MW.viewer.model!.geometry; if (!g.index) return null;
  const pos = g.getAttribute('position').array as Float32Array, tris = g.index.array as ArrayLike<number>;
  const r = trimmedSurface(f.measured!, pos, tris, f.indices);
  // 0.45: the outline is the triangle edges of the selection (no Taubin smoothing). A dismissed island is filled in the surface.
  let loops = rawLoops(pos, tris, f.indices).filter((L) => L.length >= 3);
  let tri = r.tri;
  const planeSeals: SealMark[] = f.type === 'Ebene' && f.frozen?.sealed?.length ? f.frozen.sealed.map((s) => ({ c: [f.frozen!.o[0] + f.frozen!.u[0] * s[0] + f.frozen!.v[0] * s[1], f.frozen!.o[1] + f.frozen!.u[1] * s[0] + f.frozen!.v[1] * s[1], f.frozen!.o[2] + f.frozen!.u[2] * s[0] + f.frozen!.v[2] * s[1]], r: s[2] })) : [];
  const allSeals = [...planeSeals, ...(f.fp?.seals ?? [])];
  if (allSeals.length) {
    loops = dropSealedLoops(loops, allSeals);
    const cap = f.type === 'Ebene' && f.frozen?.sealed?.length ? sealedFans(pos, tris, f.indices, f.frozen) : openingFans(f.measured!, rawLoops(pos, tris, f.indices), allSeals);
    if (cap.length) { const both = new Float32Array(tri.length + cap.length); both.set(tri); both.set(cap, tri.length); tri = both; }
  }
  const e = { key, tri, edges: loopSegments(loops) }; MW.trimCache.set(f.id, e); return e;
}

/** Slightly darker than a feature fill, for the triangle-edge outline. */
MW.shade = function shade(color: number, k = 0.62): number {
  const r = Math.round(((color >> 16) & 255) * k), g = Math.round(((color >> 8) & 255) * k), b = Math.round((color & 255) * k);
  return (r << 16) | (g << 8) | b;
}

/** Selected triangles projected onto the fit, outlined by their own mesh edges. Dismissed islands are filled. */
MW.selectionDraw = function selectionDraw(fit: FitResult, indices: Uint32Array, seals: SealMark[]) {
  const g = MW.viewer.model!.geometry;
  const pos = g.getAttribute('position').array as Float32Array, tris = g.index!.array as ArrayLike<number>;
  const r = trimmedSurface(fit, pos, tris, indices);
  let loops = rawLoops(pos, tris, indices).filter((L) => L.length >= 3);
  let tri = r.tri;
  if (seals.length) {
    const cap = openingFans(fit, loops, seals);
    if (cap.length) { const both = new Float32Array(tri.length + cap.length); both.set(tri); both.set(cap, tri.length); tri = both; }
    loops = dropSealedLoops(loops, seals);
  }
  return { tri, edges: loopSegments(loops) };
}

MW.setSmoothTol = function setSmoothTol(v: number | null) { MW.smoothTol = v; if (v == null) localStorage.removeItem('mw3d-smooth'); else localStorage.setItem('mw3d-smooth', String(v)); MW.trimCache.clear(); MW.pvLoops = null; }

/** smoothed boundary loops of a selection (tiny loops of isolated points dropped) */
MW.boundaryLoops = function boundaryLoops(f: FitResult | null, pos: ArrayLike<number>, tris: ArrayLike<number>, verts: ArrayLike<number>) {
  return smoothedBoundary(f, pos, tris, verts, MW.smoothTol).filter((L) => L.length >= 8);
}

MW.previewLoops = function previewLoops(p: { fit: FitResult; indices: Uint32Array }) {
  const g = MW.viewer.model?.geometry; if (!g?.index) return [];
  const key = p.fit.center.join(',') + '|' + MW.smoothTol;
  if (MW.pvLoops && MW.pvLoops.ind === p.indices && MW.pvLoops.key === key) return MW.pvLoops.loops;
  const loops = MW.boundaryLoops(p.fit, g.getAttribute('position').array as Float32Array, g.index.array as ArrayLike<number>, p.indices);
  MW.pvLoops = { ind: p.indices, key, loops }; return loops;
}

MW.featPoints = function featPoints(fid: number): Vec3[] | null {
  const hit = MW.ptsCache.get(fid); if (hit) return hit;
  const f = MW.state.features.find((x) => x.id === fid); if (!f || !f.indices.length || !MW.viewer.model) return null;
  const pos = MW.viewer.model.geometry.getAttribute('position').array as Float32Array;
  const step = Math.max(1, Math.ceil(f.indices.length / 6000)), out: Vec3[] = [];
  for (let i = 0; i < f.indices.length; i += step) { const v = f.indices[i]; out.push([pos[3 * v], pos[3 * v + 1], pos[3 * v + 2]]); }
  MW.ptsCache.set(fid, out); return out;
}

MW.featNormals = function featNormals(fid: number): Vec3[] | null {
  const P = MW.featPoints(fid); if (!P) return null; const hit = MW.nrmOf.get(P); if (hit) return hit;
  const f = MW.state.features.find((x) => x.id === fid), na = MW.viewer.model?.geometry.getAttribute('normal')?.array as Float32Array | undefined; if (!f || !na) return null;
  const step = Math.max(1, Math.ceil(f.indices.length / 6000)), out: Vec3[] = [];
  for (let i = 0; i < f.indices.length; i += step) { const v = f.indices[i]; out.push([na[3 * v], na[3 * v + 1], na[3 * v + 2]]); }
  MW.nrmOf.set(P, out); return out;
}

MW.setShowZone = function setShowZone(on: boolean) { MW.showZone = on; try { localStorage.setItem('mw3d-show-zone', on ? '1' : '0'); } catch { /* private mode */ } MW.renderAll(); }
