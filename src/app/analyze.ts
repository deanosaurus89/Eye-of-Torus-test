import { esc } from '../core/html';
// UI module: analyze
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


/** Which analysis view a control gets: axis view, surface colour map, or none (dimensions). */
MW.ctrlAnalysisKind = function ctrlAnalysisKind(c: Control): 'axis' | 'form' | 'cpos' | null {
  const f = MW.state.features.find((x) => x.id === c.featureIds[0]); if (!f || !f.measured) return null;
  if (c.kind === 'Position' && isPattern(f)) return 'axis'; // bolt-circle pattern: axis view of every hole
  if (c.kind === 'Position' && (f.type === 'Kreis' || f.type === 'Langloch') && !isPattern(f) && c.datumIds?.length) return 'cpos'; // centre point in a Ø zone ⟂ aux plane
  if (!f.indices.length) return null;
  if ((f.type === 'Zylinder' || f.type === 'Kegel') && MW.AXIS_CTRL.includes(c.kind)) return 'axis';
  if ((isZoneControl(c.kind) || isDatumControl(c.kind)) && f.type !== 'Abstand' && f.type !== 'Winkel') return 'form';
  return null;
}

/** Axis analysis of one cylinder/cone for one control (or against its own fitted axis). */
MW.axisFor = function axisFor(f: FeatureView, C: Control | null): AxisAnalysis {
  const pts = MW.featPoints(f.id) ?? []; // same point sample as the Controls table → identical values
  if (C?.kind === 'Position' && C.datumIds?.length) {
    // the table evaluation (free DOF, datum shift, pattern CZ/SZ, Ⓜ/Ⓛ) gives per hole its nominal axis and permitted t → same in the view
    const r = evaluate(C, MW.featMap(), MW.ctx), mi = r.members?.findIndex((m) => m.fid === f.id) ?? -1;
    if (mi >= 0 && r.flag !== NOMINAL_MISSING) {
      const m = r.members![mi], many = r.members!.length > 1;
      const an = analyzeAxis(f.measured!, pts, { dir: m.dirW, point: m.nomW }, m.tol > 0 ? m.tol : null, 0,
        `${f.name} · ${kindName(C.kind)} → ${C.datumIds.map(MW.nameOf).join('|')}${many ? ` · ${tt('hole {0} of {1}', mi + 1, r.members!.length)}${mi === r.worst ? ' · ' + tt('worst margin') : ''}` : ''}${C.mod ? ` · ${tt('tol')} ${MW.fmt(C.tolUp, 4)} + ${tt('bonus')} ${MW.fmt(m.bonus, 4)} = ${MW.fmt(m.tol, 4)}` : ''} · ${tt('margin')} ${MW.sgn(m.margin, 4)}${r.flag === NOMINAL_UNCONFIRMED ? ` · ⚠ ${tt('Nominal unconfirmed')}` : ''}`);
      an.zone = m.dia; return an;
    }
  }
  const c = C && C.kind !== 'Geradheit Achse' && C.datumIds?.length ? C : null;
  // nominal axis from the full datum reference frame of the control (buildDRF: A|B|C); TED missing → direction only
  const DS = c ? c.datumIds!.map((i) => MW.state.features.find((x) => x.id === i)).filter((x): x is FeatureView => !!x?.measured) : [];
  const rb = c ? resolveBasic(c, f, DS, MW.ctx) : null, miss = !!rb?.missing.length;
  let nominal = c && DS.length ? axisNominal(c.kind, simulateDatums(DS, MW.ctx).feats, rb!.basic, f.measured!.normal, f, c.dia) : undefined;
  if (nominal && miss) nominal = { dir: nominal.dir };
  const an = analyzeAxis(f.measured!, pts, nominal, C && C.tolUp > 0 ? C.tolUp : null, 0,
    `${f.name}${C ? ` · ${kindName(C.kind)}${c ? ` → ${c.datumIds!.map(MW.nameOf).join('|')}` : ''}` : ` · ${tt('vs. fitted axis')}`}${miss ? ` · ⚠ ${tt('Nominal missing')}` : rb?.unconfirmed.length ? ` · ⚠ ${tt('Nominal unconfirmed')}` : ''}`);
  if (miss) { an.missing = true; an.tol = null; }
  else if (c?.kind === 'Position') {
    // the table value accounts for DOF the datums leave free, datum shift and Ⓜ/Ⓛ bonus → show the same zone and limit
    const r = evaluate(c, MW.featMap(), MW.ctx);
    if (r.measured != null) an.zone = r.measured;
    if (r.bonus && an.tol != null) { an.tol += r.bonus; an.label += ` · ${tt('bonus')} +${MW.fmt(r.bonus, 4)}`; }
  }
  if (C?.kind === 'Geradheit Achse') { an.colorBy = 'form'; an.zone = an.straightness; } // straightness control: zone = minimum-zone straightness
  return an;
}

/** Analyse exactly one control (form → colour map, axis-based → axis view). */
MW.analyzeControl = async function analyzeControl(cid: number, keepView = false) {
  const c = MW.state.controls.find((x) => x.id === cid); if (!c) return;
  const k = MW.ctrlAnalysisKind(c); if (!k) { MW.toast(tt('{0}: no analysis view for this control (dimension).', MW.ctrlTitle(c))); return; }
  MW.state.an.ctrl = cid; MW.state.sel = [...c.featureIds]; MW.state.selControl = cid;
  await MW.analyze(k, keepView, true);
}

