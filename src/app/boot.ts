// UI startup: state, DOM wiring, saved preferences
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.
import { registerPickTool, installPickMode, pickModeActive } from '../ui/pickmode';

import { pickGesture } from '../ui/pointertap';


// MessWerk 3D – Benutzeroberfläche (Ribbon oben, Baumansicht links, 3D-Szene Mitte,
// Dialogbereich rechts, Prüfmerkmal-Liste unten; auf Telefonen als Overlays).
import { initCtxPanel, setCtx, CtxSpec } from '../ctxpanel';

import { initLayout, setPaneOpen, paneOpen, initPanelsMenu, showAllPanes } from '../layout';

import { docsHtml } from '../docs';
import { offlineSampleIndex } from '../offline/embed';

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
import { importAcceptAttribute, nameForFormat, sniffImport } from '../core/importkind';
import { esc } from '../core/html';
import { MAX_UNCOMPRESSED_BYTES, safeGunzip } from '../core/inflate';
import { assignMwApp } from './appapi';
import { applyAngleFrame } from '../core/dimplane';
import { distanceComponent } from '../core/dim';
import { angleSectors, freeArcRadius, stableSector } from '../core/dimplace';

import { resolveTess, type TessTol } from '../cad/tesspolicy';

import { treeMenuIds, type TreeTarget } from '../core/treemenu';

import {
  Control, ControlKind, Feature, availableControls, computeDistance, controlLabel, controlsCSV,
  defaultTolerance, evaluate, featureCSV, DEG, FORM_NAME, AuxPlane, controlCatalog,
} from '../core/features';

import { Report, buildReport, reportCSV, reportHTML, reportTablesHTML } from '../core/report';

import { evalBSpline } from '../core/curves';

import { initCad, cad, cadOpen, cadPickHit, cadTree, cadDialog, cadActive, setCadEdges, cadEdgesOn, setCadOpacity, setCadMeshWire, cadMeshWireOn, cadHighlight, cadPaint, cadClear, cadDropFace, cadCenter } from '../cadui';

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
import { state } from './state';


/** cache of trimmed geometry per feature (key: fit centre + point count) */
MW.trimCache = new Map<number, { key: string; tri: Float32Array; edges: Float32Array }>();

MW.curveCache = new Map<number, { key: string; seg: Float32Array | null }>();

MW.shellCache = new Map<number, { key: string } & ReturnType<typeof analyticShell>>();

MW.conePrev = null;

/** Boundary smoothing tolerance [mm] (display only): null = automatic (0.7 × mesh edge, ≤ 0.5 mm), 0 = off */
MW.smoothTol = (() => { const v = localStorage.getItem('mw3d-smooth'); return v == null || v === '' ? null : Number(v); })();

/** preview boundary (cached per index set) */
MW.pvLoops = null;

/** selected island in the Creation Panel (index into preview.islands), −1 = none */
MW.islSel = -1;

/** Anchor: mathematical minimum of picked points per feature type. */
MW.ANCHOR_N = { Punkt: 1, Linie: 2, Ebene: 3, Kreis: 3, Kugel: 4, Zylinder: 4, Kegel: 4, Langloch: 6, Linienzug: 2, Abstand: 2 };


MW.$ = (<T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T);

MW.engine = new Engine();
MW.engine.onProgress = (label) => progressUpdate({ label });

MW.viewer = new Viewer(MW.$('#scene'));
MW.viewer.afterModel = () => MW.applyInterior();

MW.canvas = MW.viewer.renderer.domElement;

MW.PALETTE = [0xe6194b, 0x3cb44b, 0x4363d8, 0xf58231, 0x911eb4, 0x00a3a3, 0xf032e6, 0x9a6324, 0x2f4f4f, 0x808000, 0x000075, 0xaa6e28];

/** user preferences (localStorage, not the project): general tolerance tables (ISO 2768 / ISO 286) off by default = pre-0.24 behaviour */
MW.prefs = { tolTables: false };

setDec(2);
 // display default 2 decimal places (mm); the stored preference is applied below
MW.PREVIEW_COLOR = 0xff8c00;
   // Merkmalspunkte der Vorschau (orange)
MW.AUX_COLOR = 0x2f7bff;
       // Punkte der Hilfsebene (blau)

MW.state = state;

initReexUI({ lasso: () => MW.lassoPick(), call: (req) => MW.busy(MW.engine.call<any>(req as any)), renderAll: () => MW.renderAll(), renderScene: () => MW.renderScene(), showZone: () => MW.showZone, setShowZone: (on) => MW.setShowZone(on), toast: (t) => MW.toast(t), invalidate: (id) => { MW.ptsCache.delete(id); MW.trimCache.delete(id); MW.curveCache.delete(id); },
  recompute: () => MW.recomputeDistances(), autosave: () => MW.scheduleAutosave(), flash: (sel, pending) => MW.flashUpdated(sel, pending), fmt: (v, d) => MW.fmt(v, d) });

// '?' help buttons with a docs section (e.g. Exclude raised) – delegated, works for every panel
document.addEventListener('click', (e) => { const b = (e.target as HTMLElement)?.closest?.('[data-doc-sec]') as HTMLElement | null; if (!b) return; e.preventDefault(); e.stopPropagation(); MW.showDocs(b.dataset.docSec); }, true);

installNumFields();

assignMwApp({ state: MW.state, viewer: MW.viewer, engine: MW.engine, refitFeature: (...a: any[]) => (MW.refitFeature as any)(...a), applyEditedMesh: (...a: any[]) => (MW.applyEditedMesh as any)(...a), startFitMode: (t: any, side?: any) => MW.startFitMode(t, side), previewFromCad: (c: any, touch?: any) => MW.previewFromCad(c, touch), confirmNominal: () => MW.confirmNominal(), startAnchor: (t: any, src?: any) => MW.startAnchor(t, src), anchorPick: (h: any) => MW.anchorPick(h), anchorPickCad: (h: any) => MW.anchorPickCad(h), anchorCommit: () => MW.anchorCommit(), togglePanel: (p: any, on?: any) => MW.togglePanel(p, on), alignFromPairs: (pairs: any) => MW.alignFromPairs(pairs), activateAlign: (id: number) => MW.activateAlign(id), deleteAlign: (id: number) => MW.deleteAlign(id), beginAlign: (k: any) => MW.beginAlign(k) });

MW.PE_NAME = { curveopts: 'Curve network options', curve: 'Draw curve', reduce: 'Triangle reduction', subdiv: 'Triangle subdivision', smooth: 'Smoothing', erase: 'Magic eraser' };

MW.pe = {
  tool: null as PeTool | null,
  tol: 0.02, normalDeg: 10, featureDeg: 30, maxEdge: 0, minAngle: 0, levels: 1, iters: 5, lambda: 0.5, smoothTol: 0.02, radius: 3,
  cmp: false, scale: 0, dev: null as Float32Array | null, devStats: null as null | { maxPos: number; maxNeg: number },
  undo: [] as { positions: Float32Array; indices: Uint32Array; label: string }[], edits: [] as string[], changed: false,
  live: '', running: false, origTris: 0,
};

MW.polyEngine = new PolyEngine();

assignMwApp({ pe: MW.pe });


MW.featMap = () => new Map<number, Feature>(MW.state.features.map((f) => [f.id, f]));

// Punkte eines Merkmals (für Richtungs-/Lauftoleranzen mit Bezug) aus dem Netz, max. 6000, zwischengespeichert
MW.ptsCache = new Map<number, Vec3[]>();

/** Vertex normals belonging to featPoints(fid) (same order) – material side for the ISO 5459 datum simulation. */
MW.nrmOf = new WeakMap<Vec3[], Vec3[]>();

MW.ctx = { points: MW.featPoints, normals: MW.featNormals, get datumAssoc() { return MW.state.opts.datumAssoc; }, get datumFilter() { return MW.state.opts.datumFilter !== false; }, get frame() { return MW.activeFrame(); }, get controls() { return MW.state.controls; } };

MW.showCurves = true;

/** 'Show extraction zone' – persistent global preference (localStorage); the zone is only drawn while the feature's
 *  dialog is open (desktop pane visible / phone sheet shown) and that feature is selected. */
MW.showZone = (() => { try { return localStorage.getItem('mw3d-show-zone') !== '0'; } catch { return true; } })();

MW.dialogVisible = () => (MW.isPhone() ? document.body.classList.contains('show-dialog') : !document.body.classList.contains('no-dialog'));

MW.zoneAlive = (id: number) => MW.state.sel.length === 1 && MW.state.sel[0] === id && !MW.state.mode && !MW.state.csEdit && MW.dialogVisible() && MW.state.features.some((x) => x.id === id);

MW.fmt = (v: number | null | undefined, d = 4) => (v == null || !isFinite(v) ? '—' : v.toFixed(decFor(d)));

MW.sgn = (v: number, d = 4) => (v >= 0 ? '+' : '') + v.toFixed(decFor(d));

MW.hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

MW.rgb = (c: number) => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];

MW.nameOf = (id: number | null) => MW.state.features.find((f) => f.id === id)?.name ?? '—';

MW.isPhone = () => matchMedia('(max-width: 900px), (max-height: 560px)').matches;

MW.toastTimer = 0;


// ------------------------------------------------------------------ Ribbon
initRibbonSections();
 installFitRibbon();

{ // iPhone: ↶ ↷ (Quick Access Toolbar) at the right end of the Start section-chip row – no extra height
  const nav = document.querySelector('#ribbon .panel[data-tab="merkmale"] .rsec-nav'); if (nav) { const q = document.createElement('span'); q.className = 'pqat';
    q.innerHTML = `<button id="q-undo-p" disabled title="${tt('Undo (Ctrl+Z)')}">↶</button><button id="q-redo-p" disabled title="${tt('Redo (Ctrl+Y)')}">↷</button>`;
    q.querySelector<HTMLButtonElement>('#q-undo-p')!.onclick = () => { void MW.historyUndo(); };
    q.querySelector<HTMLButtonElement>('#q-redo-p')!.onclick = () => { void MW.historyRedo(); };
    nav.appendChild(q); MW.syncHistButtons(); } }

document.querySelectorAll<HTMLButtonElement>('.tab').forEach((b) => (b.onclick = () => {
  document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x === b));
  document.querySelectorAll<HTMLElement>('.panel').forEach((p) => p.classList.toggle('hidden', p.dataset.tab !== b.dataset.tab));
  MW.renderDialog();
}));

document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) => (b.onclick = () => MW.viewer.view(b.dataset.view as any)));

MW.syncGenTolUI();

(MW.$('#gt-lin') as HTMLSelectElement).onchange = (e) => { MW.state.opts.genTol = { ...(MW.state.opts.genTol ?? GENTOL_DEFAULT), lin: ((e.target as HTMLSelectElement).value || null) as GenTol['lin'] }; MW.scheduleAutosave(); };

(MW.$('#gt-geo') as HTMLSelectElement).onchange = (e) => { MW.state.opts.genTol = { ...(MW.state.opts.genTol ?? GENTOL_DEFAULT), geo: ((e.target as HTMLSelectElement).value || null) as GenTol['geo'] }; MW.scheduleAutosave(); };

MW.$('#gt-apply').onclick = () => { MW.reapplyAllTol(); MW.renderAll(); MW.scheduleAutosave(); MW.toast(tt('General tolerance applied to all controls without a typed tolerance.')); };



MW.TYPES = ['auto', 'Ebene', 'Kreis', 'Zylinder', 'Langloch', 'Linie', 'Kegel', 'Kugel', 'Torus', 'Punkt', 'Freiformfläche'];

MW.FIT_TYPES = MW.TYPES.filter((t) => t !== 'auto') as GeomType[];

MW.typeBtns = MW.$('#feat-type-btns');
MW.featMore = MW.$('#feat-more-pop');

// 0.34 Start ribbon: Auto large; the 8 standard types small in 3 rows (▾ = method); Distance/Angle and Properties/Delete
// columns; Freeform, Polyline, Torus, Bolt circle under ⋯ More (desktop: all groups side by side; iPhone: section chips)
MW.rbIco = (t: string) => `<span class="ico">${ICON[t] ?? t}</span>`;

MW.rbCol = (items: HTMLElement[], sep = false) => { const c = document.createElement('div'); c.className = 'rb-col' + (sep ? ' sep' : ''); c.append(...items);
  while (c.children.length < 3) { const g = document.createElement('div'); g.className = 'rb-ghost'; c.appendChild(g); } return c; };

MW.typeTitle = (t: GeomType | 'auto') => t === 'auto' ? tt('Auto: click a surface – the feature type is detected automatically') : t === 'Freiformfläche' ? tt('Freeform surface (B-spline/NURBS) – click or brush') : tt('Create {0}: click on the polygon model (▾ = other methods: construction, anchor)', typeName(t));

{ const b = document.createElement('button'); b.className = 'big rb-auto'; b.dataset.ftype = 'auto'; b.title = MW.typeTitle('auto');
  b.innerHTML = `${MW.rbIco('auto')}<span>${typeName('auto')}</span>`; b.onclick = () => MW.startFitMode('auto'); MW.typeBtns.appendChild(b); }

MW.typeSmall = (t: GeomType) => { const b = MW.rbSmall(t, typeName(t), MW.typeTitle(t)); b.dataset.ftype = t; b.onclick = () => MW.startFitMode(t); return MW.rbSplit(b, (dd) => MW.splitMenu(dd, t)); };

