import { esc } from '../core/html';
// UI module: polyeditui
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



MW.peReset = function peReset() { MW.pe.undo = []; MW.pe.edits = []; MW.pe.dev = null; MW.pe.devStats = null; MW.pe.cmp = false; MW.pe.origTris = 0; MW.pe.live = ''; }

MW.curMesh = function curMesh() { const m = MW.meshArrays(); return { positions: m.positions.slice(), indices: m.indices.slice() }; }

MW.peExit = function peExit() { if (MW.pe.running) MW.polyEngine.cancel(); MW.pe.tool = null; MW.peClearSel(); MW.curveDraft = []; MW.viewer.showCursor(null, 1); if (MW.isPhone()) MW.togglePanel('dialog', false); MW.renderAll(); }


MW.renderPolyRibbon = function renderPolyRibbon() {
  document.querySelectorAll<HTMLButtonElement>('[data-pe]').forEach((b) => b.classList.toggle('on', MW.pe.tool === b.dataset.pe));
  MW.$('#btn-curve-draw').classList.toggle('on', MW.pe.tool === 'curve'); MW.$('#btn-curve-layout').classList.toggle('on', MW.state.showLayout);
  MW.$('#btn-pe-cmp').classList.toggle('on', MW.pe.cmp);
  document.querySelectorAll<HTMLButtonElement>('#q-undo, #q-undo-p').forEach((b) => (b.disabled = !MW.pe.undo.length));
  (MW.$('#btn-pe-reset') as HTMLButtonElement).disabled = !MW.pe.undo.length;
  const i = MW.$('#pe-info'); if (i) i.textContent = MW.pe.edits.length ? `${MW.pe.edits.length} ${tt('edit(s)')} · ${MW.state.data?.triCount.toLocaleString('en-US')} ${tt('triangles')}` : tt('Original');
}


/** Toleranz: Zahlenfeld und Schieberegler (logarithmisch 0,001…1 mm), gegenseitig synchronisiert. */
MW.tolRow = function tolRow(id: string, label: string, val: number) {
  return `<div class="row pe-tol"><label>${esc(label)}</label><input type="number" id="${id}-n" value="${val}" min="${MW.TOL_MIN}" max="${MW.TOL_MAX}" step="0.001" inputmode="decimal"><span class="unit">mm</span></div>
    <div class="row pe-tol"><input type="range" id="${id}-r" min="0" max="1000" step="1" value="${MW.tolToRange(val)}" aria-label="${esc(label)}"></div>`;
}

MW.bindTol = function bindTol(d: HTMLElement, id: string, set: (v: number) => void) {
  const n = d.querySelector<HTMLInputElement>(`#${id}-n`)!, r = d.querySelector<HTMLInputElement>(`#${id}-r`)!;
  n.addEventListener('input', () => { const v = Number(n.value.replace(',', '.')); if (isFinite(v) && v > 0) { r.value = String(MW.tolToRange(v)); set(Math.min(MW.TOL_MAX, Math.max(MW.TOL_MIN, v))); } });
  r.addEventListener('input', () => { const v = MW.rangeToTol(+r.value); n.value = String(v); set(v); });
}


