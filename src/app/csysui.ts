// UI module: csysui
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.
import { registerPickTool, installPickMode, pickModeActive } from '../ui/pickmode';

import { pickGesture } from '../ui/pointertap';

import { esc, safeName } from '../core/html';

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

import { CSys, Axis, Frame, DatumLock, computeCSys, newCSys, toLocal as csLocal, dirLocal as csDir, usableAs, suggestOrigin, nextEmptyField, rotate90, smartAxis, applyDatumConstraints, defaultLock, datumChoices, dofBreakdown, featureCanDirect, towardCenter } from '../core/csys';

import { NurbsParams, evalSurface, fitFreeform, insideTrim, toIGES, toJSON, toSTEP } from '../core/nurbs';

import { creationSide, explicitSurfaceMiss, explicitSurfaceRejected, nominalAtPointer, nominalFromCad, nominalOnCad, nominalReexParams, nearerTarget, samplePositions, type SideMode, type TessFace } from '../core/cadnominal';

import { edgeWindowMm } from '../ui/cadpick';
import type { FitMode, DimComp, DistMode, ConMode, AnchorMode, Mode, FitParamsUI, FeatureView, PreviewAux, Preview, V3, CurveView, PeTool, SampleInfo, AnKind, CposView, AnResult, DialogProvider, PointMark, CsField } from './types';
import { MW } from './mw';


MW.csFieldName = function csFieldName(k: CsField) { return k === 'p' ? tt('Primary') : k === 's' ? tt('Secondary') : k === 't' ? tt('Tertiary') : tt('Origin {0}', k); }

/** mean surface normal of a feature's points (points out of the material) */
MW.outwardOf = function outwardOf(fid: number): Vec3 | null { const N = MW.featNormals(fid); if (!N?.length) return null; const s: Vec3 = [0, 0, 0]; for (const n of N) { s[0] += n[0]; s[1] += n[1]; s[2] += n[2]; } return s; }

/** a slot got a feature: smart axis defaults (+Z out of material, X, remaining axis), automatic origin, live triad */
MW.csRefreshDatums = function csRefreshDatums(cs: CSys) {
  suggestOrigin(cs, MW.featMap());
  applyDatumConstraints(cs, MW.featMap());
}
MW.csSlotSet = function csSlotSet(cs: CSys, k: 'p' | 's' | 't', fid: number | null) {
  if (!cs.tertiary) cs.tertiary = { fid: null, axis: 'Y', flip: false };
  const ref = k === 'p' ? cs.primary : k === 's' ? cs.secondary : cs.tertiary; ref.fid = fid;
  const f = fid != null ? MW.state.features.find((x) => x.id === fid) : undefined;
  if (!f) { delete ref.lock; MW.csRefreshDatums(cs); return; }
  if (featureCanDirect(f.type) && f.type !== 'Punkt' && f.type !== 'Kugel') smartAxis(cs, k, f, MW.outwardOf(f.id));
  // Planes and axes keep the historical auto-fill (no lock field) so saved projects stay identical.
  // A circle, slot, point or sphere records an explicit constraint. The default puts a circle's origin on its center.
  if (f.type === 'Kreis' || f.type === 'Langloch' || f.type === 'Punkt' || f.type === 'Kugel') ref.lock = defaultLock(f.type);
  else delete ref.lock;
  MW.csRefreshDatums(cs);
}

MW.csById = function csById(id: number | null) { return id == null ? undefined : MW.state.csys.find((c) => c.id === id); }

MW.csResult = function csResult(cs: CSys) { return computeCSys(cs, MW.featMap()); }

MW.activeFrame = function activeFrame(): Frame | null {
  if (MW.state.csEdit) { /* while editing outputs stay in the active system */ }
  const cs = MW.csById(MW.state.activeCs); if (!cs) return null;
  return MW.csResult(cs).frame;
}

MW.activeCsName = function activeCsName() { const cs = MW.csById(MW.state.activeCs); return cs ? cs.name : tt('Global (WCS)'); }

MW.csActivate = function csActivate(id: number | null) {
  if (MW.state.activeCs === id) return;
  MW.checkpoint(id == null ? tt('Activate global coordinates') : tt('Activate {0}', MW.csById(id)?.name ?? tt('coordinate system')));
  MW.state.activeCs = id; const cs = MW.csById(id);
  const r = cs ? MW.csResult(cs) : null;
  if (r?.error) MW.toast(tt('{0}: {1} – global coordinates are used.', cs!.name, tt(r.error)));
  MW.status(tt('Active coordinate system: {0}', MW.activeCsName())); MW.renderAll(); MW.renderCsIndicator();
}

