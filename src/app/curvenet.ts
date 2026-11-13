import { esc } from '../core/html';
// UI module: curvenet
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


MW.curveSnapshot = function curveSnapshot() { MW.cv.undo.push(JSON.stringify({ curves: MW.state.curves, next: MW.state.nextCurve, sel: MW.state.curveSel })); if (MW.cv.undo.length > 50) MW.cv.undo.shift(); }

MW.curveUndo = async function curveUndo() {
  const s = MW.cv.undo.pop(); if (!s) { MW.toast('Nothing to undo.'); return; }
  const o = JSON.parse(s); MW.state.curves = o.curves; MW.state.nextCurve = o.next; MW.state.curveSel = o.sel; MW.cv.edit = null; MW.cv.ctrlSel = null;
  await MW.updateLayout(); MW.renderAll(); MW.status(tt('Curve edit undone.'));
}

MW.curveById = function curveById(id: number | null) { return MW.state.curves.find((c) => c.id === id) ?? null; }

MW.sampleCtrl = function sampleCtrl(ctrl: number[][], closed: boolean): number[][] {
  const P = closed ? [...ctrl, ctrl[0]] : ctrl; const out: number[][] = [];
  for (let k = 0; k <= 120; k++) out.push(evalBSpline(P as any, k / 120) as any);
  return out;
}

/** Neue Form aus Kontrollpunkten im Worker berechnen (auf Netz einrasten, Kantenkette neu bestimmen). */
MW.curveApplyCtrl = async function curveApplyCtrl(c: CurveView, ctrl: number[][]) {
  const r = await MW.engine.call<any>({ op: 'curveFromCtrl', ctrl: ctrl as any, kind: c.kind, closed: c.closed });
  Object.assign(c, r.curve, { kind: c.kind });
}

MW.curveSelect = function curveSelect(id: number | null) { MW.state.curveSel = id; MW.cv.ctrlSel = null; MW.cv.edit = null; if (id != null) { MW.state.sel = []; } MW.renderTree(); MW.renderScene(); MW.renderDialog(); MW.renderModeBar();
  if (id != null) document.querySelector(`[data-cid="${id}"]`)?.scrollIntoView({ block: 'nearest' }); }

/** Klick auf eine Kurve im 3D-Bild: wählen bzw. aktuellen Bearbeitungsschritt ausführen. Rückgabe true = verbraucht. */
MW.curveClick = async function curveClick(x: number, y: number): Promise<boolean> {
  if (!MW.state.curves.length || MW.pe.tool) return false;
  const h = MW.viewer.pickCurve(x, y); const c = MW.curveById(MW.state.curveSel);
  if (c && MW.cv.edit === 'delpt' && h?.ctrl != null) {
    if (c.ctrl.length <= (c.closed ? 3 : 2)) { MW.toast('Too few control points.'); return true; }
    MW.curveSnapshot(); const ctrl = c.ctrl.filter((_, i) => i !== h.ctrl); await MW.busy(MW.curveApplyCtrl(c, ctrl)); MW.cv.ctrlSel = null; await MW.updateLayout(); MW.renderAll(); return true;
  }
  if (h?.ctrl != null) { MW.cv.ctrlSel = h.ctrl; MW.renderScene(); MW.renderDialog(); return true; }
  if (!h || h.curveId == null) { if (MW.cv.edit) { MW.toast('Please tap on a curve.'); return true; } return false; }
  if (c && MW.cv.edit === 'insert' && h.curveId === c.id) {
    // Position im Kontrollpolygon über den nächstgelegenen Kurvenparameter bestimmen
    const S = MW.sampleCtrl(c.ctrl, c.closed); let bk = 0, bd = Infinity;
    S.forEach((q, k) => { const d = (q[0] - h.point[0]) ** 2 + (q[1] - h.point[1]) ** 2 + (q[2] - h.point[2]) ** 2; if (d < bd) { bd = d; bk = k; } });
    const n = c.ctrl.length + (c.closed ? 1 : 0); const at = Math.min(c.ctrl.length, Math.max(1, Math.round((bk / 120) * (n - 1) + 0.5)));
    MW.curveSnapshot(); const ctrl = [...c.ctrl.slice(0, at), h.point, ...c.ctrl.slice(at)]; await MW.busy(MW.curveApplyCtrl(c, ctrl)); MW.cv.ctrlSel = at; MW.cv.edit = null; await MW.updateLayout(); MW.renderAll(); return true;
  }
  if (c && MW.cv.edit === 'split' && h.curveId === c.id) {
    const r = await MW.busy(MW.engine.call<any>({ op: 'curveSplit', curve: { chain: c.chain, kind: c.kind }, p: h.point as any }));
    if (!r.curves) { MW.toast('Cannot split here (too close to the end).'); return true; }
    MW.curveSnapshot(); const i = MW.state.curves.indexOf(c);
    const b = { id: MW.state.nextCurve, name: `${MW.CURVE_NAME[c.kind]} ${MW.state.nextCurve++}`, visible: true, ...r.curves[1] };
    Object.assign(c, r.curves[0], { kind: c.kind, closed: false }); b.kind = c.kind; MW.state.curves.splice(i + 1, 0, b);
    MW.cv.edit = null; await MW.updateLayout(); MW.toast(`✔ ${c.name} geteilt → ${c.name}, ${b.name}`); MW.renderAll(); return true;
  }
  if (c && MW.cv.edit === 'join' && h.curveId !== c.id) {
    const o = MW.curveById(h.curveId)!; MW.curveSnapshot();
    const r = await MW.busy(MW.engine.call<any>({ op: 'curveJoin', a: { chain: c.chain, kind: c.kind }, b: { chain: o.chain } }));
    Object.assign(c, r.curve, { kind: c.kind }); MW.state.curves = MW.state.curves.filter((x) => x !== o);
    MW.cv.edit = null; await MW.updateLayout(); MW.toast(tt('✔ {0} joined with {1} ({2} mm)', o.name, c.name, c.length.toFixed(1))); MW.renderAll(); return true;
  }
  MW.curveSelect(MW.state.curveSel === h.curveId && !MW.cv.edit ? null : h.curveId); return true;
}

