// UI module: constructui
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.
import { registerPickTool, installPickMode, pickModeActive } from '../ui/pickmode';

import { pickGesture } from '../ui/pointertap';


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
import { nearestTriangleVertex } from '../core/vertsnap';
import { coneFromPicks, cylinderFromPicks, pickGuide, slotFromPicks } from '../core/pickfit';
import { snapToCadEdges } from '../core/cadsnap';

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
import { displayedAngle, angleVariantLabel, angleVariantOf, type AngleVariant } from '../core/anglevar';
import { esc } from '../core/html';

import type { LabelSpec } from '../overlay';

import { ICON } from '../icons';

import { CONSTRUCTIONS, CON_OUTS, Construction, accepts, conByKey, constructionIsNominal, constructionSide, constructionsFor, geometryForSide, parentFit, recomputeOrder, runConstruction, slotFor } from '../core/construct';

import { CSys, Axis, Frame, computeCSys, newCSys, toLocal as csLocal, dirLocal as csDir, usableAs, suggestOrigin, nextEmptyField, rotate90, smartAxis } from '../core/csys';

import { NurbsParams, evalSurface, fitFreeform, insideTrim, toIGES, toJSON, toSTEP } from '../core/nurbs';

import { creationSide, explicitSurfaceMiss, explicitSurfaceRejected, nominalAtPointer, nominalFromCad, nominalOnCad, nominalReexParams, nearerTarget, samplePositions, type SideMode, type TessFace } from '../core/cadnominal';

import { edgeWindowMm } from '../ui/cadpick';
import type { FitMode, DimComp, DistMode, ConMode, AnchorMode, Mode, FitParamsUI, FeatureView, PreviewAux, Preview, V3, CurveView, PeTool, SampleInfo, AnKind, CposView, AnResult, DialogProvider, PointMark, CsField } from './types';
import { MW } from './mw';




// ------------------------------------------------------------------ Constructed features
// Method "Construction": the feature is computed from parent features (see core/construct.ts) and recomputed when a
// parent changes (recomputeDistances handles all derived features in dependency order). Chain icon 🔗 in the tree.
MW.startConstruct = function startConstruct(out: GeomType, key?: string) {
  if (!MW.state.data && !MW.state.features.some((f) => f.measured || f.soll?.fit)) { MW.toast(tt('Import a model and create features first.')); return; }
  const list = constructionsFor(out); if (!list.length) { MW.toast(tt('{0} cannot be constructed.', typeName(out))); return; }
  MW.pe.tool = null; MW.state.csEdit = null;
  const c = (key ? conByKey(key) : null) ?? (MW.state.mode?.kind === 'con' && MW.state.mode.out === out ? conByKey(MW.state.mode.key)! : list[0]);
  MW.syncSideToData();
  MW.state.mode = { kind: 'con', out, key: c.key, refs: [], slot: 0, params: Object.fromEntries((c.params ?? []).map((p) => [p.key, p.def])) };
  // prefill from the tree selection where the types fit
  for (const id of MW.state.sel) { const f = MW.state.features.find((x) => x.id === id); const s = slotFor(c, MW.state.mode.refs.length); if (f && s && accepts(s, f.type) && (featureBuilderHost(localStorage.getItem('mw3d-fb-layout')) !== 'dialog' || geometryForSide(f, MW.state.opts.side, false))) MW.state.mode.refs.push(id); }
  MW.state.mode.slot = MW.state.mode.refs.length; MW.state.preview = null; MW.clearBrush(); if (out === 'Winkel') MW.proposeDimPlane(false); MW.updateConPreview();
  if (featureBuilderHost(localStorage.getItem('mw3d-fb-layout')) === 'dialog') { setPaneOpen('dialog', true); MW.togglePanel('dialog', true); }
  else { setPaneOpen('dialog', true); MW.togglePanel('dialog', !MW.isPhone()); }
  MW.renderAll();
}

MW.setConstruction = function setConstruction(key: string) {
  const m = MW.state.mode as ConMode, c = conByKey(key)!; const keep = m.refs.filter((id, i) => { const f = MW.state.features.find((x) => x.id === id), s = slotFor(c, i); return f && s && accepts(s, f.type); });
  MW.state.mode = { ...m, key, refs: keep as number[], slot: keep.length, params: Object.fromEntries((c.params ?? []).map((p) => [p.key, m.params[p.key] ?? p.def])) };
  MW.updateConPreview(); MW.renderAll();
}

MW.conPick = function conPick(id: number) {
  const m = MW.state.mode as ConMode, c = conByKey(m.key)!, f = MW.state.features.find((x) => x.id === id); if (!f) return;
  let s = slotFor(c, m.slot);
  if (!s && c.slots.length) { m.slot = c.slots.length - 1; s = slotFor(c, m.slot); }
  if (!s) { MW.status(tt('All inputs are set – ✓ to create, or remove one first.')); return; }
  if (featureBuilderHost(localStorage.getItem('mw3d-fb-layout')) === 'dialog' && !geometryForSide(f, MW.state.opts.side, false)) {
    MW.toast(MW.state.opts.side === 'soll' ? tt('{0} has no nominal geometry.', f.name) : tt('{0} has no measured geometry.', f.name)); return;
  }
  if (!accepts(s, f.type)) { MW.toast(tt('{0} cannot be used as “{1}”.', typeName(f.type), tt(s.label))); return; }
  if (m.refs.includes(id)) { MW.toast(tt('{0} is already used.', f.name)); return; }
  m.refs[m.slot] = id; m.slot = m.refs.findIndex((r) => r == null); if (m.slot < 0) m.slot = m.refs.length;
  if (!slotFor(c, m.slot) && m.slot >= c.slots.length && !c.multi) m.slot = m.refs.length;
  MW.updateConPreview();
  if (MW.state.preview && MW.isPhone()) { MW.togglePanel('dialog', false); MW.togglePanel('table', false); }
  MW.renderAll();
}

