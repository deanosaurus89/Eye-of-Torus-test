// UI module: samples
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.
import { registerPickTool, installPickMode, pickModeActive } from '../ui/pickmode';

import { pickGesture } from '../ui/pointertap';

import { esc } from '../core/html';
import { safeGunzip } from '../core/inflate';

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
import { offlineSampleBytes, offlineSampleIndex } from '../offline/embed';
const OFFLINE_CAD_NOTE = 'CAD import (OpenCascade) is temporarily unavailable in this offline test version. It will return in the regular web version.';
import { MW } from './mw';


MW.loadSample = async function loadSample(s: SampleInfo) {
  if (!(await MW.requestLoad())) return;
  MW.$('#sample-dialog').classList.add('hidden');
  MW.status(`${tt('Loading')} ${s.name} (${(s.bytes / 1048576).toFixed(1)} MB) …`); MW.$('#busy').classList.remove('hidden');
  try {
    if (s.cad && __OFFLINE__) { MW.toast(OFFLINE_CAD_NOTE); return; }
    const embedded = offlineSampleBytes(s.file);
    const raw = embedded
      ? embedded.buffer.slice(embedded.byteOffset, embedded.byteOffset + embedded.byteLength) as ArrayBuffer
      : await (async () => { const r = await fetch('./samples/' + s.file); if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })();
    if (s.cad) { // CAD sample: gzip → IGES/STEP into the CAD trimming module
      let b = new Uint8Array(raw); if (b[0] === 0x1f && b[1] === 0x8b) b = safeGunzip(b, 'CAD sample');
      await cadOpen(new File([b as any], s.file.replace(/\.gz$/, ''))); document.querySelector<HTMLElement>('.tab[data-tab="nuetz"]')?.click();
    } else await MW.loadBuffer(s.file, raw);
  } catch (e: any) { MW.toast('Sample could not be loaded: ' + e.message); } finally { MW.$('#busy').classList.add('hidden'); }
}

MW.openSamples = async function openSamples() {
  const d = MW.$('#sample-dialog');
  if (!MW.samples) { try { MW.samples = offlineSampleIndex() ?? await (await fetch('./samples/index.json')).json(); } catch { MW.samples = []; } }
  const std = MW.samples!.find((s) => s.key === 'beispielteil') ?? MW.samples!.find((s) => s.default);
  if (MW.tour && std) { MW.loadSample(std); return; } // Trainingsmodus: Beispielteil, sonst das Standard-Demoteil
  const cadNote = __OFFLINE__ ? `<p class="note">${esc(OFFLINE_CAD_NOTE)}</p>` : '';
  d.innerHTML = `<div class="rv-head"><b>${tt('Load sample part')}</b><span class="note">${tt('Demo measurement data (scan/CT-like) – nominal geometry in samples/*.json')}</span><span style="flex:1"></span><button class="btn" id="sd-close" title="${tt('Close')}">✕</button></div>
    ${cadNote}
    <div class="sd-grid">${MW.samples!.filter((s) => !s.hidden).map((s) => `<button class="sample-card" data-key="${s.key}"><img src="${s.thumb.startsWith('data:') ? s.thumb : `./samples/${s.thumb}`}" alt="" loading="lazy"><span class="sc-t">${esc(s.name)}</span>
      <span class="sc-d">${esc(s.description)}</span><span class="sc-m">${s.kind} · ${(s.triangles / 1000).toFixed(0)} k ${tt('triangles')} · ${(s.bytes / 1048576).toFixed(1)} MB</span></button>`).join('')}</div>`;
  d.classList.remove('hidden');
  (MW.$('#sd-close') as HTMLButtonElement).onclick = () => d.classList.add('hidden');
  if (!d.dataset.ovb) { d.dataset.ovb = '1'; const c = () => d.classList.add('hidden'); bindSwipeClose(d, c); bindEscClose(d, c);
    document.addEventListener('pointerdown', (e) => { if (!d.classList.contains('hidden') && !d.contains(e.target as Node) && !(e.target as HTMLElement).closest?.('#btn-sample')) c(); }, true); }
  d.querySelectorAll<HTMLButtonElement>('.sample-card').forEach((b) => (b.onclick = () => MW.loadSample(MW.samples!.find((s) => s.key === b.dataset.key)!)));
}

MW.propsSelection = function propsSelection() {
  if (MW.csSelected()) { MW.csEditStart(MW.state.csSel!); return; }
  const f = MW.state.features.find((x) => x.id === MW.state.sel[0]); if (f && MW.state.sel.length === 1) MW.openFeatureProps(f); else MW.toast(tt('Select one feature or coordinate system first (tree or 3D view).'));
}