/** Menu entries “Analyze …” for a feature: 0 controls → form deviation; 1 → that control; several → one entry each. */
MW.analyzeItems = function analyzeItems(f: FeatureView): [string, (() => void) | null][] {
  const cs = MW.state.controls.filter((c) => c.featureIds[0] === f.id && MW.ctrlAnalysisKind(c));
  if (!cs.length) return f.type === 'Abstand' ? [] : [[`◐ ${tt('Analyze form deviation')}`, () => { MW.state.an.ctrl = null; MW.state.sel = [f.id]; MW.analyze('form'); }]];
  return cs.map((c) => [`◐ ${tt('Analyze: {0}', controlLabel(c, f) + (c.datumIds?.length ? ` |${datumText(c, MW.featMap())}|` : ''))}`, () => MW.analyzeControl(c.id)] as [string, () => void]);
}

MW.analyze = async function analyze(kind: AnKind, keepView = false, fromControl = false) {
  if (!MW.state.data) { MW.toast(tt('Load a polygon model first.')); return; }
  if (!fromControl) MW.state.an.ctrl = null;
  if (!keepView) MW.state.an.derivePrev = null;
  // a fit mode without pending preview would hide the analysis panel – leave it
  if (MW.state.mode?.kind === 'con' && !MW.state.preview) MW.state.mode = null;
  if (MW.state.mode?.kind === 'fit' && !MW.state.preview) { MW.state.mode = null; MW.clearBrush(); MW.clearAuxHover(); MW.viewer.controls.enabled = true; MW.viewer.showCursor(null, 1); }
  const r = await MW.AN_SOURCES[kind]().catch((e) => { MW.toast(tt('Analysis failed: {0}', e.message)); return null; });
  if (!r) return;
  if (!keepView) MW.state.an.otherLabels = false; // entering Analyze: annotations of unrelated features hidden (restored on exit)
  MW.state.an.kind = kind; MW.state.an.res = r; MW.state.an.on = true; MW.pe.cmp = false;
  if (kind === 'axis' && r.axes?.length && !keepView) sideView(MW.viewer, r.axes);
  if (kind === 'cpos' && r.cpos && !keepView) { const d = r.cpos.dir, q = Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], k = q[0] * d[0] + q[1] * d[1] + q[2] * d[2], pp = [q[0] - k * d[0], q[1] - k * d[1], q[2] - k * d[2]];
    MW.viewer.focus(r.cpos.act as [number, number, number], Math.min(r.cpos.radius * 5, Math.max(r.cpos.tol, r.cpos.val, 1e-3) * Math.max(1, MW.state.an.axLoc) * 3), [d[0] + 0.45 * pp[0], d[1] + 0.45 * pp[1], d[2] + 0.45 * pp[2]]);
    // the Action Bar covers the lower middle: move the centre into the upper part of the view
    const cam = MW.viewer.camera as any; cam.updateMatrixWorld(); const e = cam.matrixWorld.elements, up = [e[4], e[5], e[6]], tg = MW.viewer.controls.target;
    const dist = cam.position.distanceTo(tg), sh = 0.25 * 2 * dist * Math.tan(((cam.fov ?? 45) * Math.PI) / 360);
    for (const o of [tg, cam.position]) { o.x -= up[0] * sh; o.y -= up[1] * sh; o.z -= up[2] * sh; } MW.viewer.controls.update(); }
  MW.renderAll();
}

MW.analyzeOff = function analyzeOff() { MW.state.an.on = false; MW.state.an.res = null; MW.state.an.ctrl = null; MW.state.an.derivePrev = null; MW.renderAll(); }

/** Form tolerance t of a single analysed feature (Form control), else null. */
MW.anTol = function anTol(r: AnResult): number | null {
  if (r.feats?.length !== 1) return null;
  const ac = MW.state.an.ctrl != null ? MW.state.controls.find((c) => c.id === MW.state.an.ctrl) : undefined; if (ac) return ac.tolUp > 0 ? ac.tolUp : null;
  const c = MW.state.controls.find((c) => c.kind === 'Form' && c.featureIds[0] === r.feats![0].id && c.tolUp > 0);
  return c ? c.tolUp : null;
}

/** Color scale (centre c, half range h). Default “zone”: centred on the mid of the form zone (ISO 1101 minimum zone),
 *  half range = zone width / 2, or t/2 if a form tolerance t exists (flatness 4 → ±2 around the zone mid). */
MW.anRange = function anRange(r: AnResult): { c: number; h: number } {
  const a = MW.state.an;
  let mx = -Infinity, mn = Infinity; for (const v of r.dev) { if (v > mx) mx = v; if (v < mn) mn = v; }
  if (!isFinite(mx)) return { c: 0, h: 1e-3 };
  let c = 0, h: number;
  if (a.center === 'zone') { c = (mx + mn) / 2; const t = MW.anTol(r); h = t != null ? t / 2 : (mx - mn) / 2; }
  else { c = a.center === 'custom' ? a.c0 : 0; const q = Array.from(r.dev, (v) => Math.abs(v - c)).sort((x, y) => x - y); h = q.length ? q[Math.min(q.length - 1, Math.floor(0.99 * q.length))] : 1e-3; }
  if (a.scale > 0) h = a.scale;
  return { c, h: Math.max(1e-4, h) };
}