MW.csNew = function csNew() {
  if (!MW.state.data) { MW.toast(tt('Import a model and create features first.')); return; }
  MW.stopMode();
  const cs = newCSys(MW.state.nextCs, tt('Coordinate System {0}', MW.state.nextCs));
  // prefill: selected features (first = primary, second = secondary)
  const fm = MW.featMap(); const sel = MW.state.sel.map((i) => fm.get(i)!).filter(Boolean);
  if (sel[0] && usableAs(sel[0].type, 'primary')) MW.csSlotSet(cs, 'p', sel[0].id);
  if (sel[1] && usableAs(sel[1].type, 'secondary')) MW.csSlotSet(cs, 's', sel[1].id);
  if (sel[2] && usableAs(sel[2].type, 'tertiary')) MW.csSlotSet(cs, 't', sel[2].id);
  suggestOrigin(cs, fm);
  MW.state.csEdit = { draft: cs, orig: null, field: cs.primary.fid == null ? 'p' : cs.secondary.fid == null ? 's' : cs.tertiary?.fid == null ? 't' : null, activate: true };
  MW.state.sel = []; MW.state.csSel = null; setPaneOpen('dialog', true); MW.togglePanel('dialog', !MW.isPhone());
  MW.renderAll();
}

MW.csEditStart = function csEditStart(id: number) {
  const cs = MW.csById(id); if (!cs) return; MW.stopMode();
  const draft: CSys = JSON.parse(JSON.stringify(cs)); if (!draft.tertiary) draft.tertiary = { fid: null, axis: (['X', 'Y', 'Z'] as Axis[]).find((a) => a !== draft.primary.axis && a !== draft.secondary.axis)!, flip: false };
  MW.state.csEdit = { draft, orig: cs, field: null, activate: MW.state.activeCs === id };
  setPaneOpen('dialog', true); MW.togglePanel('dialog', !MW.isPhone()); MW.renderAll();
}

MW.csPick = function csPick(fid: number) {
  const e = MW.state.csEdit!, f = MW.state.features.find((x) => x.id === fid); if (!f || !e.field) return;
  if (!usableAs(f.type, MW.csStep(e.field))) { MW.toast(tt('{0} cannot be used as {1}.', typeName(f.type), MW.csFieldName(e.field))); return; }
  const d = e.draft;
  if (e.field === 'p' || e.field === 's' || e.field === 't') MW.csSlotSet(d, e.field, fid); // smart axes + auto origin; triad updates live
  else d.origin[e.field] = { ...d.origin[e.field], fid, auto: undefined };
  const nx = nextEmptyField(d, e.field); e.field = nx === 'p' || nx === 's' || nx === 't' ? nx : null; // Primary → Secondary → Tertiary
  MW.renderAll();
}

MW.csOk = function csOk() {
  const e = MW.state.csEdit; if (!e) return;
  const r = MW.csResult(e.draft); if (r.error) { MW.toast(tt(r.error)); return; }
  MW.checkpoint(e.orig ? tt('Edit {0}', e.draft.name) : tt('Create {0}', e.draft.name));
  if (e.orig) Object.assign(e.orig, e.draft); else { MW.state.csys.push(e.draft); MW.state.nextCs++; }
  const id = e.draft.id; MW.state.csEdit = null; MW.state.csSel = id;
  if (e.activate) MW.state.activeCs = id;
  const gap = dofBreakdown(e.draft, MW.featMap());
  if (gap.missing.length) MW.toast(tt('This system is underdetermined. {0}', gap.missing.join(' ')));
  MW.status(tt('{0} saved ({1}/6 degrees of freedom locked).', e.draft.name, gap.locked)); MW.renderAll(); MW.renderCsIndicator();
}

MW.csCancel = function csCancel() { MW.state.csEdit = null; MW.renderAll(); }

MW.csDelete = function csDelete(id: number) {
  const cs = MW.csById(id); if (!cs) return;
  MW.checkpoint(tt('Delete {0}', cs.name));
  MW.state.csys = MW.state.csys.filter((c) => c.id !== id); if (MW.state.activeCs === id) MW.state.activeCs = null; if (MW.state.csSel === id) MW.state.csSel = null;
  MW.status(tt('{0} deleted.', cs.name)); MW.renderAll(); MW.renderCsIndicator();
}

MW.csViewZ = function csViewZ(id: number | null) {
  const cs = MW.csById(id), fr = cs ? MW.csResult(cs).frame : null; const z: [number, number, number] = fr ? (fr.R[2] as [number, number, number]) : [0, 0, 1];
  const o = (fr?.o ?? [0, 0, 0]) as [number, number, number];
  MW.viewer.focus(o, Math.max(MW.state.data?.diag ?? 100, 1) / 2, z);
}

MW.csSelect = function csSelect(id: number) { MW.state.csSel = id; MW.state.sel = []; MW.state.selModel = false; MW.state.curveSel = null; MW.renderAll(); }


