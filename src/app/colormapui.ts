// Scan-to-CAD color map. Distances are computed once; the color scale only remaps them.
import { averageDistances, colorOf, colorStats, deviationHistogram, signedDistances, type OutColor, type Tri } from '../core/colormap';
import type { Vec3 } from '../core/linalg';
import { cad } from '../cadui';
import { t as tt } from '../i18n';
import { MW } from './mw';

interface ColorMapRec { id: number; name: string; visible: boolean; maxDist: number; tol: number; vmin: number; vmax: number; dist?: Float32Array }

MW.colorMaps = [] as ColorMapRec[];
MW.colorDist = new Map<number, Float32Array>();
MW.nextColorMap = 1;
MW.colorView = { mode: 'average' as 'average' | 'raw', radius: 2, fixed: 3, under: 'black' as OutColor, over: 'black' as OutColor, scaleOpen: false };

function trisOfCad(): Tri[] {
  const out: Tri[] = [];
  for (const f of cad.faces) {
    if (f.dropped) continue;
    const tess = f.res?.tess ?? f.tess;
    const p = tess?.positions, ix = tess?.indices;
    if (!p || !ix) continue;
    const step = Math.max(1, Math.floor(ix.length / 3 / 4000));
    for (let t = 0; t < ix.length / 3; t += step) {
      const a = ix[3 * t], b = ix[3 * t + 1], c = ix[3 * t + 2];
      out.push({
        a: [p[3 * a], p[3 * a + 1], p[3 * a + 2]],
        b: [p[3 * b], p[3 * b + 1], p[3 * b + 2]],
        c: [p[3 * c], p[3 * c + 1], p[3 * c + 2]],
      });
    }
  }
  return out;
}

function meshDistances(maxDist: number): Float32Array {
  const live = MW.meshArrays();
  const n = live.positions.length / 3;
  const step = Math.max(1, Math.ceil(n / 40000));
  const samples: Vec3[] = [];
  for (let i = 0; i < n; i += step) samples.push([live.positions[3 * i], live.positions[3 * i + 1], live.positions[3 * i + 2]]);
  const sparse = signedDistances(samples, trisOfCad(), maxDist);
  const full = new Float32Array(n);
  full.fill(Number.NaN);
  for (let k = 0; k < sparse.length; k++) {
    const d = sparse[k];
    if (!Number.isFinite(d)) continue;
    const end = Math.min(n, (k + 1) * step);
    for (let i = k * step; i < end; i++) full[i] = d;
  }
  return full;
}

MW.createColorMap = async function createColorMap() {
  const hasScan = !!MW.state.data;
  const hasCad = cad.faces.some((f) => !f.dropped);
  if (!hasScan && !hasCad) { MW.toast(tt('Color map needs a polygon scan and a CAD model.')); return; }
  if (!hasScan) { MW.toast(tt('Load a polygon scan first.')); return; }
  if (!hasCad) { MW.toast(tt('Import a CAD model first.')); return; }
  const maxDist = 3;
  MW.status(tt('Color map…'));
  await new Promise((r) => setTimeout(r, 0));
  const dist = meshDistances(maxDist);
  const stats = colorStats(dist, 0.1);
  const rec: ColorMapRec = { id: MW.nextColorMap++, name: tt('Color map {0}', MW.colorMaps.length + 1), visible: true, maxDist, tol: 0.1, vmin: Math.min(-1, stats.min), vmax: Math.max(1, stats.max), dist };
  MW.checkpoint(tt('Color map {0}', rec.name));
  (MW.colorMaps as ColorMapRec[]).forEach((m) => { m.visible = false; });
  MW.colorMaps.push(rec);
  MW.colorDist.set(rec.id, dist);
  MW.renderAll();
  MW.status(tt('Color map: {0} points, mean {1} mm.', stats.n, stats.mean.toFixed(3)));
};

function shownDistances(map: ColorMapRec & { shown?: Float32Array; shownFor?: Float32Array; shownRadius?: number }): Float32Array | null {
  const raw = map.dist ?? MW.colorDist.get(map.id);
  if (!raw) return null;
  if (MW.colorView.mode !== 'average') return raw;
  if (map.shown && map.shownFor === raw && map.shownRadius === MW.colorView.radius) return map.shown;
  const live = MW.meshArrays?.();
  if (!live || live.positions.length / 3 !== raw.length) return raw;
  const pts: Vec3[] = new Array(raw.length);
  const p = live.positions;
  for (let i = 0; i < raw.length; i++) pts[i] = [p[3 * i], p[3 * i + 1], p[3 * i + 2]];
  map.shown = averageDistances(pts, raw, MW.colorView.radius);
  map.shownFor = raw;
  map.shownRadius = MW.colorView.radius;
  return map.shown;
}

