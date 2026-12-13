// Scan-to-CAD color map. Distances are computed once; the color scale only remaps them.
import { averageDistancesAt, COLOR_SCALES, colorMapPayload, colorStats, deviationHistogram, distributionCurve, scaleColor, writeScaleColors, type OutColor } from '../core/colormap';
import { progressBegin, progressCancelled, progressEnd, progressPaint, progressUpdate, setProgressCancel } from '../progress';
import { buildCadBvh, cloneSerializedCadBvh, writeBvhDistances, type CadMesh } from '../core/cmapfast';
import type { MeshBVH, SerializedBVH } from 'three-mesh-bvh';
import { cad } from '../cadui';
import { t as tt } from '../i18n';
import { MW } from './mw';

interface ColorMapRec { id: number; name: string; visible: boolean; maxDist: number; tol: number; vmin: number; vmax: number; scale?: string; dist?: Float32Array }

MW.colorMaps = [] as ColorMapRec[];
MW.colorDist = new Map<number, Float32Array>();
MW.nextColorMap = 1;
MW.colorView = { mode: 'average' as 'average' | 'raw', radius: 2, under: '#141414' as OutColor, over: '#141414' as OutColor, scaleOpen: false, legendOpen: true, symmetric: true, steps: 0, legendX: null as number | null, legendY: null as number | null };
try { const lp = JSON.parse(localStorage.getItem('mw-cmap-legend') || 'null'); if (lp && isFinite(lp.x)) { MW.colorView.legendX = +lp.x; MW.colorView.legendY = +lp.y; } } catch { /* */ }

let cadPack: { sig: string; bvh: MeshBVH; mesh: CadMesh } | null = null;
const distCache = new Map<string, Float32Array>();

function cadSignature(): string | null {
  let sig = 0, n = 0, any = false;
  for (const f of cad.faces) {
    if (f.dropped) continue;
    const ix = (f.res?.tess ?? f.tess)?.indices;
    if (!ix?.length) continue;
    any = true;
    n += ix.length;
    sig = (Math.imul(sig, 33) + f.id + ix.length) | 0;
  }
  return any ? sig + ':' + n : null;
}

function cadMesh(): { sig: string; mesh: CadMesh } | null {
  const sig = cadSignature();
  if (!sig) return null;
  if (cadPack?.sig === sig) return { sig, mesh: cadPack.mesh };
  let totalPos = 0, totalIdx = 0;
  for (const f of cad.faces) {
    if (f.dropped) continue;
    const tess = f.res?.tess ?? f.tess;
    if (!tess?.positions || !tess?.indices?.length) continue;
    totalPos += tess.positions.length;
    totalIdx += tess.indices.length;
  }
  if (!totalIdx) return null;
  const positions = new Float32Array(totalPos);
  const indices = new Uint32Array(totalIdx);
  let po = 0, io = 0, base = 0;
  for (const f of cad.faces) {
    if (f.dropped) continue;
    const tess = f.res?.tess ?? f.tess;
    const p = tess?.positions, ix = tess?.indices;
    if (!p || !ix?.length) continue;
    positions.set(p, po);
    for (let i = 0; i < ix.length; i++) indices[io + i] = base + ix[i];
    po += p.length;
    io += ix.length;
    base += (p.length / 3) | 0;
  }
  return { sig, mesh: { positions, indices } };
}

function ensureBvh(built: { sig: string; mesh: CadMesh }) {
  if (cadPack?.sig === built.sig) return cadPack;
  const t0 = performance.now();
  const bvh = buildCadBvh(built.mesh);
  cadPack = { sig: built.sig, bvh, mesh: built.mesh };
  MW.colorTimings = { ...(MW.colorTimings ?? {}), indexMs: performance.now() - t0, tris: built.mesh.indices.length / 3 };
  return cadPack;
}

let queryPool: Worker[] | null = null;
let querySig = '';
let querySeq = 1;
const activeRejects = new Set<(err: Error) => void>();

function abortColorWorkers() {
  if (queryPool) {
    for (const w of queryPool) { try { w.terminate(); } catch { /* ignore */ } }
    queryPool = null;
  }
  querySig = '';
  const err = new Error('Cancelled');
  for (const rej of [...activeRejects]) rej(err);
  activeRejects.clear();
}

