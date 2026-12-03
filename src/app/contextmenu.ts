import { esc } from '../core/html';
// UI module: contextmenu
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


/** Generic popup menu at screen position (null = separator, label with null action = disabled). */
MW.showMenu = function showMenu(x: number, y: number, items: ([string, (() => void) | null] | null)[]) {
  MW.ctxMenu.className = 'ctx-menu';
  MW.ctxMenu.innerHTML = items.map((it, i) => (it ? `<button data-i="${i}" ${it[1] ? '' : 'disabled'}>${esc(it[0])}</button>` : '<hr>')).join('');
  (MW.ctxMenu as Element).querySelectorAll<HTMLButtonElement>('button').forEach((b) => (b.onclick = () => { MW.ctxMenu.classList.add('hidden'); items[+b.dataset.i!]![1]?.(); }));
  const w = MW.ctxMenu.offsetWidth, h = MW.ctxMenu.offsetHeight;
  MW.ctxMenu.style.left = Math.max(4, Math.min(x, innerWidth - w - 4)) + 'px'; MW.ctxMenu.style.top = Math.max(4, Math.min(y, innerHeight - h - 4)) + 'px';
}

/** Properties of the ACTUAL geometry (read-only): type, method, points, RMS, form, max ±, position, direction, aux plane. */
MW.propertiesHTML = function propertiesHTML(f: FeatureView): string {
  if (!f.measured && f.soll?.fit) return `<h4>${tt('nominal')}</h4>${MW.kv([[tt('Type'), typeName(f.soll.fit.type)], [tt('Class'), featureClassWord(f.soll.fit.type)], [tt('Method'), methodName(f.soll.method ?? 'aus CAD')], ...MW.fitRows(f.soll.fit, 0)])}`;
  if (!f.measured) return `<p class="note">${tt('No geometry.')}</p>`;
  return `<h4>${tt('measured')}</h4>${MW.kv([[tt('Type'), typeName(f.type)], [tt('Class'), featureClassWord(f.type)], [tt('Method'), methodName(f.method)], ...(f.cons ? MW.conRows(f.measured!) : MW.fitRows(f.measured!, f.pointCount))])}
    ${f.aux ? `<h4>${ICON.aux} ${tt('Auxiliary plane')}</h4>${MW.kv([[tt('Source'), MW.auxSourceText(f.aux)], [tt('Points'), f.aux.refId ? '—' : String(f.aux.pointCount)], [tt('RMS'), MW.fmt(f.aux.plane.rms)], [tt('Flatness'), MW.fmt(f.aux.plane.form)],
      [tt('Point'), f.aux.plane.center.map((v) => v.toFixed(3)).join(' ')], [tt('Normal'), f.aux.plane.normal.map((v) => v.toFixed(5)).join(' ')]])}` : ''}`;
}

/** Editable feature properties = the Dialog (datum, extraction, filters, fit, aux plane / construction inputs). */
MW.openFeatureProps = function openFeatureProps(f: FeatureView) {
  document.getElementById('props-dlg')?.remove();
  MW.state.sel = [f.id]; MW.state.selModel = false; setPaneOpen('dialog', true); MW.togglePanel('dialog', true); MW.renderAll();
}

/** Read-only properties of the ACTUAL geometry (tree: Actual › right-click › Properties…); refreshed after every recompute. */
MW.showProperties = function showProperties(f: FeatureView) {
  document.getElementById('props-dlg')?.remove();
  const el = document.createElement('div'); el.id = 'props-dlg'; el.className = 'modal-ov';
  el.innerHTML = `<div class="wn-box" role="dialog"><div class="ov-top"><h3><span style="color:${MW.hex(f.color)}">${f.type === 'Abstand' ? ICON['Abstand 3D'] : ICON[f.type] ?? ''}</span> ${tt('Properties')}: ${esc(f.name)}</h3><button class="ov-x" data-x title="${tt('Close')}">✕</button></div>
    <p class="note">${tt('Read-only: result of the last extraction/fit. It updates automatically after every recompute. To change parameters open the feature’s Properties (double-click the feature).')}</p><div id="props-body">${MW.propertiesHTML(f)}</div><div class="row"><button class="btn primary" data-x>${tt('Close')}</button></div></div>`;
  el.dataset.fid = String(f.id);
  const close = () => { el.remove(); document.removeEventListener('keydown', onEsc); }, onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
  el.querySelectorAll<HTMLElement>('[data-x]').forEach((b) => (b.onclick = close));
  el.addEventListener('pointerdown', (e) => { if (e.target === el) close(); }); document.addEventListener('keydown', onEsc);
  bindSwipeClose(el.querySelector('.wn-box')!, close, el.querySelector('.wn-box'));
  document.body.appendChild(el);
}

