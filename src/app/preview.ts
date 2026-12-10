// UI module: preview
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.


import { esc } from '../core/html';

// MessWerk 3D – Benutzeroberfläche (Ribbon oben, Baumansicht links, 3D-Szene Mitte,
// Dialogbereich rechts, Prüfmerkmal-Liste unten; auf Telefonen als Overlays).


import { unionIndices } from '../core/region';


import { selectionHoles } from '../core/boundary';


import type { Island } from '../core/fillplane';


import { freezeBoundary, type HoleSeal } from '../core/frozen';


import { asNode } from '../core/featuremodel';


import { REEX_DEFAULT, zoneFitAcceptable } from '../core/reextract';


import { FitCrit } from '../core/chebyshev';

import { t as tt, typeName } from '../i18n';


import { Hit } from '../viewer';

import { FitResult, GeomType } from '../core/fit';

import { zoneSrcFor } from '../core/geombound';

import { attachCadAux, featureBuilderHost, nominalHighlightsFace, showPickRing } from '../core/nominalui';


import { availableControls, AuxPlane,
} from '../core/features';


import { cad, cadHighlight } from '../cadui';


import { type Vec3 } from '../core/linalg';
import { angleVariantOf } from '../core/anglevar';


import { constructionIsNominal } from '../core/construct';


import { NurbsParams } from '../core/nurbs';

import { defaultOrient, nominalOnCad, nominalReexParams, planeLockedToNormal, pointsNearNominal, radiusGap, refitMeasuredCurve, splitCurveIndices, type CurveSideOpt } from '../core/cadnominal';
import { loopsForSearch } from '../core/trimface';

import type { FitMode, ConMode, FeatureView, Preview, V3 } from './types';
import { progressBegin, progressCancelled, progressEnd, progressPaint } from '../progress';
import { MW } from './mw';


MW.auxPlaneSel = function auxPlaneSel(ao: unknown): string {
  const pls = MW.state.features.filter((f) => f.type === 'Ebene' && f.measured);
  return `<label class="cp-auxpl" title="${tt('Assigned aux plane: pick a measured plane in the list, or 🎯 then click the plane in the 3D view / tree – then click only the hole wall; its points are projected onto that plane and the circle/slot is fitted in 2D.')}"><select id="cp-auxpl">${pls.length ? '' : `<option value="">${tt('no measured plane yet')}</option>`}${pls.map((f) => `<option value="${f.id}" ${ao === f.id ? 'selected' : ''}>${esc(f.name)}${f.datum ? ` [${esc(f.datum)}]` : ''}</option>`).join('')}</select>${pls.length ? `<button type="button" data-auxpick class="${MW.auxPickArm ? 'on' : ''}" title="${tt('Pick the aux plane: click a measured plane in the 3D view or in the tree')}">🎯</button>` : ''}</label>`;
}

MW.auxCall = function auxCall(tri: number, point: Vec3, maxAngleDeg: number, type: GeomType, ref?: FeatureView, ring?: { gap: number; width: number }, fill?: { band: number; excludeRaised: boolean } | null, extra: object = {}) {
  return type === 'Linie'
    ? MW.engine.call<any>({ op: 'auxLine', tri, point, maxAngleDeg, side: MW.state.opts.lineSide ?? 0, plane: ref?.measured, ring, fill, ...extra } as any)
    : MW.engine.call<any>({ op: 'aux', tri, point, maxAngleDeg, type: type as 'Kreis' | 'Langloch', plane: ref?.measured, ring, fill, seedR: MW.state.opts.pick, ...extra } as any);
}

MW.previewWithAux = async function previewWithAux(h: Hit, type: 'Kreis' | 'Langloch' | 'Linie') {
  const ref = typeof MW.state.opts.aux === 'number' ? MW.state.features.find((f) => f.id === MW.state.opts.aux) : undefined;
  const fill = false as boolean ? { band: MW.state.opts.fill.band ?? 0, excludeRaised: MW.state.opts.fill.exRaised } : null;
  const r = await MW.busy(MW.auxCall(h.tri, h.point, MW.state.opts.maxAngleDeg, type, ref, MW.state.opts.aux === 'ring' ? MW.state.opts.ring : undefined, fill));
  MW.state.preview = { fit: r.fit, indices: r.indices, candidates: [], method: 'Klick', hit: h, raised: fill ? r.aux.raised : undefined, contour: fill ? r.aux.contour : undefined, auxFill: !!fill,
    aux: { plane: r.aux.plane, indices: r.aux.indices, bandSide: r.aux.bandSide, source: (ref ? ref.name : MW.state.opts.aux === 'ring' ? tt(type === 'Kreis' ? 'ring zone (offset {0} mm, width {1} mm)' : 'band zone (offset {0} mm, width {1} mm)', MW.state.opts.ring.gap, MW.state.opts.ring.width) + (r.aux.bandSide ? ' · ' + tt(r.aux.bandSide === 'in' ? 'Inside' : 'Outside') : '') : tt('automatic (adjacent face)')) + (fill ? ' · ' + tt('all inside boundary') : ''), refId: ref?.id } };
  MW.status(tt('Preview: {0} in auxiliary plane – {1} wall points (orange), {2} ({3} ms).', typeName(type), r.indices.length, ref ? tt('plane') + ' ' + ref.name : r.aux.indices.length + ' ' + tt('plane points (blue)'), r.ms.toFixed(0)));
  await MW.keepVisiblePreview();
}

MW.previewNurbs = async function previewNurbs(src: { indices?: Uint32Array; hit?: Hit }, method: 'Klick' | 'Pinsel', params: NurbsParams = MW.state.nurbs) {
  try {
    const seed = src.hit ? { tri: src.hit.tri, point: src.hit.point, maxAngleDeg: MW.state.opts.maxAngleDeg, radius: MW.state.opts.radius } : undefined;
    const r = await MW.busy(MW.engine.call<any>({ op: 'nurbs', indices: seed ? undefined : src.indices, seed, params }));
    MW.state.preview = { fit: r.fit, indices: r.indices, candidates: [], method, hit: src.hit, dev: r.dev };
    const nb = r.fit.nurbs;
    MW.status(tt('Freeform preview ({0}, {1}×{2} control points, degree {3}): {4} points, std. dev. {5} mm ({6} ms).', MW.patchKind(nb.kind), nb.surface.nu, nb.surface.nv, nb.surface.degU, r.indices.length, MW.fmt(nb.std, 4), r.ms.toFixed(0)));
  } catch (e: any) { MW.state.preview = null; MW.status(tt('Freeform surface: {0}', e.message)); MW.toast(tt('Freeform surface: {0}', e.message)); }
  MW.renderAll();
}

/** Measured point: one brush dab (or another click) into the point set. No region growing, no face highlight. */
MW.previewMeasuredPoint = async function previewMeasuredPoint(h: Hit, add: boolean) {
  const r = Math.max(0.2, MW.state.opts.brush);
  try {
    const dab = await MW.busy(MW.engine.call<any>({ op: 'brush', center: h.point, radius: r, facing: h.normal }));
    let idx = MW.viewer.visibleOf(dab.indices as Uint32Array);
    if (!idx?.length) { MW.status(tt('No point under the brush. Increase the brush radius or click the surface.')); MW.renderAll(); return; }
    if (add && MW.state.preview?.fit.type === 'Punkt' && MW.state.preview.indices.length) idx = unionIndices(MW.state.preview.indices, idx);
    const q = await MW.busy(MW.engine.call<any>({ op: 'fit', indices: idx, type: 'Punkt' }));
    MW.state.preview = { fit: q.fit, indices: idx, candidates: [], method: 'Klick', hit: h, role: 'ist' };
    MW.status(tt('Point from {0} points. Another click or the brush adds to the set. The face is not grown.', idx.length));
  } catch (e: any) { MW.status(tt('Fit failed: {0}', e.message)); }
  MW.renderAll();
}