MW.curveHover = function curveHover(x: number, y: number) {
  if (!MW.state.curves.length || MW.pe.tool || MW.cv.drag) return;
  const h = MW.viewer.pickCurve(x, y); const id = h?.curveId ?? null;
  MW.canvas.style.cursor = h?.ctrl != null ? 'grab' : id != null ? 'pointer' : '';
  if (id !== MW.cv.hover) { MW.cv.hover = id; MW.renderScene(); }
}

/** Kontrollpunkt ziehen: Zeiger auf das Netz projizieren, Kurve lokal neu auswerten; beim Loslassen exakt im Worker. */
MW.curveDragStart = function curveDragStart(x: number, y: number): boolean {
  const c = MW.curveById(MW.state.curveSel); if (!c || MW.pe.tool || MW.cv.edit) return false;
  const h = MW.viewer.pickCurve(x, y); if (h?.ctrl == null) return false;
  MW.curveSnapshot(); MW.cv.drag = { id: c.id, i: h.ctrl, moved: false }; MW.cv.ctrlSel = h.ctrl; MW.viewer.controls.enabled = false; return true;
}

MW.curveDragMove = function curveDragMove(x: number, y: number) {
  const c = MW.curveById(MW.cv.drag!.id); if (!c) return; const m = MW.viewer.pick(x, y); if (!m) return;
  c.ctrl[MW.cv.drag!.i] = m.point; MW.cv.drag!.moved = true; c.pts = MW.sampleCtrl(c.ctrl, c.closed);
  if (!MW.cv.raf) MW.cv.raf = requestAnimationFrame(() => { MW.cv.raf = 0; MW.renderScene(); });
}

MW.curveDragEnd = async function curveDragEnd() {
  const d = MW.cv.drag!; MW.cv.drag = null; MW.viewer.controls.enabled = true; const c = MW.curveById(d.id);
  if (!c || !d.moved) { MW.cv.undo.pop(); MW.renderScene(); MW.renderDialog(); return; }
  await MW.busy(MW.curveApplyCtrl(c, c.ctrl)); await MW.updateLayout(); MW.renderAll();
}

/** Naht-/Teilungsvorschläge als Benutzerkurven übernehmen. */
MW.acceptSuggestions = async function acceptSuggestions() {
  const L = MW.state.layout; if (!L?.suggestions?.length) { MW.toast('No suggestions available.'); return; }
  MW.curveSnapshot(); const n0 = L.regions.filter((r) => r.sides === 4 && r.loops === 1).length;
  for (const s of L.suggestions) { const { reason, region, ...c } = s; MW.state.curves.push({ ...c, kind: 'Vorschlag', id: MW.state.nextCurve, name: `Naht ${MW.state.nextCurve++}`, visible: true }); }
  await MW.updateLayout(); MW.toast(tt('✔ {0} suggestions applied – 4-sided: {1} → {2}', L.suggestions.length, n0, MW.state.layout!.foursided)); MW.renderAll();
}