/** Form exaggeration of the median line (bend around its own axis). 0 = automatic: largest bend ≈ 25 % of the radius. */
MW.axisExag = function axisExag(r: AnResult) {
  if (MW.state.an.axExag > 0) return MW.state.an.axExag;
  const z = Math.max(1e-6, ...r.axes!.map((x) => x.straightness / 2)), R = Math.min(...r.axes!.map((x) => x.radius));
  return Math.max(1, Math.round((0.25 * R) / z));
}

/** Optional 3D value labels of the axis analysis (zone, envelope, nominal). */
MW.axisLabels = function axisLabels(x: AxisAnalysis) {
  const L = MW.state.an.axLab, sh = x.planeN ? `∥ ${tt('2 planes')}` : 'Ø';
  return { zone: L.zone && x.tol ? `${tt('tolerance zone')} ${sh} ${MW.fmt(x.tol, 4)}` : '', req: L.zone && !x.missing ? `${tt('required')} ${sh} ${MW.fmt(x.zone, 4)}` : '',
    env: L.env && MW.state.an.axEnv ? `${tt('envelope')} Ø ${MW.fmt(x.straightness, 4)}` : '', nom: L.nom ? (x.mode === 'position' ? tt('nominal axis (TED, DRF)') : tt('nominal direction')) : '' };
}

MW.paintAnalysis = function paintAnalysis(): boolean {
  const a = MW.state.an, r = a.res;
  if (!a.on || !r || !MW.viewer.colors) return false;
  if (r.axes) {
    let el = document.getElementById('dev-legend'); if (!el) { el = document.createElement('div'); el.id = 'dev-legend'; MW.viewer.el.appendChild(el); }
    const fx = MW.axisExag(r), lx = Math.max(1, a.axLoc);
    el.innerHTML = `<b>${esc(r.label)}</b>` + r.axes.map((x) => `<small><b>${esc(x.label)}</b><br>${tt('tilt')} ${MW.fmt(x.tiltDeg, 4)}° · ${x.missing ? `<span class="st missing" title="${tt('Enter the TED in the panel below (or ⋯ → Use actual as nominal) to get the zone and OK/NOK')}">${tt('zone')}: ${tt('Nominal missing')}</span>` : `${MW.zoneShapeHTML(x)} · ${tt('required')} ${MW.fmt(x.zone, 4)}${x.tol != null ? ` / t ${MW.fmt(x.tol, 3)} ${x.zone <= x.tol ? '✔' : '✘'}` : ''}`}${x.mode === 'position' ? `<br>${tt('location offset')} Δ ${MW.fmt(x.offsetLen, 4)} mm` : ''}<br>${tt('median line: {0} sections · straightness Ø {1} (minimum zone)', x.centers.length, MW.fmt(x.straightness, 4))}</small>`).join('')
      + `<small>${tt('Median line at its true location; its bend is shown ×{0}.', fx)} ${lx > 1 ? `<b style="color:#1565c0">${tt('Location offset and zones shown ×{0} (not true scale).', lx)}</b>` : tt('Location and zones: true scale.')}</small>`
      + r.axes.slice(0, 1).map((x) => { const cs = axisColorScale(x), REF = { nominal: tt('distance from the nominal axis'), zone: tt('distance from the zone axis'), planes: tt('distance from the zone mid-plane'), form: tt('distance from the minimum-zone axis') };
        return `<small title="${tt('Median-line points and segments are coloured by their deviation: green = on the reference, red = at the zone boundary (t/2) or beyond')}">${tt('Colour')}: ${REF[cs.ref]}<div class="bar half"></div><div class="ticks"><span>0</span><span>${MW.fmt(cs.h / 2, 4)}</span><span>≥ ${MW.fmt(cs.h, 4)}${x.tol != null ? ' (t/2)' : ''}</span></div></small>`; }).join('')
      + `<small><span style="color:#555">━</span> ${tt('nominal axis')} · <span style="color:#2e9e3e">━</span><span style="color:#c62828">●</span> ${tt('median line (coloured)')} · <span style="color:#e57373">┅</span> ${tt('its axis')} · <span style="color:#1565c0">➝</span> ${tt('offset')} · <span style="color:#22aa44">▮</span> ${tt('tolerance')} · <span style="color:#ff8c1a">▮</span> ${tt('required zone')} · <span style="color:#8e44ad">◎</span> ${tt('envelope (min. zone)')}</small>`;
    return true;
  }
  if (r.cpos) {
    let el = document.getElementById('dev-legend'); if (!el) { el = document.createElement('div'); el.id = 'dev-legend'; MW.viewer.el.appendChild(el); }
    const v = r.cpos, lx = Math.max(1, a.axLoc);
    el.innerHTML = `<b>${esc(r.label)}</b><small>${tt('Position Ø')} <b>${MW.fmt(v.val, 4)}</b> · ${tt('permitted')} ${v.mod ? `${tt('tol')} ${MW.fmt(v.tol - v.bonus, 4)} + ${tt('bonus')} ${MW.fmt(v.bonus, 4)} = ` : ''}${MW.fmt(v.tol, 4)} · ${tt('offset')} ${MW.fmt(v.val / 2, 4)} ${v.flag ? `<span class="st missing">⚠ ${tt(v.flag)}</span>` : ''}</small>`
      + `<small>${tt('Only the fitted centre counts; zone = cylinder Øt ⟂ the auxiliary plane through the TED point.')} ${lx > 1 ? `<b style="color:#1565c0">${tt('Location offset and zones shown ×{0} (not true scale).', lx)}</b>` : tt('True scale.')}</small>`
      + `<small><span style="color:#555">━</span> ${tt('zone axis')} · <span style="color:#555">●</span> ${tt('nominal point')} · <span style="color:#c62828">●</span>/<span style="color:#2e9e3e">●</span> ${tt('actual centre')} · <span style="color:#2e9e3e">▮</span> ${tt('tolerance zone')} · <span style="color:#1565c0">➜</span> ${tt('offset')}</small>`;
    return true;
  }
  if (r.idx.length && r.idx[r.idx.length - 1] >= MW.viewer.colors.length / 3) { a.on = false; a.res = null; return false; }
  const { c, h } = MW.anRange(r);
  MW.viewer.paintScalar(r.idx, r.dev, h, a.steps, c);
  let mx = -Infinity, mn = Infinity, s2 = 0; for (const v of r.dev) { if (v > mx) mx = v; if (v < mn) mn = v; s2 += v * v; }
  let el = document.getElementById('dev-legend');
  if (!el) { el = document.createElement('div'); el.id = 'dev-legend'; MW.viewer.el.appendChild(el); }
  const t = MW.anTol(r), cls = a.steps > 0 ? tt('{0} classes of {1} mm', a.steps, MW.fmt((2 * h) / a.steps, 4)) : tt('continuous');
  el.innerHTML = `<b>${esc(r.label)} [mm]</b><div class="bar${a.steps ? ' stepped' : ''}"></div><div class="ticks"><span>${MW.sgn(c - h, 3)}</span><span>${MW.sgn(c, 3)}</span><span>${MW.sgn(c + h, 3)}</span></div>
    <small>${a.center === 'zone' ? (t != null ? tt('Centre = zone mid, ± t/2 (t = {0})', MW.fmt(t, 3)) : tt('Centre = zone mid, ± zone/2')) : tt('Centre = {0}', MW.sgn(c, 3))} · ${cls}</small>
    <small>${tt('max')} ${MW.sgn(mx, 4)} · ${tt('min')} ${MW.sgn(mn, 4)} · ${tt('zone')} ${MW.fmt(mx - mn, 4)} · σ ${MW.fmt(Math.sqrt(s2 / Math.max(1, r.dev.length)), 4)}</small>`;
  return true;
}