MW.featOptions = function featOptions(step: 'primary' | 'secondary' | 'tertiary' | 'origin', cur: number | null) {
  return `<option value="">—</option>` + MW.state.features.filter((f) => f.type !== 'Abstand' && usableAs(f.type, step))
    .map((f) => `<option value="${f.id}" ${f.id === cur ? 'selected' : ''}>${esc(f.name)} (${typeName(f.type)})</option>`).join('');
}

/** Translations a step's feature can lock (logical defaults): plane → along its own axis; axis (cylinder/cone/line) →
 *  the two axes ⟂ to it; circle/sphere/point → all three. */
MW.dofAllowed = function dofAllowed(cs: CSys, step: 'p' | 's' | 't'): Axis[] {
  const id = MW.slotRef(cs, step).fid, f = MW.state.features.find((x) => x.id === id); if (!f) return [];
  const ax = MW.slotRef(cs, step).axis, others = (['X', 'Y', 'Z'] as Axis[]).filter((a) => a !== ax);
  if (f.type === 'Ebene') return [ax];
  if (['Zylinder', 'Kegel', 'Linie', 'Torus'].includes(f.type)) return step === 'p' ? others : others.filter((a) => a !== cs.primary.axis);
  return ['X', 'Y', 'Z'];
}

MW.dofSection = function dofSection(cs: CSys, step: 'p' | 's' | 't'): string {
  const id = MW.slotRef(cs, step).fid; if (id == null) return '';
  const al = MW.dofAllowed(cs, step), rot = step === 'p' ? tt('2 rotations (level)') : step === 's' ? tt('1 rotation (about the primary axis)') : tt('no rotation (translations only)');
  return `<details class="cs-dofs"><summary>${tt('Constrained DOF')}</summary>
    <label><input type="checkbox" ${step === 't' ? '' : 'checked'} disabled> ${rot}</label>
    ${(['X', 'Y', 'Z'] as Axis[]).map((a) => `<label title="${al.includes(a) ? tt('Lock the {0} translation with this feature (sets origin {0})', a) : tt('This feature cannot define the {0} translation', a)}"><input type="checkbox" data-dof="${step}${a}" ${cs.origin[a].fid === id ? 'checked' : ''} ${al.includes(a) ? '' : 'disabled'}> ${tt('Translation {0}', a)}</label>`).join('')}
  </details>`;
}

