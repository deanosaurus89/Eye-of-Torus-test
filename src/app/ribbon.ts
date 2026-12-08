import { esc } from '../core/html';
// UI module: ribbon
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.


// MessWerk 3D – Benutzeroberfläche (Ribbon oben, Baumansicht links, 3D-Szene Mitte,
// Dialogbereich rechts, Prüfmerkmal-Liste unten; auf Telefonen als Overlays).


import { setPaneOpen } from '../layout';


import { GENTOL_DEFAULT } from '../core/tolerances';


import { t as tt } from '../i18n';


import { GeomType } from '../core/fit';


import { featureBuilderHost, modeAfterConfirm, nominalMethodRow, pathEnabled, resolveSide, sideChoices, stickySide } from '../core/nominalui';


import { cad, cadHighlight } from '../cadui';


import { constructionsFor, geometryForSide } from '../core/construct';


import { type SideMode } from '../core/cadnominal';


import { MW } from './mw';


// general tolerance (project setting): ISO 2768-1 / -2 class for new controls; “Apply to all” refills every non-manual control
MW.syncGenTolUI = function syncGenTolUI() { const g = MW.state.opts.genTol ?? GENTOL_DEFAULT; (MW.$('#gt-lin') as HTMLSelectElement).value = g.lin ?? ''; (MW.$('#gt-geo') as HTMLSelectElement).value = g.geo ?? ''; }

MW.rbSmall = function rbSmall(icon: string, label: string, title: string, id?: string, cls = 'rb-s') {
  const b = document.createElement('button'); b.className = cls; if (id) b.id = id; b.title = title;
  b.innerHTML = `${MW.rbIco(icon)}<span>${esc(label)}</span>`; return b;
}

MW.rbSplit = function rbSplit(b: HTMLButtonElement, menu: (dd: HTMLElement) => void) {
  const w = document.createElement('span'); w.className = 'split rb-split'; const dd = document.createElement('button'); dd.className = 'split-dd'; dd.textContent = '▾';
  dd.title = tt('Choose the creation method'); dd.onclick = (e) => { e.stopPropagation(); MW.closeRbPops(); menu(dd); }; w.append(b, dd); return w;
}

/** ⋯ More popups of the Start ribbon (fixed position below the button, closed by a click elsewhere or Esc) */
MW.closeRbPops = function closeRbPops() { document.querySelectorAll('.rb-pop').forEach((p) => p.classList.add('hidden')); document.querySelectorAll('[data-pop].on').forEach((b) => b.classList.remove('on')); }

MW.splitMenu = function splitMenu(anchorEl: HTMLElement, t: GeomType | 'Abstand', at?: DOMRect) {
  const row = nominalMethodRow(t, { con: t !== 'Abstand' && constructionsFor(t).length > 0, anchor: MW.ANCHOR_N[t] != null });
  const label: Record<string, string> = {
    mesh: t === 'Abstand' ? tt('Between features') : tt('From polygon model'),
    con: `🔗 ${tt('Construction')}`,
    anchor: `📍 ${tt('From points')}${MW.ANCHOR_N[t] ? ` (${MW.ANCHOR_N[t]})` : ''}`,
    cad: t === 'Abstand' ? tt('From CAD reference (later)') : tt('From CAD'),
    derive: `🔗 ${tt('Derived from Analyze')}`,
  };
  const run: Record<string, () => void> = {
    mesh: () => (t === 'Abstand' ? MW.startDistanceMode() : MW.startFitMode(t)),
    con: () => MW.startConstruct(t as GeomType),
    anchor: () => MW.startAnchor(t),
    cad: () => MW.startFitMode(t === 'Abstand' ? 'auto' : t, 'soll'),
    derive: () => { (document.querySelector('.tab[data-tab="analyze"]') as HTMLButtonElement)?.click(); MW.toast(tt('Analyze a cylinder/cone (axis view), then 🔗 Derive › Derived median line (Polyline).')); },
  };
  const items: [string, (() => void) | null][] = row.map((r) => [label[r.key], r.enabled ? run[r.key] : null]);
  MW.ctxMenu.className = 'ctx-menu';
  MW.ctxMenu.innerHTML = items.map(([l, f], i) => `<button data-i="${i}" ${f ? '' : 'disabled'}>${esc(l)}</button>`).join('');
  (MW.ctxMenu as Element).querySelectorAll<HTMLButtonElement>('button').forEach((x) => (x.onclick = () => { MW.ctxMenu.classList.add('hidden'); items[+x.dataset.i!][1]?.(); }));
  const r = at ?? anchorEl.getBoundingClientRect(); MW.ctxMenu.style.left = Math.min(r.left, innerWidth - 220) + 'px'; MW.ctxMenu.style.top = r.bottom + 2 + 'px';
}