MW.updateConPreview = function updateConPreview() {
  const m = MW.state.mode as ConMode; MW.conError = '';
  const parents = m.refs.filter((x) => x != null).map((id) => MW.state.features.find((f) => f.id === id)).filter((f): f is FeatureView => !!f);
  const dialog = featureBuilderHost(localStorage.getItem('mw3d-fb-layout')) === 'dialog';
  const side: 'soll' | 'ist' = dialog ? MW.state.opts.side : (constructionIsNominal(parents) ? 'soll' : 'ist');
  const ps = parents.map((f) => geometryForSide(f, side, !dialog));
  const c = conByKey(m.key)!, need = c.slots.length + (c.multi?.min ?? 0);
  if (parents.length && ps.some((x) => !x)) {
    MW.state.preview = null;
    MW.conError = side === 'soll' ? tt('Pick features that have nominal geometry.') : tt('Pick features that have measured geometry.');
    return;
  }
  if (ps.length < need || ps.some((x) => !x)) { MW.state.preview = null; if (m.out === 'Winkel' && !m.planeId) MW.proposeDimPlane(false); return; }
  try {
    MW.state.preview = { fit: runConstruction(m.key, ps as FitResult[], m.params), indices: new Uint32Array(0), candidates: [], method: 'Konstruiert', refs: m.refs.filter((x) => x != null) as number[], role: side };
    if (m.out === 'Winkel' && MW.state.preview.fit.normal) m.plane = [...MW.state.preview.fit.normal] as V3;
  }
  catch (e: any) { MW.state.preview = null; MW.conError = tt(e.message); }
}

MW.conStats = function conStats(fit: FitResult): string {
  const rows: [string, string][] = [];
  if (fit.type === 'Winkel') { const variant = MW.state.mode?.kind === 'con' ? angleVariantOf(MW.state.mode) : 'acute'; const shown = displayedAngle(fit.angle ?? 0, variant, !!(MW.state.mode?.kind === 'con' && MW.state.mode.flip)); rows.push([tt(angleVariantLabel(variant)), MW.fmt(shown, 4) + '°']); }
  if (fit.pattern) rows.push([tt('Holes'), String(fit.pattern.n)], [tt('Pitch'), MW.fmt(fit.pattern.pitch, 3) + '°'], [tt('Pitch deviation'), MW.fmt(fit.pattern.pitchDev, 4) + '°']);
  if (fit.diameter != null && fit.type !== 'Winkel') rows.push(['Ø', MW.fmt(fit.diameter, 4)]);
  if (fit.form) rows.push([FORM_NAME[fit.type] ?? tt('Form'), MW.fmt(fit.form, 4)]);
  if (fit.type !== 'Winkel') { const fr = MW.activeFrame(), C = fr ? csLocal(fr, fit.center) : fit.center; rows.push(['X Y Z', C.map((v) => MW.fmt(v, 3)).join(' ')]); }
  return rows.map(([k, v]) => `<span class="cp-kv"><small>${k}</small><b>${v}</b></span>`).join('');
}

/** Keep the Dialog and the creation panel on the wedge the preview is showing. */
MW.syncAngleChoice = function syncAngleChoice() {
  const m = MW.state.mode;
  if (m?.kind !== 'con' || m.out !== 'Winkel') return;
  const v = angleVariantOf(m);
  document.querySelectorAll<HTMLButtonElement>('[data-ang]').forEach((b) => {
    const k = b.dataset.ang;
    const on = k === 'flip' ? !!m.flip : k === 'acute' ? v === 'acute' : k === 'supp' ? v === 'supplement' : v === 'explement';
    b.classList.toggle('on', on);
  });
};

MW.angleSeg = function angleSeg(src: { supplement?: boolean; variant?: AngleVariant; flip?: boolean }): string {
  const v = angleVariantOf(src);
  return `<span class="cp-seg" title="${tt('Acute is the measured angle. 180−x is the adjacent angle. 360−x is the long way around that angle. Flip on 360−x switches to 360−(180−x) and ticks that check feature. The drawing, the value and the ticked check feature stay the same after saving.')}"><button type="button" data-ang="acute" class="${v === 'acute' ? 'on' : ''}">${tt('Acute')}</button><button type="button" data-ang="supp" class="${v === 'supplement' ? 'on' : ''}">${tt('180−x')}</button><button type="button" data-ang="exp" class="${v === 'explement' ? 'on' : ''}">${tt('360−x')}</button><button type="button" data-ang="flip" class="${src.flip ? 'on' : ''}">${tt('Flip side')}</button></span>`;
}
MW.bindAngleSeg = function bindAngleSeg(el: ParentNode, get: () => { supplement?: boolean; variant?: AngleVariant; flip?: boolean }, set: (p: { supplement?: boolean; variant?: AngleVariant; flip?: boolean }) => void) {
  el.querySelectorAll<HTMLButtonElement>('[data-ang]').forEach((b) => (b.onclick = () => {
    const cur = get(), k = b.dataset.ang;
    const next = { ...cur } as typeof cur & { sector?: number };
    delete next.sector;
    if (MW.state.mode?.kind === 'con' && (k === 'acute' || k === 'supp' || k === 'exp')) { MW.state.mode.expLock = k === 'exp'; MW.state.mode.sector = undefined; }
    if (k === 'acute') set(Object.assign(next, { variant: 'acute' as AngleVariant, supplement: false, flip: false, sector: undefined }));
    else if (k === 'supp') set(Object.assign(next, { variant: 'supplement' as AngleVariant, supplement: true, flip: false, sector: undefined }));
    else if (k === 'exp') set(Object.assign(next, { variant: 'explement' as AngleVariant, supplement: false, flip: false, sector: undefined }));
    else set(Object.assign(next, { flip: !cur.flip, sector: undefined }));
    MW.renderAll();
  }));
}