MW.previewByClick = async function previewByClick(h: Hit, add = false) {
  MW.seedFeedback(h);
  const dialogFb = featureBuilderHost(localStorage.getItem('mw3d-fb-layout')) === 'dialog';
  // classic layout: the creation panel is the bottom dock, so a phone sheet would cover it
  if (MW.isPhone() && !dialogFb) { MW.togglePanel('dialog', false); MW.togglePanel('table', false); }
  const m = MW.state.mode as FitMode;
  const fresh = dialogFb && !add && !MW.state.opts.multi;
  const armAdd = () => { if (fresh && MW.state.preview && m.method === 'Klick') MW.state.opts.multi = true; };
  const pv = MW.state.preview;
  if (MW.state.opts.addIsl && pv && pv.fit.type === 'Ebene' && !pv.aux) { MW.state.opts.fill.man.push({ c: [...h.point] as Vec3, r: MW.state.opts.brush }); MW.state.opts.addIsl = false; await MW.applyExtract(); MW.renderAll(); MW.status(tt('Island added (Ø {0} mm = brush diameter).', MW.fmt(2 * MW.state.opts.brush, 1))); return; }
  if (MW.state.opts.sub && pv && !pv.aux) { await MW.removeRegion(h); return; }
  if ((add || MW.state.opts.multi) && m.type === 'auto' && pv?.hit && await MW.combineAutoClick(pv, h)) { armAdd(); MW.renderAll(); return; }
  if ((add || MW.state.opts.multi) && pv?.aux && (pv.fit.type === 'Kreis' || pv.fit.type === 'Langloch') && (m.type === pv.fit.type || m.type === 'auto')) { await MW.addAuxRegion(h); return; }
  if ((add || MW.state.opts.multi) && pv && MW.MULTI_TYPES.includes(pv.fit.type) && !pv.aux && (m.type === pv.fit.type || m.type === 'auto')) { await MW.addPlaneRegion(h); return; }
  if (m.type === 'Punkt') { await MW.previewMeasuredPoint(h, add || MW.state.opts.multi || pv?.fit.type === 'Punkt'); return; }
  MW.resetIslands(); // a new selection: island choices start from the automatic detection
  if (m.type === 'Freiformfläche') { await MW.previewNurbs({ hit: h }, 'Klick'); return; }
  if (MW.usesAux(m.type)) {
    try { await MW.previewWithAux(h, m.type as 'Kreis' | 'Langloch'); }
    catch (e: any) {
      let kept = false;
      try {
        const g = await MW.engine.call<any>({ op: 'grow', tri: h.tri, point: h.point, maxAngleDeg: MW.state.opts.maxAngleDeg, radius: MW.state.opts.radius, type: 'auto', seedR: MW.state.opts.pick });
        const wall = g.indices as Uint32Array;
        if (wall && wall.length >= 3) {
          const type = m.type === 'Linie' ? 'Linie' : m.type === 'Langloch' ? 'Langloch' : 'Kreis';
          MW.state.preview = { fit: { type, center: [...h.point] as Vec3, normal: (h.normal ?? [0, 0, 1]) as Vec3, direction: [1, 0, 0], radius: 0.01, length: 0.01, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: wall.length }, indices: wall, candidates: [], method: 'Klick', hit: h, needsPlane: true };
          MW.status(tt('Wall points kept ({0}). Choose an existing plane as the auxiliary plane.', wall.length));
          kept = true;
        }
      } catch { /* the recognition failure stands */ }
      if (!kept) { MW.state.preview = null; MW.status(tt('Auxiliary plane: {0}', e.message)); MW.toast(tt('Auxiliary plane: {0}', e.message)); }
    }
    MW.renderAll(); return;
  }
  try {
    const r = await MW.busy(MW.engine.call<any>({ op: 'grow', tri: h.tri, point: h.point, maxAngleDeg: MW.state.opts.maxAngleDeg, radius: MW.state.opts.radius, type: m.type, seedR: MW.state.opts.pick }));
    MW.state.preview = { fit: r.fit, indices: r.indices, candidates: r.candidates, method: 'Klick', hit: h,
      aux: r.aux ? { plane: r.aux.plane, indices: r.aux.indices, source: tt('automatic (adjacent face)') } : undefined };
    // 0.32: no implicit “Auto + existing plane” switch any more – an assigned plane is used only for a typed circle/slot/line
    if (!r.aux && MW.extractActive()) await MW.applyExtract();
    if (r.aux) {
      // Creation Panel choice (local ring / all inside boundary) also applies to an auto-detected circle/slot/line
      if ((MW.state.opts.aux === 'ring' || false) && (r.fit.type === 'Kreis' || r.fit.type === 'Langloch' || r.fit.type === 'Linie')) { try { await MW.previewWithAux(h, r.fit.type); } catch (e: any) { MW.toast(e.message); } armAdd(); MW.renderAll(); return; }
      MW.status(tt('Auto: {0} in auxiliary plane – {1} wall points (orange), {2} plane points (blue).', typeName(r.fit.type), r.indices.length, r.aux.indices.length)); await MW.keepVisiblePreview(); armAdd(); MW.renderAll(); return; }
    MW.status(tt('Preview: {0} from {1} points ({2} ms). ✓ creates the feature.', typeName(r.fit.type), r.indices.length, r.ms.toFixed(0)));
  } catch (e: any) { MW.state.preview = null; MW.status(tt('No geometry found: {0}', e.message)); }
  await MW.keepVisiblePreview();
  MW.attachSurfaceIslands();
  armAdd();
  MW.renderAll();
}

/** Holes in a cylinder, cone, sphere or torus selection, so ✕ can close them in the geometry. */
MW.attachSurfaceIslands = function attachSurfaceIslands() {
  const pv = MW.state.preview;
  if (!pv || pv.role === 'soll' || pv.aux || !MW.GEOM_ZONE.includes(pv.fit.type)) return;
  const g = MW.viewer.model?.geometry; if (!g?.index) return;
  const src = pv.grown ?? pv.indices; if (src.length < 3) return;
  const pos = g.getAttribute('position').array as Float32Array, tris = g.index.array as ArrayLike<number>;
  const holes = selectionHoles(pos, tris, src);
  const islands: Island[] = holes.map((h, i) => {
    const I: Island = { id: i + 1, kind: 'hole', c: [...h.c], r: h.r, area: h.area, h: 0, n: h.loop.length, inc: false, m: 0, loops: [h.loop.map((q) => [...q])] };
    const ch = MW.state.opts.fill.isl.find((q) => Math.hypot(q.c[0] - h.c[0], q.c[1] - h.c[1], q.c[2] - h.c[2]) < Math.max(1, 0.5 * h.r));
    if (ch?.drop) I.drop = true;
    if (ch?.inc) I.inc = true;
    return I;
  });
  MW.state.preview = { ...MW.state.preview!, islands };
}

/** any extraction parameter that changes the plain region-growing result? */
/** Use outer contour on/off (Action Bar button and Parameters checkbox): switching it on also switches outlier removal
 *  off – otherwise bumps/spatter would be dropped again as outliers and flatness would ignore them. */
MW.setContour = function setContour(on: boolean) { void on;
  MW.state.opts.fill.on = true; // 0.33: planes always inside the detected contour (option removed)
  if (on && MW.state.opts.ex.outlierOn) { MW.state.opts.ex.outlierOn = false; MW.toast(tt('Outer contour: outlier removal switched off so that bumps and spatter stay in (switch it on again under Parameters if wanted).')); }
}
 // 0.33: planes always inside the detected contour; no outlier removal at creation // plain growing = raw fit (0.30)
/** fit parameters (worker) from the unified extraction parameters */
MW.extractParams = function extractParams(type: GeomType): import('../worker').FitParams {
  const x = MW.state.opts.ex, plane = type === 'Ebene', fill = plane && MW.state.opts.fill.on;
  return { k: 0, nf: x.angleOn ? { angleDeg: x.angleDeg, maxPct: 100 } : null,
    fill: fill ? { band: MW.state.opts.fill.band ?? 0, excludeRaised: MW.state.opts.fill.exRaised, islands: x.islands, inset: x.inset, isl: MW.state.opts.fill.isl } : null, inset: plane && !fill ? x.inset : 0 };
}

/** Preview: apply the extraction parameters (outer contour, islands, exclusion distance, normal angle, outliers) to the grown region(s).
 *  keep: indices that must survive (Add region is strictly additive). */
MW.applyExtract = async function applyExtract(keep?: Uint32Array) {
  const pv = MW.state.preview; if (!pv) return;
  if (pv.aux && pv.hit && MW.state.opts.aux === 'auto' && (pv.fit.type === 'Kreis' || pv.fit.type === 'Langloch' || pv.fit.type === 'Linie')) {
    try { await MW.previewWithAux(pv.hit, pv.fit.type); } catch (e: any) { MW.toast(e.message); } return; }
  if (pv.aux || pv.method === 'Konstruiert' || pv.fit.type === 'Abstand' || pv.fit.type === 'Winkel' || pv.fit.nurbs) return;
  const base = pv.grown ?? (pv.regions ? Uint32Array.from(new Set(pv.regions.flatMap((r) => Array.from(r)))) : pv.indices), grown = MW.minusRemoved(base);
  const type = pv.fit.type as GeomType, fill = type === 'Ebene' && MW.state.opts.fill.on;
  try {
    const x0 = MW.state.opts.ex, geom = x0.zoneSrc === 'geom' && MW.GEOM_ZONE.includes(type);
    const r = await MW.busy(MW.engine.call<any>({ op: 'fit', indices: grown, type, params: geom ? { ...MW.extractParams(type), inset: 0 } : MW.extractParams(type) }));
    let zone: import('../core/reextract').SearchRegion | undefined;
    if (geom) { // boundary from the fitted geometry: zone around the fitted shape, all points of that surface inside it
      const grownForm = r.fit.form ?? Infinity;
      const g = await MW.geomZoneExtract(r.fit, r.indices, pv.hit?.point, MW.state.opts.fill.band ?? undefined, { k: 0, angleOn: x0.angleOn, angleDeg: x0.angleDeg, inset: x0.inset });
      if (zoneFitAcceptable(grownForm, g.fit.form ?? Infinity)) { r.fit = g.fit; r.indices = g.indices; r.band = g.band; zone = g.zone; } }
    if (MW.removedSets.length || MW.state.opts.fill.man.length) { const k = MW.minusRemoved(r.indices); if (k.length !== r.indices.length) { const q = await MW.busy(MW.engine.call<any>({ op: 'fit', indices: k, type, crit: MW.state.opts.crit })); r.fit = q.fit; r.indices = q.indices; } } // removed regions stay out (also All inside boundary / fitted geometry)
    if (keep?.length) { const u = unionIndices(r.indices, MW.minusRemoved(keep)); if (u.length > r.indices.length) { const q = await MW.busy(MW.engine.call<any>({ op: 'fit', indices: u, type, crit: MW.state.opts.crit, params: MW.extractParams(type) })); r.fit = q.fit; r.indices = q.indices; } }
    MW.state.preview = { ...pv, fit: r.fit, indices: r.indices, grown: base, bandUsed: r.band, seed: fill ? grown : undefined, filled: r.filled, raised: fill ? r.raised : undefined, contour: fill ? r.contour : undefined, islands: fill ? r.islands : undefined, zone };
    await MW.keepVisiblePreview();
    if (!MW.state.preview) return;
    MW.attachSurfaceIslands();
    if (MW.islSel >= (MW.state.preview.islands?.length ?? 0)) MW.islSel = -1;
    const shown = MW.state.preview;
    const x = MW.state.opts.ex, extra = [x.inset > 0 ? tt('exclusion distance {0} mm', x.inset) : '', x.angleOn ? tt('normal angle ≤ {0}°{1}', x.angleDeg, r.fit.nfRemoved ? ` (−${r.fit.nfRemoved})` : '') : '', x.outlierOn ? tt('outliers > {0} × RMS removed', x.outlierK) : tt('no outlier removal')].filter(Boolean).join(' · ');
    if (fill) MW.status(tt('Inside outer boundary: {0} points (+{1} on bumps/rims), flatness {2} mm.', shown.indices.length, r.filled ?? 0, MW.fmt(shown.fit.form, 4)) + ' ' + extra + (r.raised?.length ? ' · ' + (MW.state.opts.fill.exRaised ? tt('Raised features excluded: {0} points (magenta).', r.raised.length) : tt('Raised features (magenta) included: {0} points – “Exclude raised” drops them.', r.raised.length)) : ''));
    else MW.status(tt('{0} points', shown.indices.length) + ' · ' + extra);
  } catch (e: any) { MW.toast(tt('Fit failed: {0}', e.message)); }
}

