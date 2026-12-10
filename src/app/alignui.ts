// Alignment (Beta): one 4×4 moves the polygon mesh and every measured feature. The CAD model stays put.
import { autoPrealign, eye, featureBestFit, frame321, invertRigid, kabsch, mul, transformDir, transformPoint, type FrameEl, type Mat4 } from '../core/align';
import { voxelIndices } from '../core/subsample';
import { cloneTyped } from '../core/cadtarget';
import { snapToCadEdges } from '../core/cadsnap';
import { nearestTriangleVertex } from '../core/vertsnap';
import type { Vec3 } from '../core/linalg';
import { norm, sub } from '../core/linalg';
import { cad, cadPickHit, cadRoot } from '../cadui';
import { splitClose, splitHoldScan, splitOn, splitOpen, splitPick, splitScanMeshes, splitTags } from './splitscene';
import { t as tt } from '../i18n';
import { progressBegin, progressCancelled, progressEnd, progressPaint, progressUpdate, setProgressCancel } from '../progress';
import { mwApp } from './appapi';
import { MW } from './mw';

interface AlignRec {
  id: number;
  name: string;
  /** Absolute pose of the mesh relative to the imported mesh. */
  matrix: number[];
  kind: 'points' | 'icp' | 'frame' | 'features' | 'pca';
  note: string;
}

interface Pair { mesh?: Vec3; cad?: Vec3; done?: boolean }

interface AlignMode {
  kind: 'hub';
  path: 'scan' | 'geom';
  pre: 'none' | 'points';
  geo: 'none' | 'frame' | 'features';
  pairs: Pair[];
  removed: Pair[];
  wait: 'either' | 'mesh' | 'cad';
  maxDist: number;
  iters: number;
  /** Percent of scan points. 100 keeps every point. */
  sample: 100 | 50 | 25 | 10 | 1;
  lock: Record<'tx' | 'ty' | 'tz' | 'rx' | 'ry' | 'rz', boolean>;
  priA: number; priN: number; secA: number; secN: number; terA: number; terN: number;
  featIds: number[];
  last: string;
}

MW.alignments = [] as AlignRec[];
MW.activeAlign = 0;
MW.alignSel = 0;
MW.alignPose = eye();
MW.nextAlign = 1;
MW.alignMode = null as AlignMode | null;
const api = mwApp();
if (api) {
  Object.defineProperty(api, 'activeAlign', { configurable: true, get: () => MW.activeAlign });
  Object.defineProperty(api, 'alignments', { configurable: true, get: () => MW.alignments });
}

