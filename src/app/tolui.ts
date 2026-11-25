// UI module: tolui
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
import { angleVariantOfControl } from '../core/anglevar';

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


MW.tolKindOf = function tolKindOf(c: Control, f?: FeatureView): TolKind | null {
  const k = c.kind as string;
  if (MW.SIZE_KINDS.includes(k)) return 'size';
  if (k === 'Radius' || k === 'Rohrradius') return 'radius';
  if (k.startsWith('Winkel') || k === 'Kegelwinkel') return 'angle';
  if (k === 'Form') return f?.type === 'Ebene' || f?.type === 'Linie' ? 'straight' : f?.type === 'Kreis' ? 'round' : null;
  if (k === 'Rechtwinkligkeit') return 'perp'; if (k === 'Symmetrie') return 'sym'; if (k === 'Parallelität') return 'parallel';
  if (k === 'Rundlauf' || k === 'Gesamtrundlauf') return 'runout';
  return null;
}

/** relevant length of a feature for ISO 2768 (plane extent, line length, shorter angle leg): bounding-box diagonal of its points */
MW.featExtent = function featExtent(f?: FeatureView): number {
  if (!f) return 0; const m = f.measured; const P = MW.featPoints(f.id);
  if (P && P.length >= 2) { const a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity]; const st = Math.max(1, Math.floor(P.length / 5000));
    for (let i = 0; i < P.length; i += st) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], P[i][k]); b[k] = Math.max(b[k], P[i][k]); } return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); }
  return Math.max(m?.length ?? 0, m?.diameter ?? 0, m?.width ?? 0);
}

/** (re)fill the tolerance of a control from its fit code or the project's general tolerance – unless typed by hand */
MW.applyTol = function applyTol(c: Control, force = false): void {
  if (!MW.prefs.tolTables) return; // Options: tolerance tables off = manual tolerances (pre-0.24), nothing auto-filled
  if (c.tolSrc === 'manual' && !force) return;
  const fm = MW.featMap(), f = fm.get(c.featureIds[0]) as FeatureView | undefined, kind = MW.tolKindOf(c, f); if (!kind) return;
  let val = c.nominal; if (val == null) { try { val = evaluate({ ...c, nominal: null }, fm, MW.ctx).measured; } catch { val = null; } }
  if (val == null && kind !== 'runout') return;
  const v = Math.abs(val ?? 0);
  let L = MW.featExtent(f);
  if (c.datumIds?.length && (kind === 'perp' || kind === 'parallel')) L = Math.min(L || Infinity, ...c.datumIds.map((id) => MW.featExtent(fm.get(id) as FeatureView)).filter((x) => x > 0));
  if (kind === 'angle' && f?.refs?.length) L = Math.min(...f.refs.map((id) => MW.featExtent(fm.get(id) as FeatureView)).filter((x) => x > 0), L || Infinity);
  let out: { up: number; lo: number; src: string } | null = null;
  if (c.fit && MW.fitApplies(c)) { const r = iso286(c.fit, c.kind === 'Radius' ? 2 * v : v); if (r) out = { up: c.kind === 'Radius' ? r.up / 2 : r.up, lo: c.kind === 'Radius' ? r.lo / 2 : r.lo, src: `ISO 286 ${c.fit}` }; }
  if (!out) out = generalTol(kind, MW.state.opts.genTol ?? GENTOL_DEFAULT, v, L, f?.measured?.diameter);
  if (!out) { if (c.tolSrc && c.tolSrc !== 'manual') c.tolSrc = undefined; return; }
  c.tolUp = out.up; c.tolLo = isZoneControl(c.kind) ? 0 : out.lo; c.tolSrc = out.src;
}

MW.reapplyAllTol = function reapplyAllTol() { for (const c of MW.state.controls) MW.applyTol(c); }

