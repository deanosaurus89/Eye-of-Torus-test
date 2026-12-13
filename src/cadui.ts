// Register „Nützliche Funktionen": CAD-Flächen (STEP/IGES) anzeigen, wählen, nicht-destruktiv beschneiden und exportieren.
import { setActions } from './ctxpanel';
import { esc } from './core/html';
import { progressBegin, progressCancelled, progressEnd, progressPaint, progressUpdate } from './progress';
import * as THREE from 'three';
import type { Viewer } from './viewer';
import type { CadReq } from './cadworker';
import type { CadAnalytic } from './cad/analytic';
import type { TrimOp, V3, FaceType, Tess } from './cad/occcore';
import { cadPickSamples } from './ui/cadpick';
import { SURFACE_HIGHLIGHT } from './core/nominalui';
import { materialForOpacity } from './core/cadview';
import { resolveTess, type TessTol } from './cad/tesspolicy';
import { assignMwApp } from './app/appapi';
import { nurbsToAnalytic } from './core/cadnominal';
import { edgeSegments } from './core/cadedge';
import { MeshBVH } from 'three-mesh-bvh';
import { loadNominalModel, resetNominalModel } from './nominalbus';
const OFFLINE_CAD_NOTE = 'CAD import (OpenCascade) is temporarily unavailable in this offline test version. It will return in the regular web version.';

class CadEngine {
  private w: Worker | null = null; private seq = 0;
  private pending = new Map<number, { res: (v: any) => void; rej: (e: Error) => void; prog?: (t: string) => void }>();
  private make() {
    this.w = new Worker(new URL('./cadworker.ts', import.meta.url), { type: 'module' });
    this.w.onmessage = (e) => { const p = this.pending.get(e.data.id); if (!p) return; if (e.data.progress) { const g = e.data.progress; progressUpdate({ label: g.text, frac: g.frac, step: g.step, steps: g.steps }); p.prog?.(g.text); return; } this.pending.delete(e.data.id); e.data.error ? p.rej(new Error(e.data.error)) : p.res(e.data.result); };
    this.w.onerror = (e) => { for (const p of this.pending.values()) p.rej(new Error('CAD kernel crashed: ' + (e.message || 'WASM error'))); this.pending.clear(); this.w?.terminate(); this.w = null; };
  }
  get loaded() { return !!this.w; }
  /** Drop the kernel and any in-flight call. A new project must not keep the previous CAD shape. */
  reset() {
    for (const p of this.pending.values()) p.rej(new Error('CAD cleared'));
    this.pending.clear(); this.w?.terminate(); this.w = null; this.seq = 0;
  }
  call<T = any>(req: CadReq, prog?: (t: string) => void, tr: Transferable[] = []): Promise<T> { if (!this.w) this.make(); const id = ++this.seq;
    progressBegin(req.op === 'load' ? 'Loading CAD' : req.op === 'retess' ? 'CAD tessellate' : req.op === 'apply' ? 'Trimming CAD' : 'Exporting CAD');
    return new Promise<T>((res, rej) => { this.pending.set(id, { res, rej, prog }); this.w!.postMessage({ id, req }, tr); }).finally(progressEnd); }
}

interface CadFace { id: number; type: FaceType; detail: string; area: number; center: V3; visible: boolean; dropped?: boolean; tess: Tess; geom?: CadAnalytic | null; fitCloud?: { positions: Float32Array; normals: Float32Array } | null; res: null | { tess: Tess; area: number; pieces: number }; }
type Tool = null | 'offset' | 'cut' | 'circle' | 'rect' | 'export';
export interface CadCtx {
  viewer: Viewer; toast: (t: string) => void; status: (t: string) => void; renderTree: () => void; renderDialog: () => void;
  isPhone: () => boolean; togglePanel: (p: 'tree' | 'dialog' | 'table', on?: boolean) => void; eyeBtn: (v: boolean, f: () => void) => HTMLElement; hasMesh: () => boolean;
  /** Feature Builder is active: CAD face selection must not take the click. */
  featureTool?: () => boolean;
  /** CAD opacity, separate from the data object. Dialog and context menu call this. */
  cadOpacity?: () => { on: boolean; amt: number };
  setCadOpacityUi?: (on: boolean, amt?: number) => void;
}
const TYPE_COLOR: Record<FaceType, number> = { Ebene: 0x9fb4cc, Zylinder: 0x9cc79a, Kegel: 0xd1bb8a, Kugel: 0xc4a0d6, Torus: 0x8ccccc, NURBS: 0xd6a3a3 };
/** One colour for every CAD face. Edges use CAD_EDGE and stay on their own toggle. */
export const CAD_COLOR = 0xb7c4d4;
export const CAD_EDGE = 0x243044;
const TYPE_ICON: Record<FaceType, string> = { Ebene: '▱', Zylinder: '⌭', Kegel: '△', Kugel: '◯', Torus: '◎', NURBS: '∿' };
const OP_NAME = (o: TrimOp) => o.kind === 'offset' ? `Boundary offset ${o.d.toFixed(2)} mm` : o.kind === 'cut' ? (o.pts.length > 2 ? `Cut polyline (${o.pts.length - 1} segments)` : 'Cut line') : o.shape === 'circle' ? 'Island circle' : 'Island rectangle';

export const cad = {
  name: '', faces: [] as CadFace[], sel: new Set<number>(), hover: -1, hoverIds: [] as number[], ops: [] as TrimOp[], errors: [] as (string | null)[], undo: [] as TrimOp[][], redo: [] as TrimOp[][],
  tool: null as Tool, draft: [] as V3[], offsetD: 2, exportFmt: 'step' as 'step' | 'iges', exportAll: false, opSel: -1, busy: false, lastLoad: null as any, lastExport: null as any, showRemoved: true,
};
let X: CadCtx; const eng = new CadEngine();
const group = new THREE.Group(); const overlay = new THREE.Group(); let meshes: THREE.Mesh[] = []; let ghosts: (THREE.Mesh | null)[] = [];
export function cadRoot() { return group; }

function recogniseNurbs(f: { type: string; detail: string; geom?: CadAnalytic | null; fitCloud?: { positions: Float32Array; normals: Float32Array } | null; tess?: Tess }) {
  if (f.geom?.type !== 'NURBS' && f.type !== 'NURBS') return;
  const cloud = f.fitCloud?.positions?.length ? f.fitCloud : f.tess;
  if (!cloud?.positions?.length) return;
  const pts: [number, number, number][] = [], nrm: [number, number, number][] = [];
  const p = cloud.positions, n = cloud.normals;
  for (let i = 0; i < p.length; i += 3) {
    pts.push([p[i], p[i + 1], p[i + 2]]);
    nrm.push(n && n.length >= p.length ? [n[i], n[i + 1], n[i + 2]] : [0, 0, 1]);
  }
  const g = nurbsToAnalytic(pts, nrm, f.geom?.edges ?? [], f.geom?.loops);
  if (!g) return;
  f.geom = g; f.type = g.type; f.detail = 'Recognised from NURBS';
}
const ray = new THREE.Raycaster();
let activeClip: THREE.Plane[] = [];
/** Single merged BVH-accelerated picking mesh over all CAD faces (O(log T) instead of O(F) raycasts). */
let pickMesh: THREE.Mesh | null = null;
let pickTriToFace: Int32Array | null = null;
let pickDirty = true;

