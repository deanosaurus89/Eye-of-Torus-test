// UI module: modebar
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.
import { registerPickTool, installPickMode, pickModeActive } from '../ui/pickmode';

import { pickGesture } from '../ui/pointertap';

import { esc } from '../core/html';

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


MW.sizeRows = function sizeRows(f: FitResult): [string, string][] {
  const r: [string, string][] = [];
  if (f.radius != null && f.type !== 'Langloch') r.push([tt('Ø'), MW.fmt(2 * f.radius)]);
  if (f.type === 'Langloch') r.push([tt('Length'), MW.fmt(f.length)], [tt('Width'), MW.fmt(f.width)]);
  if (f.type === 'Linie') r.push([tt('Length'), MW.fmt(f.length)]);
  return r;
}

/** compact statistics of the current preview */
MW.previewStats = function previewStats(p: Preview): string {
  if (p.method === 'Konstruiert') return '';
  const role = p.role ?? (p.method === 'Klick' || p.method === 'Pinsel' ? 'ist' as const : null);
  // Phase 1 step 2: feedback is exactly point count, form deviation and standard deviation (sizes etc. after ✓ in the tree/dialog)
  const m = p.fit, std = m.nurbs ? m.nurbs.std : m.rms;
  const pts = p.aux ? `${p.indices.length} <small class="cp-aux-n" title="${tt('Points on the auxiliary plane')}">+ ${p.aux.refId ? esc(MW.nameOf(p.aux.refId)) : p.aux.indices.length + ' ' + tt('aux.')}</small>` : String(p.indices.length);
  const formLabel = m.nurbs ? tt('Surface profile') : MW.formName(m.type);
  if (role && featureBuilderLayout(localStorage.getItem('mw3d-fb-layout')) === 'compact')
    return compactStatHtml(role, roleWord(role), ICON[m.type] ?? '', formLabel, MW.fmt(m.form), tt('Std. dev.'), MW.fmt(std));
  const rows: [string, string, string][] = [[tt('Points'), role === 'soll' ? '—' : pts, 'pts'], [formLabel, MW.fmt(m.form), 'form'], [tt('Std. dev.'), MW.fmt(std), 'std']];
  return MW.sideBadge(role, m.type) + `<span class="cp-type">${ICON[m.type] ?? ''} ${typeName(m.type)}</span>` + rows.map(([k, v, c]) => `<span class="cp-kv" data-kv="${c}"><small>${k}</small><b>${v}</b></span>`).join('');
}

MW.renderModeBar = function renderModeBar() {
  MW.fbPending = null;
  document.body.classList.remove('fb-dialog');
  document.body.classList.toggle('nominal-cursor', MW.state.mode?.kind === 'fit' && MW.state.opts.side === 'soll');
  const spec = MW.ctxSpec(); setCtx('mesh', spec); setCtx('tool', MW.analysisSpec());
  if (MW.fbPending) document.body.classList.add('fb-dialog');
  MW.placeFloaters();
}