/** tolerance source badge: general tolerance / fit / manual (↺ = back to the general tolerance) */
MW.tolSrcEl = function tolSrcEl(c: Control): HTMLElement {
  const s = document.createElement('span'); s.className = 'tsrc' + (c.tolSrc === 'manual' ? ' man' : '');
  const k = MW.tolKindOf(c, MW.featMap().get(c.featureIds[0]) as FeatureView | undefined);
  s.textContent = c.tolSrc === 'manual' ? tt('manual') : c.tolSrc ?? (k ? tt('default') : '');
  s.title = c.tolSrc === 'manual' ? tt('Tolerance typed by hand (overrides the general tolerance). ↺ = back to the general tolerance / fit.') : c.tolSrc ? tt('Tolerance from {0} (project general tolerance or fit code); typing a value overrides it.', c.tolSrc) : tt('Built-in default tolerance (no general tolerance applies).');
  if (c.tolSrc === 'manual') { const b = document.createElement('button'); b.type = 'button'; b.className = 'tsrc-rs'; b.textContent = '↺'; b.title = tt('Back to the general tolerance / fit'); b.onclick = (e) => { e.stopPropagation(); c.tolSrc = undefined; MW.applyTol(c, true); MW.renderAll(); MW.scheduleAutosave(); }; s.appendChild(b); }
  return s;
}

MW.fitInput = function fitInput(c: Control): HTMLInputElement {
  const i = document.createElement('input'); i.type = 'text'; i.className = 'fitcode'; i.value = c.fit ?? ''; i.placeholder = 'H7'; i.size = 4; i.autocapitalize = 'off'; i.spellcheck = false;
  i.title = tt('ISO 286 fit (e.g. H7 hole, g6 shaft, JS9): the tolerances follow from the nominal size. Empty = general tolerance.');
  i.onchange = () => { const v = i.value.trim(); if (v && !iso286(v, Math.max(1, Math.abs(c.nominal ?? 10)))) { MW.toast(tt('Unknown fit code {0} (ISO 286, sizes up to 500 mm)', v)); i.value = c.fit ?? ''; return; }
    MW.checkpoint(tt('Edit check feature'));
    c.fit = v || undefined; c.tolSrc = undefined; MW.applyTol(c, true); MW.renderAll(); MW.scheduleAutosave(); };
  return i;
}

/** Katalog-Haken: Prüfmerkmal hinzufügen bzw. entfernen. A distance and an angle each have exactly one ticked component. */
MW.toggleControl = function toggleControl(kind: ControlKind, id: number, on: boolean) {
  MW.checkpoint(on ? tt('Change check feature') : tt('Remove check feature'));
  const dist = kind === 'Abstand 3D' || kind === 'Abstand X' || kind === 'Abstand Y' || kind === 'Abstand Z';
  const ang = angleVariantOfControl(kind);
  const f = MW.state.features.find((x) => x.id === id);
  if (on && dist) {
    MW.state.controls = MW.state.controls.filter((c) => !(c.featureIds[0] === id && (c.kind === 'Abstand 3D' || c.kind === 'Abstand X' || c.kind === 'Abstand Y' || c.kind === 'Abstand Z') && c.kind !== kind));
    if (!MW.state.controls.some((c) => c.kind === kind && c.featureIds[0] === id)) MW.addControl(kind, id, true);
    if (f?.type === 'Abstand') MW.showDistanceComp(f, kind === 'Abstand 3D' ? '3D' : kind.slice(8) as DimComp);
  } else if (on && ang) {
    MW.state.controls = MW.state.controls.filter((c) => !(c.featureIds[0] === id && angleVariantOfControl(c.kind) && c.kind !== kind));
    if (!MW.state.controls.some((c) => c.kind === kind && c.featureIds[0] === id)) MW.addControl(kind, id, true);
    if (f?.type === 'Winkel') MW.showAngleVariant(f, ang, kind === 'Winkel 360s');
  } else if (on) { if (!MW.state.controls.some((c) => c.kind === kind && c.featureIds[0] === id)) MW.addControl(kind, id, true); }
  else MW.state.controls = MW.state.controls.filter((c) => !(c.kind === kind && c.featureIds[0] === id));
  MW.renderAll();
}