function invalidateCadPick() {
  pickDirty = true;
  if (pickMesh) {
    pickMesh.geometry.dispose();
    (pickMesh.material as THREE.Material).dispose();
    pickMesh = null;
  }
  pickTriToFace = null;
}

function ensureCadPickMesh(): THREE.Mesh | null {
  if (!pickDirty && pickMesh) return pickMesh;
  invalidateCadPick();
  pickDirty = false;
  let totalPos = 0, totalIdx = 0;
  for (let i = 0; i < cad.faces.length; i++) {
    const f = cad.faces[i];
    if (!f || f.dropped) continue;
    const tess = f.res ? f.res.tess : f.tess;
    if (!tess?.positions?.length || !tess?.indices?.length) continue;
    totalPos += tess.positions.length;
    totalIdx += tess.indices.length;
  }
  if (!totalIdx) return null;
  const positions = new Float32Array(totalPos);
  const indices = new Uint32Array(totalIdx);
  const triToFace = new Int32Array((totalIdx / 3) | 0);
  let po = 0, io = 0, base = 0, ti = 0;
  for (let i = 0; i < cad.faces.length; i++) {
    const f = cad.faces[i];
    if (!f || f.dropped) continue;
    const tess = f.res ? f.res.tess : f.tess;
    if (!tess?.positions?.length || !tess?.indices?.length) continue;
    const p = tess.positions, ix = tess.indices;
    positions.set(p, po);
    for (let k = 0; k < ix.length; k++) indices[io + k] = base + ix[k];
    const nt = (ix.length / 3) | 0;
    triToFace.fill(f.id, ti, ti + nt);
    po += p.length;
    io += ix.length;
    base += (p.length / 3) | 0;
    ti += nt;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  g.setIndex(new THREE.BufferAttribute(indices, 1));
  g.computeBoundingSphere();
  g.computeBoundingBox();
  (g as THREE.BufferGeometry & { boundsTree?: MeshBVH }).boundsTree = new MeshBVH(g, { indirect: true });
  pickMesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  pickMesh.updateMatrixWorld(true);
  pickTriToFace = triToFace;
  return pickMesh;
}
function clipMat(mat: THREE.Material | THREE.Material[] | undefined) {
  const list = Array.isArray(mat) ? mat : mat ? [mat] : [];
  for (const m of list) m.clippingPlanes = activeClip;
}
/** Shared line materials across all CAD faces (3 materials instead of thousands). */
const edgeMatNormal = new THREE.LineBasicMaterial({ color: CAD_EDGE, clippingPlanes: activeClip });
const edgeMatHover = new THREE.LineBasicMaterial({ color: 0x7c2d12, clippingPlanes: activeClip });
const wireMat = new THREE.LineBasicMaterial({ color: 0x3d5166, transparent: true, opacity: 0.45, clippingPlanes: activeClip });
/** Section planes for every CAD face. Back-face hiding does not apply to CAD. */
export function cadSetClip(planes: THREE.Plane[]) {
  activeClip = planes;
  edgeMatNormal.clippingPlanes = activeClip;
  edgeMatHover.clippingPlanes = activeClip;
  wireMat.clippingPlanes = activeClip;
  for (const m of meshes) if (m) clipMat(m.material);
  for (const g of ghosts) if (g) clipMat(g.material);
}

function geo(t: Tess) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(t.positions, 3)); g.setAttribute('normal', new THREE.BufferAttribute(t.normals, 3)); g.setIndex(new THREE.BufferAttribute(t.indices, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
/** CAD-Kanten (Flächenränder/Knicke) ein/aus. */
export let cadEdgesOn = true;
export function setCadEdges(on: boolean) { cadEdgesOn = on; for (const m of meshes) if (m) for (const c of m.children) if (c.userData.cadEdge) c.visible = on; }
/** Triangle wireframe of the CAD display mesh. Built lazily only when switched on. */
export let cadMeshWireOn = false;
function ensureFaceWire(m: THREE.Mesh) {
  let w = m.children.find((c) => c.userData.cadTri) as THREE.LineSegments | undefined;
  if (!w) {
    w = new THREE.LineSegments(new THREE.WireframeGeometry(m.geometry), wireMat);
    w.raycast = () => {}; w.userData.cadTri = true; m.add(w);
  }
  w.visible = cadMeshWireOn && m.visible;
}
export function setCadMeshWire(on: boolean) {
  cadMeshWireOn = on;
  for (const m of meshes) if (m) {
    if (on) ensureFaceWire(m);
    else for (const c of m.children) if (c.userData.cadTri) c.visible = false;
  }
}
/** Rückseite (gegen die Flächennormale) deutlich andersfarbig (ocker) zeichnen – Orientierung sichtbar. */
function backTint<M extends THREE.Material>(m: M): M {
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( gl_FrontFacing ? diffuse : diffuse * 0.3 + vec3( 0.62, 0.36, 0.08 ), opacity );'); };
  return m;
}
function buildFace(f: CadFace) {
  const old = meshes[f.id]; if (old) { group.remove(old); old.geometry.dispose(); } const og = ghosts[f.id]; if (og) { group.remove(og); og.geometry.dispose(); ghosts[f.id] = null; }
  const m = new THREE.Mesh(geo(f.res ? f.res.tess : f.tess), backTint(new THREE.MeshStandardMaterial({ color: CAD_COLOR, roughness: 0.5, metalness: 0.08, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, clippingPlanes: activeClip })));
  m.userData.face = f.id; meshes[f.id] = m; group.add(m);
  const wires = f.geom?.loops?.filter((L) => L.length >= 2) ?? [];
  if (wires.length) {
    // Merge all boundary loops of one face into a single LineSegments draw call.
    let totalLen = 0;
    const parts: Float32Array[] = [];
    for (const loop of wires) { const seg = edgeSegments(loop); if (seg.length) { parts.push(seg); totalLen += seg.length; } }
    if (totalLen) {
      const merged = parts.length === 1 ? parts[0] : new Float32Array(totalLen);
      if (parts.length > 1) { let o = 0; for (const p of parts) { merged.set(p, o); o += p.length; } }
      const e = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(merged, 3)), edgeMatNormal);
      e.raycast = () => {}; e.userData.cadEdge = true; e.visible = cadEdgesOn; m.add(e);
    }
  } else {
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry, 50), edgeMatNormal);
    e.raycast = () => {}; e.userData.cadEdge = true; e.visible = cadEdgesOn; m.add(e);
  }
  if (cadMeshWireOn) ensureFaceWire(m);
  if (f.res) { const g = new THREE.Mesh(geo(f.tess), new THREE.MeshBasicMaterial({ color: 0xe53935, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 3, clippingPlanes: activeClip })); g.raycast = () => {}; g.renderOrder = 1; ghosts[f.id] = g; group.add(g); }
}
let cadOpacity = 1;
/** Opacity of the CAD model only (1 = opaque). Independent of the polygon model. */
export function setCadOpacity(a: number) { if (a === cadOpacity) return; cadOpacity = a; cadPaint(); }
/** Face under the pointer during nominal creation (does not change the trim selection). */
export function cadHighlight(id: number) { cadHighlightIds(id < 0 ? [] : [id]); }
/** Highlight every face of one shell, not only the face under the pointer. */
export function cadHighlightIds(ids: number[]) {
  const next = ids.filter((id) => id >= 0);
  if (next.length === cad.hoverIds.length && next.every((v, i) => v === cad.hoverIds[i])) return;
  const prev = cad.hoverIds;
  cad.hoverIds = next;
  cad.hover = next[0] ?? -1;
  // Repaint only the faces whose hover state changed (O(1) instead of O(3700)).
  if (prev.length + next.length <= 64) {
    const dirty = new Set<number>([...prev, ...next]);
    for (const id of dirty) paintOneFace(id);
  } else {
    cadPaint();
  }
}
/** Remove every CAD face, trim and the worker shape. Used by New project. */
/** Hide one CAD face and drop it from the reference tree. The stored nominals keep their geometry. */
export function cadDropFace(id: number) {
  const f = cad.faces.find((x) => x.id === id); if (!f) return;
  f.dropped = true; f.visible = false; cad.sel.delete(id);
  if (cad.hover === id || cad.hoverIds.includes(id)) { cad.hover = -1; cad.hoverIds = cad.hoverIds.filter((x) => x !== id); }
  cadPaint();
}
/** Centre of the visible CAD faces, for Center in the reference menu. */
export function cadCenter(): V3 | null {
  const fs = cad.faces.filter((f) => f.visible && !f.dropped);
  if (!fs.length) return null;
  const c: V3 = [0, 0, 0];
  for (const f of fs) { c[0] += f.center[0]; c[1] += f.center[1]; c[2] += f.center[2]; }
  return [c[0] / fs.length, c[1] / fs.length, c[2] / fs.length];
}
export function cadClear() {
  invalidateCadPick();
  resetNominalModel();
  for (const m of meshes) if (m) { group.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose?.(); }
  for (const g of ghosts) if (g) { group.remove(g); g.geometry.dispose(); (g.material as THREE.Material).dispose?.(); }
  meshes = []; ghosts = [];
  cad.name = ''; cad.faces = []; cad.sel.clear(); cad.hover = -1; cad.hoverIds = []; cad.ops = []; cad.undo = []; cad.redo = []; cad.errors = [];
  cad.tool = null; cad.draft = []; cad.opSel = -1; cad.busy = false;
  drawOverlay();
  try { eng.reset(); } catch { /* worker already gone */ }
}