function queryWorkers(cadTris = 0): Worker[] {
  const cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) || 4;
  // Cap worker count on huge CAD meshes to keep total worker RAM comfortable.
  const cap = cadTris > 150000 ? 4 : 6;
  const want = Math.max(1, Math.min(cap, cores > 2 ? cores - 1 : cores));
  if (queryPool && queryPool.length !== want) {
    for (const w of queryPool) { try { w.terminate(); } catch { /* ignore */ } }
    queryPool = null;
    querySig = '';
  }
  if (!queryPool) {
    queryPool = Array.from({ length: want }, () => new Worker(new URL('../cmapworker.ts', import.meta.url), { type: 'module' }));
  }
  return queryPool;
}

function ask(w: Worker, msg: Record<string, unknown>, transfer: Transferable[] = []): Promise<any> {
  const id = querySeq++;
  return new Promise((res, rej) => {
    const cleanup = () => {
      w.removeEventListener('message', onMsg);
      w.removeEventListener('error', onErr);
      w.removeEventListener('messageerror', onMsgErr);
      activeRejects.delete(fail);
    };
    const fail = (err: Error) => { cleanup(); rej(err); };
    const onMsg = (e: MessageEvent) => {
      if (e.data?.id !== id) return;
      cleanup();
      if (e.data.error) rej(new Error(e.data.error));
      else res(e.data);
    };
    const onErr = (e: ErrorEvent) => fail(new Error(e.message || 'Color map worker crashed'));
    const onMsgErr = () => fail(new Error('Color map worker message error'));
    activeRejects.add(fail);
    w.addEventListener('message', onMsg);
    w.addEventListener('error', onErr);
    w.addEventListener('messageerror', onMsgErr);
    try {
      w.postMessage({ ...msg, id }, transfer);
    } catch (e) {
      fail(e instanceof Error ? e : new Error(String(e)));
    }
  });
}

async function poolDistances(positions: Float32Array, built: { sig: string; mesh: CadMesh }, maxDist: number, n: number, matrix: number[] | null): Promise<Float32Array> {
  const cadTris = (built.mesh.indices.length / 3) | 0;
  const ws = queryWorkers(cadTris);
  if (querySig !== built.sig) {
    // Build the BVH once in worker 0 and transfer serialized buffers (with version intact) to sibling workers.
    const p0 = built.mesh.positions.slice(), i0 = built.mesh.indices.slice();
    const r0 = await ask(ws[0], { op: 'init', positions: p0, indices: i0, share: ws.length > 1 }, [p0.buffer, i0.buffer]);
    if (MW.jobCancel || progressCancelled()) throw new Error('Cancelled');
    if (ws.length > 1 && r0.data) {
      const bvhData = r0.data as SerializedBVH;
      await Promise.all(ws.slice(1).map((w) => {
        const pw = built.mesh.positions.slice(), iw = built.mesh.indices.slice();
        const { copy, transfer } = cloneSerializedCadBvh(bvhData);
        transfer.push(pw.buffer, iw.buffer);
        return ask(w, { op: 'initSerialized', positions: pw, indices: iw, bvhData: copy }, transfer);
      }));
    }
    querySig = built.sig;
  }
  const full = new Float32Array(n);
  full.fill(Number.NaN);
  // Dynamic work-stealing in ~32k-point chunks balances uneven CAD density and keeps progress + cancel responsive.
  const chunkSize = Math.max(8192, Math.min(32768, Math.ceil(n / (ws.length * 6))));
  let nextStart = 0;
  let done = 0;
  await Promise.all(ws.map(async (w) => {
    while (nextStart < n) {
      if (MW.jobCancel || progressCancelled()) return;
      const a = nextStart;
      const b = Math.min(n, a + chunkSize);
      nextStart = b;
      const points = positions.slice(3 * a, 3 * b);
      const r = await ask(w, { op: 'query', points, maxDist, matrix }, [points.buffer]);
      if (MW.jobCancel || progressCancelled()) return;
      full.set(r.out as Float32Array, a);
      done += b - a;
      progressUpdate({ label: tt('Color map'), frac: done / n });
    }
  }));
  return full;
}