/** Boundary from “Fitted geometry”: ONE zone around the analytic fitted shape. Cylinder: radius ± band over the axial
 *  extent of the points, full 360° (0.27). Cone: the same shell over the frustum the mesh covers, not the selected patch;
 *  open ends stay at that mesh/CAD limit (the apex is not invented past the scan). Sphere: the complete spherical shell.
 *  The exclusion distance shortens (+) / extends (−) a cylinder or cone at its ends. */
MW.geomZoneExtract = async function geomZoneExtract(fit: FitResult, indices: Uint32Array, seed: Vec3 | undefined, band: number | undefined, x: { k: number; angleOn: boolean; angleDeg: number; inset: number }, crit?: FitCrit) {
  const b = band ?? REEX_DEFAULT.maxDist; // 0.39: Standard-Suchabstand (Optionen › Extraktion, 1 mm)
  // Cone: axial extent is the mesh frustum of the fit, not the selected patch. Sphere is already a full shell.
  const g = await MW.busy(MW.engine.call<any>({ op: 'reex', fit, indices, seedPts: seed ? [seed] : [],
    params: { maxDist: b, sigma: x.k > 0 ? x.k : 3, sigmaOn: x.k > 0, angleOn: x.angleOn, maxAngleDeg: x.angleDeg, margin: -x.inset, iterations: 3, fullGeom: fit.type === 'Kegel' || fit.type === 'Kugel' }, ...(crit ? { crit, formBy: true } : {}) }));
  return { fit: g.fit as FitResult, indices: g.indices as Uint32Array, band: b, zone: g.region as import('../core/reextract').SearchRegion };
}

MW.extractLive = function extractLive() { window.clearTimeout(MW.exTimer); MW.flashUpdated('#ctx-panel', true); MW.exTimer = window.setTimeout(() => { MW.applyExtract().then(() => { MW.renderAll(); MW.flashUpdated('#ctx-panel'); }); }, 250); }

/** short visual confirmation that a parameter change was applied to the preview NOW (pending = computing) */
MW.flashUpdated = function flashUpdated(sel: string, pending = false) {
  const host = document.querySelector<HTMLElement>(sel); if (!host) return;
  host.querySelector('.upd-flash')?.remove(); const b = document.createElement('span'); b.className = 'upd-flash' + (pending ? ' pending' : '');
  b.textContent = pending ? '⟳ ' + tt('updating preview…') : '✓ ' + tt('preview updated'); host.appendChild(b);
  if (!pending) window.setTimeout(() => b.remove(), 1800);
}

/** Drop hidden back faces and clipped vertices from the preview, then refit. No-op when the interior view is off, so stored fits stay put. */
MW.keepVisiblePreview = async function keepVisiblePreview() {
  const pv = MW.state.preview;
  if (!pv || !MW.viewer.restrictsPicking()) return;
  if (pv.fit.nurbs || pv.method === 'Konstruiert' || pv.role === 'soll' || pv.fit.type === 'Abstand' || pv.fit.type === 'Winkel') return;
  const vis = MW.viewer.visibleOf(pv.indices);
  let aux = pv.aux;
  if (aux) {
    const av = MW.viewer.visibleOf(aux.indices);
    if (av.length !== aux.indices.length) aux = { ...aux, indices: av };
  }
  if (vis.length === pv.indices.length && aux === pv.aux) return;
  if (vis.length < (pv.fit.type === 'Punkt' ? 1 : 3)) { MW.state.preview = null; MW.status(tt('No visible points on this surface.')); return; }
  try {
    const inPlane = pv.fit.type === 'Kreis' || pv.fit.type === 'Langloch' || pv.fit.type === 'Linie';
    const q = await MW.busy(MW.engine.call<any>({ op: 'fit', indices: vis, type: pv.fit.type, crit: MW.state.opts.crit, plane: inPlane ? aux?.plane : undefined }));
    if (MW.state.preview !== pv) return;
    const indices = q.indices instanceof Uint32Array ? q.indices : Uint32Array.from(q.indices as ArrayLike<number>);
    MW.state.preview = { ...pv, fit: q.fit, indices, aux };
  } catch { if (MW.state.preview === pv) { MW.state.preview = null; MW.status(tt('No visible points on this surface.')); } }
};

/** Second Auto click: a selected plane plus a wall is a circle, slot or line in that plane, in either order. */
MW.combineAutoClick = async function combineAutoClick(pv: Preview, h: Hit): Promise<boolean> {
  let g: { fit: { type: string; normal: number[] }; aux?: unknown };
  try {
    g = await MW.busy(MW.engine.call<any>({ op: 'grow', tri: h.tri, point: h.point, maxAngleDeg: MW.state.opts.maxAngleDeg, radius: MW.state.opts.radius, type: 'auto', seedR: MW.state.opts.pick }));
  } catch { return false; }
  const pvPlane = pv.fit.type === 'Ebene' && !pv.aux;
  const gPlane = g.fit.type === 'Ebene' && !g.aux;
  const parallel = pvPlane && gPlane && Math.abs(pv.fit.normal[0] * g.fit.normal[0] + pv.fit.normal[1] * g.fit.normal[1] + pv.fit.normal[2] * g.fit.normal[2]) > 0.85;
  if (parallel) return false;
  let planeTri: number, planePoint: Vec3, wallTri: number, wallPoint: Vec3;
  if (pvPlane && !gPlane) { planeTri = pv.hit!.tri; planePoint = pv.hit!.point; wallTri = h.tri; wallPoint = h.point; }
  else if (!pvPlane && pv.aux && gPlane) { planeTri = h.tri; planePoint = h.point; wallTri = pv.hit!.tri; wallPoint = pv.hit!.point; }
  else if (pvPlane && gPlane) {
    const auxFirst = pv.indices.length >= ((g as { indices?: Uint32Array }).indices?.length ?? 0);
    planeTri = auxFirst ? pv.hit!.tri : h.tri; planePoint = auxFirst ? pv.hit!.point : h.point;
    wallTri = auxFirst ? h.tri : pv.hit!.tri; wallPoint = auxFirst ? h.point : pv.hit!.point;
  } else return false;
  try {
    const r = await MW.busy(MW.engine.call<any>({ op: 'curvePair', planeTri, planePoint, wallTri, wallPoint, maxAngleDeg: MW.state.opts.maxAngleDeg, seedR: MW.state.opts.pick }));
    MW.regionOps.push('add'); MW.regionSnaps.push(pv);
    MW.state.preview = { fit: r.fit, indices: r.indices, candidates: [], method: 'Klick', hit: { tri: wallTri, point: wallPoint, normal: h.normal },
      aux: { plane: r.aux.plane, indices: r.aux.indices, source: tt('selected auxiliary plane') } };
    MW.status(tt('Recognised: {0}. It lies in the selected auxiliary plane ({1} wall points).', typeName(r.fit.type), r.indices.length));
    await MW.keepVisiblePreview();
    return true;
  } catch { return false; }
};

MW.addPlaneRegion = async function addPlaneRegion(h: Hit) {
  const pv = MW.state.preview!, type = pv.fit.type as GeomType, keep = pv.indices;
  try {
    const g = await MW.busy(MW.engine.call<any>({ op: 'grow', tri: h.tri, point: h.point, maxAngleDeg: MW.state.opts.maxAngleDeg, radius: MW.state.opts.radius, type, seedR: MW.state.opts.pick }));
    const regions = [...MW.baseRegions(pv), g.indices as Uint32Array];
    await MW.refitRegions(regions, pv.hit, type); MW.regionOps.push('add'); MW.regionSnaps.push(pv);
    if (MW.extractActive()) await MW.applyExtract(keep); else await MW.ensureKeep(keep);
    MW.status(tt('{0} from {1} regions: {2} points, form {3} mm.', typeName(type), regions.length, MW.state.preview!.indices.length, MW.fmt(MW.state.preview!.fit.form, 4)));
  } catch (e: any) { MW.status(tt('No geometry found: {0}', e.message)); }
  await MW.keepVisiblePreview();
  MW.renderAll();
}

/** 0.39: Add Region bei Kreis/Langloch – neue Wand in der bestehenden Hilfsebene, vereinigt, neu gefittet */
MW.addAuxRegion = async function addAuxRegion(h: Hit) {
  const pv = MW.state.preview!; const type = pv.fit.type as 'Kreis' | 'Langloch';
  try {
    const r = await MW.busy(MW.engine.call<any>({ op: 'auxMerge', tri: h.tri, point: h.point, maxAngleDeg: MW.state.opts.maxAngleDeg, seedR: MW.state.opts.pick, type, plane: pv.aux!.plane, indices: pv.indices } as any));
    MW.regionOps.push('add'); MW.regionSnaps.push(pv);
    const idx = unionIndices(r.indices as Uint32Array, pv.indices);
    MW.state.preview = { ...pv, fit: r.fit, indices: idx };
    await MW.keepVisiblePreview();
    MW.status(tt('{0} from {1} regions: {2} points, form {3} mm.', typeName(type), MW.regionOps.filter((x) => x === 'add').length + 1, r.indices.length, MW.fmt(r.fit.form, 4)));
  } catch (e: any) { MW.status(tt('No geometry found: {0}', e.message)); }
  MW.renderAll();
}

