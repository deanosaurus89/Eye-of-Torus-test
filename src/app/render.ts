// UI module: render
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.


// MessWerk 3D – Benutzeroberfläche (Ribbon oben, Baumansicht links, 3D-Szene Mitte,
// Dialogbereich rechts, Prüfmerkmal-Liste unten; auf Telefonen als Overlays).
import { CtxSpec } from '../ctxpanel';


import { dimensionVisible } from '../core/provenance';


import { TRIM_TYPES, analyticSphere, CURVE_TRIM_TYPES } from '../core/trim';

import { type SealMark } from '../core/boundary';

import { lineBandLoop, zoneLoops } from '../core/auxzone';


import { parseNum } from '../ui/numfield';
import { getDec } from '../core/display';


import { bindReex, clearReexPreview, reexHTML, reexPreview, reexPreviewPts } from '../ui/reexui';


import { FIT_CRITS, FitCrit, critSupported } from '../core/chebyshev';

import { t as tt, typeName } from '../i18n';
import { pickGuide } from '../core/pickfit';


import { Hit } from '../viewer';

import { FitResult, GeomType } from '../core/fit';

import { boundaryKind, drawsPointHighlight } from '../core/geombound';

import { SURFACE_HIGHLIGHT, TREE_GROUPS, creationLines, detectBadge, featureBuilderHost, featureClassWord, featureTreeParts, nominalAdvancedControls, nominalCanConfirm, nominalHighlightsFace, orientationText } from '../core/nominalui';

import { facePatch, type SurfTrim } from '../core/facetrim';

import { nominalSurface } from '../core/cadjoin';

import { editNominal, nominalIsModified, nominalOfFit, resetNominal } from '../core/nominalvalue';


import {
  Control, Feature, controlLabel, evaluate, DEG, FORM_NAME, controlCatalog, distanceCompOf, selectedDistanceComp, selectedAngleVariant,
} from '../core/features';


import { cad, cadTree, setCadOpacity, cadHighlight, cadPaint, cadClear } from '../cadui';

import { referenceOpacity } from '../core/cadview';


import { DATUM_LETTERS, datumKind, isDatumControl, NOMINAL_MISSING, NOMINAL_UNCONFIRMED, isPattern } from '../core/datum';

import { datumText, isZoneControl, MOD_SYM } from '../core/features';

import { statusText } from '../core/report';

import { idbDel } from '../project';


import { type Vec3 } from '../core/linalg';

import type { LabelSpec } from '../overlay';
import { angleOfVariant, angleVariantLabel, angleVariantOf, angleVariantOfControl, displayedAngle } from '../core/anglevar';
import { esc, safeName } from '../core/html';
import { annotationPointCount } from '../core/labelpts';
import { applyAngleFrame, placementAfterPlaneChange, planeNormal, proposePrincipalPlane, type PlaneId } from '../core/dimplane';

import { ICON } from '../icons';

import { conByKey, slotFor } from '../core/construct';

import { toLocal as csLocal, dirLocal as csDir } from '../core/csys';

import { toIGES, toJSON, toSTEP } from '../core/nurbs';

import { type SideMode } from '../core/cadnominal';

import type { FitMode, DimComp, DistMode, FeatureView, Preview, V3, DialogProvider, PointMark } from './types';
import { MW } from './mw';


// ------------------------------------------------------------------ Darstellung
MW.refreshProps = function refreshProps() { const el = document.getElementById('props-dlg'), b = el?.querySelector('#props-body'); if (!el || !b) return;
  const f = MW.state.features.find((x) => x.id === +el.dataset.fid!); if (!f?.measured && !f?.soll?.fit) { el.remove(); return; } const h = MW.propertiesHTML(f); if (b.innerHTML !== h) b.innerHTML = h; }

MW.renderAll = function renderAll() { MW.showRecognised(); MW.refreshProps(); (document.getElementById('btn-props') as HTMLButtonElement | null)?.toggleAttribute('disabled', !MW.csSelected() && (MW.state.sel.length !== 1 || !MW.state.features.some((x) => x.id === MW.state.sel[0]))); (document.getElementById('btn-delete-feat') as HTMLButtonElement | null)?.toggleAttribute('disabled', !MW.csSelected() && !MW.state.sel.length && MW.state.selControl == null); if (document.getElementById('cs-ind')) MW.renderCsIndicator(); MW.renderModeBar(); MW.renderRibbon(); MW.renderTree(); MW.renderDialog(); MW.renderTable(); MW.renderScene(); MW.renderHint(); MW.renderReport(); MW.scheduleAutosave(); }


MW.renderRibbon = function renderRibbon() {
  MW.renderPolyRibbon(); // mesh group: ↶ (QAT), Restore original, status in the group label
  document.querySelectorAll<HTMLButtonElement>('[data-ftype]').forEach((b) => b.classList.toggle('on',
    (MW.state.mode?.kind === 'fit' && MW.state.mode.type === b.dataset.ftype) || (MW.state.mode?.kind === 'dist' && b.dataset.ftype === 'Abstand')));
  document.querySelectorAll<HTMLButtonElement>('[data-con]').forEach((b) => b.classList.toggle('on', MW.state.mode?.kind === 'con' && (b.dataset.con === MW.state.mode.out || b.dataset.con === MW.state.mode.key) && !(b.dataset.con === 'Kreis' && MW.state.mode.key === 'bc-pattern')));
  MW.$('#btn-toggle-prims').classList.toggle('on', MW.state.showPrims);
  document.querySelector('#btn-an-trans')?.classList.toggle('on', !!MW.state.an.trans);
  MW.$('#btn-toggle-zone')?.classList.toggle('on', MW.showZone); document.querySelector('#view-gear [data-vg="zone"]')?.classList.toggle('on', MW.showZone);
  document.querySelectorAll<HTMLInputElement>('[data-rxz]').forEach((i) => (i.checked = MW.showZone));
  MW.$('#btn-toggle-pts').classList.toggle('on', MW.state.colorPts);
  MW.$('#btn-toggle-aux').classList.toggle('on', MW.state.colorAux);
  MW.$('#btn-toggle-labels').classList.toggle('on', MW.state.showLabels);
}


MW.renderHint = function renderHint() {
  const m0 = MW.state.mode;
  if (m0?.kind === 'fit' && m0.method === 'Klick' && MW.state.opts.side === 'soll' && !MW.state.preview) return MW.hint(tt('Nominal: tap the CAD model. The recognised face or edge lights up, then ✓ creates it.'));
  if (!MW.state.data) return MW.hint('');
  if (MW.state.csEdit) return MW.hint(MW.state.csEdit.field ? tt('Coordinate system: pick the feature for “{0}” in the 3D view or the tree.', MW.csFieldName(MW.state.csEdit.field)) : tt('Coordinate system: check the triad, then ✓ create or ✕ cancel.'));
  const m = MW.state.mode;
  if (!m) return MW.hint('');
  if (m.kind === 'con') { const c = conByKey(m.key)!, s = slotFor(c, m.slot); return MW.hint(s ? tt('Construction: pick “{0}” in the 3D view or the tree.', tt(s.label)) : tt('Construction: check the preview, then ✓ create.')); }
  if (m.kind === 'anchor') return MW.hint(pickGuide(m.out, m.pts.length));
  if (m.kind === 'dist') return MW.hint(m.slot === 0 ? tt('Distance: pick the first feature in the 3D view or the tree.') : tt('Distance: pick the second feature in the 3D view or the tree.'));
  if (MW.state.preview && MW.state.opts.multi && MW.MULTI_TYPES.includes(MW.state.preview.fit.type)) return MW.hint(tt('Add region: click further faces of the {0} (Shift+click also works), then ✓ create.', typeName(MW.state.preview.fit.type)));
  if (MW.state.preview) return MW.hint(tt('Preview – check the values, then ✓ create or ✕ discard.'));
  if (m.method === 'Klick') return MW.hint(tt('{0}: click/tap on the surface – the circle is the pick radius (seed area; for circles place it across the hole edge). Pick mode: the mouse does not move the view – wheel = pick radius, Space = navigation.', m.type === 'auto' ? tt('Auto detection') : typeName(m.type)));
  MW.hint('');
}


MW.eyeBtn = function eyeBtn(visible: boolean, onToggle: () => void, label = false) {
  const b = document.createElement('button'); b.className = (label ? 'eye lab-eye' : 'eye') + (visible ? '' : ' off');
  b.title = label ? (visible ? tt('Hide annotation') : tt('Show annotation')) : visible ? tt('Hide') : tt('Show');
  b.innerHTML = label ? '🏷' : visible ? ICON.eye : ICON.eyeOff;
  b.onclick = (e) => { e.stopPropagation(); onToggle(); };
  return b;
}

MW.toggleTreeGroup = function toggleTreeGroup(k: string) { MW.treeClosed.has(k) ? MW.treeClosed.delete(k) : MW.treeClosed.add(k); try { localStorage.setItem(MW.TREE_KEY, JSON.stringify([...MW.treeClosed])); if (k === 'cad-model') localStorage.setItem('mw-cad-seen', '1'); } catch { /* */ } MW.renderTree(); }

MW.applyTreeGroups = function applyTreeGroups(t: HTMLElement) {
  let hideBelow = Infinity;
  for (const el of [...t.children] as HTMLElement[]) {
    const L = MW.lvl(el);
    if (L <= hideBelow) hideBelow = Infinity;
    if (hideBelow !== Infinity) { el.style.display = 'none'; continue; }
    const tw = el.querySelector<HTMLElement>('.tw'); const k = el.dataset.gk;
    if (!tw || !k || tw.textContent !== '▾') continue;
    const next = el.nextElementSibling as HTMLElement | null; if (!next || MW.lvl(next) <= L) { tw.textContent = ''; continue; }
    const closed = MW.treeClosed.has(k); tw.textContent = '▾'; tw.classList.add('twb'); tw.style.transform = closed ? 'rotate(-90deg)' : '';
    tw.title = closed ? tt('Expand') : tt('Collapse');
    tw.onclick = (e) => { e.stopPropagation(); MW.toggleTreeGroup(k); };
    if (closed) hideBelow = L;
  }
}

MW.renderTree = function renderTree() {
  const q = (MW.$('#search') as HTMLInputElement).value.trim().toLowerCase();
  const t = MW.$('#tree'); t.innerHTML = '';
  const node = (html: string, cls: string, onClick?: (e: MouseEvent) => void, sel = false, fid?: number, eye?: HTMLElement) => {
    const d = document.createElement('div'); d.className = `node ${cls}${sel ? ' sel' : ''}`; d.innerHTML = html;
    if (eye) d.prepend(eye);
    if (fid != null) { d.dataset.fid = String(fid); d.dataset.gk = 'f' + fid; }
    else if (/indent[01]/.test(cls) || cls === '') d.dataset.gk = 'g:' + (d.textContent ?? '').replace(/\(.*$/, '').trim();
    if (onClick) d.onclick = onClick; t.appendChild(d); return d;
  };
  const feats = MW.state.features;
  // 0.33: groups Data + Reference (future home of the CAD model); a pinned group stays visible at the top of the tree
  const pinBtn = (d: HTMLElement, k: 'data' | 'ref', extra = '') => { const b = document.createElement('span'); b.className = 'pin-btn' + (MW.treePins.has(k) ? ' on' : ''); b.textContent = '📌';
    b.title = MW.treePins.has(k) ? tt('Unpin – back to its place in the tree') : tt('Pin: keep this group visible at the top of the tree (display only)'); b.dataset.pin = k;
    b.onclick = (e) => { e.stopPropagation(); MW.checkpoint(MW.treePins.has(k) ? tt('Unpin group') : tt('Pin group')); if (MW.treePins.has(k)) MW.treePins.delete(k); else MW.treePins.add(k); try { localStorage.setItem('mw3d-tree-pins', JSON.stringify([...MW.treePins])); } catch { /* */ } MW.renderTree(); };
    d.appendChild(b); if (extra) d.classList.add(extra); if (MW.treePins.has(k)) d.classList.add('pin'); return d; };
  const dataGroup = () => {
    const pin = MW.treePins.has('data'), c = pin ? ' pin' : '';
    const n = pinBtn(node(`<span class="tw">▾</span>${ICON.folder}${tt(TREE_GROUPS[0].name)}`, 'indent1 grp-data' + c, undefined, false, undefined,
      MW.eyeBtn(!!MW.state.data && MW.state.modelVisible, () => { if (!MW.state.data) return; MW.state.modelVisible = !MW.state.modelVisible; MW.renderAll(); })), 'data');
    n.title = tt('Data objects');
    if (MW.state.data) n.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); MW.openTreeMenu(e.clientX, e.clientY, 'data', null); };
    if (MW.state.data) {
      const mn = node(`<span class="tw"></span>${ICON.mesh}${esc(MW.state.data.name)} <span class="sub">(${tt('polygon model')})</span>`, 'indent2 model-node' + c, () => MW.selectModel(), MW.state.selModel, undefined,
        MW.eyeBtn(MW.state.modelVisible, () => { MW.state.modelVisible = !MW.state.modelVisible; MW.renderTree(); MW.renderScene(); }));
      mn.ondblclick = () => MW.centerOn(null); MW.attachContext(mn, null);
    }
  };
  const refGroup = () => {
    const sub = cad.faces.length ? '' : ` <span class="sub">(${tt('empty')})</span>`;
    const refVis = !cad.faces.length || cad.faces.some((f) => f.visible && !f.dropped);
    const n = pinBtn(node(`<span class="tw">▾</span>${ICON.folder}${tt(TREE_GROUPS[1].name)}${sub}`, 'indent1 grp-ref' + (MW.treePins.has('ref') ? ' pin' : ''), undefined, false, undefined,
      MW.eyeBtn(refVis, () => {
        const on = !cad.faces.some((f) => f.visible && !f.dropped);
        cad.faces.forEach((f) => { if (!f.dropped) f.visible = on; });
        cadPaint(); MW.renderAll();
      })), 'ref');
    n.title = tt('Reference objects. CAD faces stay under the model and start collapsed.');
    if (cad.faces.length) n.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); MW.openTreeMenu(e.clientX, e.clientY, 'reference', null); };
    cadTree(node, q);
  };
  refGroup();
  dataGroup();
  MW.alignTree(node);
  MW.colorMapTree?.(node);
  MW.weldTree?.(node);
  const anyVis = feats.some((f) => !MW.state.hidden.has(f.id));
  const featHead = node(`<span class="tw">▾</span>${ICON.folder}${tt(TREE_GROUPS[2].name)} (${feats.length})`, 'indent1 grp-feat', undefined, false, undefined, MW.eyeBtn(feats.length ? anyVis : true, () => {
    if (!feats.length) return; if (anyVis) feats.forEach((f) => MW.state.hidden.add(f.id)); else MW.state.hidden.clear(); MW.renderAll(); }));
  featHead.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); MW.showMenu(e.clientX, e.clientY, [[`⤓ ${tt('Extract all measured')}`, () => { void MW.extractAllMeasured(); }]]); };
  const distSlots = MW.state.mode?.kind === 'dist' ? [MW.state.mode.a, MW.state.mode.b] : [];
  for (const f of feats) {
    if (q && !f.name.toLowerCase().includes(q) && !typeName(f.type).toLowerCase().includes(q)) continue;
    const ico = f.type === 'Abstand' ? ICON['Abstand 3D'] : ICON[f.type];
    const tag = distSlots.includes(f.id) ? ` <span class="sub">[${distSlots.indexOf(f.id) === 0 ? 'A' : 'B'}]</span>` : '';
    const sel = MW.state.sel.includes(f.id), vis = !MW.state.hidden.has(f.id), lab = !MW.state.hiddenLabels.has(f.id);
    const errText = f.cons?.error ?? f.derived?.error;
    const fnode = node(`<span class="tw">▾</span><span style="color:${MW.hex(f.color)}">${ico}</span>${esc(f.name)}${f.datum ? `<span class="dflag sm" title="${esc(tt('Datum {0}', f.datum))}">${esc(f.datum)}</span>` : ''}${f.refs?.length ? ` <span class="chain" title="${esc(`${tt('Constructed from')}: ${f.refs.map(MW.nameOf).join(', ')}`)}">🔗</span>` : ''}${errText ? ` <span class="sub" title="${esc(errText)}">⚠</span>` : ''}${tag}`,
      'indent2' + (vis ? '' : ' hidden-feat'), (e) => {
        const now = performance.now();
        const prev = MW.featClick as { id: number; t: number } | null;
        if (prev && prev.id === f.id && now - prev.t < 450) { MW.featClick = null; MW.openFeatureProps(f); return; }
        MW.featClick = { id: f.id, t: now };
        MW.selectFeature(f.id, e.ctrlKey || e.metaKey || e.shiftKey);
      }, sel, f.id,
      MW.eyeBtn(vis, () => { vis ? MW.state.hidden.add(f.id) : MW.state.hidden.delete(f.id); MW.renderTree(); MW.renderScene(); }));
    fnode.appendChild(MW.eyeBtn(lab, () => { lab ? MW.state.hiddenLabels.add(f.id) : MW.state.hiddenLabels.delete(f.id); MW.renderTree(); MW.renderScene(); }, true));
    fnode.ondblclick = (e) => { e.preventDefault(); e.stopPropagation(); MW.openFeatureProps(f); };
    fnode.title = tt('Double-click: Properties (editable) · right-click: menu');
    MW.attachContext(fnode, f.id);
    const parts = featureTreeParts(f);
    if (parts.includes('soll') && f.soll?.fit) {
      const sn = node(`<span class="tw"></span>${ICON.soll}${tt('nominal')} <span class="sub">${typeName(f.soll.fit.type)} · ${f.soll.source === 'constructed' ? tt('Construction') : tt('From CAD')}</span>`, 'indent3', () => MW.selectFeature(f.id));
      sn.title = tt('Nominal geometry');
      sn.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); MW.openTreeMenu(e.clientX, e.clientY, 'nominal', f.id); };
    }
    if (parts.includes('ist') && f.measured) { const angV = f.type === 'Winkel' ? angleVariantOf(f.ang) : null; const comp = f.dim?.comp ?? '3D'; const an = node(`<span class="tw"></span>${ICON.ist}${tt('measured')}${f.type === 'Abstand' ? ` <span class="sub">${comp} ${MW.fmt(MW.distValue(f.measured, comp), 3)} mm</span>` : angV ? ` <span class="sub">${tt(angleVariantLabel(angV))} ${MW.fmt(angleOfVariant(f.measured.angle ?? 0, angV), 3)}°</span>` : ''}`, 'indent3', () => MW.selectFeature(f.id));
      an.title = tt('Measured geometry – right-click or double-click: read-only properties (points, fit results, statistics)');
      an.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); MW.openTreeMenu(e.clientX, e.clientY, 'measured', f.id); };
      an.ondblclick = (e) => { e.preventDefault(); MW.showProperties(f); }; }
    if (parts.includes('aux') && f.aux) node(`<span class="tw"></span>${ICON.aux}${tt('Aux. plane')} <span class="sub">${f.aux.refId ? '(' + esc(MW.nameOf(f.aux.refId)) + ')' : ''}</span>`, 'indent4 aux-node', () => MW.selectFeature(f.id));
  }
  MW.csTree(node);
  if (MW.state.curves.length) {
    const cv = MW.state.curves.some((c) => c.visible);
    node(`<span class="tw">▾</span>${ICON.folder}${tt('Curve network')} (${MW.state.curves.length})${MW.state.layout ? ` <span class="sub">${MW.state.layout.regions.length} ${tt('patches')} · ${MW.state.layout.foursided} ${tt('4-sided')} · ${MW.state.layout.tJunctions} T</span>` : ''}`, 'indent1', undefined, false, undefined,
      MW.eyeBtn(cv, () => { MW.state.curves.forEach((c) => (c.visible = !cv)); MW.renderTree(); MW.renderScene(); MW.scheduleAutosave(); }));
    for (const c of MW.state.curves) {
      if (q && !c.name.toLowerCase().includes(q)) continue;
      const cn = node(`<span class="tw"></span><span style="color:${MW.hex(MW.CURVE_COLOR[c.kind])}">〰</span>${esc(c.name)} <span class="sub">${MW.CURVE_KIND_EN[c.kind]} · ${c.length.toFixed(1)} mm</span>`,
        'indent2 curve-node' + (c.visible ? '' : ' hidden-feat'), () => { MW.state.curveSel = MW.state.curveSel === c.id ? null : c.id; MW.renderTree(); MW.renderScene(); MW.renderDialog(); }, MW.state.curveSel === c.id, undefined,
        MW.eyeBtn(c.visible, () => { c.visible = !c.visible; MW.renderTree(); MW.renderScene(); MW.scheduleAutosave(); }));
      cn.dataset.cid = String(c.id);
      cn.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); MW.openTreeMenu(e.clientX, e.clientY, 'curve', c.id); };
    }
  }
  featHead.title = tt('Features');
  if (MW.state.reports.length) {
    node(`<span class="tw">▾</span>${ICON.folder}${tt('Reports')} (${MW.state.reports.length})`, 'indent1');
    for (const r of MW.state.reports) {
      const rn = node(`<span class="tw"></span>${ICON.report}${esc(r.name)} <span class="sub">${esc(r.created)}</span>`, 'indent2 report-node',
        () => { MW.state.openReport = r.id; MW.renderReport(); MW.renderTree(); if (MW.isPhone()) MW.togglePanel('tree', false); }, MW.state.openReport === r.id);
      rn.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); MW.openTreeMenu(e.clientX, e.clientY, 'report', r.id); };
    }
  }
  MW.applyTreeGroups(t);
  // pinned groups: sticky at the top (stacked)
  let top = 0; const pinned = [...t.querySelectorAll<HTMLElement>('.node.pin')].filter((e) => e.style.display !== 'none');
  pinned.forEach((e, i) => { e.style.top = top + 'px'; top += e.offsetHeight; if (i === pinned.length - 1) e.classList.add('pin-last'); });
  // empty space in the tree clears the selection (features, data object, coordinate system, control)
  t.onclick = (e) => { if (!(e.target as HTMLElement).closest('.node')) MW.clearSelection(); };
}