function scanPositions(): Float32Array {
  const model = MW.viewer?.model;
  if (!model) return new Float32Array(0);
  return model.geometry.getAttribute('position').array as Float32Array;
}

function poseMatrix(): number[] | null {
  const pose = MW.alignPose as number[] | undefined;
  if (!pose || pose.length !== 16) return null;
  const moved = Math.abs(pose[0] - 1) > 1e-12 || Math.abs(pose[5] - 1) > 1e-12 || Math.abs(pose[10] - 1) > 1e-12 || Math.abs(pose[12]) > 1e-12 || Math.abs(pose[13]) > 1e-12 || Math.abs(pose[14]) > 1e-12;
  return moved ? pose : null;
}

async function meshDistances(maxDist: number): Promise<Float32Array> {
  const local = scanPositions();
  const n = local.length / 3;
  const built = cadMesh();
  const full = new Float32Array(n);
  full.fill(Number.NaN);
  if (!built) return full;
  const maskSig = MW.weldMaskSignature?.() ?? '';
  const key = `${MW.activeAlign}|${built.sig}|${maxDist}|${n}|${maskSig}`;
  const hit = distCache.get(key);
  if (hit && hit.length === n) {
    MW.colorTimings = { ...(MW.colorTimings ?? {}), queryMs: 0, points: n, tris: built.mesh.indices.length / 3, cached: true };
    return hit;
  }
  const t0 = performance.now();
  let out: Float32Array<ArrayBufferLike> = full;
  if (n >= 20000 && typeof Worker !== 'undefined') {
    try { out = await poolDistances(local, built, maxDist, n, poseMatrix()) as Float32Array; }
    catch {
      if (MW.jobCancel || progressCancelled()) return full;
      // Reset broken pool before single-threaded fallback
      abortColorWorkers();
      out = full;
    }
  }
  if (MW.jobCancel || progressCancelled()) return full;
  if (out === full) {
    const pack = ensureBvh(built);
    const world = poseMatrix() ? MW.meshArrays().positions : local;
    const chunk = 20000;
    for (let i = 0; i < n; i += chunk) {
      writeBvhDistances(world, pack.bvh, pack.mesh, maxDist, full, i, Math.min(n, i + chunk));
      const frac = Math.min(n, i + chunk) / Math.max(n, 1);
      progressUpdate({ label: tt('Color map'), frac });
      if (MW.jobCancel || progressCancelled()) return full;
      await new Promise((r) => setTimeout(r, 0));
    }
    out = full;
  }
  if (MW.jobCancel || progressCancelled()) return out;
  if (maskSig && MW.applyWeldColorMask) {
    const world = poseMatrix() ? MW.meshArrays().positions : local;
    out = MW.applyWeldColorMask(world, out as Float32Array);
  }
  distCache.set(key, out);
  MW.colorTimings = { ...(MW.colorTimings ?? {}), queryMs: performance.now() - t0, points: n, tris: built.mesh.indices.length / 3, cached: false };
  return out;
}

MW.createColorMap = async function createColorMap() {
  const hasScan = !!MW.state.data;
  const hasCad = cad.faces.some((f) => !f.dropped);
  if (!hasScan && !hasCad) { MW.toast(tt('Color map needs a polygon scan and a CAD model.')); return; }
  if (!hasScan) { MW.toast(tt('Load a polygon scan first.')); return; }
  if (!hasCad) { MW.toast(tt('Import a CAD model first.')); return; }
  const maxDist = 3;
  const t0 = performance.now();
  MW.jobCancel = false;
  progressBegin(tt('Color map'));
  setProgressCancel(() => { MW.jobCancel = true; abortColorWorkers(); });
  await progressPaint();
  if (progressCancelled()) { setProgressCancel(() => {}); progressEnd(); MW.status(tt('Cancelled.')); return; }
  try {
    MW.status(tt('Color map…'));
    await new Promise((r) => setTimeout(r, 0));
    const dist = await meshDistances(maxDist);
    if (MW.jobCancel || progressCancelled()) { MW.status(tt('Cancelled.')); return; }
    const stats = colorStats(dist, 0.1);
    const rec: ColorMapRec = { id: MW.nextColorMap++, name: tt('Color map {0}', MW.colorMaps.length + 1), visible: true, maxDist, tol: 0.1, vmin: Math.min(-1, stats.min), vmax: Math.max(1, stats.max), scale: 'classic', dist };
    MW.checkpoint(tt('Color map {0}', rec.name));
    (MW.colorMaps as ColorMapRec[]).forEach((m) => { m.visible = false; });
    MW.colorMaps.push(rec);
    MW.colorDist.set(rec.id, dist);
    MW.renderAll();
    void ensureShown(rec).then(() => { if (rec.visible) MW.renderScene(); });
    MW.colorTimings = { ...(MW.colorTimings ?? {}), e2eMs: performance.now() - t0 };
    MW.status(tt('Color map: {0} points, mean {1} mm.', stats.n, stats.mean.toFixed(3)));
  } finally { setProgressCancel(() => {}); progressEnd(); }
};