MW.ensureKeep = async function ensureKeep(keep: Uint32Array) {
  const pv = MW.state.preview; if (!pv) return;
  const u = unionIndices(pv.indices, MW.minusRemoved(keep));
  if (u.length === pv.indices.length) return;
  const q = await MW.busy(MW.engine.call<any>({ op: 'fit', indices: u, type: pv.fit.type, crit: MW.state.opts.crit }));
  MW.state.preview = { ...pv, fit: q.fit, indices: q.indices };
}

MW.refitRegions = async function refitRegions(regions: Uint32Array[], hit?: Hit, type: GeomType = (MW.state.preview?.fit.type as GeomType) ?? 'Ebene') {
  const set = new Set<number>(); for (const r of regions) for (const v of r) set.add(v);
  const idx = MW.minusRemoved(Uint32Array.from(set).sort());
  const r = await MW.busy(MW.engine.call<any>({ op: 'fit', indices: idx, type }));
  MW.state.preview = { fit: r.fit, indices: r.indices, candidates: [], method: 'Klick', hit, regions: regions.length > 1 || MW.removedSets.length ? regions : undefined };
}

/** Seed area feedback: the triangles inside the pick circle at the click/tap (desktop shows it on hover already; on
 *  touch devices it is the only feedback where the region starts) – stays until the next hover/tap or the preview ends. */
MW.seedFeedback = function seedFeedback(h: Hit) {
  if (!showPickRing(MW.state.opts.side === 'soll')) { MW.viewer.showCursor(null, 1); MW.canvas.style.cursor = 'default'; return; }
  if (MW.state.mode?.kind === 'fit' && MW.state.mode.method === 'Klick') { MW.lastHit = h; MW.viewer.showCursor(h, MW.pickR(), true); }
}

MW.previewByClickAs = async function previewByClickAs(h: Hit, t: GeomType | 'auto') {
  const m = MW.state.mode as FitMode; const old = m.type; m.type = t; await MW.previewByClick(h); m.type = old;
}

MW.previewFromBrush = async function previewFromBrush() {
  if (!MW.state.brushMask || !MW.state.brushCount) { MW.status('Mark an area with the brush first.'); return; }
  const idx = new Uint32Array(MW.state.brushCount); let k = 0;
  MW.state.brushMask.forEach((v, i) => { if (v) idx[k++] = i; });
  if ((MW.state.mode as FitMode).type === 'Freiformfläche') { await MW.previewNurbs({ indices: idx }, 'Pinsel'); return; }
  try {
    const aux = MW.state.preview?.aux, asked = (MW.state.mode as FitMode).type;
    const ref = typeof MW.state.opts.aux === 'number' ? MW.state.features.find((f) => f.id === MW.state.opts.aux) : undefined;
    const plane = aux?.plane ?? ref?.measured;
    const type = aux && asked === 'auto' ? MW.state.preview!.fit.type : asked;
    const r = await MW.busy(MW.engine.call<any>({ op: 'fit', indices: idx, type, plane }));
    const kept = plane ? { plane, indices: aux?.indices ?? new Uint32Array(0), source: ref ? ref.name : (aux?.source ?? ''), refId: ref?.id ?? aux?.refId, locked: true, bandSide: aux?.bandSide } : aux;
    MW.state.preview = { fit: r.fit, indices: idx, candidates: r.candidates, method: 'Pinsel', aux: kept };
  } catch (e: any) {
    const asked = (MW.state.mode as FitMode).type;
    if (asked === 'Kreis' || asked === 'Langloch' || asked === 'Linie' || asked === 'Zylinder') {
      MW.state.preview = { fit: { type: asked, center: [0, 0, 0], normal: [0, 0, 1], direction: [1, 0, 0], radius: 0.01, length: 0.01, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: idx.length }, indices: idx, candidates: [], method: 'Pinsel', needsPlane: true };
      MW.status(tt('Wall points kept ({0}). Choose an existing plane as the auxiliary plane.', idx.length));
    } else MW.status(tt('Fit failed: {0}', e.message));
  }
  MW.renderAll();
}


MW.refitPreview = async function refitPreview(t: GeomType | 'auto') {
  const p = MW.state.preview; if (!p || p.method === 'Konstruiert') return;
  if (p.cadFace != null && p.cadPoint) {
    const face0 = cad.faces[p.cadFace];
    const found = nominalOnCad(MW.cadTessFaces(), p.cadFace, p.cadPoint, t, MW.edgeTol(MW.lastNominalTouch));
    const face = found ? cad.faces[found.id] : face0;
    let nom = found?.pick ?? null;
    if (t === 'Freiformfläche' && face && (!nom || nom.freeform)) { try { const tess = face.res?.tess ?? face.tess; nom = { fit: MW.freeformNominal(tess.positions, tess.normals) }; } catch (e: any) { MW.status(tt('Freeform nominal failed: {0}', e.message)); return; } }
    if (!nom || nom.freeform || !face) { MW.status(tt('No {0} on this CAD face ({1}).', t === 'auto' ? tt('matching feature') : typeName(t), face?.type ?? '')); return; }
    const auxPlane = attachCadAux(MW.state.opts.side, nom.fit.type, nom.aux);
    const markFace = nominalHighlightsFace(nom.fit.type);
    MW.state.preview = { ...p, fit: nom.fit, loops: markFace ? MW.faceLoopsOf(face) : undefined, aux: auxPlane ? { plane: auxPlane, indices: new Uint32Array(0), source: tt('From CAD') } : undefined, role: MW.state.opts.side, cadFace: face.id };
    cadHighlight(markFace ? face.id : -1);
    MW.renderAll(); return;
  }
  if (t === 'Linienzug') { MW.status(tt('A polyline has no nominal on the polygon model. Use From CAD, or derive it in Analyze.')); return; }
  if (t === 'Freiformfläche') { await MW.previewNurbs(p.method === 'Klick' && p.hit ? { hit: p.hit } : { indices: p.indices }, p.method); return; }
  if (p.hit && t === 'auto' && p.method === 'Klick') { const m = MW.state.mode; await MW.previewByClickAs(p.hit, 'auto'); void m; return; }
  if (p.hit && (t === 'Kreis' || t === 'Langloch') && MW.state.opts.aux !== 'none' && !p.indices.length) {
    try { await MW.previewWithAux(p.hit, t); } catch (e: any) { MW.status(tt('Auxiliary plane: {0}', e.message)); }
    MW.renderAll(); return;
  }
  try {
    // Type change refits the points Smart Detect already picked. It does not grow a new region.
    const src = p.indices.length ? p.indices : (p.grown ?? p.indices);
    const curve = t === 'Kreis' || t === 'Langloch' || t === 'Linie' || t === 'Zylinder';
    const ref = curve && typeof MW.state.opts.aux === 'number' ? MW.state.features.find((f) => f.id === MW.state.opts.aux) : undefined;
    const plane = ref?.measured ?? (curve && p.aux?.locked ? p.aux.plane : undefined);
    const r = await MW.busy(MW.engine.call<any>({ op: 'fit', indices: src, type: t, plane }));
    const aux = plane ? { plane, indices: p.aux?.indices ?? new Uint32Array(0), source: ref?.name ?? p.aux?.source ?? '', refId: ref?.id ?? p.aux?.refId, locked: true as const, bandSide: p.aux?.bandSide } : undefined;
    MW.state.preview = { ...p, needsPlane: undefined, aux, zone: undefined, fit: r.fit, indices: src, grown: p.grown ?? src, candidates: r.candidates.length ? r.candidates : p.candidates };
    MW.attachSurfaceIslands();
    MW.status(plane ? tt('Refitted as {0} on the auxiliary plane.', typeName(r.fit.type)) : tt('Refitted as {0}.', typeName(r.fit.type)));
  } catch (e: any) {
    const curve = t === 'Kreis' || t === 'Langloch' || t === 'Linie' || t === 'Zylinder';
    if (curve && p.indices.length) {
      MW.state.preview = { ...p, fit: { ...p.fit, type: t as GeomType, radius: p.fit.radius ?? 0.01, direction: p.fit.direction ?? [1, 0, 0], length: p.fit.length ?? 0.01, n: p.indices.length }, needsPlane: true, aux: undefined };
      MW.status(tt('Wall points kept ({0}). Choose an existing plane as the auxiliary plane.', p.indices.length));
    } else MW.status(tt('Fit failed: {0}', e.message));
  }
  MW.renderAll();
}


MW.confirmNominal = async function confirmNominal() {
  if (!(MW.state.preview?.role === 'soll' || MW.state.preview?.cadFace != null)) {
    const h = MW.hoverNominal;
    if (h?.cadId != null && h.cadPoint) await MW.previewFromCad({ id: h.cadId, p: h.cadPoint });
  }
  if (MW.state.preview?.role === 'soll' || MW.state.preview?.cadFace != null) { MW.commitPreview(); return; }
  MW.status(tt('Click the CAD model first, then confirm.'));
}