MW.ctxSpec = function ctxSpec(): CtxSpec | null {
  if (!MW.state.data && !cad.faces.length) return null;
  if (MW.pe.tool === 'curve') return { title: `〰 ${tt('Draw curve')} · <b>${MW.curveDraft.length}</b> ${tt('pts')}`,
    ok: { run: () => MW.curveFinish(), disabled: MW.curveDraft.length < 2, title: tt('Create curve') }, undo: { run: () => { MW.curveDraft.pop(); MW.renderAll(); }, disabled: !MW.curveDraft.length }, cancel: { run: () => MW.peExit() } };
  if (MW.pe.tool === 'erase') return { title: `✧ ${tt('Magic eraser')}`, cls: 'brush',
    controls: `<label>r <input id="cp-rad" data-num="abs" type="number" min="0.1" step="0.1" value="${MW.pe.radius}" inputmode="decimal"> mm</label><span><b>${MW.peCount}</b> ${tt('pts')}</span>
      <button data-a="pe-clear" ${MW.peCount ? '' : 'disabled'}>${tt('Clear selection')}</button><button data-a="pe-undo" ${MW.canUndo() ? '' : 'disabled'} title="${tt('Undo')}">↶ ${tt('Undo')}</button><button data-a="pe-cmp" class="${MW.pe.cmp ? 'on' : ''}">◐ ${tt('Compare')}</button>`,
    bind: (el) => { el.querySelector<HTMLInputElement>('#cp-rad')!.oninput = (e) => { const v = Number((e.target as HTMLInputElement).value.replace(',', '.')); if (v > 0) { MW.pe.radius = v; const n = document.querySelector<HTMLInputElement>('#pe-rad-n'), r = document.querySelector<HTMLInputElement>('#pe-rad-r'); if (n) n.value = String(v); if (r) r.value = String(v); } };
      el.querySelectorAll<HTMLButtonElement>('button[data-a]').forEach((b) => (b.onclick = () => { const a = b.dataset.a; if (a === 'pe-clear') { MW.peClearSel(); MW.renderScene(); MW.renderModeBar(); } else if (a === 'pe-undo') MW.peUndo(); else MW.peToggleCompare(); })); },
    ok: { run: () => MW.peErase(), disabled: !MW.peCount, title: tt('Remove & fill') }, undo: { run: () => MW.peUndoStroke(), disabled: !MW.peStroke.length, title: tt('Undo brush stroke') }, cancel: { run: () => MW.peExit() } };
  if (MW.pe.tool && MW.pe.tool !== 'curveopts') return { title: MW.PE_NAME[MW.pe.tool], stats: MW.pe.live ? `<span class="cp-live">${MW.pe.live}</span>` : '',
    ok: MW.pe.running ? null : { run: () => MW.peRun(), title: tt('Apply') }, undo: MW.pe.running ? null : { run: () => MW.peUndo(), disabled: !MW.canUndo(), title: tt('Undo') },
    cancel: { run: () => (MW.pe.running ? MW.polyEngine.cancel() : MW.peExit()), title: MW.pe.running ? tt('Abort') : tt('Close') } };
  if (MW.state.csEdit) return MW.csSpec();
  const m = MW.state.mode; if (!m) return null;
  const p = MW.state.preview;
  // Distance and angle settings live in the dialog. The bottom bar covered the view cube.
  if (m.kind === 'dist') return null;
  if (m.kind === 'con') {
    if (m.out === 'Winkel') return null;
    if (featureBuilderHost(localStorage.getItem('mw3d-fb-layout')) === 'dialog') { MW.fbPending = MW.conPanelSpec(m); return null; }
    return MW.conSpec(m);
  }
  if (m.kind === 'anchor') return MW.anchorSpec();
  // 0.41 Feature Builder in the 3D view context window.
  // Before the first click: only Smart Detect + ⚙. After detection: Add region (strictly additive),
  // Brush add, Exclude. No Remove region. Boundary toggle only for cylinder/cone/sphere/torus.
  const placeBtn = (on: boolean) => `<button data-a="click" class="cp-smart ${on ? 'on' : ''}" title="${tt('Place: the point is the spot under the cursor. Measured adds it to the point set (or use the brush). Nominal takes the coordinates and the face normal. The face is not highlighted.')}">✚ ${tt('Place')}</button>`;
  const smart = m.type === 'Punkt'
    ? placeBtn(m.method === 'Klick' && !MW.state.opts.multi && !MW.paintEx)
    : `<button data-a="click" class="cp-smart ${m.method === 'Klick' && !MW.state.opts.multi && !MW.paintEx ? 'on' : ''}" title="${tt('Smart Detect: tap/click a face – the region grows from the seed area (pick circle) and the feature is detected (Auto) or fitted as the chosen type')}">✨ ${tt('Smart Detect')}</button>`;
  const pickTypeEarly = String(p ? p.fit.type : m.type);
  const pickSrcOk = MW.state.opts.side === 'soll' ? cad.faces.some((f) => !f.dropped) : !!MW.state.data;
  const pickBtn = pickTypeEarly !== 'auto' && pickTypeEarly !== 'Freiformfläche' && MW.ANCHOR_N[pickTypeEarly] != null && pickSrcOk
    ? `<button type="button" data-a="pickmodel" class="cp-pickmodel" title="${tt('Pick on model. Measured snaps every click to a mesh vertex. Nominal snaps to CAD edges, curves and vertices, and to the surface only when the pointer is not near an edge.')}">${tt('Pick on model')}</button>`
    : '';
  const seg = !p ? `<span class="cp-seg cp-selm">${smart}${pickBtn}</span>`
    : `<span class="cp-seg cp-selm">${smart}<button data-a="addreg" class="${m.method === 'Klick' && MW.state.opts.multi ? 'on' : ''}" title="${tt('Add region: the next click grows a further region and adds it – the original region stays; the union is fitted again. The selection only grows. A region is more of this face, not an island.')}">＋ ${tt('Add region')}</button><button data-a="brushadd" title="${tt('Brush add: paint further points onto the SAME feature (no region growing) – the current selection stays, ✓ creates the feature from both.')}">🖌＋ ${tt('Brush add')}</button>${p.regions || MW.regionOps.length ? `<button data-a="unregion" title="${tt('Undo the last added or excluded region')}">↶ ${tt('Region')}</button>` : ''}</span>`;
  const type = `<select id="cp-type" title="${tt('Feature type')}">${MW.typeOptions(p ? p.fit.type : m.type)}</select>`;
  const AUXT = ['Kreis', 'Langloch', 'Linie'], auxable = m.method === 'Klick' && !!p && AUXT.includes(p.fit.type);
  const ao = MW.state.opts.aux;
  const slotT = (p ? p.fit.type : m.type) === 'Langloch', isLine = (p ? p.fit.type : m.type) === 'Linie';
  const auxCtl = auxable ? `<span class="cp-seg cp-aux" title="${tt('Auxiliary plane: the circle/slot/line is the intersection of the wall with this plane')}"><button data-aux="auto" class="${ao === 'auto' ? 'on' : ''}" title="${tt('Auto: the detected adjacent planar face is the auxiliary plane')}">▱ ${tt('Auto')}</button><button data-aux="ring" class="${ao === 'ring' ? 'on' : ''}" title="${slotT ? tt('Band zone: only the plane points in a stadium band around the detected slot – offset from the edge and width in mm (shown in the 3D view)') : isLine ? tt('Band zone: only the plane points in a band along the detected line – offset and width in mm') : tt('Ring zone: only the plane points in an annulus around the detected circle – offset from the edge and width in mm (shown in the 3D view)')}">${slotT || isLine ? '⊂⊃ ' + tt('Band') : '◎ ' + tt('Ring')}</button><button data-aux="plane" class="${typeof ao === 'number' ? 'on' : ''}" title="${tt('Assigned plane: the circle/slot/line lies in a plane you already measured – only the wall is taken from the click, its points are projected onto that plane')}">▭ ${tt('Plane')}</button></span>`
    + (ao === 'ring' ? `<label title="${tt('Offset [mm]: distance of the zone from the detected edge')}">${tt('offset')} <input id="cp-rg" data-num="abs" type="number" min="0" step="0.1" value="${MW.state.opts.ring.gap}" inputmode="decimal"></label><label title="${tt('Width [mm] of the zone')}">${tt('width')} <input id="cp-rw" data-num="abs" type="number" min="0.2" step="0.5" value="${MW.state.opts.ring.width}" inputmode="decimal"></label><span class="cp-seg" title="${tt('Which side of the contour the band uses. Auto picks the side where the face is.')}"><button type="button" data-band="auto" class="${(MW.state.opts.ring.side ?? 'auto') === 'auto' ? 'on' : ''}">${tt('Auto')}</button><button type="button" data-band="out" class="${MW.state.opts.ring.side === 'out' ? 'on' : ''}">${tt('Outside')}</button><button type="button" data-band="in" class="${MW.state.opts.ring.side === 'in' ? 'on' : ''}">${tt('Inside')}</button></span>` : '')
    + (typeof ao === 'number' || MW.auxPickArm ? MW.auxPlaneSel(ao) : '') + (ao === 'none' ? `<span class="cp-hint">${tt('None (3D fit)')}</span>` : '') : '';
  const pick = `<span class="cp-pick" title="${tt('Pick radius [mm]: the circle at the cursor is the seed area of Click & grow – the region starts from the surface inside it. For circles/slots/lines place it across the edge between hole wall and plane (the transition must lie inside the circle). Desktop: Alt + mouse wheel. Empty = automatic (6 × mesh edge length).')}">◎ r <button type="button" data-pk="-">−</button><input class="cp-pick-v" data-num="abs" value="${MW.state.opts.pick || ''}" placeholder="${tt('auto')} ${MW.pickR()}" inputmode="decimal"><button type="button" data-pk="+">＋</button></span>`;
  const dsel = p && p.fit.type !== 'Abstand' && p.fit.type !== 'Winkel' && p.fit.type !== 'Linienzug'
    ? `<label class="cp-datum" title="${tt('Assign a datum label to the new feature directly (it can be changed later in the Feature dialog)')}">${tt('Datum')} <select id="cp-datum"><option value="">–</option>${DATUM_LETTERS.filter((l) => !MW.state.features.some((g) => g.datum === l)).slice(0, 8).map((l) => `<option ${MW.state.opts.newDatum === l ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : '';
  const zType = (p ? p.fit.type : m.type) as string;
  const nominalUi = p?.role === 'soll' || MW.hoverNominal?.role === 'soll' || MW.state.opts.side === 'soll';
  const sollUi = nominalUi;
  const showB = !sollUi && m.method === 'Klick' && MW.GEOM_ZONE.includes(zType) && !p?.aux;
  const bfrom = showB ? `<span class="cp-bfrom cp-seg" title="${MW.bfromTip()}"><span class="cp-bl">${tt('Boundary from')}</span><button type="button" data-zsrc="geom" class="${MW.state.opts.ex.zoneSrc === 'geom' ? 'on' : ''}" title="${MW.bfromTip()}">${tt('Geometry')}</button><button type="button" data-zsrc="points" class="${MW.state.opts.ex.zoneSrc !== 'geom' ? 'on' : ''}" title="${MW.bfromTip()}">${tt('Points')}</button></span>` : '';
  const isl = !sollUi && p && !p.aux && (p.fit.type === 'Ebene' || (MW.GEOM_ZONE.includes(p.fit.type) && (p.islands?.length ?? 0) > 0)) ? MW.islandsHTML(p.islands ?? []) : '';
  const scanCtl = `${seg}${dsel}${isLine && p ? `<span class="cp-seg" title="${tt('Which adjacent face is the auxiliary plane')}"><button data-side="0" class="${MW.state.opts.lineSide === 0 ? 'on' : ''}">${tt('Aux: clicked face')}</button><button data-side="1" class="${MW.state.opts.lineSide === 1 ? 'on' : ''}">${tt('Aux: adjacent face')}</button></span>` : ''}${p && MW.MULTI_TYPES.includes(p.fit.type) && !p.aux && p.regions && p.regions.length > 1 ? `<span class="cp-hint">${p.regions.length} ${tt('regions')}</span>` : ''}${auxCtl}${bfrom}${isl}`;
  const detected = (p?.fit.type || MW.hoverNominal?.type || MW.hoverType || '') as string;
  const classHint = detected ? `<span class="cp-class" data-class="${featureClassWord(detected)}">${featureClassWord(detected)}</span>` : '';
  const makeNom = sollUi && nominalCanConfirm(p, MW.hoverNominal?.fit)
    ? `<button type="button" data-a="makenom" class="primary" title="${tt('Create the nominal feature in the tree')}">${tt('Create nominal')}</button>` : '';
  const ctl = sollUi
    ? `${type}${detectBadge(detected)}${classHint}${makeNom}<span class="cp-hint">${MW.nominalPointerNote()}</span>`
    : m.method === 'Klick' ? scanCtl + detectBadge(detected)
    : `${seg}${type}${dsel}<label>r <input id="cp-brush" data-num="abs" type="number" min="0.05" step="0.1" value="${MW.state.opts.brush}" inputmode="decimal"> mm</label>
       <button data-a="paint" class="${MW.brushErase ? '' : 'on'}">🖌 ${tt('Paint')}</button><button data-a="erase" class="${MW.brushErase ? 'on' : ''}" title="${tt('Eraser (or Shift while painting)')}">🧽 ${tt('Erase')}</button>
       <span><b>${MW.state.brushCount}</b> ${tt('pts')}</span><button data-a="clear" class="warn" ${MW.state.brushCount ? '' : 'disabled'}>🗑</button>`;
  const ptype = (p ? p.fit.type : m.type) as string, isPl = ptype === 'Ebene', x = MW.state.opts.ex;
  const fullPars = !sollUi && !p?.aux && !['Abstand', 'Winkel', 'Linienzug', 'Freiformfläche'].includes(ptype) && (p ? p.method === 'Klick' : m.method === 'Klick');
  const sideCtl = `<label title="${tt('Nominal uses the CAD model (pointer only). Measured uses the scan (click and grow or brush). The choice stays for the next feature.')}">${tt('Nominal / measured')} <select id="cp-side"><option value="soll" ${MW.state.opts.side === 'soll' ? 'selected' : ''}>${tt('Nominal')}</option><option value="ist" ${MW.state.opts.side === 'ist' ? 'selected' : ''}>${tt('Measured')}</option></select></label>`;
  const scanPars = `${!p && m.method === 'Klick' ? `<span class="cp-adv-first">${type}${pick}<button data-a="brush" title="${tt('Brush: paint exactly the points to use – no region growing (alternative creation path)')}">🖌 ${tt('Brush')}</button></span>` : (m.method === 'Klick' ? type : '')}${MW.state.opts.fill.on && ((p && p.fit.type === 'Ebene' && !p.aux) || (auxable && ao === 'auto')) ? `<label title="${tt('Search distance ± [mm]: thickness of the search region normal to the plane – points farther away are not part of the face (same parameter as in Re-extraction)')}">${tt('Search distance ±')} <input id="cp-fband" data-num="abs" value="${MW.state.opts.fill.band ?? ''}" placeholder="${tt('auto')}${p?.bandUsed && MW.state.opts.fill.band == null ? ' ' + MW.fmt(p.bandUsed, 2) : ''}" inputmode="decimal" style="width:5.5em"> mm</label><button data-a="fillraised" class="${MW.state.opts.fill.exRaised ? 'on' : ''}" title="${MW.raisedTip()}">⛰ ${tt('Exclude raised')}${p?.raised?.length ? ` (${p.raised.length})` : ''}</button>${MW.raisedHelp()}` : ''}${fullPars ? `
    ${isPl || TRIM_TYPES.includes(ptype) ? MW.smoothCtl('cp-smooth', true) : ''}
    ${isPl || MW.GEOM_ZONE.includes(ptype) ? `<label title="${MW.istBoundaryTip()}">${tt('Boundary excl.')} <input data-exn="inset" data-num="${isPl ? 'abs' : 'signed'}" value="${x.inset}" inputmode="${isPl ? 'decimal' : 'text'}" disabled> mm<button type="button" class="help-q" data-doc-sec="excl" title="${tt('Boundary exclusion distance – documentation')}">?</button></label>` : ''}
    ${m.method === 'Klick' ? `<label title="${tt('Normal angle: region growing from the click stops where the surface normal bends more than this angle (edge, fillet, chamfer, adjacent face). Smaller = stops earlier; larger = grows over soft transitions.')}">${tt('Normal angle')} <input id="cp-nang" data-num="abs" value="${MW.state.opts.maxAngleDeg}" inputmode="decimal" style="width:3.5em">°<button type="button" class="help-q" data-doc-sec="nangle" title="${tt('Normal angle – documentation')}">?</button></label>` : ''}
    <label title="${tt('Fit criterion (ISO 5459): Gauss = least squares; Minimum zone = smallest separation; circumscribed / inscribed = tangential.')}">${tt('Fit criterion')} <select id="cp-crit">${FIT_CRITS.map((c) => `<option value="${c}" ${c === (MW.state.opts.crit ?? 'lsq') ? 'selected' : ''}>${tt(MW.CRIT_NAME[c])}</option>`).join('')}</select></label>
  ` : ''}`;
  const pars = `<details class="cp-params" ${MW.cpParamsOpen ? 'open' : ''}><summary title="${sollUi ? tt('Nominal / actual. Fit criterion and the normal angle are not used for a CAD nominal.') : tt('Settings: feature type, pick radius, normal angle, search distance, exclusion distance and fit criterion. Changes update the preview live.')}">⚙</summary><div class="cp-pg">${sideCtl}${sollUi ? nominalAdvancedControls(MW.state.opts.brush) : scanPars}<button type="button" data-a="fblayout" class="cp-layout">${tt('New layout')}</button></div></details>`;
  const compact = featureBuilderHost(localStorage.getItem('mw3d-fb-layout')) === 'dialog';
  const hi = fbActionOn(!!p && m.method === 'Klick', !!p && MW.state.opts.multi);
  const pointPick = (p ? p.fit.type : m.type) === 'Punkt';
  const smartSlim = pointPick
    ? placeBtn(m.method === 'Klick' && !MW.paintEx)
    : `<button data-a="click" class="cp-smart ${hi.smart && m.method === 'Klick' && !MW.paintEx ? 'on' : ''}" title="${tt('Smart Detect: tap/click a face – the region grows from the seed area (pick circle) and the feature is detected (Auto) or fitted as the chosen type')}">✨ ${tt('Smart Detect')}</button>`;
  const datumAlways = (m.type !== 'Abstand' && m.type !== 'Winkel' && (p ? p.fit.type !== 'Abstand' && p.fit.type !== 'Winkel' && p.fit.type !== 'Linienzug' : true))
    ? `<label class="cp-datum" title="${tt('Assign a datum label to the new feature directly (it can be changed later in the Feature dialog)')}">${tt('Datum / Reference')} <select id="cp-datum"><option value="">–</option>${DATUM_LETTERS.filter((l) => !MW.state.features.some((g) => g.datum === l)).slice(0, 8).map((l) => `<option ${MW.state.opts.newDatum === l ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : '';
  const canUndo = !!(p && (p.regions || MW.regionOps.length));
  const brushTools = !sollUi && m.method === 'Pinsel'
    ? `<button data-a="paint" class="${MW.brushErase ? '' : 'on'}">🖌 ${tt('Paint')}</button><button data-a="erase" class="${MW.brushErase ? 'on' : ''}">🧽 ${tt('Erase')}</button><span><b>${MW.state.brushCount}</b> ${tt('pts')}</span><button data-a="clear" class="warn" ${MW.state.brushCount ? '' : 'disabled'}>🗑</button>` : '';
  const brushAdv = !sollUi ? `<label class="cp-brush">${tt('Brush radius')} <button type="button" data-br="-">−</button><input id="cp-brush" data-num="abs" type="number" min="0.05" step="0.1" value="${MW.state.opts.brush}" inputmode="decimal"><button type="button" data-br="+">＋</button> <input id="cp-brush-r" type="range" min="0.2" max="${Math.max(20, +(MW.state.opts.brush * 4).toFixed(1))}" step="0.1" value="${MW.state.opts.brush}"> mm</label>` : '';
  const exclNom = boundaryExclusionFor(!!sollUi) === 'enabled'
    ? `<label title="${tt('Boundary exclusion distance [mm]: points closer than this to the boundary are excluded. Nominal only.')}">${tt('Boundary excl.')} <input data-exn="inset" data-num="abs" value="${x.inset}" inputmode="decimal"> mm</label>` : '';
  const advBody = `${brushAdv}${!sollUi && m.method === 'Klick' ? pick : ''}${exclNom}` + (sollUi ? '' : `${MW.state.opts.fill.on && ((p && p.fit.type === 'Ebene' && !p.aux) || (auxable && ao === 'auto')) ? `<label title="${tt('Search distance ± [mm]: thickness of the search region normal to the plane – points farther away are not part of the face (same parameter as in Re-extraction)')}">${tt('Search distance ±')} <input id="cp-fband" data-num="abs" value="${MW.state.opts.fill.band ?? ''}" placeholder="${tt('auto')}${p?.bandUsed && MW.state.opts.fill.band == null ? ' ' + MW.fmt(p.bandUsed, 2) : ''}" inputmode="decimal" style="width:5.5em"> mm</label><button data-a="fillraised" class="${MW.state.opts.fill.exRaised ? 'on' : ''}" title="${MW.raisedTip()}">⛰ ${tt('Exclude raised')}${p?.raised?.length ? ` (${p.raised.length})` : ''}</button>${MW.raisedHelp()}` : ''}${fullPars ? `
    ${isPl || TRIM_TYPES.includes(ptype) ? MW.smoothCtl('cp-smooth', true) : ''}
    ${m.method === 'Klick' ? `<label title="${tt('Normal angle')}">${tt('Normal angle')} <input id="cp-nang" data-num="abs" value="${MW.state.opts.maxAngleDeg}" inputmode="decimal" style="width:3.5em">°</label>` : ''}
    <label>${tt('Fit criterion')} <select id="cp-crit">${FIT_CRITS.map((c) => `<option value="${c}" ${c === (MW.state.opts.crit ?? 'lsq') ? 'selected' : ''}>${tt(MW.CRIT_NAME[c])}</option>`).join('')}</select></label>` : ''}`);
  const islN = p?.islands?.length ?? 0;
  const islDrawer = !sollUi && p && !p.aux && (p.fit.type === 'Ebene' || MW.GEOM_ZONE.includes(p.fit.type))
    ? `<details class="cp-isl-drawer" ${MW.islOpen ? 'open' : ''}><summary>${tt('Islands')} ${islN}</summary><div class="cp-isl-b">${MW.islandChips(p.islands ?? [])}<button type="button" data-a="brushadd" title="${tt('Brush add: paint further points onto the SAME feature (no region growing) – the current selection stays, ✓ creates the feature from both.')}">${tt('Brush add')}</button></div></details>` : '';
  const arcFit = p?.fit?.type === 'Kreis' ? p.fit : null;
  const arcCtl = arcFit ? `<span class="cp-seg" title="${tt('Full circle is the default. Arc keeps a partial CAD edge.')}"><button type="button" data-a="arcfull" class="${MW.wantArc ? '' : 'on'}">${tt('Full circle')}</button><button type="button" data-a="arc" class="${MW.wantArc ? 'on' : ''}" ${arcFit.arcSweep != null || MW.arcBackup ? '' : 'disabled'}>${tt('Arc')}</button></span>` : '';
  const shellKind = p?.fit && p.cadFace != null ? ({ Zylinder: 'cylinder', Kegel: 'cone', Kugel: 'sphere', Torus: 'torus' } as Record<string, string>)[p.fit.type] : '';
  const shellCtl = shellKind ? `<span class="cp-seg" title="${tt('Full is the default and includes every adjacent half of the same surface. Half-shell keeps only the clicked face.')}"><button type="button" data-a="shellfull" class="${MW.shellHalf ? '' : 'on'}">${tt('Full')} ${shellKind}</button><button type="button" data-a="shellhalf" class="${MW.shellHalf ? 'on' : ''}">${tt('Half-shell')}</button></span>` : '';
  const compactCtl = `${MW.sidePathHtml('create')}<div class="cp-top">${datumAlways}</div>`
    + `<div class="cp-acts">${type}<span class="cp-seg cp-selm">${smartSlim}${pickBtn}${arcCtl}${shellCtl}<button data-a="addreg" class="${hi.add ? 'on' : ''}" ${p && m.method === 'Klick' ? '' : 'disabled'} title="${tt('Add region: the next click grows a further region and adds it – the original region stays; the union is fitted again. The selection only grows. A region is more of this face, not an island.')}">＋ ${tt('Add region')}</button>${sollUi ? '' : `<button data-a="brush" class="${m.method === 'Pinsel' ? 'on' : ''}" title="${tt('Brush: paint exactly the points to use – no region growing (alternative creation path)')}">🖌 ${tt('Brush')}</button>`}<button data-a="unregion" ${canUndo ? '' : 'disabled'} title="${tt('Undo the last added or excluded region')}">↶ ${tt('Region')}</button></span>${brushTools}${detectBadge(detected)}</div>`
    + (sollUi ? '' : `${auxCtl}${bfrom}`)
    + islDrawer
    + `<details class="cp-adv cp-params" ${MW.cpParamsOpen ? 'open' : ''}><summary>${tt('Advanced')}</summary><div class="cp-pg">${advBody}</div></details>`;
  const roleNow = detected
    ? (p?.role ?? ((p && (p.method === 'Klick' || p.method === 'Pinsel')) ? 'ist' as const : MW.hoverNominal?.role ?? null))
    : (p?.role ?? null);
  const headType = detected ? typeName(detected) : (m.method === 'Klick' ? (m.type === 'auto' ? tt('Smart Detect') : typeName(m.type)) : tt('Brush'));
  const hoverStat = MW.hoverNominal
    ? (compact
      ? `${MW.sideBadge(MW.hoverNominal.role)}${MW.hoverNominal.type ? `<span class="cp-type">${ICON[MW.hoverNominal.type] ?? ''}</span>` : ''}<span class="cp-hint">${MW.hoverNominal.fit ? (MW.hoverNominal.role === 'soll' ? tt('Recognised. Create nominal adds it to the tree.') : tt('Recognised. ✓ adds it to the tree.')) : tt('Click the CAD face, then confirm.')}</span>`
      : `${MW.sideBadge(MW.hoverNominal.role, MW.hoverNominal.type)}<span class="cp-hint">${MW.hoverNominal.role === 'soll' && !MW.hoverNominal.type ? tt('Click the CAD face, then Create nominal.') : tt('Recognised. Create nominal adds it to the tree.')}</span>`)
    : '';
  const spec: CtxSpec = {
    title: `${tt('Feature Builder')} · ${[roleWord(roleNow), headType].filter(Boolean).join(' · ')}`, cls: `${m.method === 'Pinsel' ? 'brush' : ''} ${compact ? 'fb-compact' : ''}`.trim(),
    controls: compact ? compactCtl : ctl + pars, stats: (compact ? (p ? MW.previewStats(p) : hoverStat) : ((detected && !p ? detectBadge(detected) : '') + (p ? MW.previewStats(p) : m.method === 'Pinsel' ? (MW.brushLive ? MW.previewStats(MW.brushLive) : MW.state.brushCount ? `<span class="cp-kv"><small>${tt('Points')}</small><b>${MW.state.brushCount}</b></span>` : `<span class="cp-hint">${tt('Paint the area – the fit is shown here, ✓ creates the feature')}</span>`) : hoverStat || (MW.hoverType ? `<span class="cp-hint">${tt('Detected')}: <b>${typeName(MW.hoverType)}</b></span>` : '')))),
    bind: (el) => {
      el.querySelectorAll<HTMLButtonElement>('button[data-a]').forEach((b) => (b.onclick = () => { const a = b.dataset.a;
        if (a === 'fblayout') { try { localStorage.setItem('mw3d-fb-layout', featureBuilderLayout(localStorage.getItem('mw3d-fb-layout')) === 'compact' ? 'classic' : 'compact'); } catch { /* */ } MW.renderAll(); return; }
        if (a === 'makenom') { void MW.confirmNominal(); return; }
        if (a === 'pex') { MW.paintEx = !MW.paintEx; MW.state.opts.multi = false; MW.state.opts.addIsl = false; MW.renderModeBar(); MW.status(MW.paintEx ? tt('Paint exclusion: paint the points to remove. They leave the selection exactly.') : ''); return; }
        if (a === 'lasso') { void MW.lassoExclude(); return; }
        if (a === 'arcfull' || a === 'arc') {
          MW.wantArc = a === 'arc';
          const f = MW.state.preview?.fit;
          if (f?.type === 'Kreis') {
            if (!MW.wantArc) { delete f.arc0; delete f.arcSweep; }
            else if (MW.arcBackup) { f.arc0 = MW.arcBackup.arc0; f.arcSweep = MW.arcBackup.arcSweep; }
            MW.renderAll();
          }
          return;
        }
        if (a === 'shellfull' || a === 'shellhalf') {
          MW.shellHalf = a === 'shellhalf';
          const pv = MW.state.preview;
          const id = MW.shellSeed ?? pv?.cadFace;
          if (pv?.cadPoint && id != null) void MW.previewFromCad({ id, p: pv.cadPoint, normal: pv.fit?.normal });
          else MW.renderAll();
          return;
        }
        if (a === 'pickmodel') {
          const ty = ((MW.state.preview?.fit.type ?? (MW.state.mode as FitMode).type) || 'Ebene') as GeomType;
          MW.startAnchor(ty, MW.state.opts.side === 'soll' ? 'cad' : 'mesh');
          return;
        }
        if (a === 'click' || a === 'addreg') { MW.paintEx = false; const was = MW.state.opts.multi; MW.state.opts.multi = a === 'addreg'; if (m.method !== 'Klick') MW.setMethod('Klick'); else if (was !== MW.state.opts.multi) { MW.renderModeBar(); MW.renderHint(); } } else if (a === 'brush') MW.setMethod('Pinsel'); else if (a === 'brushadd') MW.brushAddToPreview(); else if (a === 'paint' || a === 'erase') { MW.brushErase = a === 'erase'; MW.renderModeBar(); MW.renderDialog(); } else if (a === 'clear') MW.clearSelectionAll(); else if (a === 'fillraised') { MW.state.opts.fill.exRaised = !MW.state.opts.fill.exRaised; MW.applyExtract().then(() => MW.renderAll()); } else if (a === 'unregion') { const snap = MW.regionSnaps.pop(); if (snap) { if (MW.regionOps.pop() === 'sub') MW.removedSets.pop(); MW.state.preview = snap; MW.renderAll(); return; } const pv = MW.state.preview!; const op = MW.regionOps.pop() ?? 'add'; let rg = MW.baseRegions(pv); if (op === 'sub') MW.removedSets.pop(); else rg = rg.slice(0, -1); MW.refitRegions(rg.length ? rg : MW.baseRegions(pv), pv.hit).then(() => (MW.extractActive() ? MW.applyExtract() : undefined)).then(() => MW.renderAll()); } }));
      el.querySelectorAll<HTMLButtonElement>('[data-zsrc]').forEach((b) => (b.onclick = () => { MW.state.opts.ex.zoneSrc = b.dataset.zsrc === 'geom' ? 'geom' : 'points'; MW.extractLive(); }));
      el.querySelectorAll<HTMLButtonElement>('[data-pk]').forEach((b) => (b.onclick = () => MW.setPickR(MW.pickR() * (b.dataset.pk === '+' ? 1.25 : 0.8))));
      el.querySelectorAll<HTMLInputElement>('.cp-pick-v').forEach((i) => (i.onchange = () => { const v = parseNum(i.value); MW.setPickR(v && v > 0 ? v : 0); }));
      el.querySelectorAll<HTMLButtonElement>('[data-side]').forEach((b) => (b.onclick = async () => { MW.state.opts.lineSide = Number(b.dataset.side) as 0 | 1;
        if (MW.state.preview?.hit && MW.state.preview.fit.type === 'Linie') { try { await MW.previewWithAux(MW.state.preview.hit, 'Linie'); } catch (e: any) { MW.toast(e.message); } } MW.renderAll(); }));
      const tp = el.querySelector<HTMLSelectElement>('#cp-type'); if (tp) tp.onchange = (e) => { const v = (e.target as HTMLSelectElement).value as GeomType | 'auto'; (MW.state.mode as FitMode).type = v; if (MW.state.preview) MW.refitPreview(v); else MW.renderAll(); };
      const auxRefresh = () => {
        const pv = MW.state.preview;
        const type = pv?.fit.type;
        const mode = MW.state.mode;
        if (pv && AUXT.includes(type as string) && mode?.kind === 'fit' && mode.method === 'Pinsel' && pv.indices.length >= 8) {
          const ref = typeof MW.state.opts.aux === 'number' ? MW.state.features.find((f) => f.id === MW.state.opts.aux) : undefined;
          const plane = ref?.measured ?? pv.aux?.plane;
          if (plane) {
            MW.busy(MW.engine.call<any>({ op: 'fit', indices: pv.indices, type: type as GeomType, plane, crit: MW.state.opts.crit })).then((q) => {
              if (!MW.state.preview) return;
              MW.state.preview = { ...MW.state.preview, indices: pv.indices, fit: q.fit, aux: { plane, indices: pv.aux?.indices ?? new Uint32Array(0), source: ref ? ref.name : (pv.aux?.source ?? ''), refId: ref?.id, locked: true } };
            }).catch((e) => MW.toast(e.message)).then(() => MW.renderAll());
            return;
          }
        }
        if (pv?.hit && pv.aux && AUXT.includes(type as string)) MW.previewWithAux(pv.hit, type as 'Kreis' | 'Langloch' | 'Linie').catch((e) => MW.toast(e.message)).then(() => MW.renderAll());
        else MW.renderAll();
      };
      el.querySelectorAll<HTMLButtonElement>('button[data-aux]').forEach((b) => (b.onclick = () => { const a = b.dataset.aux!;
        if (a === 'plane') { const pls = MW.state.features.filter((f) => f.type === 'Ebene' && f.measured); const last = pls.find((f) => f.id === MW.lastAuxPlane) ?? pls.at(-1);
          if (!last) { MW.toast(tt('Measure the plane first (Plane), then assign it here.')); return; } MW.state.opts.aux = last.id; MW.lastAuxPlane = last.id; }
        else MW.state.opts.aux = a as 'auto' | 'ring';
        auxRefresh(); }));
      const apl = el.querySelector<HTMLSelectElement>('#cp-auxpl'); if (apl) apl.onchange = () => { if (!apl.value) return; MW.state.opts.aux = MW.lastAuxPlane = +apl.value; MW.auxPickArm = false; auxRefresh(); };
      const apk = el.querySelector<HTMLButtonElement>('[data-auxpick]'); if (apk) apk.onclick = () => { MW.auxPickArm = !MW.auxPickArm; if (MW.auxPickArm) MW.status(tt('Click the plane to use as aux plane (3D view or tree).')); MW.renderModeBar(); };
      for (const [id, k] of [['#cp-rg', 'gap'], ['#cp-rw', 'width']] as const) { const ie = el.querySelector<HTMLInputElement>(id); if (ie) ie.onchange = () => { const x = Number(ie.value.replace(',', '.')); if (isFinite(x) && x >= 0) { MW.state.opts.ring[k] = k === 'width' ? Math.max(0.2, x) : x; auxRefresh(); } }; }
      el.querySelectorAll<HTMLButtonElement>('[data-band]').forEach((b) => (b.onclick = () => { MW.state.opts.ring.side = b.dataset.band as 'auto' | 'out' | 'in'; auxRefresh(); }));
      const fb = el.querySelector<HTMLInputElement>('#cp-fband'); if (fb) fb.onchange = () => { const x = parseNum(fb.value); if (x == null || x === 0) { MW.state.opts.fill.band = null; MW.extractLive(); } else if (isFinite(x) && x > 0) { MW.state.opts.fill.band = x; MW.extractLive(); } };
      const dz = el.querySelector<HTMLSelectElement>('#cp-datum'); if (dz) dz.onchange = () => { MW.state.opts.newDatum = dz.value; };
      const cr = el.querySelector<HTMLSelectElement>('#cp-crit'); if (cr) cr.onchange = () => { MW.state.opts.crit = cr.value as FitCrit; MW.extractLive(); };
      MW.bindIslands(el); MW.bindSmooth(el, '#cp-smooth');
      const pd = el.querySelector<HTMLDetailsElement>('details.cp-params'); if (pd) pd.ontoggle = () => { MW.cpParamsOpen = pd.open; };
      const sd = el.querySelector<HTMLSelectElement>('#cp-side'); if (sd) sd.onchange = () => MW.setCreationSide(sd.value as SideMode);
      MW.bindSidePath(el);
      el.querySelectorAll<HTMLInputElement>('[data-exn]').forEach((c) => { c.onchange = () => { const v = parseNum(c.value); if (v != null && isFinite(v) && (v >= 0 || (c.dataset.exn === 'inset' && c.dataset.num === 'signed'))) { (MW.state.opts.ex as any)[c.dataset.exn!] = v; MW.extractLive(); } };
        c.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); c.onchange?.(new Event('change')); } }); });
      const na = el.querySelector<HTMLInputElement>('#cp-nang'); if (na) na.onchange = () => { const v = parseNum(na.value); if (v != null && v > 0 && v < 90) { MW.state.opts.maxAngleDeg = v; const pv = MW.state.preview; if (pv?.hit && pv.method === 'Klick' && !pv.regions) MW.previewByClick(pv.hit); } };
      const br = el.querySelector<HTMLInputElement>('#cp-brush'); if (br) br.onchange = () => { const x = Number(br.value.replace(',', '.')); if (x > 0) MW.setBrushRadius(x); };
      const rs = el.querySelector<HTMLInputElement>('#cp-brush-r'); if (rs) rs.oninput = () => { const x = Number(rs.value); if (x > 0) MW.setBrushRadius(x); };
      el.querySelectorAll<HTMLButtonElement>('[data-br]').forEach((b) => (b.onclick = () => MW.setBrushRadius(MW.state.opts.brush * (b.dataset.br === '+' ? 1.25 : 0.8))));
    },
    ok: p ? { run: () => { if (p.role === 'soll' || p.cadFace != null) void MW.confirmNominal(); else MW.commitPreview(); }, title: p.role === 'soll' ? tt('Create nominal') : tt('Create feature (Enter)') }
      : (MW.hoverNominal?.fit && nominalCanConfirm(null, MW.hoverNominal.fit)) ? { run: () => void MW.confirmNominal(), title: MW.state.opts.side === 'soll' ? tt('Create nominal') : tt('Create feature (Enter)') }
      : m.method === 'Pinsel' ? { run: MW.brushCreate, disabled: !MW.state.brushCount, title: tt('Create feature from the painted points (Enter)') } : null,
    undo: m.method === 'Pinsel' ? { run: MW.undoBrush, disabled: !MW.brushUndo.some((x) => x.length), title: tt('Undo brush stroke (Ctrl+Z)') } : null,
    cancel: p ? { run: MW.discardPreview, title: tt('Discard preview (Esc)') } : { run: MW.stopMode, title: tt('Exit mode (Esc)') },
  };
  if (compact) { MW.fbPending = spec; return null; }
  return spec;
}

