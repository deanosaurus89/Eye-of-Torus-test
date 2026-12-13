// UI module: select
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.


// MessWerk 3D – Benutzeroberfläche (Ribbon oben, Baumansicht links, 3D-Szene Mitte,
// Dialogbereich rechts, Prüfmerkmal-Liste unten; auf Telefonen als Overlays).


import { t as tt } from '../i18n';


import { GeomType } from '../core/fit';


import type { FitMode } from './types';
import { MW } from './mw';


// ------------------------------------------------------------------ Auswahl, Prüfmerkmale
MW.setAuxPlane = function setAuxPlane(id: number) {
  MW.auxPickArm = false; MW.state.opts.aux = MW.lastAuxPlane = id;
  const ref = MW.state.features.find((f) => f.id === id);
  const plane = ref?.measured;
  const pv = MW.state.preview;
  const asked = MW.state.mode?.kind === 'fit' ? (MW.state.mode as FitMode).type : undefined;
  const type = (asked && asked !== 'auto' ? asked : pv?.fit.type) as GeomType | undefined;
  const curve = type === 'Kreis' || type === 'Langloch' || type === 'Linie' || type === 'Zylinder';
  const idx = MW.state.brushCount ? MW.brushIndices() : (pv?.indices?.length ? pv.indices : undefined);
  if (plane && curve && idx && idx.length >= 3) {
    MW.status(tt('Aux plane: {0}. Wall points are projected onto it.', MW.nameOf(id)));
    void MW.busy(MW.engine.call<any>({ op: 'fit', indices: idx, type, plane })).then((r) => {
      const method = MW.state.mode?.kind === 'fit' && (MW.state.mode as FitMode).method === 'Pinsel' ? 'Pinsel' as const : (pv?.method ?? 'Klick');
      MW.state.preview = { fit: r.fit, indices: idx, candidates: r.candidates ?? [], method, hit: pv?.hit, aux: { plane, indices: new Uint32Array(0), source: ref!.name, refId: id, locked: true } };
      MW.renderAll();
    }).catch((e) => MW.toast(String(e?.message ?? e)));
    return;
  }
  MW.status(tt('Aux plane: {0} – now click the hole wall.', MW.nameOf(id)));
  if (pv?.hit && ['Kreis', 'Langloch', 'Linie'].includes(pv.fit.type)) MW.previewWithAux(pv.hit, pv.fit.type as 'Kreis').catch((e) => MW.toast(e.message)).then(() => MW.renderAll()); else MW.renderAll();
}

MW.selectFeature = function selectFeature(id: number, additive = false) {
  if (MW.auxPickArm && MW.state.features.find((f) => f.id === id)?.type === 'Ebene') { MW.setAuxPlane(id); return; }
  if (MW.state.mode?.kind === 'dist') { MW.setDistanceSlot(id); return; }
  if (MW.state.csEdit?.field) { MW.csPick(id); return; }
  if (MW.state.mode?.kind === 'con') { MW.conPick(id); return; }
  if (additive) MW.state.sel = MW.state.sel.includes(id) ? MW.state.sel.filter((x) => x !== id) : [...MW.state.sel, id].slice(-2);
  else MW.state.sel = [id];
  MW.state.selModel = false; MW.state.selControl = null; MW.state.addFeat = id; MW.state.csSel = null; MW.weldSel = null;
  MW.renderAll();
}