MW.featMoreBtn = MW.rbSmall('⋯', tt('More'), tt('More feature types: Freeform, Polyline, Torus, Bolt circle'), 'btn-feat-more', 'rb-s more');
 MW.featMoreBtn.dataset.pop = 'feat-more-pop';

MW.distBtn = MW.rbSmall('Abstand 3D', tt('Distance'), tt('Distance between two features or two clicked points (▾ = method)'), 'btn-distance');
 MW.distBtn.dataset.ftype = 'Abstand';

MW.angleSlot = document.createElement('span');
 MW.angleSlot.className = 'rb-angle-slot';

MW.typeBtns.append(MW.rbCol([MW.typeSmall('Ebene'), MW.typeSmall('Kreis'), MW.typeSmall('Zylinder')]), MW.rbCol([MW.typeSmall('Langloch'), MW.typeSmall('Linie'), MW.typeSmall('Kegel')]),
  MW.rbCol([MW.typeSmall('Kugel'), MW.typeSmall('Punkt'), MW.featMoreBtn]), MW.rbCol([MW.rbSplit(MW.distBtn, (dd) => MW.splitMenu(dd, 'Abstand')), MW.angleSlot], true),
  MW.rbCol([MW.rbSmall('🛠', tt('Properties'), tt('Properties of the selection: a feature → its properties (also: double-click in the tree); a coordinate system → edit it'), 'btn-props'),
    MW.rbSmall('✕', tt('Delete'), tt('Delete the selection: feature, control or coordinate system'), 'btn-delete-feat')], true));

{ // ⋯ More: Freeform, Polyline, Torus (+ methods), Bolt circle (added with the constructions below)
  const mi = (icon: string, label: string, title: string, id?: string) => MW.rbSmall(icon, label, title, id, 'rb-mi');
  const ff = mi('Freiformfläche', tt('Freeform'), MW.typeTitle('Freiformfläche')); ff.dataset.ftype = 'Freiformfläche'; ff.onclick = () => { MW.closeRbPops(); MW.startFitMode('Freiformfläche'); };
  // Polyline has no mesh nominal. The menu matches line/circle: From CAD creates it; Analyze can still derive one.
  const pl = mi('Linienzug', typeName('Linienzug'), tt('Polyline (connected line segments). From CAD: tap an edge; tangent segments join until a corner. On a scan, derive it in Analyze (median line of a bore).'), 'btn-polyline');
  pl.onclick = (e) => { e.stopPropagation(); const r = pl.getBoundingClientRect(); MW.closeRbPops(); MW.splitMenu(MW.featMoreBtn, 'Linienzug', r); };
  const to = mi('Torus', typeName('Torus'), MW.typeTitle('Torus')); to.dataset.ftype = 'Torus'; to.onclick = () => { MW.closeRbPops(); MW.startFitMode('Torus'); };
  const tw = MW.rbSplit(to, () => MW.splitMenu(MW.featMoreBtn, 'Torus')); tw.classList.add('rb-mi-split');
  MW.featMore.append(ff, pl, tw);
}

document.querySelectorAll<HTMLButtonElement>('[data-pop]').forEach((b) => (b.onclick = (e) => {
  e.stopPropagation(); const pop = document.getElementById(b.dataset.pop!)!; const open = pop.classList.contains('hidden'); MW.closeRbPops(); if (!open) return;
  pop.classList.remove('hidden'); b.classList.add('on'); const r = b.getBoundingClientRect();
  pop.style.left = Math.max(4, Math.min(r.left, innerWidth - pop.offsetWidth - 4)) + 'px'; pop.style.top = Math.min(r.bottom + 3, innerHeight - pop.offsetHeight - 4) + 'px';
}));

document.addEventListener('click', (e) => { if (!(e.target as HTMLElement).closest?.('.rb-pop')) MW.closeRbPops(); });

document.querySelectorAll('.rb-pop').forEach((p) => p.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button:not(.split-dd)')) setTimeout(MW.closeRbPops, 0); }));

document.addEventListener('keydown', (e) => { if (e.key === 'Escape') MW.closeRbPops(); });

MW.$('#btn-distance').onclick = () => MW.startDistanceMode();

MW.$('#ico-ff2').innerHTML = ICON['Freiformfläche'];

document.querySelectorAll<HTMLButtonElement>('#ribbon [data-tab="re"] [data-ftype]').forEach((b) => (b.onclick = () => MW.startFitMode(b.dataset.ftype as GeomType)));


/** Desktop: extensions plus generic MIME. iOS: no accept filter — the Files app would hide STL and STEP. */
for (const id of ['#file', '#cad-file']) {
  const el = document.querySelector<HTMLInputElement>(id); if (!el) continue;
  const acc = importAcceptAttribute(navigator.userAgent, navigator.platform, navigator.maxTouchPoints);
  if (acc == null) el.removeAttribute('accept'); else el.accept = acc;
}

MW.$('#file').onchange = async (e) => {
  const input = e.target as HTMLInputElement; const f = input.files?.[0]; if (!f) return;
  let raw = new Uint8Array(await f.arrayBuffer());
  try {
    if (raw.length >= 2 && raw[0] === 0x1f && raw[1] === 0x8b) raw = safeGunzip(raw, 'Mesh');
    else if (raw.byteLength > MAX_UNCOMPRESSED_BYTES) throw new Error(`This mesh is larger than ${MAX_UNCOMPRESSED_BYTES / 1048576} MB. Export a coarser mesh or a smaller region.`);
  } catch (err: any) { MW.toast(tt(err.message ?? String(err))); input.value = ''; return; }
  const bytes = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
  const hit = sniffImport(f.name, raw);
  input.value = '';
  if (hit.kind === 'reject') { MW.toast(tt(hit.reason)); return; }
  const named = nameForFormat(f.name, hit.format);
  if (hit.kind === 'reference' || importTarget(named) === 'reference') {
    if (__OFFLINE__) { MW.toast('CAD import (OpenCascade) is temporarily unavailable in this offline test version. It will return in the regular web version.'); return; }
    await cadOpen(new File([bytes], named));
    MW.status(tt('CAD reference imported: {0}. It is under Reference, not the measured mesh.', named));
    return;
  }
  if (!(await MW.requestLoad())) return;
  await MW.loadBuffer(named, bytes, true);
};

MW.samples = null;

MW.$('#btn-sample').onclick = () => MW.openSamples();

MW.$('#btn-csv').onclick = () => MW.download('pruefmerkmale.csv', controlsCSV(MW.state.controls, MW.featMap(), MW.ctx));

MW.$('#btn-report').onclick = () => MW.makeReport();

MW.$('#btn-report2').onclick = () => MW.makeReport();

// help/docs overlay: big ✕, tap outside (backdrop) and Esc close it (iOS: no hardware Esc → backdrop + ✕)
{ const hv = MW.$('#help-view'), bd = MW.$('#help-backdrop');
  new MutationObserver(() => bd.classList.toggle('hidden', hv.classList.contains('hidden'))).observe(hv, { attributes: true, attributeFilter: ['class'] });
  bd.addEventListener('click', () => hv.classList.add('hidden'));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !hv.classList.contains('hidden')) { hv.classList.add('hidden'); e.stopPropagation(); } }, true);
  bindSwipeClose(hv, () => hv.classList.add('hidden'));
  pinLayout('#app, #workspace, #scene, #viewport'); }

MW.$('#btn-toggle-labels').onclick = () => { MW.state.showLabels = !MW.state.showLabels; MW.renderScene(); MW.renderRibbon(); MW.syncViewToggles(); };

MW.$('#btn-csv-feat').onclick = () => MW.download('merkmale.csv', featureCSV(MW.state.features, MW.ctx));

MW.$('#btn-delete-feat').onclick = () => MW.deleteSelection();

document.getElementById('btn-toggle-wcs')!.onclick = () => MW.setWcsVisible(!MW.wcsVisible);
 document.getElementById('btn-toggle-wcs')!.classList.toggle('on', localStorage.getItem('mw3d-wcs') === '1');

document.getElementById('btn-center-wcs')!.onclick = () => MW.centerOnWcs();

MW.$('#btn-props').onclick = () => MW.propsSelection();

/** 0.34: ONE Properties and ONE Delete in the Start ribbon – they act on the current selection: a coordinate system
 *  (tree) or a feature/control. Global (WCS) can neither be edited nor deleted. */
MW.csSelected = () => MW.state.csSel != null && MW.state.csSel !== 0 && MW.state.csys.some((c) => c.id === MW.state.csSel);

MW.$('#btn-toggle-prims').onclick = () => { MW.state.showPrims = !MW.state.showPrims; MW.renderScene(); MW.renderRibbon(); MW.syncViewToggles(); };

MW.$('#btn-toggle-wire').onclick = () => MW.toggleWire();
MW.$('#btn-align-points').onclick = () => MW.beginAlign('points');
MW.$('#btn-align-icp').onclick = () => MW.beginAlign('icp');
MW.$('#btn-align-321').onclick = () => MW.beginAlign('frame');
MW.$('#btn-align-feat').onclick = () => MW.beginAlign('features');
MW.$('#btn-align-orig').onclick = () => { void MW.activateAlign(0); };

MW.$('#btn-toggle-curves').onclick = () => MW.toggleCurves();
MW.setCadMeshWire = function setCadMesh(on: boolean) { setCadMeshWire(on); document.querySelector('#view-gear [data-vg="cadmesh"]')?.classList.toggle('on', on); MW.$('#btn-cad-mesh')?.classList.toggle('on', on); };
MW.$('#btn-cad-mesh').onclick = () => MW.setCadMeshWire(!cadMeshWireOn);

MW.$('#btn-view-center').onclick = () => MW.centerOn();

MW.$('#btn-view-fit').onclick = () => MW.viewer.view('fit');

MW.$('#btn-toggle-pts').onclick = () => { MW.state.colorPts = !MW.state.colorPts; if (!MW.state.colorPts) MW.state.usedPts.clear(); MW.renderScene(); MW.renderRibbon(); };

MW.$('#btn-toggle-aux').onclick = () => { MW.state.colorAux = !MW.state.colorAux; if (!MW.state.colorAux) MW.state.usedAux.clear(); MW.renderScene(); MW.renderRibbon(); };


MW.UNITS = [{ id: 'mm', label: 'mm', f: 1 }, { id: 'cm', label: 'cm', f: 10 }, { id: 'm', label: 'm', f: 1000 }, { id: 'in', label: 'Zoll (inch)', f: 25.4 }];


// ------------------------------------------------------------------ 3D-Interaktion
MW.down = null;

MW.painting = false;

/** Desktop navigation pause (Space): all interaction tools are suspended, the mouse only rotates/pans/zooms; Space
 *  again resumes exactly the same tool state (mode, panel, selection are not touched). */
MW.navPaused = false;

MW.isTyping = (t: EventTarget | null) => { const e = t as HTMLElement | null; return !!e && (e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SELECT' || e.isContentEditable); };

window.addEventListener('keydown', (e) => {
  if ((e.key === 'Alt' || e.key === 'AltGraph') && MW.anglePtr && !MW.isTyping(e.target)) MW.angleHover(MW.anglePtr.x, MW.anglePtr.y, true);
}, true);
window.addEventListener('keyup', (e) => {
  if ((e.key === 'Alt' || e.key === 'AltGraph') && MW.anglePtr && !MW.isTyping(e.target)) MW.angleHover(MW.anglePtr.x, MW.anglePtr.y, false);
}, true);

window.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' && e.key !== ' ') return;
  if (MW.isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey || MW.isPhone() || !matchMedia('(pointer: fine)').matches) return;
  e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return;
  (document.activeElement as HTMLElement | null)?.blur?.();
  MW.setNavPause(!MW.navPaused);
}, true);

window.addEventListener('keyup', (e) => { if ((e.code === 'Space' || e.key === ' ') && !MW.isTyping(e.target) && !MW.isPhone()) e.preventDefault(); }, true);

MW.canvas.addEventListener('pointerdown', (e) => {
  if ((e as PointerEvent & { __mwSynth?: boolean }).__mwSynth) return;
  if (MW.navPaused) { MW.down = null; return; }
  document.body.classList.remove('show-tree', 'show-dialog');
  if (MW.down && e.pointerId !== MW.down.id) { MW.down.multi = true; return; }
  const cam = e.pointerType !== 'mouse' && pickModeActive()
    ? { pos: MW.viewer.camera.position.toArray() as [number, number, number], tgt: MW.viewer.controls.target.toArray() as [number, number, number] }
    : null;
  MW.down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, type: e.pointerType, multi: false, cam };
  if (e.isPrimary && (e.pointerType !== 'mouse' || e.button === 0) && MW.curveDragStart(e.clientX, e.clientY)) return;
  if (MW.pe.tool === 'erase' && e.isPrimary && (e.pointerType !== 'mouse' || e.button === 0)) {
    const h = MW.viewer.pick(e.clientX, e.clientY);
    if (h) { MW.painting = true; MW.pePaintErase = e.shiftKey; MW.viewer.controls.enabled = false; MW.peStroke.push([]); MW.pePaint(h); }
    return;
  }
  if (MW.paintEx && MW.state.preview && MW.state.mode?.kind === 'fit' && e.isPrimary && (e.pointerType !== 'mouse' || e.button === 0)) {
    const h = MW.viewer.pick(e.clientX, e.clientY);
    if (h) { MW.painting = true; MW.exclStroke = new Set(); MW.viewer.controls.enabled = false; void MW.paintExAt(h); }
    return;
  }
  if (MW.state.mode?.kind === 'fit' && MW.state.mode.method === 'Pinsel' && e.isPrimary && (e.pointerType !== 'mouse' || e.button === 0)) {
    const h = MW.viewer.pick(e.clientX, e.clientY);
    if (h) { MW.painting = true; MW.strokeErase = MW.brushErase || e.shiftKey; MW.brushUndo.push([]); MW.viewer.controls.enabled = false; MW.brushAt(h); }
  }
});