MW.renderPolyDialog = function renderPolyDialog(d: HTMLElement) {
  const t = MW.pe.tool!, tris = MW.state.data?.triCount ?? 0;
  const run = MW.pe.running ? `<button class="btn" id="pe-cancel">✕ ${tt('Abort')}</button>` : `<button class="btn primary" id="pe-run">▶ ${tt('Apply')}</button>`;
  let body = '';
  if (t === 'reduce') body = `<p class="note">${tt('Quadric edge collapse, curvature adaptive: removes triangles as long as the reduced mesh deviates at most by the tolerance from the original (both ways) and normals barely tilt – like the chord height when polygonising a circle. Flat areas are reduced strongly, radii and edges hardly.')}</p>
    ${MW.tolRow('pe-tol', tt('Max. deviation'), MW.pe.tol)}
    <div class="row"><label title="${tt('Curvature adaptive: new triangles may deviate at most this much from the original normals')}">${tt('Max. normal dev.')}</label><input type="number" id="pe-nd" value="${MW.pe.normalDeg}" min="1" max="45" step="1"><span class="unit">°</span></div>
    <div class="row"><label title="${tt('Edges with a larger dihedral angle are kept as edges (corners fixed)')}">${tt('Edge angle')}</label><input type="number" id="pe-fd" value="${MW.pe.featureDeg}" min="5" max="90" step="1"><span class="unit">°</span></div>
    <div class="row"><label title="${tt('Limits the triangle size (0 = none)')}">${tt('Max. edge length')}</label><input type="number" id="pe-me" value="${MW.pe.maxEdge}" min="0" step="0.5"><span class="unit">mm</span></div>
    <div class="row"><label title="${tt('No triangles sharper than this angle (0 = none; useful up to ~15°)')}">${tt('Min. angle')}</label><input type="number" id="pe-ma" value="${MW.pe.minAngle}" min="0" max="30" step="1"><span class="unit">°</span></div>
    <div class="row">${run}</div>`;
  else if (t === 'subdiv') body = `<p class="note">${tt('Splits every triangle into four (Loop). New points are smoothed but moved at most by the tolerance from the original surface.')}</p>
    ${MW.tolRow('pe-tol', tt('Max. deviation'), MW.pe.tol)}
    <div class="row"><label>${tt('Levels')}</label><select id="pe-lv">${[1, 2].map((x) => `<option ${x === MW.pe.levels ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
    <div class="row"><label title="${tt('Limits the triangle size (0 = none)')}">${tt('Max. edge length')}</label><input type="number" id="pe-me" value="${MW.pe.maxEdge}" min="0" step="0.5"><span class="unit">mm</span></div>
    <div class="row"><span class="note">${tt('Result')}: ≈ ${(tris * 4 ** MW.pe.levels).toLocaleString('en-US')} ${tt('triangles')}${tris * 4 ** MW.pe.levels > 3e6 ? tt(' – over 3 M, will be limited') : ''}</span></div><div class="row">${run}</div>`;
  else if (t === 'smooth') body = `<p class="note">${tt('Taubin smoothing (does not shrink). Noise is reduced; every point moves at most by the tolerance (0 = unlimited). Boundaries stay fixed.')}</p>
    <div class="row"><label>${tt('Strength λ')}</label><input type="number" id="pe-lam" value="${MW.pe.lambda}" min="0.05" max="0.9" step="0.05"></div>
    <div class="row"><label>${tt('Iterations')}</label><input type="number" id="pe-it" value="${MW.pe.iters}" min="1" max="100" step="1"></div>
    ${MW.tolRow('pe-stol', tt('Max. displacement'), MW.pe.smoothTol)}<div class="row">${run}</div>`;
  else body = `<p class="note">${tt('Mark a defect (scatter, weld spatter, dent) with the brush (Shift = erase), then <b>Remove &amp; fill</b>. The clean surface is fitted from the surrounding ring (plane, cylinder, sphere; two faces with a sharp edge or fillet; otherwise a quadric), the hole is triangulated with the same density and placed on that surface.')}</p>
    <div class="row"><b>${MW.peCount}</b>&nbsp;${tt('points marked')}</div>
    <div class="row"><button class="btn primary" id="pe-go" ${MW.peCount ? '' : 'disabled'}>✔ ${tt('Remove &amp; fill')}</button><button class="btn" id="pe-clear" ${MW.peCount ? '' : 'disabled'}>${tt('Clear selection')}</button></div>
    <div class="row"><label>${tt('Brush radius')}</label><input type="number" id="pe-rad-n" value="${MW.pe.radius}" min="0.1" step="0.1" inputmode="decimal"><span class="unit">mm</span></div>
    <div class="row pe-tol"><input type="range" id="pe-rad-r" min="0.2" max="${Math.max(1, +((MW.state.data?.diag ?? 100) / 8).toFixed(1))}" step="0.1" value="${MW.pe.radius}" aria-label="Brush radius"></div>`;
  d.innerHTML = `<h3>${MW.PE_NAME[t]}</h3>${body}
    <div class="pe-live" id="pe-live">${MW.pe.live || `${tt('Current')}: <b>${tris.toLocaleString('en-US')}</b> ${tt('triangles')}`}</div>
    <h4>${tt('Comparison')}</h4>
    <div class="row"><button class="btn ${MW.pe.cmp ? 'on' : ''}" id="pe-cmp">◐ ${MW.pe.cmp ? tt('Color comparison to original: on') : tt('Color comparison to original: off')}</button></div>
    ${MW.pe.cmp && MW.pe.devStats ? `<div class="row"><span class="note">${tt('Deviation to original')}: +${MW.pe.devStats.maxPos.toFixed(4)} / ${MW.pe.devStats.maxNeg.toFixed(4)} mm</span></div>
      <div class="row"><label>${tt('Color scale ±')}</label><input type="number" id="pe-scale" value="${MW.pe.scale || ''}" placeholder="auto ${MW.peScale().toFixed(3)}" min="0" step="0.001" inputmode="decimal"><span class="unit">mm</span></div>` : ''}
    <div class="row"><button class="btn" id="pe-undo" ${MW.pe.undo.length ? '' : 'disabled'}>↶ ${tt('Undo')}</button><button class="btn" id="pe-reset" ${MW.pe.undo.length ? '' : 'disabled'}>⟲ ${tt('Original')}</button><button class="btn" id="pe-exit">${tt('Close')}</button></div>
    ${MW.pe.edits.length ? `<p class="note">${tt('History')}: ${MW.pe.edits.join(' → ')}</p>` : ''}
    <p class="note">${tt('Features are kept; their points are transferred to the edited mesh. Refit actual values in the properties if needed.')}</p>`;
  if (t === 'reduce' || t === 'subdiv') MW.bindTol(d, 'pe-tol', (v) => (MW.pe.tol = v));
  if (t === 'smooth') {
    MW.bindTol(d, 'pe-stol', (v) => (MW.pe.smoothTol = v));
    d.querySelector<HTMLInputElement>('#pe-lam')!.onchange = (e) => { const v = +(e.target as HTMLInputElement).value; if (v > 0 && v < 1) MW.pe.lambda = v; };
    d.querySelector<HTMLInputElement>('#pe-it')!.onchange = (e) => { const v = Math.round(+(e.target as HTMLInputElement).value); if (v >= 1) MW.pe.iters = Math.min(100, v); };
  }
  if (t === 'erase') {
    const n = d.querySelector<HTMLInputElement>('#pe-rad-n')!, r = d.querySelector<HTMLInputElement>('#pe-rad-r')!;
    n.addEventListener('input', () => { const v = Number(n.value.replace(',', '.')); if (v > 0) { MW.pe.radius = v; r.value = String(v); } });
    r.addEventListener('input', () => { MW.pe.radius = +r.value; n.value = r.value; });
  }
  d.querySelector<HTMLSelectElement>('#pe-lv')?.addEventListener('change', (e) => { MW.pe.levels = +(e.target as HTMLSelectElement).value; MW.renderDialog(); });
  d.querySelector<HTMLInputElement>('#pe-scale')?.addEventListener('change', (e) => { const v = Number((e.target as HTMLInputElement).value.replace(',', '.')); MW.pe.scale = isFinite(v) && v > 0 ? v : 0; MW.renderScene(); });
  d.querySelector<HTMLInputElement>('#pe-me')?.addEventListener('change', (e) => { const v = +(e.target as HTMLInputElement).value; if (v >= 0) MW.pe.maxEdge = v; });
  d.querySelector<HTMLInputElement>('#pe-ma')?.addEventListener('change', (e) => { const v = +(e.target as HTMLInputElement).value; if (v >= 0) MW.pe.minAngle = v; });
  d.querySelector<HTMLInputElement>('#pe-nd')?.addEventListener('change', (e) => { const v = +(e.target as HTMLInputElement).value; if (v > 0) MW.pe.normalDeg = v; });
  d.querySelector<HTMLInputElement>('#pe-fd')?.addEventListener('change', (e) => { const v = +(e.target as HTMLInputElement).value; if (v > 0) MW.pe.featureDeg = v; });
  d.querySelector('#pe-go')?.addEventListener('click', () => MW.peErase());
  d.querySelector('#pe-clear')?.addEventListener('click', () => { MW.peClearSel(); MW.renderAll(); });
  d.querySelector('#pe-run')?.addEventListener('click', () => MW.peRun());
  d.querySelector('#pe-cancel')?.addEventListener('click', () => { MW.polyEngine.cancel(); });
  d.querySelector('#pe-cmp')?.addEventListener('click', () => MW.peToggleCompare());
  d.querySelector('#pe-undo')?.addEventListener('click', () => MW.peUndo());
  d.querySelector('#pe-reset')?.addEventListener('click', () => MW.peResetOriginal());
  d.querySelector('#pe-exit')?.addEventListener('click', () => MW.peExit());
}

MW.setLive = function setLive(html: string) { MW.pe.live = html; const e = document.getElementById('pe-live'); if (e) e.innerHTML = html; }


MW.peRun = async function peRun() {
  if (!MW.state.data || MW.pe.running) return;
  const t = MW.pe.tool!, before = MW.state.data.triCount, t0 = performance.now();
  const req: any = t === 'reduce' ? { op: 'decimate', tol: MW.pe.tol, normalDeg: MW.pe.normalDeg, featureDeg: MW.pe.featureDeg, maxEdge: MW.pe.maxEdge || undefined, minAngle: MW.pe.minAngle || undefined } : t === 'subdiv' ? { op: 'subdivide', tol: MW.pe.tol, levels: MW.pe.levels, maxEdge: MW.pe.maxEdge || undefined }
    : { op: 'smooth', iterations: MW.pe.iters, lambda: MW.pe.lambda, tol: MW.pe.smoothTol };
  req.mesh = MW.curMesh();
  MW.pe.running = true; MW.setLive(`${tt('Running …')} <b>${before.toLocaleString('en-US')}</b> ${tt('triangles')}`); MW.renderDialog(); MW.status(tt('{0} running …', MW.PE_NAME[t]));
  try {
    progressBegin(MW.PE_NAME[t]);
    const r = await MW.polyEngine.run<any>(req, (p: any) => { progressUpdate(p.info ?? {}); MW.setLive(t === 'smooth' ? `Iteration ${p.done} / ${MW.pe.iters}` :
      `${tt('Running …')} <b>${p.tris.toLocaleString('en-US')}</b> ${tt('triangles')} (${(100 * p.tris / before).toFixed(1)} %)`); }).finally(progressEnd);
    MW.pe.running = false;
    const label = t === 'reduce' ? `${tt('Reduction')} ${MW.pe.tol} mm` : t === 'subdiv' ? `${tt('Subdivision')} ×${MW.pe.levels} (${MW.pe.tol} mm)` : `${tt('Smoothing')} ${MW.pe.iters}×λ${MW.pe.lambda}${MW.pe.smoothTol ? ` ≤${MW.pe.smoothTol} mm` : ''}`;
    await MW.applyEditedMesh(r.positions, r.indices, label);
    const after = MW.state.data!.triCount;
    MW.setLive(`${before.toLocaleString('de-DE')} → <b>${after.toLocaleString('de-DE')}</b> Dreiecke (${(100 * after / before).toFixed(1)} %) in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
    MW.toast(`✔ ${label}: ${before.toLocaleString('de-DE')} → ${after.toLocaleString('de-DE')} Dreiecke`);
  } catch (e: any) {
    MW.pe.running = false;
    MW.setLive(e.message === 'abgebrochen' ? tt('Aborted – mesh unchanged.') : tt('Error: {0}', e.message));
    MW.status(e.message === 'abgebrochen' ? tt('{0} aborted.', MW.PE_NAME[t]) : tt('Error: {0}', e.message));
  }
  MW.renderDialog();
}