MW.recomputeColorMaps = async function recomputeColorMaps() {
  const maps = MW.colorMaps as ColorMapRec[];
  if (!maps.length || !MW.state.data || !cad.faces.some((f) => !f.dropped)) return;
  for (const m of maps) {
    const dist = meshDistances(m.maxDist);
    m.dist = dist;
    MW.colorDist.set(m.id, dist);
  }
};

MW.applyColorMap = function applyColorMap() {
  const map = (MW.colorMaps as ColorMapRec[]).find((m) => m.visible);
  const bar = document.getElementById('cad-colorbar');
  if (!map) { bar?.remove(); return; }
  const dist = shownDistances(map);
  const colors = MW.viewer?.colors as Float32Array | null;
  if (!dist || !colors || dist.length !== colors.length / 3) { bar?.remove(); return; }
  const view = MW.colorView;
  for (let i = 0; i < dist.length; i++) {
    const rgb = colorOf(dist[i], map.vmin, map.vmax, map.tol, { fixed: view.fixed, under: view.under, over: view.over });
    if (!rgb) continue;
    colors[3 * i] = rgb[0]; colors[3 * i + 1] = rgb[1]; colors[3 * i + 2] = rgb[2];
  }
  const stats = colorStats(dist, map.tol);
  const hist = deviationHistogram(dist, map.vmin, map.vmax, 12);
  const peak = Math.max(1, ...hist.bins, hist.under, hist.over);
  const bars = hist.bins.map((p) => `<i style="height:${Math.max(2, 28 * p / peak)}px" title="${p.toFixed(1)}%"></i>`).join('');
  const box = (side: 'under' | 'over', pct: number) => {
    const c = side === 'under' ? view.under : view.over;
    const paint = c === 'hide' ? 'transparent' : c === 'yellow' ? '#f2d20a' : '#111';
    return `<button type="button" class="cb-out" data-out="${side}" title="${tt('Out of range')} ${pct.toFixed(0)}%" style="background:${paint};${c === 'hide' ? 'opacity:.35' : ''}"></button>`;
  };
  let el = bar;
  if (!el) { el = document.createElement('div'); el.id = 'cad-colorbar'; MW.viewer.el.appendChild(el); }
  el.classList.toggle('open', !!view.scaleOpen);
  el.innerHTML = `<div class="cb-title">${MW.esc(map.name)}</div>
    <div class="cb-scale">${box('under', hist.under)}<span class="cb-track"><span class="cb-bar"></span><span class="cb-hist">${bars}</span></span>${box('over', hist.over)}</div>
    <div class="cb-ticks"><span>${map.vmin.toFixed(2)}</span><span>±${map.tol.toFixed(2)}</span><span>${map.vmax.toFixed(2)} mm</span></div>
    <div class="cb-stats">${tt('Min')} ${stats.min.toFixed(3)} · ${tt('Max')} ${stats.max.toFixed(3)} · ${tt('Mean')} ${stats.mean.toFixed(3)} · σ ${stats.std.toFixed(3)} · ${stats.inside.toFixed(0)}% ${tt('in tol')}</div>
    <div class="cb-edit"><label>${tt('Min')}<input data-cm="vmin" value="${map.vmin}"></label><label>${tt('Max')}<input data-cm="vmax" value="${map.vmax}"></label><label>±<input data-cm="tol" value="${map.tol}"></label></div>`;
  el.querySelector('.cb-title')?.addEventListener('click', () => { view.scaleOpen = !view.scaleOpen; MW.renderScene(); });
  el.querySelectorAll<HTMLInputElement>('[data-cm]').forEach((input) => input.addEventListener('change', () => {
    const k = input.dataset.cm as 'vmin' | 'vmax' | 'tol';
    const v = Number(input.value.replace(',', '.'));
    if (!Number.isFinite(v)) return;
    map[k] = k === 'tol' ? Math.max(0, v) : v;
    MW.renderScene();
  }));
  el.querySelectorAll<HTMLButtonElement>('[data-out]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const k = b.dataset.out === 'over' ? 'over' : 'under';
    const order: OutColor[] = ['black', 'yellow', 'hide'];
    view[k] = order[(order.indexOf(view[k]) + 1) % order.length];
    MW.renderScene();
  }));
};

