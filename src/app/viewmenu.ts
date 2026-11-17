// UI module: viewmenu
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.
import { registerPickTool, installPickMode, pickModeActive } from '../ui/pickmode';
import { cadSetClip } from '../cadui';
import { sectionPlanes, type InteriorState } from '../core/section';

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


// ------------------------------------------------------------------ Ansichts-Menü (Zahnrad über dem Navigationswürfel) + Menüband „Ansicht"

MW.toggleWire = function toggleWire() { const on = !MW.viewer.wire; MW.viewer.setWireframe(on); MW.syncViewToggles(); }

MW.toggleCurves = function toggleCurves() { MW.showCurves = !MW.showCurves; setCadEdges(MW.showCurves); MW.renderScene(); MW.syncViewToggles(); }

MW.syncViewToggles = function syncViewToggles() {
  for (const el of document.querySelectorAll('[data-vt="wire"]')) el.classList.toggle('on', !!MW.viewer.wire);
  for (const el of document.querySelectorAll('[data-vt="curves"]')) el.classList.toggle('on', MW.showCurves && cadEdgesOn);
  MW.$('#btn-toggle-wire').classList.toggle('on', !!MW.viewer.wire);
  for (const el of document.querySelectorAll('[data-vt="prims"]')) el.classList.toggle('on', MW.state.showPrims);
  for (const el of document.querySelectorAll('[data-vt="labels"]')) el.classList.toggle('on', MW.state.showLabels);
  for (const el of document.querySelectorAll('[data-vt="apts"]')) el.classList.toggle('on', MW.state.annot.pts);
  for (const el of document.querySelectorAll('[data-vt="astd"]')) el.classList.toggle('on', MW.state.annot.std);
  for (const el of document.querySelectorAll('[data-vt="aspread"]')) el.classList.toggle('on', MW.state.annot.layout === 'spread');
  for (const el of document.querySelectorAll('[data-vt="agrid"]')) el.classList.toggle('on', MW.state.annot.layout === 'grid');
}

/** View ▸ Annotations: annotation content toggles (same preference as Options ▸ Annotation, persistent) */
MW.setAnnot = function setAnnot(k: 'pts' | 'std', on: boolean) { MW.state.annot[k] = on; MW.saveViewPrefs(); MW.syncViewToggles(); MW.renderAll();
  const o = document.getElementById(k === 'pts' ? 'od-pts' : 'od-std') as HTMLInputElement | null; if (o) o.checked = on; }

MW.setAnnotLayout = function setAnnotLayout(mode: 'auto' | 'spread' | 'grid') {
  MW.state.annot.layout = MW.state.annot.layout === mode ? 'auto' : mode;
  MW.viewer.labels.setLayout(MW.state.annot.layout);
  MW.saveViewPrefs(); MW.syncViewToggles();
  MW.status(MW.state.annot.layout === 'spread' ? tt('Annotations spread so more of them fit. A label you dragged stays where you put it.')
    : MW.state.annot.layout === 'grid' ? tt('Annotations snap to a screen grid. A label you dragged stays fixed.')
    : tt('Annotations use automatic placement again. Dragged labels stay pinned.'));
}

/** 0.33: the ⚙ menu is always fully visible – opens upward when there is room, otherwise beside the button, shifted
 *  into the view and scrollable as the last resort (controls/annotations/dialog push the button up). */
MW.placeGear = function placeGear() {
  const g = document.getElementById('view-gear'), m = g?.querySelector<HTMLElement>('.vg-menu'); if (!g || !m) return;
  m.style.cssText = ''; g.classList.remove('vg-side');
  {
    const V = MW.viewer.el.getBoundingClientRect(), B = g.querySelector('.vg-btn')!.getBoundingClientRect(), h = m.scrollHeight, pad = 6;
    if (!h) return; if (B.top - V.top - pad >= h + 4) return; // fits above the button
    const maxH = V.height - 2 * pad, hh = Math.min(h, maxH);
    const top = Math.max(V.top + pad, Math.min(B.bottom - hh, V.bottom - pad - hh));
    g.classList.add('vg-side');
    m.style.cssText = `position:fixed;left:${B.right + 2}px;top:${top}px;max-height:${maxH}px;overflow:auto;`;
  }
}