/** Load analytic/tessellated synthetic CAD faces directly into Reference (used by built-in demos). */
export function cadLoadSyntheticFaces(
  name: string,
  faces: Array<{ id: number; geom?: CadAnalytic | null; positions: ArrayLike<number>; indices?: ArrayLike<number> }>,
) {
  cadClear();
  cad.name = name;
  for (let i = 0; i < faces.length; i++) {
    const src = faces[i];
    const pos = src.positions instanceof Float32Array ? src.positions.slice() : new Float32Array(src.positions);
    const ix = src.indices ? (src.indices instanceof Uint32Array ? src.indices.slice() : new Uint32Array(src.indices)) : new Uint32Array(0);
    const nrm = new Float32Array(pos.length);
    const gn = src.geom?.normal ?? [0, 0, 1];
    for (let k = 0; k < pos.length; k += 3) { nrm[k] = gn[0]; nrm[k + 1] = gn[1]; nrm[k + 2] = gn[2]; }
    let cx = 0, cy = 0, cz = 0;
    const nv = Math.max(1, pos.length / 3);
    for (let k = 0; k < pos.length; k += 3) { cx += pos[k]; cy += pos[k + 1]; cz += pos[k + 2]; }
    const f: CadFace = {
      id: i,
      type: (src.geom?.type as FaceType) ?? 'Ebene',
      detail: 'Synthetic reference',
      area: 1,
      center: [cx / nv, cy / nv, cz / nv],
      visible: true,
      tess: { positions: pos, normals: nrm, indices: ix },
      geom: src.geom ?? null,
      res: null,
    };
    cad.faces.push(f);
    buildFace(f);
  }
  invalidateCadPick();
  cadPaint();
  X?.renderTree?.();
  X?.renderDialog?.();
}
function paintCadMat(mat: THREE.MeshStandardMaterial, opacity: number) {
  const spec = materialForOpacity(opacity);
  const side = spec.side === 'double' ? THREE.DoubleSide : THREE.FrontSide;
  if (mat.transparent === spec.transparent && mat.opacity === spec.opacity && mat.depthWrite === spec.depthWrite && mat.side === side) return;
  mat.opacity = spec.opacity;
  mat.transparent = spec.transparent;
  mat.depthWrite = spec.depthWrite;
  mat.side = side;
  mat.needsUpdate = true;
}
function paintOneFace(id: number) {
  const f = cad.faces[id];
  const m = meshes[id];
  if (!f || !m) return;
  const mat = m.material as THREE.MeshStandardMaterial;
  m.visible = f.visible;
  const sel = cad.sel.has(f.id);
  const hov = cad.hover === f.id || cad.hoverIds.includes(f.id);
  const edge = m.children.find((c) => c.userData.cadEdge) as THREE.LineSegments | undefined;
  if (hov && !sel) {
    mat.color.setHex(SURFACE_HIGHLIGHT.color);
    mat.emissive.setHex(SURFACE_HIGHLIGHT.emissive);
    mat.emissiveIntensity = 0.95;
    paintCadMat(mat, Math.max(cadOpacity, SURFACE_HIGHLIGHT.opacity));
  } else {
    mat.color.setHex(sel ? 0xffb300 : CAD_COLOR);
    mat.emissive.setHex(sel ? 0x3a2600 : 0);
    mat.emissiveIntensity = 1;
    paintCadMat(mat, cadOpacity);
  }
  if (edge) edge.material = hov ? edgeMatHover : edgeMatNormal;
  const g = ghosts[f.id]; if (g) g.visible = f.visible && cad.showRemoved;
}
/** Farben/Sichtbarkeit aktualisieren (Typfarbe, Hover, Auswahl, Beschnitt-Rest rot). */
export function cadPaint() {
  for (const f of cad.faces) paintOneFace(f.id);
}
let snapFirst = false;
/** Screen distance (px) from (x,y) to the first polyline vertex is below 14 → snap/close. */
function nearFirst(x: number, y: number) {
  if (cad.tool !== 'cut' || cad.draft.length < 3) return false;
  const r = X.viewer.renderer.domElement.getBoundingClientRect(), p = new THREE.Vector3(...cad.draft[0]).project(X.viewer.camera);
  return Math.hypot(r.left + (p.x + 1) / 2 * r.width - x, r.top + (1 - p.y) / 2 * r.height - y) < 14;
}
function drawOverlay(extra?: V3) {
  for (const c of [...overlay.children]) { overlay.remove(c); (c as any).geometry?.dispose?.(); }
  const pts = extra ? [...cad.draft, extra] : cad.draft; if (!pts.length) return;
  let line: V3[] = pts;
  if ((cad.tool === 'circle' || cad.tool === 'rect') && pts.length >= 2) line = outline(cad.tool, pts[0], pts[1]);
  const mk = (p: V3[], color: number) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(p.map((q) => new THREE.Vector3(...q))), new THREE.LineBasicMaterial({ color, depthTest: false, linewidth: 2 })); l.renderOrder = 20; overlay.add(l); };
  mk(line, 0xff1744);
  cad.draft.forEach((p, i) => { const big = i === 0 && snapFirst; const s = new THREE.Mesh(new THREE.SphereGeometry(X.viewer.radius / (big ? 70 : 150), 12, 10), new THREE.MeshBasicMaterial({ color: big ? 0x00c853 : 0xff1744, depthTest: false })); s.position.set(...p); s.renderOrder = 21; overlay.add(s); });
}
function viewBasis() { const v = X.viewer; const D = new THREE.Vector3(); v.camera.getWorldDirection(D); const U = v.camera.up.clone().applyQuaternion(new THREE.Quaternion()).projectOnPlane(D).normalize(); const yAxis = new THREE.Vector3(0, 1, 0).applyQuaternion(v.camera.quaternion); return { D, U: yAxis.lengthSq() ? yAxis : U }; }
function outline(kind: 'circle' | 'rect', a: V3, b: V3): V3[] {
  const { D, U } = viewBasis(); const R = new THREE.Vector3().crossVectors(U, D).normalize().negate(); const A = new THREE.Vector3(...a), w = new THREE.Vector3(...b).sub(A).projectOnPlane(D);
  if (kind === 'circle') { const r = w.length(); const out: V3[] = []; for (let k = 0; k <= 64; k++) { const t = (k / 64) * Math.PI * 2; out.push(A.clone().addScaledVector(R, r * Math.cos(t)).addScaledVector(U, r * Math.sin(t)).toArray() as V3); } return out; }
  const x = w.dot(R), y = w.dot(U); return [A, A.clone().addScaledVector(R, x), A.clone().addScaledVector(R, x).addScaledVector(U, y), A.clone().addScaledVector(U, y), A].map((p) => p.toArray() as V3);
}
function setRay(x: number, y: number) { const r = X.viewer.renderer.domElement.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), X.viewer.camera); }
function rayHit(x: number, y: number): { id: number; p: V3; dist: number; normal: V3 } | null {
  setRay(x, y);
  const pm = ensureCadPickMesh();
  if (pm && pickTriToFace) {
    const hits = ray.intersectObject(pm, false);
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      if (h.faceIndex == null) continue;
      const fid = pickTriToFace[h.faceIndex];
      const f = cad.faces[fid];
      if (!f || !f.visible || f.dropped) continue;
      if (X.viewer.pointClipped(h.point.x, h.point.y, h.point.z)) continue;
      const n = h.face?.normal;
      let normal: V3 = n ? [n.x, n.y, n.z] : [0, 0, 1];
      if (n && ray.ray.direction.dot(n) > 0) normal = [-normal[0], -normal[1], -normal[2]];
      return { id: fid, p: h.point.toArray() as V3, dist: h.distance, normal };
    }
    return null;
  }
  const hits = ray.intersectObjects(meshes.filter((m) => m && m.visible), false);
  const h = hits.find((q) => !X.viewer.pointClipped(q.point.x, q.point.y, q.point.z));
  if (!h) return null;
  const n = h.face?.normal;
  let normal: V3 = n ? [n.x, n.y, n.z] : [0, 0, 1];
  if (n && ray.ray.direction.dot(n) > 0) normal = [-normal[0], -normal[1], -normal[2]];
  return { id: h.object.userData.face, p: h.point.toArray() as V3, dist: h.distance, normal };
}
/** `soften`: also try a few pixels around the point (touch). The first hit wins, so an exact hit is kept. */
export function cadPickHit(x: number, y: number, soften = false): { id: number; p: V3; dist: number; normal: V3 } | null {
  for (const [dx, dy] of cadPickSamples(soften)) { const h = rayHit(x + dx, y + dy); if (h) return h; }
  return null;
}
function pickFace(x: number, y: number): { id: number; p: V3 } | null { const h = cadPickHit(x, y); return h ? { id: h.id, p: h.p } : null; }
/** Weltpunkt unter dem Zeiger: auf der Fläche, sonst auf der Ebene durch das Drehzentrum senkrecht zur Blickrichtung. */
function worldAt(x: number, y: number): V3 {
  const h = pickFace(x, y); if (h) return h.p; setRay(x, y); const { D } = viewBasis(); const pl = new THREE.Plane().setFromNormalAndCoplanarPoint(D, X.viewer.controls.target);
  const q = new THREE.Vector3(); return (ray.ray.intersectPlane(pl, q) ?? X.viewer.controls.target.clone()).toArray() as V3;
}
function snapshot() { cad.undo.push(cad.ops.map((o) => JSON.parse(JSON.stringify(o)))); if (cad.undo.length > 60) cad.undo.shift(); cad.redo = []; }
async function apply() {
  cad.busy = true; X.renderDialog();
  try {
    const t0 = performance.now(); const r = await eng.call<any>({ op: 'apply', ops: cad.ops }, (t) => X.status(t));
    for (const c of r.changed) { const f = cad.faces[c.id]; f.res = c.reset ? null : { tess: c.tess, area: c.area, pieces: c.pieces }; buildFace(f); }
    invalidateCadPick();
    cad.errors = r.errors; const bad = r.errors.filter(Boolean).length;
    X.status(`Trim computed (${r.changed.length} faces, ${((performance.now() - t0) / 1000).toFixed(1)} s)${bad ? ` – ${bad} operation(s) failed` : ''}`);
    if (bad) X.toast('⚠ ' + r.errors.filter(Boolean).join(' · '));
  } catch (e: any) { X.toast('Error: ' + e.message); }
  cad.busy = false; cadPaint(); X.renderTree(); X.renderDialog();
}
async function pushOp(op: TrimOp) { snapshot(); cad.ops.push(op); cad.opSel = cad.ops.length - 1; await apply(); }
export async function cadUndo() { const s = cad.undo.pop(); if (!s) { X.toast('Nothing to undo.'); return; } cad.redo.push(cad.ops); cad.ops = s; cad.opSel = -1; await apply(); }
export async function cadRedo() { const s = cad.redo.pop(); if (!s) return; cad.undo.push(cad.ops); cad.ops = s; await apply(); }
async function removeOp(k: number) { snapshot(); cad.ops.splice(k, 1); cad.opSel = -1; await apply(); }