MW.conSpec = function conSpec(m: ConMode): CtxSpec {
  const c = conByKey(m.key)!, p = MW.state.preview;
  const n = Math.max(c.slots.length + (c.multi?.min ?? 0), m.refs.length + (c.multi ? 1 : 0));
  const chips = Array.from({ length: n }, (_, i) => { const s = slotFor(c, i)!, id = m.refs[i];
    return `<button data-cslot="${i}" class="cp-chip ${m.slot === i ? 'on' : ''}" title="${tt(s.label)}">${i + 1}: ${id != null ? esc(MW.nameOf(id)) : tt(s.label) + ' …'}</button>`; }).join('');
  const opts = constructionsFor(m.out).map((x) => `<option value="${x.key}" ${x.key === m.key ? 'selected' : ''}>${tt(x.label)}</option>`).join('');
  return {
    title: `🔗 ${tt('Construct')} ${typeName(m.out)}`,
    controls: `<select id="cp-con">${opts}</select>${chips}${m.out === 'Winkel' ? MW.angleSeg(m) : ''}`,
    stats: (p ? MW.conStats(p.fit) : `<span class="cp-hint">${MW.conError ? '⚠ ' + MW.conError : tt('Pick: {0}', tt(slotFor(c, m.slot)?.label ?? ''))}</span>`)
      + (m.out === 'Winkel' && p ? `<span class="cp-hint">${tt('Click to create · drag to move label/anchor · Enter')}</span>` : ''),
    bind: (el) => {
      el.querySelector<HTMLSelectElement>('#cp-con')!.onchange = (e) => MW.setConstruction((e.target as HTMLSelectElement).value);
      el.querySelectorAll<HTMLButtonElement>('[data-cslot]').forEach((b) => (b.onclick = () => { m.slot = Number(b.dataset.cslot); MW.renderAll(); }));
      if (m.out === 'Winkel') MW.bindAngleSeg(el, () => m, (p: { supplement?: boolean; variant?: AngleVariant; flip?: boolean }) => Object.assign(m, p));
    },
    ok: { run: MW.commitPreview, disabled: !p, title: tt('Create feature (Enter)') },
    undo: { run: () => { if (m.refs.length) { m.refs.pop(); m.slot = m.refs.length; MW.updateConPreview(); MW.renderAll(); } }, disabled: !m.refs.length, title: tt('Remove last input') },
    cancel: { run: MW.stopMode, title: tt('Exit (Esc)') },
  };
}

/** Method choice shown at the top of the create dialogs. Circle, slot, line and polyline share one row. */
MW.methodSeg = function methodSeg(out: GeomType | 'auto' | 'Abstand', cur: 'mesh' | 'con' | 'anchor') {
  const row = nominalMethodRow(out, { con: out !== 'auto' && out !== 'Abstand' && constructionsFor(out as GeomType).length > 0, anchor: MW.ANCHOR_N[out as GeomType] != null });
  const meshOn = cur === 'mesh' && MW.state.opts.side !== 'soll';
  const cadOn = cur === 'mesh' && MW.state.opts.side === 'soll';
  const title: Record<string, string> = {
    mesh: out === 'Abstand' ? tt('Distance between two existing features') : out === 'Linienzug' ? tt('A polyline has no nominal on the polygon model. Use From CAD, or derive it in Analyze.') : tt('Fit the feature to mesh points (click & grow or brush)'),
    con: tt('Construct from other features (intersection, axis, mid plane …)'),
    anchor: MW.ANCHOR_N[out as GeomType] ? tt('From points: each click snaps to a mesh vertex. Minimum {0}.', MW.ANCHOR_N[out as GeomType]!) : tt('Not available for this type'),
    cad: tt('Nominal from the CAD model (analytic face or edge). The scan is not used until you extract the actual.'),
    derive: tt('Analyze a cylinder/cone (axis view), then 🔗 Derive › Derived median line (Polyline).'),
  };
  const text: Record<string, string> = {
    mesh: out === 'Abstand' ? tt('Between features') : tt('From polygon model'),
    con: `🔗 ${tt('Construction')}`,
    anchor: `📍 ${tt('From points')}`,
    cad: out === 'Abstand' ? tt('From CAD reference (later)') : tt('From CAD'),
    derive: `🔗 ${tt('Derived from Analyze')}`,
  };
  const on = (key: string) => key === 'mesh' ? meshOn : key === 'con' ? cur === 'con' : key === 'anchor' ? cur === 'anchor' : key === 'cad' ? cadOn : false;
  return `<div class="row method-seg"><span class="cp-seg seg" role="radiogroup">`
    + row.map((r) => `<button data-meth="${r.key}" class="${on(r.key) ? 'on' : ''}" ${r.enabled ? '' : 'disabled'} title="${title[r.key]}">${text[r.key]}</button>`).join('')
    + `</span></div>`;
}

MW.bindMethodSeg = function bindMethodSeg(d: HTMLElement, out: GeomType | 'auto' | 'Abstand') {
  d.querySelectorAll<HTMLButtonElement>('[data-meth]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.meth;
    if (k === 'derive') { (document.querySelector('.tab[data-tab="analyze"]') as HTMLButtonElement)?.click(); MW.toast(tt('Analyze a cylinder/cone (axis view), then 🔗 Derive › Derived median line (Polyline).')); return; }
    if (k === 'cad') { MW.startFitMode(out === 'auto' || out === 'Winkel' ? 'auto' : out as GeomType, 'soll'); return; }
    if (k === 'mesh' && out === 'Linienzug') { MW.status(tt('A polyline has no nominal on the polygon model. Use From CAD, or derive it in Analyze.')); return; }
    if (k === 'mesh') MW.state.opts.side = 'ist';
    if (k === 'con') MW.startConstruct(out as GeomType); else if (k === 'anchor') MW.startAnchor(out as GeomType | 'Abstand');
    else if (out === 'Abstand') MW.startDistanceMode(); else MW.startFitMode(out === 'Winkel' ? 'auto' : out);
  }));
}