/** Unten rechts nur die Einheit; Abmessungen der Bounding-Box beim Überfahren (Tippen auf Telefonen). */
MW.showBBoxInfo = function showBBoxInfo(b: { min: number[]; max: number[] } | null) {
  const el = MW.$('#bbox-info'); if (!b) { el.classList.add('hidden'); return; }
  const d = [0, 1, 2].map((k) => b.max[k] - b.min[k]); el.classList.remove('hidden');
  el.innerHTML = `<b>mm</b><span class="bb-d"> · ${d.map((x) => x.toFixed(1)).join(' × ')}</span>`; el.title = tt('Unit mm · overall bounding box X × Y × Z: {0}', d.map((x) => x.toFixed(2)).join(' × '));
}

/** Optionen: Farbmodus (einheitlich / fortlaufende Palette), Annotation-Inhalt. */
MW.openOptions = function openOptions() {
  document.getElementById('opts-dlg')?.remove();
  const el = document.createElement('div'); el.id = 'opts-dlg';
  el.innerHTML = `<div class="od-box"><h3>${tt('Options')}</h3>
    <h4>${tt('Feature colors')}</h4>
    <div class="row"><label><input type="radio" name="od-cm" value="sequential" ${MW.state.colorMode === 'sequential' ? 'checked' : ''}> ${tt('Sequential (palette, one color per feature)')}</label></div>
    <div class="row"><label><input type="radio" name="od-cm" value="uniform" ${MW.state.colorMode === 'uniform' ? 'checked' : ''}> ${tt('Uniform')}</label> <input type="color" id="od-uc" value="${MW.hex(MW.state.uniformColor)}"></div>
    <p class="note">${tt('Colors picked per feature (Properties) always take precedence.')}</p>
    <h4>${tt('Annotation')}</h4>
    <div class="row"><label><input type="checkbox" id="od-pts" ${MW.state.annot.pts ? 'checked' : ''}> ${tt('Show point count')}</label></div>
    <div class="row"><label><input type="checkbox" id="od-std" ${MW.state.annot.std ? 'checked' : ''}> ${tt('Show standard deviation σ')}</label></div>
    <h4>${tt('Feature Builder')}</h4>
    <div class="row" title="${tt('The dialog Feature Builder is the default on desktop and on a phone. Previous layout restores the bottom panel. The choice is remembered.')}"><label><input type="checkbox" id="od-fb" ${featureBuilderLayout(localStorage.getItem('mw3d-fb-layout')) === 'classic' ? 'checked' : ''}> ${tt('Previous Feature Builder layout')}</label></div>
    <h4>${tt('Display')}</h4>
    <div class="row" title="${tt('Decimal places of all displayed values: annotations, panels, tree properties, report and CSV (lengths in mm, deviations and angles). Internal precision and input fields are not rounded; unit direction vectors keep at least 5 places. Also View ▸ Decimals.')}"><label>${tt('Decimal places')}</label> <span class="od-dec"><button class="btn" type="button" data-dec="-1" title="${tt('One decimal place less')}">−</button><input id="od-dec" type="number" min="${DEC_MIN}" max="${DEC_MAX}" step="1" value="${getDec()}" inputmode="numeric"><button class="btn" type="button" data-dec="1" title="${tt('One decimal place more')}">+</button></span> <span class="note">(${tt('default')} 2)</span></div>
    <div class="row" title="${tt('How transparent the data object is (5–95 %). Separate from the CAD model.')}"><label>${tt('Data object [%]')}</label> <input type="number" id="od-trans" min="5" max="95" step="5" value="${MW.viewTrans.amt}" style="width:5em"> <label><input type="checkbox" id="od-trans-on" ${MW.viewTrans.on ? 'checked' : ''}> ${tt('Data object transparent')}</label></div>
    <div class="row" title="${tt('How transparent the CAD model is (5–95 %). Default is opaque. Separate from the data object.')}"><label>${tt('CAD model [%]')}</label> <input type="number" id="od-cad-trans" min="5" max="95" step="5" value="${MW.cadTrans.amt}" style="width:5em"> <label><input type="checkbox" id="od-cad-on" ${MW.cadTrans.on ? 'checked' : ''}> ${tt('CAD transparent')}</label></div>
    ${MW.interiorHtml()}
    <h4>${tt('Extraction')}</h4>
    <div class="row" title="${tt('Default search distance for extraction and re-extraction: points within ± this distance of the fitted geometry are collected. Applies to new extractions; per feature it can still be changed in the extraction parameters.')}"><label>${tt('Search distance [mm]')}</label> <input type="number" id="od-sdist" min="0.01" max="20" step="0.1" value="${REEX_DEFAULT.maxDist}" style="width:5em"></div>
    <h4>${tt('Tolerances')}</h4>
    <div class="row" title="${tt('On: new controls get their tolerance from the project general tolerance (ISO 2768-1/-2) or an ISO 286 fit code (e.g. H7); the source is shown and reported. Off (default): tolerances are entered by hand as before 0.24. Values already in a project are kept either way.')}"><label><input type="checkbox" id="od-tol" ${MW.prefs.tolTables ? 'checked' : ''}> ${tt('Use general tolerance tables (ISO 2768 / ISO 286)')}</label></div>
    <div class="row"><button class="btn primary" data-ok>${tt('Close')}</button></div></div>`;
  const apply = () => { MW.applyColorMode(); MW.renderAll(); MW.saveViewPrefs(); };
  el.querySelectorAll<HTMLInputElement>('input[name=od-cm]').forEach((r) => (r.onchange = () => { MW.state.colorMode = r.value as any; apply(); }));
  el.querySelector<HTMLInputElement>('#od-uc')!.oninput = (e) => { MW.state.uniformColor = parseInt((e.target as HTMLInputElement).value.slice(1), 16); apply(); };
  el.querySelector<HTMLInputElement>('#od-pts')!.onchange = (e) => { MW.state.annot.pts = (e.target as HTMLInputElement).checked; apply(); MW.syncViewToggles(); };
  el.querySelector<HTMLInputElement>('#od-std')!.onchange = (e) => { MW.state.annot.std = (e.target as HTMLInputElement).checked; apply(); MW.syncViewToggles(); };
  el.querySelectorAll<HTMLButtonElement>('[data-dec]').forEach((b) => (b.onclick = () => MW.setDecimals(getDec() + Number(b.dataset.dec))));
  el.querySelector<HTMLInputElement>('#od-dec')!.onchange = (e) => { const v = parseInt((e.target as HTMLInputElement).value, 10); MW.setDecimals(isFinite(v) ? v : 2); };
  el.querySelector<HTMLInputElement>('#od-trans')!.onchange = (e) => { const v = Number((e.target as HTMLInputElement).value); if (isFinite(v)) MW.setViewTrans(MW.viewTrans.on, v); };
  el.querySelector<HTMLInputElement>('#od-trans-on')!.onchange = (e) => MW.setViewTrans((e.target as HTMLInputElement).checked);
  el.querySelector<HTMLInputElement>('#od-cad-trans')!.onchange = (e) => { const v = Number((e.target as HTMLInputElement).value); if (isFinite(v)) MW.setCadTrans(MW.cadTrans.on, v); };
  el.querySelector<HTMLInputElement>('#od-cad-on')!.onchange = (e) => MW.setCadTrans((e.target as HTMLInputElement).checked);
  MW.bindInterior(el);
  el.querySelector<HTMLInputElement>('#od-sdist')!.onchange = (e) => { const v = Number((e.target as HTMLInputElement).value); if (isFinite(v) && v > 0) { setSearchDistDefault(Math.min(20, Math.max(0.01, v))); MW.saveViewPrefs(); } };
  el.querySelector<HTMLInputElement>('#od-fb')!.onchange = (e) => { try { localStorage.setItem('mw3d-fb-layout', (e.target as HTMLInputElement).checked ? 'classic' : 'compact'); } catch { /* */ } MW.renderAll(); };
  el.querySelector<HTMLInputElement>('#od-tol')!.onchange = (e) => { MW.prefs.tolTables = (e.target as HTMLInputElement).checked; MW.saveViewPrefs(); MW.syncPrefsUI(); MW.renderAll(); };
  el.querySelector<HTMLButtonElement>('[data-ok]')!.onclick = () => el.remove();
  el.addEventListener('pointerdown', (e) => { if (e.target === el) el.remove(); });
  document.body.appendChild(el);
}

