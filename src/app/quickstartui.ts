// Quickstart overlay. Same sheet as the documentation, German, dismissable.
import { t as tt } from '../i18n';
import { quickstartHtml } from '../quickstart';
import { scrollWithin } from '../ui/overlay';
import { MW } from './mw';

const QS_KEY = 'mw-qs';

MW.showQuickstart = function showQuickstart(first = false) {
  const el = MW.$('#help-view');
  el.classList.remove('hidden');
  el.innerHTML = `<div class="rv-head"><b>? ${tt('Quickstart')}</b><span style="flex:1"></span><button class="btn" id="hv-close" title="${tt('Close')}">✕</button></div><div class="rv-body docs">${quickstartHtml(first)}</div>`;
  const box = el.querySelector<HTMLInputElement>('#qs-nomore');
  if (box) {
    const persist = () => { try { if (box.checked) localStorage.setItem(QS_KEY, '1'); else localStorage.removeItem(QS_KEY); } catch { /* ignore */ } };
    persist();
    box.onchange = persist;
  }
  (MW.$('#hv-close') as HTMLButtonElement).onclick = () => el.classList.add('hidden');
  el.querySelectorAll<HTMLAnchorElement>('.qs-nav a').forEach((a) => (a.onclick = (e) => {
    e.preventDefault();
    const id = a.getAttribute('href')?.slice(1);
    scrollWithin(el.querySelector('.rv-body')!, id ? el.querySelector('#' + id) : null, true);
  }));
};

/** First look at an empty project. Tests pass ?nodemo and never see this. */
MW.maybeQuickstart = function maybeQuickstart() {
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('nodemo')) return;
  try { if (localStorage.getItem(QS_KEY) === '1') return; } catch { return; }
  if (MW.state.data || MW.state.features.length) return;
  MW.showQuickstart(true);
};