/** Active control in analysis mode: tolerance + TED editable live (recompute + redraw on change). */
MW.ctrlPanel = function ctrlPanel(): { html: string; bind: (el: HTMLElement) => void } {
  const c = MW.state.an.ctrl != null ? MW.state.controls.find((x) => x.id === MW.state.an.ctrl) : undefined; if (!c) return { html: '', bind: () => {} };
  const f = MW.state.features.find((x) => x.id === c.featureIds[0]);
  const ds = (c.datumIds ?? []).map((i) => MW.state.features.find((x) => x.id === i)).filter(Boolean) as FeatureView[];
  const r = evaluate(c, MW.featMap(), MW.ctx);
  const spec = f ? tedSpec(c, f, ds, MW.ctx) : [];
  const st = r.flag === NOMINAL_MISSING ? `<span class="st missing">${tt('Nominal missing')}</span>` : r.measured != null ? `<b>${MW.fmt(r.measured)}</b>${MW.bonusText(c, r)} ${MW.stHtml(r)}` : r.flag ? `<span class="st missing" title="${r.flag}">⚠ ${tt(r.flag)}</span>` : '';
  return {
    html: `<span class="an-ctrl" title="${tt('Active control – changes recompute the analysis immediately')}"><b>${esc(MW.ctrlTitle(c))}</b>
      <label>${isZoneControl(c.kind) ? tt('Tol') : tt('Tol+')} <input id="an-tol" inputmode="decimal" data-num="${isZoneControl(c.kind) ? 'abs' : 'signed'}" value="${c.tolUp}"></label>${c.datumIds?.length ? '<span data-dsl></span>' : ''}<span data-teds></span><span data-dia></span> ${st}${MW.membersHtml(c, r)}</span>`,
    bind: (el) => {
      const upd = () => { void MW.analyzeControl(c.id, true); };
      const t = el.querySelector<HTMLInputElement>('#an-tol'); if (t) t.onchange = () => { const v = parseNum(t.value) ?? NaN; if (isFinite(v)) { c.tolUp = isZoneControl(c.kind) ? Math.abs(v) : v; c.tolSrc = 'manual'; upd(); } };
      const dsl = el.querySelector('.an-ctrl [data-dsl]'); if (dsl && f) dsl.appendChild(MW.datumSlots(c, f, upd));
      const tz = el.querySelector('.an-ctrl [data-teds]'); if (tz) for (const t of spec) tz.appendChild(MW.tedEl(c, t, upd, true));
      if (tz) { const all = MW.tedConfirmAll(c, spec, upd); if (all) tz.appendChild(all); }
      const dz = el.querySelector('.an-ctrl [data-dia]'); if (dz && f && MW.diaInfo(c, f).applies) dz.appendChild(MW.diaButton(c, f, upd));
      if (dz && f && MW.modApplies(c, f)) dz.appendChild(MW.modButton(c, upd));
    } };
}