MW.resetAlign = function resetAlign() {
  splitClose();
  MW.alignments = [];
  MW.activeAlign = 0;
  MW.alignSel = 0;
  MW.alignPose = eye();
  MW.nextAlign = 1;
  MW.alignMode = null;
  MW.colorMaps = [];
  MW.colorDist = new Map();
  MW.nextColorMap = 1;
  document.getElementById('cad-colorbar')?.remove();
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

function applyPoseMatrix(pose: number[]) {
  const model = MW.viewer?.model as { matrixAutoUpdate: boolean; matrix: { fromArray: (a: number[]) => void }; updateMatrixWorld: (force?: boolean) => void } | null;
  if (!model) return;
  model.matrixAutoUpdate = false;
  model.matrix.fromArray(pose);
  model.updateMatrixWorld(true);
  MW.worldCache = null;
}

/** Show `absolute` on the scan. Vertices stay in import coordinates; the GPU uses the matrix. */
async function moveBy(delta: Mat4, absolute: number[]) {
  if (!MW.viewer?.model || !MW.state.data) return;
  applyPoseMatrix(absolute);
  void MW.engine.call({ op: 'poseMesh', matrix: absolute.slice() }).catch(() => { /* extract awaits a fresh pose before it measures */ });
  splitHoldScan();
  xformFeatures(delta);
  MW.ptsCache?.clear?.();
}

MW.applyAlignMatrix = function applyAlignMatrix() {
  applyPoseMatrix(MW.alignPose ?? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
};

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
  MW.checkpoint(tt('Activate {0}', name));
  const t0 = performance.now();
  progressBegin(tt('Alignment'));
  await progressPaint();
  try {
  await moveBy(mul(target, invertRigid(MW.alignPose)), target);
  MW.alignPose = target.slice();
  MW.activeAlign = id;
  MW.renderTree();
  MW.renderDialog();
  await MW.recomputeColorMaps?.();
  MW.colorTimings = { ...(MW.colorTimings ?? {}), e2eMs: performance.now() - t0 };
  MW.renderAll();
  MW.status(id === 0 ? tt('Original mesh. Measured features moved back with it.') : tt('Alignment “{0}” is active.', name));
  } finally { progressEnd(); }
};

MW.deleteAlign = async function deleteAlign(id: number) {
  const rec = MW.alignments.find((a: AlignRec) => a.id === id);
  if (!rec) return;
  MW.checkpoint(tt('Delete {0}', rec.name));
  if (MW.activeAlign === id) {
    await moveBy(invertRigid(MW.alignPose), eye());
    MW.alignPose = eye();
    MW.activeAlign = 0;
    await MW.recomputeColorMaps?.();
  }
  MW.alignments = MW.alignments.filter((a: AlignRec) => a.id !== id);
  MW.renderAll();
};

async function storeAlign(name: string, delta: Mat4, kind: AlignRec['kind'], note: string) {
  if (MW.alignMode) MW.alignMode.last = note;
  MW.checkpoint(tt('Alignment {0}', name));
  const rec: AlignRec = { id: MW.nextAlign++, name, matrix: mul(delta, MW.alignPose), kind, note };
  MW.alignments.push(rec);
  await moveBy(delta, rec.matrix);
  MW.alignPose = rec.matrix.slice();
  MW.activeAlign = rec.id;
  MW.renderDialog();
  MW.renderTable();
  await MW.recomputeColorMaps?.();
  MW.renderAll();
  MW.status(note);
}

function blankMode(): AlignMode {
  const diag = MW.state.data?.diag ?? 100;
  return {
    kind: 'hub', path: 'scan', pre: 'none', geo: 'none', pairs: [], removed: [], wait: 'either',
    maxDist: Math.max(1, +(diag * 0.02).toFixed(2)), iters: 20, sample: 100,
    lock: { tx: false, ty: false, tz: false, rx: false, ry: false, rz: false },
    priA: 0, priN: 0, secA: 0, secN: 0, terA: 0, terN: 0, featIds: [], last: '',
  };
}

function pose(): Mat4 { return MW.alignPose?.length === 16 ? MW.alignPose : eye(); }
function toOriginal(p: Vec3): Vec3 { return transformPoint(invertRigid(pose()), p); }
function toDisplay(p: Vec3): Vec3 { return transformPoint(pose(), p); }

function refreshTags() {
  const m = MW.alignMode as AlignMode | null;
  if (!m || !splitOn()) return;
  const cadPts: { n: number; p: Vec3 }[] = [], scanPts: { n: number; p: Vec3 }[] = [];
  m.pairs.forEach((p, i) => {
    if (p.cad) cadPts.push({ n: i + 1, p: p.cad });
    if (p.mesh) scanPts.push({ n: i + 1, p: toDisplay(p.mesh) });
  });
  splitTags(cadPts, scanPts);
}

MW.openAlign = function openAlign() {
  if (!MW.state.data) { MW.toast(tt('Import a polygon model first.')); return; }
  MW.state.mode = null;
  if (!MW.alignMode) MW.alignMode = blankMode();
  MW.renderAll();
  MW.status(tt('Alignment (Beta). Pre-align, then best-fit the scan onto the CAD model.'));
};

MW.beginAlign = function beginAlign(kind?: string) {
  MW.openAlign();
  if (kind === 'points') MW.startPointAlign();
  else if (kind === 'icp') void MW.runIcp();
  else if (kind === 'frame') { if (MW.alignMode) MW.alignMode.geo = 'frame'; MW.renderDialog(); }
  else if (kind === 'features') { if (MW.alignMode) MW.alignMode.geo = 'features'; MW.renderDialog(); }
};

MW.startPointAlign = function startPointAlign() {
  if (!MW.state.data) { MW.toast(tt('Import a polygon model first.')); return; }
  if (!cad.faces.some((f) => !f.dropped)) { MW.toast(tt('Import a CAD model first.')); return; }
  if (!MW.alignMode) MW.alignMode = blankMode();
  MW.alignMode.pre = 'points';
  MW.state.mode = null;
  splitOpen(MW.viewer, cadRoot(), (pane, x, y) => MW.splitPick(pane, x, y));
  refreshTags();
  MW.renderAll();
  MW.status(tt('Pair 1: click CAD or Scan.'));
};

MW.stopPointAlign = function stopPointAlign() {
  if (MW.alignMode) MW.alignMode.pre = 'none';
  splitClose();
  MW.viewer?.showSnap?.(null);
  MW.renderAll();
};

MW.cancelAlign = function cancelAlign() {
  splitClose();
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
  if (!m || m.pre !== 'points' || splitOn()) { MW.viewer.showSnap(null); return; }
  const p = m.wait === 'mesh' ? meshSnap(x, y) : cadSnap(x, y, false);
  MW.viewer.showSnap(p);
};

function placePair(kind: 'mesh' | 'cad', stored: Vec3) {
  const m = MW.alignMode as AlignMode;
  const open = [...m.pairs].reverse().find((p) => !p.done);
  const other = kind === 'mesh' ? tt('CAD') : tt('Scan');
  if (!open) {
    const pair: Pair = { done: false };
    pair[kind] = stored;
    m.pairs.push(pair);
    m.wait = kind === 'mesh' ? 'cad' : 'mesh';
    m.removed = [];
    MW.status(tt('Pair {0}: now click the matching point on {1}.', m.pairs.length, other));
  } else if (open[kind]) {
    MW.status(tt('Pair {0}: click the other view.', m.pairs.length));
    return;
  } else {
    open[kind] = stored;
    open.done = !!(open.mesh && open.cad);
    m.wait = 'either';
    const n = m.pairs.filter((p) => p.done).length;
    MW.status(n >= 3 ? tt('{0} pairs. Solve, or start the next pair on CAD or Scan.', n) : tt('Pair {0}: click CAD or Scan.', n + 1));
  }
  refreshTags();
  MW.renderDialog();
}

MW.splitPick = function splitPickAt(pane: 'cad' | 'scan', x: number, y: number) {
  const m = MW.alignMode as AlignMode | null;
  if (!m || m.pre !== 'points') return;
  const p = splitPick(pane, x, y);
  if (!p) { MW.status(pane === 'scan' ? tt('No mesh vertex under the pointer.') : tt('No CAD point under the pointer.')); return; }
  placePair(pane === 'scan' ? 'mesh' : 'cad', pane === 'scan' ? toOriginal(p) : p);
};

/** Test and script hook. `point` is in the viewport that was clicked (displayed scan, or CAD). */
MW.alignPane = function alignPane(pane: 'cad' | 'scan', point: Vec3) {
  if (!MW.alignMode || MW.alignMode.pre !== 'points') MW.startPointAlign();
  placePair(pane === 'scan' ? 'mesh' : 'cad', pane === 'scan' ? toOriginal(point) : point);
};

MW.alignClick = function alignClick(x: number, y: number, touch: boolean) {
  const m = MW.alignMode as AlignMode | null;
  if (!m || m.pre !== 'points' || splitOn()) return;
  if (m.wait === 'cad') {
    const p = cadSnap(x, y, touch);
    if (!p) { MW.status(tt('No CAD point under the pointer.')); return; }
    placePair('cad', p);
  } else if (m.wait === 'mesh') {
    const p = meshSnap(x, y);
    if (!p) { MW.status(tt('No mesh vertex under the pointer.')); return; }
    placePair('mesh', toOriginal(p));
  } else {
    const mesh = meshSnap(x, y);
    if (mesh) { placePair('mesh', toOriginal(mesh)); return; }
    const cadPt = cadSnap(x, y, touch);
    if (cadPt) placePair('cad', cadPt);
    else MW.status(tt('Pair {0}: click CAD or Scan.', m.pairs.filter((p) => p.done).length + 1));
  }
};

function collinear(pts: Vec3[]): boolean {
  if (pts.length < 3) return true;
  const c = pts.reduce((s, p) => [s[0] + p[0], s[1] + p[1], s[2] + p[2]] as Vec3, [0, 0, 0] as Vec3).map((v) => v / pts.length) as Vec3;
  let dir: Vec3 | null = null;
  for (const p of pts) {
    const d = sub(p, c);
    const L = norm(d);
    if (L < 1e-4) continue;
    const u = d.map((v) => v / L) as Vec3;
    if (!dir) { dir = u; continue; }
    const cr: Vec3 = [dir[1] * u[2] - dir[2] * u[1], dir[2] * u[0] - dir[0] * u[2], dir[0] * u[1] - dir[1] * u[0]];
    if (norm(cr) > 0.05) return false;
  }
  return true;
}

MW.alignFromPairs = async function alignFromPairs(pairs: Pair[]) {
  const ready = (pairs ?? []).filter((p) => p?.mesh && p?.cad && p.done !== false);
  if (ready.length < 3) throw new Error('At least 3 point pairs');
  const src = ready.map((p) => p.mesh!), dst = ready.map((p) => p.cad!);
  if (collinear(src) || collinear(dst)) throw new Error('These points lie on a straight line. Pick points that are not collinear.');
  const absolute = kabsch(src, dst);
  if (!absolute.every((n) => Number.isFinite(n))) throw new Error('These points do not define a rigid move.');
  const delta = mul(absolute, invertRigid(pose()));
  const err = src.map((p, i) => norm(sub(transformPoint(absolute, p), dst[i])));
  const rms = Math.sqrt(err.reduce((s, e) => s + e * e, 0) / err.length);
  splitClose();
  await storeAlign(tt('N-point {0}', MW.nextAlign), delta, 'points', tt('N-point: {0} pairs, RMS {1} mm.', ready.length, rms.toFixed(3)));
};

/** Even stride, used by auto pre-alignment. Best fit uses voxelIndices instead. */
function cloudStride(want = 8000): Vec3[] {
  const model = MW.viewer?.model;
  if (!model) return [];
  const g = model.geometry.getAttribute('position').array as Float32Array;
  const n = g.length / 3;
  const step = Math.max(1, Math.floor(n / want));
  const m = MW.alignPose as number[] | undefined;
  const moved = !!m && m.length === 16 && (Math.abs(m[0] - 1) > 1e-12 || Math.abs(m[5] - 1) > 1e-12 || Math.abs(m[10] - 1) > 1e-12 || Math.abs(m[12]) > 1e-12 || Math.abs(m[13]) > 1e-12 || Math.abs(m[14]) > 1e-12);
  const out: Vec3[] = [];
  for (let i = 0; i < n; i += step) {
    const x = g[3 * i], y = g[3 * i + 1], z = g[3 * i + 2];
    if (!moved || !m) out.push([x, y, z]);
    else out.push([m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]);
  }
  return out;
}

const SAMPLE_PCTS = [100, 50, 25, 10, 1] as const;
function samplePct(v: number): AlignMode['sample'] {
  return (SAMPLE_PCTS as readonly number[]).includes(v) ? v as AlignMode['sample'] : 100;
}

function cloudOfMesh(percent: AlignMode['sample'] = 100): { pts: Vec3[]; total: number } {
  const model = MW.viewer?.model;
  if (!model) return { pts: [], total: 0 };
  const g = model.geometry.getAttribute('position').array as Float32Array;
  const n = (g.length / 3) | 0;
  const sel = voxelIndices(g, percent);
  const m = MW.alignPose as number[] | undefined;
  const moved = !!m && m.length === 16 && (Math.abs(m[0] - 1) > 1e-12 || Math.abs(m[5] - 1) > 1e-12 || Math.abs(m[10] - 1) > 1e-12 || Math.abs(m[12]) > 1e-12 || Math.abs(m[13]) > 1e-12 || Math.abs(m[14]) > 1e-12);
  const out: Vec3[] = [];
  const take = (i: number) => {
    const x = g[3 * i], y = g[3 * i + 1], z = g[3 * i + 2];
    if (!moved || !m) out.push([x, y, z]);
    else out.push([m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]);
  };
  if (!sel) { for (let i = 0; i < n; i++) take(i); }
  else for (const i of sel) take(i);
  return { pts: out, total: n };
}

function cloudOfCad(want = 12000): { p: Vec3; n: Vec3 }[] {
  let trisAll = 0;
  const faces: { p: Float32Array; ix: Uint32Array; tris: number }[] = [];
  for (const f of cad.faces) {
    if (f.dropped) continue;
    const tess = f.res?.tess ?? f.tess;
    const p = tess?.positions as Float32Array | undefined;
    const ix = tess?.indices as Uint32Array | undefined;
    if (!p || !ix?.length) continue;
    const tris = ix.length / 3;
    faces.push({ p, ix, tris });
    trisAll += tris;
  }
  const stepAll = Math.max(1, Math.floor(trisAll / want));
  const out: { p: Vec3; n: Vec3 }[] = [];
  for (const f of faces) {
    for (let t = 0; t < f.tris; t += stepAll) {
      const ix = f.ix, p = f.p;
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
  const m = MW.alignMode as AlignMode | null;
  if (!m) return;
  MW.jobCancel = false;
  progressBegin(tt('Best fit'));
  await progressPaint();
  if (MW.jobCancel) { progressEnd(); MW.status(tt('Cancelled.')); return; }
  const total = MW.state.data?.vertexCount ?? 0;
  if (total < 10) { progressEnd(); MW.toast(tt('Need a mesh and a CAD model.')); return; }
  const percent = samplePct(m.sample ?? 100);
  const lock: Record<string, boolean> = {};
  for (const k of Object.keys(m.lock) as (keyof AlignMode['lock'])[]) if (m.lock[k]) lock[k] = true;
  const stop = () => !!(MW.jobCancel || progressCancelled());
  setProgressCancel(() => { MW.jobCancel = true; MW.engine.cancel(); });
  let last: { matrix: number[]; rms: number; max: number; n: number; used?: number; total?: number; stopped?: boolean } | null = null;
  const prevProg = MW.engine.onProgress;
  let maxF = 0.02;
  MW.engine.onProgress = (label, frac) => {
    const f = frac == null ? maxF : 0.22 + 0.78 * Math.max(0, Math.min(1, frac));
    if (f + 1e-6 < maxF) return;
    maxF = f;
    progressUpdate({ label: label || tt('Best fit'), frac: f });
  };
  try {
    progressUpdate({ label: tt('Best fit'), frac: 0.02, step: 1, steps: 2 });
    const packed = await cadTargetPacked(12000, stop);
    if (stop() || !packed || packed.length < 60) { if (!stop()) MW.toast(tt('Need a mesh and a CAD model.')); return; }
    maxF = Math.max(maxF, 0.22);
    progressUpdate({ label: tt('Best fit'), frac: maxF, step: 2, steps: 2 });
    // The worker holds the scan in the current alignment. The fit is a delta from that pose.
    const target = packed.slice();
    last = await MW.engine.call({ op: 'icp', percent, world: pose(), maxDist: m.maxDist, iters: Math.min(8, Math.max(4, m.iters)), lock, target }, [target.buffer]);
  } catch (e) {
    if (stop() || /cancel/i.test(String((e as { message?: string })?.message ?? e))) { MW.status(tt('Cancelled.')); return; }
    throw e;
  } finally { MW.engine.onProgress = prevProg; setProgressCancel(() => {}); progressEnd(); }
  if (!last || stop()) { MW.status(tt('Cancelled.')); return; }
  const usedN = last.used ?? last.n;
  const note = tt('Best-fit: RMS {0} mm, max {1} mm, {2} of {3} points.', last.rms.toFixed(3), last.max.toFixed(3), usedN, last.total ?? total);
  await storeAlign(tt('Best-fit {0}', MW.nextAlign), last.matrix, 'icp', note);
};

let cadPackedCache: { key: string; packed: Float32Array } | null = null;
/**
 * CAD target for best fit. Triangle walks run in the calculation thread.
 * The page only copies buffers, one short slice at a time, and reuses the packed cloud for the same model.
 */
async function cadTargetPacked(want: number, stop: () => boolean): Promise<Float32Array | null> {
  const faces: { p: Float32Array; ix: Uint32Array }[] = [];
  let trisAll = 0;
  for (const f of cad.faces) {
    if (f.dropped) continue;
    const tess = f.res?.tess ?? f.tess;
    const p = tess?.positions as Float32Array | undefined;
    const ix = tess?.indices as Uint32Array | undefined;
    if (!p || !ix?.length) continue;
    faces.push({ p, ix });
    trisAll += ix.length / 3;
  }
  const key = `${cad.faces.length}:${cad.faces[0]?.id ?? 0}:${cad.faces[cad.faces.length - 1]?.id ?? 0}:${trisAll}:${want}`;
  if (cadPackedCache?.key === key) return cadPackedCache.packed;
  if (trisAll < 4) return null;
  const step = Math.max(1, Math.floor(trisAll / Math.max(want, 1)));
  await MW.engine.call({ op: 'cadBegin', want: Math.ceil(want * 1.5) + faces.length });
  let posParts: Float32Array[] = [];
  let ixParts: Uint32Array[] = [];
  let bytes = 0;
  const flush = async () => {
    if (!posParts.length) return;
    let pn = 0, inn = 0;
    for (const p of posParts) pn += p.length;
    for (const ix of ixParts) inn += ix.length;
    const positions = new Float32Array(pn);
    const indices = new Uint32Array(inn);
    const spans = new Uint32Array(posParts.length * 4);
    let po = 0, io = 0;
    for (let i = 0; i < posParts.length; i++) {
      positions.set(posParts[i], po);
      indices.set(ixParts[i], io);
      spans[4 * i] = po; spans[4 * i + 1] = posParts[i].length;
      spans[4 * i + 2] = io; spans[4 * i + 3] = ixParts[i].length;
      po += posParts[i].length; io += ixParts[i].length;
    }
    posParts = []; ixParts = []; bytes = 0;
    await MW.engine.call({ op: 'cadAdd', positions, indices, spans, step }, [positions.buffer, indices.buffer, spans.buffer]);
  };
  const sendAlone = async (p: Float32Array, ix: Uint32Array) => {
    const spans = new Uint32Array([0, p.length, 0, ix.length]);
    await MW.engine.call({ op: 'cadAdd', positions: p, indices: ix, spans, step }, [p.buffer, ix.buffer, spans.buffer]);
  };
  for (let i = 0; i < faces.length; i++) {
    if (stop()) throw new Error('Cancelled');
    const copiedP = await cloneTyped(faces[i].p, stop);
    const copiedI = await cloneTyped(faces[i].ix, stop);
    progressUpdate({ label: tt('Best fit'), frac: 0.02 + 0.18 * ((i + 1) / faces.length), step: 1, steps: 2 });
    const faceBytes = copiedP.copy.byteLength + copiedI.copy.byteLength;
    if (faceBytes > 1_500_000) {
      await flush();
      await sendAlone(copiedP.copy, copiedI.copy);
      continue;
    }
    posParts.push(copiedP.copy);
    ixParts.push(copiedI.copy);
    bytes += faceBytes;
    if (bytes > 1_500_000) await flush();
  }
  await flush();
  if (stop()) throw new Error('Cancelled');
  const packed = await MW.engine.call<Float32Array>({ op: 'cadEnd' });
  if (!packed || packed.length < 60) return null;
  cadPackedCache = { key, packed };
  return packed;
}

MW.runPca = async function runPca() {
  if (!MW.state.data) { MW.toast(tt('Import a polygon model first.')); return; }
  if (!cad.faces.some((f) => !f.dropped)) { MW.toast(tt('Import a CAD model first.')); return; }
  MW.jobCancel = false;
  progressBegin(tt('Auto pre-alignment'));
  await progressPaint();
  if (MW.jobCancel) { progressEnd(); MW.status(tt('Cancelled.')); return; }
  const src = cloudStride();
  const dst = cloudOfCad();
  if (src.length < 10 || dst.length < 10) { progressEnd(); MW.toast(tt('Need a mesh and a CAD model.')); return; }
  MW.status(tt('Auto pre-alignment…'));
  try {
    const fit = autoPrealign(src, dst);
    if (MW.jobCancel) { MW.status(tt('Cancelled.')); return; }
    await storeAlign(tt('Auto {0}', MW.nextAlign), fit.matrix, 'pca', tt('Auto pre-alignment: RMS {0} mm, {1} points.', fit.rms.toFixed(3), fit.n));
  } finally { progressEnd(); }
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

function alignIcon(kind: string): string {
  if (kind === 'points') return '⌖';
  if (kind === 'icp') return '◎';
  if (kind === 'frame') return '⊞';
  if (kind === 'features') return '⬡';
  if (kind === 'pca') return '✧';
  return '↺';
}

MW.alignTree = function alignTree(node: (html: string, cls: string, onClick?: () => void, sel?: boolean, fid?: number, eye?: HTMLElement) => HTMLElement) {
  node(`<span class="tw">▾</span>▣ ${tt('Alignments')} <span class="beta">Beta</span>`, 'indent1 grp-align', undefined, false, undefined,
    MW.eyeBtn(MW.alignShown !== false, () => { MW.alignShown = MW.alignShown === false; MW.renderTree(); }));
  const pick = (id: number) => { MW.alignSel = id; MW.renderTree(); };
  const original = node(`${alignIcon('original')} ${MW.activeAlign === 0 ? '● ' : ''}${tt('Original')}`, 'indent2', () => pick(0), MW.alignSel === 0);
  original.title = tt('Original');
  original.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); MW.openAlignContext(e.clientX, e.clientY, 0); };
  for (const a of MW.alignments as AlignRec[]) {
    const row = node(`${alignIcon(a.kind)} ${MW.activeAlign === a.id ? '● ' : ''}${MW.esc(a.name)}`, 'indent2', () => pick(a.id), MW.alignSel === a.id);
    row.title = a.note;
    row.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); MW.openAlignContext(e.clientX, e.clientY, a.id); };
  }
};