MW.startAnchor = function startAnchor(out: GeomType | 'Abstand', src: 'mesh' | 'cad' = 'mesh') {
  if (src === 'cad' && !cad.faces.length) { MW.status(tt('Open a STEP or IGES model first.')); return; }
  if (src === 'mesh' && !MW.state.data) { MW.status('Please load a polygon model first.'); return; }
  if (!MW.ANCHOR_N[out]) { MW.status(tt('Pick on model needs a point, line, plane, circle, sphere, cylinder or cone.')); return; }
  MW.pe.tool = null; MW.state.mode = { kind: 'anchor', out, src, pts: [], nrm: [], vi: [] }; MW.state.preview = null; MW.clearBrush(); MW.viewer.showSnap(null); MW.renderAll();
  MW.status(pickGuide(out, 0));
  if (MW.isPhone()) MW.togglePanel('dialog', true);
}

function pushPick(point: Vec3, normal: Vec3, vi = -1) {
  const m = MW.state.mode as AnchorMode;
  if (vi >= 0 && m.vi?.includes(vi)) return;
  if (m.pts.some((q) => Math.hypot(q[0] - point[0], q[1] - point[1], q[2] - point[2]) < 1e-6)) return;
  m.pts.push(point); m.nrm.push(normal); (m.vi ??= []).push(vi);
  MW.updateAnchorPreview(); MW.renderAll();
  MW.status(pickGuide(m.out, m.pts.length));
}

MW.anchorPick = function anchorPick(h: Hit) {
  const m = MW.state.mode as AnchorMode;
  let point = [...h.point] as Vec3;
  let normal = [...h.normal] as Vec3;
  let vi: number | undefined;
  if (h.tri >= 0 && MW.viewer?.model) {
    const g = MW.viewer.model.geometry;
    const pos = g.getAttribute('position')?.array as ArrayLike<number> | undefined;
    const idx = g.index?.array as ArrayLike<number> | undefined;
    if (pos && idx) {
      const snap = nearestTriangleVertex(pos, idx, h.tri, h.point);
      if (snap) {
        point = snap.point;
        vi = snap.index;
        const na = g.getAttribute('normal')?.array as ArrayLike<number> | undefined;
        if (na && 3 * snap.index + 2 < na.length) {
          const nn: Vec3 = [na[3 * snap.index], na[3 * snap.index + 1], na[3 * snap.index + 2]];
          if (nn[0] * nn[0] + nn[1] * nn[1] + nn[2] * nn[2] > 1e-8) normal = nn;
        }
      }
    }
  }
  pushPick(point, normal, vi ?? -1);
}

MW.anchorPickCad = function anchorPickCad(h: { id: number; p: V3; normal: V3 }) {
  const face = cad.faces[h.id];
  const tol = Math.max(1.2, MW.edgeTol(false) * 0.5);
  const snap = snapToCadEdges(h.p, face?.geom?.edges ?? [], tol);
  const point = (snap?.point ?? h.p) as Vec3;
  const normal = (snap?.normal ?? face?.geom?.normal ?? h.normal) as Vec3;
  pushPick(point, normal, -1);
}

MW.anchorHover = function anchorHover(x: number, y: number) {
  const m = MW.state.mode as AnchorMode | null;
  if (!m || m.kind !== 'anchor') { MW.viewer.showSnap(null); return; }
  if (m.src === 'cad') {
    const h = cadPickHit(x, y, false);
    if (!h) { MW.viewer.showSnap(null); return; }
    const face = cad.faces[h.id];
    const tol = Math.max(1.2, MW.edgeTol(false) * 0.5);
    const snap = snapToCadEdges(h.p, face?.geom?.edges ?? [], tol);
    MW.viewer.showSnap((snap?.point ?? h.p) as [number, number, number]);
    return;
  }
  const hit = MW.viewer.pick(x, y);
  if (!hit || hit.tri < 0 || !MW.viewer.model) { MW.viewer.showSnap(null); return; }
  const g = MW.viewer.model.geometry;
  const pos = g.getAttribute('position')?.array as ArrayLike<number> | undefined;
  const idx = g.index?.array as ArrayLike<number> | undefined;
  const snap = pos && idx ? nearestTriangleVertex(pos, idx, hit.tri, hit.point) : null;
  MW.viewer.showSnap(snap ? snap.point : hit.point);
}

MW.updateAnchorPreview = function updateAnchorPreview() {
  const m = MW.state.mode as AnchorMode, N = MW.ANCHOR_N[m.out]!; MW.anchorError = ''; MW.state.preview = null;
  const need = m.out === 'Langloch' ? 4 : N;
  if (m.pts.length < need || m.out === 'Abstand') return;
  try {
    const fit = m.out === 'Zylinder' ? cylinderFromPicks(m.pts)
      : m.out === 'Kegel' ? coneFromPicks(m.pts)
      : m.out === 'Langloch' ? slotFromPicks(m.pts)
      : m.out === 'Linienzug' ? { type: 'Linienzug' as const, center: m.pts[0], normal: [0, 0, 1] as Vec3, pts: m.pts.map((q) => [...q] as Vec3), n: m.pts.length, rms: 0, form: 0, maxPos: 0, maxNeg: 0 }
      : anchorFit(m.out, m.pts, m.nrm);
    if (!fit || !fit.center.every(isFinite)) throw new Error('Points do not define the element – pick other points.');
    MW.state.preview = { fit, indices: new Uint32Array(0), candidates: [], method: 'Anker' as any, role: m.src === 'cad' ? 'soll' : 'ist' };
  } catch (e: any) { MW.anchorError = tt(e.message); }
}