MW.deleteSelection = function deleteSelection() {
  if (MW.csSelected()) { MW.csDelete(MW.state.csSel!); return; }
  if (!MW.state.sel.length && MW.state.selControl == null) { MW.toast(tt('Select a feature, control or coordinate system first.')); return; }
  MW.deleteSelected();
}


MW.download = function download(name: string, text: string, type = 'text/csv;charset=utf-8') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  MW.status(`${name} exportiert.`);
}

/** Einheit wählen: Bounding-Box in Datei-Einheiten, Vorschlag aus der Größe, Plausibilität (typisch 5 mm … 2 m). */
MW.unitDialog = function unitDialog(b: { min: number[]; max: number[] }): Promise<number> {
  const d = [0, 1, 2].map((k) => b.max[k] - b.min[k]); const big = Math.max(...d);
  const guess = big < 2 ? 'm' : big < 40 ? 'cm' : 'mm';
  return new Promise((res) => {
    const el = document.createElement('div'); el.id = 'unit-dlg';
    const draw = (u: string) => { const f = MW.UNITS.find((x) => x.id === u)!.f; const mm = d.map((x) => x * f); const mx = Math.max(...mm);
      const ok = mx >= 5 && mx <= 2000;
      el.innerHTML = `<div class="ud-box"><h3>${tt('File unit')}</h3>
        <p class="note">${tt('Bounding box in file units')}: <b>${d.map((x) => MW.fmt(x, 3)).join(' × ')}</b></p>
        <div class="seg">${MW.UNITS.map((x) => `<button data-u="${x.id}" class="${x.id === u ? 'on' : ''}">${esc(x.label)}</button>`).join('')}</div>
        <p>${tt('Gives')} <b>${mm.map((x) => MW.fmt(x, 1)).join(' × ')} mm</b>${u === guess ? ` <span class="note">(${tt('suggested')})</span>` : ''}</p>
        <p class="${ok ? 'ud-ok' : 'ud-warn'}">${ok ? tt('✓ Plausible part size.') : mx < 5 ? tt('⚠ Very small (< 5 mm) – is the unit correct?') : tt('⚠ Very large (> 2 m) – is the unit correct?')}</p>
        <div class="row"><button class="btn primary" data-ok>${tt('Apply')}</button></div></div>`;
      el.querySelectorAll<HTMLButtonElement>('[data-u]').forEach((x) => (x.onclick = () => draw(x.dataset.u!)));
      el.querySelector<HTMLButtonElement>('[data-ok]')!.onclick = () => { el.remove(); res(f); }; };
    draw(guess); document.body.appendChild(el);
  });
}

MW.loadBuffer = async function loadBuffer(name: string, buf: ArrayBuffer, askUnit = false, scale = 1): Promise<void> {
  try {
    const t0 = performance.now(); const keep = askUnit ? buf.slice(0) : null;
    const r = await MW.busy(MW.engine.call<any>({ op: 'load', name, buffer: buf, scale } as any, [buf]), `Import ${name}`);
    if (keep) { const f = await MW.unitDialog(r.bounds); if (f !== 1) return MW.loadBuffer(name, keep, false, f); }
    MW.viewer.setModel(r.positions, r.indices, r.normals); MW.peReset(); MW.curvesReset();
    MW.state.data = { name: r.name, vertexCount: r.vertexCount, triCount: r.triCount, diag: r.bounds.diag };
    MW.state.features = []; MW.state.controls = []; MW.state.sel = []; MW.state.mode = null; MW.state.preview = null;
    if (!MW.isPhone()) showAllPanes(); // new project: all panels visible
    MW.state.hidden.clear(); MW.state.labelOffsets.clear(); MW.state.modelVisible = true; MW.state.typeCount = {};
    MW.state.reports = []; MW.state.openReport = null; MW.state.nextId = 1; MW.state.nextCtrl = 1; MW.state.nextReport = 1; MW.ptsCache.clear();
    MW.loadCount++; MW.storeMeshForAutosave(r.name); MW.$('#restore-bar').classList.add('hidden');
    MW.state.opts.brush = +(r.bounds.diag / 25).toFixed(1);
    MW.$('#projname').textContent = r.name;
    MW.status(tt('{0} loaded in {1} s.', name, ((performance.now() - t0) / 1000).toFixed(1)));
    MW.$('#stats').textContent = `${r.vertexCount.toLocaleString('en-US')} points · ${r.triCount.toLocaleString('en-US')} triangles`; MW.showBBoxInfo(r.bounds);
    MW.touchProject(); MW.renderAll();
    MW.historyClear(); MW.resetAlign?.();
  } catch (e: any) { MW.status('Import error: ' + e.message); }
}