MW.pePaint = async function pePaint(h: Hit) {
  if (MW.pePaintBusy || !MW.state.data) return;
  if (!MW.peMask || MW.peMask.length !== MW.state.data.vertexCount) { MW.peMask = new Uint8Array(MW.state.data.vertexCount); MW.peCount = 0; }
  MW.pePaintBusy = true;
  try {
    const cam = MW.viewer.camera.position, f = [cam.x - h.point[0], cam.y - h.point[1], cam.z - h.point[2]], l = Math.hypot(f[0], f[1], f[2]) || 1;
    const r = await MW.engine.call<any>({ op: 'brush', center: h.point, radius: MW.pe.radius, facing: [f[0] / l, f[1] / l, f[2] / l] });
    const st = MW.peStroke[MW.peStroke.length - 1] ?? [];
    for (const v of MW.viewer.visibleOf(r.indices as Uint32Array)) {
      if (!MW.pePaintErase && !MW.peMask[v]) { MW.peMask[v] = 1; MW.peCount++; st.push(v + 1); }
      else if (MW.pePaintErase && MW.peMask[v]) { MW.peMask[v] = 0; MW.peCount--; st.push(-(v + 1)); }
    }
    MW.renderScene(); MW.renderModeBar(); MW.setLive(tt('Selected: <b>{0}</b> points – “Remove &amp; fill”', MW.peCount));
  } finally { MW.pePaintBusy = false; }
}