/** Test hook: use the loaded scan triangles as a CAD shell so a colour-map timing needs no extra file. */
MW.installBenchCad = function installBenchCad() {
  const live = MW.meshArrays();
  if (!cad.name) cad.name = 'Bench';
  cad.faces.push({ id: cad.faces.length, dropped: false, visible: true, type: 'Ebene', area: 1, detail: '', tess: { positions: live.positions.slice(), indices: live.indices.slice() } } as (typeof cad.faces)[number]);
  cadPack = null;
  return { points: live.positions.length / 3, tris: live.indices.length / 3 };
};

function shownDistances(map: ColorMapRec & { shown?: Float32Array; shownFor?: Float32Array; shownRadius?: number }): Float32Array | null {
  const raw = map.dist ?? MW.colorDist.get(map.id);
  if (!raw) return null;
  if (MW.colorView.mode !== 'average') return raw;
  if (map.shown && map.shownFor === raw && map.shownRadius === MW.colorView.radius) return map.shown;
  return raw;
}

async function ensureShown(map: ColorMapRec & { shown?: Float32Array; shownFor?: Float32Array; shownRadius?: number }): Promise<Float32Array | null> {
  const raw = map.dist ?? MW.colorDist.get(map.id);
  if (!raw) return null;
  if (MW.colorView.mode !== 'average') return raw;
  if (map.shown && map.shownFor === raw && map.shownRadius === MW.colorView.radius) return map.shown;
  const local = scanPositions();
  if (local.length / 3 !== raw.length) return raw;
  const radius = MW.colorView.radius;
  let shown: Float32Array;
  if (raw.length >= 100000) {
    progressBegin(tt('Smoothing color map'));
    try {
      const positions = local.slice();
      const dist = raw.slice();
      const r = await MW.engine.call<{ dist: Float32Array }>({ op: 'smoothDist', positions, dist, radius }, [positions.buffer, dist.buffer]);
      shown = r.dist;
    } finally { progressEnd(); }
  } else shown = averageDistancesAt(local, raw, radius);
  map.shown = shown;
  map.shownFor = raw;
  map.shownRadius = radius;
  (map as { shownAlign?: number }).shownAlign = MW.activeAlign;
  return shown;
}

MW.ensureColorSmooth = async function ensureColorSmooth() {
  const map = (MW.colorMaps as ColorMapRec[]).find((m) => m.visible) as ColorMapRec & { shown?: Float32Array };
  if (!map) return;
  map.shown = undefined;
  await ensureShown(map);
  MW.renderScene();
};

