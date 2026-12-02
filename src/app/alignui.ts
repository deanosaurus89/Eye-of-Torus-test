// Alignment (Beta): one 4×4 moves the polygon mesh and every measured feature. The CAD model stays put.
import { eye, featureBestFit, frame321, icpPointToPlane, invertRigid, kabsch, mul, transformDir, transformPoint, type FrameEl, type Mat4 } from '../core/align';
import { snapToCadEdges } from '../core/cadsnap';
import { nearestTriangleVertex } from '../core/vertsnap';
import type { Vec3 } from '../core/linalg';
import { norm } from '../core/linalg';
import { cad, cadPickHit } from '../cadui';
import { t as tt } from '../i18n';
import { mwApp } from './appapi';
import { MW } from './mw';

interface AlignRec {
  id: number;
  name: string;
  /** Absolute pose of the mesh relative to the imported mesh. */
  matrix: number[];
  kind: 'points' | 'icp' | 'frame' | 'features';
  note: string;
}

interface AlignMode {
  kind: 'points' | 'icp' | 'frame' | 'features';
  pairs: { mesh: Vec3; cad: Vec3 }[];
  wait: 'mesh' | 'cad';
  maxDist: number;
  iters: number;
  lock: Record<'tx' | 'ty' | 'tz' | 'rx' | 'ry' | 'rz', boolean>;
  priA: number; priN: number; secA: number; secN: number; terA: number; terN: number;
  featIds: number[];
  last: string;
}

MW.alignments = [] as AlignRec[];
MW.activeAlign = 0;
MW.alignPose = eye();
MW.nextAlign = 1;
MW.alignMode = null as AlignMode | null;
const api = mwApp();
if (api) {
  Object.defineProperty(api, 'activeAlign', { configurable: true, get: () => MW.activeAlign });
  Object.defineProperty(api, 'alignments', { configurable: true, get: () => MW.alignments });
}

MW.resetAlign = function resetAlign() {
  MW.alignments = [];
  MW.activeAlign = 0;
  MW.alignPose = eye();
  MW.nextAlign = 1;
  MW.alignMode = null;
  MW.viewer?.showSnap?.(null);
};

function isVec(v: unknown): v is Vec3 {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number');
}

function xformFit(fit: any, m: Mat4) {
  if (!fit) return;
  for (const k of ['center', 'apex']) if (isVec(fit[k])) fit[k] = transformPoint(m, fit[k]);
  for (const k of ['normal', 'direction']) if (isVec(fit[k])) fit[k] = transformDir(m, fit[k]);
  if (Array.isArray(fit.pts)) fit.pts = fit.pts.map((p: Vec3) => transformPoint(m, p));
}

function xformFeatures(m: Mat4) {
  for (const f of MW.state.features) {
    const ist = f.ist as { fit?: unknown; aux?: { plane?: unknown }; anchor?: { pts?: Vec3[] } } | undefined;
    xformFit(ist?.fit, m);
    xformFit(ist?.aux?.plane, m);
    if (Array.isArray(ist?.anchor?.pts)) ist.anchor.pts = ist.anchor.pts.map((p) => transformPoint(m, p));
    if (isVec(f.dim?.plane)) f.dim.plane = transformDir(m, f.dim.plane);
    if (isVec(f.ang?.plane)) f.ang.plane = transformDir(m, f.ang.plane);
  }
}

async function moveMesh(delta: Mat4) {
  if (!MW.viewer?.model || !MW.state.data) return;
  const live = MW.meshArrays();
  const pos = new Float32Array(live.positions.length);
  for (let i = 0; i < pos.length; i += 3) {
    const p = transformPoint(delta, [live.positions[i], live.positions[i + 1], live.positions[i + 2]]);
    pos[i] = p[0]; pos[i + 1] = p[1]; pos[i + 2] = p[2];
  }
  const r = await MW.engine.call<any>({ op: 'loadRaw', name: MW.state.data.name, positions: pos, indices: live.indices.slice() });
  MW.viewer.setModel(r.positions, r.indices, r.normals, true);
}

