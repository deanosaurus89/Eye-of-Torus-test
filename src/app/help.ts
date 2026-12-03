// UI module: help
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.


// MessWerk 3D – Benutzeroberfläche (Ribbon oben, Baumansicht links, 3D-Szene Mitte,
// Dialogbereich rechts, Prüfmerkmal-Liste unten; auf Telefonen als Overlays).


import { docsHtml } from '../docs';


import { t as tt } from '../i18n';

import { scrollWithin } from '../ui/overlay';


import { MW } from './mw';


// ------------------------------------------------------------------ Hilfe + Trainingsmodus
MW.showDocs = function showDocs(sec?: string) {
  const el = MW.$('#help-view'); el.classList.remove('hidden');
  el.innerHTML = `<div class="rv-head"><b>📖 ${tt('Documentation')}</b><span style="flex:1"></span><button class="btn" id="hv-close" title="${tt('Close')}">✕</button></div><div class="rv-body docs">${docsHtml()}</div>`;
  (MW.$('#hv-close') as HTMLButtonElement).onclick = () => el.classList.add('hidden');
  el.querySelectorAll<HTMLAnchorElement>('[data-doc]').forEach((a) => (a.onclick = (e) => { e.preventDefault(); scrollWithin(el.querySelector('.rv-body')!, el.querySelector('#doc-' + a.dataset.doc), true); }));
  if (sec) setTimeout(() => scrollWithin(el.querySelector('.rv-body')!, el.querySelector('#doc-' + sec)), 50);
}