MW.renderCsEdit = function renderCsEdit(d: HTMLElement) {
  const e = MW.state.csEdit!, cs = e.draft, r = MW.csResult(cs); MW.slotRef(cs, 't');
  const pickBtn = (k: CsField) => `<button class="btn cs-pick ${e.field === k ? 'on' : ''}" data-pick="${k}" title="${tt('Pick in 3D view or tree')}">⌖</button>`;
  const row = (k: CsField, label: string, inner: string) => `<div class="cs-row ${e.field === k ? 'act' : ''}"><label>${esc(label)}</label>${inner}${pickBtn(k)}</div>`;
  const slot = (k: 'p' | 's' | 't', n: number, title: string, note: string) => { const ref = MW.slotRef(cs, k);
    const feat = ref.fid != null ? MW.state.features.find((x) => x.id === ref.fid) : undefined;
    const order = ['p', 's', 't'] as const;
    const earlier = order.slice(0, order.indexOf(k));
    const prior: Vec3[] = [];
    for (const ek of earlier) {
      const er = MW.slotRef(cs, ek), ef = er.fid != null ? MW.state.features.find((x) => x.id === er.fid) : undefined;
      if (ef?.measured && er.lock !== 'origin' && featureCanDirect(ef.type)) prior.push(unit(ef.measured.normal));
    }
    const eids = new Set(earlier.map((ek) => MW.slotRef(cs, ek).fid).filter((id): id is number => id != null));
    const transOpen = 3 - (['X', 'Y', 'Z'] as Axis[]).filter((a) => cs.origin[a].fid != null && eids.has(cs.origin[a].fid!)).length;
    const rotOpen = prior.length === 0 ? 3 : prior.length === 1 ? 1 : 0;
    const aimType = !!feat && prior.length > 0 && (feat.type === 'Kreis' || feat.type === 'Langloch' || feat.type === 'Punkt' || feat.type === 'Kugel');
    const primary = MW.slotRef(cs, 'p');
    const primaryFeat = primary.fid != null ? MW.state.features.find((x) => x.id === primary.fid) : undefined;
    const originGuess = primaryFeat?.measured && primary.lock !== 'direction' && (primaryFeat.type === 'Kreis' || primaryFeat.type === 'Langloch' || primaryFeat.type === 'Punkt' || primaryFeat.type === 'Kugel')
      ? primaryFeat.measured.center as Vec3 : [0, 0, 0] as Vec3;
    const aimDir = feat?.measured ? (aimType ? towardCenter(originGuess, feat.measured.center, prior) : unit(feat.measured.normal)) : null;
    const choices = feat ? datumChoices(feat.type, aimDir, prior, rotOpen, transOpen) : [];
    const picked = ref.lock ?? ((feat && feat.type !== 'Kreis' && feat.type !== 'Langloch') ? defaultLock(feat.type) : '');
    const lockSel = feat ? `<div class="cs-row"><label>${tt('Constrains')}</label><select id="cs-${k}-lock">${ref.lock ? '' : (feat.type === 'Kreis' || feat.type === 'Langloch') ? `<option value="" selected>${esc(tt('Saved rule (normal is the axis; height stays on the global origin)'))}</option>` : ''}${choices.map((c) => `<option value="${c.id}" ${picked === c.id ? 'selected' : ''} ${c.enabled ? '' : 'disabled'} title="${c.reason ? esc(tt(c.reason)) : ''}">${esc(tt(c.label))}${c.enabled ? '' : ' — ' + esc(tt(c.reason ?? ''))}</option>`).join('')}</select></div>` : '';
    return `<h4>${n} · ${esc(title)}${k === 'p' ? ' <small class="req-l">' + tt('required') + '</small>' : ''}</h4>
    ${row(k, tt('Geometry'), `<select id="cs-${k}">${MW.featOptions(MW.csStep(k), ref.fid)}</select>`)}
    ${lockSel}
    <div class="cs-row"><label title="${tt('Which axis of the new system this feature defines (sign = direction)')}">${tt('Axis')}</label>${MW.axisSel('cs-' + k + 'a', ref.axis, ref.flip)}
      ${k !== 't' ? `<button class="btn cs-flip" data-flip="${k}" title="${tt('Flip this axis (reverse direction)')}">⇅ ${tt('Flip')}</button>` : ''}</div>
    <p class="note">${note}</p>${aimType ? `<p class="note">${tt('{0} axis points toward the center of the feature, in the plane perpendicular to the axes already set.', ref.axis)}</p>` : ''}${MW.dofSection(cs, k)}`; };
  d.innerHTML = `<h3>${ICON.csys} ${e.orig ? tt('Edit coordinate system') : tt('New coordinate system (3-2-1)')}</h3>
    <div class="row"><label>${tt('Name')}</label><input id="cs-name" value="${esc(cs.name)}"></div>
    <div class="cs-dof ${r.error ? 'err' : r.dof === 6 ? 'ok' : ''}">${tt('DOF locked')} <b>${r.error ? '—' : r.dof}/6</b>${r.error ? ` · ⚠ ${tt(r.error)}` : ''}${r.warnings.map((w: string) => `<div class="note">⚠ ${tt(w)}</div>`).join('')}</div>
    ${(() => { const rep = dofBreakdown(cs, MW.featMap()); const full = !r.error && rep.missing.length === 0; return `<ul class="cs-dof-list">${(['X', 'Y', 'Z'] as Axis[]).map((a) => `<li>${tt('Rotation about {0}', a)}: <b>${rep.rot[a] ? tt('locked') : tt('open')}</b></li><li>${tt('Translation along {0}', a)}: <b>${rep.trans[a] ? tt('locked') : tt('open')}</b></li>`).join('')}</ul>${full ? `<p class="note">${tt('Fully constrained. Translational DOF: 0. Rotational DOF: 0.')}</p>` : `<p class="note">${tt('Not fully constrained.')} ${rep.missing.map((m) => esc(m)).join(' ')}</p>`}`; })()}
    <p class="note">${tt('Three slots like a datum system: pick a geometry for Primary, Secondary and Tertiary (3D view, tree or list). Axes get smart defaults – primary plane normal → +Z out of the material, secondary → X, tertiary → the remaining axis; the triad in the 3D view follows after every step. Adjust with Flip / Rotate 90°.')}</p>
    ${slot('p', 1, tt('Primary'), tt('Any feature. Choose what it constrains. A circle can lock the origin at its center, or also set Z from the plane normal.'))}
    ${slot('s', 2, tt('Secondary'), tt('Any feature. A direction is projected into the primary plane. A parallel direction is disabled.'))}
    ${slot('t', 3, tt('Tertiary'), tt('Any feature. It can lock a remaining rotation or a remaining translation.'))}
    <div class="row cs-adj"><button class="btn" id="cs-rot" title="${tt('Rotate the system by 90° about the primary axis')}">⟳ ${tt('Rotate 90°')}</button><button class="btn" data-flip="p" title="${tt('Flip the primary axis')}">⇅ ${tt('Flip primary')}</button><button class="btn" data-flip="s" title="${tt('Flip the secondary axis')}">⇅ ${tt('Flip secondary')}</button></div>
    <details class="cs-origin"><summary>${tt('Origin & offsets (advanced)')}</summary>
    ${(['X', 'Y', 'Z'] as Axis[]).map((a) => row(a, a, `<select id="cs-o${a}">${MW.featOptions('origin', cs.origin[a].fid)}</select><input id="cs-off${a}" class="cs-off" type="text" inputmode="decimal" data-num="signed" value="${cs.origin[a].off}" title="${tt('Offset [mm]')}">${cs.origin[a].auto ? `<small class="cs-auto" title="${esc(tt(cs.origin[a].auto!))}">auto</small>` : ''}`)).join('')}
    <p class="note">${tt('X, Y and Z here are offsets in millimetres along those axes. They are added after the origin feature. They are not the point an axis points toward. 0 leaves the origin on that feature.')} <a href="#" id="cs-help">${tt('Why?')}</a></p></details>
    <div class="row"><label><input type="checkbox" id="cs-act" ${e.activate ? 'checked' : ''}> ${tt('Activate after creation')}</label></div>
    <div class="row"><button class="btn primary" id="cs-ok" ${r.error ? 'disabled' : ''}>✓ ${e.orig ? tt('Apply') : tt('Create')}</button><button class="btn" id="cs-cancel">✕ ${tt('Cancel')}</button></div>`;
  const q = <T extends HTMLElement>(sel: string) => d.querySelector<T>(sel)!;
  const fid = (v: string) => (v === '' ? null : Number(v));
  q<HTMLInputElement>('#cs-name').onchange = (ev) => { cs.name = safeName((ev.target as HTMLInputElement).value, cs.name); (ev.target as HTMLInputElement).value = cs.name; MW.renderModeBar(); MW.renderScene(); };
  const ax = (v: string): [Axis, boolean] => [v.slice(1) as Axis, v[0] === '-'];
  for (const k of ['p', 's', 't'] as const) {
    q<HTMLSelectElement>('#cs-' + k).onchange = (ev) => { MW.csSlotSet(cs, k, fid((ev.target as HTMLSelectElement).value)); MW.renderAll(); };
    q<HTMLSelectElement>('#cs-' + k + 'a').onchange = (ev) => { const ref = MW.slotRef(cs, k); [ref.axis, ref.flip] = ax((ev.target as HTMLSelectElement).value);
      if (k !== 't') { const t = MW.slotRef(cs, 't'), rest = (['X', 'Y', 'Z'] as Axis[]).find((a) => a !== cs.primary.axis && a !== cs.secondary.axis); if (rest) t.axis = rest; }
      MW.csRefreshDatums(cs); MW.renderAll(); };
    d.querySelector<HTMLSelectElement>('#cs-' + k + '-lock')?.addEventListener('change', (ev) => {
      const ref = MW.slotRef(cs, k), v = (ev.target as HTMLSelectElement).value as DatumLock;
      if (v === 'direction' || v === 'origin' || v === 'both') ref.lock = v;
      MW.csRefreshDatums(cs); MW.renderAll();
    });
  }
  d.querySelectorAll<HTMLButtonElement>('[data-flip]').forEach((b) => (b.onclick = () => { const ref = MW.slotRef(cs, b.dataset.flip as 'p' | 's'); ref.flip = !ref.flip; MW.renderAll(); }));
  q('#cs-rot').onclick = () => { rotate90(cs); MW.csRefreshDatums(cs); MW.renderAll(); };
  for (const a of ['X', 'Y', 'Z'] as Axis[]) {
    q<HTMLSelectElement>('#cs-o' + a).onchange = (ev) => { cs.origin[a].fid = fid((ev.target as HTMLSelectElement).value); cs.origin[a].auto = undefined; MW.renderAll(); };
    q<HTMLInputElement>('#cs-off' + a).onchange = (ev) => { const v = parseNum((ev.target as HTMLInputElement).value); if (v != null && isFinite(v)) cs.origin[a].off = v; MW.renderAll(); };
  }
  d.querySelectorAll<HTMLInputElement>('[data-dof]').forEach((i) => (i.onchange = () => { const st = i.dataset.dof![0] as 'p' | 's' | 't', ax2 = i.dataset.dof![1] as Axis, id = MW.slotRef(cs, st).fid;
    cs.origin[ax2] = i.checked ? { ...cs.origin[ax2], fid: id, auto: undefined } : { ...cs.origin[ax2], fid: null, auto: undefined }; MW.renderAll(); }));
  d.querySelector('#cs-help')?.addEventListener('click', (ev) => { ev.preventDefault(); MW.showDocs('csys'); });
  d.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach((b) => (b.onclick = () => { e.field = e.field === b.dataset.pick ? null : (b.dataset.pick as CsField); MW.renderAll(); if (MW.isPhone() && e.field) MW.togglePanel('dialog', false); }));
  q<HTMLInputElement>('#cs-act').onchange = (ev) => { e.activate = (ev.target as HTMLInputElement).checked; };
  q('#cs-ok').onclick = () => MW.csOk(); q('#cs-cancel').onclick = () => MW.csCancel();
}