/** Apply `delta` to the live mesh and measured features. Caller already took the undo snapshot. */
async function moveBy(delta: Mat4) {
  await moveMesh(delta);
  xformFeatures(delta);
  MW.ptsCache?.clear?.();
}

function nearly(a: number[], b: number[]) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1e-8) return false;
  return true;
}

MW.activateAlign = async function activateAlign(id: number) {
  if (!MW.state.data) { MW.toast(tt('Import a polygon model first.')); return; }
  const target = id === 0 ? eye() : MW.alignments.find((a: AlignRec) => a.id === id)?.matrix;
  if (!target) return;
  if (MW.activeAlign === id && nearly(MW.alignPose, target)) return;
  const name = id === 0 ? tt('Original') : MW.alignments.find((a: AlignRec) => a.id === id)?.name;
  MW.checkpoint(tt('Activate {0}', name), true);
  await moveBy(mul(target, invertRigid(MW.alignPose)));
  MW.alignPose = target.slice();
  MW.activeAlign = id;
  MW.renderAll();
  MW.status(id === 0 ? tt('Original mesh. Measured features moved back with it.') : tt('Alignment “{0}” is active.', name));
};

MW.deleteAlign = async function deleteAlign(id: number) {
  const rec = MW.alignments.find((a: AlignRec) => a.id === id);
  if (!rec) return;
  MW.checkpoint(tt('Delete {0}', rec.name), MW.activeAlign === id);
  if (MW.activeAlign === id) {
    await moveBy(invertRigid(MW.alignPose));
    MW.alignPose = eye();
    MW.activeAlign = 0;
  }
  MW.alignments = MW.alignments.filter((a: AlignRec) => a.id !== id);
  MW.renderAll();
};

async function storeAlign(name: string, delta: Mat4, kind: AlignRec['kind'], note: string) {
  MW.checkpoint(tt('Alignment {0}', name), true);
  const rec: AlignRec = { id: MW.nextAlign++, name, matrix: mul(delta, MW.alignPose), kind, note };
  MW.alignments.push(rec);
  await moveBy(delta);
  MW.alignPose = rec.matrix.slice();
  MW.activeAlign = rec.id;
  MW.renderAll();
  MW.status(note);
}

function blankMode(kind: AlignMode['kind']): AlignMode {
  const diag = MW.state.data?.diag ?? 100;
  return {
    kind, pairs: [], wait: 'mesh', maxDist: Math.max(1, +(diag * 0.02).toFixed(2)), iters: 20,
    lock: { tx: false, ty: false, tz: false, rx: false, ry: false, rz: false },
    priA: 0, priN: 0, secA: 0, secN: 0, terA: 0, terN: 0, featIds: [], last: '',
  };
}

MW.beginAlign = function beginAlign(kind: AlignMode['kind']) {
  if (!MW.state.data) { MW.toast(tt('Import a polygon model first.')); return; }
  if ((kind === 'points' || kind === 'icp') && !cad.faces.some((f) => !f.dropped)) { MW.toast(tt('Import a CAD model first.')); return; }
  MW.state.mode = null;
  MW.alignMode = blankMode(kind);
  MW.renderAll();
  MW.status(kind === 'points' ? tt('Pick a mesh vertex, then the matching CAD point. At least 3 pairs.') : tt('Alignment (Beta).'));
};

MW.cancelAlign = function cancelAlign() {
  MW.alignMode = null;
  MW.viewer?.showSnap?.(null);
  MW.renderAll();
};

function meshSnap(x: number, y: number): Vec3 | null {
  const hit = MW.viewer.pick(x, y);
  if (!hit || hit.tri < 0 || !MW.viewer.model) return null;
  const g = MW.viewer.model.geometry;
  const pos = g.getAttribute('position')?.array as ArrayLike<number> | undefined;
  const idx = g.index?.array as ArrayLike<number> | undefined;
  if (!pos || !idx) return [...hit.point] as Vec3;
  return nearestTriangleVertex(pos, idx, hit.tri, hit.point)?.point ?? ([...hit.point] as Vec3);
}