MW.curvesReset = function curvesReset() { MW.cv.undo.length = 0; MW.cv.edit = null; MW.state.curves = []; MW.state.nextCurve = 1; MW.state.curveSel = null; MW.state.layout = null; MW.state.showLayout = false; MW.curveDraft = []; }

MW.renderCurves = function renderCurves() {
  for (const c of MW.state.curves) if (c.visible && MW.showCurves) MW.viewer.addCurve(c.pts, MW.CURVE_COLOR[c.kind], MW.state.curveSel === c.id, c.id, MW.cv.hover === c.id);
  const L = MW.state.layout;
  if (L && MW.state.curves.some((c) => c.visible)) {
    for (const n of L.nodes) MW.viewer.addNode(n.p, n.degree === 3 ? 0xff8f00 : n.degree === 1 ? 0x9e9e9e : 0x212121, n.degree === 3 ? 1.1 : 0.8);
    if (MW.state.showLayout) {
      for (const k of L.corners ?? []) if (k.kind !== 'Knoten') MW.viewer.addNode(k.p, k.kind === 'Knick' ? 0xffffff : 0x00e5ff, 0.75);
      for (const s of L.suggestions ?? []) MW.viewer.addCurve(s.pts, MW.CURVE_COLOR.Vorschlag, false, undefined, false, true);
      const minF = L.regionOf.length / 300; L.regions.forEach((r) => { if (r.center && r.faces > minF) MW.viewer.addLabel(r.center, r.loops > 1 ? `${r.sides}·${r.loops}` : String(r.sides), r.sides === 4 && r.loops === 1 ? '#b9f6ca' : '#ffccbc'); });
    }
  }
  const sc = MW.curveById(MW.state.curveSel);
  if (sc && sc.visible && !MW.pe.tool) sc.ctrl.forEach((p, i) => MW.viewer.addCtrl(p, i, MW.cv.ctrlSel === i));
  for (const d of MW.curveDraft) MW.viewer.addNode(d.p, 0x2e7d32, 1.2);
}

/** Patch-Aufteilung einfärben: 4-seitige Patches grün/türkis, andere warm. */
MW.paintLayout = function paintLayout(): boolean {
  const L = MW.state.layout; if (!MW.state.showLayout || !L || !MW.viewer.model || !MW.viewer.colors) return false;
  const idx = MW.viewer.model.geometry.index!.array as Uint32Array; if (L.regionOf.length !== idx.length / 3) return false;
  const col = L.regions.map((r, i) => { const h = r.sides === 4 ? 0.28 + 0.18 * ((i * 0.618) % 1) : ((i * 0.618) % 1) * 0.16 + (r.sides === 0 ? 0.62 : 0.0); return MW.hsl(h, r.sides === 4 ? 0.55 : 0.6, 0.62); });
  for (let t = 0; t < L.regionOf.length; t++) { const c = col[L.regionOf[t]]; for (let k = 0; k < 3; k++) MW.viewer.colors.set(c, 3 * idx[3 * t + k]); }
  return true;
}