/** Farbmodus anwenden: einheitlich bzw. Palette in Erzeugungsreihenfolge; individuell gewählte Farben bleiben. */
MW.applyColorMode = function applyColorMode() {
  MW.state.features.forEach((f, i) => { if (!f.colorSet) f.color = MW.state.colorMode === 'uniform' ? MW.state.uniformColor : MW.PALETTE[i % MW.PALETTE.length]; });
}

MW.saveViewPrefs = function saveViewPrefs() { try { localStorage.setItem(MW.PREF_KEY, JSON.stringify({ colorMode: MW.state.colorMode, uniformColor: MW.state.uniformColor, annot: MW.state.annot, tolTables: MW.prefs.tolTables, dec: getDec(), dataTrans: MW.viewTrans.on, transAmt: MW.viewTrans.amt, cadTrans: MW.cadTrans.on, cadAmt: MW.cadTrans.amt, searchDist: REEX_DEFAULT.maxDist })); } catch { /* */ } }

/** Options ▸ Decimal places / View ▸ Decimals: display only (fmt), internal values untouched */
MW.setDecimals = function setDecimals(n: number) { setDec(n); MW.saveViewPrefs(); MW.syncPrefsUI(); MW.renderAll(); if (MW.state.openReport != null) MW.renderReport(); }