MW.openAlignContext = function openAlignContext(x: number, y: number, id: number) {
  const rec = (MW.alignments as AlignRec[]).find((a) => a.id === id);
  const active = MW.activeAlign === id;
  const items: ([string, () => void] | null)[] = [[active ? `○ ${tt('Deactivate')}` : `● ${tt('Activate')}`, () => { void MW.activateAlign(active ? 0 : id); }]];
  items.push([`ⓘ ${tt('Properties')}`, () => MW.showAlignProps(id)]);
  if (rec) items.push(null, [`✕ ${tt('Delete')}`, () => { void MW.deleteAlign(id); }]);
  MW.showMenu(x, y, items);
};

MW.showAlignProps = function showAlignProps(id: number) {
  const rec = id === 0 ? null : (MW.alignments as AlignRec[]).find((a) => a.id === id);
  document.getElementById('align-props')?.remove();
  const el = document.createElement('div'); el.id = 'align-props'; el.className = 'modal';
  el.innerHTML = `<div class="od-box"><h3>${MW.esc(rec?.name ?? tt('Original'))}</h3>
    <div class="kv"><div>${tt('Active')}</div><div>${MW.activeAlign === id ? tt('yes') : tt('no')}</div>
    <div>${tt('Kind')}</div><div>${MW.esc(rec?.kind ?? 'original')}</div></div>
    <p class="note">${MW.esc(rec?.note ?? tt('The scan is in the coordinates it was imported in. Measured features follow this pose.'))}</p>
    <div class="row"><button type="button" class="btn primary" data-ok>${tt('Close')}</button></div></div>`;
  el.querySelector('[data-ok]')!.addEventListener('click', () => el.remove());
  el.addEventListener('pointerdown', (e) => { if (e.target === el) el.remove(); });
  document.body.appendChild(el);
};