/** Boundary smoothing input (Advanced): empty = auto, 0 = off. Greyed out for a scan (actual). */
MW.smoothCtl = function smoothCtl(id: string, disabled = false) {
  const tip = disabled ? MW.istBoundaryTip() : tt('Boundary smoothing [mm] (display only): the boundary of the selection is drawn as a smooth contour on the fitted surface instead of the triangle zigzag; every point moves at most this far. Empty = automatic (0.7 × mesh edge length, max. 0.5 mm), 0 = off. Applies to the preview and all features.');
  return `<label title="${tip}">${tt('Boundary smoothing')} <input id="${id}" class="smooth-in" data-num="abs" value="${MW.smoothTol ?? ''}" placeholder="${tt('auto')}" inputmode="decimal" ${disabled ? 'disabled' : ''}> mm</label>`;
}

MW.bindSmooth = function bindSmooth(el: ParentNode, id: string) {
  const i = el.querySelector<HTMLInputElement>(id); if (!i) return;
  i.onchange = () => { const t = i.value.trim(); const v = t === '' ? null : parseNum(t); if (v === null || (isFinite(v) && v >= 0)) { MW.setSmoothTol(v); MW.renderAll(); } else i.value = String(MW.smoothTol ?? ''); };
}

/** Compact island chips: icon, id, dismiss. The detail stays off the first row. */
MW.islandChip = function islandChip(I: Island, i: number, title: string): string {
  return `<span class="isl-pair"><button type="button" class="isl-chip${I.drop ? ' drop' : ''}${i === MW.islSel ? ' on' : ''}" data-isl="${i}" title="${esc(title)}">${MW.islIcon(I)}${I.id}</button><button type="button" class="isl-x" data-islx="${i}" title="${tt('Remove this island from the feature. The chip stays struck through and can be restored until ✓.')}">✕</button></span>`;
}