MW.toggleFeatureAlpha = function toggleFeatureAlpha(f: FeatureView) {
  f.alpha = f.alpha != null && f.alpha < 0.95 ? 1 : 0.4;
  MW.renderAll();
}

MW.openTreeMenu = function openTreeMenu(x: number, y: number, target: TreeTarget, id: number | null) {
  const f = target === 'feature' || target === 'measured' || target === 'nominal' ? MW.state.features.find((g) => g.id === id) : undefined;
  const items: ([string, (() => void) | null] | null)[] = [];
  for (const act of treeMenuIds(target)) {
    if (act === 'center') items.push([`⌖ ${tt('Center')}`, () => {
      if (target === 'cad-face' && id != null) { const face = cad.faces.find((q) => q.id === id); if (face) MW.viewer.focus(face.center, Math.max(20, Math.sqrt(face.area))); return; }
      if (target === 'reference') { const c = cadCenter(); if (c) MW.viewer.focus(c, Math.max(MW.state.data?.diag ?? 80, 40) / 4); return; }
      MW.centerOn(target === 'data' || target === 'wcs' ? null : (f?.id ?? null));
    }]);
    else if (act === 'properties') items.push([`ⓘ ${tt('Properties…')}`, () => {
      if (f) { if (target === 'feature') MW.openFeatureProps(f); else MW.showProperties(f); return; }
      if (target === 'data') { MW.selectModel(); setPaneOpen('dialog', true); MW.togglePanel('dialog', true); return; }
      if (target === 'reference' || target === 'cad-face') { setPaneOpen('dialog', true); MW.togglePanel('dialog', true); MW.renderDialog(); return; }
      if (target === 'curve') { MW.state.curveSel = id; setPaneOpen('dialog', true); MW.togglePanel('dialog', true); MW.renderAll(); return; }
      if (target === 'report') { MW.state.openReport = id; MW.renderReport(); return; }
      if (target === 'csys' || target === 'wcs') { MW.state.csSel = id; setPaneOpen('dialog', true); MW.togglePanel('dialog', true); MW.renderAll(); }
    }]);
    else if (act === 'opacity') items.push([`◌ ${tt('Transparency')}`, () => {
      if (f) { MW.toggleFeatureAlpha(f); return; }
      if (target === 'data') MW.setViewTrans(!MW.viewTrans.on);
      else MW.setCadTrans(!MW.cadTrans.on);
    }]);
    else if (act === 'delete') items.push([`✕ ${tt('Delete')}`, () => {
      if (f) { MW.state.sel = [f.id]; MW.state.selControl = null; MW.deleteSelected(); return; }
      if (target === 'data') MW.deleteDataObject();
      else if (target === 'reference') { cadClear(); MW.renderAll(); }
      else if (target === 'cad-face' && id != null) { cadDropFace(id); MW.renderAll(); }
      else if (target === 'curve' && id != null) MW.curveDelete(id);
      else if (target === 'report' && id != null) { MW.state.reports = MW.state.reports.filter((r) => r.id !== id); if (MW.state.openReport === id) MW.state.openReport = null; MW.renderAll(); }
      else if (target === 'csys' && id != null) MW.csDelete(id);
    }]);
  }
  if ((target === 'nominal' || target === 'feature') && f?.soll?.fit) items.push([`⤓ ${tt('Extract measured')}`, () => { void MW.extractActualFromNominal(f); }]);
  if (target === 'feature' && f) {
    items.splice(3, 0, [`🎨 ${tt('Color …')}`, () => { setPaneOpen('dialog', true); MW.togglePanel('dialog', true); setTimeout(() => MW.$<HTMLInputElement>('#d-color')?.click(), 30); }]);
    if (f.measured) items.push([`ⓘ ${tt('Measured – read-only info …')}`, () => MW.showProperties(f)]);
    if (f.indices?.length && f.type !== 'Abstand') { const on = MW.state.usedPts.has(f.id); items.push([`⁘ ${on ? tt('Hide used points') : tt('Show used points')}`, () => { if (on) MW.state.usedPts.delete(f.id); else MW.state.usedPts.add(f.id); MW.renderAll(); }]);
      if (MW.auxDisplayIndices(f)?.length || f.aux) { const onA = MW.state.usedAux.has(f.id); items.push([`▱ ${onA ? tt('Hide aux-plane points') : tt('Show aux-plane points')}`, () => { if (onA) MW.state.usedAux.delete(f.id); else MW.state.usedAux.add(f.id); MW.renderAll(); }]); } }
    for (const it of MW.analyzeItems(f)) items.push(it as [string, () => void]);
    if (!f.cons && REEX_TYPES.includes(f.type) && f.measured) items.push([`🔁 ${tt('Re-extract …')}`, () => { setPaneOpen('dialog', true); MW.togglePanel('dialog', true); MW.renderDialog(); setTimeout(() => { const el = document.querySelector<HTMLDetailsElement>('details.reex'); if (el) { el.open = true; el.scrollIntoView({ block: 'nearest' }); } }, 50); }]);
    items.push([MW.state.hidden.has(f.id) ? `👁 ${tt('Show geometry')}` : `👁 ${tt('Hide geometry')}`, () => { MW.state.hidden.has(f.id) ? MW.state.hidden.delete(f.id) : MW.state.hidden.add(f.id); MW.renderAll(); }]);
    items.push([MW.state.hiddenLabels.has(f.id) ? `🏷 ${tt('Show annotation')}` : `🏷 ${tt('Hide annotation')}`, () => { MW.state.hiddenLabels.has(f.id) ? MW.state.hiddenLabels.delete(f.id) : MW.state.hiddenLabels.add(f.id); MW.renderAll(); }]);
    if (datumKind(f.type)) {
      items.push(null);
      items.push([f.datum ? tt('Rename datum {0} …', f.datum) : tt('Assign datum …'), () => { MW.togglePanel('dialog', true); setTimeout(() => (MW.$('#dt-letter') as HTMLSelectElement)?.focus(), 50); }]);
      if (!f.datum) items.push([tt('Set as datum {0}', MW.nextFreeLetter()), () => MW.setDatum(f, MW.nextFreeLetter())]);
      else items.push([tt('Remove datum {0}', f.datum), () => MW.setDatum(f, null)]);
    }
    items.push([tt('Controls (catalog)'), () => { MW.state.ctab = 'katalog'; setPaneOpen('table', true); MW.togglePanel('table', true); MW.renderTable(); }]);
  }
  if (target === 'data' && MW.state.data) items.push([`◐ ${tt('Deviation to original')}`, () => MW.analyze('mesh')]);
  MW.showMenu(x, y, items);
}

MW.openContext = function openContext(x: number, y: number, fid: number | null) {
  const f = MW.state.features.find((g) => g.id === fid);
  if (f) { MW.state.sel = [f.id]; MW.state.selModel = false; MW.state.addFeat = f.id; MW.renderAll(); MW.openTreeMenu(x, y, 'feature', fid); return; }
  if (MW.state.data) { MW.selectModel(); MW.openTreeMenu(x, y, 'data', null); return; }
  MW.openTreeMenu(x, y, 'data', null);
}

MW.attachContext = function attachContext(el: HTMLElement, fid: number | null) {
  el.oncontextmenu = (e) => { e.preventDefault(); MW.openContext(e.clientX, e.clientY, fid); };
  let t = 0, x0 = 0, y0 = 0;
  el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; x0 = e.clientX; y0 = e.clientY; t = window.setTimeout(() => { t = 0; MW.openContext(x0, y0, fid); }, 550); });
  el.addEventListener('pointermove', (e) => { if (t && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) { clearTimeout(t); t = 0; } });
  el.addEventListener('pointerup', () => { if (t) clearTimeout(t); t = 0; });
}