function cadSnap(x: number, y: number, touch: boolean): Vec3 | null {
  const h = cadPickHit(x, y, touch);
  if (!h) return null;
  const face = cad.faces[h.id];
  const tol = Math.max(1.2, (MW.edgeTol?.(touch) ?? 2) * 0.5);
  return (snapToCadEdges(h.p, face?.geom?.edges ?? [], tol)?.point ?? h.p) as Vec3;
}

MW.alignHover = function alignHover(x: number, y: number) {
  const m = MW.alignMode as AlignMode | null;
  if (!m || m.kind !== 'points') { MW.viewer.showSnap(null); return; }
  const p = m.wait === 'mesh' ? meshSnap(x, y) : cadSnap(x, y, false);
  MW.viewer.showSnap(p);
};

MW.alignClick = function alignClick(x: number, y: number, touch: boolean) {
  const m = MW.alignMode as AlignMode | null;
  if (!m || m.kind !== 'points') return;
  if (m.wait === 'mesh') {
    const p = meshSnap(x, y);
    if (!p) { MW.status(tt('No mesh vertex under the pointer.')); return; }
    m.pairs.push({ mesh: p, cad: p });
    m.wait = 'cad';
    MW.status(tt('Pair {0}: now pick the CAD point.', m.pairs.length));
  } else {
    const p = cadSnap(x, y, touch);
    if (!p) { MW.status(tt('No CAD point under the pointer.')); return; }
    m.pairs[m.pairs.length - 1].cad = p;
    m.wait = 'mesh';
    MW.status(tt('{0} pairs. Pick the next mesh vertex, or Solve.', m.pairs.length));
  }
  MW.renderDialog();
};

MW.alignFromPairs = async function alignFromPairs(pairs: { mesh: Vec3; cad: Vec3 }[]) {
  if (pairs.length < 3) throw new Error('At least 3 pairs');
  const delta = kabsch(pairs.map((p) => p.mesh), pairs.map((p) => p.cad));
  const err = pairs.map((p) => norm([transformPoint(delta, p.mesh)[0] - p.cad[0], transformPoint(delta, p.mesh)[1] - p.cad[1], transformPoint(delta, p.mesh)[2] - p.cad[2]]));
  const rms = Math.sqrt(err.reduce((s, e) => s + e * e, 0) / err.length);
  await storeAlign(tt('N-point {0}', MW.nextAlign), delta, 'points', tt('N-point: {0} pairs, RMS {1} mm.', pairs.length, rms.toFixed(3)));
};

function cloudOfMesh(): Vec3[] {
  const live = MW.meshArrays();
  const n = live.positions.length / 3;
  const step = Math.max(1, Math.floor(n / 800));
  const out: Vec3[] = [];
  for (let i = 0; i < n; i += step) out.push([live.positions[3 * i], live.positions[3 * i + 1], live.positions[3 * i + 2]]);
  return out;
}

function cloudOfCad(): { p: Vec3; n: Vec3 }[] {
  const out: { p: Vec3; n: Vec3 }[] = [];
  for (const f of cad.faces) {
    if (f.dropped) continue;
    const tess = f.res?.tess ?? f.tess;
    const p = tess?.positions as Float32Array | undefined;
    const ix = tess?.indices as Uint32Array | undefined;
    if (!p || !ix) continue;
    const tris = ix.length / 3;
    const step = Math.max(1, Math.floor(tris / 500));
    for (let t = 0; t < tris; t += step) {
      const a = ix[3 * t], b = ix[3 * t + 1], c = ix[3 * t + 2];
      const pa: Vec3 = [p[3 * a], p[3 * a + 1], p[3 * a + 2]];
      const pb: Vec3 = [p[3 * b], p[3 * b + 1], p[3 * b + 2]];
      const pc: Vec3 = [p[3 * c], p[3 * c + 1], p[3 * c + 2]];
      const n: Vec3 = [
        (pb[1] - pa[1]) * (pc[2] - pa[2]) - (pb[2] - pa[2]) * (pc[1] - pa[1]),
        (pb[2] - pa[2]) * (pc[0] - pa[0]) - (pb[0] - pa[0]) * (pc[2] - pa[2]),
        (pb[0] - pa[0]) * (pc[1] - pa[1]) - (pb[1] - pa[1]) * (pc[0] - pa[0]),
      ];
      const ln = Math.hypot(n[0], n[1], n[2]);
      if (ln < 1e-12) continue;
      out.push({ p: [(pa[0] + pb[0] + pc[0]) / 3, (pa[1] + pb[1] + pc[1]) / 3, (pa[2] + pb[2] + pc[2]) / 3], n: [n[0] / ln, n[1] / ln, n[2] / ln] });
    }
  }
  return out;
}

