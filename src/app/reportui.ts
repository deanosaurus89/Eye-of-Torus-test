// UI module: reportui
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.


import { esc } from '../core/html'

// MessWerk 3D – Benutzeroberfläche (Ribbon oben, Baumansicht links, 3D-Szene Mitte,
// Dialogbereich rechts, Prüfmerkmal-Liste unten; auf Telefonen als Overlays).


import { dependentsOf } from '../core/provenance';


import { t as tt } from '../i18n';


import { buildReport, reportCSV, reportHTML, reportTablesHTML } from '../core/report';


import { ICON } from '../icons';


import { MW } from './mw';


// ------------------------------------------------------------------ Berichte
MW.makeReport = function makeReport() {
  if (!MW.state.features.length) { MW.toast('No features for a report.'); return; }
  const r = buildReport(MW.state.nextReport++, MW.state.features, MW.state.controls, MW.state.data?.name ?? '', new Date(), MW.ctx, { tolTables: MW.prefs.tolTables });
  MW.state.reports.push(r); MW.state.openReport = r.id;
  MW.renderAll();
  MW.toast(tt('✔ {0} created ({1} features, {2} controls)', r.name, r.features.length, r.controls.length));
}

MW.renderReport = function renderReport() {
  const el = MW.$('#report-view'); const r = MW.state.reports.find((x) => x.id === MW.state.openReport);
  if (!r) { el.classList.add('hidden'); el.innerHTML = ''; return; }
  el.classList.remove('hidden');
  el.innerHTML = `<div class="rv-head">${ICON.report}<b>Bericht: ${esc(r.name)}</b><span style="flex:1"></span>
    <button class="btn" id="rv-csv">CSV</button><button class="btn" id="rv-html">HTML</button><button class="btn" id="rv-print">Drucken</button>
    <button class="btn" id="rv-close">✕</button></div><div class="rv-body">${reportTablesHTML(r)}</div>`;
  (MW.$('#rv-csv') as HTMLButtonElement).onclick = () => MW.download(`${r.name.replace(/\s+/g, '_')}.csv`, reportCSV(r));
  (MW.$('#rv-html') as HTMLButtonElement).onclick = () => MW.download(`${r.name.replace(/\s+/g, '_')}.html`, reportHTML(r), 'text/html;charset=utf-8');
  (MW.$('#rv-print') as HTMLButtonElement).onclick = () => {
    const fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;width:0;height:0;border:0;left:-9999px';
    document.body.appendChild(fr); fr.srcdoc = reportHTML(r);
    fr.onload = () => { fr.contentWindow!.focus(); fr.contentWindow!.print(); setTimeout(() => fr.remove(), 60000); };
  };
  (MW.$('#rv-close') as HTMLButtonElement).onclick = () => { MW.state.openReport = null; MW.renderReport(); MW.renderTree(); };
}


MW.deleteSelected = function deleteSelected() {
  if (MW.state.selControl != null && MW.state.controls.some((c) => c.id === MW.state.selControl)) {
    MW.checkpoint(tt('Delete check feature'));
    MW.state.controls = MW.state.controls.filter((c) => c.id !== MW.state.selControl); MW.state.selControl = null;
  } else if (MW.state.sel.length) {
    const names = MW.state.sel.map((id) => MW.state.features.find((f) => f.id === id)?.name).filter(Boolean);
    MW.checkpoint(names.length === 1 ? tt('Delete {0}', names[0]!) : tt('Delete {0} features', names.length));
    const s = new Set(MW.state.sel);
    // cascade: everything computed from the deleted features (provenance: constructions, distances, chains)
    for (const id of dependentsOf(MW.state.features, s)) s.add(id);
    MW.state.features = MW.state.features.filter((f) => !s.has(f.id));
    MW.state.controls = MW.state.controls.filter((c) => !c.featureIds.some((i) => s.has(i)));
    MW.state.sel = [];
  }
  MW.touchProject(); MW.renderAll();
}