MW.commitNominal = function commitNominal(p: Preview) {
  const t = p.fit.type;
  const n = (MW.state.typeCount[t] ?? 0) + 1;
  MW.checkpoint(tt('Create {0}', `${typeName(t)} ${n}`));
  MW.state.typeCount[t] = n;
  const f: FeatureView = {
    id: MW.state.nextId++, name: `${typeName(t)} ${n}`, type: t, pointCount: 0, method: '' as FeatureView['method'],
    color: MW.state.colorMode === 'uniform' ? MW.state.uniformColor : MW.PALETTE[MW.state.features.length % MW.PALETTE.length], indices: new Uint32Array(0),
  };
  const node = asNode(f);
  const keptAux = attachCadAux('soll', t, p.aux?.plane);
  node.soll = { source: 'cad', fit: { ...p.fit, residuals: undefined }, method: 'aus CAD', faceId: p.cadFace, faceIds: p.cadIds, seed: p.cadSeed, loops: p.loops?.map((L) => L.map((q) => [...q] as Vec3)), extent: p.extent === 'full' ? 'full' : 'trimmed', aux: keptAux ? { plane: keptAux, source: 'aus CAD' } : undefined, orient: defaultOrient(p.fit.type) };
  MW.state.features.push(node); MW.touchProject();
  MW.seedNominalControls(node);
  MW.state.sel = [node.id]; MW.state.selControl = null; MW.state.addFeat = node.id;
  MW.stayAfterConfirm();
  MW.renderAll();
  const row = document.querySelector<HTMLElement>(`#tree [data-fid="${node.id}"]`);
  row?.classList.add('flash'); row?.scrollIntoView({ block: 'nearest' });
  MW.toast(`✔ ${tt('{0} created', node.name)} (${tt('nominal')} · ${tt('From CAD')})`);
}

const CURVE_EXTRACT = new Set(['Kreis', 'Langloch', 'Linie', 'Linienzug']);

/** Triangles of the CAD faces this nominal came from. The extract follows them, in the active alignment. */
function faceMeshOf(f: FeatureView): { positions: Float32Array; indices: Uint32Array } | null {
  const soll = f.soll as { faceId?: number; faceIds?: number[] } | undefined;
  const ids = soll?.faceIds?.length ? soll.faceIds : soll?.faceId != null ? [soll.faceId] : [];
  const parts: { p: ArrayLike<number>; ix: ArrayLike<number> }[] = [];
  let nv = 0, nt = 0;
  for (const id of ids) {
    const face = cad.faces[id] as { dropped?: boolean; tess?: { positions?: ArrayLike<number>; indices?: ArrayLike<number> }; res?: { tess?: { positions?: ArrayLike<number>; indices?: ArrayLike<number> } } } | undefined;
    if (!face || face.dropped) continue;
    const tess = face.res?.tess ?? face.tess;
    const p = tess?.positions, ix = tess?.indices;
    if (!p || !ix || ix.length < 3 || p.length < 9) continue;
    parts.push({ p, ix });
    nv += Math.floor(p.length / 3);
    nt += Math.floor(ix.length / 3);
  }
  if (!parts.length || nt > 400000 || nv < 3) return null;
  if (parts.length === 1 && parts[0].p instanceof Float32Array && parts[0].ix instanceof Uint32Array) {
    return { positions: parts[0].p, indices: parts[0].ix };
  }
  const positions = new Float32Array(nv * 3);
  const indices = new Uint32Array(nt * 3);
  let vp = 0, ip = 0, base = 0;
  for (const part of parts) {
    const count = Math.floor(part.p.length / 3);
    positions.set(part.p instanceof Float32Array ? part.p : Float32Array.from(part.p), vp);
    for (let i = 0; i < part.ix.length; i++) indices[ip + i] = part.ix[i] + base;
    vp += count * 3; ip += part.ix.length; base += count;
  }
  return { positions, indices };
}

MW.measuredExtractOpts = function measuredExtractOpts(f: FeatureView) {
  const saved = (f as { extract?: { maxDist?: number; maxAngleDeg?: number; angleOn?: boolean; sigma?: number; sigmaOn?: boolean; margin?: number; band?: number; ring?: number; minPoints?: number; planeMode?: string; planeId?: number; orient?: string } }).extract;
  const mode = saved?.planeMode === 'ring' || saved?.planeMode === 'plane' ? saved.planeMode : 'auto';
  const fromSoll = f.soll?.orient === 'inner' || f.soll?.orient === 'outer' ? f.soll.orient : saved?.orient === 'outer' ? 'outer' : saved?.orient === 'inner' ? 'inner' : defaultOrient(f.soll?.fit?.type ?? f.type);
  return {
    maxDist: saved?.maxDist ?? 2, maxAngleDeg: saved?.maxAngleDeg ?? 20, angleOn: saved?.angleOn !== false,
    sigma: saved?.sigma ?? 3, sigmaOn: saved?.sigmaOn !== false,
    margin: saved?.margin ?? 0, band: saved?.band ?? 1.5, ring: saved?.ring ?? 2, minPoints: saved?.minPoints ?? 12,
    planeMode: mode as 'auto' | 'ring' | 'plane', planeId: saved?.planeId ?? 0, orient: fromSoll as 'inner' | 'outer',
  };
};

function sideOpt(opt: { maxDist: number; maxAngleDeg: number; band: number; ring: number; orient: 'inner' | 'outer' }): CurveSideOpt {
  return { maxDist: opt.maxDist, band: opt.band, ring: opt.ring, maxAngleDeg: opt.maxAngleDeg, orient: opt.orient };
}

function chosenPlane(id: number): import('../core/fit').FitResult | null {
  const host = MW.state.features.find((g) => g.id === id);
  const pl = host?.measured?.type === 'Ebene' ? host.measured : host?.soll?.fit?.type === 'Ebene' ? host.soll.fit : null;
  return pl ?? null;
}

MW.extractActualFromNominal = async function extractActualFromNominal(f: FeatureView, quiet = false, silent = false): Promise<boolean> {
  const fit = f.soll?.fit;
  if (!fit) { if (!silent) MW.toast(tt('This feature has no nominal geometry.')); return false; }
  if (!MW.state.data || !MW.viewer.model) { if (!silent) MW.toast(tt('Load a polygon scan first, then align it to the CAD model.')); return false; }
  const opt = MW.measuredExtractOpts(f);
  const curve = CURVE_EXTRACT.has(fit.type);
  let aux = f.soll!.aux?.plane ?? null;
  if (curve && opt.planeMode === 'plane') {
    aux = chosenPlane(opt.planeId);
    if (!aux) { if (!silent) MW.toast(tt('Choose an existing plane.')); return false; }
  }
  try {
    MW.jobCancel = false;
    progressBegin(tt('Extract'));
    await progressPaint();
    if (MW.jobCancel || progressCancelled()) throw new Error('Cancelled');
    const searchDist = opt.maxDist;
    const params = nominalReexParams(fit, searchDist);
    params.maxAngleDeg = opt.maxAngleDeg;
    params.angleOn = opt.angleOn;
    params.sigma = opt.sigma;
    params.sigmaOn = opt.sigmaOn;
    params.margin = curve && opt.planeMode === 'ring' ? Math.max(opt.margin, MW.state.opts.ring?.width ?? 2) : opt.margin;
    const seedPts = f.soll!.seed?.length ? f.soll!.seed : [fit.center];
    const loops = loopsForSearch(f.soll?.loops, seedPts);
    if (loops?.length) params.faceLoops = loops;
    const mesh = curve ? null : faceMeshOf(f);
    if (mesh) { params.facePos = mesh.positions; params.faceIdx = mesh.indices; }
    const pose = ((MW.alignPose as number[] | undefined)?.length === 16 ? MW.alignPose : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]).slice();
    const ask = () => MW.engine.call<any>({
      op: 'reex', fit, indices: new Uint32Array(0), params, seedPts, matrix: pose, auxPlane: aux,
    });
    const cancelled = (e: unknown) => /cancel/i.test(String((e as { message?: string })?.message ?? e));
    let r: { indices: ArrayLike<number>; fit: FitResult; searched?: number; removedAngle?: number; removedSigma?: number; removedDist?: number; short?: boolean } | null = null;
    try { r = await ask(); }
    catch (e) { if (cancelled(e)) throw e; }
    if (!r?.indices) {
      if (!silent) MW.toast(tt('Too few scan points within the max distance and max angle. Increase them, or check the alignment.'));
      return false;
    }
    const localBuf = MW.viewer.model.geometry.getAttribute('position').array as Float32Array;
    const atPoint = (i: number): [number, number, number] => {
      const x = localBuf[3 * i], y = localBuf[3 * i + 1], z = localBuf[3 * i + 2];
      if (!pose) return [x, y, z];
      return [
        pose[0] * x + pose[4] * y + pose[8] * z + pose[12],
        pose[1] * x + pose[5] * y + pose[9] * z + pose[13],
        pose[2] * x + pose[6] * y + pose[10] * z + pose[14],
      ];
    };
    const idx = Array.from(r.indices as ArrayLike<number>);
    const band = curve && opt.planeMode === 'ring' ? Math.max(opt.band, MW.state.opts.ring?.width ?? 2) : opt.band;
    const side = sideOpt({ ...opt, band });
    const featIdx = idx;
    const planeIdx: number[] = [];
    if (curve) {
      const axis = fit.normal?.length === 3 ? fit.normal : [0, 0, 1];
      const ax = Math.hypot(axis[0], axis[1], axis[2]) || 1;
      const nx = axis[0] / ax, ny = axis[1] / ax, nz = axis[2] / ax;
      for (let k = 0; k < idx.length; k++) {
        const i = idx[k], p = atPoint(i);
        const dx = p[0] - fit.center[0], dy = p[1] - fit.center[1], dz = p[2] - fit.center[2];
        const t = dx * nx + dy * ny + dz * nz;
        const radial = Math.hypot(dx - t * nx, dy - t * ny, dz - t * nz);
        if (Math.abs(t) <= side.ring && Math.abs(radial - (fit.radius ?? 0)) <= side.band) planeIdx.push(i);
      }
    }
    const pts = curve ? featIdx.map((i) => atPoint(i)) : [];
    const planePts = planeIdx.map((i) => atPoint(i));
    let measured = { ...r.fit, residuals: undefined, type: fit.type };
    const enough = !curve || featIdx.length >= opt.minPoints;
    if (curve && aux && enough && pts.length >= 3) {
      try {
        measured = { ...refitMeasuredCurve(fit, pts, aux), residuals: undefined };
        f.aux = { plane: aux, pointCount: planePts.length, source: opt.planeMode === 'plane' ? tt('Existing plane') : opt.planeMode === 'ring' ? tt('Ring') : tt('Auto (nearby points)') };
      } catch { /* keep the extraction fit when the support plane cannot be determined */ }
    } else if (f.soll!.aux) f.aux = { plane: f.soll!.aux.plane, pointCount: 0, source: tt('From CAD') };
    MW.extractMiss = [] as string[];
    if (curve && featIdx.length < opt.minPoints) MW.extractMiss.push(tt('No points found for feature points'));
    if (curve && !planeIdx.length) MW.extractMiss.push(tt('No points found for the support plane'));
    if (MW.jobCancel || progressCancelled()) throw new Error('Cancelled');
    const short = !!r.short || featIdx.length < opt.minPoints;
    (f as { extractStats?: { searched: number; removedAngle: number; removedSigma: number; removedDist: number; kept: number; short?: boolean } }).extractStats = {
      searched: r.searched ?? featIdx.length, removedAngle: r.removedAngle ?? 0, removedSigma: r.removedSigma ?? 0, removedDist: r.removedDist ?? 0, kept: featIdx.length, short,
    };
    if (short) {
      if (!silent) MW.toast(tt('Extract kept {0} points (need at least {1}). Search {2}, angle removed {3}, sigma removed {4}, distance removed {5}. Loosen a filter and extract again.', featIdx.length, opt.minPoints, r.searched ?? featIdx.length, r.removedAngle ?? 0, r.removedSigma ?? 0, r.removedDist ?? 0));
      // A short filtered set is not a fit, and it does not replace a previous one.
      if (r.short || featIdx.length < 3) { MW.renderAll(); return false; }
    }
    if (!quiet) MW.checkpoint(tt('Extract {0}', f.name));
    if (enough) { f.measured = measured; if (fit.type !== 'Linienzug') f.type = f.measured!.type; (f as { alignId?: number }).alignId = MW.activeAlign ?? 0; }
    const used = Uint32Array.from(featIdx.length ? featIdx : []);
    f.indices = used; f.src = used; f.pointCount = featIdx.length;
    f.method = 'aus Soll' as FeatureView['method']; (f as any).ist.source = 'extracted';
    MW.ptsCache.delete(f.id);
    MW.state.usedPts.add(f.id);
    (f as { supportIdx?: Uint32Array }).supportIdx = Uint32Array.from(planeIdx);
    MW.refreshNominals?.(f);
    const gap = enough ? radiusGap(fit.radius, measured.radius ?? f.measured?.radius) : null;
    if (!silent) MW.toast(gap != null
      ? tt('{0}: measured radius {1} mm is {2} mm off the nominal {3} mm.', f.name, (measured.radius ?? f.measured?.radius ?? 0).toFixed(2), gap.toFixed(2), (fit.radius ?? 0).toFixed(2))
      : tt('{0}: measured extracted ({1} points).', f.name, f.pointCount));
    MW.renderAll(); MW.scheduleAutosave();
    return true;
  } catch (e: any) {
    const m = String(e?.message ?? e);
    if (!silent) MW.toast(m.includes('Too few') ? tt('Too few scan points within the max distance and max angle. Increase them, or check the alignment.') : tt('Extract failed: {0}', m));
    return false;
  } finally { progressEnd(); }
};