MW.recomputeColorMaps = async function recomputeColorMaps() {
  const maps = MW.colorMaps as ColorMapRec[];
  const align = MW.activeAlign;
  MW.colorBusy = true;
  MW.jobCancel = false;
  progressBegin(tt('Color map'));
  setProgressCancel(() => { MW.jobCancel = true; abortColorWorkers(); });
  await progressPaint();
  try {
    if (progressCancelled()) return;
    await new Promise((r) => setTimeout(r, 0));
    if (MW.activeAlign !== align) return;
    if (!maps.length || !MW.state.data || !cad.faces.some((f) => !f.dropped)) return;
    for (const m of maps) {
      const dist = await meshDistances(m.maxDist);
      if (MW.activeAlign !== align || MW.jobCancel || progressCancelled()) return;
      const same = m.dist === dist && (m as { shownFor?: Float32Array }).shownFor === dist && (m as { shownAlign?: number }).shownAlign === align && (m as { shownRadius?: number }).shownRadius === MW.colorView.radius;
      m.dist = dist;
      MW.colorDist.set(m.id, dist);
      if (!same) (m as { shown?: Float32Array }).shown = undefined;
    }
  } finally {
    setProgressCancel(() => {});
    MW.colorBusy = false;
    progressEnd();
  }
  if (maps.some((m) => m.visible)) MW.renderScene();
  for (const m of maps) {
    if (!m.visible || (m as { shown?: Float32Array }).shown) continue;
    void ensureShown(m).then(() => { if (m.visible && MW.activeAlign === align) MW.renderScene(); });
  }
};

MW.recolorActiveMap = function recolorActiveMap() {
  const map = (MW.colorMaps as ColorMapRec[]).find((m) => m.visible);
  const dist = map ? shownDistances(map) : null;
  const colors = MW.viewer?.colors as Float32Array | null;
  if (!map || !dist || !colors || dist.length !== colors.length / 3) return;
  const view = MW.colorView;
  const paint = { under: view.under, over: view.over, steps: view.steps, ends: 'limits' as const };
  const scale = map.scale || 'classic';
  writeScaleColors(colors, dist, scale, map.vmin, map.vmax, map.tol, paint);
  MW.viewer.markColors();
  MW.viewer.commitColors();
  const el = document.getElementById('cad-colorbar');
  if (!el) return;
  const nBin = Math.max(8, view.steps || 12);
  const hist = deviationHistogram(dist, map.vmin, map.vmax, nBin);
  const curve = distributionCurve(hist.bins);
  const peak = Math.max(1, ...hist.bins, ...curve);
  const bars = [...el.querySelectorAll<HTMLElement>('.cb-hist i')];
  bars.forEach((bar, i) => {
    const p = hist.bins[i] ?? 0;
    const mid = map.vmin + (i + 0.5) / nBin * (map.vmax - map.vmin);
    const rgb = scaleColor(scale, mid, map.vmin, map.vmax, map.tol, paint);
    bar.style.height = Math.max(1, 16 * p / peak) + 'px';
    bar.title = p.toFixed(1) + '%';
    if (rgb) bar.style.background = `rgb(${rgb.map((v) => Math.round(v * 255)).join(',')})`;
  });
  const line = el.querySelector('.cb-curve polyline');
  if (line) line.setAttribute('points', curve.map((p, i) => `${i + 0.5},${(100 - 100 * p / peak).toFixed(2)}`).join(' '));
  const stats = colorStats(dist, map.tol);
  const st = el.querySelector('.cb-stats');
  if (st) st.textContent = `${tt('Min')} ${stats.min.toFixed(3)} · ${tt('Max')} ${stats.max.toFixed(3)} · ${tt('Mean')} ${stats.mean.toFixed(3)} · σ ${stats.std.toFixed(3)} · ${stats.inside.toFixed(0)}% ${tt('in tol')}`;
};