MW.anchorCommit = function anchorCommit() {
  const m = MW.state.mode as AnchorMode;
  if (m.out === 'Abstand') {
    if (m.pts.length < 2) return;
    const ids = m.pts.map((p, i) => { MW.state.mode = { kind: 'anchor', out: 'Punkt', src: m.src, pts: [p], nrm: [m.nrm[i]] }; MW.updateAnchorPreview(); MW.commitPreview(); const nf = MW.state.features[MW.state.features.length - 1]; nf.anchor = { pts: [p], nrm: [m.nrm[i]] }; return nf.id; });
    MW.state.mode = { kind: 'dist', a: ids[0], b: ids[1], slot: 1, comp: '3D' }; MW.updateDistancePreview(); MW.commitPreview();
    MW.state.mode = { kind: 'anchor', out: 'Abstand', src: m.src, pts: [], nrm: [] }; MW.renderAll(); return;
  }
  MW.commitPreview(); const nf = MW.state.features[MW.state.features.length - 1]; if (nf) nf.anchor = { pts: m.pts.map((q) => [...q] as Vec3), nrm: m.nrm.map((q) => [...q] as Vec3) };
  MW.state.mode = { ...m, pts: [], nrm: [] }; MW.renderAll();
}

MW.anchorSpec = function anchorSpec(): CtxSpec {
  const m = MW.state.mode as AnchorMode;
  return { title: `⌖ ${tt('Pick on model')}: ${pickGuide(m.out, m.pts.length)}`,
    stats: MW.state.preview ? MW.conStats(MW.state.preview.fit) : MW.anchorError ? `<span class="err">⚠ ${MW.anchorError}</span>` : '',
    ok: { run: MW.anchorCommit, disabled: m.out === 'Abstand' ? m.pts.length < 2 : m.out === 'Langloch' ? m.pts.length < 5 : !MW.state.preview, title: tt('Create feature (Enter)') },
    undo: { run: () => { m.pts.pop(); m.nrm.pop(); m.vi?.pop(); MW.updateAnchorPreview(); MW.renderAll(); }, disabled: !m.pts.length, title: tt('Remove last point') },
    cancel: { run: MW.stopMode, title: tt('Exit (Esc)') } };
}

MW.renderAnchorDialog = function renderAnchorDialog(d: HTMLElement) {
  const m = MW.state.mode as AnchorMode, p = MW.state.preview;
  const where = m.src === 'cad' ? tt('Nominal: each click snaps to a CAD edge, curve or vertex. The surface is used only when the pointer is not near an edge.') : tt('Measured: each click snaps to the nearest mesh vertex.');
  d.innerHTML = `<h3>${ICON[m.out === 'Abstand' ? 'Abstand 3D' : m.out] ?? ''} ${tt('Pick on model')}: ${m.out === 'Abstand' ? tt('Distance') : typeName(m.out)}</h3>${MW.methodSeg(m.out, 'anchor')}
    <p class="note"><b>${pickGuide(m.out, m.pts.length)}</b></p>
    <p class="note">${where} ${tt('The green dot is the snap before you click. ↶ removes the last point. Create is one undo step.')}</p>
    ${m.pts.map((q, i) => `<div class="cs-row"><label>${i + 1}</label><span style="flex:1">${q.map((v) => MW.fmt(v, 3)).join(' ')}</span></div>`).join('')}
    ${MW.anchorError ? `<div class="cs-dof err">⚠ ${MW.anchorError}</div>` : ''}
    ${p ? `<h4>${tt('Preview')}</h4>${MW.kv(MW.conRows(p.fit))}` : ''}`;
  MW.bindMethodSeg(d, m.out);
}