MW.peClearSel = function peClearSel() { MW.peMask = null; MW.peCount = 0; MW.peStroke.length = 0; }

MW.peUndoStroke = function peUndoStroke() {
  const st = MW.peStroke.pop(); if (!st || !MW.peMask) return;
  for (let i = st.length - 1; i >= 0; i--) { const v = Math.abs(st[i]) - 1, was = st[i] > 0 ? 0 : 1; if (MW.peMask[v] !== was) { MW.peMask[v] = was; MW.peCount += was ? 1 : -1; } }
  MW.renderScene(); MW.renderModeBar();
}

MW.peErase = async function peErase() {
  if (MW.pe.running || !MW.state.data || !MW.peMask || !MW.peCount) { MW.toast('Mark the defect with the brush first.'); return; }
  const sel = new Uint32Array(MW.peCount); let k = 0; MW.peMask.forEach((v, i) => { if (v) sel[k++] = i; });
  MW.pe.running = true; MW.setLive(tt('Removing selection, fitting surroundings, filling hole …'));
  try {
    const r = await MW.busy(MW.polyEngine.run<any>({ op: 'erase', mesh: MW.curMesh(), sel }));
    MW.pe.running = false;
    if (!r.loops) { MW.setLive(r.skipped ? tt('Selection touches an open boundary – not filled.') : tt('Nothing removed.')); return; }
    MW.peClearSel();
    await MW.applyEditedMesh(r.positions, r.indices, `Radierer (${r.surfaces.join(', ')})`);
    MW.setLive(tt('Hole closed: {0} triangles removed, {1} new points · replacement surface: <b>{2}</b>', r.removed, r.added, r.surfaces.map((x: string) => typeName(x)).join(', ')) + (r.skipped ? tt(' · {0} open boundaries skipped', r.skipped) : ''));
  } catch (e: any) { MW.pe.running = false; MW.setLive(tt('Error: {0}', e.message)); }
  MW.renderDialog(); MW.renderModeBar();
}


