// UI module: pointer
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


MW.setNavPause = function setNavPause(on: boolean) {
  MW.navPaused = on; document.body.classList.toggle('nav-pause', on);
  if (on) { MW.painting = false; MW.viewer.controls.enabled = true; MW.viewer.showCursor(null, 1); MW.clearAuxHover(); }
  let el = document.querySelector<HTMLElement>('#nav-pause-ind');
  if (on && !el) { el = document.createElement('div'); el.id = 'nav-pause-ind'; el.title = tt('Navigation pause: tools are suspended, the mouse rotates/pans/zooms freely. Press Space again to continue with the same tool.');
    el.textContent = '🧭 ' + tt('Navigation (Space to resume)'); el.onclick = () => MW.setNavPause(false); MW.canvas.parentElement!.appendChild(el); }
  if (!on) el?.remove();
  MW.status(on ? tt('Navigation pause – Space resumes the tool.') : tt('Tool resumed.'));
}

MW.pickR = function pickR(): number {
  if (MW.state.opts.pick > 0) return MW.state.opts.pick;
  const m = MW.viewer.model; if (!m) return 1;
  if (MW.autoPick?.uuid === m.geometry.uuid) return MW.autoPick.r;
  const g = m.geometry, P = g.attributes.position.array as ArrayLike<number>, I = g.index?.array as ArrayLike<number> | undefined, nt = I ? I.length / 3 : P.length / 9, L: number[] = [];
  const step = Math.max(1, Math.floor(nt / 3000));
  for (let t = 0; t < nt; t += step) { const a = I ? I[3 * t] : 3 * t, b = I ? I[3 * t + 1] : 3 * t + 1; L.push(Math.hypot(P[3 * a] - P[3 * b], P[3 * a + 1] - P[3 * b + 1], P[3 * a + 2] - P[3 * b + 2])); }
  L.sort((x, y) => x - y); MW.autoPick = { uuid: g.uuid, r: +(6 * (L[L.length >> 1] || 0.2)).toFixed(2) }; return MW.autoPick.r;
}

MW.setPickR = function setPickR(v: number | 0) {
  MW.state.opts.pick = v > 0 ? +Math.min(Math.max(v, 0.05), (MW.state.data?.diag ?? 1000) / 4).toFixed(v < 1 ? 2 : 1) : 0; localStorage.setItem('mw3d-pick', String(MW.state.opts.pick));
  for (const el of document.querySelectorAll<HTMLInputElement>('.cp-pick-v')) el.value = MW.state.opts.pick ? String(MW.state.opts.pick) : '';
  for (const el of document.querySelectorAll<HTMLInputElement>('.cp-pick-v')) el.placeholder = `${tt('auto')} ${MW.pickR()}`;
  if (MW.lastHit && MW.areaMode() && showPickRing(MW.state.opts.side === 'soll')) MW.viewer.showCursor(MW.lastHit, MW.pickR(), true);
  MW.status(tt('Pick radius r = {0} mm{1} – seed area of Click & grow (mouse wheel; empty = automatic).', MW.pickR(), MW.state.opts.pick ? '' : ' (' + tt('auto') + ')'));
}

MW.setBrushRadius = function setBrushRadius(v: number) {
  v = +Math.min(Math.max(v, 0.05), (MW.state.data?.diag ?? 1000) / 2).toFixed(v < 1 ? 2 : 1);
  if (MW.pe.tool === 'erase') { MW.pe.radius = v; for (const id of ['#pe-rad-n', '#pe-rad-r']) { const el = document.querySelector<HTMLInputElement>(id); if (el) el.value = String(v); } }
  else { MW.state.opts.brush = v; const el = document.querySelector<HTMLInputElement>('#d-brush'); if (el) el.value = String(v); const mb = document.querySelector('#mb-brush-r'); if (mb) mb.textContent = String(v); }
  if (MW.lastHit) MW.viewer.showCursor(MW.lastHit, v, true);
  MW.status(tt('Brush radius {0} mm (mouse wheel; Space = navigation).', v));
}