MW.csSpec = function csSpec(): CtxSpec {
  const e = MW.state.csEdit!, r = MW.csResult(e.draft);
  const chips = (['p', 's', 't'] as const).map((k) => {
    const ref = MW.slotRef(e.draft, k), id = ref.fid;
    return `<button data-csf="${k}" class="cp-chip ${e.field === k ? 'on' : ''}" title="${MW.csFieldName(k)}">${k === 'p' ? '1' : k === 's' ? '2' : '3'}: ${id != null ? esc(MW.nameOf(id)) + ` <small>${ref.flip ? '−' : '+'}${ref.axis}</small>` : '…'}</button>`; }).join('')
    + `<button data-csrot class="cp-chip" title="${tt('Rotate the system by 90° about the primary axis')}">⟳ 90°</button>`;
  return {
    title: `${ICON.csys} ${esc(e.draft.name)}`,
    controls: chips,
    stats: `<span class="cp-kv"><small>${tt('DOF')}</small><b>${r.error ? '—' : r.dof}/6</b></span>${r.error ? `<span class="cp-hint">⚠ ${tt(r.error)}</span>` : e.field ? `<span class="cp-hint">${tt('Pick: {0}', MW.csFieldName(e.field))}</span>` : ''}`,
    bind: (el) => { el.querySelectorAll<HTMLButtonElement>('[data-csf]').forEach((b) => (b.onclick = () => { e.field = e.field === b.dataset.csf ? null : (b.dataset.csf as CsField); MW.renderAll(); }));
      el.querySelector<HTMLButtonElement>('[data-csrot]')?.addEventListener('click', () => { rotate90(e.draft); MW.csRefreshDatums(e.draft); MW.renderAll(); }); },
    ok: { run: MW.csOk, disabled: !!r.error, title: tt('Create coordinate system (Enter)') },
    cancel: { run: MW.csCancel, title: tt('Cancel (Esc)') },
  };
}