let colorPaintKey = '';
MW.applyColorMap = function applyColorMap() {
  const map = (MW.colorMaps as ColorMapRec[]).find((m) => m.visible);
  const bar = document.getElementById('cad-colorbar');
  if (!map) { colorPaintKey = ''; bar?.remove(); return; }
  const dist = shownDistances(map);
  const colors = MW.viewer?.colors as Float32Array | null;
  if (!dist || !colors || dist.length !== colors.length / 3) return;
  const view = MW.colorView;
  const paint = { under: view.under, over: view.over, steps: view.steps, ends: 'limits' as const };
  const scale = map.scale || 'classic';
  let sig = 0;
  for (let i = 0; i < dist.length; i += 8192) sig += dist[i];
  const key = `${map.id}|${map.vmin}|${map.vmax}|${map.tol}|${scale}|${view.under}|${view.over}|${view.steps}|${dist.length}|${sig}`;
  if (key === colorPaintKey) {
    const legend = document.getElementById('cad-colorbar');
    if (legend) {
      legend.classList.toggle('open', !!view.scaleOpen);
      legend.classList.toggle('collapsed', !view.legendOpen);
    }
    return;
  }
  colorPaintKey = key;
  writeScaleColors(colors, dist, scale, map.vmin, map.vmax, map.tol, paint);
  MW.viewer.markColors();
  const stats = colorStats(dist, map.tol);
  const nBin = Math.max(8, view.steps || 12);
  const hist = deviationHistogram(dist, map.vmin, map.vmax, nBin);
  const curve = distributionCurve(hist.bins);
  const peak = Math.max(1, ...hist.bins, ...curve);
  const css = (rgb: [number, number, number] | null) => rgb ? `rgb(${rgb.map((v) => Math.round(v * 255)).join(',')})` : 'rgba(80,90,100,.35)';
  const bars = hist.bins.map((p, i) => {
    const mid = map.vmin + (i + 0.5) / nBin * (map.vmax - map.vmin);
    const col = css(scaleColor(scale, mid, map.vmin, map.vmax, map.tol, paint));
    return `<i style="height:${Math.max(1, 16 * p / peak)}px;background:${col}" title="${p.toFixed(1)}%"></i>`;
  }).join('');
  const ramp = COLOR_SCALES.find((s) => s.id === scale)?.stops ?? COLOR_SCALES[0].stops;
  const barBg = `linear-gradient(90deg,${ramp.join(',')})`;
  const pts = curve.map((p, i) => `${i + 0.5},${(100 - 100 * p / peak).toFixed(2)}`).join(' ');
  const hex = (c: string) => c === 'yellow' ? '#f2d114' : c === 'hide' || c === 'black' || !/^#[0-9a-f]{6}$/i.test(c) ? '#141414' : c;
  const end = (side: 'under' | 'over', pct: number) => {
    const c = side === 'under' ? view.under : view.over;
    const label = side === 'under' ? tt('Below min') : tt('Above max');
    return `<span class="cb-end" title="${label} ${pct.toFixed(0)}%"><input type="color" class="cb-out" data-out="${side}" value="${hex(c)}" title="${label}"><button type="button" data-hide="${side}" class="${c === 'hide' ? 'on' : ''}" title="${tt('Hidden: do not draw points on this side')}">${tt('Hidden')}</button></span>`;
  };
  let el = bar;
  if (!el) { el = document.createElement('div'); el.id = 'cad-colorbar'; MW.viewer.el.appendChild(el); }
  el.classList.toggle('open', !!view.scaleOpen);
  el.classList.toggle('collapsed', !view.legendOpen);
  const span = Math.max(Math.abs(map.vmin), Math.abs(map.vmax));
  if (view.legendX != null) { el.style.left = view.legendX + 'px'; el.style.top = (view.legendY ?? 12) + 'px'; el.style.transform = 'none'; }
  el.innerHTML = `<button type="button" class="cb-tab" title="${tt('Show the color scale')}">${tt('Color map')}</button>
    <div class="cb-body"><div class="cb-title"><span>${MW.esc(map.name)}</span><span class="cb-stats">${tt('Min')} ${stats.min.toFixed(3)} · ${tt('Max')} ${stats.max.toFixed(3)} · ${tt('Mean')} ${stats.mean.toFixed(3)} · σ ${stats.std.toFixed(3)} · ${stats.inside.toFixed(0)}% ${tt('in tol')}</span><button type="button" class="cb-fold" title="${tt('Hide the color scale')}">▾</button></div>
    <div class="cb-scale">${end('under', hist.under)}<span class="cb-track"><span class="cb-bar" style="background:${barBg}"></span><span class="cb-hist">${bars}</span><svg class="cb-curve" viewBox="0 0 ${hist.bins.length} 100" preserveAspectRatio="none"><polyline points="${pts}"></polyline></svg></span>${end('over', hist.over)}</div>
    <div class="cb-ticks"><label>${tt('Min')}<input data-cm="vmin" value="${map.vmin}"></label><label title="${tt('Green band around zero. Points inside it are in tolerance. This is not a colour step and not the neighbourhood radius.')}">${tt('Tolerance band ±')}<input data-cm="tol" value="${map.tol}"></label><label>${tt('Max')}<input data-cm="vmax" value="${map.vmax}"></label></div>
    <div class="cb-edit">
      <label title="${tt('One ± value sets both limits.')}"><input type="checkbox" data-sym ${view.symmetric ? 'checked' : ''}> ${tt('Symmetric')}</label>
      <label title="${tt('Half-width of the color scale when Symmetric is on.')}">±<input data-cm="span" value="${span}"></label>
      <label>${tt('Min')}<input data-cm="vmin" value="${map.vmin}"></label>
      <label>${tt('Max')}<input data-cm="vmax" value="${map.vmax}"></label>
      <label title="${tt('Green band around zero. Points inside it are in tolerance. This is not the colour step and not the neighbourhood radius.')}">${tt('Tolerance band ±')}<input data-cm="tol" value="${map.tol}"></label>
      <label title="${tt('How many color steps sit between the limits. 0 keeps a smooth ramp.')}">${tt('Color steps')}<input data-cm="steps" value="${view.steps || 0}"></label>
    </div></div>`;
  const redraw = () => MW.renderScene();
  el.querySelector('.cb-title')?.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('.cb-fold')) return; view.scaleOpen = !view.scaleOpen; redraw(); });
  el.querySelector('.cb-fold')?.addEventListener('click', (e) => { e.stopPropagation(); view.legendOpen = false; redraw(); });
  el.querySelector('.cb-tab')?.addEventListener('click', () => { view.legendOpen = true; redraw(); });
  const title = el.querySelector('.cb-title');
  title?.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button, input, label')) return;
    const ev = e as PointerEvent;
    const box = el.getBoundingClientRect();
    const host = MW.viewer.el.getBoundingClientRect();
    const dx = ev.clientX - box.left, dy = ev.clientY - box.top;
    const move = (ev2: PointerEvent) => {
      view.legendX = Math.max(0, ev2.clientX - host.left - dx);
      view.legendY = Math.max(0, ev2.clientY - host.top - dy);
      el.style.left = view.legendX + 'px'; el.style.top = view.legendY + 'px'; el.style.transform = 'none';
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); try { localStorage.setItem('mw-cmap-legend', JSON.stringify({ x: view.legendX, y: view.legendY })); } catch { /* */ } };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  });
  el.querySelector<HTMLInputElement>('[data-sym]')!.onchange = (e) => { view.symmetric = (e.target as HTMLInputElement).checked; if (view.symmetric) { const a = Math.max(Math.abs(map.vmin), Math.abs(map.vmax), 0.01); map.vmin = -a; map.vmax = a; } redraw(); };
  const applyField = (input: HTMLInputElement, live: boolean) => {
    const k = input.dataset.cm;
    const v = Number(input.value.replace(',', '.'));
    if (!Number.isFinite(v)) return;
    if (k === 'span') { const a = Math.abs(v); map.vmin = -a; map.vmax = a; view.symmetric = true; }
    else if (k === 'tol') map.tol = Math.max(0, v);
    else if (k === 'steps') view.steps = Math.max(0, Math.round(v));
    else if (k === 'vmin' || k === 'vmax') { map[k] = v; view.symmetric = Math.abs(map.vmin + map.vmax) < 1e-6; }
    if (live) MW.recolorActiveMap?.();
    else redraw();
  };
  el.querySelectorAll<HTMLInputElement>('[data-cm]').forEach((input) => {
    input.addEventListener('change', () => applyField(input, false));
    input.addEventListener('input', () => applyField(input, true));
  });
  el.querySelectorAll<HTMLInputElement>('[data-out]').forEach((input) => input.addEventListener('change', () => { view[input.dataset.out === 'over' ? 'over' : 'under'] = input.value; redraw(); }));
  el.querySelectorAll<HTMLButtonElement>('[data-hide]').forEach((b) => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const k = b.dataset.hide === 'over' ? 'over' : 'under';
    view[k] = view[k] === 'hide' ? '#141414' : 'hide';
    redraw();
  }));
};