MW.conPanelSpec = function conPanelSpec(m: ConMode): CtxSpec {
  const c = conByKey(m.key)!, p = MW.state.preview;
  const n = Math.max(c.slots.length + (c.multi?.min ?? 0), m.refs.length + (c.multi ? 1 : 0));
  const capCount = c.multi ? 0 : c.slots.length;
  const outs = CON_OUTS.map((o) => `<option value="${o.key ?? o.out}" ${(o.key ? o.key === m.key : o.out === m.out && m.key !== 'bc-pattern') ? 'selected' : ''}>${tt(o.label)}</option>`).join('');
  const opts = constructionsFor(m.out).map((x) => `<option value="${x.key}" ${x.key === m.key ? 'selected' : ''}>${tt(x.label)}</option>`).join('');
  const rows = Array.from({ length: n }, (_, i) => {
    const s = slotFor(c, i); if (!s) return '';
    const id = m.refs[i];
    const list = MW.state.features.filter((g) => accepts(s, g.type) && !!geometryForSide(g, MW.state.opts.side, false) && (g.id === id || !m.refs.includes(g.id)));
    const options = `<option value="">${tt(s.label)} …</option>` + list.map((g) => `<option value="${g.id}" ${g.id === id ? 'selected' : ''}>${esc(g.name)}</option>`).join('');
    return `<div class="row con-in ${m.slot === i ? 'act' : ''}"><label title="${tt(s.label)}">${tt(slotCaption(i, capCount, s.label))}</label><select data-cin="${i}">${options}</select></div>`;
  }).join('');
  const pars = (c.params ?? []).map((q) => q.choices
    ? `<div class="row"><label>${tt(q.label)}</label><select data-cpar="${q.key}">${q.choices.map((ch, i) => `<option value="${i}" ${m.params[q.key] === i ? 'selected' : ''}>${tt(ch)}</option>`).join('')}</select></div>`
    : `<div class="row"><label>${tt(q.label)}${q.unit ? ` [${q.unit}]` : ''}</label><input data-cpar="${q.key}" value="${m.params[q.key]}" inputmode="decimal" data-num="signed"></div>`).join('');
  return {
    title: `${tt('Construct')} ${typeName(m.out)}`, cls: 'fb-compact',
    controls: `${MW.sidePathHtml('construct')}<div class="cp-acts"><select id="cp-out" title="${tt('Feature type')}">${outs}</select><select id="cp-con">${opts}</select></div>${m.out === 'Winkel' ? MW.angleSeg(m) : ''}${rows}${pars}<p class="note">${tt('A constructed feature keeps its dependency. Change the parent features later in the properties; the result is recomputed.')}</p>`,
    stats: (p ? MW.conStats(p.fit) : `<span class="cp-hint">${MW.conError ? '⚠ ' + MW.conError : tt('Pick: {0}', tt(slotFor(c, m.slot)?.label ?? ''))}</span>`)
      + (m.out === 'Winkel' && p ? `<span class="cp-hint">${tt('Click to create · drag to move label/anchor · Enter')}</span>` : ''),
    bind: (el) => {
      MW.bindSidePath(el);
      const lay = el.querySelector<HTMLButtonElement>('[data-a="fblayout"]');
      if (lay) lay.onclick = () => { try { localStorage.setItem('mw3d-fb-layout', 'classic'); } catch { /* */ } MW.renderAll(); };
      el.querySelector<HTMLSelectElement>('#cp-out')!.onchange = (e) => {
        const v = (e.target as HTMLSelectElement).value;
        const o = CON_OUTS.find((x) => (x.key ?? x.out) === v);
        if (o) MW.startConstruct(o.out, o.key);
      };
      el.querySelector<HTMLSelectElement>('#cp-con')!.onchange = (e) => MW.setConstruction((e.target as HTMLSelectElement).value);
      el.querySelectorAll<HTMLSelectElement>('[data-cin]').forEach((s) => (s.onchange = () => {
        const i = +s.dataset.cin!;
        m.refs[i] = s.value ? +s.value : null;
        m.slot = i;
        MW.updateConPreview(); MW.renderAll();
      }));
      el.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-cpar]').forEach((i) => (i.onchange = () => {
        const v = Number((i as HTMLInputElement).value.replace(',', '.'));
        if (isFinite(v)) m.params[i.dataset.cpar!] = v;
        MW.updateConPreview(); MW.renderAll();
      }));
      if (m.out === 'Winkel') MW.bindAngleSeg(el, () => m, (p: { supplement?: boolean; variant?: AngleVariant; flip?: boolean }) => Object.assign(m, p));
    },
    ok: { run: MW.commitPreview, disabled: !p, title: tt('Create feature (Enter)') },
    undo: { run: () => { if (m.refs.length) { m.refs.pop(); m.slot = m.refs.length; MW.updateConPreview(); MW.renderAll(); } }, disabled: !m.refs.length, title: tt('Remove last input') },
    cancel: { run: MW.stopMode, title: tt('Exit (Esc)') },
  };
}

MW.renderConDialog = function renderConDialog(d: HTMLElement) {
  if (MW.fbPending && featureBuilderHost(localStorage.getItem('mw3d-fb-layout')) === 'dialog') { MW.mountFeatureBuilder(d, MW.fbPending); return; }
  const m = MW.state.mode as ConMode, c = conByKey(m.key)!, p = MW.state.preview;
  const list = constructionsFor(m.out);
  const n = Math.max(c.slots.length + (c.multi?.min ?? 0), m.refs.length + (c.multi ? 1 : 0));
  d.innerHTML = `<h3>${ICON[m.out] ?? ''} ${tt('Create feature')}: ${typeName(m.out)}</h3><p class="row"><button type="button" data-a="fblayout" class="cp-layout">${tt('New layout')}</button></p>${MW.methodSeg(m.out, 'con')}
    <h4>${tt('Construction')}</h4><div class="con-list">${list.map((x) => `<label class="con-item"><input type="radio" name="con-k" value="${x.key}" ${x.key === m.key ? 'checked' : ''}> ${tt(x.label)}</label>`).join('')}</div>
    ${m.out === 'Winkel' ? `<div class="row"><label>${tt('Dimension plane')}</label><select id="d-dim-plane" disabled title="${tt('The arc lies in the plane perpendicular to the intersection. Dragging changes the radius only; the vertex and the plane stay put.')}"><option>${tt('Perpendicular to the edge')}</option></select></div><div class="row">${MW.angleSeg(m)}</div>
      <p class="note">${tt('Click to create · drag to move label/anchor · Enter')}</p>
      <p class="note">${tt('The vertex stays on the intersection. Move the cursor in the view plane to choose the sector; it does not flicker on a leg. Only that angle is ticked.')}</p>
      <div class="row"><button type="button" class="btn" id="d-ang-undo" ${m.refs.length ? '' : 'disabled'}>↶</button><button type="button" class="btn" id="d-ang-cancel">✕</button><button type="button" class="btn primary" id="d-ang-ok" ${p ? '' : 'disabled'}>✓</button></div>` : ''}
    <h4>${tt('Inputs')}</h4>${Array.from({ length: n }, (_, i) => { const s = slotFor(c, i)!, id = m.refs[i];
      return `<div class="cs-row ${m.slot === i ? 'act' : ''}"><label>${i + 1}</label><span style="flex:1">${id != null ? esc(MW.nameOf(id)) : `<i>${tt(s.label)}</i>`}</span><button class="btn cs-pick ${m.slot === i ? 'on' : ''}" data-cslot="${i}" title="${tt('Pick in 3D view or tree')}">⌖</button>${id != null ? `<button class="btn" data-crm="${i}" title="${tt('Remove')}">✕</button>` : ''}</div>`; }).join('')}
    ${c.multi ? `<p class="note">${tt('At least {0} features; pick more to add them.', c.multi.min)}</p>` : ''}
    ${(c.params ?? []).map((q) => q.choices ? `<div class="row"><label>${tt(q.label)}</label><select data-cpar="${q.key}">${q.choices.map((ch, i) => `<option value="${i}" ${m.params[q.key] === i ? 'selected' : ''}>${tt(ch)}</option>`).join('')}</select></div>`
      : `<div class="row"><label>${tt(q.label)}${q.unit ? ` [${q.unit}]` : ''}</label><input data-cpar="${q.key}" value="${m.params[q.key]}" inputmode="decimal" data-num="signed"></div>`).join('')}
    ${MW.conError ? `<div class="cs-dof err">⚠ ${MW.conError}</div>` : ''}
    ${p ? `<h4>${tt('Preview')}</h4>${MW.kv(MW.conRows(p.fit))}` : ''}
    <p class="note">${tt('A constructed feature has no own mesh points; it is recomputed automatically when a parent feature changes (chain icon 🔗 in the tree).')}</p>`;
  MW.bindMethodSeg(d, m.out);
  d.querySelector<HTMLButtonElement>('[data-a="fblayout"]')!.onclick = () => { try { localStorage.setItem('mw3d-fb-layout', 'compact'); } catch { /* */ } MW.renderAll(); };
  d.querySelectorAll<HTMLInputElement>('[name="con-k"]').forEach((r) => (r.onchange = () => MW.setConstruction(r.value)));
  d.querySelectorAll<HTMLButtonElement>('[data-cslot]').forEach((b) => (b.onclick = () => { m.slot = Number(b.dataset.cslot); MW.renderAll(); if (MW.isPhone()) MW.togglePanel('dialog', false); }));
  d.querySelectorAll<HTMLButtonElement>('[data-crm]').forEach((b) => (b.onclick = () => { m.refs.splice(Number(b.dataset.crm), 1); m.slot = m.refs.length; MW.updateConPreview(); MW.renderAll(); }));
  d.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-cpar]').forEach((i) => (i.onchange = () => { const v = Number(i.value.replace(',', '.')); if (isFinite(v)) m.params[i.dataset.cpar!] = v; MW.updateConPreview(); MW.renderAll(); }));
  if (m.out === 'Winkel') {
    MW.bindAngleSeg(d, () => m, (p: { supplement?: boolean; variant?: AngleVariant; flip?: boolean }) => Object.assign(m, p));
    d.querySelector('#d-ang-undo')?.addEventListener('click', () => { if (m.refs.length) { m.refs.pop(); m.slot = m.refs.length; MW.updateConPreview(); MW.renderAll(); } });
    d.querySelector('#d-ang-cancel')?.addEventListener('click', () => MW.stopMode());
    d.querySelector('#d-ang-ok')?.addEventListener('click', () => MW.commitPreview());
  }
}

