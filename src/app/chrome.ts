// UI module: chrome
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.


// MessWerk 3D – Benutzeroberfläche (Ribbon oben, Baumansicht links, 3D-Szene Mitte,
// Dialogbereich rechts, Prüfmerkmal-Liste unten; auf Telefonen als Overlays).


import { t as tt } from '../i18n';


import { progressBegin, progressEnd, progressPaint, setProgressCancel } from '../progress';


import { MW } from './mw';


MW.status = function status(t: string) { MW.$('#status').textContent = t; }

MW.hint = function hint(t: string) { MW.$('#hint').textContent = t + (MW.navPaused ? '' : (MW.state.mode || MW.pe.tool || MW.state.csEdit) && !MW.isPhone() ? '  ·  ' + tt('Space = navigation pause') : ''); }

MW.toast = function toast(t: string) {
  const e = MW.$('#toast'); e.textContent = t; e.classList.remove('hidden');
  clearTimeout(MW.toastTimer); MW.toastTimer = window.setTimeout(() => e.classList.add('hidden'), 2600);
  MW.status(t);
}

MW.busy = async function busy<T>(p: Promise<T> | (() => Promise<T>), label = tt('Computing …')): Promise<T> {
  progressBegin(label);
  await progressPaint();
  const job = typeof p === 'function' ? p() : p;
  try { return await job; } finally { progressEnd(); }
}
/** Ask the running calculation to stop. The scan in the worker stays loaded. */
MW.cancelCompute = async function cancelCompute() {
  MW.jobCancel = true;
  MW.engine.cancel();
  progressEnd();
  MW.status(tt('Cancelled.'));
};
setProgressCancel(() => { void MW.cancelCompute(); });