MW.selectModel = function selectModel() { if (MW.state.mode?.kind === 'dist') return; MW.state.sel = []; MW.state.selModel = true; MW.state.selControl = null; MW.state.curveSel = null; MW.renderAll(); }

MW.clearSelection = function clearSelection() { if (!MW.state.sel.length && !MW.state.selModel && MW.state.curveSel == null && MW.state.csSel == null && MW.state.selControl == null) return; MW.state.sel = []; MW.state.selModel = false; MW.state.csSel = null; MW.state.selControl = null; MW.state.curveSel = null; MW.renderAll(); }


/** Numeric field (central helper, see ui/numfield): kind 'abs' = magnitude only, 'signed' = ± toggle, 'neg' = Tol− (a plain
 *  number counts as negative, '+' or the ± toggle makes it positive). onChange gets the parsed value and the raw text. */
/** Controls of the same kind on every selected feature of this type. One edit then reaches all of them. */
function peerControls(c: Control): Control[] {
  const host = MW.state.features.find((g) => g.id === c.featureIds[0]);
  if (!host) return [c];
  const sel = MW.state.features.filter((g) => MW.state.sel.includes(g.id));
  if (sel.length < 2 || !sel.every((g) => g.type === host.type) || !sel.some((g) => g.id === host.id)) return [c];
  const ids = new Set(sel.map((g) => g.id));
  const list = MW.state.controls.filter((k) => k.kind === c.kind && ids.has(k.featureIds[0]));
  return list.length ? list : [c];
}

MW.nominalEditor = function nominalEditor(c: Control, f?: FeatureView): HTMLElement {
  const wrap = document.createElement('span');
  wrap.className = 'nom-ed' + (nominalIsModified(c) ? ' mod' : '');
  wrap.title = nominalIsModified(c) ? tt('Nominal changed by hand. ↺ restores the value from the Soll geometry.') : tt('Nominal');
  wrap.appendChild(MW.numInput(c.nominal, (x) => {
    MW.checkpoint(tt('Edit check feature'));
    for (const cc of peerControls(c)) {
      const host = MW.state.features.find((g) => g.id === cc.featureIds[0]);
      if (cc.nominalFrom == null && host?.soll?.fit) { const v = nominalOfFit(cc.kind, host.soll.fit); if (v != null) cc.nominalFrom = v; }
      editNominal(cc, x); MW.applyTol(cc);
    }
  }, 'signed'));
  if (nominalIsModified(c)) {
    const mark = document.createElement('span'); mark.className = 'nom-mod'; mark.textContent = '✎';
    wrap.appendChild(mark);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tsrc-rs'; b.textContent = '↺';
    b.title = tt('Reset to the nominal computed from the Soll geometry');
    b.onclick = (e) => { e.stopPropagation(); resetNominal(c); MW.applyTol(c); MW.renderAll(); };
    wrap.appendChild(b);
  }
  return wrap;
}

MW.numInput = function numInput(v: number | null, onChange: (x: number | null, raw: string) => void, kind: 'abs' | 'signed' | 'neg' | 'any' = 'any') {
  const i = document.createElement('input'); i.type = 'text'; i.inputMode = 'decimal';
  if (kind !== 'any') i.dataset.num = kind === 'neg' ? 'signed' : kind; if (kind === 'neg') i.dataset.numNeg = '1';
  if (kind === 'signed' || kind === 'neg') i.dataset.noPm = '1';
  const shown = v == null ? '' : v.toFixed(getDec());
  i.value = kind === 'neg' && v != null && v > 0 ? '+' + shown : shown;
  i.onchange = () => { const raw = i.value.trim(), x = parseNum(raw); if (x === null || isFinite(x)) onChange(x, raw); MW.renderAll(); };
  return i;
}


/** Kennwerte einer Ist-Geometrie (Vorschau und Eigenschaften). */
MW.fitRows = function fitRows(m: FitResult, pointCount: number, full = true): [string, string][] {
  if (m.type === 'Abstand') {
    return [['Abstand 3D', MW.fmt(MW.distValue(m, '3D'))], ['Abstand X', MW.fmt(MW.distValue(m, 'X'))], ['Abstand Y', MW.fmt(MW.distValue(m, 'Y'))], ['Abstand Z', MW.fmt(MW.distValue(m, 'Z'))],
      ['Regel', m.rule!], ['P1', m.p1!.map((v) => v.toFixed(3)).join(' ')], ['P2', m.p2!.map((v) => v.toFixed(3)).join(' ')]];
  }
  if (!full && m.nurbs) { const nb = m.nurbs; return [[tt('Std. dev. σ'), MW.fmt(nb.std)], [tt('Surface profile'), MW.fmt(m.form)], ['Max. +', MW.sgn(m.maxPos)], ['Max. −', MW.sgn(m.maxNeg)],
    [tt('Patch'), `${MW.patchKind(nb.kind)}, ${nb.surface.nu}×${nb.surface.nv}, ${tt('degree')} ${nb.surface.degU}`]]; }
  const rows: [string, string][] = [];
  if (full) rows.push([tt('Points'), String(pointCount)]);
  rows.push([tt('Std. dev. (RMS)'), MW.fmt(m.rms)], [FORM_NAME[m.type], MW.fmt(m.form)], ['Max. +', MW.sgn(m.maxPos)], ['Max. −', MW.sgn(m.maxNeg)]);
  if (m.outliers) rows.push([tt('Outliers removed'), String(m.outliers)]);
  if (m.crit && m.crit !== 'lsq') rows.push([tt('Fit criterion'), tt(MW.CRIT_NAME[m.crit])]);
  if (full && m.formBy) for (const c of FIT_CRITS) if (m.formBy[c] != null) rows.push([`${FORM_NAME[m.type]} (${tt(MW.CRIT_SHORT[c])})`, MW.fmt(m.formBy[c]!)]);
  if (m.type === 'Torus') rows.push([tt('Center circle Ø 2R'), MW.fmt(m.diameter)], [tt('Center circle R'), MW.fmt(m.radius)], [tt('Tube Ø 2r'), MW.fmt(2 * Math.abs(m.minorRadius ?? 0))], [tt('Tube r'), MW.fmt(Math.abs(m.minorRadius ?? 0))]);
  else if (m.diameter != null && m.type !== 'Langloch') rows.push([tt('Diameter'), MW.fmt(m.diameter)]);
  if (m.type === 'Langloch') rows.push([tt('Length'), MW.fmt(m.length)], [tt('Width'), MW.fmt(m.width)]);
  if (m.type === 'Kegel') rows.push([tt('Cone angle [°]'), MW.fmt(2 * m.halfAngle! * DEG, 3)]);
  if (m.nurbs) { const nb = m.nurbs; rows.splice(full ? 1 : 0, 0, [tt('Std. dev. σ'), MW.fmt(nb.std)]);
    rows.push([tt('Patch'), nb.kind === 'vierseitig' ? tt('four-sided (4 boundary curves)') : tt('trimmed (1 boundary curve)')], [tt('Control points'), `${nb.surface.nu} × ${nb.surface.nv}`], [tt('Degree'), `${nb.surface.degU} / ${nb.surface.degV}`], [tt('Smoothing λ'), String(nb.params.smooth)]); }
  if (full && m.type === 'Freiformfläche') return rows;
  rows.push([tt('Orientation'), orientationText(m)]);
  if (full) {
    const fr = MW.activeFrame(), C = fr ? csLocal(fr, m.center) : m.center, N = fr ? csDir(fr, m.normal) : m.normal;
    if (fr) rows.push([tt('Coordinate system'), MW.activeCsName()]);
    rows.push(['X', MW.fmt(C[0])], ['Y', MW.fmt(C[1])], ['Z', MW.fmt(C[2])], ['I', MW.fmt(N[0], 6)], ['J', MW.fmt(N[1], 6)], ['K', MW.fmt(N[2], 6)]);
    if (m.type === 'Zylinder' || m.type === 'Kegel') rows.push([tt('Height'), MW.fmt(m.length)]);
    if (m.type === 'Langloch') rows.push([tt('Direction'), m.direction!.map((v) => v.toFixed(4)).join(' ')]);
    if (m.type === 'Kegel') rows.push(['Spitze', m.apex!.map((v) => v.toFixed(3)).join(' ')]);
  }
  return rows;
}


/** Zweifarbige Vorschau: Kennwerte von Merkmal (orange) und Hilfsebene (blau). */
MW.auxStats = function auxStats(p: Preview): string {
  const m = p.fit, pl = p.aux!.plane;
  const size: [string, string][] = m.type === 'Langloch' ? [[tt('Length'), MW.fmt(m.length)], [tt('Width'), MW.fmt(m.width)]] : m.type === 'Torus' ? [['Ø 2R', MW.fmt(m.diameter)], [tt('Tube Ø'), MW.fmt(2 * Math.abs(m.minorRadius ?? 0))]] : m.type === 'Linie' ? [[tt('Length'), MW.fmt(m.length)]] : [[tt('Diameter'), MW.fmt(m.diameter)]];
  return `<div class="aux-stats"><div class="as-col"><div class="as-h"><i style="background:${MW.hex(MW.PREVIEW_COLOR)}"></i>${m.type} (Wand)</div>
    ${MW.kv([[tt('Points'), String(p.indices.length)], ['RMS', MW.fmt(m.rms)], [FORM_NAME[m.type], MW.fmt(m.form)], ...size])}</div>
    <div class="as-col"><div class="as-h"><i style="background:${MW.hex(MW.AUX_COLOR)}"></i>Hilfsebene</div>
    ${MW.kv([[tt('Points'), p.aux!.refId ? '(' + esc(MW.nameOf(p.aux!.refId)) + ')' : String(p.aux!.indices.length)], ['RMS', MW.fmt(pl.rms)], [tt('Flatness'), MW.fmt(pl.form)], [tt('Normal'), pl.normal.map((v) => v.toFixed(3)).join(' ')]])}</div></div>`;
}

/** Register a dialog for a new object type (inserted before the generic ones). */
MW.registerDialog = function registerDialog(p: DialogProvider, before = 'model') { const i = MW.DIALOGS.findIndex((x) => x.id === before); MW.DIALOGS.splice(i < 0 ? MW.DIALOGS.length - 1 : i, 0, p); }

MW.renderDialog = function renderDialog() {
  MW.dialogCurve = null;
  const d = MW.$('#dialog'); d.innerHTML = ''; d.classList.remove('dlg-modern');
  for (const p of MW.DIALOGS) if (p.when() && p.render(d) !== false) { d.dataset.dlg = p.id; return; }
}

MW.renderModelDialog = function renderModelDialog(d: HTMLElement) {
  d.innerHTML = `<h3>${ICON.mesh} ${esc(MW.state.data!.name)}</h3><p class="note">${tt('Polygon model')}</p>${MW.kv([[tt('Points'), MW.state.data!.vertexCount.toLocaleString('en-US')], [tt('Triangles'), MW.state.data!.triCount.toLocaleString('en-US')], [tt('Edits'), MW.pe.edits.length ? MW.pe.edits.join(' → ') : tt('original')]])}
    <h4>${tt('Display')}</h4><div class="row chk"><label><input type="checkbox" id="md-vis" ${MW.state.modelVisible ? 'checked' : ''}> ${tt('Visible')}</label></div>
    <div class="row" title="${tt('Data object transparency. Separate from the CAD model.')}"><label><input type="checkbox" id="md-trans" ${MW.viewTrans.on ? 'checked' : ''}> ${tt('Transparent')}</label> <input type="range" id="md-trans-a" min="5" max="95" step="5" value="${MW.viewTrans.amt}"></div>
    <p class="note">${tt('Start ribbon › Features: choose a type (or Auto), click on the mesh, check the preview in the Action Bar and confirm with ✓.')}</p>
    <div><button class="btn" id="md-center">⌖ ${tt('Center')}</button><button class="btn" id="md-dev">◑ ${tt('Deviation to original')}</button></div>`;
  d.querySelector<HTMLInputElement>('#md-vis')!.onchange = (e) => { MW.state.modelVisible = (e.target as HTMLInputElement).checked; MW.renderTree(); MW.renderScene(); };
  d.querySelector<HTMLInputElement>('#md-trans')!.onchange = (e) => MW.setViewTrans((e.target as HTMLInputElement).checked);
  d.querySelector<HTMLInputElement>('#md-trans-a')!.oninput = (e) => MW.setViewTrans(MW.viewTrans.on, Number((e.target as HTMLInputElement).value));
  d.querySelector('#md-center')!.addEventListener('click', () => MW.centerOn(null));
  d.querySelector('#md-dev')!.addEventListener('click', () => MW.analyze('mesh'));
}

MW.renderDistDialog = function renderDistDialog(d: HTMLElement) {
  const m = MW.state.mode as DistMode; const p = MW.state.preview;
  if (!m.planeId) MW.proposeDimPlane(false);
  const feats = MW.state.features.filter((f) => f.type !== 'Abstand');
  const opt = (id: number | null) => `<option value="">…</option>` + feats.map((f) => `<option value="${f.id}" ${f.id === id ? 'selected' : ''}>${esc(f.name)}</option>`).join('');
  d.innerHTML = `<h3>${ICON['Abstand 3D']} ${tt('Distance')}</h3>${MW.methodSeg('Abstand', 'mesh')}
    <div class="row"><label>${tt('Feature A')}</label><select id="d-slot-a">${opt(m.a)}</select></div>
    <div class="row"><label>${tt('Feature B')}</label><select id="d-slot-b">${opt(m.b)}</select></div>
    <div class="row"><label>${tt('Dimension plane')}</label>${MW.dimPlaneSelect(m.planeId)}</div>
    <div class="row"><label>${tt('Distance')}</label>${MW.dimCompButtons(m.comp, m.plane, m.planeId)}</div>
    ${p ? `<h4>${tt('Result (actual)')}</h4>${MW.kv([[tt('Distance') + ' ' + m.comp, MW.fmt(MW.distValue(p.fit, m.comp), 3) + ' mm'], ...(p.fit.rule ? [[tt('Rule'), p.fit.rule] as [string, string]] : [])])}` : `<p class="note">${m.a == null ? tt('Pick the first feature') : tt('Pick the second feature')}</p>`}
    <p class="note">${tt('Click to create · drag to move label/anchor · Enter')}</p>
    <p class="note">${tt('The dimension plane is XY, XZ or YZ of the active coordinate system: the one you are looking at. It changes only when another plane faces you more, and you can pick it here. After ✓ it stays with the feature. Drag the number along the line; it does not move the anchor. Drag the anchor point on its own. A short span flips the arrows to the outside. The witness lines follow the line and are not separate handles.')}</p>
    <div class="row"><button type="button" class="btn" id="d-dist-undo" ${m.a == null && m.b == null ? 'disabled' : ''}>↶</button><button type="button" class="btn" id="d-dist-cancel">✕</button><button type="button" class="btn primary" id="d-dist-ok" ${p ? '' : 'disabled'}>✓</button></div>`;
  MW.bindMethodSeg(d, 'Abstand');
  const pick = (slot: 0 | 1, value: string) => {
    const id = value ? +value : null;
    if (slot === 0) { m.a = id; if (m.b === id) m.b = null; m.slot = m.a != null && m.b == null ? 1 : 0; }
    else { if (id != null && id === m.a) { MW.status(tt('The second feature must be different.')); MW.renderDialog(); return; } m.b = id; m.slot = 0; }
    MW.updateDistancePreview(); MW.renderAll();
  };
  d.querySelector<HTMLSelectElement>('#d-slot-a')!.onchange = (e) => pick(0, (e.target as HTMLSelectElement).value);
  d.querySelector<HTMLSelectElement>('#d-slot-b')!.onchange = (e) => pick(1, (e.target as HTMLSelectElement).value);
  d.querySelector<HTMLSelectElement>('#d-dim-plane')!.onchange = (e) => MW.setDimPlaneId((e.target as HTMLSelectElement).value as PlaneId);
  d.querySelectorAll<HTMLButtonElement>('[data-comp]').forEach((b) => (b.onclick = () => MW.setDistComp(b.dataset.comp as DimComp)));
  d.querySelector('#d-dist-undo')?.addEventListener('click', () => { if (m.b != null) { m.b = null; m.slot = 1; } else { m.a = null; m.slot = 0; } MW.updateDistancePreview(); MW.renderAll(); });
  d.querySelector('#d-dist-cancel')?.addEventListener('click', () => MW.stopMode());
  d.querySelector('#d-dist-ok')?.addEventListener('click', () => MW.commitPreview());
}

