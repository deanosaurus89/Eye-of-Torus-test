// UI module: tolui
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.


// MessWerk 3D – Benutzeroberfläche (Ribbon oben, Baumansicht links, 3D-Szene Mitte,
// Dialogbereich rechts, Prüfmerkmal-Liste unten; auf Telefonen als Overlays).


import { GENTOL_DEFAULT, TolKind, generalTol, iso286 } from '../core/tolerances';


import { t as tt } from '../i18n';


import {
  Control, ControlKind, evaluate,
} from '../core/features';
import { angleVariantOfControl } from '../core/anglevar';


import { isZoneControl } from '../core/features';


import type { DimComp, FeatureView } from './types';
import { MW } from './mw';


MW.tolKindOf = function tolKindOf(c: Control, f?: FeatureView): TolKind | null {
  const k = c.kind as string;
  if (MW.SIZE_KINDS.includes(k)) return 'size';
  if (k === 'Radius' || k === 'Rohrradius') return 'radius';
  if (k.startsWith('Winkel') || k === 'Kegelwinkel') return 'angle';
  if (k === 'Form') return f?.type === 'Ebene' || f?.type === 'Linie' ? 'straight' : f?.type === 'Kreis' ? 'round' : null;
  if (k === 'Rechtwinkligkeit') return 'perp'; if (k === 'Symmetrie') return 'sym'; if (k === 'Parallelität') return 'parallel';
  if (k === 'Rundlauf' || k === 'Gesamtrundlauf') return 'runout';
  return null;
}

/** relevant length of a feature for ISO 2768 (plane extent, line length, shorter angle leg): bounding-box diagonal of its points */
MW.featExtent = function featExtent(f?: FeatureView): number {
  if (!f) return 0; const m = f.measured; const P = MW.featPoints(f.id);
  if (P && P.length >= 2) { const a = [Infinity, Infinity, Infinity], b = [-Infinity, -Infinity, -Infinity]; const st = Math.max(1, Math.floor(P.length / 5000));
    for (let i = 0; i < P.length; i += st) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], P[i][k]); b[k] = Math.max(b[k], P[i][k]); } return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); }
  return Math.max(m?.length ?? 0, m?.diameter ?? 0, m?.width ?? 0);
}

/** (re)fill the tolerance of a control from its fit code or the project's general tolerance – unless typed by hand */
MW.applyTol = function applyTol(c: Control, force = false): void {
  if (!MW.prefs.tolTables) return; // Options: tolerance tables off = manual tolerances (pre-0.24), nothing auto-filled
  if (c.tolSrc === 'manual' && !force) return;
  const fm = MW.featMap(), f = fm.get(c.featureIds[0]) as FeatureView | undefined, kind = MW.tolKindOf(c, f); if (!kind) return;
  let val = c.nominal; if (val == null) { try { val = evaluate({ ...c, nominal: null }, fm, MW.ctx).measured; } catch { val = null; } }
  if (val == null && kind !== 'runout') return;
  const v = Math.abs(val ?? 0);
  let L = MW.featExtent(f);
  if (c.datumIds?.length && (kind === 'perp' || kind === 'parallel')) L = Math.min(L || Infinity, ...c.datumIds.map((id) => MW.featExtent(fm.get(id) as FeatureView)).filter((x) => x > 0));
  if (kind === 'angle' && f?.refs?.length) L = Math.min(...f.refs.map((id) => MW.featExtent(fm.get(id) as FeatureView)).filter((x) => x > 0), L || Infinity);
  let out: { up: number; lo: number; src: string } | null = null;
  if (c.fit && MW.fitApplies(c)) { const r = iso286(c.fit, c.kind === 'Radius' ? 2 * v : v); if (r) out = { up: c.kind === 'Radius' ? r.up / 2 : r.up, lo: c.kind === 'Radius' ? r.lo / 2 : r.lo, src: `ISO 286 ${c.fit}` }; }
  if (!out) out = generalTol(kind, MW.state.opts.genTol ?? GENTOL_DEFAULT, v, L, f?.measured?.diameter);
  if (!out) { if (c.tolSrc && c.tolSrc !== 'manual') c.tolSrc = undefined; return; }
  c.tolUp = out.up; c.tolLo = isZoneControl(c.kind) ? 0 : out.lo; c.tolSrc = out.src;
}