const TESS_KEY = 'mw3d-tess';
export function savedTess(): Partial<TessTol> | null {
  try { const j = JSON.parse(localStorage.getItem(TESS_KEY) || 'null'); return j && typeof j === 'object' ? j : null; } catch { return null; }
}
function saveTess(t: TessTol) { try { localStorage.setItem(TESS_KEY, JSON.stringify(t)); } catch { /* */ } }
export async function cadRetess(tol: TessTol) {
  if (!cad.faces.length || cad.busy) return;
  saveTess(tol); cad.busy = true; X.renderDialog();
  try {
    const r = await eng.call<any>({ op: 'retess', tol }, (t) => X.status(t));
    cad.faces.forEach((f, i) => { const m = r.meshes?.[i]; if (m) { f.tess = m; buildFace(f); } });
    invalidateCadPick();
    cadPaint(); X.status(`Display mesh updated (${tol.relative ? 'relative' : tol.linear.toFixed(2) + ' mm'}, angle ${(tol.angular * 180 / Math.PI).toFixed(0)}°).`);
  } catch (e: any) { X.toast('Tessellation failed: ' + e.message); }
  cad.busy = false; X.renderDialog();
}
export async function cadOpen(file: File) {
  if (__OFFLINE__) { X.toast(OFFLINE_CAD_NOTE); return; }
  progressBegin('Loading CAD');
  await progressPaint();
  const t0 = performance.now(); cad.busy = true; document.body.classList.add('busy');
  try {
    const bytes = new Uint8Array(await file.arrayBuffer()); const first = !eng.loaded;
    const r = await eng.call<any>({ op: 'load', bytes, name: file.name, tol: savedTess() ?? undefined }, (t) => { X.status(t); if (!/face \d/i.test(t)) X.toast(t); }, [bytes.buffer]);
    for (const m of meshes) if (m) { group.remove(m); m.geometry.dispose(); } for (const g of ghosts) if (g) group.remove(g); meshes = []; ghosts = [];
    cad.faces = r.faces.map((f: any) => ({ ...f, visible: true, res: null })); cad.sel.clear(); cad.ops = []; cad.undo = []; cad.redo = []; cad.errors = []; cad.tool = null; cad.draft = [];
    const tBuild = performance.now();
    progressUpdate({ label: 'Building faces', frac: 0 });
    let lastPaint = performance.now();
    for (let i = 0; i < cad.faces.length; i++) {
      if (progressCancelled()) break;
      const f = cad.faces[i];
      if (f.type === 'NURBS') recogniseNurbs(f);
      buildFace(f);
      if (performance.now() - lastPaint > 40) {
        progressUpdate({ label: 'Building faces', frac: i / cad.faces.length, step: i + 1, steps: cad.faces.length });
        await progressPaint();
        lastPaint = performance.now();
      }
    }
    const buildMs = performance.now() - tBuild;
    invalidateCadPick();
    cad.name = file.name;
    // Pre-warm the nominal worker edge index in the background so the first Auto hover/click is instant.
    if (cad.faces.length > 40 && typeof Worker !== 'undefined') {
      const nKey = `${cad.faces.length}:${cad.faces[0]?.id ?? 0}:${cad.faces[cad.faces.length - 1]?.id ?? 0}`;
      window.setTimeout(() => {
        if (cad.faces.length > 40) void loadNominalModel(cad.faces.map((f) => ({ id: f.id, geom: f.geom ?? null })), nKey).catch(() => {});
      }, 50);
    }
    const tRender = performance.now();
    cadPaint();
    const renderMs = performance.now() - tRender;
    const ms = r.ms ?? {};
    const exInit = performance.now() - t0 - (ms.init ?? 0);
    const joinNote = ms.joinError ? ` Join: ${ms.joinError}` : '';
    const timing = `CAD import ms (OpenCascade start ${(ms.init ?? 0).toFixed(0)} excluded): read ${(ms.read ?? 0).toFixed(0)} (file ${(ms.readFile ?? 0).toFixed(0)}, transfer ${(ms.transfer ?? 0).toFixed(0)}), join ${(ms.heal ?? 0).toFixed(0)}, tessellate ${(ms.tessellate ?? 0).toFixed(0)}, post ${(ms.post ?? 0).toFixed(0)}, build ${buildMs.toFixed(0)}, render ${renderMs.toFixed(0)}, total ${exInit.toFixed(0)}; faces ${ms.facesBefore ?? cad.faces.length} → ${ms.facesAfter ?? cad.faces.length}.${joinNote}`;
    console.info(timing);
    if (!X.hasMesh()) { const bs = new THREE.Box3().setFromObject(group).getBoundingSphere(new THREE.Sphere()); X.viewer.center.copy(bs.center); X.viewer.radius = bs.radius; X.viewer.view('iso'); }
    const types: Record<string, number> = {}; for (const f of cad.faces) types[f.type] = (types[f.type] ?? 0) + 1;
    cad.lastLoad = { name: file.name, faces: cad.faces.length, types, ms: r.ms, total: performance.now() - t0, firstLoad: first, tris: cad.faces.reduce((s, f) => s + f.tess.indices.length / 3, 0) };
    X.toast(`✔ ${esc(file.name)}: ${cad.faces.length} faces (${Object.entries(types).map(([k, v]) => `${v} ${k}`).join(', ')}) · ${((performance.now() - t0) / 1000).toFixed(1)} s`);
    X.status(`CAD loaded: ${cad.faces.length} faces. ${timing}`);
  } catch (e: any) { X.toast('CAD import failed: ' + e.message); }
  finally { progressEnd(); cad.busy = false; document.body.classList.remove('busy'); X.renderTree(); X.renderDialog(); }
}
function setTool(t: Tool) {
  cad.tool = cad.tool === t ? null : t; cad.draft = []; drawOverlay(); renderCadRibbon();
  if (cad.tool && cad.tool !== 'export' && !cad.sel.size) X.toast('Select face(s) first – then ' + (cad.tool === 'offset' ? 'enter the distance' : 'draw in the view') + '.');
  else if (cad.tool === 'cut') X.toast('Cut line: tap points, “Done” (or double-click), then tap the side to remove.');
  else if (cad.tool === 'circle') X.toast('Island circle: tap center and boundary point.');
  else if (cad.tool === 'rect') X.toast('Island rectangle: tap two corners.');
  if (X.isPhone()) X.togglePanel('dialog', cad.tool === 'offset' || cad.tool === 'export');
  X.renderDialog();
}
let cutStage: 'draw' | 'side' = 'draw';
async function cadTap(x: number, y: number, add: boolean) {
  const t = cad.tool;
  if (t === 'cut') {
    if (cutStage === 'side') { const h = pickFace(x, y); if (!h) { X.toast('Tap the side on the face.'); return; } const { D } = viewBasis();
      cutStage = 'draw'; const pts = cad.draft; cad.draft = []; drawOverlay(); await pushOp({ kind: 'cut', faces: [...cad.sel], pts, dir: D.toArray() as V3, remove: h.p }); return; }
    if (nearFirst(x, y)) { closeLine(); return; }
    const w = worldAt(x, y), last = cad.draft[cad.draft.length - 1];
    if (last && Math.hypot(w[0] - last[0], w[1] - last[1], w[2] - last[2]) < 1e-6 * Math.max(1, X.viewer.radius)) return; // double-click / double tap: no duplicate vertex
    cad.draft.push(w); drawOverlay(); X.renderDialog(); return;
  }
  if (t === 'circle' || t === 'rect') {
    cad.draft.push(worldAt(x, y)); drawOverlay();
    if (cad.draft.length === 2) { const { D, U } = viewBasis(); const pts = cad.draft; cad.draft = []; drawOverlay(); await pushOp({ kind: 'island', faces: [...cad.sel], shape: t, pts, dir: D.toArray() as V3, up: U.toArray() as V3 }); }
    return;
  }
  const h = pickFace(x, y);
  if (!h) { if (!add) cad.sel.clear(); }
  else if (add || X.isPhone()) { cad.sel.has(h.id) ? cad.sel.delete(h.id) : cad.sel.add(h.id); }
  else { const only = cad.sel.size === 1 && cad.sel.has(h.id); cad.sel.clear(); if (!only) cad.sel.add(h.id); }
  cadPaint(); X.renderTree(); X.renderDialog(); document.querySelector(`[data-cadf="${h?.id}"]`)?.scrollIntoView({ block: 'nearest' });
}
/** Close the polygon (last → first) when it has ≥ 3 points, then go to the keep/remove (side) step. */
function closeLine() {
  snapFirst = false;
  // drop consecutive duplicates (zero-length edges break the cut sheet)
  const eq = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-6 * Math.max(1, X.viewer.radius);
  cad.draft = cad.draft.filter((p, i, A) => i === 0 || !eq(p, A[i - 1])); const d = cad.draft;
  if (d.length >= 3 && (d[0][0] !== d[d.length - 1][0] || d[0][1] !== d[d.length - 1][1] || d[0][2] !== d[d.length - 1][2])) d.push([...d[0]] as V3);
  drawOverlay(); finishLine();
}
function finishLine() { if (cad.draft.length < 2) { X.toast('At least two points.'); return; } cutStage = 'side'; X.toast('Now tap the side to remove.'); X.renderDialog(); }
export const cadActive = () => cad.faces.length > 0 && !X.featureTool?.() && (!!cad.tool || !!document.querySelector('.tab.active[data-tab="nuetz"]') || !X.hasMesh());