MW.mountFeatureBuilder = function mountFeatureBuilder(d: HTMLElement, spec: CtxSpec) {
  d.classList.add('dlg-modern');
  d.innerHTML = `<div class="fb-slim ${spec.cls ?? ''}"><div class="cp-c">${spec.controls ?? ''}</div>${spec.stats ? `<div class="cp-s">${spec.stats}</div>` : ''}<div class="fb-actions">${spec.cancel ? `<button type="button" id="fb-cancel" class="btn" title="${spec.cancel.title ?? ''}">✕</button>` : ''}${spec.ok ? `<button type="button" id="fb-ok" class="btn cp-ok" ${spec.ok.disabled ? 'disabled' : ''} title="${spec.ok.title ?? ''}">✓</button>` : ''}</div></div>`;
  spec.bind?.(d);
  d.querySelector('#fb-ok')?.addEventListener('click', () => spec.ok?.run());
  d.querySelector('#fb-cancel')?.addEventListener('click', () => spec.cancel?.run());
}

MW.renderFitDialog = function renderFitDialog(d: HTMLElement) {
  if (MW.fbPending && featureBuilderHost(localStorage.getItem('mw3d-fb-layout')) === 'dialog') { MW.mountFeatureBuilder(d, MW.fbPending); return; }
  const m = MW.state.mode as FitMode; const p = MW.state.preview;
  const nominalUi = p?.role === 'soll' || MW.hoverNominal?.role === 'soll' || MW.state.opts.side === 'soll';
  const sollUi = nominalUi;
  const showB = !sollUi && m.method === 'Klick' && (MW.GEOM_ZONE.includes(p?.fit.type ?? '') || MW.GEOM_ZONE.includes(m.type));
  if (sollUi) {
    const shown = p?.fit ?? MW.hoverNominal?.fit ?? null;
    const ready = nominalCanConfirm(p, MW.hoverNominal?.fit);
    d.innerHTML = `<h3>${ICON[shown?.type ?? m.type] ?? ''} ${tt('Create feature')}: ${tt('nominal')}</h3>${MW.methodSeg(m.type, 'mesh')}
      <p class="note">${tt('Nominal or Measured stays as chosen. A CAD nominal is the pointer only: a face is a surface (including freeform), an edge is a circle, slot, line or polyline. Create nominal adds it to the tree.')}</p>
      <div class="row"><label>${tt('Type')}</label><select id="d-type">${MW.typeOptions(shown ? shown.type : m.type)}</select></div>
      <div class="row"><label>${tt('Nominal / measured')}</label><select id="d-side"><option value="soll" ${MW.state.opts.side === 'soll' ? 'selected' : ''}>${tt('Nominal')}</option><option value="ist" ${MW.state.opts.side === 'ist' ? 'selected' : ''}>${tt('Measured')}</option></select></div>
      ${nominalAdvancedControls(MW.state.opts.brush)}
      ${shown ? `<h4>${tt('Preview')}: ${typeName(shown.type)} · ${featureClassWord(shown.type)}</h4>${detectBadge(shown.type)}${MW.kv(MW.fitRows(shown, 0, false))}` : `<p class="note">${tt('No nominal yet. Click the CAD model.')}</p>`}
      ${ready ? `<div class="row"><button class="btn primary" id="d-create-nom">${tt('Create nominal')}</button></div>` : ''}`;
    MW.bindMethodSeg(d, m.type);
    d.querySelector<HTMLSelectElement>('#d-type')!.onchange = (e) => { const v = (e.target as HTMLSelectElement).value as GeomType | 'auto'; m.type = v; if (MW.state.preview) MW.refitPreview(v); else MW.renderAll(); };
    d.querySelector<HTMLSelectElement>('#d-side')!.onchange = (e) => { MW.state.opts.side = (e.target as HTMLSelectElement).value as SideMode; if (MW.state.opts.side === 'soll' && m.method === 'Pinsel') { MW.setMethod('Klick'); return; } if (MW.state.preview?.role === 'soll' && MW.state.opts.side === 'ist') MW.discardPreview(); else MW.renderAll(); };
    d.querySelector('#d-create-nom')?.addEventListener('click', () => { void MW.confirmNominal(); });
    const br = d.querySelector<HTMLInputElement>('#cp-brush'); if (br) br.onchange = () => { const x = Number(br.value.replace(',', '.')); if (x > 0) MW.setBrushRadius(x); };
    return;
  }
  const bRow = showB ? `<h4>${tt('Boundary from')}</h4><div class="seg" id="d-bfrom"><button type="button" data-zsrc="geom" class="${MW.state.opts.ex.zoneSrc === 'geom' ? 'on' : ''}">${tt('Geometry')}</button><button type="button" data-zsrc="points" class="${MW.state.opts.ex.zoneSrc !== 'geom' ? 'on' : ''}">${tt('Points')}</button></div><p class="note">${MW.bfromTip()}</p>` : '';
  d.innerHTML = `<h3>${ICON[m.type] ?? ''} ${tt('Create feature')}: ${m.type === 'auto' ? tt('Auto detection') : typeName(m.type)}</h3>${MW.methodSeg(m.type, 'mesh')}
    ${bRow}
    <p class="note">${tt('Method, type, brush/area radius and ✓ ✕ are in the Action Bar (bottom of the 3D view). Here: settings and details.')}</p>
    ${m.method === 'Klick' ? `<h4>${tt('Region growing')}</h4>
    <div class="row"><label>${tt('Max. normal angle [°]')}</label><input id="d-ang" value="${MW.state.opts.maxAngleDeg}" inputmode="decimal"></div>
    ${MW.usesAuxType(m.type) ? `<h4>${ICON.aux} ${tt('Auxiliary plane (projection plane)')}</h4>
    <div class="row"><select id="d-aux"><option value="auto" ${MW.state.opts.aux === 'auto' ? 'selected' : ''}>${tt('Automatic – full adjacent planar face')}</option><option value="ring" ${MW.state.opts.aux === 'ring' ? 'selected' : ''}>${tt('Local ring around the contour')}</option>
      ${MW.state.features.filter((f) => f.type === 'Ebene').map((f) => `<option value="${f.id}" ${MW.state.opts.aux === f.id ? 'selected' : ''}>${tt('Existing plane')}: ${esc(f.name)}</option>`).join('')}
      <option value="none" ${MW.state.opts.aux === 'none' ? 'selected' : ''}>${tt('None (3D fit)')}</option></select></div>
    ${MW.state.opts.aux === 'ring' ? `<div class="row"><label>${tt('Ring gap [mm]')}</label><input id="d-rg" data-num="abs" value="${MW.state.opts.ring.gap}" inputmode="decimal"></div><div class="row"><label>${tt('Ring width [mm]')}</label><input id="d-rw" data-num="abs" value="${MW.state.opts.ring.width}" inputmode="decimal"></div><div class="row"><label>${tt('Band side')}</label><select id="d-band"><option value="auto" ${(MW.state.opts.ring.side ?? 'auto') === 'auto' ? 'selected' : ''}>${tt('Auto')}</option><option value="out" ${MW.state.opts.ring.side === 'out' ? 'selected' : ''}>${tt('Outside')}</option><option value="in" ${MW.state.opts.ring.side === 'in' ? 'selected' : ''}>${tt('Inside')}</option></select></div><p class="note">${tt('The band is a strip of the given width, starting at the offset from the contour. Auto uses the side where the face actually is: inside a counterbore, outside a slot on a top face. Pick Inside or Outside when both sides have a surface.')}</p>` : ''}
    <p class="note">${tt('Click near the edge between the wall and the face. Circle, slot and line use the same auxiliary-plane controls. The feature lies in that plane.')}</p>` : ''}`
    : `<h4>${tt('Brush')}</h4><p class="note">${tt('Paint: stroke over the mesh. Erase: Erase button or hold Shift. Undo: Ctrl+Z. Esc clears the selection, a second Esc returns to Click & grow.')}</p>`}
    ${p ? `<h4>${tt('Preview')}: ${typeName(p.fit.type)}</h4>${p.aux ? MW.auxStats(p) : ''}${MW.kv(MW.fitRows(p.fit, p.indices.length))}
      ${p.candidates.length ? `<h4>${tt('Detection (RMS per type)')}</h4>${MW.kv(p.candidates.map((c) => [typeName(c.type), MW.fmt(c.rms)] as [string, string]))}` : ''}`
    : `<p class="note">${tt('A click first creates a preview (points + geometry + values). Only ✓ creates the feature.')}</p>`}`;
  const bind = (id: string, key: 'maxAngleDeg' | 'radius' | 'brush') => { const el = d.querySelector<HTMLInputElement>(id); if (el) el.onchange = () => { const x = Number(el.value.replace(',', '.')); if (isFinite(x)) { MW.state.opts[key] = x; MW.renderModeBar(); } }; };
  bind('#d-ang', 'maxAngleDeg');
  for (const [id, k] of [['#d-rg', 'gap'], ['#d-rw', 'width']] as const) { const el = d.querySelector<HTMLInputElement>(id); if (el) el.onchange = () => { const x = Number(el.value.replace(',', '.')); if (isFinite(x) && x >= 0) { MW.state.opts.ring[k] = k === 'width' ? Math.max(0.2, x) : x; if (MW.state.preview?.hit) MW.refitPreview(MW.state.preview.fit.type); else MW.renderAll(); } }; }
  d.querySelector<HTMLSelectElement>('#d-band')?.addEventListener('change', (e) => { MW.state.opts.ring.side = (e.target as HTMLSelectElement).value as 'auto' | 'out' | 'in'; if (MW.state.preview?.hit) MW.refitPreview(MW.state.preview.fit.type); else MW.renderAll(); });
  MW.bindMethodSeg(d, m.type);
  d.querySelector<HTMLSelectElement>('#d-aux')?.addEventListener('change', (e) => {
    const v = (e.target as HTMLSelectElement).value; MW.state.opts.aux = v === 'auto' || v === 'none' || v === 'ring' ? v : +v;
    if (MW.state.preview?.hit) MW.refitPreview(MW.state.preview.fit.type); else MW.renderAll();
  });
  d.querySelectorAll<HTMLButtonElement>('#d-bfrom [data-zsrc]').forEach((b) => (b.onclick = () => { MW.state.opts.ex.zoneSrc = b.dataset.zsrc === 'geom' ? 'geom' : 'points'; MW.extractLive(); }));
}

MW.creationHtml = function creationHtml(f: FeatureView): string {
  const lines = creationLines(f);
  if (!lines.length) return '';
  return `<h4>${tt('Created')}</h4>${MW.kv(lines.map((l) => [l.role === 'soll' ? tt('Nominal') : tt('Measured'), tt(l.method)] as [string, string]))}`;
}