MW.colorMapTree = function colorMapTree(node: (html: string, cls: string, onClick?: (e: MouseEvent) => void, sel?: boolean, fid?: number, eye?: HTMLElement) => HTMLElement) {
  const maps = MW.colorMaps as ColorMapRec[];
  const showOne = (id: number, on: boolean) => { maps.forEach((o) => { o.visible = on && o.id === id; }); MW.renderAll(); };
  node(`<span class="tw">▾</span>◑ ${tt('Color maps')} (${maps.length})`, 'indent1 grp-cmap', undefined, false, undefined,
    MW.eyeBtn(maps.some((m) => m.visible), () => {
      if (!maps.length) return;
      if (maps.some((m) => m.visible)) maps.forEach((m) => { m.visible = false; });
      else showOne((maps.find((m) => m.id === MW.colorSel) ?? maps[maps.length - 1]).id, true);
      MW.renderAll();
    }));
  for (const m of maps) {
    const row = node(`${MW.esc(m.name)}`, 'indent2', () => { MW.colorSel = m.id; MW.renderTree(); }, MW.colorSel === m.id, undefined,
      MW.eyeBtn(m.visible, () => showOne(m.id, !m.visible)));
    row.title = tt('Scan to CAD, max {0} mm. The eye shows or hides this map.', m.maxDist);
    row.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); MW.openColorMapContext(e.clientX, e.clientY, m.id); };
  }
};