MW.conRows = function conRows(fit: FitResult): [string, string][] {
  const rows: [string, string][] = [];
  if (fit.type === 'Winkel') {
    const variant = MW.state.mode?.kind === 'con' ? angleVariantOf(MW.state.mode) : 'acute';
    rows.push([tt(angleVariantLabel(variant)) + ' [°]', MW.fmt(displayedAngle(fit.angle ?? 0, variant, !!(MW.state.mode?.kind === 'con' && MW.state.mode.flip)), 4)]);
  }
  if (fit.pattern) rows.push([tt('Holes'), String(fit.pattern.n)], [tt('Nominal pitch [°]'), MW.fmt(fit.pattern.pitch, 3)], [tt('Pitch deviation [°]'), MW.fmt(fit.pattern.pitchDev, 4)], [tt('Angles [°]'), fit.pattern.angles.map((a) => a.toFixed(2)).join(', ')]);
  if (fit.type !== 'Winkel') rows.push(...MW.fitRows(fit, 0).filter(([k]) => k !== tt('Points') && k !== 'Max. +' && k !== 'Max. −' && k !== tt('Std. dev. (RMS)')));
  return rows;
}

/** Provenance (how the feature was created) – one structure for all methods (core/provenance). */
MW.provenanceHTML = function provenanceHTML(f: FeatureView): string {
  const p = provenanceOf(f, { seed: f.hit?.point as Vec3 | undefined, params: f.fp as any });
  const rows: [string, string][] = [];
  if (p.kind === 'mesh') { rows.push([tt('Method'), methodName(p.method)], [tt('Points'), String(p.points)]);
    if (p.seed) rows.push([tt('Seed point'), p.seed.map((v) => MW.fmt(v, 3)).join(' ')]);
    if (p.params) rows.push([tt('Max. angle'), MW.fmt(p.params.maxAngleDeg ?? 0, 1) + '°'], [tt('Growth limit r'), p.params.radius ? MW.fmt(p.params.radius, 2) + ' mm' : tt('unlimited')]);
    if (p.aux) rows.push([tt('Auxiliary plane'), `${esc(p.aux.source)} (${p.aux.points} ${tt('pts')})`]);
    if (f.fp?.zoneSrc === 'geom') rows.push([tt('Boundary from'), `${tt('Fitted geometry')} (± ${MW.fmt(f.fp.zoneBand ?? 0, 3)} mm${f.fp.inset ? ` · ${tt('Boundary excl.')} ${MW.fmt(f.fp.inset, 2)} mm` : ''})`]); }
  else if (p.kind === 'derived') { const d = DERIVES.find((x) => x.key === p.key); rows.push([tt('Method'), `🔗 ${tt('Derived from Analyze')}`], [tt('Derivation'), d ? tt(d.label) : esc(p.key)], [tt('Parent'), esc(MW.nameOf(p.parents[0]))]);
    if (p.error) rows.push([tt('Error'), `⚠ ${esc(p.error)}`]); rows.push([tt('Update'), tt('recomputed automatically when the parent changes')]); }
  else if (p.kind === 'anchor') { rows.push([tt('Method'), tt('From points')]); p.pts.forEach((q, i) => rows.push([`P${i + 1}`, q.map((v) => MW.fmt(v, 3)).join(' ')])); }
  else if (p.kind === 'cad') { rows.push([tt('Method'), tt('From CAD')], [tt('Nominal'), tt('nominal')]); if (f.soll?.faceId != null) rows.push([tt('CAD face'), String(f.soll.faceId + 1)]); }
  else return '';
  if (f.reex) { const r = normReex(f.reex); rows.push([tt('Then: re-extraction'), tt('search distance ±{0} mm · lateral {1} mm · outliers > {2} × RMS · {3}°{4} → {5} pts ({6} before, {7} removed)', r.maxDist, MW.fmt(lateralOf(r), 2) + (r.margin == null ? ' (' + tt('auto') + ')' : ''), r.sigma > 0 ? r.sigma : tt('off'), r.maxAngleDeg, r.fill ? ' · ' + tt('all inside boundary') : '', f.reex.points, f.reex.before, f.reex.removed)]); }
  return `<h4>${tt('Provenance')}</h4>${MW.kv(rows)}`;
}