MW.islandChips = function islandChips(list: Island[]): string {
  return list.map((I, i) => MW.islandChip(I, i, MW.islKind(I))).join('');
}

/** Plane · All inside boundary: detected islands (auto) – tap one (here or in 3D) → “Not an island” / refine its extent */
MW.islandsHTML = function islandsHTML(list: Island[]) {
  const dropped = list.filter((I) => I.drop).length, S = list[MW.islSel];
  const chips = list.map((I, i) => MW.islandChip(I, i, `${tt('Show this island in the 3D view. ✕ removes it (the blue contour goes away). Click again to use it.')} · ${MW.islKind(I)} · ${I.n} ${tt('pts')}`)).join('');
  const det = S ? `<div class="isl-det"><b>${tt('Island')} ${S.id}</b> ${MW.islKind(S)} · Ø≈${MW.fmt(2 * S.r, 1)} · h ${MW.fmt(S.h, 2)} mm · ${S.n} ${tt('pts')}${S.drop ? ' · ' + tt('removed') : ''}${MW.islHoleWarn(S) ? ` <span class="isl-warn" title="${tt('No surface points inside – this is probably a real hole/bore. Removing it closes the opening in the plane contour.')}">⚠ ${tt('probably a hole/bore')}</span>` : ''}
    <label title="${tt('Refine the island: grow (+) or shrink (−) its excluded zone by this distance [mm]')}">${tt('Refine')} ± <input id="cp-islm" data-num="signed" value="${S.m}" inputmode="text"> mm</label></div>` : '';
  const man = MW.state.opts.fill.man.map((I, k) => `<button type="button" class="isl-chip man" data-islman="${k}" title="${tt('Island added by tap, Ø {0} mm – click to remove it', MW.fmt(2 * I.r, 1))}">✚${k + 1} ✕</button>`).join('');
  const tools = `<div class="cp-excl"><button type="button" data-a="pex" class="${MW.paintEx ? 'on' : ''}" title="${tt('Paint exclusion: the brush footprint is removed exactly, with no region growing.')}">🖌 ${tt('Paint exclusion')}</button><button type="button" data-a="lasso" title="${tt('Add island area: draw a lasso; the points inside are excluded. Right-click finishes the area.')}">⬚ ${tt('Add island area')}</button></div>`;
  const note = `<span class="isl-note">${tt('Island: a hole, countersink or bump inside this face. Region (Add region): more of the face itself.')}</span>`;
  const many = list.length > 20;
  const pickL = many ? `<select class="isl-sel" data-islsel="1" title="${tt('Select an island')}"><option value="-1">${tt('Island…')}</option>${list.map((I, i) => `<option value="${i}" ${i === MW.islSel ? 'selected' : ''}>${MW.islIcon(I)}${I.id} ${MW.islKind(I)}${I.drop ? ' · ' + tt('removed') : ''}</option>`).join('')}</select>` : chips;
  const sum = `🏝 ${tt('Islands')} ${list.length}${dropped ? ` (${tt('{0} removed', dropped)})` : ''}`;
  return `<div class="cp-islands">${note}${tools}<details class="cp-isl" ${MW.islOpen || MW.islSel >= 0 ? 'open' : ''}><summary class="cp-isl-h" title="${tt('Islands are holes, countersinks and bumps inside the face. Click a chip to show it. ✕ removes it and its blue contour. A region (Add region) is more of the face, not an island.')}">${sum}</summary><div class="cp-isl-b">${pickL}${man}${det}</div></details></div>`;
}

