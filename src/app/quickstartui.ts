// Quickstart opens in its own browser window. The in-view sheet is only the fallback when a popup is blocked.
import { t as tt } from '../i18n';
import { quickstartHtml } from '../quickstart';
import { scrollWithin } from '../ui/overlay';
import { MW } from './mw';

const QS_KEY = 'mw-qs';

function pageCss(): string {
  let css = '';
  if (typeof document === 'undefined') return css;
  for (const sheet of document.styleSheets) {
    try { for (const rule of sheet.cssRules) css += rule.cssText + '\n'; } catch { /* a cross-origin sheet is skipped */ }
  }
  // The app locks the page to the viewport. The standalone guide is a normal document and must scroll.
  css += `html{height:auto !important;overflow-y:auto !important;overflow-x:hidden !important;-webkit-overflow-scrolling:touch}
body{height:auto !important;overflow:visible !important;margin:16px auto;max-width:52rem;background:#fff;touch-action:pan-y pinch-zoom;-webkit-user-select:text;user-select:text}
@media print{h3,h4,figure,.doc-fig{break-inside:avoid;page-break-inside:avoid}h3,h4{break-after:avoid;page-break-after:avoid}img{max-width:100%;height:auto}p,li{orphans:3;widows:3}}
@page{margin:14mm}`;
  return css;
}

function absoluteDocs(html: string): string {
  if (typeof document === 'undefined') return html;
  return html.replace(/src="(docs\/[^"]+)"/g, (_m, rel: string) => `src="${new URL(rel, document.baseURI).href}"`);
}

function remember(on: boolean) {
  try { if (on) localStorage.setItem(QS_KEY, '1'); else localStorage.removeItem(QS_KEY); } catch { /* ignore */ }
}

if (typeof window !== 'undefined') {
  window.addEventListener('message', (e: MessageEvent) => {
    const data = e.data as { mwQs?: boolean } | null;
    if (!data || typeof data.mwQs !== 'boolean') return;
    remember(data.mwQs);
  });
}

function sheet(first: boolean) {
  const el = MW.$('#help-view');
  el.classList.remove('hidden');
  el.innerHTML = `<div class="rv-head"><b>${tt('Quickstart')}</b><span style="flex:1"></span><button class="btn" id="hv-close" title="${tt('Close')}">✕</button></div><div class="rv-body docs">${quickstartHtml(first)}</div>`;
  const box = el.querySelector<HTMLInputElement>('#qs-nomore');
  if (box) { remember(box.checked); box.onchange = () => remember(box.checked); }
  (MW.$('#hv-close') as HTMLButtonElement).onclick = () => el.classList.add('hidden');
  el.querySelectorAll<HTMLAnchorElement>('.qs-nav a').forEach((a) => (a.onclick = (ev) => {
    ev.preventDefault();
    const id = a.getAttribute('href')?.slice(1);
    scrollWithin(el.querySelector('.rv-body')!, id ? el.querySelector('#' + id) : null, true);
  }));
}

MW.showQuickstart = function showQuickstart(first = false) {
  const end = '<' + '/script>';
  const doc = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Eye of Torus – Quickstart</title><style>${pageCss()}</style></head><body>${absoluteDocs(quickstartHtml(first))}<script>
document.getElementById('qs-nomore')&&document.getElementById('qs-nomore').addEventListener('change',function(){if(window.opener)window.opener.postMessage({mwQs:this.checked},'*');});
document.querySelectorAll('a[href^="#"]').forEach(function(a){a.addEventListener('click',function(e){e.preventDefault();var id=a.getAttribute('href').slice(1);var n=document.getElementById(id);if(n)n.scrollIntoView({behavior:'smooth'});});});
${end}</body></html>`;
  const url = URL.createObjectURL(new Blob([doc], { type: 'text/html' }));
  const win = window.open(url, 'mw-quickstart');
  if (first) remember(true);
  if (!win) sheet(first);
};

/** First look at an empty project. Tests pass ?nodemo and never see this. */
MW.maybeQuickstart = function maybeQuickstart() {
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('nodemo')) return;
  try { if (localStorage.getItem(QS_KEY) === '1') return; } catch { return; }
  if (MW.state.data || MW.state.features.length) return;
  MW.showQuickstart(true);
};