/** Feature dialog part for constructed features: definition, parameters (editable → recompute). */
MW.conDefinitionHTML = function conDefinitionHTML(f: FeatureView): string {
  if (!f.cons) return '';
  const c = conByKey(f.cons.key);
  const refs = f.cons.refs, n = refs.length, min = c ? (c.multi ? c.slots.length + c.multi.min : c.slots.length) : n;
  const blocked = c ? dependentsOf(MW.state.features, [f.id]) : new Set<number>();
  const side = f.cons?.side;
  const hasGeom = (g: FeatureView) => side === 'soll' ? !!g.soll?.fit : side === 'ist' ? !!g.measured : !!(g.measured || g.soll?.fit);
  const optsFor = (i: number) => { const s = c ? slotFor(c, i) : null; return MW.state.features.filter((g) => g.id !== f.id && !blocked.has(g.id) && hasGeom(g) && (!s || accepts(s, g.type))); };
  const rows = refs.map((r, i) => { const s = c ? slotFor(c, i) : null;
    return `<div class="row con-in"><label>${s ? tt(s.label) : '#' + (i + 1)}</label><select data-cin="${i}">${optsFor(i).map((g) => `<option value="${g.id}" ${g.id === r ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>
      <button type="button" class="btn" data-cmv="${i}" ${i ? '' : 'disabled'} title="${tt('Swap with the input above')}">↑</button>${c?.multi && n > min ? `<button type="button" class="btn" data-crm="${i}" title="${tt('Remove this input')}">✕</button>` : ''}</div>`; }).join('');
  const addable = c?.multi ? optsFor(n).filter((g) => !refs.includes(g.id)) : [];
  const add = addable.length ? `<div class="row con-in"><label>${tt('Add input')}</label><select data-cadd><option value="">＋ …</option>${addable.map((g) => `<option value="${g.id}">${esc(g.name)}</option>`).join('')}</select></div>` : '';
  return `<h4>🔗 ${tt('Construction')}</h4>${MW.kv([[tt('Method'), c ? tt(c.label) : esc(f.cons.key)], [tt('Inputs'), `${n}${c?.multi ? ` (${tt('min. {0}', min)})` : ''}`]])}
    <div class="note">${tt('Source features – change, swap, add or remove; the feature and everything built on it (coordinate systems, controls, report) recompute at once.')}</div>${rows}${add}
    ${(c?.params ?? []).map((q) => `<div class="row"><label>${tt(q.label)}${q.unit ? ` [${q.unit}]` : ''}</label><input data-fpar="${q.key}" value="${esc(f.cons!.params?.[q.key] ?? q.def)}" inputmode="decimal" data-num="signed"></div>`).join('')}
    ${f.cons.error ? `<div class="cs-dof err">⚠ ${esc(f.cons.error)}</div>` : ''}`;
}

MW.setConRefs = function setConRefs(f: FeatureView, refs: number[]) {
  f.cons!.refs = refs; f.refs = [...refs]; f.cons!.error = undefined as any;
  try { MW.recomputeDistances(); } catch (e: any) { f.cons!.error = e.message; }
  MW.renderAll(); MW.scheduleAutosave();
}

MW.bindConDefinition = function bindConDefinition(d: HTMLElement, f: FeatureView) {
  d.querySelectorAll<HTMLSelectElement>('[data-cin]').forEach((s) => (s.onchange = () => { const r = [...f.cons!.refs]; r[+s.dataset.cin!] = +s.value; MW.setConRefs(f, r); }));
  d.querySelectorAll<HTMLButtonElement>('[data-cmv]').forEach((b) => (b.onclick = () => { const i = +b.dataset.cmv!, r = [...f.cons!.refs]; [r[i - 1], r[i]] = [r[i], r[i - 1]]; MW.setConRefs(f, r); }));
  d.querySelectorAll<HTMLButtonElement>('[data-crm]').forEach((b) => (b.onclick = () => { const r = f.cons!.refs.filter((_, i) => i !== +b.dataset.crm!); MW.setConRefs(f, r); }));
  const ad = d.querySelector<HTMLSelectElement>('[data-cadd]'); if (ad) ad.onchange = () => { if (ad.value) MW.setConRefs(f, [...f.cons!.refs, +ad.value]); };
  d.querySelectorAll<HTMLInputElement>('[data-fpar]').forEach((i) => (i.onchange = () => { const v = Number(i.value.replace(',', '.')); if (!isFinite(v)) return; (f.cons!.params ??= {})[i.dataset.fpar!] = v; MW.recomputeDistances(); MW.renderAll(); }));
}