MW.runIcp = async function runIcp() {
  const m = MW.alignMode as AlignMode;
  const src = cloudOfMesh();
  const tgt = cloudOfCad();
  if (src.length < 10 || tgt.length < 10) { MW.toast(tt('Need a mesh and a CAD model.')); return; }
  const lock: Record<string, boolean> = {};
  for (const k of Object.keys(m.lock) as (keyof AlignMode['lock'])[]) if (m.lock[k]) lock[k] = true;
  let pose = eye();
  let last: { matrix: number[]; rms: number; max: number; n: number } = { matrix: pose, rms: 0, max: 0, n: 0 };
  MW.status(tt('Best-fit running…'));
  for (let i = 0; i < m.iters; i++) {
    last = icpPointToPlane(src, tgt, { maxDist: m.maxDist, iters: 1, lock, step: 1 }, pose);
    pose = last.matrix;
    if (i % 2 === 1) await new Promise((r) => setTimeout(r, 0));
  }
  const note = tt('Best-fit: RMS {0} mm, max {1} mm, {2} points.', last.rms.toFixed(3), last.max.toFixed(3), last.n);
  await storeAlign(tt('Best-fit {0}', MW.nextAlign), pose, 'icp', note);
};

function elOf(fit: any, role: 'pri' | 'sec' | 'ter'): FrameEl | null {
  if (!fit?.center) return null;
  const dir: Vec3 = isVec(fit.normal) ? fit.normal : isVec(fit.direction) ? fit.direction : [0, 0, 1];
  if (role === 'pri') {
    if (fit.type === 'Ebene') return { kind: 'plane', origin: fit.center, dir };
    if (fit.type === 'Zylinder' || fit.type === 'Kegel') return { kind: 'axis', origin: fit.center, dir };
  } else if (role === 'sec') {
    if (fit.type === 'Ebene') return { kind: 'plane', origin: fit.center, dir };
    if (fit.type === 'Linie' || fit.type === 'Zylinder' || fit.type === 'Kegel') return { kind: 'axis', origin: fit.center, dir };
  } else if (fit.type === 'Punkt' || fit.type === 'Kreis' || fit.type === 'Kugel') return { kind: 'point', origin: fit.center, dir };
  else if (fit.type === 'Ebene') return { kind: 'plane', origin: fit.center, dir };
  return null;
}

function fitOf(id: number, side: 'ist' | 'soll') {
  const f = MW.state.features.find((x) => x.id === id);
  return side === 'ist' ? f?.ist?.fit : f?.soll?.fit;
}

MW.runFrame = async function runFrame() {
  const m = MW.alignMode as AlignMode;
  const a = [elOf(fitOf(m.priA, 'ist'), 'pri'), elOf(fitOf(m.secA, 'ist'), 'sec'), elOf(fitOf(m.terA, 'ist'), 'ter')];
  const n = [elOf(fitOf(m.priN, 'soll'), 'pri'), elOf(fitOf(m.secN, 'soll'), 'sec'), elOf(fitOf(m.terN, 'soll'), 'ter')];
  if (a.some((x) => !x) || n.some((x) => !x)) { MW.toast(tt('Pick a primary, a secondary and a tertiary pair. The actual is measured, the nominal is CAD.')); return; }
  const delta = frame321(a as [FrameEl, FrameEl, FrameEl], n as [FrameEl, FrameEl, FrameEl]);
  await storeAlign(tt('3-2-1 {0}', MW.nextAlign), delta, 'frame', tt('3-2-1 frame applied. Primary, then secondary, then tertiary.'));
};