MW.hsl = function hsl(h: number, s: number, l: number): number[] { const a = s * Math.min(l, 1 - l); const f = (n: number) => { const k = (n + h * 12) % 12; return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return [f(0), f(8), f(4)]; }

MW.updateLayout = async function updateLayout() {
  if (!MW.state.curves.length) { MW.state.layout = null; return; }
  MW.state.layout = await MW.engine.call<any>({ op: 'curveLayout', chains: MW.state.curves.map((c) => c.chain), opts: { turnDeg: MW.curveOpts.turnDeg, autoCorners: MW.curveOpts.autoCorners } });
}

MW.detectCurvesUI = async function detectCurvesUI() {
  if (!MW.state.data?.triCount) { MW.toast('Please load a polygon model first.'); return; }
  const t0 = performance.now();
  const o: any = { ...MW.curveOpts }; for (const k of ['minLen', 'gap', 'dangling'] as const) if (!o[k]) delete o[k];
  const r = await MW.busy(MW.engine.call<any>({ op: 'curvesDetect', opts: o, layout: { turnDeg: MW.curveOpts.turnDeg, autoCorners: MW.curveOpts.autoCorners } }), 'Kurvenerkennung');
  if (MW.state.curves.length) MW.curveSnapshot();
  MW.state.curves = MW.state.curves.filter((c) => c.kind === 'Benutzer' || c.kind === 'Vorschlag'); MW.state.curveSel = null;
  for (const c of r.curves) MW.state.curves.push({ id: MW.state.nextCurve, name: `${MW.CURVE_NAME[c.kind as CurveView['kind']]} ${MW.state.nextCurve++}`, visible: true, ...c });
  await MW.updateLayout();
  const L = MW.state.layout!;
  MW.toast(tt('✔ {0} curves detected ({1}) · {2} patches, {3} 4-sided, {4} T-junctions · {5} s', r.curves.length, (['Kante', 'Tangente', 'Übergang'] as const).map((k) => `${r.curves.filter((c: any) => c.kind === k).length} ${MW.CURVE_NAME[k].toLowerCase()}`).join(', '), L.regions.length, L.foursided, L.tJunctions, ((performance.now() - t0) / 1000).toFixed(1)));
  MW.renderAll();
}

MW.curveAddPoint = function curveAddPoint(h: Hit) {
  const idx = MW.viewer.model!.geometry.index!.array as Uint32Array, P = MW.viewer.model!.geometry.getAttribute('position').array as Float32Array;
  let best = idx[3 * h.tri], bd = Infinity;
  for (let k = 0; k < 3; k++) { const v = idx[3 * h.tri + k]; const d = (P[3 * v] - h.point[0]) ** 2 + (P[3 * v + 1] - h.point[1]) ** 2 + (P[3 * v + 2] - h.point[2]) ** 2; if (d < bd) { bd = d; best = v; } }
  // Einrasten auf bestehende Kurvenknoten in der Nähe (T-Stoß)
  const snap = (MW.state.data!.diag / 150) ** 2;
  for (const c of MW.state.curves) for (const v of c.chain) { const d = (P[3 * v] - h.point[0]) ** 2 + (P[3 * v + 1] - h.point[1]) ** 2 + (P[3 * v + 2] - h.point[2]) ** 2; if (d < snap && d < bd) { bd = d; best = v; } }
  MW.curveDraft.push({ v: best, p: [P[3 * best], P[3 * best + 1], P[3 * best + 2]] });
  MW.renderScene(); MW.renderDialog(); MW.renderModeBar();
}

MW.curveFinish = async function curveFinish() {
  if (MW.curveDraft.length < 2) { MW.toast('Place at least two points on the mesh.'); return; }
  try {
    const r = await MW.busy(MW.engine.call<any>({ op: 'curvePath', verts: MW.curveDraft.map((d) => d.v) }));
    MW.curveSnapshot(); MW.state.curves.push({ id: MW.state.nextCurve, name: `${tt('Curve')} ${MW.state.nextCurve++}`, visible: true, ...r.curve });
    MW.curveDraft = []; await MW.updateLayout(); MW.toast(tt('✔ Curve created ({0} mm) – patches: {1}, 4-sided: {2}', r.curve.length.toFixed(1), MW.state.layout!.regions.length, MW.state.layout!.foursided));
  } catch (e: any) { MW.toast(tt('Error: {0}', e.message)); }
  MW.renderAll();
}

MW.curveDelete = async function curveDelete(id = MW.state.curveSel) {
  if (id == null) { MW.toast('Select a curve in the tree first.'); return; }
  MW.curveSnapshot(); MW.state.curves = MW.state.curves.filter((c) => c.id !== id); MW.state.curveSel = null; MW.cv.edit = null;
  await MW.updateLayout(); MW.renderAll();
}

MW.renderCurveOpts = function renderCurveOpts(d: HTMLElement) {
  d.innerHTML = `<h3>${tt('Curve network – options')}</h3><p class="note">${tt('Detection (edges, tangents, radius transitions), clean-up of small/loose curve pieces and corners of the patch layout.')}</p>
    ${MW.CURVE_OPT_DEF.map(([k, l, a, b, st, u]) => `<div class="row"><label style="flex:1">${tt(l)}</label><input type="number" data-co="${k}" min="${a}" max="${b}" step="${st}" value="${MW.curveOpts[k]}" style="width:5.5em"> <span class="sub">${u}</span></div>`).join('')}
    <div class="row"><label><input type="checkbox" id="co-auto" ${MW.curveOpts.autoCorners ? 'checked' : ''}> ${tt('Set corners on closed curves automatically')}</label></div>
    <div class="row"><button class="btn primary" id="co-run">⟳ ${tt('Detect again')}</button><button class="btn" id="co-lay">${tt('Layout only')}</button><button class="btn" id="co-exit">${tt('Close')}</button></div>`;
  d.querySelectorAll<HTMLInputElement>('[data-co]').forEach((i) => i.addEventListener('change', () => { const v = parseFloat(i.value); if (isFinite(v)) (MW.curveOpts as any)[i.dataset.co!] = v; }));
  d.querySelector<HTMLInputElement>('#co-auto')!.addEventListener('change', (e) => { MW.curveOpts.autoCorners = (e.target as HTMLInputElement).checked; });
  d.querySelector('#co-run')!.addEventListener('click', () => MW.detectCurvesUI());
  d.querySelector('#co-lay')!.addEventListener('click', async () => { await MW.busy(MW.updateLayout()); MW.renderAll(); });
  d.querySelector('#co-exit')!.addEventListener('click', () => MW.peExit());
}

MW.renderCurveSel = function renderCurveSel(d: HTMLElement, c: CurveView) {
  const E = (m: string, t: string, l: string) => `<button class="btn ${MW.cv.edit === m ? 'on primary' : ''}" data-ce="${m}" title="${t}">${l}</button>`;
  const hint: Record<string, string> = { insert: 'Tap on the curve to insert a control point there.', delpt: 'Tap on a control point to remove it.', split: 'Tap on the curve where it should be split.', join: 'Tap on the second curve; the nearest ends are joined across the mesh.' };
  d.innerHTML = `<h3>〰 ${esc(c.name)}</h3>${MW.kv([[tt('Type'), MW.CURVE_NAME[c.kind]], [tt('Length'), c.length.toFixed(2) + ' mm'], [tt('Control points'), String(c.ctrl.length)], [tt('Degree'), '3 (B-spline)'], [tt('Closed'), c.closed ? tt('yes') : tt('no')]] as any)}
    <p class="note">${MW.cv.edit ? tt(hint[MW.cv.edit]) : tt('Drag control points (white) – they snap onto the mesh.')}</p>
    <div class="row">${E('insert', tt('Insert control point'), '+ ' + tt('Point'))}${E('delpt', tt('Delete control point'), '− ' + tt('Point'))}${E('split', tt('Split curve'), '✂ ' + tt('Split'))}${E('join', tt('Join with another curve'), '⛓ ' + tt('Join'))}</div>
    <div class="row"><button class="btn" id="cv-del">✕ ${tt('Delete')}</button><button class="btn" id="cv-und" ${MW.cv.undo.length ? '' : 'disabled'}>↶ ${tt('Undo')}</button><button class="btn" id="cv-close">${tt('Done')}</button></div>`;
  d.querySelectorAll<HTMLButtonElement>('[data-ce]').forEach((b) => b.addEventListener('click', () => { MW.cv.edit = MW.cv.edit === b.dataset.ce ? null : (b.dataset.ce as any); MW.renderDialog(); MW.renderModeBar(); }));
  d.querySelector('#cv-del')!.addEventListener('click', () => MW.curveDelete(c.id));
  d.querySelector('#cv-und')!.addEventListener('click', () => MW.curveUndo());
  d.querySelector('#cv-close')!.addEventListener('click', () => MW.curveSelect(null));
}

MW.renderCurveDialog = function renderCurveDialog(d: HTMLElement) {
  const L = MW.state.layout;
  d.innerHTML = `<h3>${tt('Draw curve')}</h3><p class="note">${tt('Tap/click points on the mesh; they are connected along the shortest edge path, fitted as a cubic B-spline and placed on the mesh. Points near an existing curve snap to it (T-junction).')}</p>
    <div class="row"><b>${MW.curveDraft.length}</b>&nbsp;${tt('points placed')}</div>
    <div class="row"><button class="btn primary" id="cv-ok" ${MW.curveDraft.length > 1 ? '' : 'disabled'}>✔ ${tt('Create curve')}</button><button class="btn" id="cv-undo" ${MW.curveDraft.length ? '' : 'disabled'}>↶ ${tt('Point')}</button><button class="btn" id="cv-exit">${tt('Close')}</button></div>
    ${L ? `<h4>${tt('Patch layout')}</h4><div class="row"><span class="note">${tt('{0} curves · {1} nodes · {2} T-junctions · {3} patches · <b>{4}</b> 4-sided', MW.state.curves.length, L.nodes.length, L.tJunctions, L.regions.length, L.foursided)}</span></div>` : ''}`;
  d.querySelector('#cv-ok')?.addEventListener('click', () => MW.curveFinish());
  d.querySelector('#cv-undo')?.addEventListener('click', () => { MW.curveDraft.pop(); MW.renderAll(); });
  d.querySelector('#cv-exit')?.addEventListener('click', () => MW.peExit());
}