MW.reapplyAllTol = function reapplyAllTol() { for (const c of MW.state.controls) MW.applyTol(c); }

/** tolerance source badge: general tolerance / fit / manual (↺ = back to the general tolerance) */
MW.tolSrcEl = function tolSrcEl(c: Control): HTMLElement {
  const s = document.createElement('span'); s.className = 'tsrc' + (c.tolSrc === 'manual' ? ' man' : '');
  const k = MW.tolKindOf(c, MW.featMap().get(c.featureIds[0]) as FeatureView | undefined);
  s.textContent = c.tolSrc === 'manual' ? tt('manual') : c.tolSrc ?? (k ? tt('default') : '');
  s.title = c.tolSrc === 'manual' ? tt('Tolerance typed by hand (overrides the general tolerance). ↺ = back to the general tolerance / fit.') : c.tolSrc ? tt('Tolerance from {0} (project general tolerance or fit code); typing a value overrides it.', c.tolSrc) : tt('Built-in default tolerance (no general tolerance applies).');
  if (c.tolSrc === 'manual') { const b = document.createElement('button'); b.type = 'button'; b.className = 'tsrc-rs'; b.textContent = '↺'; b.title = tt('Back to the general tolerance / fit'); b.onclick = (e) => { e.stopPropagation(); c.tolSrc = undefined; MW.applyTol(c, true); MW.renderAll(); MW.scheduleAutosave(); }; s.appendChild(b); }
  return s;
}

MW.fitInput = function fitInput(c: Control): HTMLInputElement {
  const i = document.createElement('input'); i.type = 'text'; i.className = 'fitcode'; i.value = c.fit ?? ''; i.placeholder = 'H7'; i.size = 4; i.autocapitalize = 'off'; i.spellcheck = false;
  i.title = tt('ISO 286 fit (e.g. H7 hole, g6 shaft, JS9): the tolerances follow from the nominal size. Empty = general tolerance.');
  i.onchange = () => { const v = i.value.trim(); if (v && !iso286(v, Math.max(1, Math.abs(c.nominal ?? 10)))) { MW.toast(tt('Unknown fit code {0} (ISO 286, sizes up to 500 mm)', v)); i.value = c.fit ?? ''; return; }
    MW.checkpoint(tt('Edit check feature'));
    c.fit = v || undefined; c.tolSrc = undefined; MW.applyTol(c, true); MW.renderAll(); MW.scheduleAutosave(); };
  return i;
}

/** Katalog-Haken: Prüfmerkmal hinzufügen bzw. entfernen. A distance and an angle each have exactly one ticked component. */
MW.toggleControl = function toggleControl(kind: ControlKind, id: number, on: boolean) {
  MW.checkpoint(on ? tt('Change check feature') : tt('Remove check feature'));
  const dist = kind === 'Abstand 3D' || kind === 'Abstand X' || kind === 'Abstand Y' || kind === 'Abstand Z';
  const ang = angleVariantOfControl(kind);
  const f = MW.state.features.find((x) => x.id === id);
  if (on && dist) {
    MW.state.controls = MW.state.controls.filter((c) => !(c.featureIds[0] === id && (c.kind === 'Abstand 3D' || c.kind === 'Abstand X' || c.kind === 'Abstand Y' || c.kind === 'Abstand Z') && c.kind !== kind));
    if (!MW.state.controls.some((c) => c.kind === kind && c.featureIds[0] === id)) MW.addControl(kind, id, true);
    if (f?.type === 'Abstand') MW.showDistanceComp(f, kind === 'Abstand 3D' ? '3D' : kind.slice(8) as DimComp);
  } else if (on && ang) {
    MW.state.controls = MW.state.controls.filter((c) => !(c.featureIds[0] === id && angleVariantOfControl(c.kind) && c.kind !== kind));
    if (!MW.state.controls.some((c) => c.kind === kind && c.featureIds[0] === id)) MW.addControl(kind, id, true);
    if (f?.type === 'Winkel') MW.showAngleVariant(f, ang, kind === 'Winkel 360s');
  } else if (on) { if (!MW.state.controls.some((c) => c.kind === kind && c.featureIds[0] === id)) MW.addControl(kind, id, true); }
  else MW.state.controls = MW.state.controls.filter((c) => !(c.kind === kind && c.featureIds[0] === id));
  MW.renderAll();
}