MW.renderCsDialog = function renderCsDialog(d: HTMLElement) {
  const id = MW.state.csSel!, cs = MW.csById(id), r = cs ? MW.csResult(cs) : null, fr = cs ? r!.frame : null;
  const v3 = (v: number[]) => v.map((x) => x.toFixed(4)).join('  ');
  const def: [string, string][] = cs ? [
    [tt('Primary'), `${esc(MW.nameOf(cs.primary.fid))} → ${cs.primary.flip ? '−' : '+'}${cs.primary.axis}`],
    [tt('Secondary'), `${esc(MW.nameOf(cs.secondary.fid))} → ${cs.secondary.flip ? '−' : '+'}${cs.secondary.axis}`],
    ...(['X', 'Y', 'Z'] as Axis[]).map((a) => [tt('Origin {0}', a), `${esc(MW.nameOf(cs.origin[a].fid))}${cs.origin[a].off ? ` ${MW.sgn(cs.origin[a].off, 3)} mm` : ''}`] as [string, string]),
    [tt('DOF locked'), r!.error ? '—' : `${r!.dof}/6`]] : [[tt('Definition'), tt('global machine/data coordinates')]];
  const geo: [string, string][] = fr ? [[tt('Origin'), v3(fr.o)], ['X', v3(fr.R[0])], ['Y', v3(fr.R[1])], ['Z', v3(fr.R[2])]] : cs ? [] : [[tt('Origin'), '0  0  0']];
  d.innerHTML = `<h3>${ICON.csys} ${cs ? esc(cs.name) : tt('Global (WCS)')} ${MW.state.activeCs === (cs ? id : null) ? `<span class="sub">● ${tt('active')}</span>` : ''}</h3>
    ${cs ? `<div class="row"><label>${tt('Name')}</label><input id="csd-name" value="${esc(cs.name)}"></div>` : ''}
    ${r?.error ? `<div class="cs-dof err">⚠ ${tt(r.error)}</div>` : ''}${r?.warnings.map((w: string) => `<div class="note">⚠ ${tt(w)}</div>`).join('') ?? ''}
    ${MW.kv(def)}${geo.length ? `<h4>${tt('In global coordinates')}</h4>${MW.kv(geo)}` : ''}
    <div class="row">${MW.state.activeCs === (cs ? id : null) ? '' : `<button class="btn primary" id="csd-act">● ${tt('Activate')}</button>`}${cs ? `<button class="btn" id="csd-edit">✎ ${tt('Edit …')}</button>` : ''}
      <button class="btn" id="csd-view">⬇ ${tt('View along Z')}</button>${cs ? `<button class="btn warn" id="csd-del">✕ ${tt('Delete')}</button>` : ''}</div>`;
  d.querySelector<HTMLInputElement>('#csd-name')?.addEventListener('change', (ev) => { cs!.name = safeName((ev.target as HTMLInputElement).value, cs!.name); (ev.target as HTMLInputElement).value = cs!.name; MW.renderAll(); MW.renderCsIndicator(); });
  d.querySelector('#csd-act')?.addEventListener('click', () => MW.csActivate(cs ? id : null));
  d.querySelector('#csd-edit')?.addEventListener('click', () => MW.csEditStart(id));
  d.querySelector('#csd-view')?.addEventListener('click', () => MW.csViewZ(cs ? id : null));
  d.querySelector('#csd-del')?.addEventListener('click', () => MW.csDelete(id));
}