MW.islandChoice = function islandChoice(I: Island): IslandChoice {
  const L = MW.state.opts.fill.isl; let o = L.find((q) => Math.hypot(q.c[0] - I.c[0], q.c[1] - I.c[1], q.c[2] - I.c[2]) < Math.max(1, 0.5 * I.r));
  if (!o) { o = { c: [...I.c] }; L.push(o); } return o;
}

MW.bindIslands = function bindIslands(el: ParentNode) {
  el.querySelectorAll<HTMLButtonElement>('[data-islman]').forEach((b) => (b.onclick = () => { MW.state.opts.fill.man.splice(Number(b.dataset.islman), 1); MW.extractLive(); }));
  el.querySelectorAll<HTMLButtonElement>('[data-isladd]').forEach((b) => (b.onclick = () => { MW.state.opts.addIsl = !MW.state.opts.addIsl; MW.state.opts.sub = false; MW.renderModeBar(); MW.status(MW.state.opts.addIsl ? tt('Add island: tap the plane – a disc of the brush diameter is excluded.') : ''); }));
  el.querySelectorAll<HTMLDetailsElement>('details.cp-isl, details.cp-isl-drawer').forEach((dt) => { dt.ontoggle = () => { MW.islOpen = dt.open; }; });
  const list = MW.state.preview?.islands; if (!list) return;
  const sel = el.querySelector<HTMLSelectElement>('[data-islsel]'); if (sel) sel.onchange = () => { MW.islSel = Number(sel.value); MW.islOpen = islandDrawerStaysOpen(MW.islOpen, 'select'); MW.renderAll(); };
  el.querySelectorAll<HTMLElement>('[data-islx]').forEach((b) => (b.onclick = (e) => {
    e.stopPropagation(); e.preventDefault();
    const I = list[Number((b as HTMLElement).dataset.islx)]; if (!I) return;
    I.drop = !I.drop; const c = MW.islandChoice(I); c.drop = !!I.drop; if (c.drop) c.inc = false;
    MW.islOpen = islandDrawerStaysOpen(MW.islOpen, 'dismiss');
    MW.renderAll(); MW.extractLive();
  }));
  el.querySelectorAll<HTMLButtonElement>('[data-isl]').forEach((b) => (b.onclick = (e) => {
    e.stopPropagation(); e.preventDefault();
    const i = Number(b.dataset.isl); const I = list[i]; if (!I) return;
    MW.islOpen = islandDrawerStaysOpen(MW.islOpen, 'select');
    if (I.drop) { I.drop = false; const c = MW.islandChoice(I); c.drop = false; MW.renderAll(); MW.extractLive(); return; }
    MW.islSel = i; MW.viewer.focus(I.c as [number, number, number], Math.max(I.r * 4, 8)); MW.renderAll();
  }));
  const m = el.querySelector<HTMLInputElement>('#cp-islm'); if (m) m.onchange = () => { const I = list[MW.islSel]; const v = parseNum(m.value); if (!I || v == null || !isFinite(v)) return; MW.islandChoice(I).m = v; MW.islOpen = islandDrawerStaysOpen(MW.islOpen, 'select'); MW.extractLive(); };
}