MW.syncPrefsUI = function syncPrefsUI() {
  document.body.classList.toggle('tol-tables', MW.prefs.tolTables);
  document.querySelectorAll('[data-vt="apts"]').forEach((e) => e.classList.toggle('on', MW.state.annot.pts)); document.querySelectorAll('[data-vt="astd"]').forEach((e) => e.classList.toggle('on', MW.state.annot.std));
  const v = document.getElementById('dec-val'); if (v) v.textContent = String(getDec());
  const m = document.getElementById('dec-minus') as HTMLButtonElement | null, p = document.getElementById('dec-plus') as HTMLButtonElement | null;
  if (m) m.disabled = getDec() <= DEC_MIN; if (p) p.disabled = getDec() >= DEC_MAX;
  const o = document.getElementById('od-dec') as HTMLInputElement | null; if (o) o.value = String(getDec());
}

// ------------------------------------------------------------------ Innenansicht (display only; not part of a measurement)
/** Section plane and section box stay in code. The controls are hidden until the feature is reworked. */
export const SECTION_UI = false;
MW.interior = { backHide: false, mode: 'off', axis: 'Z', flip: false, t: 0.5, viewDir: null, box: [0, 0, 0, 1, 1, 1] };

function lookDir(): [number, number, number] {
  MW.viewer.camera.updateMatrixWorld();
  const e = MW.viewer.camera.matrixWorld.elements;
  const x = -e[8], y = -e[9], z = -e[10], l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

MW.interiorHtml = function interiorHtml() {
  const names = ['−X', '+X', '−Y', '+Y', '−Z', '+Z'];
  const box = names.map((name, i) => `<label>${name} <input data-b="${i}" type="range" min="0" max="1000" step="1" value="${i < 3 ? 0 : 1000}"></label>`).join('');
  const section = SECTION_UI ? `<div class="vg-axes">
      <button type="button" data-mode="off">${tt('Section off')}</button>
      <button type="button" data-mode="plane">${tt('Section plane')}</button>
      <button type="button" data-mode="box">${tt('Section box')}</button>
    </div>
    <div data-plane>
      <div class="vg-axes">
        <button type="button" data-axis="X">X</button><button type="button" data-axis="Y">Y</button><button type="button" data-axis="Z">Z</button>
        <button type="button" data-axis="view" title="${tt('Section along the current view direction. The direction stays put while you orbit, so you can look at the cut.')}">${tt('View')}</button>
      </div>
      <label class="vg-amt">${tt('Position')} <input data-t type="range" min="0" max="1000" step="1" value="500"></label>
      <button type="button" data-flip>${tt('Flip side')}</button>
    </div>
    <div data-box>${box}</div>
    <button type="button" data-reset title="${tt('Turn the section off and put the plane and the box back to the full model. Back-face hiding is left as it is.')}">${tt('Reset')}</button>
    <p class="note">${tt('The section cuts the scan and the CAD model. It is this view only and is not saved into the measurement.')}</p>` : '';
  return `<div class="vg-sec" data-interior>
    <label class="vg-amt" title="${tt('Hide triangles whose back side faces the camera, on the scan only. A room scanned from the inside can be seen from outside. Off by default. Not stored in the measurement.')}"><input type="checkbox" data-back> ${tt('Hide back faces')}</label>
    ${section}
  </div>`;
};

MW.bindInterior = function bindInterior(root: ParentNode) {
  root.querySelectorAll<HTMLInputElement>('[data-back]').forEach((el) => { el.onchange = () => MW.setBackHide(el.checked); });
  root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((el) => { el.onclick = (e) => { e.stopPropagation(); MW.setSection({ mode: el.dataset.mode as InteriorState['mode'] }); }; });
  root.querySelectorAll<HTMLButtonElement>('[data-axis]').forEach((el) => { el.onclick = (e) => { e.stopPropagation(); const axis = el.dataset.axis as InteriorState['axis']; MW.setSection(axis === 'view' ? { axis, viewDir: lookDir() } : { axis }); }; });
  root.querySelectorAll<HTMLInputElement>('[data-t]').forEach((el) => { el.oninput = (e) => { e.stopPropagation(); MW.setSection({ t: Number(el.value) / 1000 }); }; });
  root.querySelectorAll<HTMLButtonElement>('[data-flip]').forEach((el) => { el.onclick = (e) => { e.stopPropagation(); MW.setSection({ flip: !MW.interior.flip }); }; });
  root.querySelectorAll<HTMLInputElement>('[data-b]').forEach((el) => { el.oninput = (e) => { e.stopPropagation(); const box = MW.interior.box.slice() as InteriorState['box']; box[Number(el.dataset.b)] = Number(el.value) / 1000; for (let a = 0; a < 3; a++) if (box[a] > box[a + 3]) box[a + 3] = box[a]; MW.setSection({ box }); }; });
  root.querySelectorAll<HTMLButtonElement>('[data-reset]').forEach((el) => { el.onclick = (e) => { e.stopPropagation(); MW.resetSection(); }; });
  MW.syncInteriorUi();
};

MW.syncInteriorUi = function syncInteriorUi() {
  const s = MW.interior;
  document.querySelectorAll<HTMLElement>('[data-interior]').forEach((root) => {
    root.querySelectorAll<HTMLInputElement>('[data-back]').forEach((el) => { if (el !== document.activeElement) el.checked = s.backHide; });
    root.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((el) => el.classList.toggle('on', el.dataset.mode === s.mode));
    root.querySelectorAll<HTMLButtonElement>('[data-axis]').forEach((el) => el.classList.toggle('on', el.dataset.axis === s.axis));
    root.querySelectorAll<HTMLButtonElement>('[data-flip]').forEach((el) => el.classList.toggle('on', s.flip));
    const plane = root.querySelector<HTMLElement>('[data-plane]'); if (plane) plane.classList.toggle('hidden', s.mode !== 'plane');
    const box = root.querySelector<HTMLElement>('[data-box]'); if (box) box.classList.toggle('hidden', s.mode !== 'box');
    root.querySelectorAll<HTMLInputElement>('[data-t]').forEach((el) => { if (el !== document.activeElement) el.value = String(Math.round(s.t * 1000)); });
    root.querySelectorAll<HTMLInputElement>('[data-b]').forEach((el) => { if (el !== document.activeElement) el.value = String(Math.round(s.box[Number(el.dataset.b)] * 1000)); });
  });
};

MW.setBackHide = function setBackHide(on: boolean) {
  MW.interior.backHide = on;
  MW.viewer.setBackHide(on);
  MW.syncInteriorUi();
};

MW.setSection = function setSection(patch: Partial<InteriorState>) {
  Object.assign(MW.interior, patch);
  if (MW.interior.mode === 'plane' && MW.interior.axis === 'view' && !MW.interior.viewDir) MW.interior.viewDir = lookDir();
  MW.applyInterior();
};

MW.resetSection = function resetSection() {
  MW.interior.mode = 'off';
  MW.interior.axis = 'Z';
  MW.interior.flip = false;
  MW.interior.t = 0.5;
  MW.interior.viewDir = null;
  MW.interior.box = [0, 0, 0, 1, 1, 1];
  MW.applyInterior();
};

MW.applyInterior = function applyInterior() {
  const v = MW.viewer;
  v.setBackHide(MW.interior.backHide);
  const b = v.modelBounds();
  v.setClip(b ? sectionPlanes(MW.interior, b) : []);
  cadSetClip(v.clipList);
  MW.syncInteriorUi();
};