MW.csTree = function csTree(node: (html: string, cls: string, onClick?: (e: MouseEvent) => void, sel?: boolean, fid?: number, eye?: HTMLElement) => HTMLElement) {
  node(`<span class="tw">▾</span>${ICON.folder}${tt(TREE_GROUPS[3].name)} (${MW.state.csys.length + 1})`, 'indent1 grp-cs', undefined, false, undefined,
    MW.eyeBtn(MW.state.showCs, () => { MW.state.showCs = !MW.state.showCs; MW.renderAll(); }));
  const item = (id: number, name: string, extra: string, cs?: CSys) => {
    const act = MW.state.activeCs === (cs ? id : null);
    const n = node(`<span class="tw"></span><span class="cs-dot" title="${act ? tt('active') : tt('Activate')}">${act ? '●' : '○'}</span>${ICON.csys}${act ? `<b>${name}</b>` : name}${extra}`, 'indent2 cs-node', () => MW.csSelect(id), MW.state.csSel === id, undefined,
      cs ? MW.eyeBtn(cs.visible, () => { cs.visible = !cs.visible; MW.renderTree(); MW.renderScene(); MW.scheduleAutosave(); }) : MW.eyeBtn(MW.wcsVisible, () => MW.setWcsVisible(!MW.wcsVisible)));
    n.dataset.csid = String(id); n.dataset.gk = 'cs' + id;
    n.querySelector<HTMLElement>('.cs-dot')!.onclick = (e) => { e.stopPropagation(); MW.csActivate(cs ? id : null); };
    n.ondblclick = () => (cs ? MW.csEditStart(id) : MW.csActivate(null));
    n.oncontextmenu = (e) => { e.preventDefault(); MW.openCsContext(e.clientX, e.clientY, id); };
    let t = 0; n.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; const x = e.clientX, y = e.clientY; t = window.setTimeout(() => MW.openCsContext(x, y, id), 550); });
    n.addEventListener('pointerup', () => clearTimeout(t)); n.addEventListener('pointermove', () => clearTimeout(t));
  };
  item(0, tt('Global (WCS)'), '');
  for (const cs of MW.state.csys) {
    const r = MW.csResult(cs);
    item(cs.id, esc(cs.name), ` <span class="sub">${r.error ? '⚠ ' + tt(r.error) : `🔗 ${r.dof}/6`}</span>`, cs);
  }
}

MW.openCsContext = function openCsContext(x: number, y: number, id: number) {
  const cs = MW.csById(id); MW.csSelect(id);
  const items: ([string, () => void] | null)[] = [[`● ${tt('Activate')}`, () => MW.csActivate(cs ? id : null)]];
  if (cs) items.push([`✎ ${tt('Edit …')}`, () => MW.csEditStart(id)], [`ⓘ ${tt('Properties')}`, () => { setPaneOpen('dialog', true); MW.togglePanel('dialog', true); }],
    [cs.visible ? `👁 ${tt('Hide triad')}` : `👁 ${tt('Show triad')}`, () => { cs.visible = !cs.visible; MW.renderAll(); }],
    [`✎ ${tt('Rename …')}`, () => { setPaneOpen('dialog', true); MW.togglePanel('dialog', true); setTimeout(() => MW.$<HTMLInputElement>('#csd-name')?.select(), 30); }]);
  items.push([`⬇ ${tt('View along Z')}`, () => MW.csViewZ(cs ? id : null)]);
  if (!cs) items.push([MW.wcsVisible ? `👁 ${tt('Hide triad')}` : `👁 ${tt('Show triad')}`, () => MW.setWcsVisible(!MW.wcsVisible)], [`⌖ ${tt('Center on origin')}`, () => MW.centerOnWcs()]);
  else items.push([`⌖ ${tt('Center on origin')}`, () => { const r = MW.csResult(cs); if (r.frame) { MW.viewer.focus(r.frame.o as [number, number, number], (MW.state.data?.diag ?? 100) / 6); MW.status(tt('{0}: origin centered.', cs.name)); } }]);
  if (cs) items.push(null, [`✕ ${tt('Delete')}`, () => MW.csDelete(id)]);
  MW.ctxMenu.className = 'ctx-menu';
  MW.ctxMenu.innerHTML = items.map((it, i) => (it ? `<button data-i="${i}">${esc(it[0])}</button>` : '<hr>')).join('');
  (MW.ctxMenu as Element).querySelectorAll<HTMLButtonElement>('button').forEach((b) => (b.onclick = () => { MW.ctxMenu.classList.add('hidden'); items[+b.dataset.i!]![1](); }));
  MW.ctxMenu.style.left = Math.min(x, innerWidth - MW.ctxMenu.offsetWidth - 4) + 'px'; MW.ctxMenu.style.top = Math.min(y, innerHeight - MW.ctxMenu.offsetHeight - 4) + 'px';
}