function download(bytes: Uint8Array, name: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes as any], { type: 'application/octet-stream' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }
export async function cadExport(fmt: 'step' | 'iges', all = cad.exportAll) {
  const ids = all || !cad.sel.size ? cad.faces.filter((f) => f.visible).map((f) => f.id) : [...cad.sel];
  if (!ids.length) { X.toast('No faces to export.'); return; }
  cad.busy = true; X.renderDialog();
  try {
    const r = await eng.call<any>({ op: 'export', fmt, faces: ids }, (t) => X.status(t)); const base = cad.name.replace(/\.[^.]+$/, '');
    const name = `${base}_beschnitten.${fmt === 'step' ? 'stp' : 'igs'}`; download(r.bytes, name);
    cad.lastExport = { name, fmt, n: ids.length, bytes: r.bytes.length, ...r.check };
    const dev = Math.abs(r.check.area - r.check.expected) / Math.max(1e-9, r.check.expected);
    X.toast(`✔ ${name}: ${ids.length} faces exported · check: ${r.check.faces} faces, ${r.check.area.toFixed(1)} mm² (${(dev * 100).toFixed(2)} % dev.), ${r.check.valid ? 'valid' : 'INVALID'}`);
  } catch (e: any) { X.toast('Export failed: ' + e.message); }
  cad.busy = false; X.renderDialog();
}
function renderCadRibbon() {
  document.querySelectorAll<HTMLButtonElement>('[data-cadtool]').forEach((b) => b.classList.toggle('on', cad.tool === b.dataset.cadtool));
  ($('#btn-cad-removed') as HTMLElement)?.classList.toggle('on', cad.showRemoved);
}
const $ = (s: string) => document.querySelector(s) as HTMLElement;
const fmtA = (a: number) => a >= 1e4 ? `${(a / 100).toFixed(0)} cm²` : `${a.toFixed(1)} mm²`;