MW.anglePtr = null as { x: number; y: number } | null;
MW.angleTap = null as { t: number; x: number; y: number } | null;

/** While an angle is previewed, the cursor picks the sector in the view plane, with a dead zone on the legs. Alt, or a locked double-tap, keeps 360−x. */
MW.angleHover = function angleHover(clientX: number, clientY: number, alt: boolean) {
  MW.anglePtr = { x: clientX, y: clientY };
  if (MW.dimGesture) return;
  const m = MW.state.mode;
  if (m?.kind !== 'con' || m.out !== 'Winkel' || MW.state.preview?.fit.type !== 'Winkel') return;
  const fit = MW.state.preview.fit;
  const parents = MW.dimParents(MW.state.preview.refs);
  const framed = parents ? applyAngleFrame(fit, parents[0], parents[1]) : fit;
  if (!framed.p1 || !framed.p2 || !framed.normal) return;
  const legA = sub(framed.p1, framed.center), legB = sub(framed.p2, framed.center);
  const view = MW.cameraViewDir();
  const hit = MW.viewer.pointOnPlane(clientX, clientY, framed.center, view)
    ?? MW.viewer.pointOnPlane(clientX, clientY, framed.center, framed.normal);
  if (!hit) return;
  const radius = freeArcRadius(Math.hypot(hit[0] - framed.center[0], hit[1] - framed.center[1], hit[2] - framed.center[2]), MW.viewer.radius || 80);
  const radiusMoved = Math.abs((m.radius ?? 0) - radius) > 0.05;
  m.radius = radius;
  if (alt || m.expLock) {
    if (m.variant === 'explement' && !radiusMoved) return;
    m.variant = 'explement'; m.supplement = false; m.sector = undefined;
    MW.syncAngleChoice(); MW.renderScene(); MW.renderModeBar(); return;
  }
  const dir = sub(hit, framed.center);
  const sec = stableSector(angleSectors(legA, legB, framed.normal), dir, framed.normal, legA, m.sector);
  const sectorMoved = m.sector !== sec.index || m.variant !== sec.variant || !!m.flip !== sec.flip;
  if (!sectorMoved && !radiusMoved) return;
  if (sectorMoved) { m.sector = sec.index; m.variant = sec.variant; m.flip = sec.flip; m.supplement = sec.variant === 'supplement'; MW.syncAngleChoice(); MW.renderModeBar(); }
  MW.renderScene();
}

/** Second tap within 400 ms during angle creation toggles 360−x. Returns true when this tap was that second tap. */
MW.angleDoubleTap = function angleDoubleTap(x: number, y: number): boolean {
  const m = MW.state.mode;
  if (m?.kind !== 'con' || m.out !== 'Winkel' || !MW.state.preview) return false;
  const now = performance.now();
  const prev = MW.angleTap;
  MW.angleTap = { t: now, x, y };
  if (!prev || now - prev.t > 400 || Math.hypot(x - prev.x, y - prev.y) > 36) return false;
  MW.angleTap = null;
  m.expLock = !m.expLock;
  if (m.expLock) { m.variant = 'explement'; m.supplement = false; MW.renderScene(); MW.renderModeBar(); }
  else MW.angleHover(x, y, false);
  return true;
}

MW.canvas.addEventListener('pointermove', (e) => {
  if (MW.navPaused) return;
  if (MW.alignMode && !e.buttons) { MW.alignHover(e.clientX, e.clientY); return; }
  if (MW.state.mode?.kind === 'anchor' && !e.buttons) { MW.anchorHover(e.clientX, e.clientY); return; }
  MW.angleHover(e.clientX, e.clientY, e.altKey);
  if (MW.painting && MW.paintEx) { const h = MW.viewer.pick(e.clientX, e.clientY); MW.lastHit = h; MW.viewer.showCursor(h, MW.state.opts.brush, e.pointerType === 'mouse'); if (h) void MW.paintExAt(h); return; }
  if (MW.cv.drag) { MW.curveDragMove(e.clientX, e.clientY); return; }
  if (e.pointerType === 'mouse' && !e.buttons) MW.curveHover(e.clientX, e.clientY);
  const desk = e.pointerType === 'mouse';
  if (MW.pe.tool === 'erase') { const h = MW.viewer.pick(e.clientX, e.clientY); MW.lastHit = h; MW.viewer.showCursor(h, MW.pe.radius, desk); if (MW.painting && h) MW.pePaint(h); return; }
  if (MW.state.mode?.kind === 'fit' && MW.state.mode.method === 'Klick' && desk && !e.buttons) {
    const aim = MW.creationAim(e.clientX, e.clientY);
    if (aim.cad && (aim.side === 'soll' || !aim.mesh)) {
      const h: Hit = { tri: -1, point: aim.cad.p, normal: aim.cad.normal, dist: aim.cad.dist };
      const nominal = MW.state.opts.side === 'soll';
      MW.lastHit = h; MW.viewer.showCursor(h, nominal ? 0 : MW.pickR(), !nominal && !!MW.viewer.model);
      clearTimeout(MW.auxT); MW.auxSeq++; MW.viewer.showHoverSets([]); MW.scheduleCadHover(aim.cad); return;
    }
    const wasCad = MW.hoverNominal?.role === 'soll' || !!MW.hoverNominal?.cadId;
    MW.hoverNominal = aim.mesh ? { role: 'ist', type: '', fit: null } : null;
    if (wasCad) { MW.hoverType = null; MW.renderModeBar(); MW.renderDialog(); }
    const h = aim.mesh; MW.lastHit = h;
    // Click & grow: pick circle = seed area of the region growing (also the plane/wall transition window for circles)
    MW.viewer.showCursor(h, MW.pickR(), true);
    MW.scheduleAuxHover(h); return;
  }
  if (MW.state.mode?.kind !== 'fit' || MW.state.mode.method !== 'Pinsel') return;
  const h = MW.viewer.pick(e.clientX, e.clientY); MW.lastHit = h;
  MW.viewer.showCursor(h, MW.state.opts.brush, desk);
  if (MW.painting && h) MW.brushAt(h);
});

// Rechtsklick (ohne Ziehen) = Polylinie/Kurve abschließen; Rechts-Ziehen bleibt Verschieben
MW.rdown = null;

MW.canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button === 2) MW.rdown = { x: e.clientX, y: e.clientY }; });

MW.lastCanvasPointer = 0;

MW.canvas.addEventListener('pointerup', () => { MW.lastCanvasPointer = performance.now(); }, true);

MW.canvas.addEventListener('pointerup', (e) => { if (MW.navPaused) { MW.rdown = null; return; } if (e.button !== 2 || !MW.rdown) return; const d = Math.hypot(e.clientX - MW.rdown.x, e.clientY - MW.rdown.y); MW.rdown = null;
  if (d > 6) return; if (MW.pe.tool === 'curve' && MW.curveDraft.length > 1) { MW.curveFinish(); return; } window.dispatchEvent(new CustomEvent('mw-rclick')); });

MW.canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); if (MW.state.opts.addIsl) { MW.state.opts.addIsl = false; MW.status(tt('Add island area finished.')); MW.renderModeBar(); } });

MW.canvas.addEventListener('pointercancel', (e) => { if (MW.down?.id === e.pointerId) MW.down = null; });

MW.canvas.addEventListener('pointerleave', (e) => { if ((e.pointerType !== 'mouse' || MW.state.preview) && MW.state.mode?.kind === 'fit' && MW.state.mode.method === 'Klick') return; // keep the seed feedback of the tap/click (touch; busy overlay over the canvas)
  if (!MW.painting) { MW.viewer.showCursor(null, 1); MW.clearAuxHover(); } });

MW.lastHit = null;

/** Automatic pick radius for display: 6 × median edge length of the mesh (same rule as the worker's seed patch). */
MW.autoPick = null;

/** Pinsel aktiv (Fit-Pinsel oder Polygon-Radierer)? Dann ändert das Mausrad den Radius, Strg+Rad zoomt. */
MW.brushActive = () => MW.pe.tool === 'erase' || (MW.state.mode?.kind === 'fit' && MW.state.mode.method === 'Pinsel');

MW.areaMode = () => MW.state.mode?.kind === 'fit' && MW.state.mode.method === 'Klick';

// 0.38 Pick-Modus: in der Feature-Erstellung (Auto/typisiert, Klick & Wachsen) und bei Pinsel/Radierer ändert die Maus die
// Ansicht nicht; das Mausrad ändert den Pick-/Pinselradius. Leertaste = Navigation (und zurück).
registerPickTool({ name: 'erase', active: () => MW.pe.tool === 'erase', wheel: (d) => MW.setBrushRadius(MW.pe.radius * Math.pow(1.1, d)) });

registerPickTool({ name: 'brush', active: () => MW.state.mode?.kind === 'fit' && MW.state.mode.method === 'Pinsel', wheel: (d) => MW.setBrushRadius(MW.state.opts.brush * Math.pow(1.1, d)) });

registerPickTool({ name: 'grow', active: () => MW.areaMode() && MW.state.opts.side !== 'soll', wheel: (d) => MW.setPickR(MW.pickR() * Math.pow(1.1, d)) });

installPickMode(MW.canvas.parentElement!, MW.viewer.controls, () => MW.navPaused);

// Ctrl+Rad soll im Pinselmodus zoomen statt die Seite zu skalieren: OrbitControls übernimmt (preventDefault dort)
// ---- Live-Vorschau Hilfsebene (Kreis/Langloch per Klick): Ebenenpunkte blau, Wandpunkte orange
MW.auxT = 0;
MW.auxSeq = 0;
MW.auxBusy = false;
MW.hoverType = null;

/** Live nominal/actual label (and, for a CAD hit, the analytic preview) before the click confirms it. */
MW.hoverNominal = null;

MW.cadHoverT = 0;
MW.cadHoverSeq = 0;

/** Last nominal pointer was a finger. Refit uses the same edge window as that tap. */
MW.lastNominalTouch = false;