/** Parent feature for “Derive feature”: the analysed control's feature, or the single analysed feature. */
MW.deriveParent = function deriveParent(): FeatureView | undefined {
  const a = MW.state.an, C = a.ctrl != null ? MW.state.controls.find((c) => c.id === a.ctrl) : undefined;
  const id = C?.featureIds[0] ?? (a.ids.length === 1 ? a.ids[0] : a.res?.axes ? MW.state.sel.find((i) => MW.state.features.some((f) => f.id === i && (f.type === 'Zylinder' || f.type === 'Kegel'))) : undefined);
  return MW.state.features.find((f) => f.id === id && f.indices.length);
}

/** In Analyze: features whose annotations stay visible (analysed feature(s) + datum features of the control); null = all. */
MW.anFocusIds = function anFocusIds(): Set<number> | null {
  const a = MW.state.an; if (!a.on) return null;
  const C = MW.anControl();
  const ids = C ? [...C.featureIds, ...(a.otherLabels ? C.datumIds ?? [] : [])] : a.ids.length ? a.ids : MW.state.sel;
  return new Set(ids);
}

MW.deriveHtml = function deriveHtml(): string {
  const p = MW.deriveParent(), dv = p ? derivesFor(p.type) : [];
  if (MW.state.an.derivePrev) return `<span class="an-derive"><b>🔗 ${tt(DERIVES.find((d) => d.key === MW.state.an.derivePrev!.key)!.label)}</b><button class="btn primary" data-dv="add" title="${tt('Create the previewed geometry as a feature in the tree; it is recomputed automatically when the parent feature changes')}">＋ ${tt('Add to tree')}</button><button class="btn" data-dv="x" title="${tt('Discard the preview')}">✕</button></span>`;
  return `<button class="btn" data-dv="menu" ${dv.length ? '' : 'disabled'} title="${tt('Derive feature from Analyze: preview dependent geometry (flatness zone planes, derived median line as Polyline, minimum-zone axis) and add it to the tree')}">🔗 ${tt('Derive')}</button>`;
}

MW.bindDerive = function bindDerive(el: HTMLElement) {
  el.querySelectorAll<HTMLButtonElement>('[data-ol]').forEach((b) => (b.onclick = () => { MW.state.an.otherLabels = !MW.state.an.otherLabels; MW.renderAll(); }));
  el.querySelectorAll<HTMLButtonElement>('[data-dv]').forEach((b) => (b.onclick = (e) => {
    const p = MW.deriveParent(), a = MW.state.an; if (!p) return;
    if (b.dataset.dv === 'x') { a.derivePrev = null; MW.renderAll(); return; }
    if (b.dataset.dv === 'add') { MW.addDerived(a.derivePrev!.key, p); a.derivePrev = null; MW.renderAll(); return; }
    MW.showMenu((e as MouseEvent).clientX, (e as MouseEvent).clientY, derivesFor(p.type).map((d) => [tt(d.label), () => {
      try { a.derivePrev = { key: d.key, parent: p.id, fit: runDerive(d.key, p, MW.featPoints(p.id)) }; MW.renderAll(); } catch (er: any) { MW.toast(tt(er.message)); } }] as [string, () => void]));
  }));
}

/** Create a derived feature (method “Derived from Analyze”, chain icon, auto recompute). */
MW.addDerived = function addDerived(key: string, p: FeatureView) {
  const fit = runDerive(key, p, MW.featPoints(p.id)), t = fit.type, n = (MW.state.typeCount[t] = (MW.state.typeCount[t] ?? 0) + 1);
  const f: FeatureView = { id: MW.state.nextId++, name: `${typeName(t)} ${n}`, type: t, measured: fit, pointCount: 0, method: 'Abgeleitet', derived: { key, parent: p.id }, refs: [p.id],
    color: MW.state.colorMode === 'uniform' ? MW.state.uniformColor : MW.PALETTE[MW.state.features.length % MW.PALETTE.length], indices: new Uint32Array(0), candidates: [], src: new Uint32Array(0), fp: MW.defaultFp() } as FeatureView;
  MW.state.features.push(asNode(f)); MW.deriveSrc.set(f, { m: p.measured, P: MW.featPoints(p.id) });
  MW.toast(`✔ ${tt('{0} created', f.name)} (🔗 ${tt('derived from {0}', p.name)})`);
}