MW.renderFeatureDialog = function renderFeatureDialog(d: HTMLElement, f: FeatureView) {
  const ico = f.type === 'Abstand' ? ICON['Abstand 3D'] : ICON[f.type];
  const dk = datumKind(f.type);
  if (f.type === 'Abstand' && f.measured) { const c = f.dim?.comp ?? '3D'; MW.status(tt('{0}: {1} {2} mm', f.name, c, MW.fmt(MW.distValue(f.measured, c), 3))); }
  if (f.type === 'Winkel' && f.measured) { const v = angleVariantOf(f.ang); MW.status(tt('{0}: {1} {2}°', f.name, tt(angleVariantLabel(v)), MW.fmt(angleOfVariant(f.measured.angle ?? 0, v), 3))); }
  const curve = ['Kreis', 'Langloch', 'Linie', 'Linienzug'].includes(f.type) || ['Kreis', 'Langloch', 'Linie', 'Linienzug'].includes(f.soll?.fit?.type ?? '');
  MW.dialogCurve = curve ? f.id : null;
  const rx = reexHTML(f);
  const xo = f.soll?.fit ? MW.measuredExtractOpts(f) : null;
  const curveFit = !!f.soll?.fit && ['Kreis', 'Langloch', 'Linie', 'Linienzug'].includes(f.soll.fit.type);
  const exField = (label: string, tip: string, inner: string) => `<label title="${esc(tip)}">${tt(label)}</label><span class="ex-field">${inner}</span>`;
  const planeOpts = MW.state.features.filter((g) => g.type === 'Ebene' || g.soll?.fit?.type === 'Ebene' || g.measured?.type === 'Ebene').map((g) => `<option value="${g.id}" ${g.id === xo?.planeId ? 'selected' : ''}>${esc(g.name)}</option>`).join('') || `<option value="0">${tt('No plane yet')}</option>`;
  const sollEx = f.soll?.fit && xo ? `<div class="note" data-soll="1"><b>${tt('nominal')}</b> · ${typeName(f.soll.fit.type)} · ${featureClassWord(f.soll.fit.type)} · ${f.soll.source === 'constructed' ? tt('Construction') : tt('From CAD')}${f.soll.faceId != null ? ` · ${tt('CAD face')} ${f.soll.faceId + 1}` : ''}${f.soll.faceIds && f.soll.faceIds.length > 1 ? ` · ${f.soll.faceIds.length} ${tt('faces')}` : ''}</div>
      <div class="ex-grid">
        ${exField('Max distance', 'Search distance from the trimmed nominal, and the same limit measured from the fitted geometry on later passes.', `<input id="ex-dist" value="${xo.maxDist}"><span class="ex-unit">mm</span>`)}
        ${exField('Max angle', 'Angle filter, on by default. Drops a point whose scan normal is more than this angle from the fitted surface normal. That removes fillet run-in, run-out and a neighbouring face.', `<label class="chk"><input type="checkbox" id="ex-ang-on" ${xo.angleOn ? 'checked' : ''}></label><input id="ex-ang" value="${xo.maxAngleDeg}" ${xo.angleOn ? '' : 'disabled'}><span class="ex-unit">°</span>`)}
        ${exField('Sigma filter', 'On by default. After the angle filter, drops a point whose residual is farther than this many standard deviations from the fitted geometry.', `<label class="chk"><input type="checkbox" id="ex-sig-on" ${xo.sigmaOn ? 'checked' : ''}></label><input id="ex-sig" value="${xo.sigma}" ${xo.sigmaOn ? '' : 'disabled'}><span class="ex-unit">σ</span>`)}
        ${curveFit ? exField('Band along curve', 'How far a point may sit from the nominal curve, measured in the support plane.', `<input id="ex-band" value="${xo.band}"><span class="ex-unit">mm</span>`) : ''}
        ${curveFit ? exField('Ring width', 'Width of the band along the nominal normal. Points in that band locate the support plane.', `<input id="ex-ring" value="${xo.ring}"><span class="ex-unit">mm</span>`) : ''}
        ${curveFit ? exField('Min points', 'Extract keeps the previous fit when fewer scan points than this are found.', `<input id="ex-min" value="${xo.minPoints}">`) : ''}
        ${exField('Margin', 'On a CAD plane, an inward offset of the trimmed contour. 0 keeps the outer and inner edges. Max distance is only the band normal to the face.', `<input id="ex-mar" value="${xo.margin}"><span class="ex-unit">mm</span>`)}
        ${curveFit ? exField('Opening', 'Hole is the inner side. Pin is the outer side. Stored on the nominal and used by the angle test.', `<select id="ex-orient"><option value="inner" ${xo.orient === 'inner' ? 'selected' : ''}>${tt('Hole (inner)')}</option><option value="outer" ${xo.orient === 'outer' ? 'selected' : ''}>${tt('Pin (outer)')}</option></select>`) : ''}
        ${curveFit ? exField('Support plane', 'Auto uses nearby points and keeps the nominal normal. Ring uses the ring width. Existing plane uses a plane feature.', `<select id="ex-plane">${['auto', 'ring', 'plane'].map((m) => `<option value="${m}" ${xo.planeMode === m ? 'selected' : ''}>${m === 'auto' ? tt('Auto (nearby points)') : m === 'ring' ? tt('Ring') : tt('Existing plane')}</option>`).join('')}</select>`) : ''}
      </div>
      ${curveFit ? `<div class="ex-grid" id="ex-plane-row" ${xo.planeMode === 'plane' ? '' : 'hidden'}><label>${tt('Plane')}</label><span class="ex-field"><select id="ex-plane-id">${planeOpts}</select></span></div>
        <p class="note">${tt('Extract finds the support plane first, then the feature points, and projects those points onto the plane.')}</p>
        <p class="note" id="ex-hint">${esc((MW.extractMiss ?? []).join(' · '))}</p>` : ''}
      ${(() => { const st = (f as { extractStats?: { searched: number; removedAngle: number; removedSigma: number; removedDist: number; kept: number; short?: boolean } }).extractStats; return st ? `<p class="note${st.short ? ' warn' : ''}">${tt('Search {0} points. Angle removed {1}, sigma removed {2}, distance removed {3}. Kept {4}.', st.searched, st.removedAngle, st.removedSigma, st.removedDist, st.kept)}${st.short ? ' ' + tt('Too few points for a stable fit. Loosen the angle, sigma or max distance and extract again.') : ''}</p>` : ''; })()}` : '';
  d.innerHTML = `<h3><span style="color:${MW.hex(f.color)}">${ico}</span> ${esc(f.name)}${f.refs?.length ? ' <span class="chain" title="' + tt('Depends on other features') + '">🔗</span>' : ''}</h3>
    <div class="row"><label>${tt('Name')}</label><input id="d-name" value="${esc(f.name)}"></div>
    ${MW.creationHtml(f)}
    ${f.type === 'Abstand' ? `<div class="fp-block"><div class="row"><label>${tt('Dimension plane')}</label>${MW.dimPlaneSelect(f.dim?.planeId ?? null)}</div>
      <div class="row"><label>${tt('Distance')}</label>${MW.dimCompButtons(f.dim?.comp ?? '3D', f.dim?.plane, f.dim?.planeId)}</div>
      <p class="note">${tt('The dimension plane is fixed on this feature. Change it here; orbiting does not move it. Drag the number to move the dimension, including past the witness lines. Witness lines follow and are not separate handles. The annotation box does not change the value.')}</p></div>` : ''}
    ${f.type === 'Winkel' ? `<div class="fp-block"><div class="row"><label>${tt('Dimension plane')}</label><select id="d-dim-plane" disabled title="${tt('The arc lies in the plane perpendicular to the intersection. Orbiting and dragging do not move the vertex or the plane.')}"><option>${tt('Perpendicular to the edge')}</option></select></div><div class="row">${MW.angleSeg(f.ang ?? {})}</div><p class="note">${tt('Only one angle check feature is ticked. Switching it here or in Control Properties switches the arc, the value and the label. Dragging the number changes only where it sits.')}</p></div>` : ''}
    <div class="fp-block"><h4>${tt('Display')}</h4>
    <div class="row"><label>${tt('Color')}</label><input type="color" id="d-color" value="${MW.hex(f.color)}"></div>
    <div class="row chk"><label><input type="checkbox" id="d-vis" ${MW.state.hidden.has(f.id) ? '' : 'checked'}> ${tt('Geometry visible')}</label><label><input type="checkbox" id="d-lab" ${MW.state.hiddenLabels.has(f.id) ? '' : 'checked'}> ${tt('Annotation visible')}</label>${f.indices?.length && f.type !== 'Abstand' ? `<label title="${tt('Show the points used in the fit, in the feature colour')}"><input type="checkbox" id="d-pts" ${MW.state.colorPts || MW.state.usedPts.has(f.id) ? 'checked' : ''}> ${tt('Used points')}</label>` : ''}${MW.auxDisplayIndices(f)?.length ? `<label title="${tt('Show the points of the auxiliary plane, in blue. An assigned plane shows that plane’s own points.')}"><input type="checkbox" id="d-auxpts" ${MW.state.colorAux || MW.state.usedAux.has(f.id) ? 'checked' : ''}> ${tt('Aux-plane points')}</label>` : ''}</div></div>
    ${dk ? `<div class="fp-block">${MW.dsec('datum', `<span class="dflag sm">${f.datum ?? '?'}</span> ${tt('Datum (ISO 5459)')}`, `<div class="row" id="dt-box"><select id="dt-letter">${DATUM_LETTERS.slice(0, 10).map((l) => { const o = MW.state.features.find((g) => g.datum === l && g.id !== f.id);
        return `<option value="${l}" ${(f.datum ?? MW.nextFreeLetter()) === l ? 'selected' : ''}>${l}${o ? ` (${esc(tt('swap with {0}', o.name))})` : ''}</option>`; }).join('')}</select>
        <button class="btn primary" id="dt-apply">${f.datum ? tt('Rename') : tt('Assign datum')}</button></div>
      ${f.datum ? `<div class="row"><button class="btn" id="dt-remove">${tt('Remove datum {0}', f.datum)}</button><span class="note">${tt('{0} control(s) use {1}', MW.dependents(f.id).length, f.datum)}</span></div>` : ''}
      <p class="note">${dk === 'plane' ? tt('Plane as datum: defines a direction (normal) and location.') : dk === 'axis' ? tt('Axis as datum (hole/shaft): defines axis direction and location.') : tt('Center point as datum.')}
        <button class="linkbtn" id="dt-training">🎓 ${tt('Training mode: datums')}</button></p>`, true)}</div>` : ''}
    ${sollEx || rx ? `<div class="fp-block"><h4>${tt('Extraction')}</h4>${sollEx}${rx}
      <div class="row"><button class="btn primary" id="d-from-soll" ${MW.state.data ? '' : 'disabled'} title="${tt('Search scan points around the nominal and fit the measured feature. Repeat it after changing these settings.')}">${tt('Extract')}</button></div>
      ${f.soll?.fit && !MW.state.data ? `<p class="note">${tt('Load a polygon scan and align it to the CAD model, then extract the measured feature.')}</p>` : ''}</div>` : ''}
    <div class="fp-block">${MW.dsec('sel', tt('Point selection'), `${f.refs && !f.cons ? `<div class="note">${tt('References')}: ${esc(MW.nameOf(f.refs[0]))} → ${esc(MW.nameOf(f.refs[1]))}</div>` : ''}${MW.conDefinitionHTML(f)}${MW.provenanceHTML(f)}${MW.selectionParamsHTML(f)}`, true)}
    ${rx ? '' : MW.dsec('flt', tt('Filters'), MW.filterParamsHTML(f), true)}
    ${f.type !== 'Abstand' && !f.cons ? MW.dsec('fit', tt('Fit'), MW.fitParamsHTML(f), true) : ''}
    ${TRIM_TYPES.includes(f.type) ? MW.dsec('adv', tt('Advanced'), `<div class="row">${MW.smoothCtl('fp-smooth', true)}</div>`, false) : ''}
    <div class="row"><button class="linkbtn" id="d-props" title="${tt('Geometric properties of the actual feature – points, RMS, form deviation, position, direction … (read-only info window)')}">${tt('Results')} ›</button></div></div>
    <div><button class="btn" id="d-center">⌖ ${tt('Center')}</button><button class="btn" id="d-addctrl">＋ ${tt('Control …')}</button><button class="btn" id="d-an">◐ ${tt('Analyze deviation')}</button><button class="btn" id="d-del">${tt('Delete feature')}</button></div>`;
  d.querySelector('#dt-apply')?.addEventListener('click', () => MW.setDatum(f, (MW.$('#dt-letter') as HTMLSelectElement).value));
  MW.bindSmooth(d, '#fp-smooth');
  d.querySelector('#dt-remove')?.addEventListener('click', () => MW.setDatum(f, null));
  d.querySelector('#dt-training')?.addEventListener('click', () => MW.startTraining());
  d.querySelector('#d-center')?.addEventListener('click', () => MW.centerOn(f.id));
  d.querySelector('#d-props')?.addEventListener('click', () => MW.showProperties(f));
  d.querySelector('#d-an')?.addEventListener('click', () => { if (!f.measured) { MW.toast(tt('Extract an actual from the nominal first.')); return; } MW.state.sel = [f.id]; MW.analyze('form'); });
  const saveEx = () => {
    const num = (id: string, fallback: number) => { const v = Number((d.querySelector<HTMLInputElement>(id)?.value || '').replace(',', '.')); return Number.isFinite(v) ? v : fallback; };
    const mode = d.querySelector<HTMLSelectElement>('#ex-plane')?.value;
    const planeId = Number(d.querySelector<HTMLSelectElement>('#ex-plane-id')?.value || 0);
    const orient = d.querySelector<HTMLSelectElement>('#ex-orient')?.value;
    const on = (id: string, fallback: boolean) => { const el = d.querySelector<HTMLInputElement>(id); return el ? el.checked : fallback; };
    (f as { extract?: Record<string, unknown> }).extract = {
      maxDist: Math.max(0.01, num('#ex-dist', 2)),
      angleOn: on('#ex-ang-on', true), maxAngleDeg: Math.max(1, Math.min(89, num('#ex-ang', 20))),
      sigmaOn: on('#ex-sig-on', true), sigma: Math.max(0.5, num('#ex-sig', 3)),
      margin: num('#ex-mar', 0),
      band: Math.max(0.01, num('#ex-band', 1.5)), ring: Math.max(0.01, num('#ex-ring', 2)), minPoints: Math.max(1, Math.round(num('#ex-min', 12))),
      planeMode: mode === 'ring' || mode === 'plane' ? mode : 'auto', planeId, orient: orient === 'outer' ? 'outer' : 'inner',
    };
    if (f.soll && (orient === 'inner' || orient === 'outer')) f.soll.orient = orient;
  };
  const queuePreview = () => { saveEx(); MW.pointsClosed = false; window.clearTimeout(MW.extractPreviewT); MW.extractPreviewT = window.setTimeout(() => { void MW.previewExtraction?.(f); }, 180); };
  for (const id of ['#ex-dist', '#ex-ang', '#ex-sig', '#ex-mar', '#ex-band', '#ex-ring', '#ex-min']) {
    d.querySelector(id)?.addEventListener('change', queuePreview);
    d.querySelector(id)?.addEventListener('input', queuePreview);
  }
  d.querySelector('#ex-ang-on')?.addEventListener('change', () => { const box = d.querySelector<HTMLInputElement>('#ex-ang'); if (box) box.disabled = !d.querySelector<HTMLInputElement>('#ex-ang-on')!.checked; queuePreview(); });
  d.querySelector('#ex-sig-on')?.addEventListener('change', () => { const box = d.querySelector<HTMLInputElement>('#ex-sig'); if (box) box.disabled = !d.querySelector<HTMLInputElement>('#ex-sig-on')!.checked; queuePreview(); });
  d.querySelector('#ex-orient')?.addEventListener('change', queuePreview);
  d.querySelector('#ex-plane')?.addEventListener('change', () => {
    const row = d.querySelector<HTMLElement>('#ex-plane-row');
    if (row) row.hidden = d.querySelector<HTMLSelectElement>('#ex-plane')?.value !== 'plane';
    queuePreview();
  });
  d.querySelector('#ex-plane-id')?.addEventListener('change', queuePreview);
  d.querySelector('#d-from-soll')?.addEventListener('click', () => {
    saveEx();
    if (f.soll?.fit) void MW.extractActualFromNominal(f);
    else d.querySelector<HTMLButtonElement>('#rx-run')?.click();
  });
  (MW.$('#d-name') as HTMLInputElement).onchange = (e) => {
    const next = safeName((e.target as HTMLInputElement).value, f.name);
    if (next !== f.name) MW.checkpoint(tt('Rename {0}', f.name));
    f.name = next; (e.target as HTMLInputElement).value = f.name; MW.renderAll();
  };
  if (f.type === 'Abstand') {
    d.querySelector<HTMLSelectElement>('#d-dim-plane')!.onchange = (e) => {
      const id = (e.target as HTMLSelectElement).value as PlaneId;
      const comp = f.dim?.comp ?? '3D';
      const allow = MW.dimComps(undefined, id);
      const next = allow.includes(comp) ? comp : '3D';
      const seated = placementAfterPlaneChange(f.dim ?? { comp: next }, id);
      f.dim = { ...(f.dim ?? { comp: next }), ...seated, comp: next, plane: planeNormal(MW.dimFrame(), id) };
      MW.syncDistanceControl(f, next);
      MW.renderAll(); MW.scheduleAutosave();
    };
    d.querySelectorAll<HTMLButtonElement>('[data-comp]').forEach((b) => (b.onclick = () => {
      const comp = b.dataset.comp as DimComp;
      if (b.hidden) return;
      MW.showDistanceComp(f, comp);
      MW.syncDistanceControl(f, comp);
      MW.renderAll(); MW.scheduleAutosave();
    }));
  }
  if (f.type === 'Winkel') {
    MW.bindAngleSeg(d, () => f.ang ?? {}, (p: { supplement?: boolean; variant?: 'acute' | 'supplement' | 'explement'; flip?: boolean }) => {
      f.ang = { ...f.ang, ...p };
      MW.syncAngleControl(f, angleVariantOf(f.ang));
      MW.scheduleAutosave();
    });
  }
  (MW.$('#d-color') as HTMLInputElement).oninput = (e) => { f.color = parseInt((e.target as HTMLInputElement).value.slice(1), 16); f.colorSet = true; MW.renderTree(); MW.renderScene(); MW.scheduleAutosave(); };
  (MW.$('#d-vis') as HTMLInputElement).onchange = (e) => { (e.target as HTMLInputElement).checked ? MW.state.hidden.delete(f.id) : MW.state.hidden.add(f.id); MW.renderTree(); MW.renderScene(); };
  const dpts = d.querySelector<HTMLInputElement>('#d-pts'); if (dpts) dpts.onchange = () => { MW.pointsClosed = false; if (dpts.checked) MW.state.usedPts.add(f.id); else { MW.state.usedPts.delete(f.id); MW.state.colorPts = false; } MW.renderRibbon(); MW.renderScene(); };
  const daux = d.querySelector<HTMLInputElement>('#d-auxpts'); if (daux) daux.onchange = () => { if (daux.checked) MW.state.usedAux.add(f.id); else { MW.state.usedAux.delete(f.id); MW.state.colorAux = false; } MW.renderRibbon(); MW.renderScene(); };
  (MW.$('#d-lab') as HTMLInputElement).onchange = (e) => { (e.target as HTMLInputElement).checked ? MW.state.hiddenLabels.delete(f.id) : MW.state.hiddenLabels.add(f.id); MW.renderTree(); MW.renderScene(); };
  (MW.$('#d-del') as HTMLButtonElement).onclick = () => { MW.state.selControl = null; MW.deleteSelected(); };
  (MW.$('#d-addctrl') as HTMLButtonElement).onclick = () => { MW.state.addFeat = f.id; MW.state.ctab = 'katalog'; MW.renderTable(); MW.togglePanel('table', true); };
  if (f.cons) MW.bindConDefinition(d, f); else MW.bindFitParams(d, f);
  bindReex(d, f); MW.bindDsec(d);
}


MW.nurbsParamsHTML = function nurbsParamsHTML(f: FeatureView) {
  const fp = (f.fp ??= MW.defaultFp()); const grow = !!f.hit && f.method === 'Klick'; const nb = f.measured!.nurbs!; const P = nb.params;
  return `<h4>⚙ ${tt('Freeform parameters')} <span class="note">(${tt('change ⇒ automatic refit')})</span></h4><div id="fp-box">
    <div class="row"><label>${tt('Geometry type')}</label><select id="d-retype">${MW.FIT_TYPES.map((t) => `<option value="${t}" ${t === f.type ? 'selected' : ''}>${typeName(t)}</option>`).join('')}</select></div>
    <div class="row"><label>${tt('Control points u')}</label><input id="nb-nu" value="${P.nu}" inputmode="numeric"></div>
    <div class="row"><label>${tt('Control points v')}</label><input id="nb-nv" value="${P.nv}" inputmode="numeric"></div>
    <div class="row"><label>${tt('Degree')}</label><select id="nb-deg">${[1, 2, 3, 4, 5].map((d) => `<option ${d === P.deg ? 'selected' : ''}>${d}</option>`).join('')}</select></div>
    <div class="row"><label>${tt('Smoothing λ')}</label><input id="nb-sm" value="${P.smooth}" inputmode="decimal"></div>
    ${grow ? `<div class="row"><label>${tt('Region growing: max. angle [°]')}</label><input id="fp-ang" value="${fp.maxAngleDeg}" inputmode="decimal"></div>` : `<p class="note">${f.method === 'Pinsel' ? tt('Points from brush selection.') : tt('Points from project file.')}</p>`}
    <div class="row chk"><label><input type="checkbox" id="nb-dev" ${MW.state.devMap ? 'checked' : ''}> ${tt('Deviation color map')}</label></div>
    <div class="row chk"><label><input type="checkbox" id="nb-net" ${MW.state.ctrlNet ? 'checked' : ''}> ${tt('Show control net')}</label></div>
    <p class="note">${tt('Process: boundary loop of the selection → {0} → parametrisation → least-squares fit with smoothing → parameter correction. More control points = more accurate but wavier; λ smooths.', nb.kind === 'vierseitig' ? tt('4 corners, 4 boundary curves') : tt('trimmed patch (1 boundary curve)'))}</p>
    <div class="row"><button class="btn" id="nb-igs">⇩ IGES (128)</button><button class="btn" id="nb-stp">⇩ STEP</button><button class="btn" id="nb-json">⇩ JSON</button></div>
    </div>`;
}

MW.bindNurbsParams = function bindNurbsParams(d: HTMLElement, f: FeatureView) {
  const fp = f.fp!; const P = f.measured!.nurbs!.params; const q = <T extends HTMLElement>(s: string) => d.querySelector<T>(s);
  const num = (id: string, set: (x: number) => void, ok: (x: number) => boolean) => { const el = q<HTMLInputElement>(id); if (el) el.onchange = () => { const x = Number(el.value.replace(',', '.')); if (isFinite(x) && ok(x)) { set(x); MW.refitFeature(f); } else MW.toast(tt('Invalid value')); }; };
  q<HTMLSelectElement>('#d-retype')?.addEventListener('change', (e) => MW.refitFeature(f, (e.target as HTMLSelectElement).value as GeomType));
  num('#nb-nu', (x) => (P.nu = Math.round(x)), (x) => x >= P.deg + 1 && x <= 40);
  num('#nb-nv', (x) => (P.nv = Math.round(x)), (x) => x >= P.deg + 1 && x <= 40);
  num('#nb-sm', (x) => (P.smooth = x), (x) => x >= 0 && x <= 100);
  num('#fp-ang', (x) => (fp.maxAngleDeg = x), (x) => x > 0 && x < 90);
  q<HTMLSelectElement>('#nb-deg')?.addEventListener('change', (e) => { P.deg = +(e.target as HTMLSelectElement).value; P.nu = Math.max(P.nu, P.deg + 1); P.nv = Math.max(P.nv, P.deg + 1); MW.refitFeature(f); });
  q<HTMLInputElement>('#nb-dev')?.addEventListener('change', (e) => { MW.state.devMap = (e.target as HTMLInputElement).checked; MW.renderAll(); });
  q<HTMLInputElement>('#nb-net')?.addEventListener('change', (e) => { MW.state.ctrlNet = (e.target as HTMLInputElement).checked; MW.renderAll(); });
  const fit = () => ({ ...(f.measured!.nurbs! as any), dev: new Float32Array(0), uv: new Float32Array(0), rms: f.measured!.rms, form: f.measured!.form, maxPos: f.measured!.maxPos, maxNeg: f.measured!.maxNeg, n: f.pointCount });
  const nm = f.name.replace(/[^\w-]+/g, '_');
  q('#nb-igs')?.addEventListener('click', () => MW.download(nm + '.igs', toIGES(fit(), nm), 'model/iges'));
  q('#nb-stp')?.addEventListener('click', () => MW.download(nm + '.stp', toSTEP(fit(), nm), 'model/step'));
  q('#nb-json')?.addEventListener('click', () => MW.download(nm + '.json', JSON.stringify(toJSON(fit()), null, 1), 'application/json'));
}

MW.bindDsec = function bindDsec(d: HTMLElement) { d.querySelectorAll<HTMLDetailsElement>('details.dsec').forEach((x) => x.addEventListener('toggle', () => { MW.dsecOpen[x.dataset.dsec!] = x.open; try { localStorage.setItem('mw3d-dsec', JSON.stringify(MW.dsecOpen)); } catch { /* private mode */ } })); }

