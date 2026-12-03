// UI module: pointer
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.


// MessWerk 3D – Benutzeroberfläche (Ribbon oben, Baumansicht links, 3D-Szene Mitte,
// Dialogbereich rechts, Prüfmerkmal-Liste unten; auf Telefonen als Overlays).


import { t as tt } from '../i18n';


import { showPickRing } from '../core/nominalui';


import { MW } from './mw';


MW.setNavPause = function setNavPause(on: boolean) {
  MW.navPaused = on; document.body.classList.toggle('nav-pause', on);
  if (on) { MW.painting = false; MW.viewer.controls.enabled = true; MW.viewer.showCursor(null, 1); MW.clearAuxHover(); }
  let el = document.querySelector<HTMLElement>('#nav-pause-ind');
  if (on && !el) { el = document.createElement('div'); el.id = 'nav-pause-ind'; el.title = tt('Navigation pause: tools are suspended, the mouse rotates/pans/zooms freely. Press Space again to continue with the same tool.');
    el.textContent = '🧭 ' + tt('Navigation (Space to resume)'); el.onclick = () => MW.setNavPause(false); MW.canvas.parentElement!.appendChild(el); }
  if (!on) el?.remove();
  MW.status(on ? tt('Navigation pause – Space resumes the tool.') : tt('Tool resumed.'));
}

MW.pickR = function pickR(): number {
  if (MW.state.opts.pick > 0) return MW.state.opts.pick;
  const m = MW.viewer.model; if (!m) return 1;
  if (MW.autoPick?.uuid === m.geometry.uuid) return MW.autoPick.r;
  const g = m.geometry, P = g.attributes.position.array as ArrayLike<number>, I = g.index?.array as ArrayLike<number> | undefined, nt = I ? I.length / 3 : P.length / 9, L: number[] = [];
  const step = Math.max(1, Math.floor(nt / 3000));
  for (let t = 0; t < nt; t += step) { const a = I ? I[3 * t] : 3 * t, b = I ? I[3 * t + 1] : 3 * t + 1; L.push(Math.hypot(P[3 * a] - P[3 * b], P[3 * a + 1] - P[3 * b + 1], P[3 * a + 2] - P[3 * b + 2])); }
  L.sort((x, y) => x - y); MW.autoPick = { uuid: g.uuid, r: +(6 * (L[L.length >> 1] || 0.2)).toFixed(2) }; return MW.autoPick.r;
}

MW.setPickR = function setPickR(v: number | 0) {
  MW.state.opts.pick = v > 0 ? +Math.min(Math.max(v, 0.05), (MW.state.data?.diag ?? 1000) / 4).toFixed(v < 1 ? 2 : 1) : 0; localStorage.setItem('mw3d-pick', String(MW.state.opts.pick));
  for (const el of document.querySelectorAll<HTMLInputElement>('.cp-pick-v')) el.value = MW.state.opts.pick ? String(MW.state.opts.pick) : '';
  for (const el of document.querySelectorAll<HTMLInputElement>('.cp-pick-v')) el.placeholder = `${tt('auto')} ${MW.pickR()}`;
  if (MW.lastHit && MW.areaMode() && showPickRing(MW.state.opts.side === 'soll')) MW.viewer.showCursor(MW.lastHit, MW.pickR(), true);
  MW.status(tt('Pick radius r = {0} mm{1} – seed area of Click & grow (mouse wheel; empty = automatic).', MW.pickR(), MW.state.opts.pick ? '' : ' (' + tt('auto') + ')'));
}

MW.setBrushRadius = function setBrushRadius(v: number) {
  v = +Math.min(Math.max(v, 0.05), (MW.state.data?.diag ?? 1000) / 2).toFixed(v < 1 ? 2 : 1);
  if (MW.pe.tool === 'erase') { MW.pe.radius = v; for (const id of ['#pe-rad-n', '#pe-rad-r']) { const el = document.querySelector<HTMLInputElement>(id); if (el) el.value = String(v); } }
  else { MW.state.opts.brush = v; const el = document.querySelector<HTMLInputElement>('#d-brush'); if (el) el.value = String(v); const mb = document.querySelector('#mb-brush-r'); if (mb) mb.textContent = String(v); }
  if (MW.lastHit) MW.viewer.showCursor(MW.lastHit, v, true);
  MW.status(tt('Brush radius {0} mm (mouse wheel; Space = navigation).', v));
}