function sampleOf(fit: any, name: string) {
  if (!fit?.center) return null;
  const dir = fit.type === 'Ebene' || fit.type === 'Zylinder' || fit.type === 'Kegel' || fit.type === 'Linie'
    ? (isVec(fit.normal) ? fit.normal : fit.direction) : undefined;
  return { name, center: fit.center as Vec3, dir: dir as Vec3 | undefined };
}

MW.runFeatFit = async function runFeatFit() {
  const m = MW.alignMode as AlignMode;
  const actual = [], nominal = [];
  for (const id of m.featIds) {
    const f = MW.state.features.find((x) => x.id === id);
    const a = sampleOf(f?.ist?.fit, f?.name ?? String(id));
    const n = sampleOf(f?.soll?.fit, f?.name ?? String(id));
    if (a && n) { actual.push(a); nominal.push(n); }
  }
  if (actual.length < 3) { MW.toast(tt('Tick at least 3 features that have both a measured and a nominal geometry.')); return; }
  const r = featureBestFit(actual, nominal);
  const lines = r.residuals.map((e) => `${e.name}: ${e.residual.toFixed(3)} mm`).join(' · ');
  m.last = lines;
  await storeAlign(tt('Feature fit {0}', MW.nextAlign), r.matrix, 'features', tt('Feature fit. {0}', lines));
};

MW.alignTree = function alignTree(node: (html: string, cls: string, onClick?: () => void, sel?: boolean) => HTMLElement) {
  node(`<span class="tw">▾</span>▣ ${tt('Alignments')} <span class="beta">Beta</span>`, 'indent1');
  node(`${MW.activeAlign === 0 ? '● ' : ''}${tt('Original')}`, 'indent2', () => { void MW.activateAlign(0); }, MW.activeAlign === 0);
  for (const a of MW.alignments as AlignRec[]) {
    const row = node(`${MW.activeAlign === a.id ? '● ' : ''}${MW.esc(a.name)} <button type="button" class="tlink" data-del="${a.id}">✕</button>`, 'indent2', () => { void MW.activateAlign(a.id); }, MW.activeAlign === a.id);
    row.title = a.note;
    row.querySelector<HTMLButtonElement>('[data-del]')!.onclick = (e) => { e.stopPropagation(); void MW.deleteAlign(a.id); };
  }
};

function featOptions(pred: (f: any) => boolean, selected: number) {
  const rows = MW.state.features.filter(pred);
  return `<option value="0">—</option>` + rows.map((f) => `<option value="${f.id}"${f.id === selected ? ' selected' : ''}>${MW.esc(f.name)}</option>`).join('');
}