function cadMenu(el: HTMLElement, id: number | null) {
  el.addEventListener('contextmenu', (e) => {
    e.preventDefault(); e.stopPropagation();
    window.dispatchEvent(new CustomEvent('mw-cad-menu', { detail: { x: e.clientX, y: e.clientY, id } }));
  });
  let hold = 0, x0 = 0, y0 = 0;
  el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; x0 = e.clientX; y0 = e.clientY; hold = window.setTimeout(() => { hold = 0; window.dispatchEvent(new CustomEvent('mw-cad-menu', { detail: { x: x0, y: y0, id } })); }, 550); });
  el.addEventListener('pointerup', () => { if (hold) clearTimeout(hold); hold = 0; });
  el.addEventListener('pointermove', (e) => { if (hold && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) { clearTimeout(hold); hold = 0; } });
}
/** CAD model under Referenzobjekte. Faces are children of the model and start collapsed. */
export function cadTree(node: (html: string, cls: string, onClick?: (e: MouseEvent) => void, sel?: boolean, fid?: number, eye?: HTMLElement) => HTMLElement, q: string) {
  if (!cad.faces.length) return;
  const trimmed = cad.faces.filter((f) => f.res).length;
  const folder = node(`<span class="tw">▾</span>📐 CAD: ${esc(cad.name)} <span class="sub">${cad.faces.length} faces${trimmed ? ` · ${trimmed} trimmed` : ''}</span>`, 'indent2 cad-folder', undefined, false, undefined,
    X.eyeBtn(cad.faces.some((f) => f.visible), () => { const v = !cad.faces.some((f) => f.visible); cad.faces.forEach((f) => (f.visible = v)); cadPaint(); X.renderTree(); }));
  folder.dataset.gk = 'cad-model';
  folder.title = 'Reference object. Faces stay under this model and start collapsed.';
  cadMenu(folder, null);
  if (cad.ops.length) {
    node(`<span class="tw">▾</span>✂ Trims (${cad.ops.length})`, 'indent3');
    cad.ops.forEach((o, k) => { const n = node(`<span class="tw"></span>${cad.errors[k] ? '⚠' : '✂'} ${OP_NAME(o)} <span class="sub">${o.faces.length}</span> <button class="cad-op-del" title="Remove operation">✕</button>`, 'indent4 cad-op', (e) => {
      if ((e.target as HTMLElement).classList.contains('cad-op-del')) { removeOp(k); return; } cad.opSel = cad.opSel === k ? -1 : k; cad.sel = new Set(o.faces); cadPaint(); X.renderTree(); X.renderDialog(); }, cad.opSel === k); n.title = cad.errors[k] ?? ''; });
  }
  for (const f of cad.faces) {
    if (f.dropped) continue;
    const label = `Face ${f.id + 1}`; if (q && !(`${label} ${f.type} ${f.detail}`.toLowerCase().includes(q))) continue;
    const d = node(`<span class="tw"></span><span style="color:#${TYPE_COLOR[f.type].toString(16)}">${TYPE_ICON[f.type]}</span>${esc(label)} <span class="sub">${f.type}${f.detail ? ' · ' + f.detail : ''} · ${fmtA(f.res ? f.res.area : f.area)}${f.res ? ' ✂' : ''}</span>`, 'indent3 cad-face' + (f.visible ? '' : ' hidden-feat'),
      (e) => { if (e.shiftKey || e.ctrlKey || e.metaKey) { cad.sel.has(f.id) ? cad.sel.delete(f.id) : cad.sel.add(f.id); } else { const only = cad.sel.size === 1 && cad.sel.has(f.id); cad.sel.clear(); if (!only) cad.sel.add(f.id); } cadPaint(); X.renderTree(); X.renderDialog(); },
      cad.sel.has(f.id), undefined, X.eyeBtn(f.visible, () => { f.visible = !f.visible; cadPaint(); X.renderTree(); }));
    d.dataset.cadf = String(f.id);
    cadMenu(d, f.id);
  }
}
/** Dialogbereich für das Register; true, wenn gerendert. */
export function cadDialog(d: HTMLElement): boolean {
  setActions('cad', null);
  if (!cad.faces.length && !cad.busy) { if (!document.querySelector('.tab.active[data-tab="nuetz"]')) return false; d.innerHTML = `<h3>📐 Trim CAD faces</h3><p class="note">Open a STEP or IGES file (e.g. faces exported from PolyWorks). Select faces, trim them with boundary offset, cut line or islands and export as STEP/IGES – the original is kept.</p>`; return true; }
  if (!cadActive() && !cad.sel.size) return false;
  const sel = [...cad.sel].map((i) => cad.faces[i]); const t = cad.tool; const b = cad.busy ? 'disabled' : '';
  const op = X.cadOpacity?.() ?? { on: false, amt: 60 };
  const tolNow = resolveTess(Math.max(1, ...cad.faces.map((f) => Math.sqrt(Math.max(f.area, 1)))), savedTess());
  let h = `<h3>📐 ${esc(cad.name)}</h3><p class="note">Front side (face normal) in type color, <b style="color:#9e5c14">back side ochre</b>. The display mesh is for the view and for picking. Nominal create uses the analytic face.</p>
    <h4>Display mesh</h4><div class="row" title="Chordal tolerance of the display mesh. Changing it remeshes the model already in memory — the IGES/STEP file is not read again."><label>Linear</label><input id="cad-defl" type="number" min="0.01" max="0.5" step="0.01" value="${tolNow.linear.toFixed(3)}" style="width:5em"> mm
      <label>Angle °</label><input id="cad-ang" type="number" min="7" max="20" step="0.5" value="${(tolNow.angular * 180 / Math.PI).toFixed(1)}" style="width:4em">
      <label title="Deflection relative to the part size"><input id="cad-rel" type="checkbox" ${tolNow.relative ? 'checked' : ''}> relative</label>
      <button class="btn" id="cad-retess" ${b}>Apply</button></div>
    <div class="row" title="CAD model opacity. Independent of the data object. Default is opaque."><label><input type="checkbox" id="cad-op-on" ${op.on ? 'checked' : ''}> CAD transparent</label> <input type="range" id="cad-op" min="5" max="95" step="5" value="${op.amt}" style="flex:1"> <span>${op.amt}%</span></div>`;
  if (t === 'offset') h += `<h4>Boundary offset</h4><p class="note">Offset the boundary of the selected face(s) inwards by the distance (spatial distance to the boundary edge, on the face). Shared edges of several selected faces are kept.</p>
    <div class="row"><input type="range" id="cad-d-r" min="0.1" max="10" step="0.1" value="${cad.offsetD}" style="flex:1"><input type="number" data-num="abs" id="cad-d" min="0.01" max="100" step="0.1" value="${cad.offsetD}" style="width:5em"> mm</div>
    <div class="row"><button class="btn primary" id="cad-off-ok" ${sel.length ? '' : 'disabled'} ${b}>✔ Apply to ${sel.length} face(s)</button>${cad.opSel >= 0 && cad.ops[cad.opSel]?.kind === 'offset' ? `<button class="btn" id="cad-off-upd" ${b}>Change selected operation</button>` : ''}</div>`;
  else if (t === 'cut') h += `<h4>Cut line</h4><p class="note">${cutStage === 'side' ? '<b>Tap the side</b> to remove.' : 'Tap points in the view (2 = straight line, more = polyline). Tap the first point (green when snapped), right-click or ✓ to close the polygon. The line is projected onto the face along the view direction.'}</p>
    <div class="row"><b>${cad.draft.length}</b>&nbsp;points</div><div class="row"><button class="btn primary" id="cad-cut-ok" ${cad.draft.length > 1 && cutStage === 'draw' ? '' : 'disabled'}>Done → choose side</button><button class="btn" id="cad-cut-back" ${cad.draft.length ? '' : 'disabled'}>↶ Point</button></div>`;
  else if (t === 'circle' || t === 'rect') h += `<h4>Island ${t === 'circle' ? 'circle' : 'rectangle'}</h4><p class="note">Tap ${t === 'circle' ? 'the center, then a boundary point' : 'the first corner, then the opposite corner'} – the hole is cut along the view direction.</p><div class="row"><b>${cad.draft.length}</b>/2 points</div>`;
  else if (t === 'export') h += `<h4>Export</h4><div class="row"><label><input type="radio" name="cad-ex" value="sel" ${cad.exportAll ? '' : 'checked'} ${cad.sel.size ? '' : 'disabled'}> selected (${cad.sel.size})</label><label><input type="radio" name="cad-ex" value="all" ${cad.exportAll || !cad.sel.size ? 'checked' : ''}> all visible</label></div>
    <div class="row"><label>Format</label><div class="seg" role="radiogroup"><button role="radio" aria-checked="${cad.exportFmt === 'step'}" class="${cad.exportFmt === 'step' ? 'on' : ''}" data-exfmt="step">STEP (AP214)</button><button role="radio" aria-checked="${cad.exportFmt === 'iges'}" class="${cad.exportFmt === 'iges' ? 'on' : ''}" data-exfmt="iges">IGES (144)</button></div></div><div class="row"><button class="btn primary" id="cad-ex-go" ${b}>⤓ Export as ${cad.exportFmt === 'iges' ? 'IGES' : 'STEP'}</button></div>
    ${cad.lastExport ? `<p class="note">Last export: ${esc(cad.lastExport.name)} · ${cad.lastExport.n} faces · ${(cad.lastExport.bytes / 1024).toFixed(0)} kB<br>Check (re-imported): ${cad.lastExport.faces} faces, ${cad.lastExport.area.toFixed(1)} mm² (expected ${cad.lastExport.expected.toFixed(1)}), ${cad.lastExport.valid ? '✔ valid (BRepCheck)' : '✖ invalid'}</p>` : ''}`;
  if (sel.length) {
    const a0 = sel.reduce((s, f) => s + f.area, 0), a1 = sel.reduce((s, f) => s + (f.res ? f.res.area : f.area), 0);
    h += `<h4>Selection: ${sel.length} face(s)</h4><table class="kv">${sel.length === 1 ? `<tr><td>Type</td><td>${sel[0].type}${sel[0].detail ? ' (' + sel[0].detail + ')' : ''}</td></tr>` : ''}<tr><td>Area original</td><td>${fmtA(a0)}</td></tr><tr><td>after trim</td><td>${fmtA(a1)} (${((1 - a1 / a0) * 100).toFixed(1)} % removed)</td></tr></table>`;
  }
  h += `<div class="row"><button class="btn" id="cad-undo" ${cad.undo.length ? '' : 'disabled'} ${b}>↶ Undo</button><button class="btn" id="cad-redo" ${cad.redo.length ? '' : 'disabled'} ${b}>↷</button>${t ? '<button class="btn" id="cad-close">Close</button>' : ''}</div>`;
  if (cad.busy) h += `<p class="note">Working … (${$('#status')?.textContent ?? ''})</p>`;
  d.innerHTML = h;
  { const q = (id: string) => d.querySelector<HTMLButtonElement>(id); const drawing = t === 'cut' || t === 'circle' || t === 'rect';
    setActions('cad', t && t !== 'export' ? { label: t === 'cut' ? (cutStage === 'side' ? 'Choose side' : 'Cut line') : t === 'offset' ? 'Boundary offset' : 'Island', undo: drawing && cad.draft.length ? (q('#cad-cut-back') ?? q('#cad-undo')) : q('#cad-undo'), redo: q('#cad-redo'), ok: t === 'cut' ? q('#cad-cut-ok') : t === 'offset' ? q('#cad-off-ok') : null, cancel: q('#cad-close') } : null); }
  const on = (id: string, f: () => void) => d.querySelector(id)?.addEventListener('click', f);
  const di = d.querySelector<HTMLInputElement>('#cad-d'), dr = d.querySelector<HTMLInputElement>('#cad-d-r');
  if (di && dr) { di.oninput = () => { const v = parseFloat(di.value); if (v > 0) { cad.offsetD = v; dr.value = String(Math.min(10, v)); } }; dr.oninput = () => { cad.offsetD = parseFloat(dr.value); di.value = dr.value; }; }
  on('#cad-off-ok', () => pushOp({ kind: 'offset', faces: [...cad.sel], d: cad.offsetD }));
  on('#cad-off-upd', async () => { snapshot(); const o = cad.ops[cad.opSel] as any; o.d = cad.offsetD; await apply(); });
  on('#cad-cut-ok', closeLine); on('#cad-cut-back', () => { cad.draft.pop(); drawOverlay(); X.renderDialog(); });
  on('#cad-ex-go', () => cadExport(cad.exportFmt)); d.querySelectorAll<HTMLButtonElement>('[data-exfmt]').forEach((x) => (x.onclick = () => { cad.exportFmt = x.dataset.exfmt as 'step' | 'iges'; X.renderDialog(); }));
  d.querySelectorAll<HTMLInputElement>('[name="cad-ex"]').forEach((r) => (r.onchange = () => (cad.exportAll = r.value === 'all')));
  on('#cad-undo', () => cadUndo()); on('#cad-redo', () => cadRedo()); on('#cad-close', () => setTool(null));
  on('#cad-retess', () => {
    const lin = Number((d.querySelector<HTMLInputElement>('#cad-defl')?.value ?? '1').replace(',', '.'));
    const deg = Number(d.querySelector<HTMLInputElement>('#cad-ang')?.value ?? '50');
    const rel = !!d.querySelector<HTMLInputElement>('#cad-rel')?.checked;
    const tol = resolveTess(1000, { linear: lin, angular: (deg * Math.PI) / 180, relative: rel });
    void cadRetess(tol);
  });
  const cop = d.querySelector<HTMLInputElement>('#cad-op'), con = d.querySelector<HTMLInputElement>('#cad-op-on');
  if (cop && con) {
    con.onchange = () => X.setCadOpacityUi?.(con.checked, Number(cop.value));
    cop.oninput = () => { const span = cop.parentElement?.querySelector('span'); if (span) span.textContent = cop.value + '%'; X.setCadOpacityUi?.(con.checked, Number(cop.value)); };
  }
  return true;
}