window.addEventListener('pointerup', async (e) => {
  if ((e as PointerEvent & { __mwSynth?: boolean }).__mwSynth) return;
  if (MW.navPaused) { MW.down = null; return; }
  if ((e as any).cadHandled) { MW.down = null; return; }
  if (MW.painting && MW.paintEx) { MW.painting = false; MW.viewer.controls.enabled = true; MW.down = null; await MW.commitPaintEx(); return; }
  if (MW.painting) { MW.painting = false; MW.viewer.controls.enabled = true; MW.down = null; MW.scheduleBrushFit(); return; }
  if (MW.cv.drag) { const d0 = MW.down; MW.down = null; const tap = d0 && Math.hypot(e.clientX - d0.x, e.clientY - d0.y) < 8; if (tap) MW.cv.drag.moved = false; await MW.curveDragEnd(); if (!tap) return; await MW.curveClick(e.clientX, e.clientY); return; }
  if (!MW.down) return;
  const touch = MW.down.type !== 'mouse';
  const onCanvas = e.target === MW.canvas;
  // Touch pointerup is retargeted once orbit (or iOS) releases capture. The gesture still started on the canvas.
  if (!onCanvas && !(touch && e.pointerId === MW.down.id)) { MW.down = null; return; }
  if (!touch && e.button !== 0) { MW.down = null; return; }
  const moved = Math.hypot(e.clientX - MW.down.x, e.clientY - MW.down.y), dt = performance.now() - MW.down.t;
  const multi = MW.down.multi, ptype = MW.down.type, ox = MW.down.x, oy = MW.down.y, cam = MW.down.cam;
  MW.down = null;
  const gesture = pickGesture({ pointerType: ptype, moved, dt, multi, dragged: false, wide: touch && !!cam });
  if (gesture !== 'pick') return;
  MW.lastNominalTouch = touch;
  if (cam) {
    MW.viewer.camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
    MW.viewer.controls.target.set(cam.tgt[0], cam.tgt[1], cam.tgt[2]);
    MW.viewer.controls.update();
    MW.viewer.camera.updateMatrixWorld();
  }
  const x = touch ? ox : e.clientX, y = touch ? oy : e.clientY;
  if (MW.alignMode?.kind === 'points') { MW.alignClick(x, y, touch); return; }
  if (MW.state.mode?.kind === 'anchor' && MW.state.mode.src === 'cad') {
    const c = cadPickHit(x, y, touch);
    if (!c) { MW.status(tt('No CAD model under the pointer.')); return; }
    MW.anchorPickCad(c);
    return;
  }
  if (touch && MW.angleDoubleTap(x, y)) return;
  if (!MW.state.mode && await MW.curveClick(x, y)) return;
  const aim = MW.state.mode?.kind === 'fit' && MW.state.mode.method === 'Klick' ? MW.creationAim(x, y, touch) : null;
  const picked = aim?.mesh ?? MW.viewer.pick(x, y);
  const takeNominal = async () => {
    MW.clearAuxHover(); MW.hoverNominal = null;
    if (!aim?.cad) { MW.status(tt('No CAD face under the pointer.')); return; }
    const h: Hit = { tri: -1, point: aim.cad.p, normal: aim.cad.normal, dist: aim.cad.dist };
    MW.lastHit = h;
    await MW.previewFromCad(aim.cad);
    MW.viewer.showCursor(h, MW.state.opts.side === 'soll' ? 0 : Math.max(MW.pickR(), 1), MW.state.opts.side !== 'soll');
  };
  // Forced Soll never falls through to a scan fit, even when the mesh is also under the pointer.
  if (MW.state.mode?.kind === 'fit' && MW.state.mode.method === 'Klick' && (MW.state.opts.side === 'soll' || (!!aim?.cad && !aim?.mesh))) { await takeNominal(); return; }
  if (!picked) {
    const angReady = MW.state.mode?.kind === 'con' && MW.state.mode.out === 'Winkel' && MW.state.preview?.fit.type === 'Winkel' && MW.state.mode.refs.filter((x) => x != null).length >= 2;
    const distReady = MW.state.mode?.kind === 'dist' && MW.state.mode.a != null && MW.state.mode.b != null && MW.state.preview?.fit.type === 'Abstand';
    if (angReady || distReady) { MW.commitPreview(); return; }
    const fitClick = MW.state.mode?.kind === 'fit' && MW.state.mode.method === 'Klick';
    if (fitClick && (aim?.side === 'soll' || MW.state.opts.side === 'soll')) await takeNominal();
    else if (fitClick) MW.status(tt('No polygon under the pointer for an actual.'));
    else if (!MW.state.mode && !MW.pe.tool) MW.clearSelection();
    return;
  }
  const h = picked;
  if (MW.state.mode?.kind === 'fit' && MW.state.mode.method === 'Klick' && aim?.side === 'soll') { await takeNominal(); return; }
  if (MW.pe.tool === 'curve') MW.curveAddPoint(h);
  else if (MW.state.mode?.kind === 'fit' && MW.state.mode.method === 'Klick' && MW.auxPickArm) { const F = MW.viewer.model!.geometry.index?.array, vs = F ? [F[3 * h.tri], F[3 * h.tri + 1], F[3 * h.tri + 2]] : [3 * h.tri];
    const pl = MW.state.features.find((f) => f.type === 'Ebene' && f.measured && vs.some((v) => f.indices.includes(v)));
    if (pl) MW.setAuxPlane(pl.id); else MW.status(tt('No measured plane at this point – click a plane feature (or choose it in the list).')); }
  else if (MW.state.mode?.kind === 'fit' && MW.state.mode.method === 'Klick' && !e.shiftKey && !MW.state.opts.multi && MW.islandAt(h) >= 0) { MW.islSel = MW.islandAt(h); MW.viewer.showCursor(null, 1); MW.renderAll(); }
  else if (MW.state.mode?.kind === 'fit' && MW.state.mode.method === 'Klick' && MW.paintEx) { MW.status(tt('Paint exclusion: paint the points to remove. They leave the selection exactly.')); }
  else if (MW.state.mode?.kind === 'fit' && MW.state.mode.method === 'Klick') { MW.clearAuxHover(); await MW.previewByClick(h, e.shiftKey); }
  else if (MW.state.mode?.kind === 'anchor') MW.anchorPick(h);
  else if (MW.state.mode?.kind === 'dist') MW.pickFeatureForDistance(h);
  else if (MW.state.mode?.kind === 'con') {
    const angReady = MW.state.mode.out === 'Winkel' && MW.state.preview?.fit.type === 'Winkel' && MW.state.mode.refs.filter((x) => x != null).length >= 2;
    if (angReady) MW.commitPreview();
    else { const f = MW.featureAtHit(h); if (f) MW.conPick(f.id); else MW.status(tt('No feature at this location.')); }
  }
  else if (MW.state.csEdit) { const f = MW.featureAtHit(h); if (f) MW.selectFeature(f.id); else MW.status(tt('No feature at this location.')); }
  else if (!MW.pe.tool) { const f = MW.featureAtHit(h); if (f) MW.selectFeature(f.id); else MW.selectModel(); }
});


MW.brushBusy = false;

MW.brushErase = false;
MW.strokeErase = false;

/** Undo-Stapel: je Pinselstrich die geänderten Knoten (Vorzeichen: + gemalt, − radiert). */
MW.brushUndo = [];

/** 0.33 (F4): brush in one step – live fit of the painted points after each stroke (stats in the panel), ✓ creates directly */
/** ⚙ › Transparent: data object transparency (amount in %, Options › Display) */
MW.viewTrans = { on: false, amt: 60 };

/** CAD opacity, separate from the data object. Default opaque. */
MW.cadTrans = { on: false, amt: 60 };

MW.brushLive = null;
MW.brushLiveT = 0;
MW.brushLiveSeq = 0;

// ------------------------------------------------------------------ Bottom context panel (one for all modes and previews)
initCtxPanel(MW.viewer.el);
 initProgress(MW.viewer.el);
 initLayout();
 initPanelsMenu(MW.viewer.el, (s) => tt(s), (p, on) => { if (MW.isPhone()) MW.togglePanel(p, on); });

MW.typeOptions = (cur: string, withAuto = true) => {
  const list: string[] = [...(withAuto ? ['auto'] : []), ...MW.FIT_TYPES];
  if ((cur === 'Linienzug' || MW.state.opts.side === 'soll') && !list.includes('Linienzug')) {
    const i = list.indexOf('Linie'); list.splice(i < 0 ? list.length : i + 1, 0, 'Linienzug');
  }
  return list.map((x) => `<option value="${x}" ${x === cur ? 'selected' : ''}>${typeName(x)}</option>`).join('');
};

MW.formName = (t: GeomType) => FORM_NAME[t];

MW.patchKind = (k: string) => (k === 'vierseitig' ? tt('four-sided') : k === 'getrimmt' ? tt('trimmed') : k);

MW.paintEx = false;
MW.exclStroke = new Set<number>();

MW.fbPending = null;


MW.istBoundaryTip = () => tt('Boundary exclusion distance and boundary smoothing apply only to a CAD nominal. They stay greyed out for a scan (actual).');

MW.bfromTip = () => tt('Geometry: the analytic fit (full wall or frustum). Points: the clicked selection, drawn on its triangle edges.');

MW.islIcon = (I: Island) => (I.kind === 'raised' ? '▮' : I.kind === 'bump' ? '▲' : I.rim ? '◎' : '◯');

MW.islKind = (I: Island) => (I.kind === 'raised' ? tt('raised feature') : I.kind === 'bump' ? tt('local bump') : I.rim ? tt('hole + raised rim') : tt('hole / opening'));

MW.islCanInc = (_I: Island) => true;
 // 0.38: every island removable (holes are then shown closed)
MW.islHoleWarn = (I: Island) => I.kind === 'hole' && !I.rim;

MW.islOpen = false;

// ------------------------------------------------------------------ Vorschau
MW.usesAux = (t: GeomType | 'auto') => (t === 'Kreis' || t === 'Langloch' || t === 'Linie') && MW.state.opts.aux !== 'none';

MW.usesAuxType = MW.usesAux;

/** Hilfsebenen-Extraktion im Worker: Kreis/Langloch (Wand in Ebene) bzw. Linie (Kante, Seite wählbar). */
/** 'Use existing plane' for circle/slot/line: select from the planes in the tree or 🎯 pick one in the 3D view. */
MW.auxPickArm = false;
MW.lastAuxPlane = -1;


/** Plane preview: capture all points inside the outer boundary of the grown region(s) (or back to the grown points). */
MW.cpParamsOpen = false;

(window as any).__flash = MW.flashUpdated;

MW.exclTip = () => tt('Boundary exclusion distance [mm]: points closer than this to the boundary are excluded – the outer contour, holes/openings and (with islands off) island edges. Removes edge roundings, burrs and chamfer starts. 0 = off.');

MW.extractActive = () => (MW.state.preview?.fit.type === 'Ebene' && !MW.state.preview.aux && MW.state.preview.method === 'Klick') || MW.state.opts.ex.inset !== 0 || MW.state.opts.ex.zoneSrc === 'geom' || MW.state.opts.ex.angleOn;

/** debounced live update of the preview after a parameter change */
MW.exTimer = 0;

/** Multi-seed plane: grow another region at the click and fit one plane through all regions (also split/disjoint faces). */
/** types whose boundary can come from the fitted geometry (zone around the shape) */
MW.GEOM_ZONE = ['Zylinder', 'Kegel', 'Kugel', 'Torus'];

/** types whose preview can be built from several clicked regions (union, multi-seed) */
MW.MULTI_TYPES = ['Ebene', 'Zylinder', 'Kegel', 'Kugel'];

MW.defaultFp = (): FitParamsUI => ({ k: 3, nf: { on: false, angleDeg: 30, maxPct: 10 }, maxAngleDeg: MW.state.opts.maxAngleDeg, radius: MW.state.opts.radius, aux: MW.state.opts.aux, ring: { ...MW.state.opts.ring } });

/** Remove region (0.32): grown regions removed from the selection, and the order of add/remove steps (↶ Region) */
MW.removedSets = [];
MW.regionOps = [];
MW.regionSnaps = [];

MW.baseRegions = (pv: Preview) => pv.regions ?? [pv.grown ?? pv.seed ?? pv.indices];

/** Abstände nach Änderung eines Bezugsmerkmals neu berechnen. */
MW.deriveSrc = new WeakMap<Feature, { m: unknown; P: unknown }>();


MW.COMP_VEC = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };

MW.distValue = (fit: FitResult, comp: DimComp) => {
  const fr = MW.activeFrame();
  return distanceComponent(fit.delta ?? [0, 0, 0], comp, fr ? { X: fr.R[0], Y: fr.R[1], Z: fr.R[2] } : null);
};

/** Controls shown in the axis view (cylinder/cone): orientation/location of the axis and straightness of the axis. */
MW.AXIS_CTRL = ['Position', 'Rechtwinkligkeit', 'Parallelität', 'Neigung', 'Koaxialität', 'Geradheit Achse'];

MW.ctrlTitle = (c: Control) => { const f = MW.state.features.find((x) => x.id === c.featureIds[0]); return `${f?.name ?? '?'} · ${controlLabel(c, f)}${c.datumIds?.length ? ` |${datumText(c, MW.featMap())}|` : ''}`; };

MW.AN_SOURCES = {
  form: async () => {
    const C = MW.state.an.ctrl != null ? MW.state.controls.find((c) => c.id === MW.state.an.ctrl) : undefined;
    let fs = MW.state.features.filter((f) => (C ? f.id === C.featureIds[0] : MW.state.sel.includes(f.id)) && f.type !== 'Abstand' && f.indices.length);
    if (!fs.length) fs = MW.state.features.filter((f) => !MW.state.hidden.has(f.id) && f.type !== 'Abstand' && f.indices.length);
    if (!fs.length) { MW.toast(tt('No features to analyze – create a feature first.')); return null; }
    const parts = await MW.busy(Promise.all(fs.map((f) => MW.engine.call<any>({ op: 'dev', indices: f.indices, fit: f.measured! }))));
    const n = parts.reduce((a, r) => a + r.dev.length, 0), idx = new Uint32Array(n), dev = new Float32Array(n), pos = new Float32Array(3 * n), dir = new Float32Array(3 * n);
    let o = 0; parts.forEach((r, k) => { const f = fs[k]; idx.set(f.indices, o); dev.set(f.dev && f.dev.length === f.indices.length ? f.dev : r.dev, o); pos.set(r.pos, 3 * o); dir.set(r.dir, 3 * o); o += r.dev.length; });
    MW.state.an.ids = fs.map((f) => f.id);
    let off = 0; const feats = fs.map((f) => { let lo = Infinity, hi = -Infinity; for (let i = off; i < off + f.indices.length; i++) { lo = Math.min(lo, dev[i]); hi = Math.max(hi, dev[i]); } off += f.indices.length; return { id: f.id, lo, hi }; });
    return { feats, idx, dev, pos, dir, label: C ? `◐ ${MW.ctrlTitle(C)}` : fs.length === 1 ? tt('Form deviation – {0}', fs[0].name) : tt('Form deviation – {0} features', fs.length) };
  },
  cpos: async () => {
    const C = MW.state.an.ctrl != null ? MW.state.controls.find((c) => c.id === MW.state.an.ctrl) : undefined; if (!C) return null;
    const f = MW.state.features.find((x) => x.id === C.featureIds[0]); if (!f?.measured) return null;
    const r = evaluate(C, MW.featMap(), MW.ctx), m = r.members?.[0];
    if (!m) { MW.toast(r.flag ? tt(r.flag) : tt('Enter the TED in the control first.')); return null; }
    const act = f.measured.center as Vec3, d = m.dirW, t = (act[0] - m.nomW[0]) * d[0] + (act[1] - m.nomW[1]) * d[1] + (act[2] - m.nomW[2]) * d[2];
    const nom: Vec3 = [m.nomW[0] + t * d[0], m.nomW[1] + t * d[1], m.nomW[2] + t * d[2]];
    MW.state.an.ids = [f.id, ...(C.datumIds ?? [])];
    return { idx: new Uint32Array(0), dev: new Float32Array(0), label: `◐ ${MW.ctrlTitle(C)}`,
      cpos: { fid: f.id, nom, act, dir: d, tol: m.tol, val: m.dia, bonus: m.bonus, mod: !!C.mod, radius: f.measured.radius ?? (f.measured.diameter ?? 2) / 2, status: r.status, flag: r.flag } };
  },
  axis: async () => {
    const C = MW.state.an.ctrl != null ? MW.state.controls.find((c) => c.id === MW.state.an.ctrl) : undefined;
    const pat = C ? MW.state.features.find((f) => f.id === C.featureIds[0] && isPattern(f)) : undefined;
    let fs = pat ? pat.cons!.refs.map((id) => MW.state.features.find((f) => f.id === id)).filter((f): f is FeatureView => !!f?.measured && !!f.indices.length) : C ? MW.state.features.filter((f) => f.id === C.featureIds[0]) : MW.state.features.filter((f) => MW.state.sel.includes(f.id) && (f.type === 'Zylinder' || f.type === 'Kegel') && f.indices.length);
    if (!fs.length) fs = MW.state.features.filter((f) => !MW.state.hidden.has(f.id) && (f.type === 'Zylinder' || f.type === 'Kegel') && f.indices.length).slice(0, 1);
    if (!fs.length) { MW.toast(tt('Axis analysis needs a cylinder or cone – create one first.')); return null; }
    const axes = fs.map((f) => MW.axisFor(f, C ?? null));
    MW.state.an.ids = fs.map((f) => f.id);
    return { idx: new Uint32Array(0), dev: new Float32Array(0), axes, label: C ? `◐ ${MW.ctrlTitle(C)}` : tt('Axis analysis') };
  },
  mesh: async () => {
    if (!MW.pe.dev) await MW.peCompute();
    if (!MW.pe.dev) return null;
    const n = MW.pe.dev.length, idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i;
    const g = MW.viewer.model!.geometry; const pos = g.getAttribute('position').array as Float32Array, nrm = g.getAttribute('normal')?.array as Float32Array | undefined;
    return { idx, dev: MW.pe.dev, pos, dir: nrm, label: tt('Polygon model vs. original') };
  },
};