/** Compact bottom area of the axis/position analysis: value-label checkboxes + [Hide mesh][Transparent] side by side. */
MW.axViewRow = function axViewRow(cpos: boolean): string {
  const a = MW.state.an, L = a.axLab, cb = (k: keyof typeof L, lbl: string, tip: string) => `<label class="an-lab" title="${tip}"><input type="checkbox" data-lab="${k}" ${L[k] ? 'checked' : ''}> ${lbl}</label>`;
  return `<div class="an-labs"><span title="${tt('3D value labels (annotations) next to the drawn elements')}">🏷</span>${cb('zone', tt('Zone'), tt('Label the tolerance zone (green) with its shape and size, e.g. Ø 0.100, and the required zone of the actual axis (orange)'))}${cpos ? '' : cb('env', tt('Envelope'), tt('Label the envelope (purple minimum-zone cylinder around the median line) with its Ø = straightness of the axis'))}${cb('nom', tt('Nominal'), tt('Label the nominal (TED) axis/point, located in the datum reference frame (DRF triad)'))}${cb('dev', tt('Deviation'), tt('Label the location deviation (blue arrow nominal → actual)'))}</div>
    ${MW.otherLabelsHtml()}<div class="an-btm"><button data-a="hide" class="${a.axHide ? 'on' : ''}" title="${tt('Hide the polygon model so that only the analysis (median line, nominal axis, zones) is visible')}">▢ ${tt('Hide mesh')}</button><button data-a="trans" class="${MW.viewTrans.on ? 'on' : ''}" ${a.axHide ? 'disabled' : ''} title="${tt('Transparent model: one setting shared with the gear above the cube and Home › Options')}">◌ ${tt('Transparent')}</button><input id="an-trans" type="range" min="5" max="95" step="5" value="${MW.viewTrans.amt}" title="${tt('How transparent the data object is (5–95 %). Same value in Analyze, the gear above the cube and Home › Options.')}"></div>`;
}

MW.bindAxView = function bindAxView(el: HTMLElement) {
  el.querySelectorAll<HTMLInputElement>('[data-lab]').forEach((c) => (c.onchange = () => { MW.state.an.axLab[c.dataset.lab as 'zone'] = c.checked; MW.renderScene(); }));
}