/** Point selection part of the feature dialog: how the points were found (region growing, aux plane, brush, file) */
MW.selectionParamsHTML = function selectionParamsHTML(f: FeatureView) {
  if (!f.measured) return f.soll?.fit ? `<p class="note">${tt('Nominal from CAD ({0}). No scan points yet.', typeName(f.soll.fit.type))}</p>` : '';
  if (f.measured?.nurbs || f.derived || f.cons || f.type === 'Abstand') return '';
  const fp = (f.fp ??= MW.defaultFp()); const grow = !!f.hit && f.method === 'Klick';
  const planes = MW.state.features.filter((g) => g.type === 'Ebene' && g.id !== f.id);
  return `<div id="fp-sel">
    ${grow ? `<div class="row"><label>${tt('Region growing: max. angle [°]')}</label><input id="fp-ang" value="${fp.maxAngleDeg}" inputmode="decimal"></div>` : `<p class="note">${f.method === 'Pinsel' ? tt('Points from brush selection – no region growing.') : tt('Points from project file – no region growing.')}</p>`}
    ${(f.type === 'Kreis' || f.type === 'Langloch' || f.type === 'Linie' || f.type === 'Linienzug') ? `<div class="row"><label>${tt('Auxiliary plane')}</label><select id="fp-aux"><option value="auto" ${fp.aux === 'auto' ? 'selected' : ''}>${tt('Automatic')}</option><option value="ring" ${fp.aux === 'ring' ? 'selected' : ''}>${tt('Local ring')}</option>
      ${planes.map((g) => `<option value="${g.id}" ${fp.aux === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}<option value="none" ${fp.aux === 'none' ? 'selected' : ''}>${tt('None (3D fit)')}</option></select></div>
      ${fp.aux === 'ring' ? `<div class="row"><label>${tt('Ring gap / width [mm]')}</label><input id="fp-rg" data-num="abs" value="${fp.ring?.gap ?? MW.state.opts.ring.gap}" inputmode="decimal" style="width:4em"><input id="fp-rw" data-num="abs" value="${fp.ring?.width ?? MW.state.opts.ring.width}" inputmode="decimal" style="width:4em"></div>` : ''}` : ''}
  </div>`;
}

/** Filters – shown ONCE: in the Extraction section when it exists (re-extraction parameters), else here */
MW.filterParamsHTML = function filterParamsHTML(f: FeatureView) {
  if (!f.measured || f.measured?.nurbs || f.derived || f.cons || f.type === 'Abstand' || reexHTML(f)) return '';
  const fp = (f.fp ??= MW.defaultFp()); const m = f.measured!;
  return `<div id="fp-flt">
    <div class="row" title="${tt('Outlier removal: points whose deviation from the fitted geometry is larger than n × the RMS (standard deviation) are removed – the points with the largest deviation. Unchecked = keep all points.')}"><label><input type="checkbox" id="fp-rob" ${fp.k ? 'checked' : ''}> ${tt('Exclude outliers beyond [n × RMS]')}</label><input id="fp-k" data-num="abs" value="${fp.k || 3}" inputmode="decimal" ${fp.k ? '' : 'disabled'}></div>
    ${f.type === 'Ebene' || (f.aux && fp.aux === 'auto' && f.hit) ? `<div class="row chk"><label title="${tt('Region growing only finds the outer contour; all points inside it within the band are used (bumps, spatter, burrs, craters). Real openings and walls stay out.')}"><input type="checkbox" id="fp-fill" ${fp.fill?.on ? 'checked' : ''}> ${tt('Capture all points inside outer boundary')}</label></div>
    ${fp.fill?.on ? `<div class="row"><label title="${tt('Search distance ± [mm]: thickness of the search region normal to the plane (same parameter as in Re-extraction)')}">${tt('Search distance ± [mm]')}</label><input id="fp-fband" data-num="abs" value="${fp.fill.band || ''}" placeholder="${tt('auto (3 × RMS)')}" inputmode="decimal"></div><div class="row chk"><label title="${MW.raisedTip()}"><input type="checkbox" id="fp-fraised" ${fp.fill.exRaised ? 'checked' : ''}> ${tt('Exclude raised features')}</label>${MW.raisedHelp()}</div>` : ''}` : ''}
    <div class="row chk"><label><input type="checkbox" id="fp-nf" ${fp.nf.on ? 'checked' : ''}> ${tt('Normal direction filter')}</label></div>
    ${fp.nf.on ? `<div class="row"><label>${tt('max. normal deviation [°]')}</label><input id="fp-nfa" value="${fp.nf.angleDeg}" inputmode="decimal"></div>
      <div class="row"><label>${tt('discard at most [%]')}</label><input id="fp-nfp" value="${fp.nf.maxPct}" inputmode="decimal"></div>` : ''}
    <p class="note">${tt('Normal filter: points whose measured surface normal deviates from the fitted element by more than the angle (edges, chamfers, adjacent faces) are discarded – worst first, at most the percentage.')}${m.nfRemoved ? ` <b>${tt('Currently {0} points discarded.', m.nfRemoved)}</b>` : ''}</p>
  </div>`;
}

/** Fit – the LAST step: geometry type and fit criterion; form deviation under every criterion */
MW.fitParamsHTML = function fitParamsHTML(f: FeatureView) {
  if (!f.measured) return `<p class="note">${tt('No measured geometry yet. The nominal comes from the CAD model. Extract the measured feature when a scan in the same coordinate system is loaded.')}</p>`;
  if (f.measured?.nurbs) return MW.nurbsParamsHTML(f);
  if (f.derived) return `<div class="note">🔗 ${tt('Derived geometry has no own points: it is recomputed from the parent feature. Change extraction/filters/fit type on the parent – the change propagates here automatically.')}</div>`;
  const fp = (f.fp ??= MW.defaultFp()); const m = f.measured!; const crit = fp.crit ?? 'lsq';
  const fb = m.formBy; const ok = (c: FitCrit) => critSupported(f.type, c);
  // The Filters section is omitted once re-extraction exists (those controls live there once). The normal-direction
  // filter is not one of them – training and refit still tick #fp-nf under Fit.
  const nf = MW.filterParamsHTML(f) ? '' : `<div class="row chk"><label><input type="checkbox" id="fp-nf" ${fp.nf.on ? 'checked' : ''}> ${tt('Normal direction filter')}</label></div>
    ${fp.nf.on ? `<div class="row"><label>${tt('max. normal deviation [°]')}</label><input id="fp-nfa" value="${fp.nf.angleDeg}" inputmode="decimal"></div>
      <div class="row"><label>${tt('discard at most [%]')}</label><input id="fp-nfp" value="${fp.nf.maxPct}" inputmode="decimal"></div>` : ''}
    <p class="note">${tt('Normal filter: points whose measured surface normal deviates from the fitted element by more than the angle (edges, chamfers, adjacent faces) are discarded – worst first, at most the percentage.')}${m.nfRemoved ? ` <b>${tt('Currently {0} points discarded.', m.nfRemoved)}</b>` : ''}</p>`;
  return `<div id="fp-box">
    <div class="row"><label>${tt('Geometry type')}</label><select id="d-retype">${MW.FIT_TYPES.map((t) => `<option value="${t}" ${t === f.type ? 'selected' : ''}>${typeName(t)}</option>`).join('')}</select></div>
    <div class="row" title="${tt('Fit criterion (ISO 5459): Gauss = least squares; Minimum zone = smallest separation of two boundaries (Chebyshev); Tangential circumscribed = smallest element containing all points (shaft); Tangential inscribed = largest element inside all points (hole). Plane: outer / inner tangent plane.')}"><label>${tt('Fit criterion')}</label><select id="fp-crit">${FIT_CRITS.map((c) => `<option value="${c}" ${c === crit ? 'selected' : ''} ${ok(c) ? '' : 'disabled'}>${tt(MW.CRIT_NAME[c])}</option>`).join('')}</select><button type="button" class="help-q" data-doc-sec="fitcrit" title="${tt('Fit criteria – documentation')}">?</button></div>
    ${fb ? `<div class="crit-tab" title="${tt('Form deviation of the same points evaluated with every fit criterion (roundness per fit). The selected criterion is bold.')}"><div class="note">${MW.formName(f.type)} ${tt('per fit')} [mm]</div>${FIT_CRITS.filter((c) => fb[c] != null).map((c) => `<span class="${c === crit ? 'on' : ''}">${tt(MW.CRIT_SHORT[c])} <b>${MW.fmt(fb[c]!, 4)}</b></span>`).join('')}</div>` : `<p class="note">${tt('Form per fit criterion is computed on the next refit.')}</p>`}
    ${nf}
  </div>`;
}

MW.bindFitParams = function bindFitParams(d: HTMLElement, f: FeatureView) {
  if (!f.measured) return;
  if (f.measured?.nurbs) { MW.bindNurbsParams(d, f); return; }
  const fp = f.fp!; const q = <T extends HTMLElement>(s: string) => d.querySelector<T>(s);
  const num = (id: string, set: (x: number) => void, min = 0) => { const el = q<HTMLInputElement>(id); if (el) el.onchange = () => { const x = Number(el.value.replace(',', '.')); if (isFinite(x) && x >= min) { set(x); MW.refitFeature(f); } else el.value = ''; }; };
  q<HTMLSelectElement>('#d-retype')?.addEventListener('change', (e) => MW.refitFeature(f, (e.target as HTMLSelectElement).value as GeomType));
  q<HTMLInputElement>('#fp-rob')?.addEventListener('change', (e) => { fp.k = (e.target as HTMLInputElement).checked ? Math.max(1, Number(q<HTMLInputElement>('#fp-k')?.value.replace(',', '.')) || 3) : 0; MW.refitFeature(f); });
  q<HTMLSelectElement>('#fp-crit')?.addEventListener('change', (e) => { fp.crit = (e.target as HTMLSelectElement).value as FitCrit; MW.refitFeature(f); });
  num('#fp-k', (x) => (fp.k = Math.max(1, x)));
  num('#fp-ang', (x) => (fp.maxAngleDeg = x));
  q<HTMLInputElement>('#fp-fill')?.addEventListener('change', (e) => { const on = (e.target as HTMLInputElement).checked; fp.fill = { on, band: fp.fill?.band ?? MW.state.opts.fill.band ?? 0, exRaised: fp.fill?.exRaised }; if (on && f.type === 'Ebene') { fp.k = 0; fp.nf.on = false; } MW.refitFeature(f); });
  num('#fp-fband', (x) => { if (fp.fill) fp.fill.band = Math.max(0, x); });
  q<HTMLInputElement>('#fp-fraised')?.addEventListener('change', (e) => { if (fp.fill) { fp.fill.exRaised = (e.target as HTMLInputElement).checked; MW.refitFeature(f); } });
  q<HTMLInputElement>('#fp-nf')?.addEventListener('change', (e) => { fp.nf.on = (e.target as HTMLInputElement).checked; MW.refitFeature(f); });
  num('#fp-rg', (x) => ((fp.ring ??= { ...MW.state.opts.ring }).gap = x)); num('#fp-rw', (x) => ((fp.ring ??= { ...MW.state.opts.ring }).width = Math.max(0.2, x)));
  num('#fp-nfa', (x) => (fp.nf.angleDeg = Math.min(89, x))); num('#fp-nfp', (x) => (fp.nf.maxPct = Math.min(90, x)));
  q<HTMLSelectElement>('#fp-aux')?.addEventListener('change', (e) => { const v = (e.target as HTMLSelectElement).value; fp.aux = v === 'auto' || v === 'none' || v === 'ring' ? v : +v; MW.refitFeature(f); });
}

MW.renderTable = function renderTable() {
  const fm = MW.featMap();
  document.querySelectorAll<HTMLButtonElement>('button[data-ctab]').forEach((b) => (b.classList.toggle('on', b.dataset.ctab === MW.state.ctab), (b.onclick = () => { MW.state.ctab = b.dataset.ctab as any; MW.renderTable(); })));
  MW.$('#table-pane').dataset.ctab = MW.state.ctab;
  // ---------- Control Properties: catalog (ISO 1101 checklist) of the feature selected in the tree / 3D view; empty otherwise
  const cat = MW.$('#catalog'); cat.innerHTML = '';
  const picked = MW.state.features.filter((g) => MW.state.sel.includes(g.id));
  const peers = picked.length > 1 && picked.every((g) => g.type === picked[0].type) ? picked : picked.slice(0, 1);
  const f = peers[0];
  const peersOf = (kind: string) => peers.map((g) => MW.state.controls.find((k) => k.kind === kind && k.featureIds[0] === g.id)).filter((c): c is NonNullable<typeof c> => !!c);
  if (f) MW.state.addFeat = f.id;
  const head = document.createElement('div'); head.className = 'cat-head';
  head.innerHTML = f ? `<b>${esc(peers.map((g) => g.name).join(', '))}</b> <span class="note">${peers.length > 1 ? tt('Applies to every selected feature of this type') : tt('Tick = control (shown in the annotation)')}</span>` : '';
  cat.appendChild(head);
  if (!f) { cat.insertAdjacentHTML('beforeend', `<div class="dlg-empty">${tt('Select a feature in the tree or 3D view to edit its controls')}</div>`); }
  else for (const g of controlCatalog(f.type)) {
    const gd = document.createElement('div'); gd.className = 'cat-group'; gd.innerHTML = `<div class="cat-gt">${g.group}</div>`;
    for (const it of g.items) {
      const c = MW.state.controls.find((k) => k.kind === it.kind && k.featureIds[0] === f.id);
      const row = document.createElement('div'); row.className = 'cat-item' + (c ? ' on' : ''); row.dataset.kind = it.kind;
      const r = c ? evaluate(c, fm, MW.ctx) : null;
      const ist = r ? r.measured : isDatumControl(it.kind) ? null : evaluate({ id: 0, kind: it.kind, featureIds: [f.id], nominal: null, tolUp: 0, tolLo: 0 }, fm, MW.ctx).measured;
      const needD = isDatumControl(it.kind) && !c && !MW.datumFeatures().some((d) => d.id !== f.id);
      row.innerHTML = `<label><input type="checkbox" ${c ? 'checked' : ''} ${needD ? 'disabled' : ''}><span class="sym">${it.symbol}</span><span class="cl" title="${it.note ?? ''}">${esc(it.label)}</span></label>
        <span class="ist">${needD ? `<small>${tt('Assign datum')}</small>` : MW.fmt(ist)}</span>`;
      row.querySelector('input')!.onchange = (e) => { const on = (e.target as HTMLInputElement).checked; for (const g of peers) MW.toggleControl(it.kind, g.id, on); };
      if (c && r && isDatumControl(c.kind)) {
        const ed = document.createElement('span'); ed.className = 'cat-ed datum-ed';
        const lab = (t: string, el: HTMLElement) => { const s = document.createElement('span'); s.className = 'ce'; s.innerHTML = `<small>${t}</small>`; s.appendChild(el); ed.appendChild(s); };
        lab(c.kind === 'Position' || c.kind === 'Koaxialität' || c.kind === 'Konzentrizität' ? 'Tol Ø' : 'Tol', MW.numInput(c.tolUp, (x) => { c.tolUp = Math.abs(x ?? 0); if (MW.tolKindOf(c, f)) c.tolSrc = 'manual'; }, 'abs'));
        if (MW.prefs.tolTables && MW.tolKindOf(c, f)) ed.appendChild(MW.tolSrcEl(c));
        lab(tt('Datums'), MW.datumSlots(c, f, () => MW.renderAll()));
        MW.tedInputs(c, f, lab);
        if (MW.diaInfo(c, f).applies) lab(tt('Zone'), MW.diaButton(c, f, () => MW.renderAll()));
        if (MW.modApplies(c, f)) lab(tt('Material'), MW.modButton(c, () => MW.renderAll()));
        if (c.kind === 'Position' && isPattern(f)) lab(tt('Pattern'), MW.czButton(c, () => MW.renderAll()));
        ed.insertAdjacentHTML('beforeend', `<span class="frame">${it.symbol} ${c.kind === 'Position' && datumKind(f.type) !== 'plane' ? (f.type === 'Kugel' || f.type === 'Punkt' || f.type === 'Torus' ? 'SØ' : 'Ø') : MW.diaInfo(c, f).on ? 'Ø' : ''}${MW.fmt(c.tolUp, 3)}${MW.frameMods(c, f)}${c.datumIds?.length ? ' | ' + datumText(c, fm) : ''}</span>
          <span class="dev ${r.status}">${r.measured == null ? '' : MW.fmt(r.measured)}${MW.bonusText(c, r)}</span>${r.flag === NOMINAL_UNCONFIRMED ? MW.stHtml(r) : `<span class="st ${r.flag === NOMINAL_MISSING ? 'missing' : r.status === '—' ? 'none' : r.status}">${r.flag ? '⚠' : r.status}</span>${r.flag ? `<span class="flag${r.flag === NOMINAL_MISSING ? ' missing' : ''}">⚠ ${tt(r.flag)}</span>` : ''}`}`);
        if (r.detail) ed.title = r.detail;
        const mh = MW.membersHtml(c, r); if (mh) ed.insertAdjacentHTML('beforeend', mh);
        row.appendChild(ed);
      } else if (c && r) {
        const ed = document.createElement('span'); ed.className = 'cat-ed';
        const lab = (t: string, el: HTMLElement) => { const s = document.createElement('span'); s.className = 'ce'; s.innerHTML = `<small>${t}</small>`; s.appendChild(el); ed.appendChild(s); };
        if (isZoneControl(c.kind)) lab(tt('Tol (0..t)'), MW.numInput(c.tolUp, (x) => { c.tolUp = Math.abs(x ?? 0); c.tolSrc = 'manual'; }, 'abs'));
        else {
          lab(tt('Nominal'), MW.nominalEditor(c, f));
          if (MW.prefs.tolTables && MW.fitApplies(c)) lab(tt('Fit'), MW.fitInput(c));
          lab(tt('Tol−'), MW.numInput(c.tolLo, (x, raw) => { for (const cc of peersOf(it.kind)) { cc.tolLo = MW.tolLoOf(x, raw); cc.tolSrc = 'manual'; } }, 'neg'));
          lab(tt('Tol+'), MW.numInput(c.tolUp, (x) => { for (const cc of peersOf(it.kind)) { cc.tolUp = x ?? 0; cc.tolSrc = 'manual'; } }, 'signed'));
        }
        if (MW.prefs.tolTables) ed.appendChild(MW.tolSrcEl(c));
        ed.insertAdjacentHTML('beforeend', `<span class="dev ${r.status}">${r.deviation == null || isZoneControl(c.kind) ? '' : MW.sgn(r.deviation)}</span><span class="st ${r.status === '—' ? 'none' : r.status}">${statusText(r.status)}</span>`);
        row.appendChild(ed);
      }
      gd.appendChild(row);
    }
    cat.appendChild(gd);
  }
  if (f && !MW.datumFeatures().some((d) => d.id !== f.id) && f.type !== 'Abstand') cat.insertAdjacentHTML('beforeend',
    `<p class="note" style="padding:2px 8px 8px">${tt('Tolerances with datum (∥ ⟂ ∠ ⌖ ◎ ⌯ ↗) become available as soon as another feature has a datum (A, B, C …) – Dialog › Datum.')}</p>`);

  // ---------- Liste aller Prüfmerkmale
  MW.$('#ctab-n').textContent = String(MW.state.controls.length);
  const tb = MW.$('#ctrl-table tbody'); tb.innerHTML = '';
  let io = 0, nio = 0;
  const flt = MW.$<HTMLInputElement>('#cl-filter'); if (flt) { flt.checked = MW.state.ctrlFilter; flt.onchange = () => { MW.state.ctrlFilter = flt.checked; MW.renderTable(); }; }
  const shown = MW.state.ctrlFilter ? MW.state.controls.filter((c) => c.featureIds.some((id) => MW.state.sel.includes(id))) : MW.state.controls;
  for (const c of MW.state.controls) { const r = evaluate(c, fm, MW.ctx); if (r.status === 'IO') io++; if (r.status === 'NIO') nio++; }
  if (!shown.length) tb.innerHTML = `<tr><td colspan="9" class="note">${MW.state.controls.length ? tt('No controls for the features selected in the tree.') : tt('No controls yet. Tick controls in Control Properties.')}</td></tr>`;
  for (const c of shown) {
    const r = evaluate(c, fm, MW.ctx);
    const fc = fm.get(c.featureIds[0]);
    const tr = document.createElement('tr');
    if (MW.state.selControl === c.id) tr.className = 'sel';
    const td = (html: string | HTMLElement, cls = '') => { const e = document.createElement('td'); e.className = cls; if (typeof html === 'string') e.innerHTML = html; else e.appendChild(html); tr.appendChild(e); return e; };
    td(fc?.name ?? '?');
    td(`<span class="sym">${MW.CTRL_SYMBOL(c, fc)}</span> ${controlLabel(c, fc)}${c.datumIds?.length ? ` <span class="frame">${datumText(c, fm)}</span>` : ''}${r.flag && r.flag !== NOMINAL_UNCONFIRMED ? ` <span class="flag${r.flag === NOMINAL_MISSING ? ' missing' : ''}">⚠ ${tt(r.flag)}</span>` : ''}`);
    const zone = isZoneControl(c.kind);
    td(zone ? '<span class="note">—</span>' : MW.nominalEditor(c, fc as FeatureView | undefined), 'num');
    td(MW.fmt(r.measured), 'num');
    td(zone ? '' : MW.fmt(r.deviation), `num dev ${r.status}`);
    td(zone ? '<span class="note" title="' + tt('Form/orientation tolerance zone 0..t') + '">0</span>' : MW.numInput(c.tolLo, (x, raw) => { for (const cc of peerControls(c)) { cc.tolLo = MW.tolLoOf(x, raw); cc.tolSrc = 'manual'; } }, 'neg'), 'num');
    const tu = td(MW.numInput(c.tolUp, (x) => { for (const cc of peerControls(c)) { cc.tolUp = zone ? Math.abs(x ?? 0) : (x ?? 0); cc.tolSrc = 'manual'; } }, zone ? 'abs' : 'signed'), 'num'); if (c.tolSrc) tu.title = c.tolSrc === 'manual' ? tt('manual') : c.tolSrc;
    td(r.flag === NOMINAL_MISSING ? `<span class="st missing" title="${tt('Enter the theoretically exact dimensions (TED) from the drawing in the control catalog')}">${tt('Nominal missing')}</span>` : MW.stHtml(r));
    const x = document.createElement('button'); x.className = 'x'; x.textContent = '✕'; x.title = tt('Delete');
    x.onclick = (e) => { e.stopPropagation(); MW.state.controls = MW.state.controls.filter((k) => k.id !== c.id); MW.renderAll(); };
    const ak = MW.ctrlAnalysisKind(c), an = document.createElement('button'); an.className = 'x an-row'; an.textContent = '◐'; an.disabled = !ak;
    an.title = ak === 'axis' ? tt('Analyze this control (axis view)') : ak === 'form' ? tt('Analyze this control (colour map)') : tt('No analysis view for dimensions');
    an.onclick = (e) => { e.stopPropagation(); void MW.analyzeControl(c.id); };
    const cell = td(an); cell.appendChild(x);
    tr.oncontextmenu = (e) => { e.preventDefault(); MW.showMenu(e.clientX, e.clientY, [[`◐ ${tt('Analyze')}`, ak ? () => void MW.analyzeControl(c.id) : null], [`⌖ ${tt('Center')}`, () => MW.centerOn(c.featureIds[0])], null, [`✕ ${tt('Delete')}`, () => { MW.state.controls = MW.state.controls.filter((k) => k.id !== c.id); MW.renderAll(); }]]); };
    tr.onclick = (e) => { if ((e.target as HTMLElement).tagName === 'INPUT') return; MW.state.sel = [...c.featureIds]; MW.state.selControl = c.id; MW.state.addFeat = c.featureIds[0]; MW.renderTree(); MW.renderDialog(); MW.renderScene(); MW.renderTable(); };
    tb.appendChild(tr);
  }
  MW.renderAnPicker(); const as0 = document.getElementById('datum-assoc') as HTMLSelectElement | null; if (as0) as0.value = MW.state.opts.datumAssoc ?? 'iso'; const fc0 = document.getElementById('datum-filter') as HTMLInputElement | null; if (fc0) { fc0.checked = MW.state.opts.datumFilter !== false; fc0.disabled = MW.state.opts.datumAssoc === 'lsq'; }
  MW.$('#mb-sum').textContent = MW.state.controls.length ? `${io}/${nio}` : '';
  MW.$('#summary').innerHTML = MW.state.controls.length ? `${MW.state.controls.length} · <span style="color:var(--io)">${io} OK</span> · <span style="color:var(--nio)">${nio} NOK</span>` : '';
}


/** 3D-Label: Kopf = Merkmalsname, Körper = gewählte Prüfmerkmale (Ist/Soll/Abw., IO/NIO-Farbe). */
MW.labelHTML = function labelHTML(f: FeatureView, fm: Map<number, Feature>): string {
  const cs = MW.state.controls.filter((c) => c.featureIds[0] === f.id);
  const rows = cs.map((c) => {
    const r = evaluate(c, fm, MW.ctx), z = isZoneControl(c.kind);
    return `<tr class="${r.status === '—' ? '' : r.status}"><td>${MW.CTRL_SYMBOL(c, f)} ${esc(controlLabel(c, f))}${c.datumIds?.length ? ` |${esc(datumText(c, fm))}|` : ''}${r.flag ? ' ⚠' : ''}</td><td>${MW.fmt(r.measured, 3)}</td>`
      + `<td>${z ? '≤ ' + MW.fmt(c.tolUp + (c.mod ? (r.members?.[r.worst ?? 0]?.bonus ?? r.bonus ?? 0) : 0), 3) : c.nominal == null ? '—' : MW.fmt(c.nominal, 3)}</td><td>${z || r.deviation == null ? '' : MW.sgn(r.deviation, 3)}</td></tr>`
      + (MW.tolSum(c, r) ? `<tr class="lb"><td colspan="4">${MOD_SYM[c.mod!]} ${MW.tolSum(c, r)}${r.members?.[r.worst ?? 0]?.bx?.beyond ? ' ⚠' : ''}</td></tr>` : '');
  }).join('');
  const m = MW.shownFit(f), extra: string[] = [];
  const nPts = MW.state.annot.pts ? annotationPointCount(f) : null;
  if (m && nPts != null) extra.push(`${nPts} ${tt('pts')}`);
  if (m && MW.state.annot.std) extra.push(`σ ${MW.fmt(m.nurbs?.std ?? m.rms, 4)}`);
  if (!f.measured && f.soll) extra.push(tt('nominal'));
  let value = '';
  let rowsShown = rows;
  if (m && f.type === 'Abstand') {
    const comp = selectedDistanceComp(cs.map((c) => c.kind), f.dim?.comp ?? '3D');
    const act = MW.distValue(m, comp);
    const nom = f.soll?.fit ? MW.distValue(f.soll.fit, comp) : null;
    value = `<tr><td>↔ ${tt('Distance')} ${comp}</td><td>${MW.fmt(act, 3)}</td><td>${nom == null ? '—' : MW.fmt(nom, 3)}</td><td>${nom == null ? '' : MW.sgn(act - nom, 3)}</td></tr>`;
    rowsShown = cs.filter((c) => !distanceCompOf(c.kind)).map((c) => {
      const r = evaluate(c, fm, MW.ctx), z = isZoneControl(c.kind);
      return `<tr class="${r.status === '—' ? '' : r.status}"><td>${MW.CTRL_SYMBOL(c, f)} ${esc(controlLabel(c, f))}${c.datumIds?.length ? ` |${esc(datumText(c, fm))}|` : ''}${r.flag ? ' ⚠' : ''}</td><td>${MW.fmt(r.measured, 3)}</td>`
        + `<td>${z ? '≤ ' + MW.fmt(c.tolUp + (c.mod ? (r.members?.[r.worst ?? 0]?.bonus ?? r.bonus ?? 0) : 0), 3) : c.nominal == null ? '—' : MW.fmt(c.nominal, 3)}</td><td>${z || r.deviation == null ? '' : MW.sgn(r.deviation, 3)}</td></tr>`;
    }).join('');
  } else if (m && f.type === 'Winkel') {
    const variant = selectedAngleVariant(cs.map((c) => c.kind), angleVariantOf(f.ang));
    const act = angleOfVariant(m.angle ?? 0, variant);
    const nomRaw = f.soll?.fit?.angle, nom = nomRaw == null ? null : angleOfVariant(nomRaw, variant);
    value = `<tr><td>∠ ${tt(angleVariantLabel(variant))}</td><td>${MW.fmt(act, 3)}°</td><td>${nom == null ? '—' : MW.fmt(nom, 3) + '°'}</td><td>${nom == null ? '' : MW.sgn(act - nom, 3)}</td></tr>`;
    rowsShown = cs.filter((c) => !angleVariantOfControl(c.kind)).map((c) => {
      const r = evaluate(c, fm, MW.ctx), z = isZoneControl(c.kind);
      return `<tr class="${r.status === '—' ? '' : r.status}"><td>${MW.CTRL_SYMBOL(c, f)} ${esc(controlLabel(c, f))}${c.datumIds?.length ? ` |${esc(datumText(c, fm))}|` : ''}${r.flag ? ' ⚠' : ''}</td><td>${MW.fmt(r.measured, 3)}</td>`
        + `<td>${z ? '≤ ' + MW.fmt(c.tolUp + (c.mod ? (r.members?.[r.worst ?? 0]?.bonus ?? r.bonus ?? 0) : 0), 3) : c.nominal == null ? '—' : MW.fmt(c.nominal, 3)}</td><td>${z || r.deviation == null ? '' : MW.sgn(r.deviation, 3)}</td></tr>`;
    }).join('');
  }
  const table = (value || rowsShown) ? `<table><tr class="lt"><th></th><th>${tt('Act.')}</th><th>${tt('Nom./Tol')}</th><th>${tt('Dev.')}</th></tr>${value}${rowsShown}</table>` : '';
  return `<div class="lh"><i></i>${esc(f.name)}${f.datum ? `<span class="dflag">${esc(f.datum)}</span>` : ''}</div>${extra.length ? `<div class="lx">${extra.join(' · ')}</div>` : ''}` + table;
}


/** Farbskala symmetrisch: ±max(3σ, |max|) begrenzt auf 3σ, mind. 1 µm. */
MW.devRange = function devRange(dev: Float32Array) { let s = 0; for (const d of dev) s += d * d; return Math.max(1e-3, 3 * Math.sqrt(s / Math.max(1, dev.length))); }

MW.renderDevLegend = function renderDevLegend(dev: Float32Array | null) {
  let el = document.getElementById('dev-legend');
  if (!dev) { el?.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'dev-legend'; MW.viewer.el.appendChild(el); }
  const r = MW.devRange(dev);
  el.innerHTML = `<b>${tt('Deviation [mm]')}</b><div class="bar"></div><div class="ticks"><span>${MW.sgn(-r, 3)}</span><span>0</span><span>${MW.sgn(r, 3)}</span></div>`;
}

/** Lasso in the 3D view (zone trim): click corners, double-click/Enter = finish, Esc = cancel. Returns NDC polygon + view matrix. */
MW.lassoPick = function lassoPick(): Promise<{ m: number[]; poly: [number, number][] } | null> {
  return new Promise((res) => {
    const host = MW.viewer.el, R = host.getBoundingClientRect(), NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg'); svg.id = 'lasso'; svg.setAttribute('width', String(R.width)); svg.setAttribute('height', String(R.height));
    svg.style.cssText = 'position:absolute;left:0;top:0;z-index:30;cursor:crosshair;touch-action:none';
    const pl = document.createElementNS(NS, 'polygon'); pl.setAttribute('style', 'fill:rgba(216,27,96,.12);stroke:#d81b60;stroke-width:2;stroke-dasharray:6 4'); svg.appendChild(pl);
    const tip = document.createElement('div'); tip.id = 'lasso-tip'; tip.innerHTML = `${matchMedia('(pointer: coarse)').matches ? tt('Lasso: tap the corners · ✓ = finish · ✕ = cancel') : tt('Lasso: click the corners · right-click, double-click or Enter = finish · Esc = cancel')} <button type="button" data-l="ok">✓</button> <button type="button" data-l="x">✕</button>`; host.append(svg, tip);
    tip.querySelector<HTMLButtonElement>('[data-l="ok"]')!.onclick = () => end(true); tip.querySelector<HTMLButtonElement>('[data-l="x"]')!.onclick = () => end(false);
    // phone: the bottom sheets would cover most of the 3D view – hide them while drawing (state unchanged)
    document.body.classList.add('lasso-on');
    const pts: [number, number][] = []; MW.viewer.controls.enabled = false;
    const draw = () => pl.setAttribute('points', pts.map((q) => q.join(',')).join(' '));
    const end = (ok: boolean) => { svg.remove(); tip.remove(); document.body.classList.remove('lasso-on'); document.removeEventListener('keydown', key, true); MW.viewer.controls.enabled = true;
      if (!ok || pts.length < 3) { res(null); return; }
      const cam = MW.viewer.camera; cam.updateMatrixWorld(); const M = cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse);
      res({ m: Array.from(M.elements), poly: pts.map(([x, y]) => [(x / R.width) * 2 - 1, 1 - (y / R.height) * 2] as [number, number]) }); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); end(false); } else if (e.key === 'Enter') { e.stopPropagation(); e.preventDefault(); end(true); } };
    svg.addEventListener('pointerdown', (e) => { e.stopPropagation(); if (e.button === 2) { end(pts.length >= 3); return; } const r = svg.getBoundingClientRect(); pts.push([e.clientX - r.left, e.clientY - r.top]); draw(); });
    svg.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); end(pts.length >= 3); });
    svg.addEventListener('dblclick', (e) => { e.stopPropagation(); pts.pop(); end(true); });
    document.addEventListener('keydown', key, true);
  });
}

/** One transparency for the gear, Analyze and Home › Options. Tree hide and Analyze “Hide mesh” clear a transparent overlay completely. */
MW.applySharedOpacity = function applySharedOpacity() {
  const hide = !MW.state.modelVisible || !!(MW.state.an.on && MW.state.an.axHide);
  if (MW.viewer.model) {
    MW.viewer.model.visible = !hide;
    if (MW.viewer.wire) MW.viewer.wire.visible = !hide;
  }
  if (MW.viewer.model) {
    if (hide) MW.viewer.setModelOpacity(1);
    else MW.viewer.setModelOpacity(MW.viewTrans.on ? 1 - MW.viewTrans.amt / 100 : 1);
  }
  MW.applyCadOpacity();
  MW.state.an.trans = MW.viewTrans.on;
}

MW.applyCadOpacity = function applyCadOpacity() {
  setCadOpacity(referenceOpacity(MW.cadTrans.on, MW.cadTrans.amt));
}

MW.setViewTrans = function setViewTrans(on: boolean, amt?: number) {
  const was = MW.viewTrans.on;
  MW.viewTrans.on = on;
  if (amt != null && isFinite(amt)) MW.viewTrans.amt = Math.min(95, Math.max(5, Math.round(amt)));
  MW.state.an.trans = on;
  try { localStorage.setItem('mw3d-trans', on ? '1' : '0'); } catch { /* */ }
  MW.saveViewPrefs();
  MW.syncTransUi();
  if (was !== on) MW.renderAll(); else MW.applySharedOpacity();
}

MW.setCadTrans = function setCadTrans(on: boolean, amt?: number) {
  const was = MW.cadTrans.on;
  MW.cadTrans.on = on;
  if (amt != null && isFinite(amt)) MW.cadTrans.amt = Math.min(95, Math.max(5, Math.round(amt)));
  MW.saveViewPrefs();
  MW.syncTransUi();
  MW.applyCadOpacity();
  if (was !== on) MW.renderAll();
}

MW.syncTransUi = function syncTransUi() {
  document.querySelector('#view-gear [data-vg="trans"]')?.classList.toggle('on', MW.viewTrans.on);
  document.querySelector('#view-gear [data-vg="cadtrans"]')?.classList.toggle('on', MW.cadTrans.on);
  document.querySelector('#btn-an-trans')?.classList.toggle('on', MW.viewTrans.on);
  document.querySelector('#btn-data-trans')?.classList.toggle('on', MW.viewTrans.on);
  document.querySelector('#btn-cad-trans')?.classList.toggle('on', MW.cadTrans.on);
  for (const id of ['#vg-trans', '#an-trans', '#od-trans']) { const el = document.querySelector<HTMLInputElement>(id); if (el && el !== document.activeElement && el.value !== String(MW.viewTrans.amt)) el.value = String(MW.viewTrans.amt); }
  for (const id of ['#vg-cad-trans', '#od-cad-trans', '#cad-op']) { const el = document.querySelector<HTMLInputElement>(id); if (el && el !== document.activeElement && el.value !== String(MW.cadTrans.amt)) el.value = String(MW.cadTrans.amt); }
  const od = document.querySelector<HTMLInputElement>('#od-trans-on'); if (od && od !== document.activeElement) od.checked = MW.viewTrans.on;
  const oc = document.querySelector<HTMLInputElement>('#od-cad-on'); if (oc && oc !== document.activeElement) oc.checked = MW.cadTrans.on;
}

MW.bindSharedTrans = function bindSharedTrans(el: ParentNode) {
  const i = el.querySelector<HTMLInputElement>('#an-trans');
  if (!i) return;
  i.oninput = () => MW.setViewTrans(MW.viewTrans.on, Number(i.value));
  i.addEventListener('click', (e) => e.stopPropagation());
}

/** Points drawn for “aux-plane points”: an assigned plane shows that plane’s own points. */
MW.auxDisplayIndices = function auxDisplayIndices(f: FeatureView): Uint32Array | undefined {
  if (f.aux?.refId != null) { const ref = MW.state.features.find((g) => g.id === f.aux!.refId); if (ref?.indices?.length) return ref.indices; }
  return f.auxIndices?.length ? f.auxIndices : undefined;
}

/** iPhone: keep the view gear and the navigation cube above the 3D view context window. */
MW.placeFloaters = function placeFloaters() {
  const gear = document.getElementById('view-gear') as HTMLElement | null;
  const cube = document.getElementById('navcube') as HTMLElement | null;
  const panel = document.getElementById('ctx-panel') as HTMLElement | null;
  const phone = matchMedia('(max-width: 900px), (max-height: 560px)').matches;
  if (document.body.classList.contains('fb-dialog')) {
    cube?.style.removeProperty('top'); gear?.style.removeProperty('top');
    cube?.style.removeProperty('bottom'); gear?.style.removeProperty('bottom');
    return;
  }
  const sheet = phone && ['show-table', 'show-dialog', 'show-tree'].some((c) => document.body.classList.contains(c));
  if (sheet) {
    // a bottom sheet covers the lower view; keep the cube and the gear in the 3D area above it
    if (cube) { cube.style.top = '8px'; cube.style.bottom = 'auto'; }
    if (gear) { gear.style.top = '96px'; gear.style.bottom = 'auto'; }
    return;
  }
  cube?.style.removeProperty('top'); gear?.style.removeProperty('top');
  if (!phone || !panel || panel.classList.contains('hidden') || !document.body.classList.contains('ctx-on')) {
    gear?.style.removeProperty('bottom'); cube?.style.removeProperty('bottom'); return;
  }
  const h = panel.getBoundingClientRect().height;
  const cubeH = cube?.getBoundingClientRect().height || 84;
  if (cube) cube.style.bottom = (h + 14) + 'px';
  if (gear) gear.style.bottom = (h + 14 + cubeH + 6) + 'px';
}

MW.paintExAt = async function paintExAt(h: Hit) {
  const r = await MW.engine.call<any>({ op: 'brush', center: h.point, radius: MW.state.opts.brush, facing: h.normal ?? [0, 0, 1] });
  const ix = MW.viewer.visibleOf(r.indices as Uint32Array); for (let i = 0; i < ix.length; i++) MW.exclStroke.add(ix[i]);
}

MW.commitPaintEx = async function commitPaintEx() {
  const pv = MW.state.preview; const stroke = MW.exclStroke; MW.exclStroke = new Set();
  if (!pv || !stroke.size) return;
  const sel = new Set<number>(pv.indices); const hit: number[] = [];
  for (const v of stroke) if (sel.has(v)) hit.push(v);
  if (!hit.length) { MW.status(tt('Paint exclusion: nothing of the selection under the brush.')); return; }
  MW.removedSets.push(Uint32Array.from(hit)); MW.regionOps.push('sub'); MW.regionSnaps.push(pv);
  try {
    if (MW.extractActive()) await MW.applyExtract();
    else { const k = MW.minusRemoved(pv.indices); const q = await MW.busy(MW.engine.call<any>({ op: 'fit', indices: k, type: pv.fit.type, crit: MW.state.opts.crit })); MW.state.preview = { ...pv, fit: q.fit, indices: q.indices }; }
    MW.status(tt('Excluded {0} points – {1} points left.', hit.length, MW.state.preview?.indices.length ?? 0));
  } catch (e: any) { MW.removedSets.pop(); MW.regionOps.pop(); MW.regionSnaps.pop(); MW.state.preview = pv; MW.toast(tt('Fit failed: {0}', e.message)); }
  MW.renderAll();
}

/** Lasso “Add island area”: points of the current selection inside the polygon are excluded exactly. */
MW.lassoExclude = async function lassoExclude() {
  const pv = MW.state.preview; if (!pv || !MW.viewer.model) return;
  const l = await MW.lassoPick(); if (!l) return;
  const P = MW.viewer.model.geometry.getAttribute('position').array as ArrayLike<number>, m = l.m, poly = l.poly;
  const project = (x: number, y: number, z: number) => {
    const X = m[0] * x + m[4] * y + m[8] * z + m[12], Y = m[1] * x + m[5] * y + m[9] * z + m[13], W = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
    return [X / W, Y / W] as [number, number];
  };
  const inside = (x: number, y: number) => { let w = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) w = !w; } return w; };
  const hit: number[] = [];
  for (const v of pv.indices) { const [x, y] = project(P[3 * v], P[3 * v + 1], P[3 * v + 2]); if (inside(x, y)) hit.push(v); }
  if (!hit.length) { MW.status(tt('Add island area: no selected points inside the lasso.')); MW.renderAll(); return; }
  MW.removedSets.push(Uint32Array.from(hit)); MW.regionOps.push('sub'); MW.regionSnaps.push(pv);
  try {
    if (MW.extractActive()) await MW.applyExtract();
    else { const k = MW.minusRemoved(pv.indices); const q = await MW.busy(MW.engine.call<any>({ op: 'fit', indices: k, type: pv.fit.type, crit: MW.state.opts.crit })); MW.state.preview = { ...pv, fit: q.fit, indices: q.indices }; }
  } catch (e: any) { MW.removedSets.pop(); MW.regionOps.pop(); MW.regionSnaps.pop(); MW.state.preview = pv; MW.toast(tt('Fit failed: {0}', e.message)); }
  MW.renderAll();
}

MW.paintExclude = async function paintExclude(h: Hit) { MW.exclStroke = new Set(); await MW.paintExAt(h); await MW.commitPaintEx(); }

MW.touchProject = function touchProject() { MW.dirty = true; }

MW.markClean = function markClean() { MW.dirty = false; }

MW.confirmBox = function confirmBox(title: string, body: string, buttons: { id: string; label: string; primary?: boolean }[]): Promise<string> {
  return new Promise((res) => {
    const el = document.createElement('div'); el.id = 'confirm-dlg';
    el.innerHTML = `<div class="ud-box" role="dialog"><h3>${esc(title)}</h3><p>${esc(body)}</p><div class="row">${buttons.map((b) => `<button type="button" class="btn${b.primary ? ' primary' : ''}" data-c="${b.id}">${esc(b.label)}</button>`).join('')}</div></div>`;
    const done = (id: string) => { el.remove(); res(id); };
    el.querySelectorAll<HTMLButtonElement>('[data-c]').forEach((b) => (b.onclick = () => done(b.dataset.c!)));
    el.addEventListener('pointerdown', (e) => { if (e.target === el) done('cancel'); });
    document.body.appendChild(el);
  });
}

MW.confirmDiscard = async function confirmDiscard(): Promise<boolean> {
  if (!MW.dirty) return true;
  const a = await MW.confirmBox(tt('Unsaved changes'), tt('This project has unsaved changes. Save them before continuing?'), [
    { id: 'save', label: tt('Save first'), primary: true }, { id: 'discard', label: tt('Discard') }, { id: 'cancel', label: tt('Cancel') },
  ]);
  if (a === 'cancel') return false;
  if (a === 'save') { await MW.saveProject(); if (MW.dirty) return false; }
  return true;
}

/** One data object per project. Replacing it starts a new project; unsaved changes are asked first. */
MW.requestLoad = async function requestLoad(): Promise<boolean> {
  if (!MW.state.data) return true;
  if (!(await MW.confirmDiscard())) return false;
  const b = await MW.confirmBox(tt('Load and create a new project'), tt('A project holds one data object. Loading replaces the current data and starts a new project.'), [
    { id: 'new', label: tt('Load and create a new project'), primary: true }, { id: 'cancel', label: tt('Cancel') },
  ]);
  return b === 'new';
}

MW.deleteDataObject = function deleteDataObject() {
  MW.viewer.clearModel(); MW.peReset();
  MW.state.data = null; MW.state.selModel = false; MW.meshKey = '';
  MW.$('#stats').textContent = '';
  void idbDel('mesh'); void idbDel('project');
  MW.renderAll();
}

MW.emptyProject = function emptyProject() {
  MW.viewer.clearModel(); MW.peReset(); MW.curvesReset(); cadClear();
  MW.clearAuxHover(); MW.hoverNominal = null; MW.hoverType = null; cadHighlight(-1);
  MW.state.an.on = false; MW.state.an.res = null; MW.state.an.ctrl = null; MW.state.an.derivePrev = null; MW.state.an.ids = [];
  MW.resetIslands(); MW.clearBrush();
  MW.state.data = null; MW.state.features = []; MW.state.controls = []; MW.state.reports = []; MW.state.sel = []; MW.state.selControl = null; MW.state.selModel = false;
  MW.state.mode = null; MW.state.preview = null; MW.state.csys = []; MW.state.activeCs = null; MW.state.csSel = null; MW.state.csEdit = null;
  MW.state.nextId = 1; MW.state.nextCtrl = 1; MW.state.nextReport = 1; MW.state.nextCs = 1; MW.state.typeCount = {}; MW.state.openReport = null; MW.state.addFeat = null;
  MW.state.hidden.clear(); MW.state.hiddenLabels.clear(); MW.state.labelOffsets.clear(); MW.state.usedPts.clear(); MW.state.usedAux.clear(); MW.ptsCache.clear();
  MW.historyClear(); MW.resetAlign?.(); MW.weldReset?.();
  MW.trimCache.clear(); MW.curveCache.clear(); MW.shellCache.clear(); MW.conePrev = null; MW.pvLoops = null;
  MW.viewer.labels.set([]); MW.viewer.clearPrims(); MW.viewer.clearPointMarks();
  document.getElementById('pt-legend')?.remove(); document.getElementById('dev-legend')?.remove();
  MW.$('#projname').textContent = tt('New project'); MW.$('#stats').textContent = '';
  MW.meshKey = ''; MW.markClean(); void idbDel('project'); void idbDel('mesh');
  MW.renderAll();
  MW.maybeQuickstart();
}

MW.newProject = async function newProject() { if (!(await MW.confirmDiscard())) return; MW.emptyProject(); }

MW.pointMarks = function pointMarks(): PointMark[] {
  if (!MW.state.data) return [];
  const peOn = MW.paintPolyCompare() || MW.paintLayout() || MW.paintAnalysis();
  const vis = (f: FeatureView) => !MW.state.hidden.has(f.id);
  const out: PointMark[] = [];
  if (MW.pe.tool === 'erase' && MW.peMask && MW.peCount && MW.peMask.length === MW.state.data.vertexCount) {
    const ids: number[] = []; MW.peMask.forEach((v, i) => v && ids.push(i));
    if (ids.length) out.push({ idx: Uint32Array.from(ids), rgb: [0.62, 0.2, 0.95], label: tt('Eraser') });
  }
  if (!peOn) for (const f of MW.state.features) {
    if (f.type === 'Abstand' || !vis(f) || !(MW.state.colorPts || MW.state.usedPts.has(f.id)) || !f.indices.length) continue;
    const modePick = MW.state.mode?.kind === 'dist' ? [MW.state.mode.a, MW.state.mode.b] : MW.state.mode?.kind === 'con' ? MW.state.mode.refs : null;
    const c = MW.rgb(f.color), s = modePick ? modePick.includes(f.id) : MW.state.sel.includes(f.id);
    const dev = s && f.dev && MW.state.devMap && f.dev.length === f.indices.length ? f.dev : undefined;
    out.push({ idx: f.indices, rgb: s ? c : c.map((v) => 0.55 * v + 0.45 * 0.68), label: tt('Used points'), dev, devR: dev ? MW.devRange(dev) : undefined });
  }
  if (!peOn && !MW.pointsClosed && MW.dialogCurve) {
    const f = MW.state.features.find((x) => x.id === MW.dialogCurve);
    const prev = MW.extractPreview && MW.extractPreview.id === MW.dialogCurve ? MW.extractPreview : null;
    if (f && prev) {
      if (prev.feat?.length) out.push({ idx: prev.feat, rgb: [0.95, 0.45, 0.05], label: tt('Feature points preview') });
      if (prev.plane?.length) out.push({ idx: prev.plane, rgb: [0.1, 0.55, 0.95], label: tt('Support plane preview') });
    } else if (f) {
      const planeIdx = (f as { supportIdx?: Uint32Array }).supportIdx ?? f.indices;
      if (f.indices?.length) out.push({ idx: f.indices, rgb: [0.95, 0.45, 0.05], label: tt('Feature points') });
      if (planeIdx?.length) out.push({ idx: planeIdx, rgb: [0.12, 0.45, 0.86], label: tt('Support plane points') });
    }
  }
  if (!peOn && !MW.pointsClosed) for (const f of MW.state.features) {
    if (MW.dialogCurve === f.id) continue;
    const curve = ['Kreis', 'Langloch', 'Linie', 'Linienzug'].includes(f.type);
    const planeIdx = (f as { supportIdx?: Uint32Array }).supportIdx ?? f.indices;
    if (curve && MW.supportPts?.has(f.id) && planeIdx?.length) out.push({ idx: planeIdx, rgb: [0.12, 0.45, 0.86], label: tt('Support plane points') });
  }
  if (!peOn) for (const f of MW.state.features) {
    const ax = MW.auxDisplayIndices(f); if (!ax?.length || !vis(f) || !(MW.state.colorAux || MW.state.usedAux.has(f.id))) continue;
    out.push({ idx: ax, rgb: MW.rgb(MW.AUX_COLOR), label: tt('Auxiliary-plane points') });
  }
  if (MW.ovm().on('brush') && MW.state.brushMask && MW.state.brushCount) {
    const idx: number[] = []; MW.state.brushMask.forEach((v, i) => v && idx.push(i));
    out.push({ idx: Uint32Array.from(idx), rgb: [1, 0.85, 0], label: tt('Brush selection') });
  }
  const pv = MW.ovm().on('preview') ? MW.state.preview : null;
  if (pv?.aux) {
    const ax = pv.aux.refId != null ? MW.state.features.find((g) => g.id === pv.aux!.refId)?.indices : pv.aux.indices;
    if (ax?.length) out.push({ idx: ax, rgb: MW.rgb(MW.AUX_COLOR), label: tt('Auxiliary-plane points') });
  }
  if (pv && pv.indices.length && drawsPointHighlight(pv.fit.type, pv.role === 'soll' ? 'points' : MW.state.opts.ex.zoneSrc)) {
    const dev = pv.dev && MW.state.devMap ? pv.dev : undefined;
    out.push({ idx: pv.indices, rgb: MW.rgb(MW.PREVIEW_COLOR), label: tt('Preview points'), dev, devR: dev ? MW.devRange(dev) : undefined });
  }
  if (pv?.raised?.length) out.push({ idx: pv.raised, rgb: [0.85, 0.1, 0.55], label: tt('Raised features') });
  { const rx = MW.ovm().on('zone') ? reexPreviewPts(MW.zoneAlive) : null; if (rx?.length) out.push({ idx: rx, rgb: MW.rgb(MW.PREVIEW_COLOR), label: tt('Re-extract preview') }); }
  if (MW.state.an.on && MW.state.an.otherLabels) for (const i of MW.anControl()?.datumIds ?? []) {
    const d = MW.state.features.find((x) => x.id === i); if (d?.indices.length && vis(d)) out.push({ idx: d.indices, rgb: [0.12, 0.53, 0.9], label: tt('Datum points') });
  }
  return out;
}

MW.syncPointMarks = function syncPointMarks() { const marks = MW.pointMarks(); MW.viewer.setPointMarks(marks); MW.renderPointLegend(marks); }

MW.renderPointLegend = function renderPointLegend(marks: PointMark[]) {
  let el = document.getElementById('pt-legend');
  const miss = MW.pointsClosed ? [] as string[] : (MW.extractMiss ?? []) as string[];
  if (!marks.length && !miss.length) { el?.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'pt-legend'; MW.viewer.el.appendChild(el); }
  const rows: { label: string; rgb: number[] }[] = [];
  for (const m of marks) if (!rows.some((r) => r.label === m.label)) rows.push({ label: m.label, rgb: m.dev ? [0.1, 0.75, 0.2] : m.rgb });
  el.innerHTML = `<div class="pt-h"><b>${tt('Coloured points')}</b><button type="button" id="pt-legend-x" title="${tt('Close')}">✕</button></div>`
    + rows.map((r) => `<div class="pt-row"><i style="background:rgb(${r.rgb.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(',')})"></i><span>${esc(r.label)}</span></div>`).join('')
    + miss.map((t) => `<div class="pt-row miss"><i></i><span>${esc(t)}</span></div>`).join('')
    + `<div class="pt-exit">${tt('Mesh vertices, not triangles. ✕ closes this list and leaves the dialog open.')}</div>`;
  el.querySelector('#pt-legend-x')!.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); MW.exitPointColoring(); });
}

MW.exitPointColoring = function exitPointColoring() {
  MW.pointsClosed = true;
  MW.viewer.setPointMarks([]);
  document.getElementById('pt-legend')?.remove();
}

MW.drawBounded = function drawBounded(fit: FitResult, loops: Vec3[][] | undefined, color: number, opacity?: number) {
  const patch = loops && loops.length >= 1 ? facePatch(fit, loops) : null;
  if (patch && patch.tri.length) MW.viewer.addTrimmed(patch.tri, patch.edges, color, true, undefined, opacity);
  else MW.viewer.addPrimitive(fit, color, true, opacity, true);
}

function cadTrim(ids: number[]): { loops: Vec3[][]; trim: SurfTrim } | null {
  const gs = ids.map((id) => cad.faces.find((f) => f.id === id)?.geom).filter((g) => g?.loops?.length && g.uv?.length);
  if (!gs.length || gs.length !== ids.length) return null;
  return {
    loops: gs.flatMap((g) => g!.loops!),
    trim: { uv: gs.flatMap((g) => g!.uv!), uPeriod: gs[0]!.uPeriod, vPeriod: gs[0]!.vPeriod, domain: gs[0]!.domain },
  };
}
/** Nominal preview and the created feature. Trimmed uses the CAD face. Untrimmed is the full analytic surface. */
MW.drawNominalGeom = function drawNominalGeom(fit: FitResult, loops: Vec3[][] | undefined, color: number, opacity?: number, bold = false, extent: 'trimmed' | 'full' = 'trimmed', ids?: number[]) {
  if (!nominalHighlightsFace(fit.type)) { MW.viewer.addPrimitive(fit, color, true, opacity, false, bold); return; }
  if (extent === 'full') { MW.viewer.addPrimitive(fit, color, true, opacity, true); return; }
  const fromCad = extent === 'trimmed' && ids?.length ? cadTrim(ids) : null;
  const useLoops = fromCad?.loops ?? loops;
  const surf = useLoops?.length ? nominalSurface(fit, useLoops, fromCad?.trim) : null;
  if (surf?.tri.length) MW.viewer.addTrimmed(surf.tri, surf.edges, color, true, undefined, opacity);
  else MW.drawBounded(fit, loops, color, opacity);
}

MW.renderScene = function renderScene() {
  MW.applyCadOpacity();
  if (!MW.state.data && !MW.state.features.length && !MW.state.preview && !MW.hoverNominal && !cad.faces.length) {
    MW.viewer.clearPointMarks(); document.getElementById('pt-legend')?.remove(); document.getElementById('dev-legend')?.remove(); MW.viewer.clearPrims(); MW.viewer.labels.set([]); MW.renderWeldScene?.(); return;
  }
  if (!MW.state.data) { MW.viewer.clearPointMarks(); document.getElementById('pt-legend')?.remove(); document.getElementById('dev-legend')?.remove(); }
  MW.ovm().sync();
  { const fr = MW.dimFrame(); MW.viewer.csAxes = [fr.X, fr.Y, fr.Z]; MW.viewer.cube.setAxes(MW.viewer.csAxes); }
  const vis = (f: FeatureView) => !MW.state.hidden.has(f.id);
  const present = new Set(MW.state.features.map((g) => g.id));
  const shown = (f: FeatureView) => dimensionVisible(MW.state.hidden, f, present);
  if (MW.state.data) {
  const keepMap = (MW.colorMaps as { visible?: boolean }[] | undefined)?.some((m) => m.visible);
  if (!MW.colorBusy && !keepMap) MW.viewer.resetColors();
  const peOn = MW.paintPolyCompare() || MW.paintLayout() || MW.paintAnalysis();
  MW.applySharedOpacity();
  const lg = [MW.ovm().on('preview') && MW.state.preview?.dev && MW.state.devMap ? MW.state.preview.dev : null, ...MW.state.features.filter((f) => MW.state.sel.includes(f.id) && f.dev && MW.state.devMap && vis(f)).map((f) => f.dev!)].find(Boolean);
  if (!peOn) MW.renderDevLegend(lg ?? null);
  MW.applyColorMap?.();
  MW.syncPointMarks();
  MW.viewer.commitColors();
  }
  MW.viewer.clearPrims();
  const p = MW.ovm().on('preview') ? MW.state.preview : null;
  MW.renderCurves();
  if (MW.state.an.on && MW.state.an.whisk && MW.state.an.res?.pos && MW.state.an.res.dir && MW.state.an.res.dev) { const g = MW.anRange(MW.state.an.res); MW.viewer.addArrows(MW.state.an.res.pos, MW.state.an.res.dir, MW.state.an.res.dev, MW.state.an.exag, g.h, g.c); }
  { const R = MW.showZone && MW.ovm().on('zone') ? reexPreview(MW.zoneAlive) : null; if (R) MW.viewer.addRegion(R); }
  if (MW.showZone && p?.zone) MW.viewer.addRegion(p.zone);
  if (MW.state.an.on && MW.state.an.res?.cpos) { const v = MW.state.an.res.cpos; MW.viewer.addCirclePos(v, Math.max(1, MW.state.an.axLoc), MW.state.an.axLab.dev ? `${tt('deviation')} Ø ${MW.fmt(v.val, 4)}${v.status === 'IO' ? ' ✔' : v.status === 'NIO' ? ' ✘' : ''}` : '', true, { zone: MW.state.an.axLab.zone ? `${tt('zone')} Ø ${MW.fmt(v.tol, 4)}` : '', nom: MW.state.an.axLab.nom ? tt('nominal (TED)') : '' }); }
  if (MW.state.an.on && MW.state.an.res?.axes) for (const x of MW.state.an.res.axes) MW.viewer.addAxisAnalysis(x, MW.axisExag(MW.state.an.res), Math.max(1, MW.state.an.axLoc), MW.state.an.axLab.dev ? MW.offsetLabel(x) : '', { zones: true, env: MW.state.an.axEnv, labels: MW.axisLabels(x) });
  if (MW.state.an.on && MW.state.an.zones && MW.state.an.res?.feats) for (const z of MW.state.an.res.feats) { const f = MW.state.features.find((x) => x.id === z.id); if (f?.measured) MW.viewer.addZone(f.measured, z.lo, z.hi); }
  if (MW.state.an.on && MW.state.an.derivePrev) MW.viewer.addPrimitive(MW.state.an.derivePrev.fit, 0xd81b60, true);
  if (MW.ovm().on('anchor') && MW.state.mode?.kind === 'anchor') for (const [i, q] of MW.state.mode.pts.entries()) MW.viewer.addPrimitive({ type: 'Punkt', center: q, normal: MW.state.mode.nrm[i] } as FitResult, 0xff8c1a, true);
  const angleAt = new Map<number, { anchor: V3; value: V3 }>();
  if (MW.state.showPrims) for (const f of MW.state.features) {
    if (!shown(f)) continue;
    const mode = MW.state.mode;
    const picked = mode?.kind === 'dist' ? [mode.a, mode.b] : mode?.kind === 'con' ? mode.refs : null;
    const sel = picked ? picked.includes(f.id) : MW.state.sel.includes(f.id);
    const mShown = MW.shownFit(f); if (!mShown) continue;
    if (f.type === 'Winkel') {
      const parents = MW.dimParents(f.refs);
      const shownFit = parents ? applyAngleFrame(mShown, parents[0], parents[1]) : mShown;
      const ang = { ...(f.ang ?? {}), plane: shownFit.normal, pickId: f.id };
      angleAt.set(f.id, MW.viewer.addAngle(shownFit, f.color, sel, { ...ang, featA: parents?.[0]?.center as V3 | undefined, featB: parents?.[1]?.center as V3 | undefined })); continue;
    }
    if (f.type === 'Abstand' && (mShown.p1 || mShown.center)) {
      const place = f.dim ?? { comp: '3D' as DimComp };
      if (!place.plane) {
        const id = place.planeId ?? proposePrincipalPlane(MW.cameraViewDir(), MW.dimFrame(), null);
        place.planeId = id;
        place.plane = planeNormal(MW.dimFrame(), id);
        f.dim = { comp: place.comp, height: place.height, along: place.along, plane: place.plane, planeId: id };
      }
      const parents = MW.dimParents(f.refs);
      const g = MW.dimGeometry(mShown, place.comp, place, parents);
      MW.viewer.addDistance(mShown.p1 ?? mShown.center, mShown.p2 ?? mShown.center, f.color, sel, { d1: g.d1, d2: g.d2, draw1: g.draw1, draw2: g.draw2, w1: g.w1, w2: g.w2, dash1: g.dash1, dash2: g.dash2, normal: g.normal, anchor: g.label, refs: [g.ref1, g.ref2], pickId: f.id, along: place.labelAlong ?? place.along ?? 0.5 });
      continue;
    }
    if (!f.measured || !MW.viewer.model) {
      const cadSurf = !!f.soll && !f.measured && ['Ebene', 'Zylinder', 'Kegel', 'Kugel', 'Torus'].includes(f.type);
      if (mShown.nurbs) MW.viewer.addFreeform(mShown.nurbs, f.color, sel, sel && MW.state.ctrlNet);
      else if (cadSurf) MW.drawNominalGeom(mShown, f.soll?.loops, f.color, SURFACE_HIGHLIGHT.opacity, false, f.soll?.extent === 'full' ? 'full' : 'trimmed', f.soll?.faceIds?.length ? f.soll.faceIds : f.soll?.faceId != null ? [f.soll.faceId] : undefined);
      else MW.viewer.addPrimitive(mShown, f.color, sel, undefined, false);
      continue;
    }
    if (f.cadFace != null && f.measured) { MW.drawBounded(f.measured, f.soll?.loops, f.color, SURFACE_HIGHLIGHT.opacity); continue; }
    if (f.measured!.nurbs) MW.viewer.addFreeform(f.measured!.nurbs, f.color, sel, sel && MW.state.ctrlNet);
    else if (MW.state.trimGeo && CURVE_TRIM_TYPES.includes(f.type) && f.indices.length >= 2 && MW.viewer.model) {
      const seg = MW.curveTrimFor(f); if (seg) { MW.viewer.addTrimmed(new Float32Array(0), seg, f.color, sel); MW.viewer.addPrimitiveMarkers(f.measured!, f.color); } else MW.viewer.addPrimitive(f.measured!, f.color, sel);
    }
    else if (f.measured && boundaryKind(f.type, f.fp?.zoneSrc) === 'analytic' && MW.viewer.model) {
      const op = f.alpha;
      if (f.type === 'Kugel' && f.measured.radius) {
        const s = analyticSphere(f.measured); MW.viewer.addTrimmed(s.tri, s.edges, f.color, sel, undefined, op); MW.viewer.addPrimitiveMarkers(f.measured, f.color);
      } else if (f.type === 'Kegel' || f.type === 'Zylinder') {
        const t = MW.shellFor(f); MW.viewer.addTrimmed(t.tri, t.edges, f.color, sel, undefined, op); MW.viewer.addPrimitiveMarkers(f.measured, f.color);
      } else MW.viewer.addPrimitive(f.measured, f.color, sel, op); // torus: full primitive
    }
    else if (MW.state.trimGeo && TRIM_TYPES.includes(f.type) && f.indices.length >= 3 && MW.viewer.model) {
      const t = MW.trimFor(f); if (t && t.tri.length) { MW.viewer.addTrimmed(t.tri, t.edges, f.color, sel, MW.shade(f.color), f.alpha); MW.viewer.addPrimitiveMarkers(f.measured!, f.color); } else MW.viewer.addPrimitive(f.measured!, f.color, sel, f.alpha);
    }
    else MW.viewer.addPrimitive(f.measured!, f.color, sel, f.alpha);
  }
  if (p) {
    if (p.fit.type === 'Winkel') {
      const cm = MW.state.mode?.kind === 'con' ? MW.state.mode : null;
      const parents = MW.dimParents(p.refs);
      const shownFit = parents ? applyAngleFrame(p.fit, parents[0], parents[1]) : p.fit;
      angleAt.set(-2, MW.viewer.addAngle(shownFit, MW.PREVIEW_COLOR, true, cm ? { supplement: cm.supplement, variant: cm.variant, flip: cm.flip, along: cm.along, labelAlong: cm.labelAlong, radius: cm.radius, plane: shownFit.normal, leg: cm.leg, sector: cm.sector, pickId: -2, featA: parents?.[0]?.center as V3 | undefined, featB: parents?.[1]?.center as V3 | undefined } : { plane: shownFit.normal, pickId: -2, featA: parents?.[0]?.center as V3 | undefined, featB: parents?.[1]?.center as V3 | undefined }));
    } else if (p.fit.type === 'Abstand' && MW.state.mode?.kind === 'dist') {
      const dm = MW.state.mode as DistMode;
      if (!dm.plane) MW.proposeDimPlane(false);
      const g = MW.dimGeometry(p.fit, dm.comp, dm, MW.dimParents(p.refs));
      MW.viewer.addDistance(p.fit.p1 ?? p.fit.center, p.fit.p2 ?? p.fit.center, MW.PREVIEW_COLOR, true, { d1: g.d1, d2: g.d2, draw1: g.draw1, draw2: g.draw2, w1: g.w1, w2: g.w2, dash1: g.dash1, dash2: g.dash2, normal: g.normal, anchor: g.label, refs: [g.ref1, g.ref2], pickId: -1, along: dm.labelAlong ?? dm.along ?? 0.5 });
    }
    else if (p.fit.nurbs) MW.viewer.addFreeform(p.fit.nurbs, MW.PREVIEW_COLOR, true, MW.state.ctrlNet);
    else if (p.role === 'soll' || p.cadFace != null) MW.drawNominalGeom(p.fit, p.loops, SURFACE_HIGHLIGHT.color, SURFACE_HIGHLIGHT.opacity, true, p.extent === 'full' ? 'full' : 'trimmed', p.cadIds?.length ? p.cadIds : p.cadFace != null ? [p.cadFace] : undefined);
    else if (MW.previewAnalytic(p)) MW.drawAnalyticPreview(p);
    else if (MW.viewer.model && (p.fit.type === 'Ebene' || TRIM_TYPES.includes(p.fit.type)) && p.indices.length >= 3) {
      const seals: SealMark[] = (p.islands ?? []).filter((I) => I.drop || (I.kind === 'hole' && I.inc)).map((I) => ({ c: I.c, r: I.r }));
      const d = MW.selectionDraw(p.fit, p.indices, seals);
      MW.viewer.addTrimmed(d.tri, d.edges, MW.PREVIEW_COLOR, true, MW.shade(MW.PREVIEW_COLOR));
      MW.viewer.addPrimitiveMarkers(p.fit, MW.PREVIEW_COLOR);
    }
    else MW.viewer.addPrimitive(p.fit, MW.PREVIEW_COLOR, true, undefined, false, true);
    if (p.aux && p.role !== 'soll') MW.viewer.addPrimitive({ ...p.aux.plane, center: p.fit.center }, MW.AUX_COLOR, false);
    if (p.aux && MW.state.opts.aux === 'ring' && (p.fit.type === 'Kreis' || p.fit.type === 'Langloch' || p.fit.type === 'Linie')) {
      const side = (MW.state.opts.ring.side && MW.state.opts.ring.side !== 'auto' ? MW.state.opts.ring.side : p.aux.bandSide) ?? 'out';
      const loops = p.fit.type === 'Linie' ? [lineBandLoop(p.fit, p.aux.plane, MW.state.opts.ring.gap, MW.state.opts.ring.width, side)] : zoneLoops(p.fit, p.aux.plane, MW.state.opts.ring.gap, MW.state.opts.ring.width, 120, side);
      for (const L of loops) MW.viewer.addContour(L, MW.AUX_COLOR);
    }
    // Selected island only: straight mesh loop, not a smoothed tube. Dismissed islands are filled, not outlined.
    (p.islands ?? []).forEach((I, i) => { if (i !== MW.islSel || I.drop) return; for (const L of I.loops) MW.viewer.addLoop(L, 0xff2bd6); });
  } else if (MW.hoverNominal?.fit && MW.hoverNominal.fit.type !== 'Freiformfläche') {
    const face = MW.hoverNominal.cadId != null ? cad.faces[MW.hoverNominal.cadId] : undefined;
    const loops = MW.hoverNominal.loops ?? (nominalHighlightsFace(MW.hoverNominal.fit.type) && face ? MW.faceLoopsOf(face) : undefined);
    const ids = MW.hoverNominal.cadIds?.length ? MW.hoverNominal.cadIds : MW.hoverNominal.cadId != null ? [MW.hoverNominal.cadId] : undefined;
    MW.drawNominalGeom(MW.hoverNominal.fit, loops, SURFACE_HIGHLIGHT.color, SURFACE_HIGHLIGHT.opacity, true, 'trimmed', ids);
  }
  MW.renderCsTriads();
  if (MW.ovm().on('drf')) MW.renderDrfTriad();
  // Labels
  const fm = MW.featMap();
  const focus = MW.anFocusIds();
  const bare = (text: string): string => `<div class="lbl-val">${esc(text)}</div>`;
  const specs: LabelSpec[] = MW.state.showLabels ? MW.state.features.filter((f) => shown(f) && (!focus || focus.has(f.id))).flatMap((f) => {
    const m = MW.shownFit(f); if (!m) return [];
    const dimmed = f.type === 'Abstand' || f.type === 'Winkel';
    const boxHidden = MW.state.hiddenLabels.has(f.id);
    if (!dimmed && boxHidden) return [];
    const out: LabelSpec[] = [];
    if (f.type === 'Abstand') {
      const g = MW.dimGeometry(m, f.dim?.comp ?? '3D', f.dim, MW.dimParents(f.refs));
      if (!boxHidden) out.push({ id: f.id, anchor: g.label, html: MW.labelHTML(f, fm), color: MW.hex(f.color), offset: MW.state.labelOffsets.get(f.id) ?? null, selected: MW.state.sel.includes(f.id), sceneAnchor: true });
      out.push({ id: MW.dimValueId(f.id), anchor: g.valueAt, html: bare(MW.fmt(MW.distValue(m, f.dim?.comp ?? '3D'), 3)), color: MW.hex(f.color), offset: null, fixed: true, bare: true, selected: false });
      return out;
    }
    if (f.type === 'Winkel') {
      const at = angleAt.get(f.id);
      const anchor = at?.anchor ?? (m.center as V3);
      const valueAt = at?.value ?? anchor;
      const variant = angleVariantOf(f.ang);
      if (!boxHidden) out.push({ id: f.id, anchor, html: MW.labelHTML(f, fm), color: MW.hex(f.color), offset: MW.state.labelOffsets.get(f.id) ?? null, selected: MW.state.sel.includes(f.id), sceneAnchor: true });
      out.push({ id: MW.dimValueId(f.id), anchor: valueAt, html: bare(`${MW.fmt(displayedAngle(m.angle ?? 0, variant, !!f.ang?.flip), 3)}°`), color: MW.hex(f.color), offset: null, fixed: true, bare: true, selected: false });
      return out;
    }
    if (boxHidden) return [];
    return [{ id: f.id, anchor: m.center as V3, html: MW.labelHTML(f, fm), color: MW.hex(f.color), offset: MW.state.labelOffsets.get(f.id) ?? null, selected: MW.state.sel.includes(f.id) }];
  }) : [];
  if (p && p.fit.type === 'Abstand' && MW.state.mode?.kind === 'dist') {
    const m = p.fit, dm = MW.state.mode as DistMode, g = MW.dimGeometry(m, dm.comp, dm, MW.dimParents(p.refs));
    const box = `<div class="lh"><i></i>${tt('Distance')} ${dm.comp}</div>${MW.state.annot.std ? `<div class="lx">σ ${MW.fmt(m.rms, 4)}</div>` : ''}<table><tr class="lt"><th></th><th>${tt('Act.')}</th><th>${tt('Nom./Tol')}</th><th>${tt('Dev.')}</th></tr><tr><td>↔ ${dm.comp}</td><td>${MW.fmt(MW.distValue(m, dm.comp), 3)}</td><td>—</td><td></td></tr></table>`;
    specs.push({ id: -11, anchor: g.label, color: MW.hex(MW.PREVIEW_COLOR), offset: MW.state.labelOffsets.get(-11) ?? null, selected: true, sceneAnchor: true, html: box });
    specs.push({ id: -1, anchor: g.valueAt, color: MW.hex(MW.PREVIEW_COLOR), offset: null, fixed: true, bare: true, selected: true, html: bare(MW.fmt(MW.distValue(m, dm.comp), 3)) });
  }
  if (p && p.fit.type === 'Winkel' && MW.state.mode?.kind === 'con') {
    const cm = MW.state.mode, variant = angleVariantOf(cm), shown = displayedAngle(p.fit.angle ?? 0, variant, !!cm.flip);
    const at = angleAt.get(-2);
    const anchor = at?.anchor ?? (p.fit.center as V3);
    const valueAt = at?.value ?? anchor;
    const box = `<div class="lh"><i></i>${tt('Angle')}</div>${MW.state.annot.std ? `<div class="lx">σ ${MW.fmt(p.fit.rms, 4)}</div>` : ''}<table><tr class="lt"><th></th><th>${tt('Act.')}</th><th>${tt('Nom./Tol')}</th><th>${tt('Dev.')}</th></tr><tr><td>∠ ${tt(angleVariantLabel(variant))}</td><td>${MW.fmt(shown, 3)}°</td><td>—</td><td></td></tr></table>`;
    specs.push({ id: -12, anchor, color: MW.hex(MW.PREVIEW_COLOR), offset: MW.state.labelOffsets.get(-12) ?? null, selected: true, sceneAnchor: true, html: box });
    specs.push({ id: -2, anchor: valueAt, color: MW.hex(MW.PREVIEW_COLOR), offset: null, fixed: true, bare: true, selected: true, html: bare(`${MW.fmt(shown, 3)}°`) });
  }
  // 0.39: Analyse-Wertlabels (Zone, Hülle, Nennachse, Geometrie) – verschiebbar wie Merkmalslabels, Position gespeichert
  for (const t of MW.viewer.texts) { const id = MW.textLabelId(t.key);
    specs.push({ id, anchor: t.anchor, color: t.color, offset: MW.state.labelOffsets.get(id) ?? null, selected: false, html: `<div class="lbl-an" style="color:${t.color}">${MW.esc(t.text)}</div>` }); }
  MW.viewer.labels.set(specs);
  MW.renderWeldScene?.();
}

MW.textLabelId = function textLabelId(key: string): number { let h = 7; for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 1e8; return -1000 - h; }

/** Reset annotation positions: the selected features, or all when nothing is selected. */
MW.resetLabelPositions = function resetLabelPositions() {
  const ids = MW.state.sel.filter((i) => MW.state.labelOffsets.has(i));
  if (ids.length) { for (const i of ids) MW.state.labelOffsets.delete(i); MW.status(tt('Annotation positions reset for {0} selected feature(s).', ids.length)); }
  else { const n = [...MW.state.labelOffsets.keys()].filter((k) => k >= 0).length; for (const k of [...MW.state.labelOffsets.keys()]) if (k >= 0) MW.state.labelOffsets.delete(k); MW.status(tt('All annotation positions reset ({0}).', n)); }
  MW.renderScene(); MW.scheduleAutosave();
}