/** island under a tap in the 3D view (ray from the camera through the hit, intersected with the preview plane) */
MW.islandAt = function islandAt(h: Hit): number {
  const p = MW.state.preview; if (!p?.islands?.length || p.fit.type !== 'Ebene') return -1;
  const n = p.fit.normal, c = p.fit.center, cam = MW.viewer.camera.position, d = [h.point[0] - cam.x, h.point[1] - cam.y, h.point[2] - cam.z];
  const den = d[0] * n[0] + d[1] * n[1] + d[2] * n[2]; if (Math.abs(den) < 1e-9) return -1;
  const t = ((c[0] - cam.x) * n[0] + (c[1] - cam.y) * n[1] + (c[2] - cam.z) * n[2]) / den, q = [cam.x + t * d[0], cam.y + t * d[1], cam.z + t * d[2]];
  const [u, v] = basis(unit(n as Vec3)), P = (a: number[]) => [(a[0] - c[0]) * u[0] + (a[1] - c[1]) * u[1] + (a[2] - c[2]) * u[2], (a[0] - c[0]) * v[0] + (a[1] - c[1]) * v[1] + (a[2] - c[2]) * v[2]];
  const [qx, qy] = P(q);
  const inside = (L: number[][]) => { let w = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) { const [xi, yi] = P(L[i]), [xj, yj] = P(L[j]); if ((yi > qy) !== (yj > qy) && qx < ((xj - xi) * (qy - yi)) / (yj - yi) + xi) w = !w; } return w; };
  let best = -1, ba = Infinity;
  p.islands.forEach((I, i) => { let w = false; for (const L of I.loops) if (inside(L)) w = !w; if (w && I.area < ba) { ba = I.area; best = i; } });
  if (best < 0) p.islands.forEach((I, i) => { const d = Math.hypot(q[0] - I.c[0], q[1] - I.c[1], q[2] - I.c[2]) - I.r; if (d < 0.5 && d < ba) { ba = d; best = i; } }); // just outside its edge
  return best;
}