/** Neues Netz übernehmen: Rückgängig-Stapel, Worker-Netz + Merkmalspunkte umrechnen, Anzeige ohne Kamerasprung, ggf. Farbvergleich neu. */
MW.applyEditedMesh = async function applyEditedMesh(positions: Float32Array, indices: Uint32Array, label: string | null, pushUndo = true) {
  if (pushUndo) { MW.pe.undo.push({ ...MW.curMesh(), label: label ?? '' }); if (MW.pe.undo.length > 8) MW.pe.undo.shift(); }
  if (!MW.pe.origTris) MW.pe.origTris = MW.state.data!.triCount;
  const lists: (Uint32Array | null)[] = [];
  for (const f of MW.state.features) lists.push(f.indices ?? null, f.auxIndices ?? null, f.src ?? null, f.frozenIdx ?? null);
  const r = await MW.busy(MW.engine.call<any>({ op: 'setMesh', positions: positions.slice(), indices: indices.slice(), remap: lists,
    chains: MW.state.curves.map((c) => c.chain), kinds: MW.state.curves.map((c) => c.kind) }));
  if (r.curves) { MW.state.curves.forEach((c, i) => Object.assign(c, r.curves[i], { kind: c.kind })); }
  MW.state.features.forEach((f, i) => {
    const [a, b, c, z] = [r.remap[4 * i], r.remap[4 * i + 1], r.remap[4 * i + 2], r.remap[4 * i + 3]];
    if (a) f.indices = a; f.auxIndices = b ?? undefined; f.src = c ?? undefined; f.frozenIdx = z ?? undefined;
    if (f.dev && f.dev.length !== f.indices.length) f.dev = undefined;
  });
  MW.ptsCache.clear();
  MW.viewer.setModel(positions, indices, r.normals, true);
  if (label) MW.pe.edits.push(label); else MW.pe.edits.pop();
  MW.state.data!.vertexCount = r.vertexCount; MW.state.data!.triCount = r.triCount;
  MW.$('#stats').textContent = `${r.vertexCount.toLocaleString('en-US')} points · ${r.triCount.toLocaleString('en-US')} triangles`;
  MW.state.preview = null; MW.clearBrush();
  MW.pe.dev = null; MW.pe.devStats = null;
  if (MW.pe.cmp) await MW.peCompute();
  if (MW.state.curves.length) await MW.updateLayout();
  MW.storeMeshForAutosave(MW.state.data!.name);
  MW.renderAll();
}

