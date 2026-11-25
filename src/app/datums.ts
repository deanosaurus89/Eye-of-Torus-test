// UI module: datums
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.
import { registerPickTool, installPickMode, pickModeActive } from '../ui/pickmode';

import { pickGesture } from '../ui/pointertap';

import { esc } from '../core/html'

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


/** Bezugsbuchstaben zuweisen (null = entfernen). Ist der Buchstabe vergeben, werden die Buchstaben getauscht. */
MW.setDatum = function setDatum(f: FeatureView, letter: string | null) {
  const old = f.datum;
  if (letter && old === letter) return;
  if (letter) {
    const other = MW.state.features.find((g) => g.id !== f.id && g.datum === letter);
    if (other) { other.datum = old; MW.toast(old ? tt('Datums swapped: {0} = {1}, {2} = {3}', f.name, letter, other.name, old) : tt('{0} moved from {1} to {2} – {1} has no datum any more', letter, other.name, f.name)); }
    else MW.toast(old ? tt('Datum {0} → {1} renamed ({2})', old, letter, f.name) : tt('Datum {0} = {1}', letter, f.name));
    f.datum = letter;
  } else {
    f.datum = undefined;
    const n = MW.dependents(f.id).length;
    MW.toast(tt('Datum {0} removed', old ?? '') + (n ? tt(' – {0} control(s) marked as “datum removed”', n) : ''));
  }
  MW.renderAll();
}

MW.defaultDatums = function defaultDatums(kind: ControlKind, fid: number): number[] {
  const ds = MW.datumFeatures().filter((d) => d.id !== fid);
  if (!isDatumControl(kind)) return [];
  const [, mx] = DATUM_COUNT[kind];
  if (['Koaxialität', 'Konzentrizität', 'Rundlauf', 'Gesamtrundlauf'].includes(kind)) {
    const a = ds.find((d) => datumKind(d.type) === 'axis') ?? ds[0]; return a ? [a.id] : [];
  }
  return ds.slice(0, mx).map((d) => d.id);
}

/** TED inputs (theoretically exact dimensions) of a datum control: empty until entered, required ones marked;
 *  'Use actual as nominal' only in the ⋯ menu. */
/** Ø toggle of axis orientation controls (zone shape): applies to perpendicularity/parallelism/angularity of a cylinder/cone axis. */
MW.diaInfo = function diaInfo(c: Control, f?: FeatureView): { applies: boolean; on: boolean } {
  const D = MW.state.features.find((x) => x.id === c.datumIds?.[0]);
  if (!f || !D || !['Rechtwinkligkeit', 'Parallelität', 'Neigung'].includes(c.kind) || (f.type !== 'Zylinder' && f.type !== 'Kegel')) return { applies: false, on: false };
  return { applies: true, on: c.dia ?? defaultDia(c.kind, D.type === 'Ebene') };
}

MW.diaButton = function diaButton(c: Control, f: FeatureView, after: () => void): HTMLButtonElement {
  const b = document.createElement('button'), on = MW.diaInfo(c, f).on; b.className = 'btn dia-tg' + (on ? ' on' : ''); b.textContent = on ? `Ø ${tt('cylinder')}` : `∥ ${tt('2 planes')}`;
  b.title = (on ? tt('Zone shape: CYLINDER Ø t around the nominal axis (drawing shows Ø before the tolerance value).') : tt('Zone shape: TWO PARALLEL PLANES t apart (drawing shows no Ø; direction = worst case if the drawing gives none).')) + ' ' + tt('Click to switch the zone shape. The zone is always drawn in Analyze.');
  b.onclick = (e) => { e.stopPropagation(); c.dia = !on; after(); }; return b;
}

/** Datum reference frame input as slots: primary (placeholder) → secondary appears once filled → tertiary.
 *  Each slot lists the defined datums; datum features of size get a material modifier (Ⓜ/Ⓛ → datum shift). */