function featOptions(pred: (f: any) => boolean, selected: number) {
  const rows = MW.state.features.filter(pred);
  return `<option value="0">—</option>` + rows.map((f) => `<option value="${f.id}"${f.id === selected ? ' selected' : ''}>${MW.esc(f.name)}</option>`).join('');
}

MW.renderAlignDialog = function renderAlignDialog(d: HTMLElement) {
  const m = MW.alignMode as AlignMode;
  const done = m.pairs.filter((p) => p.done).length;
    const pairRows = m.pairs.map((p, i) => `<div class="row"><span>${i + 1}</span><span>${p.done ? tt('scan + CAD') : p.mesh ? tt('waiting for CAD') : tt('waiting for Scan')}</span><button type="button" data-delp="${i}">${tt('Delete')}</button></div>`).join('');
  const points = m.pre === 'points' && splitOn() ? `    <p>${tt('Split view: CAD on the left, the scan on the right. Orbit each one on its own. A pair can start on either side. At least 3.')}</p>
    <p>${tt('Pairs')}: <b>${done}</b> · ${m.wait === 'cad' ? tt('next: CAD point') : m.wait === 'mesh' ? tt('next: scan vertex') : tt('next: CAD or Scan')}</p>
    ${pairRows}
    <div class="row"><button type="button" class="btn" data-undo ${m.pairs.length ? '' : 'disabled'}>${tt('Remove last')}</button>
    <button type="button" class="btn" data-redo ${m.removed.length ? '' : 'disabled'}>${tt('Redo pair')}</button>
    <button type="button" class="btn primary" data-solve ${done >= 3 ? '' : 'disabled'}>${tt('Solve')}</button></div>` : '';
  const has = (side: 'ist' | 'soll', types: string[]) => (f: any) => types.includes(side === 'ist' ? f.ist?.fit?.type : f.soll?.fit?.type);
  const frame = m.geo === 'frame' ? `<div class="kv">
      <div>${tt('Primary')}</div><div><select data-f="priA">${featOptions(has('ist', ['Ebene', 'Zylinder', 'Kegel']), m.priA)}</select> <select data-f="priN">${featOptions(has('soll', ['Ebene', 'Zylinder', 'Kegel']), m.priN)}</select></div>
      <div>${tt('Secondary')}</div><div><select data-f="secA">${featOptions(has('ist', ['Linie', 'Ebene', 'Zylinder', 'Kegel']), m.secA)}</select> <select data-f="secN">${featOptions(has('soll', ['Linie', 'Ebene', 'Zylinder', 'Kegel']), m.secN)}</select></div>
      <div>${tt('Tertiary')}</div><div><select data-f="terA">${featOptions(has('ist', ['Punkt', 'Kreis', 'Kugel', 'Ebene']), m.terA)}</select> <select data-f="terN">${featOptions(has('soll', ['Punkt', 'Kreis', 'Kugel', 'Ebene']), m.terN)}</select></div>
    </div><div class="row"><button type="button" class="btn primary" data-frame>${tt('Apply 3-2-1')}</button></div>` : '';
  const both = MW.state.features.filter((f) => f.ist?.fit && f.soll?.fit);
  const feat = m.geo === 'features' ? `<p>${tt('Tick at least 3 features that have both a measured and a nominal geometry.')}</p>
    ${both.map((f) => `<label><input type="checkbox" data-id="${f.id}" ${m.featIds.includes(f.id) ? 'checked' : ''}> ${MW.esc(f.name)}</label>`).join('<br>')}
    <div class="row"><button type="button" class="btn primary" data-feat ${both.length >= 3 ? '' : 'disabled'}>${tt('Feature best-fit')}</button></div>` : '';
  const scanOpen = m.path !== 'geom';
  const editPairs = m.pre === 'points' && !splitOn() ? `<div class="row"><button type="button" class="btn" data-edit>${tt('Edit pairs')}</button></div>` : '';
  d.innerHTML = `<h3>${tt('Alignment')} <span class="beta">Beta</span></h3>
    <p class="note">${tt('The CAD model stays. The scan and every measured feature move together.')}</p>
    <div class="seg"><button type="button" data-path="scan" class="${scanOpen ? 'on' : ''}">${tt('Scan to CAD')}</button><button type="button" data-path="geom" class="${m.path === 'geom' ? 'on' : ''}">${tt('Geometry to Geometry')}</button></div>
    ${scanOpen ? `<p class="note">${tt('Aligns the whole scan to CAD; best first step before extracting measured features.')}</p>
      <h4>${tt('Pre-alignment')}</h4>
      <div class="seg"><button type="button" data-pre="none" class="${m.pre !== 'points' ? 'on' : ''}">${tt('None')}</button><button type="button" data-pre="auto">${tt('Auto')}</button><button type="button" data-pre="points" class="${m.pre === 'points' && splitOn() ? 'on' : ''}">${tt('N-Point')}</button></div>
      ${points}${editPairs}
      <h4>${tt('Best fit')}</h4>
      <p class="note">${tt('Point-to-plane from the current pose. Outliers past the max distance are ignored.')}</p>
      <div class="row"><label>${tt('Max distance')}<input data-k="maxDist" value="${m.maxDist}"></label><label>${tt('Iterations')}<input data-k="iters" value="${m.iters}"></label>
      <label title="${tt('How many scan points the best fit uses. 100 % is every point. Smaller shares keep one point per voxel, evenly, in a fixed order.')}">${tt('Subsampling')}<select data-k="sample"><option value="100" ${samplePct(m.sample) === 100 ? 'selected' : ''}>${tt('100 %')}</option><option value="50" ${m.sample === 50 ? 'selected' : ''}>50 %</option><option value="25" ${m.sample === 25 ? 'selected' : ''}>25 %</option><option value="10" ${m.sample === 10 ? 'selected' : ''}>10 %</option><option value="1" ${m.sample === 1 ? 'selected' : ''}>1 %</option></select></label></div>
      <div class="seg">${(['tx', 'ty', 'tz', 'rx', 'ry', 'rz'] as const).map((k) => `<button type="button" data-lock="${k}" class="${m.lock[k] ? 'on' : ''}">${k}</button>`).join('')}</div>
      <div class="row"><button type="button" class="btn primary" data-icp>${tt('Run best fit')}</button><button type="button" class="btn" data-cmap>${tt('Color map')}</button></div>`
    : `<p class="note">${tt('Aligns measured features onto nominal features; best for functional datums once features are extracted.')}</p>
      <div class="seg"><button type="button" data-geo="frame" class="${m.geo === 'frame' ? 'on' : ''}">${tt('3-2-1')}</button><button type="button" data-geo="features" class="${m.geo === 'features' ? 'on' : ''}">${tt('Feature fit')}</button></div>
      ${frame}${feat}`}
    ${m.last ? `<p class="align-rms"><b>${MW.esc(m.last)}</b></p>` : ''}
    <div class="row"><button type="button" class="btn" data-orig>${tt('Original')}</button><button type="button" class="btn" data-cancel>${tt('Close')}</button></div>`;
  const fail = (err: unknown) => { const msg = err instanceof Error ? err.message : String(err); MW.toast(msg); MW.status(msg); };
  d.querySelector<HTMLButtonElement>('[data-cancel]')!.onclick = () => MW.cancelAlign();
  d.querySelector<HTMLButtonElement>('[data-orig]')!.onclick = () => { void MW.activateAlign(0); };
  d.querySelectorAll<HTMLButtonElement>('[data-path]').forEach((b) => b.onclick = () => {
    m.path = b.dataset.path === 'geom' ? 'geom' : 'scan';
    if (m.path !== 'scan') MW.stopPointAlign();
    else MW.renderDialog();
  });
  d.querySelector<HTMLButtonElement>('[data-pre="none"]')?.addEventListener('click', () => MW.stopPointAlign());
  d.querySelector<HTMLButtonElement>('[data-pre="points"]')?.addEventListener('click', () => MW.startPointAlign());
  d.querySelector<HTMLButtonElement>('[data-edit]')?.addEventListener('click', () => MW.startPointAlign());
  d.querySelector<HTMLButtonElement>('[data-cmap]')?.addEventListener('click', () => { void MW.createColorMap?.(); });
  d.querySelector<HTMLButtonElement>('[data-pre="auto"]')?.addEventListener('click', () => { void MW.runPca().catch(fail); });
  d.querySelector<HTMLButtonElement>('[data-solve]')?.addEventListener('click', (e) => { e.preventDefault(); void MW.alignFromPairs(m.pairs).catch(fail); });
  d.querySelector<HTMLButtonElement>('[data-undo]')?.addEventListener('click', () => {
    const p = m.pairs.pop(); if (p) m.removed.push(p);
    m.wait = m.pairs.some((q) => !q.done) ? 'cad' : 'mesh';
    refreshTags(); MW.renderDialog();
  });
  d.querySelector<HTMLButtonElement>('[data-redo]')?.addEventListener('click', () => {
    const p = m.removed.pop(); if (p) m.pairs.push(p);
    m.wait = m.pairs.some((q) => !q.done) ? 'cad' : 'mesh';
    refreshTags(); MW.renderDialog();
  });
  d.querySelectorAll<HTMLButtonElement>('[data-delp]').forEach((b) => b.onclick = () => {
    const i = +b.dataset.delp!; const [p] = m.pairs.splice(i, 1); if (p) m.removed.push(p);
    m.wait = m.pairs.some((q) => !q.done) ? 'cad' : 'mesh';
    refreshTags(); MW.renderDialog();
  });
  d.querySelector<HTMLButtonElement>('[data-icp]')?.addEventListener('click', () => { void MW.runIcp().catch(fail); });
  d.querySelectorAll<HTMLInputElement>('[data-k]').forEach((el) => el.addEventListener('change', () => {
    const k = el.dataset.k as 'maxDist' | 'iters';
    m[k] = k === 'iters' ? Math.max(1, Math.round(+el.value || 1)) : Math.max(0.01, +el.value || 1);
  }));
  d.querySelector<HTMLSelectElement>('[data-k="sample"]')?.addEventListener('change', (e) => {
    m.sample = samplePct(+((e.target as HTMLSelectElement).value));
  });
  d.querySelectorAll<HTMLButtonElement>('[data-lock]').forEach((b) => b.onclick = () => {
    const k = b.dataset.lock as keyof AlignMode['lock'];
    m.lock[k] = !m.lock[k]; MW.renderDialog();
  });
  d.querySelectorAll<HTMLButtonElement>('[data-geo]').forEach((b) => b.onclick = () => {
    const g = b.dataset.geo as 'frame' | 'features';
    m.geo = m.geo === g ? 'none' : g; MW.renderDialog();
  });
  d.querySelectorAll<HTMLSelectElement>('[data-f]').forEach((el) => el.onchange = () => { (m as any)[el.dataset.f!] = +el.value; });
  d.querySelector<HTMLButtonElement>('[data-frame]')?.addEventListener('click', () => { void MW.runFrame().catch(fail); });
  d.querySelector<HTMLButtonElement>('[data-feat]')?.addEventListener('click', () => { void MW.runFeatFit().catch(fail); });
  d.querySelectorAll<HTMLInputElement>('[data-id]').forEach((el) => el.onchange = () => {
    const id = +el.dataset.id!;
    m.featIds = el.checked ? [...m.featIds, id] : m.featIds.filter((x) => x !== id);
  });
};

if (api) {
  api.alignAddPair = (mesh: Vec3, cadPt: Vec3) => {
    if (!MW.alignMode) MW.openAlign();
    const m = MW.alignMode as AlignMode;
    m.pairs.push({ mesh, cad: cadPt, done: true });
    m.wait = 'either';
    refreshTags();
    MW.renderDialog();
  };
  api.alignPane = (pane: 'cad' | 'scan', point: Vec3) => MW.alignPane(pane, point);
  api.splitScanMeshes = () => splitScanMeshes();
}