MW.analysisSpec = function analysisSpec(): CtxSpec | null {
  const a = MW.state.an; if (!a.on || !a.res) return null;
  const cp = MW.ctrlPanel();
  if (a.res.cpos) return { title: `◐ ${tt('Circle position')}`, cls: 'an',
    controls: `${cp.html}<label title="${tt('Location exaggeration (×): magnifies the LOCATION error – the offset of the median line from the nominal (TED) axis, measured perpendicular to the nominal axis, is multiplied by this factor, and the tolerance zones are enlarged by the same factor, so ‘inside/outside the zone’ looks the same as at true scale. 1 = true scale; a blue note is shown when > 1.')}">${tt('Location offset')} × <input id="an-lx" class="an-n" type="number" min="1" step="10" value="${a.axLoc}"></label>
      ${MW.axViewRow(true)}`,
    bind: (el) => { cp.bind(el); MW.bindAxView(el); const lx = el.querySelector<HTMLInputElement>('#an-lx')!; lx.onchange = () => { const v = Number(lx.value.replace(',', '.')); if (isFinite(v) && v >= 1) { a.axLoc = v; MW.renderAll(); } };
      el.querySelectorAll<HTMLButtonElement>('button[data-a]').forEach((b) => (b.onclick = () => { if (b.dataset.a === 'hide') { a.axHide = !a.axHide; MW.renderAll(); } else if (b.dataset.a === 'zones') { a.axZones = !a.axZones; MW.renderAll(); } else MW.setViewTrans(!MW.viewTrans.on); }));
      MW.bindSharedTrans(el);
      el.querySelectorAll<HTMLButtonElement>('[data-ol]').forEach((b) => (b.onclick = () => { MW.state.an.otherLabels = !MW.state.an.otherLabels; MW.renderAll(); })); },
    cancel: { run: MW.analyzeOff, title: tt('Close analysis') } };
  if (a.res.axes) return { title: `◐ ${tt('Axis analysis')}`, cls: 'an',
    controls: `${cp.html}<label title="${tt('Form exaggeration (×): only the BEND of the derived median line is magnified – each section centre is moved away from the median line’s own best-fit axis, perpendicular to it, by (distance × factor). Its location and tilt stay true. Also scales the envelope Ø. 0 = automatic (largest bend ≈ 25 % of the radius).')}">${tt('Form bend')} × <input id="an-ax" class="an-n" type="number" min="0" step="10" value="${a.axExag}"></label>
      <label title="${tt('Location exaggeration (×): magnifies the LOCATION error – the offset of the median line from the nominal (TED) axis, measured perpendicular to the nominal axis, is multiplied by this factor, and the tolerance zones are enlarged by the same factor, so ‘inside/outside the zone’ looks the same as at true scale. 1 = true scale; a blue note is shown when > 1.')}">${tt('Location offset')} × <input id="an-lx" class="an-n" type="number" min="1" step="10" value="${a.axLoc}"></label>
      <button data-a="env" class="${a.axEnv ? 'on' : ''}" title="${tt('Show the envelope: the minimum-zone cylinder (purple) that encloses the derived median line; its Ø is the straightness of the axis')}">◎ ${tt('Envelope')}</button><button data-a="help" title="${tt('Explain the analysis settings')}">?</button>${MW.deriveHtml()}${MW.axViewRow(false)}`,
    bind: (el) => { cp.bind(el); MW.bindDerive(el); MW.bindAxView(el); const i = el.querySelector<HTMLInputElement>('#an-ax')!; i.onchange = () => { const v = Number(i.value.replace(',', '.')); if (isFinite(v) && v >= 0) { a.axExag = v; MW.renderAll(); } };
      const lx = el.querySelector<HTMLInputElement>('#an-lx')!; lx.onchange = () => { const v = Number(lx.value.replace(',', '.')); if (isFinite(v) && v >= 1) { a.axLoc = v; MW.renderAll(); } };
      el.querySelectorAll<HTMLButtonElement>('button[data-a]').forEach((b) => (b.onclick = () => { if (b.dataset.a === 'help') MW.showDocs('analyze'); else if (b.dataset.a === 'hide') { a.axHide = !a.axHide; MW.renderAll(); } else if (b.dataset.a === 'zones') { a.axZones = !a.axZones; MW.renderAll(); } else if (b.dataset.a === 'env') { a.axEnv = !a.axEnv; MW.renderAll(); } else if (b.dataset.a === 'trans') MW.setViewTrans(!MW.viewTrans.on); }));
      MW.bindSharedTrans(el); },
    cancel: { run: MW.analyzeOff, title: tt('Close analysis') } };
  return {
    title: `◐ ${tt('Analyze')}`, cls: 'an',
    controls: `${cp.html}<label title="${tt('Centre of the color scale. Zone mid (default, ISO 1101): green = middle of the form zone; 0 = fitted element; custom = your value')}">${tt('Centre')} <select id="an-cm"><option value="zone" ${a.center === 'zone' ? 'selected' : ''}>${tt('Zone mid')}</option><option value="zero" ${a.center === 'zero' ? 'selected' : ''}>0</option><option value="custom" ${a.center === 'custom' ? 'selected' : ''}>${tt('Custom')}</option></select></label>
      ${a.center === 'custom' ? `<input id="an-c0" data-num="signed" type="number" step="0.001" value="${a.c0}" inputmode="decimal" title="${tt('Custom centre [mm]')}" style="width:70px">` : ''}
      <label title="${tt('Half range of the color scale ± [mm] around the centre. 0 = automatic: zone/2, or t/2 if a form tolerance exists')}">${tt('Range ±')} <input id="an-sc" type="number" min="0" step="0.01" value="${a.scale}" inputmode="decimal"></label>
      <label title="${tt('Color classes: the colour scale is split into this many equal bands. Example: 10 classes over ±0.05 mm (range 0.1 mm) = bands of 0.01 mm. 0 = continuous gradient. Blue = below, green = middle, red = above.')}">${tt('Classes')} <input id="an-st" type="number" min="0" max="40" step="1" value="${a.steps}"></label>
      <button data-a="whisk" class="${a.whisk ? 'on' : ''}" ${a.res.dir ? '' : 'disabled'} title="${tt('Deviation arrows: one colored arrow per point along the surface normal, length = deviation × exaggeration')}">➚ ${tt('Arrows')}</button>
      <label title="${tt('Exaggeration: arrow length = deviation × this factor (deviations are often µm, invisible at 1×)')}">× <input id="an-ex" type="number" min="1" step="10" value="${a.exag}"></label>
      <button data-a="zones" class="${a.zones ? 'on' : ''}" ${a.kind === 'form' ? '' : 'disabled'} title="${tt('Show the bounding surfaces of the form zone (ISO 1101), e.g. two parallel planes for flatness, two coaxial cylinders for cylindricity')}">▤ ${tt('Zone')}</button>
      <button data-a="trans" class="${MW.viewTrans.on ? 'on' : ''}" title="${tt('Transparent model: one setting shared with the gear above the cube and Home › Options')}">◌ ${tt('Transparent')}</button><input id="an-trans" type="range" min="5" max="95" step="5" value="${MW.viewTrans.amt}" title="${tt('How transparent the data object is (5–95 %). Same value in Analyze, the gear above the cube and Home › Options.')}">
      <button data-a="help" title="${tt('Explain the analysis settings')}">?</button>${MW.otherLabelsHtml()}${MW.deriveHtml()}`,
    bind: (el) => {
      cp.bind(el); MW.bindDerive(el);
      const num = (id: string, f: (v: number) => void, neg = false) => { const i = el.querySelector<HTMLInputElement>(id); if (!i) return; i.onchange = () => { const v = Number(i.value.replace(',', '.')); if (isFinite(v) && (neg || v >= 0)) { f(v); MW.renderScene(); } }; };
      num('#an-sc', (v) => (a.scale = v)); num('#an-st', (v) => (a.steps = Math.round(v))); num('#an-ex', (v) => (a.exag = Math.max(1, v))); num('#an-c0', (v) => (a.c0 = v), true);
      const cm = el.querySelector<HTMLSelectElement>('#an-cm')!; cm.onchange = () => { a.center = cm.value as any; MW.renderAll(); };
      el.querySelectorAll<HTMLButtonElement>('button[data-a]').forEach((b) => (b.onclick = () => {
        const k = b.dataset.a;
        if (k === 'help') { MW.showDocs('analyze'); return; }
        if (k === 'whisk') { a.whisk = !a.whisk; if (a.whisk && a.res && a.res.dev.length > 1e6) MW.toast(tt('{0} points – more than 1 million: arrows are thinned out to 4000 for display speed', a.res.dev.length.toLocaleString())); }
        else if (k === 'zones') a.zones = !a.zones; else if (k === 'trans') { MW.setViewTrans(!MW.viewTrans.on); return; } MW.renderAll();
      }));
      MW.bindSharedTrans(el);
    },
    cancel: { run: MW.analyzeOff, title: tt('Close analysis') },
  };
}