MW.datumSlots = function datumSlots(c: Control, f: FeatureView, after: () => void): HTMLElement {
  const box = document.createElement('span'); box.className = 'dslots';
  const mx = DATUM_COUNT[c.kind as keyof typeof DATUM_COUNT]?.[1] ?? 1, ids = c.datumIds ?? [], NAMES = [tt('Primary'), tt('Secondary'), tt('Tertiary')];
  const commit = (n: number[], mods: ('M' | 'L' | null)[]) => { c.datumIds = n; c.datumMods = mods.some(Boolean) ? mods.slice(0, n.length) : undefined; after(); };
  for (let i = 0; i < mx && i <= ids.length; i++) {
    if (i > 0) box.append('|');
    const sel = document.createElement('select'); sel.className = 'dslot' + (i === 0 && !ids.length ? ' req' : ''); sel.dataset.slot = String(i);
    sel.title = tt('{0} datum (drawing order). Only datums defined in the tree are listed', NAMES[i]);
    const avail = MW.datumFeatures().filter((d) => d.id !== f.id && !ids.slice(0, i).includes(d.id));
    sel.innerHTML = `<option value="">${NAMES[i]}…</option>` + avail.map((d) => `<option value="${d.id}" ${ids[i] === d.id ? 'selected' : ''}>${esc(d.datum)} · ${esc(d.name)}</option>`).join('');
    sel.onchange = () => { const v = sel.value ? +sel.value : null, n = ids.slice(0, i), mods = (c.datumMods ?? []).slice(0, i);
      if (v != null) { n.push(v); mods.push(null); for (const id of ids.slice(i + 1)) if (id !== v) { n.push(id); mods.push(null); } }
      if (!n.length) { MW.toast(tt('A datum control needs at least a primary datum.')); after(); return; }
      commit(n, mods); };
    box.appendChild(sel);
    const d = ids[i] != null ? MW.state.features.find((x) => x.id === ids[i]) : undefined;
    if (d && c.kind === 'Position' && (d.type === 'Zylinder' || d.type === 'Kreis')) {
      const m = document.createElement('select'); m.className = 'dmod'; m.title = tt('Material modifier of this datum: Ⓜ/Ⓛ lets the datum frame shift by the departure of the datum feature from its MMC/LMC size');
      const cur = c.datumMods?.[i] ?? ''; m.innerHTML = ['', 'M', 'L'].map((v) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${v ? MOD_SYM[v as 'M' | 'L'] : '–'}</option>`).join('');
      m.onchange = () => { const mods = ids.map((_, j) => c.datumMods?.[j] ?? null); mods[i] = (m.value || null) as any; commit(ids.slice(), mods); };
      box.appendChild(m);
    }
  }
  return box;
}

/** Status badge; an unconfirmed nominal keeps the verdict but marks it as provisional. */
MW.stHtml = function stHtml(r: { status: string; flag?: string }): string {
  if (r.flag === NOMINAL_UNCONFIRMED) return `<span class="st ${r.status} unconf" title="${tt('Computed with TED suggested from the actual part – confirm ✓ or enter the drawing values')}">${statusText(r.status as any)}?</span> <span class="flag unconf">${tt('Nominal unconfirmed')}</span>`;
  return `<span class="st ${r.status === '—' ? 'none' : r.status}">${statusText(r.status as any)}</span>`;
}

/** One TED input: confirmed value (normal), suggestion from the actual part (grey italic + ✓), optional or not applicable. */
/** Direction (world vector) described in the current display CS, e.g. "+X (Global (WCS))" or "≈ −Y, 3.2° off". */
/** Control whose datum reference frame is being edited: selected control, analysed control, or the Position/Profile
 *  control of the selected feature (Control Properties). */
MW.drfControl = function drfControl(): Control | undefined {
  const pick = (c?: Control) => (c && c.datumIds?.length && isDatumControl(c.kind) ? c : undefined);
  return pick(MW.state.controls.find((c) => c.id === (MW.state.selControl ?? MW.state.an.ctrl)))
    ?? (MW.state.sel.length === 1 ? MW.state.controls.find((c) => c.featureIds[0] === MW.state.sel[0] && (c.kind === 'Position' || c.kind === 'Profil (Bezug)') && c.datumIds?.length) : undefined);
}

/** DRF triad (origin + axes of the datum system, contact datums as in the evaluation) while a datum control is edited. */
MW.renderDrfTriad = function renderDrfTriad() {
  const c = MW.drfControl(); if (!c) return;
  const ds = (c.datumIds ?? []).map((i) => MW.state.features.find((x) => x.id === i)); if (ds.some((d) => !d?.measured || !d.datum)) return;
  try { const F = buildDRF(simulateDatums(ds as Feature[], MW.ctx).feats); MW.viewer.addTriad(F.o, [F.x, F.y, F.z], `DRF ${F.text}`, false, true); } catch { /* incomplete DRF */ }
}

MW.dirName = function dirName(w: number[]): string {
  const fr = MW.activeFrame(), d = fr ? csDir(fr, w as Vec3) : w, i = [0, 1, 2].reduce((q, k) => (Math.abs(d[k]) > Math.abs(d[q]) ? k : q), 0);
  const L = Math.hypot(d[0], d[1], d[2]) || 1, off = (Math.acos(Math.min(1, Math.abs(d[i]) / L)) * 180) / Math.PI;
  return `${off > 0.5 ? '≈ ' : ''}${d[i] < 0 ? '−' : '+'}${'XYZ'[i]} ${tt('of {0}', MW.activeCsName())}${off > 0.5 ? ` (${MW.fmt(off, 1)}° ${tt('off')})` : ''}`;
}

/** TED field label by drawing meaning: “from B” (location measured from datum B) – DRF axis + display direction in the tooltip. */
MW.tedLabel = function tedLabel(t: TedField): string { return t.from && t.k <= 2 ? tt('from {0}', t.from) : t.label; }

MW.tedDirTip = function tedDirTip(t: TedField): string { return t.dirW && t.k <= 2 ? ` · ${tt('DRF axis {0} = {1}', 'XYZ'[t.k], MW.dirName(t.dirW))}` : ''; }

MW.tedEl = function tedEl(c: Control, t: TedField, after: () => void, inline = false): HTMLElement {
  const wrap = document.createElement(inline ? 'label' : 'span'); wrap.className = 'ted-f ' + t.state;
  const conf = c.basic?.[t.k] != null && isFinite(c.basic[t.k]!), sug = !conf && t.state === 'req' && t.sug != null;
  if (inline) wrap.append(MW.tedLabel(t) + ' ');
  const i = document.createElement('input'); i.inputMode = 'decimal'; i.dataset.num = 'signed'; i.className = 'ted' + (sug ? ' sug' : '') + (t.state === 'req' && !conf && !sug ? ' req' : '');
  i.dataset.ted = String(t.k);
  i.value = conf ? String(c.basic![t.k]) : sug ? String(t.sug) : '';
  i.placeholder = t.state === 'free' ? tt('n/a') : t.state === 'opt' ? tt('optional') : tt('required');
  i.disabled = t.state === 'free';
  i.title = tt(t.why) + MW.tedDirTip(t) + (sug ? ' · ' + tt('Suggested from the actual part (unconfirmed): tick ✓ to confirm, or type the drawing value') : '');
  const set = (v: number | null) => { const b = c.basic ?? []; while (b.length <= t.k) b.push(null); b[t.k] = v; c.basic = b; after(); };
  i.onchange = () => { const s2 = i.value.replace(',', '.').trim(), v = s2 === '' ? null : Number(s2); if (v != null && !isFinite(v)) return; set(v); };
  wrap.appendChild(i);
  if (sug) { const ok = document.createElement('button'); ok.className = 'btn ted-ok'; ok.textContent = '✓'; ok.dataset.cf = String(t.k); ok.title = tt('Confirm the suggested value {0} as TED from the drawing', String(t.sug)); ok.onclick = (e) => { e.stopPropagation(); set(t.sug); }; wrap.appendChild(ok); }
  return wrap;
}

MW.tedConfirmAll = function tedConfirmAll(c: Control, spec: TedField[], after: () => void): HTMLButtonElement | null {
  const open = spec.filter((t) => t.state === 'req' && t.sug != null && (c.basic?.[t.k] == null)); if (open.length < 2) return null;
  const b = document.createElement('button'); b.className = 'btn ted-ok all'; b.textContent = '✓ ' + tt('all'); b.title = tt('Confirm all suggested TED values (only if they match the drawing)');
  b.onclick = (e) => { e.stopPropagation(); const bb = c.basic ?? []; while (bb.length < 7) bb.push(null); for (const t of open) bb[t.k] = t.sug; c.basic = bb; after(); }; return b;
}

MW.tedInputs = function tedInputs(c: Control, f: FeatureView, lab: (t: string, el: HTMLElement) => void) {
  const ds = (c.datumIds ?? []).map((i) => MW.state.features.find((x) => x.id === i));
  const spec = tedSpec(c, f, ds, MW.ctx);
  for (const t of spec) lab(MW.tedLabel(t), MW.tedEl(c, t, () => MW.renderAll()));
  const all = MW.tedConfirmAll(c, spec, () => MW.renderAll()); if (all) lab('', all);
}

MW.modButton = function modButton(c: Control, after: () => void): HTMLButtonElement {
  const b = document.createElement('button'); b.className = 'btn mod-tg' + (c.mod ? ' on' : ''); b.textContent = c.mod ? MOD_SYM[c.mod] : 'Ⓜ/Ⓛ';
  b.title = tt('Material modifier on the tolerance: none → Ⓜ maximum material (bonus as the hole grows / shaft shrinks) → Ⓛ least material. Needs a Diameter control with nominal and tolerances on the feature');
  b.onclick = (e) => { e.stopPropagation(); c.mod = c.mod == null ? 'M' : c.mod === 'M' ? 'L' : undefined; after(); }; return b;
}

MW.czButton = function czButton(c: Control, after: () => void): HTMLButtonElement {
  const on = c.cz !== false, b = document.createElement('button'); b.className = 'btn cz-tg' + (on ? ' on' : ''); b.textContent = on ? 'CZ' : 'SZ';
  b.title = on ? tt('Common zone (CZ): all holes of the pattern are checked together, the pattern may only move as one. Click for separate zones') : tt('Separate zones (SZ): each hole is checked on its own. Click for a common zone (CZ)');
  b.onclick = (e) => { e.stopPropagation(); c.cz = !on; after(); }; return b;
}

/** Per-hole table of a Position control (pattern and/or Ⓜ/Ⓛ): Ø, permitted t (+bonus), margin; worst-margin hole marked. */
MW.membersHtml = function membersHtml(c: Control, r: ControlResult, open = false): string {
  const M = r.members; if (!M || (M.length < 2 && !c.mod)) return '';
  const rows = M.map((m, i) => `<tr class="${i === r.worst ? 'worst' : ''}${m.margin < 0 ? ' nio' : ''}"><td>${i === r.worst ? '▶ ' : ''}${esc(m.name)}</td><td>${MW.fmt(m.dia, 4)}</td>${c.mod ? `<td title="${MW.bonusTip(m.bx)}">${m.bx ? (m.bx.beyond ? '⚠ ' : '') + MW.fmt(m.bx.ms, 4) : '—'}</td>` : ''}<td>${MW.fmt(c.tolUp, 4)}${c.mod ? ` + ${MW.fmt(m.bonus, 4)}` : ''}</td><td>${MW.fmt(m.tol, 4)}</td><td>${MW.sgn(m.margin, 4)}</td></tr>`).join('');
  const w = M[r.worst ?? 0];
  return `<details class="pm" ${open ? 'open' : ''}><summary title="${tt('Per hole: measured position Ø, permitted tolerance (t + bonus from Ⓜ/Ⓛ) and margin = permitted − measured. ▶ = hole with the smallest margin (decides OK/NOK)')}">${M.length > 1 ? tt('{0} holes', M.length) + ' · ' : ''}${M.length > 1 ? tt('worst margin') : tt('margin')} ${MW.sgn(w.margin, 4)}${M.length > 1 ? ` (${esc(w.name)})` : ''}</summary>
    <table><thead><tr><th>${tt('Hole')}</th><th title="${tt('Position Ø (measured)')}">${tt('Pos. Ø')}</th>${c.mod ? `<th title="${tt('Mating size used for the bonus (hover a value for details)')}">${tt('size Ø')}</th>` : ''}<th>t${c.mod ? ' + ' + tt('bonus') : ''}</th><th>${tt('permitted')}</th><th>${tt('margin')}</th></tr></thead><tbody>${rows}</tbody></table></details>`;
}

/** Ⓜ/Ⓛ: permitted tolerance as a sum, 'tol 0.100 + bonus 0.030 = 0.130' (worst member), or null without a modifier. */
MW.tolSum = function tolSum(c: Control, r: ControlResult, d = 3): string | null {
  if (!c.mod || r.measured == null || r.flag === NOMINAL_MISSING) return null;
  const m = r.members?.[r.worst ?? 0], b = m ? m.bonus : (r.bonus ?? 0);
  return `${tt('tol')} ${MW.fmt(c.tolUp, d)} + ${tt('bonus')} ${MW.fmt(b, d)} = ${MW.fmt(c.tolUp + b, d)}`;
}

/** Tooltip with the size behind the bonus: hole/shaft, mating size vs Gauss Ø, MMC/LMC, why no bonus. */
MW.bonusTip = function bonusTip(bx?: BonusInfo): string {
  if (!bx) return tt('Bonus tolerance from Ⓜ/Ⓛ (added to the tolerance)');
  const M = bx.mod === 'M', lim = M ? 'MMC' : 'LMC';
  const size = M ? (bx.hole ? tt('mating size (largest inscribed cylinder)') : tt('mating size (smallest circumscribed cylinder)')) : (bx.hole ? tt('least-material size (smallest circumscribed cylinder)') : tt('least-material size (largest inscribed cylinder)'));
  return `${bx.hole ? tt('Hole') : tt('Shaft')} · ${size} Ø ${MW.fmt(bx.ms, 4)}${bx.gauss != null ? ` (${tt('Gauss')} Ø ${MW.fmt(bx.gauss, 4)})` : ''} · ${tt('size')} ${MW.fmt(bx.nominal, 3)} ${MW.sgn(bx.tolUp, 3)}/${MW.sgn(bx.tolLo, 3)} · ${lim} ${MW.fmt(bx.limit, 4)} → ${tt('bonus')} ${MW.fmt(bx.bonus, 4)}`
    + (bx.beyond ? ` · ⚠ ${tt('the size is beyond the {0} – no bonus (scan points inside the hole make the inscribed size smaller than the Gauss Ø)', lim)}` : bx.capped ? ` · ⚠ ${tt('capped at the size tolerance range – size outside its limits')}` : '');
}


MW.seedNominalControls = function seedNominalControls(f: FeatureView) {
  const fit = f.soll?.fit; if (!fit) return;
  // Nothing is ticked on create. Position / midpoint / diameter stay off until the user opts in.
  for (const kind of controlsSeededOnCreate(fit.type)) {
    if (!MW.state.controls.some((c) => c.kind === kind && c.featureIds[0] === f.id)) MW.addControl(kind as ControlKind, f.id);
  }
  MW.refreshNominals(f);
}

MW.refreshNominals = function refreshNominals(f: FeatureView) {
  const fit = f.soll?.fit; if (!fit) return;
  for (const c of MW.state.controls) {
    if (c.featureIds[0] !== f.id) continue;
    const v = nominalOfFit(c.kind, fit);
    if (v != null) applyComputedNominal(c, v);
  }
}

MW.addControl = function addControl(kind: ControlKind, id: number, quiet = false) {
  if (!quiet) MW.checkpoint(tt('Add {0}', kindName(kind)));
  const t = defaultTolerance(kind);
  const c: Control = { id: MW.state.nextCtrl++, kind, featureIds: [id], nominal: t.nominal, tolUp: t.up, tolLo: t.lo };
  const host = MW.state.features.find((x) => x.id === id);
  if (host?.soll?.fit) { const v = nominalOfFit(kind, host.soll.fit); if (v != null) applyComputedNominal(c, v); }
  if (isDatumControl(kind)) { c.datumIds = []; /* no auto-prefill: the user picks Primary (required) → Secondary → Tertiary */ if (kind === 'Neigung') c.basic = [null]; else if (kind === 'Position' || kind === 'Profil (Bezug)') c.basic = [null, null, null]; } // TED never prefilled: user enters drawing values
  MW.state.controls.push(c); MW.applyTol(c);
  MW.state.selControl = MW.state.nextCtrl - 1;
}