MW.previewExtraction = async function previewExtraction(f: FeatureView) {
  const fit = f.soll?.fit;
  if (!fit || !MW.state.data || !MW.viewer.model) { MW.extractPreview = null; MW.extractMiss = []; MW.renderScene(); return; }
  const opt = MW.measuredExtractOpts(f);
  const geo = MW.viewer.model.geometry;
  const local = geo.getAttribute('position').array as Float32Array;
  const n = (local.length / 3) | 0;
  const step = Math.max(1, Math.floor(n / 25000));
  const sample: number[] = [];
  for (let i = 0; i < n; i += step) sample.push(i);
  const pose = MW.alignPose as number[] | undefined;
  const moved = pose && pose.length === 16 && (Math.abs(pose[0] - 1) > 1e-12 || Math.abs(pose[5] - 1) > 1e-12 || Math.abs(pose[10] - 1) > 1e-12 || Math.abs(pose[12]) > 1e-12 || Math.abs(pose[13]) > 1e-12 || Math.abs(pose[14]) > 1e-12);
  const world = moved ? new Float32Array(local.length) : local;
  if (moved && pose) {
    for (const i of sample) {
      const x = local[3 * i], y = local[3 * i + 1], z = local[3 * i + 2];
      world[3 * i] = pose[0] * x + pose[4] * y + pose[8] * z + pose[12];
      world[3 * i + 1] = pose[1] * x + pose[5] * y + pose[9] * z + pose[13];
      world[3 * i + 2] = pose[2] * x + pose[6] * y + pose[10] * z + pose[14];
    }
  }
  const nrm = (geo.getAttribute('normal')?.array as ArrayLike<number> | undefined) ?? null;
  const split = splitCurveIndices(fit, world, nrm, sample, sideOpt(opt));
  if (MW.dialogCurve !== f.id || MW.pointsClosed) return;
  MW.extractPreview = { id: f.id, feat: Uint32Array.from(split.feat.slice(0, 8000)), plane: Uint32Array.from(split.plane.slice(0, 8000)) };
  MW.extractMiss = [];
  if (!split.feat.length) MW.extractMiss.push(tt('No points found for feature points'));
  if (!split.plane.length) MW.extractMiss.push(tt('No points found for the support plane'));
  const hint = document.getElementById('ex-hint');
  if (hint) hint.textContent = MW.extractMiss.join(' · ');
  MW.renderScene();
};

MW.extractSelectedMeasured = async function extractSelectedMeasured() {
  const eligible = MW.state.features.filter((f) => MW.state.sel.includes(f.id) && f.soll?.fit);
  const skipped = MW.state.sel.filter((id) => !eligible.some((f) => f.id === id)).length;
  if (!eligible.length) { MW.toast(tt('Select at least one nominal feature.')); return; }
  MW.checkpoint(tt('Extract'));
  let ok = 0, failed = 0;
  for (const f of eligible) { if (await MW.extractActualFromNominal(f, true, true)) ok++; else failed++; }
  MW.status(tt('Extract: {0} done, {1} failed, {2} skipped.', ok, failed, skipped));
  MW.toast(tt('Extract: {0} done, {1} failed, {2} skipped.', ok, failed, skipped));
  MW.renderAll();
};

MW.extractAllMeasured = async function extractAllMeasured() {
  const list = MW.state.features.filter((f) => f.soll?.fit);
  if (!list.length) { MW.toast(tt('Create nominal features from the CAD model first.')); return; }
  MW.checkpoint(tt('Extract all measured'));
  for (const f of list) await MW.extractActualFromNominal(f, true);
};

MW.commitConstruction = function commitConstruction(p: Preview) {
  const m = MW.state.mode as ConMode;
  const parents = m.refs.filter((id) => id != null).map((id) => MW.state.features.find((f) => f.id === id)).filter((f): f is FeatureView => !!f);
  const nominal = p.role === 'soll' || (p.role == null && constructionIsNominal(parents));
  const t = p.fit.type;
  const n = (MW.state.typeCount[t] ?? 0) + 1;
  MW.checkpoint(tt('Create {0}', `${typeName(t)} ${n}`));
  MW.state.typeCount[t] = n;
  const refs = m.refs.filter((x) => x != null) as number[];
  const f: FeatureView = {
    id: MW.state.nextId++, name: `${typeName(t)} ${n}`, type: t, pointCount: nominal ? 0 : 0, method: 'Konstruiert', alignId: MW.activeAlign ?? 0,
    color: MW.state.colorMode === 'uniform' ? MW.state.uniformColor : MW.PALETTE[MW.state.features.length % MW.PALETTE.length], indices: new Uint32Array(0), refs,
  };
  if (!nominal) f.measured = p.fit;
  const node = asNode(f);
  const dialogCon = featureBuilderHost(localStorage.getItem('mw3d-fb-layout')) === 'dialog';
  node.cons = { key: m.key, refs: [...refs], params: { ...m.params }, ...(dialogCon ? { side: nominal ? 'soll' as const : 'ist' as const } : {}) };
  if (t === 'Winkel') {
    const plane = (p.fit.normal ?? m.plane) as V3 | undefined;
    m.plane = plane;
    node.ang = { variant: angleVariantOf(m), supplement: angleVariantOf(m) === 'supplement', flip: !!m.flip, along: m.along, radius: m.radius, plane, planeId: m.planeId, leg: m.leg, sector: m.sector };
  }
  if (nominal) node.soll = { source: 'constructed', fit: { ...p.fit, residuals: undefined }, method: 'Konstruiert' };
  MW.state.features.push(node); MW.touchProject();
  if (t === 'Winkel') MW.syncAngleControl(node, angleVariantOf(node.ang));
  if (nominal) MW.seedNominalControls(node);
  MW.state.sel = [node.id]; MW.state.selControl = null; MW.state.addFeat = node.id;
  MW.stayAfterConfirm();
  MW.renderAll();
  MW.toast(`✔ ${tt('{0} created', node.name)} (${nominal ? tt('nominal') : tt('measured')} · ${tt('constructed')})`);
}