/** Axis analysis button: unambiguous – one axis control of the selected cylinder/cone → that one; several → pick; none → vs. fitted axis. */
MW.axisButton = function axisButton(e: MouseEvent) {
  const f = MW.state.features.find((x) => MW.state.sel.includes(x.id) && (x.type === 'Zylinder' || x.type === 'Kegel')) ?? MW.state.features.find((x) => !MW.state.hidden.has(x.id) && (x.type === 'Zylinder' || x.type === 'Kegel'));
  const cs = f ? MW.state.controls.filter((c) => c.featureIds[0] === f.id && MW.ctrlAnalysisKind(c) === 'axis') : [];
  if (cs.length === 1) { void MW.analyzeControl(cs[0].id); return; }
  if (cs.length > 1) { MW.showMenu(e.clientX, e.clientY, cs.map((c) => [MW.ctrlTitle(c), () => void MW.analyzeControl(c.id)] as [string, () => void])); return; }
  if (f) MW.state.sel = [f.id]; void MW.analyze('axis');
}

/** Analyze ribbon: control picker (all analysable controls). */
MW.renderAnPicker = function renderAnPicker() {
  const sel = document.getElementById('an-ctrl') as HTMLSelectElement | null; if (!sel) return;
  const cs = MW.state.controls.filter((c) => MW.ctrlAnalysisKind(c));
  sel.innerHTML = cs.length ? cs.map((c) => `<option value="${c.id}" ${MW.state.an.ctrl === c.id || MW.state.selControl === c.id ? 'selected' : ''}>${MW.ctrlAnalysisKind(c) === 'axis' ? '⌀ ' : '◐ '}${esc(MW.ctrlTitle(c))}</option>`).join('') : `<option value="">${tt('No analysable controls yet')}</option>`;
  (MW.$('#btn-an-ctrl') as HTMLButtonElement).disabled = !cs.length;
}

/** Table: how each datum reference frame of the controls was simulated (method, shift/tilt vs. least squares). */
MW.showDatumInfo = function showDatumInfo() {
  const fm = MW.featMap(), seqs = new Map<string, Feature[]>();
  for (const c of MW.state.controls) { const ds = (c.datumIds ?? []).map((i) => fm.get(i)).filter((d): d is Feature => !!d?.measured && !!d.datum); if (ds.length) seqs.set(ds.map((d) => d.id).join('|'), ds); }
  for (const f of MW.state.features) if (f.datum && f.measured && ![...seqs.values()].some((s) => s[0].id === f.id)) seqs.set(String(f.id), [f]);
  const rows = [...seqs.values()].map((ds) => { const { info } = simulateDatums(ds, MW.ctx); return ds.map((d, i) => `<tr><td>${i === 0 ? esc(ds.map((x) => x.datum).join('|')) : ''}</td><td><b>${esc(d.datum)}</b> ${['primary', 'secondary', 'tertiary'][i] ? tt(['primary', 'secondary', 'tertiary'][i]) : ''}</td><td>${esc(d.name)}</td><td>${tt(info[i].method)}</td><td>${MW.fmt(info[i].shift, 4)}</td><td>${MW.fmt(info[i].tilt, 4)}</td></tr>`).join(''); }).join('');
  const el = MW.$('#help-view'); el.classList.remove('hidden');
  el.innerHTML = `<div class="rv-head"><b>ⓘ ${tt('Datum simulation')}</b> · ${MW.state.opts.datumAssoc === 'lsq' ? tt('Least squares (Gauss)') : tt('ISO 5459 (contact)')}<span style="flex:1"></span><button class="btn" data-doc-link title="${tt('Explain the datum simulation')}">?</button><button class="btn" id="hv-close" title="${tt('Close')}">✕</button></div>
    <div class="rv-body"><table class="tbl"><thead><tr><th>${tt('DRF')}</th><th>${tt('Datum')}</th><th>${tt('Feature')}</th><th>${tt('Association')}</th><th title="${tt('Distance of the simulated datum from the least-squares fit (along the normal for planes, radial for axes)')}">${tt('Shift')} [mm]</th><th title="${tt('Angle between the simulated datum and the least-squares fit')}">${tt('Tilt')} [°]</th></tr></thead><tbody>${rows || `<tr><td colspan="6">${tt('No datums defined yet.')}</td></tr>`}</tbody></table></div>`;
  (MW.$('#hv-close') as HTMLButtonElement).onclick = () => el.classList.add('hidden');
  (el.querySelector('[data-doc-link]') as HTMLButtonElement).onclick = () => MW.showDocs('drf');
}