export function initCad(ctx: CadCtx) {
  X = ctx; ctx.viewer.scene.add(group); ctx.viewer.scene.add(overlay);
  const canvas = ctx.viewer.renderer.domElement; let down: { x: number; y: number; t: number } | null = null;
  canvas.addEventListener('pointerdown', (e) => { if (!cadActive() || e.button !== 0 || document.body.classList.contains('nav-pause')) { down = null; return; } down = { x: e.clientX, y: e.clientY, t: performance.now() }; }, true);
  canvas.addEventListener('pointermove', (e) => {
    if (!cadActive() || e.pointerType !== 'mouse' || e.buttons) return;
    if (cad.tool && cad.tool !== 'offset' && cad.tool !== 'export' && cad.draft.length && cutStage === 'draw') { const sn = nearFirst(e.clientX, e.clientY); if (sn !== snapFirst) { snapFirst = sn; X.viewer.renderer.domElement.style.cursor = sn ? 'pointer' : ''; } drawOverlay(sn ? cad.draft[0] : worldAt(e.clientX, e.clientY)); }
    const h = pickFace(e.clientX, e.clientY); const id = h?.id ?? -1; if (id !== cad.hover) { const prev = cad.hover; cad.hover = id; if (prev >= 0) paintOneFace(prev); if (id >= 0) paintOneFace(id); canvas.style.cursor = id >= 0 ? 'pointer' : ''; }
  });
  window.addEventListener('pointerup', (e) => {
    if (!down || !cadActive()) { down = null; return; }
    if (X.featureTool?.()) { down = null; return; }
    const d0 = down; down = null; if (e.target !== canvas) return; (e as any).cadHandled = true;
    if (Math.hypot(e.clientX - d0.x, e.clientY - d0.y) > 8 || performance.now() - d0.t > 700) return;
    (e as any).cadHandled = true; cadTap(e.clientX, e.clientY, e.shiftKey || e.ctrlKey || e.metaKey);
  }, true);
  window.addEventListener('mw-rclick', () => { if (cadActive() && cad.tool === 'cut' && cutStage === 'draw' && cad.draft.length >= 2) closeLine(); });
  canvas.addEventListener('dblclick', (e) => { if (cad.tool === 'cut' && cutStage === 'draw' && cad.draft.length >= 2) { e.preventDefault(); closeLine(); } });
  window.addEventListener('keydown', (e) => {
    if (!cadActive() || (e.target as HTMLElement).tagName === 'INPUT') return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.stopImmediatePropagation(); e.shiftKey ? cadRedo() : cadUndo(); }
    else if (e.key === 'Escape') { e.stopImmediatePropagation(); if (cad.draft.length) { cad.draft = []; cutStage = 'draw'; drawOverlay(); X.renderDialog(); } else setTool(null); }
    else if (e.key === 'Enter' && cad.tool === 'cut' && cutStage === 'draw') closeLine(); // same as ✓ / right-click
  }, true);
  const inp = $('#cad-file') as HTMLInputElement; inp.onchange = () => { const f = inp.files?.[0]; if (f) cadOpen(f); inp.value = ''; };
  document.querySelectorAll<HTMLButtonElement>('[data-cadtool]').forEach((b) => (b.onclick = () => { if (__OFFLINE__) { X.toast(OFFLINE_CAD_NOTE); return; } if (!cad.faces.length) { X.toast('Open a STEP or IGES file first.'); return; } cutStage = 'draw'; setTool(b.dataset.cadtool as Tool); }));
  $('#btn-cad-undo').onclick = () => cadUndo();
  $('#btn-cad-reset').onclick = async () => { if (!cad.ops.length) return; snapshot(); cad.ops = []; await apply(); };
  $('#btn-cad-all').onclick = () => { const all = cad.sel.size < cad.faces.filter((f) => f.visible).length; cad.sel = new Set(all ? cad.faces.filter((f) => f.visible).map((f) => f.id) : []); cadPaint(); X.renderTree(); X.renderDialog(); };
  $('#btn-cad-removed').onclick = () => { cad.showRemoved = !cad.showRemoved; cadPaint(); renderCadRibbon(); };
  $('#btn-cad-hide').onclick = () => { if (!cad.sel.size) { cad.faces.forEach((f) => (f.visible = true)); } else { for (const i of cad.sel) cad.faces[i].visible = false; cad.sel.clear(); } cadPaint(); X.renderTree(); X.renderDialog(); };
  assignMwApp({ cad, cadOpen, cadExport, cadUndo, cadPick: pickFace, cadPickHit, cadSetTool: setTool });
}
