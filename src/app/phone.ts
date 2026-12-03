// UI module: phone
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.


// MessWerk 3D – Benutzeroberfläche (Ribbon oben, Baumansicht links, 3D-Szene Mitte,
// Dialogbereich rechts, Prüfmerkmal-Liste unten; auf Telefonen als Overlays).


import { MW } from './mw';


MW.togglePanel = function togglePanel(p: (typeof MW.PANELS)[number], on?: boolean) {
  const show = on ?? !document.body.classList.contains('show-' + p);
  if (show && p !== 'table') document.body.classList.remove('show-tree', 'show-dialog');
  // phone portrait: Dialog and Control Properties are both bottom sheets – one at a time (the 3D view stays visible above)
  if (show && window.matchMedia('(max-width:700px)').matches && (p === 'dialog' || p === 'table')) document.body.classList.remove(p === 'dialog' ? 'show-table' : 'show-dialog');
  document.body.classList.toggle('show-' + p, show);
  document.querySelectorAll<HTMLButtonElement>('#mobile-bar [data-panel]').forEach((b) =>
    b.classList.toggle('on', document.body.classList.contains('show-' + b.dataset.panel)));
  document.getElementById('dialog-edge')?.setAttribute('aria-expanded', document.body.classList.contains('show-dialog') ? 'true' : 'false');
  MW.placeFloaters();
}

document.getElementById('dialog-edge')?.addEventListener('click', () => MW.togglePanel('dialog'));