MW.openColorMapContext = function openColorMapContext(x: number, y: number, id: number) {
  const maps = MW.colorMaps as ColorMapRec[];
  const m = maps.find((o) => o.id === id);
  if (!m) return;
  const scales = COLOR_SCALES.map((s) => [`${(m.scale || 'classic') === s.id ? '✓ ' : ''}${MW.esc(s.name)}`, () => { m.scale = s.id; MW.renderScene(); }] as [string, () => void]);
  MW.showMenu(x, y, [
    [`ⓘ ${tt('Properties')}`, () => MW.showColorMapProps(id)],
    null,
    ...scales,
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
    <div class="row"><label>${tt('Color scale')}<select id="cmp-scale">${COLOR_SCALES.map((s) => `<option value="${s.id}" ${(m.scale || 'classic') === s.id ? 'selected' : ''}>${MW.esc(s.name)}</option>`).join('')}</select></label></div>
    <div class="kv"><div>${tt('Max distance')}</div><div>${m.maxDist} mm</div><div>${tt('Active')}</div><div>${m.visible ? tt('yes') : tt('no')}</div></div>
    <p class="note">${tt('Distances follow the active alignment and are recomputed when it changes.')}</p>
    <div class="row"><button type="button" class="btn primary" data-ok>${tt('Close')}</button></div></div>`;
  el.querySelector<HTMLInputElement>('#cmp-name')!.onchange = (e) => { const name = (e.target as HTMLInputElement).value.trim(); if (name) { MW.checkpoint(tt('Rename color map')); m.name = name; MW.renderAll(); } };
  el.querySelector<HTMLSelectElement>('#cmp-scale')!.onchange = (e) => { m.scale = (e.target as HTMLSelectElement).value; MW.renderScene(); };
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
  const rows = colorMapPayload(MW.colorMaps as ColorMapRec[]);
  if (!withDist) return rows;
  return rows.map((row, i) => {
    const dist = (MW.colorMaps as ColorMapRec[])[i]?.dist;
    return dist ? { ...row, dist: bytesToB64(dist.buffer.slice(dist.byteOffset, dist.byteOffset + dist.byteLength)) } : row;
  });
};

MW.restoreColorMaps = function restoreColorMaps(list: any[] | undefined, next?: number) {
  MW.colorMaps = (list ?? []).map((m) => {
    const dist = typeof m.dist === 'string' ? b64ToF32(m.dist) : m.dist instanceof Float32Array ? m.dist : undefined;
    if (dist) MW.colorDist.set(m.id, dist);
    return { id: m.id, name: String(m.name || 'Color map'), visible: !!m.visible, maxDist: m.maxDist ?? 3, tol: m.tol ?? 0.1, vmin: m.vmin ?? -1, vmax: m.vmax ?? 1, scale: m.scale || 'classic', dist };
  });
  MW.nextColorMap = next ?? (MW.colorMaps as ColorMapRec[]).reduce((n, m) => Math.max(n, m.id), 0) + 1;
};
