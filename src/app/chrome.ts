// UI module: chrome
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.


// MessWerk 3D – Benutzeroberfläche (Ribbon oben, Baumansicht links, 3D-Szene Mitte,
// Dialogbereich rechts, Prüfmerkmal-Liste unten; auf Telefonen als Overlays).


import { t as tt } from '../i18n';


import { progressBegin, progressEnd, setProgressCancel } from '../progress';


import { MW } from './mw';


MW.status = function status(t: string) { MW.$('#status').textContent = t; }

MW.hint = function hint(t: string) { MW.$('#hint').textContent = t + (MW.navPaused ? '' : (MW.state.mode || MW.pe.tool || MW.state.csEdit) && !MW.isPhone() ? '  ·  ' + tt('Space = navigation pause') : ''); }

MW.toast = function toast(t: string) {
  const e = MW.$('#toast'); e.textContent = t; e.classList.remove('hidden');
  clearTimeout(MW.toastTimer); MW.toastTimer = window.setTimeout(() => e.classList.add('hidden'), 2600);
  MW.status(t);
}

MW.busy = async function busy<T>(p: Promise<T>, label = tt('Computing …')): Promise<T> {
  progressBegin(label);
  try { return await p; } finally { progressEnd(); }
}
/** Stop the worker and put the mesh back so the next click works. */
MW.cancelCompute = async function cancelCompute() {
  MW.jobCancel = true;
  MW.engine.cancel();
  progressEnd();
  const g = MW.viewer.model?.geometry;
  const pos = g?.getAttribute('position')?.array as ArrayLike<number> | undefined;
  const idx = g?.index?.array as ArrayLike<number> | undefined;
  if (pos && idx && MW.state.data) {
    const positions = new Float32Array(pos.length); for (let i = 0; i < pos.length; i++) positions[i] = pos[i];
    const indices = new Uint32Array(idx.length); for (let i = 0; i < idx.length; i++) indices[i] = idx[i];
    try { await MW.engine.call({ op: 'loadRaw', name: MW.state.data.name, positions, indices }); } catch { /* a second cancel */ }
  }
  MW.status('Cancelled.');
};
setProgressCancel(() => { void MW.cancelCompute(); });