MW.commitPreview = function commitPreview() {
  const p = MW.state.preview; if (!p) return;
  if (p.needsPlane) { MW.status(tt('Choose an existing plane as the auxiliary plane.')); return; }
  if (p.method === 'Konstruiert' && MW.state.mode?.kind === 'con') { MW.viewer.showCursor(null, 1); MW.commitConstruction(p); return; }
  if (p.role === 'soll' && MW.state.mode?.kind !== 'dist') { MW.viewer.showCursor(null, 1); MW.commitNominal(p); return; }
  MW.viewer.showCursor(null, 1); // seed feedback ends with the preview
  const t = p.fit.type;
  const n = (MW.state.typeCount[t] ?? 0) + 1;
  MW.checkpoint(tt('Create {0}', `${typeName(t)} ${n}`));
  MW.state.typeCount[t] = n;
  const f: FeatureView = {
    id: MW.state.nextId++, name: `${typeName(t)} ${n}`, type: t, measured: p.fit, pointCount: p.indices.length,
    method: p.method, color: MW.state.colorMode === 'uniform' ? MW.state.uniformColor : MW.PALETTE[MW.state.features.length % MW.PALETTE.length], indices: p.indices, candidates: p.candidates, refs: p.refs,
    src: p.seed ?? p.indices, hit: p.hit,     fp: MW.defaultFp(), dev: p.dev, alignId: MW.activeAlign ?? 0,
  };
  if (f.fp) f.fp.crit = MW.state.opts.crit;
  if (f.fp && (t === 'Kreis' || t === 'Langloch' || t === 'Linie' || t === 'Linienzug')) {
    const ao = p.aux?.refId != null ? p.aux.refId : MW.state.opts.aux;
    if (ao === 'auto' || ao === 'ring' || ao === 'none' || typeof ao === 'number') f.fp.aux = ao;
  }
  if (p.auxFill) f.fp!.fill = { on: true, band: MW.state.opts.fill.band ?? 0, exRaised: MW.state.opts.fill.exRaised };
  if (p.grown || p.seed) { const x = MW.state.opts.ex; f.src = p.zone ? p.indices : (p.grown ?? p.seed!); f.fp!.k = 0; f.fp!.nf = { on: x.angleOn, angleDeg: x.angleDeg, maxPct: 100 };
    const zChoice = zoneSrcFor(t, MW.state.opts.ex.zoneSrc, !!p.aux);
    if (zChoice) { f.fp!.zoneSrc = zChoice; if (zChoice === 'geom') { f.fp!.zoneBand = p.bandUsed; f.fp!.inset = x.inset; f.src = p.grown ?? p.indices; } }
    if (MW.GEOM_ZONE.includes(t) && !p.aux) { const seals = (p.islands ?? []).filter((I) => I.drop || (I.kind === 'hole' && I.inc)).map((I) => ({ c: [...I.c], r: I.r })); if (seals.length) f.fp!.seals = seals; }
    if (t === 'Ebene') { f.fp!.inset = x.inset; if (MW.state.opts.fill.on) f.fp!.fill = { on: true, band: MW.state.opts.fill.band ?? 0, exRaised: MW.state.opts.fill.exRaised, islands: x.islands, isl: MW.state.opts.fill.isl.map((o) => ({ ...o, c: [...o.c] })) }; } }
  { const zChoice = zoneSrcFor(t, MW.state.opts.ex.zoneSrc, !!p.aux); if (zChoice && f.fp && !f.fp.zoneSrc) f.fp.zoneSrc = zChoice; }
  if (p.regions) f.hit = undefined; // Add region stays the chosen selection method
  if (p.cadFace != null) {
    f.cadFace = p.cadFace;
    if (p.loops?.length) f.soll = { source: 'cad', fit: { ...p.fit, residuals: undefined }, method: 'aus CAD', faceId: p.cadFace, loops: p.loops.map((L) => L.map((q) => [...q] as Vec3)) };
  }
  if (t === 'Ebene' && p.method !== 'Konstruiert' && p.indices.length >= 3 && MW.viewer.model?.geometry.index) { // 0.33: freeze the boundary of the final selection (union of regions, after islands)
    const g = MW.viewer.model.geometry;
    const seal: HoleSeal[] = (p.islands ?? []).filter((I) => I.drop || (I.kind === 'hole' && I.inc)).map((I) => ({ c: I.c as Vec3, r: I.r }));
    f.frozen = freezeBoundary(p.fit, g.getAttribute('position').array as Float32Array, g.index!.array as ArrayLike<number>, p.indices, seal) ?? undefined;
    if (f.frozen) { if (p.bandUsed) f.frozen.band = p.bandUsed; f.src = p.indices; f.frozenIdx = p.indices; f.hit = undefined; if (f.fp?.fill) f.fp.fill = { ...f.fp.fill, on: false }; } }
  // 0.38 (F11): other surface types with “Boundary from: Point selection” keep their creation point set as well – re-extraction
  // then works from it (stable, identical count on repeat) instead of growing from its own last result
  if (MW.GEOM_ZONE.includes(t) && !p.aux && p.method !== 'Konstruiert' && p.indices.length >= 3 && f.fp?.zoneSrc !== 'geom') {
    f.fp!.zoneSrc = 'points'; f.frozenIdx = Uint32Array.from(p.indices);
  }
  if (MW.state.mode?.kind === 'con') f.cons = { key: MW.state.mode.key, refs: p.refs!, params: { ...MW.state.mode.params } };
  if (p.aux) {
    f.aux = { plane: p.aux.plane, pointCount: p.aux.indices.length, source: p.aux.source, refId: p.aux.refId } as AuxPlane;
    f.auxIndices = p.aux.indices;
  }
  MW.state.features.push(asNode(f)); MW.touchProject(); // node + Ist (core/featuremodel.ts)
  if (f.soll?.fit && p.cadFace != null && p.role !== 'soll') MW.seedNominalControls(f);
  if (MW.state.opts.newDatum && !MW.state.features.some((g) => g.datum === MW.state.opts.newDatum)) MW.setDatum(f, MW.state.opts.newDatum);
  MW.state.opts.newDatum = '';
  MW.state.sel = [f.id]; MW.state.selControl = null; MW.state.addFeat = f.id;
  if (MW.state.mode?.kind === 'dist') { const m = MW.state.mode; if (!m.plane) MW.proposeDimPlane(false); f.dim = { comp: m.comp, height: m.height, along: m.along, labelAlong: m.labelAlong, plane: m.plane, planeId: m.planeId, ext1: m.ext1, ext2: m.ext2, extStart: m.extStart, extEnd: m.extEnd }; MW.state.labelOffsets.delete(-1); MW.state.labelOffsets.delete(-11);
    const parents = (p.refs ?? []).map((id) => MW.state.features.find((g) => g.id === id)).filter((g): g is FeatureView => !!g);
    if (constructionIsNominal(parents)) { f.soll = { source: 'constructed', fit: { ...p.fit, residuals: undefined }, method: 'Konstruiert' }; f.measured = undefined; f.pointCount = 0; }
    MW.refreshNominals(f); MW.syncDistanceControl(f, m.comp); MW.state.mode = { kind: 'dist', a: null, b: null, slot: 0, comp: m.comp }; }
  MW.stayAfterConfirm();
  MW.renderAll();
  const node = document.querySelector<HTMLElement>(`#tree [data-fid="${f.id}"]`);
  node?.classList.add('flash'); node?.scrollIntoView({ block: 'nearest' });
  MW.toast(`✔ ${tt('{0} created', f.name)} (${f.cons ? tt('constructed') : p.method === 'Konstruiert' ? MW.fmt(MW.distValue(p.fit, f.dim?.comp ?? '3D'), 3) + ' mm' : p.indices.length + ' ' + tt('points')})`);
}

