// Scan-to-CAD color map. Distances are computed once; the color scale only remaps them.
import { colorOf, colorStats, signedDistances, type Tri } from '../core/colormap';
import type { Vec3 } from '../core/linalg';
import { cad } from '../cadui';
import { t as tt } from '../i18n';
import { MW } from './mw';

interface ColorMapRec { id: number; name: string; visible: boolean; maxDist: number; tol: number; vmin: number; vmax: number; dist?: Float32Array }

MW.colorMaps = [] as ColorMapRec[];
MW.colorDist = new Map<number, Float32Array>();
MW.nextColorMap = 1;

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

MW.applyColorMap = function applyColorMap() {
  const map = (MW.colorMaps as ColorMapRec[]).find((m) => m.visible);
  const bar = document.getElementById('cad-colorbar');
  if (!map) { bar?.remove(); return; }
  const dist = map.dist ?? MW.colorDist.get(map.id);
  const colors = MW.viewer?.colors as Float32Array | null;
  if (!dist || !colors || dist.length !== colors.length / 3) { bar?.remove(); return; }
  for (let i = 0; i < dist.length; i++) {
    const rgb = colorOf(dist[i], map.vmin, map.vmax, map.tol);
    if (!rgb) continue;
    colors[3 * i] = rgb[0]; colors[3 * i + 1] = rgb[1]; colors[3 * i + 2] = rgb[2];
  }
  const stats = colorStats(dist, map.tol);
  let el = bar;
  if (!el) { el = document.createElement('div'); el.id = 'cad-colorbar'; MW.viewer.el.appendChild(el); }
  el.innerHTML = `<div class="cb-title">${MW.esc(map.name)}</div>
    <div class="cb-bar"></div>
    <div class="cb-ticks"><span>${map.vmin.toFixed(2)}</span><span>±${map.tol.toFixed(2)}</span><span>${map.vmax.toFixed(2)} mm</span></div>
    <div class="cb-stats">${tt('Min')} ${stats.min.toFixed(3)} · ${tt('Max')} ${stats.max.toFixed(3)} · ${tt('Mean')} ${stats.mean.toFixed(3)} · σ ${stats.std.toFixed(3)} · ${stats.inside.toFixed(0)}% ${tt('in tol')}</div>
    <div class="cb-edit"><label>${tt('Min')}<input data-cm="vmin" value="${map.vmin}"></label><label>${tt('Max')}<input data-cm="vmax" value="${map.vmax}"></label><label>±<input data-cm="tol" value="${map.tol}"></label></div>`;
  el.querySelectorAll<HTMLInputElement>('[data-cm]').forEach((input) => input.addEventListener('change', () => {
    const k = input.dataset.cm as 'vmin' | 'vmax' | 'tol';
    const v = Number(input.value.replace(',', '.'));
    if (!Number.isFinite(v)) return;
    map[k] = k === 'tol' ? Math.max(0, v) : v;
    MW.renderScene();
  }));
};

MW.colorMapTree = function colorMapTree(node: (html: string, cls: string, onClick?: (e: MouseEvent) => void, sel?: boolean) => HTMLElement) {
  const maps = MW.colorMaps as ColorMapRec[];
  if (!maps.length) return;
  node(`<span class="tw">▾</span>◑ ${tt('Color maps')} (${maps.length})`, 'indent1');
  for (const m of maps) {
    const row = node(`${m.visible ? '● ' : ''}${MW.esc(m.name)} <button type="button" class="tlink" data-cmx="${m.id}">✕</button>`, 'indent2', () => { maps.forEach((o) => { o.visible = o.id === m.id ? !o.visible : false; }); MW.renderAll(); }, m.visible);
    row.ondblclick = (e) => {
      e.stopPropagation();
      const name = prompt(tt('Name'), m.name);
      if (!name?.trim()) return;
      MW.checkpoint(tt('Rename color map'));
      m.name = name.trim();
      MW.renderAll();
    };
    row.querySelector<HTMLButtonElement>('[data-cmx]')!.onclick = (e) => { e.stopPropagation(); MW.checkpoint(tt('Delete color map')); MW.colorMaps = maps.filter((o) => o.id !== m.id); MW.colorDist.delete(m.id); MW.renderAll(); };
    row.title = tt('Scan to CAD, max {0} mm', m.maxDist);
  }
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