MW.colorMapTree = function colorMapTree(node: (html: string, cls: string, onClick?: (e: MouseEvent) => void, sel?: boolean) => HTMLElement) {
  const maps = MW.colorMaps as ColorMapRec[];
  node(`<span class="tw">▾</span>◑ ${tt('Color maps')} (${maps.length})`, 'indent1 grp-cmap');
  for (const m of maps) {
    const row = node(`${m.visible ? '● ' : ''}${MW.esc(m.name)}`, 'indent2', () => { maps.forEach((o) => { o.visible = o.id === m.id; }); MW.renderAll(); }, m.visible);
    row.title = tt('Scan to CAD, max {0} mm', m.maxDist);
    row.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); MW.openColorMapContext(e.clientX, e.clientY, m.id); };
  }
};

MW.openColorMapContext = function openColorMapContext(x: number, y: number, id: number) {
  const maps = MW.colorMaps as ColorMapRec[];
  const m = maps.find((o) => o.id === id);
  if (!m) return;
  MW.showMenu(x, y, [
    [m.visible ? `○ ${tt('Deactivate')}` : `● ${tt('Activate')}`, () => { maps.forEach((o) => { o.visible = o.id === id ? !m.visible : false; }); MW.renderAll(); }],
    [`ⓘ ${tt('Properties')}`, () => MW.showColorMapProps(id)],
    null,
    [`✕ ${tt('Delete')}`, () => { MW.checkpoint(tt('Delete color map')); MW.colorMaps = maps.filter((o) => o.id !== id); MW.colorDist.delete(id); MW.renderAll(); }],
  ]);
};

MW.showColorMapProps = function showColorMapProps(id: number) {
  const m = (MW.colorMaps as ColorMapRec[]).find((o) => o.id === id);
  if (!m) return;
  document.getElementById('cmap-props')?.remove();
  const el = document.createElement('div'); el.id = 'cmap-props'; el.className = 'modal';
  el.innerHTML = `<div class="od-box"><h3>${MW.esc(m.name)}</h3>
    <div class="row"><label>${tt('Name')}<input id="cmp-name" value="${MW.esc(m.name)}"></label></div>
    <div class="kv"><div>${tt('Max distance')}</div><div>${m.maxDist} mm</div><div>${tt('Active')}</div><div>${m.visible ? tt('yes') : tt('no')}</div></div>
    <p class="note">${tt('Distances follow the active alignment and are recomputed when it changes.')}</p>
    <div class="row"><button type="button" class="btn primary" data-ok>${tt('Close')}</button></div></div>`;
  el.querySelector<HTMLInputElement>('#cmp-name')!.onchange = (e) => { const name = (e.target as HTMLInputElement).value.trim(); if (name) { MW.checkpoint(tt('Rename color map')); m.name = name; MW.renderAll(); } };
  el.querySelector('[data-ok]')!.addEventListener('click', () => el.remove());
  el.addEventListener('pointerdown', (ev) => { if (ev.target === el) el.remove(); });
  document.body.appendChild(el);
};

function bytesToB64(buf: ArrayBufferLike): string {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, Math.min(i + 0x8000, bytes.length)));
  return btoa(s);
}

function b64ToF32(s: string): Float32Array {
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Float32Array(bytes.buffer);
}

MW.colorMapRecords = function colorMapRecords(withDist: boolean) {
  return (MW.colorMaps as ColorMapRec[]).map((m) => ({
    id: m.id, name: m.name, visible: m.visible, maxDist: m.maxDist, tol: m.tol, vmin: m.vmin, vmax: m.vmax,
    dist: withDist && m.dist ? bytesToB64(m.dist.buffer.slice(m.dist.byteOffset, m.dist.byteOffset + m.dist.byteLength)) : undefined,
  }));
};

MW.restoreColorMaps = function restoreColorMaps(list: any[] | undefined, next?: number) {
  MW.colorMaps = (list ?? []).map((m) => {
    const dist = typeof m.dist === 'string' ? b64ToF32(m.dist) : m.dist instanceof Float32Array ? m.dist : undefined;
    if (dist) MW.colorDist.set(m.id, dist);
    return { id: m.id, name: String(m.name || 'Color map'), visible: !!m.visible, maxDist: m.maxDist ?? 3, tol: m.tol ?? 0.1, vmin: m.vmin ?? -1, vmax: m.vmax ?? 1, dist };
  });
  MW.nextColorMap = next ?? (MW.colorMaps as ColorMapRec[]).reduce((n, m) => Math.max(n, m.id), 0) + 1;
};