MW.dataFlags = function dataFlags() {
  return {
    cad: cad.faces.length > 0,
    mesh: !!MW.state.data,
    soll: MW.state.features.some((f) => !!f.soll?.fit),
    ist: MW.state.features.some((f) => !!f.measured),
  };
}

MW.syncSideToData = function syncSideToData() {
  const d = MW.dataFlags();
  const next = resolveSide(MW.state.opts.side, d.cad, d.mesh, d.soll, d.ist);
  if (next === MW.state.opts.side) return;
  MW.state.opts.side = next;
  try { localStorage.setItem('mw3d-side', next); } catch { /* */ }
}

MW.setCreationSide = function setCreationSide(side: SideMode) {
  const d = MW.dataFlags();
  const ch = sideChoices(d.cad, d.mesh, d.soll, d.ist);
  if ((side === 'soll' && !ch.soll) || (side === 'ist' && !ch.ist)) return;
  MW.state.opts.side = stickySide(side, !!MW.state.data);
  try { localStorage.setItem('mw3d-side', MW.state.opts.side); } catch { /* */ }
  MW.hoverNominal = null;
  if (MW.state.opts.side === 'soll' && MW.state.mode?.kind === 'fit' && MW.state.mode.method === 'Pinsel') { MW.setMethod('Klick'); return; }
  if (MW.state.mode?.kind === 'con') {
    const m = MW.state.mode;
    m.refs = m.refs.map((id) => {
      if (id == null) return id;
      const f = MW.state.features.find((g) => g.id === id);
      return f && geometryForSide(f, MW.state.opts.side, false) ? id : null;
    });
    MW.updateConPreview(); MW.renderAll(); return;
  }
  if (MW.state.preview?.cadFace != null) { MW.state.preview = { ...MW.state.preview, role: MW.state.opts.side }; MW.renderAll(); return; }
  if (MW.state.preview?.role === 'soll' && MW.state.opts.side === 'ist') MW.discardPreview();
  else if (MW.state.preview && MW.state.opts.side === 'soll') MW.discardPreview();
  else MW.renderAll();
}

/** After the green check: drop the pick and the preview, keep Nominal|Measured and Create|Construct. Cancel still calls stopMode. */
MW.stayAfterConfirm = function stayAfterConfirm() {
  MW.state.preview = null;
  MW.clearBrush();
  MW.resetIslands();
  MW.clearAuxHover();
  cadHighlight(-1);
  MW.viewer.showCursor(null, 1);
  if (!MW.state.mode || modeAfterConfirm(MW.state.mode.kind, false) == null) return;
  if (MW.state.mode.kind === 'con') {
    const m = MW.state.mode;
    MW.state.mode = { ...m, refs: [], slot: 0 };
  }
}

MW.sidePathHtml = function sidePathHtml(active: 'create' | 'construct'): string {
  const d = MW.dataFlags();
  const ch = sideChoices(d.cad, d.mesh, d.soll, d.ist);
  const side = MW.state.opts.side;
  const dis = (on: boolean) => (on ? '' : 'disabled');
  return `<div class="cp-top"><span class="cp-seg cp-sidepick"><button type="button" data-sidepick="soll" class="${side === 'soll' ? 'on' : ''}" ${dis(ch.soll)}>${tt('Nominal')}</button><button type="button" data-sidepick="ist" class="${side === 'ist' ? 'on' : ''}" ${dis(ch.ist)}>${tt('Measured')}</button></span><span class="cp-seg cp-path"><button type="button" data-path="create" class="${active === 'create' ? 'on' : ''}" ${dis(pathEnabled(side, 'interactive', d))}>${tt('Create')}</button><button type="button" data-path="construct" class="${active === 'construct' ? 'on' : ''}" ${dis(pathEnabled(side, 'construct', d))}>${tt('Construct')}</button></span><button type="button" data-a="fblayout" class="cp-layout" title="${tt('Switch back to the previous Feature Builder')}">${tt('Previous layout')}</button></div>`;
}