MW.renderAlignDialog = function renderAlignDialog(d: HTMLElement) {
  const m = MW.alignMode as AlignMode;
  const pairs = m.kind === 'points' ? `<p>${tt('Pairs')}: <b>${m.pairs.length}</b> · ${m.wait === 'mesh' ? tt('next: mesh vertex') : tt('next: CAD point')}</p>
    <div class="row"><button class="btn" data-undo ${m.pairs.length ? '' : 'disabled'}>${tt('Remove last')}</button>
    <button class="btn primary" data-solve ${m.pairs.length >= 3 && m.wait === 'mesh' ? '' : 'disabled'}>${tt('Solve')}</button></div>` : '';
  const icp = m.kind === 'icp' ? `<div class="row"><label>${tt('Max distance')}<input data-k="maxDist" value="${m.maxDist}"></label>
    <label>${tt('Iterations')}<input data-k="iters" value="${m.iters}"></label></div>
    <p>${tt('Lock')}</p>
    <div class="seg">${(['tx', 'ty', 'tz', 'rx', 'ry', 'rz'] as const).map((k) => `<button data-lock="${k}" class="${m.lock[k] ? 'on' : ''}">${k}</button>`).join('')}</div>
    <div class="row"><button class="btn primary" data-icp>${tt('Run best-fit')}</button></div>` : '';
  const has = (side: 'ist' | 'soll', types: string[]) => (f: any) => types.includes(side === 'ist' ? f.ist?.fit?.type : f.soll?.fit?.type);
  const frame = m.kind === 'frame' ? `<p>${tt('Actual is the measured feature. Nominal is the CAD feature. Primary plane or axis, then secondary, then tertiary.')}</p>
    <div class="kv">
      <div>${tt('Primary')}</div><div><select data-f="priA">${featOptions(has('ist', ['Ebene', 'Zylinder', 'Kegel']), m.priA)}</select> <select data-f="priN">${featOptions(has('soll', ['Ebene', 'Zylinder', 'Kegel']), m.priN)}</select></div>
      <div>${tt('Secondary')}</div><div><select data-f="secA">${featOptions(has('ist', ['Linie', 'Ebene', 'Zylinder', 'Kegel']), m.secA)}</select> <select data-f="secN">${featOptions(has('soll', ['Linie', 'Ebene', 'Zylinder', 'Kegel']), m.secN)}</select></div>
      <div>${tt('Tertiary')}</div><div><select data-f="terA">${featOptions(has('ist', ['Punkt', 'Kreis', 'Kugel', 'Ebene']), m.terA)}</select> <select data-f="terN">${featOptions(has('soll', ['Punkt', 'Kreis', 'Kugel', 'Ebene']), m.terN)}</select></div>
    </div>
    <div class="row"><button class="btn primary" data-frame>${tt('Apply 3-2-1')}</button></div>` : '';
  const both = MW.state.features.filter((f) => f.ist?.fit && f.soll?.fit);
  const feat = m.kind === 'features' ? `<p>${tt('Features with both a measured and a nominal geometry. At least 3.')}</p>
    ${both.map((f) => `<label><input type="checkbox" data-id="${f.id}" ${m.featIds.includes(f.id) ? 'checked' : ''}> ${MW.esc(f.name)}</label>`).join('<br>')}
    <div class="row"><button class="btn primary" data-feat ${both.length >= 3 ? '' : 'disabled'}>${tt('Feature best-fit')}</button></div>
    ${m.last ? `<p>${m.last}</p>` : ''}` : '';
  d.innerHTML = `<h3>${tt('Alignment')} <span class="beta">Beta</span></h3><p class="note">${tt('The mesh and every measured feature move. The CAD model stays.')}</p>${pairs}${icp}${frame}${feat}
    <div class="row"><button class="btn" data-cancel>${tt('Close')}</button></div>`;
  d.querySelector<HTMLButtonElement>('[data-cancel]')!.onclick = () => MW.cancelAlign();
  d.querySelector<HTMLButtonElement>('[data-undo]')?.addEventListener('click', () => {
    if (m.wait === 'cad') { m.pairs.pop(); m.wait = 'mesh'; } else if (m.pairs.length) { m.pairs.pop(); m.wait = 'mesh'; }
    MW.renderDialog();
  });
  d.querySelector<HTMLButtonElement>('[data-solve]')?.addEventListener('click', () => { void MW.alignFromPairs(m.pairs); });
  d.querySelectorAll<HTMLInputElement>('[data-k]').forEach((el) => el.addEventListener('change', () => {
    const k = el.dataset.k as 'maxDist' | 'iters';
    m[k] = k === 'iters' ? Math.max(1, Math.round(+el.value || 1)) : Math.max(0.01, +el.value || 1);
  }));
  d.querySelectorAll<HTMLButtonElement>('[data-lock]').forEach((b) => b.onclick = () => {
    const k = b.dataset.lock as keyof AlignMode['lock'];
    m.lock[k] = !m.lock[k];
    MW.renderDialog();
  });
  d.querySelectorAll<HTMLSelectElement>('[data-f]').forEach((el) => el.onchange = () => { (m as any)[el.dataset.f!] = +el.value; });
  d.querySelector<HTMLButtonElement>('[data-frame]')?.addEventListener('click', () => { void MW.runFrame(); });
  d.querySelector<HTMLButtonElement>('[data-feat]')?.addEventListener('click', () => { void MW.runFeatFit(); });
  d.querySelectorAll<HTMLInputElement>('[data-id]').forEach((el) => el.onchange = () => {
    const id = +el.dataset.id!;
    m.featIds = el.checked ? [...m.featIds, id] : m.featIds.filter((x) => x !== id);
  });
};