MW.offsetLabel = (x: AxisAnalysis) => x.mode === 'position' ? `Δ ${MW.fmt(x.offsetLen, 4)} mm${MW.state.an.axLoc > 1 ? ` (${tt('shown ×{0}', MW.state.an.axLoc)})` : ''}` : '';

/** Zone shape indicator (legend/tooltips). */
MW.zoneShapeHTML = (x: { planeN?: unknown }) => x.planeN
  ? `<span class="zshape" title="${tt('Zone shape: two parallel planes, distance t apart (no Ø in the feature control frame). The axis must lie between them.')}">∥ ${tt('2 planes')}</span>`
  : `<span class="zshape" title="${tt('Zone shape: cylinder of diameter t around the nominal axis (Ø in the feature control frame). The axis must lie inside it.')}">Ø ${tt('cylinder')}</span>`;

MW.anControl = () => (MW.state.an.ctrl != null ? MW.state.controls.find((c) => c.id === MW.state.an.ctrl) : undefined);

/** 'Show datum features': only for controls with datums; toggles annotations + highlight of the datum features (default off). */
MW.otherLabelsHtml = () => { const C = MW.anControl(); if (!C?.datumIds?.length) return '';
  const names = C.datumIds.map((i) => MW.state.features.find((f) => f.id === i)).filter((f): f is FeatureView => !!f).map((f) => esc(f.datum ? `${f.datum} (${f.name})` : f.name)).join(', ');
  return `<button data-ol class="${MW.state.an.otherLabels ? 'on' : ''}" title="${tt('While analysing only the annotation of the analysed feature is shown. Switch on to also show the annotations of the datum features of this control and highlight them (blue): {0}. Off by default; restored when Analyze is closed.', names)}">🏷 ${tt('Show datum features')}</button>`; };

document.querySelectorAll<HTMLElement>('[data-an]').forEach((b) => (b.onclick = (e) => (b.dataset.an === 'axis' ? MW.axisButton(e as MouseEvent) : MW.analyze(b.dataset.an as AnKind))));

MW.assocSel = MW.$('#datum-assoc') as HTMLSelectElement;

MW.assocSel.onchange = () => { MW.state.opts.datumAssoc = MW.assocSel.value as DatumAssoc; MW.toast(MW.assocSel.value === 'iso' ? tt('Datums: ISO 5459 contact simulation') : tt('Datums: least-squares (Gauss) fits')); MW.renderAll(); };

MW.$('#btn-datum-info').onclick = () => MW.showDatumInfo();

MW.filtCb = MW.$('#datum-filter') as HTMLInputElement;
 MW.filtCb.onchange = () => { MW.state.opts.datumFilter = MW.filtCb.checked; MW.renderAll(); };

MW.$('#btn-an-ctrl').onclick = () => { const v = (MW.$('#an-ctrl') as HTMLSelectElement).value; if (v) void MW.analyzeControl(+v); };

document.querySelector('#btn-an-off')?.addEventListener('click', MW.analyzeOff);

document.querySelector('#btn-an-whisk')?.addEventListener('click', () => { MW.state.an.whisk = !MW.state.an.whisk; MW.renderAll(); });

document.querySelector('#btn-an-trans')?.addEventListener('click', () => { MW.setViewTrans(!MW.viewTrans.on); MW.status(MW.viewTrans.on ? tt('Data object semi-transparent.') : tt('Data object opaque.')); });

document.querySelector('#btn-data-trans')?.addEventListener('click', () => { MW.setViewTrans(!MW.viewTrans.on); MW.status(MW.viewTrans.on ? tt('Data object semi-transparent.') : tt('Data object opaque.')); });

document.querySelector('#btn-cad-trans')?.addEventListener('click', () => { MW.setCadTrans(!MW.cadTrans.on); MW.status(MW.cadTrans.on ? tt('CAD model semi-transparent.') : tt('CAD model opaque.')); });

document.querySelector('#btn-an-set')?.addEventListener('click', () => { if (!MW.state.an.on) MW.analyze(MW.state.an.kind); else document.querySelector<HTMLInputElement>('#an-sc')?.focus(); });


// ------------------------------------------------------------------ Bezüge (ISO 5459)
MW.datumFeatures = () => MW.state.features.filter((f) => f.datum).sort((a, b) => a.datum!.localeCompare(b.datum!));

MW.dependents = (fid: number) => MW.state.controls.filter((c) => c.datumIds?.includes(fid));

MW.nextFreeLetter = () => DATUM_LETTERS.find((l) => !MW.state.features.some((f) => f.datum === l)) ?? 'Z';

/** Ⓜ/Ⓛ applies to the position of a feature of size (cylinder, circle, bolt-circle pattern). */
MW.modApplies = (c: Control, f?: FeatureView) => !!f && c.kind === 'Position' && (f.type === 'Zylinder' || f.type === 'Kreis');

/** Text after the value in the frame: Ⓜ/Ⓛ and CZ. */
MW.frameMods = (c: Control, f?: FeatureView) => `${c.mod ? MOD_SYM[c.mod] : ''}${f && isPattern(f) && c.cz !== false ? ' CZ' : ''}`;

/** Tooltip of 'Exclude raised' (All inside boundary) – same text everywhere; the ? link opens the docs section. */
MW.raisedTip = () => tt('Exclude raised: raised regions inside the outer contour that belong to another feature (boss, sphere, step – surface rising above the search distance with steep walls, a flat top or higher than 2.5 mm) are shown in magenta. OFF (default) = they count to the plane (e.g. flatness incl. bumps and spatter). ON = they are excluded as a whole. ? = documentation with a picture.');

MW.raisedHelp = () => `<button type="button" class="help-q" data-doc-sec="fill" title="${tt('Exclude raised – documentation')}">?</button>`;

MW.bonusText = (c: Control, r: ControlResult) => { const s = MW.tolSum(c, r, 4), bx = r.members?.[r.worst ?? 0]?.bx;
  return s ? ` <small class="bonus${bx?.beyond ? ' warn' : ''}" title="${MW.bonusTip(bx)}">${bx?.beyond ? '⚠ ' : ''}${s}</small>` : ''; };

// ---------------- general tolerances (ISO 2768-1/-2) and fits (ISO 286): auto-filled, typed values override
MW.SIZE_KINDS = ['Durchmesser', 'Länge', 'Breite', 'Rohrdurchmesser', 'Abstand 3D', 'Abstand X', 'Abstand Y', 'Abstand Z'];

MW.fitApplies = (c: Control) => MW.SIZE_KINDS.includes(c.kind as string) || c.kind === 'Radius';

window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.altKey && e.key.toLowerCase() === 'n') { e.preventDefault(); void MW.newProject(); return; }
  const tag = (e.target as HTMLElement).tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement).isContentEditable) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && MW.state.mode?.kind === 'fit' && MW.state.mode.method === 'Pinsel') { e.preventDefault(); MW.undoBrush(); return; }
  if (e.key === 'Escape' && MW.pe.tool) { MW.peExit(); return; }
  if (MW.state.csEdit && (e.key === 'Escape' || e.key === 'Enter')) { e.key === 'Escape' ? MW.csCancel() : MW.csOk(); return; }
  if (e.key === 'Delete' && MW.state.csSel) { MW.csDelete(MW.state.csSel); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey && !MW.pe.tool && !MW.state.mode && MW.cv.undo.length) { e.preventDefault(); MW.curveUndo(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); void MW.historyUndo(); return; }
  if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); void MW.historyRedo(); return; }
  if (e.key === 'Escape' && MW.state.curveSel != null) { if (MW.cv.edit) { MW.cv.edit = null; MW.renderDialog(); } else MW.curveSelect(null); return; }
  if (e.key === 'Delete' && MW.state.curveSel != null && !MW.pe.tool) { MW.curveDelete(); return; }
  if (e.key === 'Escape') {
    if (MW.state.preview) MW.discardPreview();
    else if (MW.state.mode?.kind === 'fit' && MW.state.mode.method === 'Pinsel') { if (MW.state.brushCount) MW.clearSelectionAll(); else MW.setMethod('Klick'); }
    else MW.stopMode();
  }
  if (e.key === 'Enter' && MW.state.mode?.kind === 'fit' && MW.state.mode.method === 'Pinsel' && MW.state.brushCount) { e.preventDefault(); void MW.brushCreate(); return; }
  if (e.key === 'Enter' && (MW.state.preview || (MW.hoverNominal?.role === 'soll' && MW.hoverNominal.fit))) {
    if (MW.state.preview?.method === 'Konstruiert' || (MW.state.preview && MW.state.preview.role !== 'soll')) MW.commitPreview();
    else void MW.confirmNominal();
  }
  if (e.key === 'Delete') MW.deleteSelected();
});


// ------------------------------------------------------------------ Telefon-Overlays
MW.PANELS = ['tree', 'dialog', 'table'] as const;

document.querySelectorAll<HTMLButtonElement>('#mobile-bar [data-panel]').forEach((b) => (b.onclick = () => MW.togglePanel(b.dataset.panel as any)));

for (const [id, p] of [['#tree-pane', 'tree'], ['#dialog-pane', 'dialog'], ['#table-pane', 'table']] as const) {
  const t = document.querySelector(id + ' .pane-title')!;
  const x = document.createElement('button'); x.className = 'panel-close'; x.textContent = '✕'; x.title = tt('Close');
  x.onclick = () => MW.togglePanel(p, false); t.prepend(x);
}

// Baumgruppen: zusammenklappbar (Zustand in localStorage); jede Zeile mit ▾ klappt die tieferen Folgezeilen ein.
MW.TREE_KEY = 'mw-tree-closed';

MW.treeClosed = new Set<string>((() => { try { return JSON.parse(localStorage.getItem(MW.TREE_KEY) ?? '[]'); } catch { return []; } })());

if (!localStorage.getItem('mw-cad-seen')) MW.treeClosed.add('cad-model');

MW.lvl = (el: HTMLElement) => { const m = el.className.match(/indent(\d)/); return m ? +m[1] : 0; };

MW.treePins = new Set<string>((() => { try { return JSON.parse(localStorage.getItem('mw3d-tree-pins') ?? '[]'); } catch { return []; } })());

MW.CURVE_KIND_EN = { Kante: 'edge', Tangente: 'tangent', Übergang: 'transition', Benutzer: 'user', Vorschlag: 'seam' };

(MW.$('#search') as HTMLInputElement).oninput = () => MW.renderTree();

/** Tol− from its field: plain number = negative deviation, explicit '+' = positive (e.g. +0.2/+0.1) */
MW.tolLoOf = (x: number | null, raw: string) => (x == null ? 0 : raw.replace(/\s/g, '').startsWith('+') ? Math.abs(x) : -Math.abs(x));

MW.kv = (rows: [string, string][]) => `<div class="kv">${rows.map(([k, v]) => `<div>${k}</div><div>${v}</div>`).join('')}</div>`;