MW.openCreatePath = function openCreatePath() {
  if (MW.state.mode?.kind === 'fit') return;
  const m = MW.state.mode;
  const out = m?.kind === 'con' && m.out !== 'Winkel' ? m.out : 'auto';
  MW.startFitMode(out, MW.state.opts.side);
}

MW.openConstructPath = function openConstructPath() {
  if (MW.state.mode?.kind === 'con') return;
  const m = MW.state.mode;
  const detected = MW.state.preview?.fit.type;
  let out: GeomType = detected && detected !== 'Abstand' && constructionsFor(detected).length ? detected
    : m?.kind === 'fit' && m.type !== 'auto' && constructionsFor(m.type).length ? m.type : 'Ebene';
  if (m?.kind === 'fit' && m.type === 'Winkel') out = 'Winkel';
  if (!constructionsFor(out).length) out = 'Ebene';
  MW.startConstruct(out);
}

MW.bindSidePath = function bindSidePath(el: ParentNode) {
  el.querySelectorAll<HTMLButtonElement>('[data-sidepick]').forEach((b) => (b.onclick = () => MW.setCreationSide(b.dataset.sidepick as SideMode)));
  el.querySelectorAll<HTMLButtonElement>('[data-path]').forEach((b) => (b.onclick = () => { if (b.dataset.path === 'construct') MW.openConstructPath(); else MW.openCreatePath(); }));
}

MW.startFitMode = function startFitMode(t: GeomType | 'auto', side?: SideMode) {
  if (!MW.state.data && !cad.faces.length) { MW.status(tt('Load a polygon model or a CAD model first.')); return; }
  if (side) { MW.state.opts.side = stickySide(side, !!MW.state.data); try { localStorage.setItem('mw3d-side', MW.state.opts.side); } catch { /* */ } }
  MW.syncSideToData();
  MW.pe.tool = null;
  // Typwahl im Menüband startet immer mit „Klick + Wachstum“ – ein vergessener Pinsel blockiert so nie die Extraktion
  MW.state.mode = { kind: 'fit', type: t, method: 'Klick' };
  MW.state.preview = null; MW.clearBrush();
  MW.cadExtent = 'trimmed'; MW.wantArc = false;
  if (featureBuilderHost(localStorage.getItem('mw3d-fb-layout')) === 'dialog') { setPaneOpen('dialog', true); MW.togglePanel('dialog', true); }
  MW.renderAll();
}

MW.startDistanceMode = function startDistanceMode() {
  MW.pe.tool = null;
  if (MW.state.features.filter((f) => f.type !== 'Abstand').length < 2) { MW.toast(tt('Fewer than two features – distance between two clicked points (Anchor).')); MW.startAnchor('Abstand'); return; }
  const s = MW.state.sel.filter((id) => MW.state.features.find((f) => f.id === id)?.type !== 'Abstand');
  MW.state.mode = { kind: 'dist', a: s[0] ?? null, b: s[1] ?? null, slot: s[0] != null && s[1] == null ? 1 : 0, comp: '3D' };
  MW.state.labelOffsets.delete(-1);
  MW.state.preview = null; MW.clearBrush();
  MW.proposeDimPlane(false);
  MW.updateDistancePreview();
  setPaneOpen('dialog', true); MW.togglePanel('dialog', true);
  MW.renderAll();
}

MW.stopMode = function stopMode() {
  MW.state.mode = null; MW.state.preview = null; MW.clearBrush(); MW.clearAuxHover();
  MW.viewer.controls.enabled = true; MW.viewer.showCursor(null, 1); MW.viewer.showSnap(null); MW.renderAll();
}
