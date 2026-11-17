// UI module: training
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
import { offlineSampleIndex } from '../offline/embed';
import { MW } from './mw';
import { assignMwApp } from './appapi';


// ---- Automatik für übersprungene Schritte
/** Nächstes Dreieck zu p, dessen Normale ungefähr n entspricht (für automatisch erzeugte Merkmale). */
MW.hitAt = function hitAt(p: Vec3, n: Vec3): Hit | null {
  const g = MW.viewer.model?.geometry; if (!g?.index) return null;
  const P = g.getAttribute('position').array as Float32Array, I = g.index.array as Uint32Array;
  let best = -1, bd = Infinity, bn: Vec3 = [0, 0, 1];
  for (let t = 0; t < I.length / 3; t++) {
    const a = 3 * I[3 * t], b = 3 * I[3 * t + 1], c = 3 * I[3 * t + 2];
    const cx = (P[a] + P[b] + P[c]) / 3, cy = (P[a + 1] + P[b + 1] + P[c + 1]) / 3, cz = (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
    const d = (cx - p[0]) ** 2 + (cy - p[1]) ** 2 + (cz - p[2]) ** 2; if (d >= bd) continue;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
    if (nx * n[0] + ny * n[1] + nz * n[2] < 0.7) continue;
    bd = d; best = t; bn = [nx, ny, nz];
  }
  return best < 0 ? null : { tri: best, point: [p[0], p[1], p[2]], normal: bn };
}

MW.ensureSample = async function ensureSample() {
  const n = MW.state.data?.name ?? '';
  if (n.startsWith('beispielteil') || n.startsWith('formdemo')) return;
  if (!MW.samples) MW.samples = offlineSampleIndex() ?? await (await fetch('./samples/index.json')).json();
  const s = MW.samples!.find((x) => x.key === 'beispielteil') ?? MW.samples!.find((x) => x.default);
  if (s) await MW.loadSample(s);
}

MW.ensurePreview = async function ensurePreview(type: GeomType, p: Vec3, n: Vec3, pred: (f: FeatureView) => boolean) {
  await MW.ensureSample(); if (MW.findF(pred)) return;
  MW.tab('merkmale')(); if (MW.state.mode?.kind !== 'fit' || MW.state.mode.type !== type) MW.startFitMode(type);
  const h = MW.hitAt(p, n); if (h) await MW.previewByClick(h);
}

MW.ensureFeature = async function ensureFeature(type: GeomType, p: Vec3, n: Vec3, pred: (f: FeatureView) => boolean) {
  await MW.ensureSample(); if (MW.findF(pred)) return;
  if (!(MW.state.preview && MW.state.preview.fit.type === type)) await MW.ensurePreview(type, p, n, pred);
  if (MW.state.preview) MW.commitPreview();
}

MW.ensureDatum = async function ensureDatum(letter: string, pred: (f: FeatureView) => boolean) {
  const [t, p, n] = MW.TRAIN_FEATS[letter]; await MW.ensureFeature(t, p, n, pred);
  const f = MW.findF(pred); if (f && f.datum !== letter) MW.setDatum(f, letter);
}

MW.ensurePosition = async function ensurePosition() {
  await MW.ensureDatum('A', MW.isTop); await MW.ensureDatum('B', MW.isFront); await MW.ensureDatum('C', MW.isLeft);
  const [t, p, n] = MW.TRAIN_FEATS.H; await MW.ensureFeature(t, p, n, MW.isHole);
  const f = MW.findF(MW.isHole)!; if (!MW.state.controls.some((c) => c.kind === 'Position' && c.featureIds[0] === f.id)) MW.toggleControl('Position', f.id, true);
  const c = MW.state.controls.find((k) => k.kind === 'Position' && k.featureIds[0] === f.id)!;
  if (!c.datumIds?.length) { c.datumIds = ['A', 'B', 'C'].map((l) => MW.state.features.find((x) => x.datum === l)?.id).filter((x): x is number => x != null); MW.renderAll(); }
}

MW.datumSteps = function datumSteps(letter: string, pred: (f: FeatureView) => boolean, what: string): TourStep {
  return {
    auto: () => MW.ensureDatum(letter, pred),
    title: tt('Assign datum {0}', letter), text: tt('{0} is selected. In the Dialog under <b>Datum</b> choose the letter <b>{1}</b> and tap <b>Assign datum</b>.', what, letter),
    target: () => document.querySelector('#dt-box'),
    enter: () => { const f = MW.findF(pred); if (f) { MW.state.sel = [f.id]; MW.state.mode = null; MW.renderAll(); } if (MW.isPhone()) MW.togglePanel('dialog', true); setTimeout(() => { const s = document.querySelector<HTMLSelectElement>('#dt-letter'); if (s && !MW.findF(pred)?.datum) s.value = letter; }, 50); },
    check: () => MW.findF(pred)?.datum === letter,
  };
}

MW.planeSteps = function planeSteps(name: string, p: Vec3, dir: [number, number, number] | null, pred: (f: FeatureView) => boolean, nPred: (m: FitResult) => boolean, n: Vec3 = [0, 0, 1]): TourStep[] {
  return [
    { auto: () => MW.ensurePreview('Ebene', p, n, pred), title: tt('Tap the {0}', name), text: tt('Mode <b>Plane</b> is active. Tap the marked spot (yellow ring) – the <b>{0}</b> of the part. An orange preview appears.', name),
      world: () => MW.worldToScreen(p),
      enter: () => { if (MW.isPhone()) MW.togglePanel('dialog', false); MW.tab('merkmale')(); if (MW.state.mode?.kind !== 'fit' || MW.state.mode.type !== 'Ebene') MW.startFitMode('Ebene'); dir ? MW.viewer.viewDir(dir) : MW.viewer.view('iso'); },
      check: () => !!MW.findF(pred) || MW.pv(nPred)() },
    { auto: () => MW.ensureFeature('Ebene', p, n, pred), title: tt('Create'), text: tt('Check the values (points, RMS, flatness) in the Action Bar and tap <b>✓</b>.'), target: () => document.querySelector('#cp-ok'), check: () => !!MW.findF(pred) },
  ];
}

MW.startTraining = function startTraining() {
  if (MW.tour) return;
  let lc0 = MW.loadCount;
  const steps: TourStep[] = [
    { title: tt('Training: datums & position'), text: tt('In this guided exercise you set up the datum system <b>A|B|C</b> on the loaded sample (top, front, left side) and check the <b>position</b> of the Ø12 hole relative to A|B|C.<br>Load sample opens the Form deviation demo. Every step is checked automatically. Press <b>Next</b> to start.') },
    { title: tt('Load sample part'), text: tt('In the <b>Home</b> ribbon tap <b>Load sample</b> – the training loads the Form deviation demo. (A running project is replaced – save it first if needed.)'),
      auto: MW.ensureSample, target: () => document.querySelector('#btn-sample'), enter: () => { lc0 = MW.loadCount; MW.tab('start')(); if (MW.isPhone()) document.body.classList.remove('show-tree', 'show-dialog', 'show-table'); },
      check: () => (MW.loadCount > lc0 || MW.state.features.length > 0) && !!MW.state.data && (MW.state.data.name.startsWith('beispielteil') || MW.state.data.name.startsWith('formdemo')) },
    { auto: async () => MW.tab('merkmale')(), title: tt('Start ribbon'), text: tt('Open the <b>Start</b> ribbon at the top (features, coordinate systems, mesh editing).'), target: () => document.querySelector('.tab[data-tab="merkmale"]'), check: () => !!document.querySelector('.tab.active[data-tab="merkmale"]') },
    { auto: async () => { await MW.ensureSample(); MW.tab('merkmale')(); MW.startFitMode('Ebene'); }, title: tt('Feature type Plane'), text: tt('Choose <b>Plane</b>. Only a plane will be fitted.'), target: () => document.querySelector('[data-ftype="Ebene"]'), check: () => (MW.state.mode?.kind === 'fit' && MW.state.mode.type === 'Ebene') || !!MW.findF(MW.isTop) },
    ...MW.planeSteps(tt('top face'), [70, 50, 20], null, MW.isTop, (m) => m.type === 'Ebene' && m.normal[2] > 0.99),
    MW.datumSteps('A', MW.isTop, tt('The top face (primary datum: defines the orientation)')),
    ...MW.planeSteps(tt('front face'), [50, 0, 10], null, MW.isFront, (m) => m.type === 'Ebene' && Math.abs(m.normal[1]) > 0.99, [0, -1, 0]),
    MW.datumSteps('B', MW.isFront, tt('The front face (secondary datum: direction in A and origin in Y)')),
    ...MW.planeSteps(tt('left face'), [0, 30, 10], [-1, -1.2, 0.9], MW.isLeft, (m) => m.type === 'Ebene' && Math.abs(m.normal[0]) > 0.99, [-1, 0, 0]),
    MW.datumSteps('C', MW.isLeft, tt('The left face (tertiary datum: origin in X)')),
    { auto: async () => { await MW.ensureSample(); MW.tab('merkmale')(); MW.startFitMode('Zylinder'); }, title: tt('Feature type Cylinder'), text: tt('In the Start ribbon choose the type <b>Cylinder</b>.'), target: () => document.querySelector('[data-ftype="Zylinder"]'),
      enter: () => { if (MW.isPhone()) MW.togglePanel('dialog', false); MW.tab('merkmale')(); MW.viewer.view('iso'); }, check: () => (MW.state.mode?.kind === 'fit' && MW.state.mode.type === 'Zylinder') || !!MW.findF(MW.isHole) },
    { auto: () => MW.ensurePreview('Zylinder', MW.TRAIN_FEATS.H[1], MW.TRAIN_FEATS.H[2], MW.isHole), title: tt('Tap the Ø12 hole'), text: tt('Tap the <b>wall of the hole</b> (yellow ring).'), world: () => MW.worldToScreen([20, 26.04, 15]), enter: () => MW.viewer.view('iso'),
      check: () => !!MW.findF(MW.isHole) || MW.pv((m) => m.type === 'Zylinder' && Math.abs(m.diameter! - 12.08) < 0.3)() },
    { auto: () => MW.ensureFeature('Zylinder', MW.TRAIN_FEATS.H[1], MW.TRAIN_FEATS.H[2], MW.isHole), title: tt('Create'), text: tt('Tap <b>✓</b> in the Action Bar.'), target: () => document.querySelector('#cp-ok'), check: () => !!MW.findF(MW.isHole) },
    { auto: async () => { await MW.ensureFeature('Zylinder', MW.TRAIN_FEATS.H[1], MW.TRAIN_FEATS.H[2], MW.isHole); const f = MW.findF(MW.isHole)!; f.fp ??= MW.defaultFp(); if (!f.fp.nf.on) { f.fp.nf.on = true; await MW.refitFeature(f); } },
      title: tt('Normal direction filter'), text: tt('The selection often contains points of <b>edges and chamfers</b>. Their surface normal does not match the hole wall. The <b>normal direction filter</b> discards points whose normal deviates by more than the set <b>angle</b> – worst first, but at most the set <b>percentage</b>.<br>In the Dialog under <b>⚙ Fit parameters</b> tick <b>Normal direction filter</b>. The feature is refitted immediately; you can change angle and % afterwards.'),
      target: () => document.querySelector('#fp-nf')?.closest('.row') ?? null,
      enter: () => { const f = MW.findF(MW.isHole); if (f) { MW.state.sel = [f.id]; MW.state.mode = null; MW.renderAll(); } if (MW.isPhone()) MW.togglePanel('dialog', true); },
      check: () => !!MW.findF(MW.isHole)?.fp?.nf.on },
    { auto: MW.ensurePosition, title: tt('Position tolerance ⌖ A|B|C'), text: tt('In <b>Control Properties</b> under “With datum” tick <b>⌖ Position</b>, then pick the datums in order: <b>A</b> in the Primary slot, then <b>B</b> (Secondary appears), then <b>C</b> (Tertiary appears).'),
      target: () => document.querySelector('#catalog .cat-item[data-kind="Position"]'),
      enter: () => { const f = MW.findF(MW.isHole); if (f) { MW.state.sel = [f.id]; MW.state.addFeat = f.id; MW.state.ctab = 'katalog'; MW.state.mode = null; MW.renderAll(); } if (MW.isPhone()) MW.togglePanel('table', true); },
      check: () => { const f = MW.findF(MW.isHole); const fm = MW.featMap(); return !!f && MW.state.controls.some((c) => c.kind === 'Position' && c.featureIds[0] === f.id && datumText(c, fm) === 'A|B|C'); } },
    { auto: async () => { await MW.ensurePosition(); const f = MW.findF(MW.isHole)!; const c = MW.state.controls.find((k) => k.kind === 'Position' && k.featureIds[0] === f.id)!; c.basic = [20, 20, c.basic?.[2] ?? 0]; MW.renderAll(); }, title: tt('Basic dimensions [X] [Y] and tolerance'), text: tt('Enter the theoretically exact dimensions <b>[X] = 20</b> and <b>[Y] = 20</b> (pre-filled, please check) and keep the tolerance <b>Ø 0.1</b>. Result: OK/NOK and an entry in the annotation.'),
      target: () => document.querySelector('#catalog .cat-item[data-kind="Position"] .cat-ed'),
      check: () => { const f = MW.findF(MW.isHole); const c = MW.state.controls.find((k) => k.kind === 'Position' && k.featureIds[0] === f?.id); return !!c && Math.abs((c.basic?.[0] ?? 0) - 20) < 1e-6 && Math.abs((c.basic?.[1] ?? 0) - 20) < 1e-6; } },
    { title: tt('Done! 🎉'), text: tt('The hole is now toleranced with <b>⌖ Ø0.1 | A | B | C</b>. The datum flags appear in the tree and in the annotations. Datums can be renamed (letters swapped) or removed in the Dialog – dependent controls are then flagged.'),
      enter: () => { if (MW.isPhone()) MW.togglePanel('table', false); MW.viewer.view('iso'); } },
  ];
  MW.tour = new Tour(tt('Training: datums'), steps, () => { MW.tour = null; assignMwApp({ tour: null }); });
  assignMwApp({ tour: MW.tour });
  MW.tour.start();
}

/** Test-Hilfe: Abstand der rückgeführten Fläche zur bekannten Formel des Freiform-Demoteils (nur innerhalb der Trimmung, 3 % Rand). */
MW.nurbsAccuracy = function nurbsAccuracy(fit: FitResult) {
  const Zf = (x: number, y: number) => 20 + Math.sin((Math.PI * x) / 70) * (17 + 3 * Math.cos((2 * Math.PI * y) / 80) + (2.5 * y) / 80);
  const nb = fit.nurbs!; let mx = 0, s = 0, n = 0;
  for (let i = 0; i <= 50; i++) for (let j = 0; j <= 50; j++) {
    const u = 0.03 + 0.94 * i / 50, v = 0.03 + 0.94 * j / 50; if (!insideTrim(nb.trimUV, u, v)) continue;
    const P = evalSurface(nb.surface, u, v, 0)[0]; const d = P[2] - Zf(P[0], P[1]); mx = Math.max(mx, Math.abs(d)); s += d * d; n++;
  }
  return { max: +mx.toFixed(5), rms: +Math.sqrt(s / Math.max(1, n)).toFixed(5), samples: n };
}