MW.setWcsVisible = function setWcsVisible(on: boolean) { MW.wcsVisible = on; localStorage.setItem('mw3d-wcs', on ? '1' : '0'); document.getElementById('btn-toggle-wcs')?.classList.toggle('on', on); MW.renderAll(); }

MW.centerOnWcs = function centerOnWcs() { if (!MW.wcsVisible) MW.setWcsVisible(true); MW.viewer.focus([0, 0, 0], (MW.state.data?.diag ?? 100) / 6); MW.status(tt('Global (WCS) origin centered.')); }

MW.renderCsTriads = function renderCsTriads() {
  if (MW.wcsVisible && MW.state.showCs && !MW.state.csEdit) MW.viewer.addTriad([0, 0, 0], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], tt('Global (WCS)'), MW.state.activeCs == null);
  if (MW.state.csEdit) { const r = MW.csResult(MW.state.csEdit.draft); if (r.frame) MW.viewer.addTriad(r.frame.o, r.frame.R, MW.state.csEdit.draft.name, true, true); }
  if (!MW.state.showCs) return;
  for (const cs of MW.state.csys) {
    if (!cs.visible || MW.state.csEdit?.orig === cs) continue;
    const r = MW.csResult(cs); if (r.frame) MW.viewer.addTriad(r.frame.o, r.frame.R, cs.name, MW.state.activeCs === cs.id);
  }
}

/** Lower-right indicator "CS: name" – click for a quick switch. */
MW.renderCsIndicator = function renderCsIndicator() {
  let el = document.getElementById('cs-ind');
  if (!el) {
    el = document.createElement('button'); el.id = 'cs-ind'; MW.viewer.el.appendChild(el);
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.onclick = (e) => {
      // a canvas tap's delayed click must not open this menu over the Create button
      if (performance.now() - MW.lastCanvasPointer < 500) { e.preventDefault(); e.stopPropagation(); return; }
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const items: [string, () => void][] = [[`${MW.state.activeCs == null ? '● ' : '○ '}${tt('Global (WCS)')}`, () => MW.csActivate(null)],
        ...MW.state.csys.map((c) => [`${MW.state.activeCs === c.id ? '● ' : '○ '}${c.name}`, () => MW.csActivate(c.id)] as [string, () => void]), [`＋ ${tt('New 3-2-1 …')}`, () => MW.csNew()]];
      MW.ctxMenu.className = 'ctx-menu';
      MW.ctxMenu.innerHTML = items.map((it, i) => `<button data-i="${i}">${esc(it[0])}</button>`).join('');
      (MW.ctxMenu as Element).querySelectorAll<HTMLButtonElement>('button').forEach((b) => (b.onclick = () => { MW.ctxMenu.classList.add('hidden'); items[+b.dataset.i!][1](); }));
      MW.ctxMenu.style.left = Math.max(4, Math.min(r.right - MW.ctxMenu.offsetWidth, innerWidth - MW.ctxMenu.offsetWidth - 4)) + 'px'; MW.ctxMenu.style.top = Math.max(4, r.top - MW.ctxMenu.offsetHeight - 4) + 'px';
    };
  }
  const cs = MW.csById(MW.state.activeCs), err = cs ? MW.csResult(cs).error : undefined;
  el.classList.toggle('hidden', !MW.state.data && !cad.faces.length); el.classList.toggle('local', !!cs);
  el.innerHTML = `${ICON.csys}<span>${tt('CS')}: <b>${esc(MW.activeCsName())}</b>${err ? ' ⚠' : ''}</span>`;
  el.title = err ? tt('{0}: {1} – global coordinates are used.', cs!.name, tt(err)) : tt('Active coordinate system – click to switch');
}