/** Merkmal mit seinen Fit-Parametern neu berechnen (Extraktion + Fit) und alles Abhängige aktualisieren. */
MW.refitFeature = async function refitFeature(f: FeatureView, type: GeomType = f.type) {
  if (f.type === 'Abstand' || f.cons || f.derived) { MW.recomputeDistances(); MW.renderAll(); return; }
  const fp = (f.fp ??= MW.defaultFp());
  try {
    if (type === 'Freiformfläche') {
      const params = f.measured?.nurbs?.params ?? MW.state.nurbs;
      const seed = f.hit && f.method === 'Klick' ? { tri: f.hit.tri, point: f.hit.point, maxAngleDeg: fp.maxAngleDeg, radius: 0 } : undefined;
      const r = await MW.busy(MW.engine.call<any>({ op: 'nurbs', indices: seed ? undefined : f.src ?? f.indices, seed, params }));
      f.measured = r.fit; f.indices = r.indices; f.src = r.indices; f.dev = r.dev; f.aux = undefined; f.auxIndices = undefined;
      f.type = 'Freiformfläche'; f.pointCount = f.indices.length; MW.ptsCache.delete(f.id);
      MW.state.controls = MW.state.controls.filter((c) => !(c.featureIds[0] === f.id && !availableControls(f.type).includes(c.kind)));
      MW.recomputeDistances();
      const nb = r.fit.nurbs;
      MW.status(tt('{0} refitted: {1}×{2} control points, degree {3}, std. dev. {4} mm, surface profile {5} mm.', f.name, nb.surface.nu, nb.surface.nv, nb.surface.degU, MW.fmt(nb.std, 4), MW.fmt(r.fit.form, 4)));
      MW.renderAll(); MW.scheduleAutosave(); return;
    }
    let idx = f.src ?? f.indices, auxR: any = null;
    const curveFit = type === 'Kreis' || type === 'Langloch' || type === 'Linie' || type === 'Linienzug';
    const inPlane = curveFit && fp.aux !== 'none';
    if (f.hit && f.method === 'Klick' && type !== 'Linienzug') {
      if (inPlane) {
        // 0.32 fix: an existing aux plane is respected on refit – never re-detected elsewhere (assigned plane by id stays live)
        const keep = typeof fp.aux !== 'number' && f.aux?.plane ? { aux: f.aux, idx: f.auxIndices } : null;
        const ref = typeof fp.aux === 'number' ? MW.state.features.find((g) => g.id === fp.aux) : keep ? ({ measured: f.aux!.plane, name: f.aux!.source, id: f.aux!.refId } as any) : undefined;
        auxR = await MW.busy(MW.auxCall(f.hit.tri, f.hit.point, fp.maxAngleDeg, type, ref, fp.aux === 'ring' ? (fp.ring ??= { ...MW.state.opts.ring }) : undefined,
          fp.aux === 'auto' && fp.fill?.on ? { band: fp.fill.band, excludeRaised: !!fp.fill.exRaised } : null, { crit: fp.crit ?? 'lsq', formBy: true }));
        if (keep) { auxR.aux = { ...auxR.aux, plane: keep.aux.plane, indices: keep.idx ?? auxR.aux.indices }; auxR.source = keep.aux.source; auxR.refId = keep.aux.refId; } else auxR.source = ref ? ref.name : fp.aux === 'ring' ? tt(type === 'Kreis' ? 'ring zone (offset {0} mm, width {1} mm)' : 'band zone (offset {0} mm, width {1} mm)', fp.ring!.gap, fp.ring!.width) : tt('automatic (adjacent face)') + (fp.fill?.on ? ' · ' + tt('all inside boundary') : ''); auxR.refId = ref?.id;
      } else idx = (await MW.busy(MW.engine.call<any>({ op: 'grow', tri: f.hit.tri, point: f.hit.point, maxAngleDeg: fp.maxAngleDeg, radius: 0, type }))).indices;
    }
    if (auxR) {
      f.measured = auxR.fit; f.indices = auxR.indices; f.src = auxR.indices;
      f.aux = { plane: auxR.aux.plane, pointCount: auxR.aux.indices.length, source: auxR.source, refId: auxR.refId } as AuxPlane; f.auxIndices = auxR.aux.indices;
    } else if (curveFit && fp.aux !== 'none' && (f.aux?.plane || typeof fp.aux === 'number')) {
      const ref = typeof fp.aux === 'number' ? MW.state.features.find((g) => g.id === fp.aux) : undefined;
      const plane = ref?.measured?.type === 'Ebene' ? ref.measured : f.aux?.plane;
      if (!plane) throw new Error('Choose an existing plane.');
      const r = await MW.busy(MW.engine.call<any>({ op: 'fit', indices: idx, type, crit: fp.crit ?? 'lsq', formBy: true, plane }));
      f.measured = r.fit; f.indices = r.indices; f.src = idx;
      f.aux = { plane, pointCount: f.aux?.pointCount ?? 0, source: ref?.name ?? f.aux?.source ?? tt('Existing plane'), refId: ref?.id ?? f.aux?.refId } as AuxPlane;
      f.auxIndices = f.auxIndices;
    } else {
      const r = await MW.busy(MW.engine.call<any>({ op: 'fit', indices: idx, type, crit: fp.crit ?? 'lsq', formBy: true, params: { k: fp.k, nf: fp.nf.on ? fp.nf : null, fill: fp.fill?.on && type === 'Ebene' ? { band: fp.fill.band, excludeRaised: !!fp.fill.exRaised, islands: fp.fill.islands !== false, inset: fp.inset ?? 0, isl: fp.fill.isl } : null, inset: type === 'Ebene' && !fp.fill?.on ? fp.inset ?? 0 : 0 } }));
      f.measured = r.fit; f.indices = r.indices; f.src = idx; f.aux = undefined; f.auxIndices = undefined; f.dev = undefined;
      if (fp.zoneSrc === 'geom' && MW.GEOM_ZONE.includes(type)) { // keep the boundary from the fitted geometry (not the grown triangles)
        const g = await MW.geomZoneExtract(r.fit, r.indices, f.hit?.point, fp.zoneBand, { k: fp.k, angleOn: !!fp.nf?.on, angleDeg: fp.nf?.angleDeg ?? 30, inset: fp.inset ?? 0 }, fp.crit ?? 'lsq');
        f.measured = { ...g.fit, type }; f.indices = g.indices; }
    }
    f.type = f.measured!.type; f.pointCount = f.indices.length; MW.ptsCache.delete(f.id);
    MW.state.controls = MW.state.controls.filter((c) => !(c.featureIds[0] === f.id && !availableControls(f.type).includes(c.kind)));
    MW.recomputeDistances();
    const m = f.measured!;
    MW.status(tt('{0} refitted: {1} points, RMS {2}', f.name, f.pointCount, MW.fmt(m.rms, 4)) + (m.outliers ? tt(', {0} outliers', m.outliers) : '') + (m.nfRemoved ? tt(', {0} removed by normal filter', m.nfRemoved) : '') + '.');
  } catch (e: any) { MW.status(tt('Fit failed: {0}', e.message)); MW.toast(tt('Fit failed: {0}', e.message)); }
  MW.renderAll(); MW.scheduleAutosave();
}

MW.resetIslands = function resetIslands() { MW.state.opts.fill.isl = []; MW.state.opts.fill.man = []; MW.state.opts.addIsl = false; MW.islSel = -1; MW.removedSets = []; MW.regionOps = []; MW.regionSnaps = []; MW.state.opts.sub = false; MW.paintEx = false; }
 // snapshots: ↶ Region restores the exact previous preview
MW.minusRemoved = function minusRemoved(idx: Uint32Array): Uint32Array {
  const man = MW.state.opts.fill.man; if (man.length && MW.state.preview?.fit.type === 'Ebene' && MW.viewer.model) { const P = MW.viewer.model.geometry.getAttribute('position').array as Float32Array;
    idx = idx.filter((v) => !man.some((I) => Math.hypot(P[3 * v] - I.c[0], P[3 * v + 1] - I.c[1], P[3 * v + 2] - I.c[2]) <= I.r)); }
  if (!MW.removedSets.length) return idx; const rm = new Set<number>(); for (const r of MW.removedSets) for (const v of r) rm.add(v);
  return idx.filter((v) => !rm.has(v));
}

MW.removeRegion = async function removeRegion(h: Hit) {
  const pv = MW.state.preview!, type = pv.fit.type as GeomType;
  // 0.33: planes are always filled up to the detected contour, so the selection is larger than the grown seed – remove
  // from the whole current selection (the seed alone could vanish and the refit would fail)
  const regions = pv.filled != null || (pv.indices.length > (pv.grown?.length ?? 0) && pv.fit.type === 'Ebene') ? [pv.indices] : MW.baseRegions(pv);
  let g: Uint32Array;
  try { g = MW.viewer.visibleOf((await MW.busy(MW.engine.call<any>({ op: 'grow', tri: h.tri, point: h.point, maxAngleDeg: MW.state.opts.maxAngleDeg, radius: MW.state.opts.radius, type: 'auto', seedR: MW.state.opts.pick }))).indices); }
  catch { g = MW.viewer.visibleOf((await MW.busy(MW.engine.call<any>({ op: 'brush', center: h.point, radius: MW.pickR(), facing: h.normal ?? [0, 0, 1] }))).indices as Uint32Array); }
  let inSel = new Set(pv.indices), hit = g.filter((v) => inSel.has(v));
  const covers = regions.some((rg) => { const R = new Set(rg); let c = 0; for (const v of g) if (R.has(v)) c++; return c > 0.5 * rg.length; }) || pv.grown != null && (() => { const R = new Set(pv.grown!); let c = 0; for (const v of g) if (R.has(v)) c++; return c > 0.5 * pv.grown!.length; })();
  if (hit.length > 0.5 * pv.indices.length || covers) { // tapped the selected surface itself → remove a disc (brush radius) instead of everything
    g = MW.viewer.visibleOf((await MW.busy(MW.engine.call<any>({ op: 'brush', center: h.point, radius: Math.max(MW.pickR(), MW.state.opts.brush), facing: h.normal ?? [0, 0, 1] }))).indices as Uint32Array);
    hit = g.filter((v) => inSel.has(v));
  }
  if (!hit.length) { MW.status(tt('Remove region: nothing of the selection there.')); return; }
  MW.removedSets.push(g); MW.regionOps.push('sub'); MW.regionSnaps.push(pv);
  try { await MW.refitRegions(regions, pv.hit, type); if (MW.extractActive()) await MW.applyExtract(); }
  catch (e: any) { MW.removedSets.pop(); MW.regionOps.pop(); MW.regionSnaps.pop(); MW.state.preview = pv; MW.toast(tt('Fit failed: {0}', e.message)); MW.renderAll(); return; }
  MW.status(tt('Region removed: {0} points – {1} points left.', hit.length, MW.state.preview!.indices.length)); MW.renderAll();
}

MW.showRecognised = function showRecognised() {
  let el = document.getElementById('recog-badge');
  if (!el) {
    const host = document.getElementById('scene'); if (!host) return;
    el = document.createElement('div'); el.id = 'recog-badge'; el.className = 'hidden'; host.appendChild(el);
  }
  const t = MW.state.mode?.kind === 'fit' ? MW.state.preview?.fit.type : '';
  if (!t) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  el.textContent = tt('Recognised: {0}', typeName(t));
};

MW.discardPreview = function discardPreview() { MW.state.preview = null; MW.clearBrush(); MW.resetIslands(); MW.status(tt('Preview discarded.')); MW.renderAll(); }