MW.DIALOGS = [
  { id: 'cad', when: () => cadActive(), render: (d) => cadDialog(d) },
  { id: 'curve-draw', when: () => MW.pe.tool === 'curve', render: (d) => MW.renderCurveDialog(d) },
  { id: 'curve-opts', when: () => MW.pe.tool === 'curveopts', render: (d) => MW.renderCurveOpts(d) },
  { id: 'mesh-tool', when: () => !!MW.pe.tool, render: (d) => MW.renderPolyDialog(d) },
  { id: 'csys-edit', when: () => !!MW.state.csEdit, render: (d) => MW.renderCsEdit(d) },
  { id: 'construct-mode', when: () => MW.state.mode?.kind === 'con', render: (d) => MW.renderConDialog(d) },
  { id: 'anchor-mode', when: () => MW.state.mode?.kind === 'anchor', render: (d) => MW.renderAnchorDialog(d) },
  { id: 'align-mode', when: () => !!MW.alignMode, render: (d) => MW.renderAlignDialog(d) },
  { id: 'distance-mode', when: () => MW.state.mode?.kind === 'dist', render: (d) => MW.renderDistDialog(d) },
  { id: 'fit-mode', when: () => MW.state.mode?.kind === 'fit', render: (d) => MW.renderFitDialog(d) },
  { id: 'curve', when: () => MW.curveById(MW.state.curveSel) != null, render: (d) => MW.renderCurveSel(d, MW.curveById(MW.state.curveSel)!) },
  { id: 'csys', when: () => MW.state.csSel != null && (MW.state.csSel === 0 || MW.state.csys.some((c) => c.id === MW.state.csSel)), render: (d) => MW.renderCsDialog(d) },
  { id: 'feature', when: () => MW.state.features.some((x) => x.id === MW.state.sel[0]), render: (d) => MW.renderFeatureDialog(d, MW.state.features.find((x) => x.id === MW.state.sel[0])!) },
  { id: 'model', when: () => MW.state.selModel && !!MW.state.data, render: (d) => MW.renderModelDialog(d) },
  { id: 'empty', when: () => true, render: (d) => { d.innerHTML = `<div class="dlg-empty">${MW.state.data ? tt('Select an object in the tree or 3D view to show details') : tt('Import a polygon model (STL, PLY, OBJ) or point cloud (XYZ), or load a sample.')}</div>`; } },
];

MW.auxSourceText = (a: AuxPlane) => (a.refId ? esc(MW.nameOf(a.refId)) : tt('automatic (adjacent face)'));

/** collapsible dialog section; open state remembered per section (localStorage) */
MW.dsecOpen = (() => { try { return JSON.parse(localStorage.getItem('mw3d-dsec') || '{}'); } catch { return {}; } })();

MW.dsec = (id: string, title: string, body: string, def = true) => body.trim() ? `<details class="dsec" data-dsec="${id}" ${MW.dsecOpen[id] ?? def ? 'open' : ''}><summary>${title}</summary><div class="dsec-b">${body}</div></details>` : '';

MW.CRIT_NAME = { lsq: 'Gauss (least squares)', mz: 'Minimum zone (Chebyshev)', mcc: 'Tangential circumscribed (minimum circumscribed)', mic: 'Tangential inscribed (maximum inscribed)' };

MW.CRIT_SHORT = { lsq: 'Gauss', mz: 'Min. zone', mcc: 'Circumscribed', mic: 'Inscribed' };


MW.CTRL_SYMBOL = (c: Control, f?: Feature) => {
  if (!f) return '';
  for (const g of controlCatalog(f.type)) for (const i of g.items) if (i.kind === c.kind) return i.symbol;
  return '';
};

/** Central overlay manager: contextual overlays are drawn only while their context lives and are cleared when it ends. */
MW.featureDialogOpen = () => MW.dialogVisible() && MW.state.sel.length === 1 && MW.state.features.some((f) => f.id === MW.state.sel[0]);

MW._ov = null;

MW.ovm = () => (MW._ov ??= new OverlayManager({
  mode: () => !!MW.state.mode || !!MW.pe.tool || !!MW.state.csEdit,
  dialog: () => MW.featureDialogOpen(),
  analyze: () => MW.state.an.on,
  control: () => !!MW.drfControl(),
}).register(
  { id: 'preview', ctx: 'mode', label: 'Creation preview (points, geometry, contour, creation zone)', clear: () => { if (!MW.state.mode) MW.state.preview = null; } },
  { id: 'hover', ctx: 'mode', label: 'Hover detection (orange/blue point sets)', clear: () => MW.clearAuxHover() },
  { id: 'cursor', ctx: 'mode', label: 'Pick / brush circle', clear: () => MW.viewer.showCursor(null, 1) },
  { id: 'brush', ctx: 'mode', label: 'Brush selection', clear: () => { if (!MW.state.mode) MW.clearBrush(); } },
  { id: 'anchor', ctx: 'mode', label: 'Anchor points' },
  { id: 'zone', ctx: 'dialog', label: 'Extraction zone + re-extraction preview points', clear: () => clearReexPreview() },
  { id: 'analysis', ctx: 'analyze', label: 'Analyze colour map, arrows, zones, axis view, derive preview', clear: () => { MW.state.an.derivePrev = null; MW.state.an.otherLabels = false; document.getElementById('dev-legend')?.remove(); } },
  { id: 'drf', ctx: 'control', label: 'DRF triad of the selected control' },
));

MW.dirty = false;

MW.shownFit = (f: FeatureView) => f.measured ?? f.soll?.fit;

/** stabile Label-ID (≤ −1000) für ein Analyse-Wertlabel aus Farbe + laufender Nummer */
MW.esc = esc;

MW.viewer.labels.onMoved = (id, off, pointer) => {
  if (pointer && MW.isDimValue(id)) {
    MW.stepDimGesture('value', MW.dimIdOfValue(id), pointer);
    return;
  }
  if (!MW.labelHist) { MW.labelHist = true; MW.checkpoint(tt('Move annotation')); }
  MW.state.labelOffsets.set(id, off);
  if (id < 0) MW.renderScene(); else MW.scheduleAutosave();
};

MW.viewer.labels.onDragEnd = (id, moved) => {
  MW.labelHist = false;
  if (!moved && (id === -1 || id === -2)) {
    if (MW.dimGesture) MW.endDimGesture();
    MW.confirmActiveDim();
    return;
  }
  if (MW.dimGesture) MW.endDimGesture();
};

MW.canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || MW.navPaused || MW.state.mode?.kind === 'fit' || MW.pe.tool) return;
  const hit = MW.viewer.pickDim(e.clientX, e.clientY);
  if (!hit) return;
  if (!MW.beginDimGesture(hit.kind, hit.id, e.clientX, e.clientY, (hit.which ?? 0) as 0 | 1)) return;
  e.stopPropagation();
  e.preventDefault();
}, true);

window.addEventListener('pointermove', (e) => {
  if (MW.dimGesture) { MW.moveDimGesture(e.clientX, e.clientY, e.altKey); return; }
  if (MW.state.mode?.kind === 'fit' || MW.pe.tool) return;
  const hit = MW.viewer.pickDim(e.clientX, e.clientY);
  const hot = hit ? hit.kind + ':' + hit.id : '';
  const prev = MW.viewer.dimHot ? MW.viewer.dimHot.kind + ':' + MW.viewer.dimHot.id : '';
  if (hot !== prev) { MW.viewer.dimHot = hit ? { kind: hit.kind, id: hit.id } : null; MW.renderScene(); }
  if (hit) MW.canvas.style.cursor = hit.kind === 'anchor' ? 'crosshair' : 'grab';
  else if (MW.canvas.style.cursor === 'grab' || MW.canvas.style.cursor === 'crosshair') MW.canvas.style.cursor = '';
});

window.addEventListener('pointerup', (e) => { if (MW.dimGesture) MW.finishDimPointer(e.clientX, e.clientY); });

MW.viewer.labels.onSelect = (id) => { if (id >= 0) MW.selectFeature(id); };

MW.viewer.labels.pinTitle = tt('Pinned (dragged) – click to unpin: automatic placement again');

MW.viewer.labels.onUnpin = (id) => { MW.checkpoint(tt('Unpin annotation')); MW.state.labelOffsets.delete(id); MW.status(tt('Annotation unpinned – automatic placement.')); MW.renderScene(); MW.scheduleAutosave(); };

MW.$('#btn-reset-labels').onclick = () => MW.resetLabelPositions();


MW.renderAll();

{
  const b = document.createElement('button'); b.id = 'btn-center'; b.title = tt('Center: align view to the selection (or model)');
  b.innerHTML = `<span>⌖</span> ${tt('Center')}`; b.onclick = () => MW.centerOn();
  b.addEventListener('pointerdown', (e) => e.stopPropagation());
  MW.viewer.el.appendChild(b);
}

MW.$('#btn-annot-pts').onclick = () => MW.setAnnot('pts', !MW.state.annot.pts);

MW.$('#btn-annot-std').onclick = () => MW.setAnnot('std', !MW.state.annot.std);

MW.$('#btn-annot-spread').onclick = () => MW.setAnnotLayout('spread');

MW.$('#btn-annot-grid').onclick = () => MW.setAnnotLayout('grid');

{
  const g = document.createElement('div'); g.id = 'view-gear';
  g.innerHTML = `<button class="vg-btn" title="${tt('View')}" aria-label="${tt('View menu')}">⚙</button><div class="vg-menu">
    <button data-vg="center">⌖ ${tt('Center')}</button><button data-vg="fit">⤢ ${tt('Fit all')}</button>
    <div class="vg-sub vg-head">${tt('Transparency')}</div>
    <div class="vg-sub vg-pair"><button data-vg="trans" title="${tt('Data object transparency. Separate from the CAD model. Same switch as Analyze and Home › Options.')}">◌ ${tt('Data object')}</button>
    <label class="vg-amt" title="${tt('How transparent the data object is (5–95 %).')}"><input id="vg-trans" type="range" min="5" max="95" step="5" value="${MW.viewTrans.amt}"></label></div>
    <div class="vg-sub vg-pair"><button data-vg="cadtrans" title="${tt('CAD model transparency. Separate from the data object. Default is opaque.')}">◌ ${tt('CAD model')}</button>
    <label class="vg-amt" title="${tt('How transparent the CAD model is (5–95 %).')}"><input id="vg-cad-trans" type="range" min="5" max="95" step="5" value="${MW.cadTrans.amt}"></label></div>
    ${MW.interiorHtml()}
    <div class="vg-sub">
    <button data-vg="prims" data-vt="prims">◎ ${tt('Geometries')}</button><button data-vg="labels" data-vt="labels">🏷 ${tt('Annotations')}</button><button data-vg="relabel" title="${tt('Reset annotation positions: dragged (pinned 🔒) annotations go back to automatic placement – the selected features only, or all if nothing is selected')}">↺ ${tt('Reset positions')}</button>
    <button data-vg="spread" data-vt="aspread" title="${tt('Maximize: spread annotations so more of them fit on screen without covering each other. A label you have dragged stays where you put it.')}">⤢ ${tt('Maximize')}</button>
    <button data-vg="grid" data-vt="agrid" title="${tt('Grid: snap annotations onto a screen raster. A label you have dragged stays fixed and is not moved onto the grid.')}">⊞ ${tt('Grid')}</button>
    </div>
    <div class="vg-sub">
    <button data-vg="zone" title="${tt('Show the extraction zone of the feature whose dialog is open (global preference, remembered)')}">⬚ ${tt('Extraction zone')}</button><button data-vg="wire" data-vt="wire">▦ ${tt('Mesh edges')}</button><button data-vg="curves" data-vt="curves" class="on">〰 ${tt('Curves/CAD edges')}</button><button data-vg="cadmesh" title="${tt('Triangle wireframe of the CAD display mesh. Off by default.')}">△ ${tt('CAD mesh')}</button>
    <button data-vg="opts">⚙ ${tt('Options …')}</button>
    </div></div>`;
  g.addEventListener('pointerdown', (e) => e.stopPropagation());
  g.querySelector<HTMLButtonElement>('.vg-btn')!.onclick = () => { g.classList.toggle('open'); MW.placeGear(); };
  g.addEventListener('mouseenter', () => MW.placeGear());
  g.querySelector('[data-vg="trans"]')!.classList.toggle('on', MW.viewTrans.on);
  g.querySelector('[data-vg="cadtrans"]')!.classList.toggle('on', MW.cadTrans.on);
  g.querySelectorAll<HTMLButtonElement>('[data-vg]').forEach((b) => (b.onclick = () => { const a = b.dataset.vg;
    if (a === 'center') MW.centerOn(); else if (a === 'iso') MW.viewer.view('iso'); else if (a === 'fit') { MW.viewer.view('fit'); MW.status(tt('Fitted to view.')); }
    else if (a === 'wire') MW.toggleWire(); else if (a === 'prims') MW.$('#btn-toggle-prims').click(); else if (a === 'labels') MW.$('#btn-toggle-labels').click(); else if (a === 'relabel') MW.resetLabelPositions(); else if (a === 'spread') MW.setAnnotLayout('spread'); else if (a === 'grid') MW.setAnnotLayout('grid'); else if (a === 'zone') MW.setShowZone(!MW.showZone); else if (a === 'trans') MW.setViewTrans(!MW.viewTrans.on); else if (a === 'cadtrans') MW.setCadTrans(!MW.cadTrans.on); else if (a === 'cadmesh') MW.setCadMeshWire(!cadMeshWireOn); else if (a === 'opts') MW.openOptions(); else if (a === 'curves') MW.toggleCurves();
    if (a !== 'trans' && a !== 'cadtrans') g.classList.remove('open'); }));
  g.querySelector<HTMLInputElement>('#vg-trans')!.oninput = (e) => { e.stopPropagation(); MW.setViewTrans(MW.viewTrans.on, Number((e.target as HTMLInputElement).value)); };
  g.querySelector<HTMLInputElement>('#vg-cad-trans')!.oninput = (e) => { e.stopPropagation(); MW.setCadTrans(MW.cadTrans.on, Number((e.target as HTMLInputElement).value)); };
  MW.bindInterior(g);
  window.addEventListener('pointerdown', (e) => { if (!g.contains(e.target as Node)) g.classList.remove('open'); });
  window.addEventListener('resize', () => MW.placeFloaters());
  const panel = document.getElementById('ctx-panel');
  if (panel) new ResizeObserver(() => MW.placeFloaters()).observe(panel);
  MW.viewer.el.appendChild(g);
  const info = document.createElement('div'); info.id = 'bbox-info'; info.className = 'hidden'; MW.viewer.el.appendChild(info);
  info.addEventListener('pointerdown', (e) => { e.stopPropagation(); info.classList.toggle('open'); });
}