MW.peCompute = async function peCompute() {
  const c = await MW.busy(MW.engine.call<any>({ op: 'compare' }));
  MW.pe.dev = c.dev; MW.pe.devStats = { maxPos: c.maxPos, maxNeg: c.maxNeg };
}

MW.peToggleCompare = async function peToggleCompare() {
  if (!MW.state.data) return;
  MW.pe.cmp = !MW.pe.cmp; if (MW.pe.cmp) MW.state.showLayout = false;
  if (MW.pe.cmp && !MW.pe.dev) await MW.peCompute();
  MW.renderAll();
  if (MW.pe.cmp && MW.pe.devStats) MW.status(tt('Color comparison to original: max. +{0} / {1} mm', MW.pe.devStats.maxPos.toFixed(4), MW.pe.devStats.maxNeg.toFixed(4)));
}

MW.peUndo = async function peUndo() {
  const u = MW.pe.undo.pop(); if (!u) { MW.toast('Nothing to undo.'); return; }
  await MW.applyEditedMesh(u.positions, u.indices, null, false); MW.toast(tt('Edit undone.'));
}

MW.peResetOriginal = async function peResetOriginal() {
  if (!MW.pe.undo.length) return;
  const o = await MW.busy(MW.engine.call<any>({ op: 'getOriginal' }));
  MW.pe.undo = []; await MW.applyEditedMesh(o.positions, o.indices, null, false); MW.pe.edits = []; MW.pe.origTris = 0; MW.renderAll();
  MW.toast(tt('Original polygon model restored.'));
}

/** Farbskala ±: manuell oder automatisch = 99. Perzentil der geänderten Knoten (|d| > 0,1 µm), damit einzelne große Füllungen die Reduktions-Abweichungen nicht überdecken. */
MW.peScale = function peScale() {
  if (MW.pe.scale > 0) return MW.pe.scale;
  const a: number[] = []; for (const x of MW.pe.dev!) { const v = Math.abs(x); if (v > 1e-4) a.push(v); }
  if (!a.length) return 1e-3; a.sort((x, y) => x - y);
  return Math.max(1e-3, a[Math.min(a.length - 1, Math.floor(0.99 * a.length))]);
}

/** Farbkarte über das ganze Netz; liefert true, wenn aktiv (dann keine Merkmalsfarben). */
MW.paintPolyCompare = function paintPolyCompare(): boolean {
  if (!MW.pe.cmp || !MW.pe.dev || !MW.viewer.colors || MW.pe.dev.length !== MW.viewer.colors.length / 3) return false;
  const all = new Uint32Array(MW.pe.dev.length); for (let i = 0; i < all.length; i++) all[i] = i;
  const r = MW.peScale();
  MW.viewer.paintScalar(all, MW.pe.dev, r);
  let el = document.getElementById('dev-legend');
  if (!el) { el = document.createElement('div'); el.id = 'dev-legend'; MW.viewer.el.appendChild(el); }
  el.innerHTML = `<b>${tt('Deviation to original [mm]')}</b><div class="bar"></div><div class="ticks"><span>${MW.sgn(-r, 3)}</span><span>0</span><span>${MW.sgn(r, 3)}</span></div>`;
  return true;
}