MW.PREF_KEY = 'mw-view-prefs';

try { const pr = JSON.parse(localStorage.getItem(MW.PREF_KEY) ?? 'null'); if (pr) { if (pr.searchDist > 0) setSearchDistDefault(pr.searchDist); MW.state.colorMode = pr.colorMode ?? MW.state.colorMode; MW.state.uniformColor = pr.uniformColor ?? MW.state.uniformColor; MW.state.annot = { ...MW.state.annot, ...pr.annot }; MW.prefs.tolTables = !!pr.tolTables; if (pr.dec != null) setDec(+pr.dec); MW.viewTrans.on = !!pr.dataTrans; if (pr.transAmt != null && isFinite(+pr.transAmt)) MW.viewTrans.amt = Math.min(95, Math.max(5, +pr.transAmt)); if (pr.cadTrans != null) MW.cadTrans.on = !!pr.cadTrans; if (pr.cadAmt != null && isFinite(+pr.cadAmt)) MW.cadTrans.amt = Math.min(95, Math.max(5, +pr.cadAmt)); } } catch { /* */ }

if (MW.state.annot.layout !== 'spread' && MW.state.annot.layout !== 'grid') MW.state.annot.layout = 'auto';

MW.viewer.labels.setLayout(MW.state.annot.layout);

MW.syncViewToggles();

if (!MW.viewTrans.on && localStorage.getItem('mw3d-trans') === '1') MW.viewTrans.on = true;

MW.state.an.trans = MW.viewTrans.on;

MW.applySharedOpacity();
 MW.syncTransUi();

MW.syncPrefsUI();

MW.$('#dec-minus').onclick = (e) => { e.stopPropagation(); MW.setDecimals(getDec() - 1); };

MW.$('#dec-plus').onclick = (e) => { e.stopPropagation(); MW.setDecimals(getDec() + 1); };

MW.$('#btn-options').onclick = () => MW.openOptions();

MW.$('#btn-whatsnew').onclick = () => showWhatsNew();

MW.$('#btn-toggle-zone').onclick = () => MW.setShowZone(!MW.showZone);

{ // dialog closed/opened (pane ✕, phone sheet) → zone visibility follows at once
  let was = MW.dialogVisible(); new MutationObserver(() => { const v = MW.dialogVisible(); if (v !== was) { was = v; MW.renderScene(); } }).observe(document.body, { attributes: true, attributeFilter: ['class'] }); }

MW.$('#ver-box').textContent = versionText();

setTimeout(() => maybeShowWhatsNew(), 1500);


// ------------------------------------------------------------------ Kontextmenü (Rechtsklick / langes Tippen)
MW.ctxMenu = document.createElement('div');
 MW.ctxMenu.id = 'ctx-menu';
 MW.ctxMenu.className = 'hidden';
 document.body.appendChild(MW.ctxMenu);

window.addEventListener('pointerdown', (e) => { if (!MW.ctxMenu.contains(e.target as Node)) MW.ctxMenu.classList.add('hidden'); }, true);


// ------------------------------------------------------------------ Projekt speichern / öffnen / Autosave
MW.loadCount = 0;
MW.meshKey = '';
MW.restoring = false;

MW.autoTimer = 0;

(async () => {
  try {
    const p = await idbGet('project');
    if (!p && !MW.state.data && !new URLSearchParams(location.search).has('nodemo')) {
      // first start / no saved project: load the default demo model (formdemo)
      try { MW.samples ??= offlineSampleIndex() ?? await (await fetch('./samples/index.json')).json(); const d = MW.samples!.find((s) => s.default); if (d && !MW.state.data) await MW.loadSample(d); } catch { /* offline */ }
      MW.maybeQuickstart();
    }
    if (p && !MW.state.data) {
      const bar = MW.$('#restore-bar');
      bar.innerHTML = `<span>${tt('Last project from {0} ({1}, {2} features)', new Date(p.savedAt).toLocaleString(), esc(p.json.mesh.name), p.features)}</span>
        <button class="btn primary" id="rb-restore">${tt('Restore last project')}</button><button class="btn" id="rb-discard">${tt('Discard')}</button>`;
      bar.classList.remove('hidden');
      (MW.$('#rb-restore') as HTMLButtonElement).onclick = () => MW.restoreLast();
      (MW.$('#rb-discard') as HTMLButtonElement).onclick = async () => { await idbDel('project'); await idbDel('mesh'); bar.classList.add('hidden'); };
    }
  } catch { /* IndexedDB nicht verfügbar */ }
})();

MW.$('#btn-save').onclick = () => MW.saveProject();

MW.$('#file-project').onchange = async (e) => {
  const input = e.target as HTMLInputElement; const f = input.files?.[0]; if (!f) return;
  if (MW.state.data && !(await MW.confirmDiscard())) { input.value = ''; return; }
  await MW.openProjectFile(await f.arrayBuffer(), f.name); input.value = '';
};

document.querySelectorAll<HTMLButtonElement>('[data-act="new"]').forEach((b) => { b.title = tt('Start a new, empty project (asks before discarding unsaved changes)'); b.onclick = () => { void MW.newProject(); }; });

MW.$('#btn-restore').onclick = () => MW.restoreLast();

document.querySelectorAll<HTMLButtonElement>('#btn-docs, #btn-docs2').forEach((b) => (b.onclick = () => MW.showDocs()));
document.querySelectorAll<HTMLButtonElement>('#btn-checklist').forEach((b) => (b.onclick = () => { window.open('./test.html', '_blank'); }));
document.querySelectorAll<HTMLButtonElement>('#btn-quickstart, #btn-quickstart2').forEach((b) => (b.onclick = () => MW.showQuickstart()));

MW.$('#btn-help').onclick = () => {
  const el = MW.$('#help-view'); el.classList.remove('hidden');
  el.innerHTML = `<div class="rv-head"><b>${tt('Help: datums and tolerances with datum')}</b><span style="flex:1"></span><button class="btn" id="hv-train">🎓 ${tt('Start training')}</button><button class="btn" id="hv-close" title="${tt('Close')}">✕</button></div>
  <div class="rv-body">${MW.HELP_HTML}</div>`;
  (MW.$('#hv-close') as HTMLButtonElement).onclick = () => el.classList.add('hidden');
  (MW.$('#hv-train') as HTMLButtonElement).onclick = () => { el.classList.add('hidden'); MW.startTraining(); };
};

MW.HELP_HTML = `<h3>Navigation (mouse)</h3><ul><li>Drag with the <b>left button</b>: rotate · <b>middle button</b> (wheel pressed) or right button: pan · <b>mouse wheel</b>: zoom.</li>
<li><b>Space</b> (desktop): navigation pause – in any tool the mouse only rotates/pans/zooms; Space again continues with exactly the same tool, panel and selection. Ignored while typing in a field.</li><li><b>Pick mode</b> (desktop, 0.38): while creating a feature (Auto, typed Click & grow, brush, eraser) the mouse does <b>not</b> change the view – clicks pick, the <b>mouse wheel changes the pick/brush radius</b>. Press <b>Space</b> for navigation (rotate/pan/zoom) and Space again to continue picking. On phones use the ◎ r − / ＋ stepper in the Creation Panel.</li>
<li>Circle/slot/line by click with auxiliary plane: hover preview – <b style="color:#2f7de1">blue</b> auxiliary plane, <b style="color:#ff8c1a">orange</b> wall points.</li><li>Touch: one finger rotates, two fingers zoom/pan.</li>
<li>Every tool shows its controls and ↶ ↷ ✕ ✓ in the Action Bar (bottom of the 3D view). The Dialog shows the object selected in the tree or 3D view.</li></ul>
<h3>Assign a datum (ISO 5459)</h3><ol><li>Select a feature (plane, cylinder/hole, circle, cone, slot, torus, sphere, line).</li>
<li>Dialog › <b>Datum</b>: choose a letter › <b>Assign datum</b> – or right-click/long-press in the tree › “Set as datum …”.</li>
<li>Rename: choose another letter; if it is taken, the letters are <b>swapped</b>. Controls refer to the feature and follow.</li>
<li>Remove: controls using the datum are kept and flagged with ⚠ “datum removed” until a datum is assigned again.</li></ol>
<h3>Datum system A|B|C</h3><ul><li><b>Primary A</b> fixes the orientation: plane → Z = normal out of the material, origin on A; axis → Z = axis.</li>
<li><b>Secondary B</b>: plane → direction in A (perpendicular to B) and origin on B; axis/circle → origin on the axis of B.</li>
<li><b>Tertiary C</b> fixes the remaining rotation or the last origin coordinate. X/Y are named so that X is closest to the world X direction.</li></ul>
<h3>Tolerances</h3><ul><li>Form and orientation/location controls use a single tolerance zone <b>0 … t</b>; sizes (diameter, radius, distance, length …) use nominal + upper/lower deviation.</li>
<li><b>∥ Parallelism / ⟂ Perpendicularity / ∠ Angularity</b>: planes – distance of two planes in the nominal direction containing all points; axes – length × sin(angle error).</li>
<li><b>⌖ Position</b>: theoretically exact dimensions [X][Y][Z] in the datum system, entered by hand. Axes: cylindrical zone Ø = 2 × largest distance of the derived median line from the nominal axis (axis end points if no points); TED fields start empty and are required (“Nominal missing” until filled); sphere/torus/point: SØ; plane: 2 × largest point distance to the nominal plane.</li>
<li><b>◎ Coaxiality / concentricity</b>: Ø = 2 × distance of the axis (end points) or the center to the datum axis.</li>
<li><b>⌯ Symmetry</b>: 2 × distance of the median plane/center from the datum (slot: in width direction).</li>
<li><b>↗ Circular run-out</b>: radial distances of the points to the datum axis in measuring circles (sections); largest span. <b>⌰ Total run-out</b>: span over the whole surface.</li>
<li><b>⌓ Surface profile with datum</b>: conservative estimate 2 × (max. form deviation + location deviation of the center).</li></ul>
<p class="note">All values are computed from the measured (actual) geometries; without CAD there is no nominal model – nominal values are typed in.</p>`;


MW.tour = null;

MW.worldToScreen = (p: Vec3) => {
  const v = MW.viewer.camera.position.clone().set(p[0], p[1], p[2]).project(MW.viewer.camera);
  const r = MW.canvas.getBoundingClientRect();
  if (v.z > 1) return null;
  const x = r.left + ((v.x + 1) / 2) * r.width, y = r.top + ((1 - v.y) / 2) * r.height;
  const h = MW.viewer.pick(x, y); // verdeckt? dann kein Marker
  if (!h || Math.hypot(h.point[0] - p[0], h.point[1] - p[1], h.point[2] - p[2]) > 1.5) return null;
  return { x, y };
};

MW.findF = (pred: (f: FeatureView) => boolean) => MW.state.features.find(pred);

MW.isTop = (f: FeatureView) => f.type === 'Ebene' && f.measured!.normal[2] > 0.99 && Math.abs(f.measured!.center[2] - 20) < 0.2;

MW.isFront = (f: FeatureView) => f.type === 'Ebene' && Math.abs(f.measured!.normal[1]) > 0.99 && Math.abs(f.measured!.center[1]) < 0.2;

MW.isLeft = (f: FeatureView) => f.type === 'Ebene' && Math.abs(f.measured!.normal[0]) > 0.99 && Math.abs(f.measured!.center[0]) < 0.2;

MW.isHole = (f: FeatureView) => f.type === 'Zylinder' && Math.abs(f.measured!.diameter! - 12.08) < 0.3;

MW.pv = (pred: (m: FitResult) => boolean) => () => !!MW.state.preview && pred(MW.state.preview.fit);

MW.tab = (t: string) => () => (document.querySelector(`.tab[data-tab="${t}"]`) as HTMLButtonElement)?.click();

MW.TRAIN_FEATS = { A: ['Ebene', [70, 50, 20], [0, 0, 1]], B: ['Ebene', [50, 0, 10], [0, -1, 0]], C: ['Ebene', [0, 30, 10], [-1, 0, 0]], H: ['Zylinder', [20, 26.04, 15], [0, -1, 0]] };

MW.$('#btn-training').onclick = () => MW.startTraining();

assignMwApp({ setBackHide: (on: boolean) => MW.setBackHide(on), setSection: (p: Record<string, unknown>) => MW.setSection(p as Partial<import('../core/section').InteriorState>), resetSection: () => MW.resetSection(), interior: MW.interior, setNavPause: (on: boolean) => MW.setNavPause(on), brushCreate: MW.brushCreate, brushAt: MW.brushAt, scheduleBrushFit: MW.scheduleBrushFit, brushLive: () => MW.brushLive, placeGear: MW.placeGear, placeFloaters: MW.placeFloaters, clearSelection: MW.clearSelection, setMethod: MW.setMethod, viewTrans: MW.viewTrans, setViewTrans: MW.setViewTrans, treePins: MW.treePins, showDatumInfo: MW.showDatumInfo, showDocs: MW.showDocs, ovm: MW.ovm, applyExtract: MW.applyExtract, setShowZone: MW.setShowZone, analyze: MW.analyze, addDerived: MW.addDerived, DERIVES, addPlaneRegion: MW.addPlaneRegion, parseNum, ensureFeature: MW.ensureFeature, addControl: MW.addControl, TRAIN_FEATS: MW.TRAIN_FEATS, hitAt: MW.hitAt, previewByClick: MW.previewByClick, setContour: MW.setContour, trimFor: MW.trimFor, previewLoops: MW.previewLoops, islandAt: (h: Hit) => MW.islandAt(h), islSel: () => MW.islSel, setSmoothTol: MW.setSmoothTol, startFitMode: MW.startFitMode, commitPreview: MW.commitPreview, previewFromCad: MW.previewFromCad, nominalFromCad, nominalAtPointer, nominalOnCad, nominalCanConfirm, creationSide, nearerTarget, extractActualFromNominal: MW.extractActualFromNominal, nurbsAccuracy: MW.nurbsAccuracy, renderAll: MW.renderAll, togglePanel: MW.togglePanel, evaluate, ctx: () => MW.ctx, startTraining: MW.startTraining, centerOn: MW.centerOn, showProperties: MW.showProperties, openContext: MW.openContext, renderDialog: MW.renderDialog, setDatum: MW.setDatum, saveProject: MW.saveProject, openProjectFile: MW.openProjectFile, restoreLast: MW.restoreLast, projectJSON: MW.projectJSON, analyzeControl: MW.analyzeControl, newProject: MW.newProject, emptyProject: MW.emptyProject, projectDirty: () => MW.dirty, paintExclude: MW.paintExclude, auxDisplayIndices: MW.auxDisplayIndices, boundaryKind, drawsPointHighlight, coneDisplayShell, cylinderDisplayShell, analyticShell, analyticSphere, evaluateControl: (id: number) => { const c = MW.state.controls.find((x) => x.id === id); return c ? evaluate(c, MW.featMap(), MW.ctx) : null; } });

MW.dimGestureEndedAt = 0;
MW.viewer.controls.addEventListener('end', () => {
  MW.scheduleAutosave();
  // A dimension drag re-enables navigation and must not put the plane back on the view.
  if (MW.dimGesture || performance.now() - MW.dimGestureEndedAt < 80) return;
  const m = MW.state.mode;
  if (!m || (m.kind !== 'dist' && !(m.kind === 'con' && m.out === 'Winkel'))) return;
  if (m.kind === 'dist' && m.planeUser) return;
  const before = m.planeId;
  MW.proposeDimPlane(true);
  if (m.planeId !== before) MW.renderAll();
});



// ------------------------------------------------------------------ Polygonbearbeitung

MW.TOL_MIN = 0.001;
MW.TOL_MAX = 1;

MW.tolToRange = (t: number) => Math.round(1000 * Math.log10(Math.max(MW.TOL_MIN, Math.min(MW.TOL_MAX, t)) / MW.TOL_MIN) / 3);

MW.rangeToTol = (r: number) => +(MW.TOL_MIN * 10 ** (3 * r / 1000)).toPrecision(2);


document.querySelectorAll<HTMLButtonElement>('[data-pe]').forEach((b) => (b.onclick = () => {
  if (!MW.state.data) { MW.toast('Please load a polygon model first.'); return; }
  if (!MW.state.data.triCount) { MW.toast('Mesh editing needs a triangle mesh (not a point cloud).'); return; }
  const t = b.dataset.pe as PeTool;
  if (MW.pe.tool === t) { MW.peExit(); return; }
  MW.state.mode = null; MW.state.preview = null; MW.clearBrush();
  MW.pe.tool = t; if (t === 'erase') MW.pe.radius = MW.pe.radius || +(MW.state.data.diag / 40).toFixed(1);
  MW.viewer.controls.enabled = true; MW.viewer.showCursor(null, 1);
  MW.renderAll(); if (MW.isPhone()) MW.togglePanel('dialog', t !== 'erase'); // Radierer: Steuerung in der Modusleiste, 3D frei zum Tippen
}));

MW.$('#btn-pe-cmp').onclick = () => MW.peToggleCompare();

assignMwApp({ pe: MW.pe, peRun: MW.peRun, peUndo: MW.peUndo });

MW.$('#q-undo').onclick = () => { void MW.historyUndo(); };
MW.$('#q-redo').onclick = () => { void MW.historyRedo(); };
MW.syncHistButtons();
MW.$('#btn-pe-reset').onclick = () => MW.peResetOriginal();


/** Radierer-Auswahl: Pinsel (Radius, Blickseite) wie bei der Merkmalsauswahl; Shift = Auswahl radieren. */
MW.peMask = null;
MW.peCount = 0;
MW.pePaintBusy = false;
MW.pePaintErase = false;

MW.peStroke = [];



// ------------------------------------------------------------------ Kurvennetz (Modeler-artig)
MW.CURVE_COLOR = { Kante: 0xd81b60, Tangente: 0x1e88e5, Übergang: 0x8e24aa, Benutzer: 0x2e7d32, Vorschlag: 0xff6f00 };

MW.CURVE_NAME = { Kante: 'Edge', Tangente: 'Tangent', Übergang: 'Transition', Benutzer: 'Curve', Vorschlag: 'Seam' };

/** Erkennungs-/Aufräumoptionen (Dialog „Optionen"). */
MW.curveOpts = { sharpDeg: 30, flatKappa: 0.055, binRatio: 1.6, minLen: 0, gap: 0, dangling: 0, mergeDeg: 30, turnDeg: 55, autoCorners: true };

MW.CURVE_OPT_DEF = [
  ['sharpDeg', 'Edge angle', 5, 80, 1, '°'], ['flatKappa', 'Curvature “flat” below', 0.005, 0.3, 0.005, '1/mm'], ['binRatio', 'Radius jump (ratio)', 1.1, 4, 0.05, '×'],
  ['minLen', 'Minimum length (0 = auto)', 0, 50, 0.5, 'mm'], ['gap', 'Close gaps up to (0 = auto)', 0, 20, 0.5, 'mm'], ['dangling', 'Trim loose ends up to (0 = auto)', 0, 50, 0.5, 'mm'],
  ['mergeDeg', 'Join aligned pieces up to', 0, 60, 1, '°'], ['turnDeg', 'Corner at direction change from', 20, 120, 1, '°']];

/** Bearbeitung der gewählten Kurve: Undo-Stapel, Unter-Modus, Ziehen. */
MW.cv = { undo: [] as string[], edit: null as null | 'insert' | 'delpt' | 'split' | 'join', hover: null as number | null, drag: null as null | { id: number; i: number; moved: boolean }, ctrlSel: null as number | null, raf: 0 };

assignMwApp({ cv: () => MW.cv, curveOpts: MW.curveOpts, curveUndo: MW.curveUndo, acceptSuggestions: MW.acceptSuggestions });

MW.curveDraft = [];

MW.$('#btn-curve-detect').onclick = () => MW.detectCurvesUI();

MW.$('#btn-curve-draw').onclick = () => {
  if (!MW.state.data?.triCount) { MW.toast('Please load a polygon model first.'); return; }
  if (MW.pe.tool === 'curve') { MW.peExit(); return; }
  MW.state.mode = null; MW.state.preview = null; MW.clearBrush(); MW.pe.tool = 'curve'; MW.curveDraft = []; MW.renderAll();
};

MW.$('#btn-curve-del').onclick = () => MW.curveDelete();

MW.$('#btn-curve-accept').onclick = () => MW.acceptSuggestions();

MW.$('#btn-curve-undo').onclick = () => MW.curveUndo();

MW.$('#btn-curve-opts').onclick = () => { if (MW.pe.tool === 'curveopts') { MW.peExit(); return; } MW.state.mode = null; MW.pe.tool = 'curveopts'; MW.renderAll(); if (MW.isPhone()) MW.togglePanel('dialog', true); };

MW.$('#btn-curve-layout').onclick = async () => { if (!MW.state.curves.length) { MW.toast('Detect or draw curves first.'); return; } MW.state.showLayout = !MW.state.showLayout; if (MW.state.showLayout) MW.pe.cmp = false; if (!MW.state.layout) await MW.updateLayout(); MW.renderAll(); };

/** Test-Hilfe: Projekt speichern und sofort wieder öffnen (Persistenz-Prüfung). */
assignMwApp({ roundtrip: async () => { const bin = writeProject(MW.projectJSON(), MW.meshArrays(), MW.featureIndexBlob()); const p = readProject(bin); await MW.applyProject(p.json, p.mesh, p.idx); return bin.length; } });


initCad({ viewer: MW.viewer, toast: MW.toast, status: MW.status, renderTree: MW.renderTree, renderDialog: MW.renderDialog, isPhone: MW.isPhone, togglePanel: (p, on) => MW.togglePanel(p, on), eyeBtn: MW.eyeBtn, hasMesh: () => !!MW.state.data, featureTool: () => MW.state.mode?.kind === 'fit' || MW.state.mode?.kind === 'anchor' || !!MW.alignMode, cadOpacity: () => ({ on: MW.cadTrans.on, amt: MW.cadTrans.amt }), setCadOpacityUi: (on, amt) => MW.setCadTrans(on, amt) });

window.addEventListener('mw-cad-menu', (ev) => {
  const e = ev as CustomEvent<{ x: number; y: number; id: number | null }>;
  MW.openTreeMenu(e.detail.x, e.detail.y, e.detail.id == null ? 'reference' : 'cad-face', e.detail.id);
});

MW.csStep = (k: CsField) => (k === 'p' ? 'primary' : k === 's' ? 'secondary' : k === 't' ? 'tertiary' : 'origin') as 'primary' | 'secondary' | 'tertiary' | 'origin';

MW.axisSel = (id: string, cur: Axis, flip: boolean) => `<select id="${id}" class="cs-ax">${(['X', 'Y', 'Z'] as Axis[]).flatMap((a) => [[a, false], [a, true]] as [Axis, boolean][])
  .map(([a, fl]) => `<option value="${fl ? '-' : '+'}${a}" ${a === cur && fl === flip ? 'selected' : ''}>${fl ? '−' : '+'}${a}</option>`).join('')}</select>`;

MW.slotRef = (cs: CSys, k: 'p' | 's' | 't') => (k === 'p' ? cs.primary : k === 's' ? cs.secondary : (cs.tertiary ??= { fid: null, axis: 'Y', flip: false }));

/** Global coordinate system (from the scan/CAD import): triad at the origin, eye in the tree, 'Center on origin'. */
MW.wcsVisible = localStorage.getItem('mw3d-wcs') === '1';

MW.$('#ico-cs').innerHTML = ICON.csys;

MW.$('#btn-cs-new').onclick = () => MW.csNew();

MW.$('#btn-cs-activate').onclick = () => { if (MW.state.csSel != null) MW.csActivate(MW.state.csSel || null); else MW.toast(tt('Select a coordinate system in the tree first.')); };

MW.renderCsIndicator();

assignMwApp({ setWcsVisible: MW.setWcsVisible, centerOnWcs: MW.centerOnWcs, csNew: MW.csNew, csActivate: MW.csActivate, csOk: MW.csOk, csEditStart: MW.csEditStart, csResult: MW.csResult, csPick: MW.csPick, ensurePosition: MW.ensurePosition, ensureDatum: MW.ensureDatum, csSelect: MW.csSelect, csCancel: MW.csCancel, propsSelection: MW.propsSelection, deleteSelection: MW.deleteSelection, selectFeature: MW.selectFeature });

MW.conError = '';

MW.anchorError = '';

{
  // ONE feature list: construction-only types join the Start ribbon – Angle beside Distance, Bolt circle under ⋯ More
  for (const o of CON_OUTS.filter((o) => o.out === 'Winkel' || o.key === 'bc-pattern')) {
    const bc = o.key === 'bc-pattern', b = document.createElement('button'); b.className = bc ? 'rb-mi' : 'rb-s'; b.dataset.con = o.key ?? o.out;
    b.innerHTML = `<span class="ico">${bc ? '✲' : ICON[o.out] ?? ''}</span><span>${tt(o.label)}</span>${bc ? `<span class="hint">${tt('construction')}</span>` : ''}`;
    b.title = bc ? tt('Construct a bolt-circle pattern with pitch from holes') : tt('Construct {0} from other features', tt(o.label));
    b.onclick = () => MW.startConstruct(o.out, o.key);
    if (bc) MW.featMore.appendChild(b); else MW.angleSlot.replaceWith(b);
  }
}

assignMwApp({ startConstruct: MW.startConstruct, conPick: MW.conPick, CONSTRUCTIONS, openFeatureProps: MW.openFeatureProps, applyTol: MW.applyTol, startDistanceMode: MW.startDistanceMode, updateDistancePreview: MW.updateDistancePreview, setDistComp: MW.setDistComp, setDimPlaneId: MW.setDimPlaneId, proposeDimPlane: MW.proposeDimPlane, dimGeometry: MW.dimGeometry, nudgeDim: MW.nudgeDim, dragAngle: MW.dragAngle, angleGeom: MW.angleGeom, saveDimView: MW.saveDimView, recallDimView: MW.recallDimView, angleHover: MW.angleHover, angleDoubleTap: MW.angleDoubleTap, importAcceptAttribute, sniffImport, togglePanel: MW.togglePanel });
