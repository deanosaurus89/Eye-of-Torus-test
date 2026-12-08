// 3D-Szene (three.js): Polygonmodell, Merkmalsprimitive, Picking mit BVH, Ansichten.
import * as THREE from 'three';
import { NurbsInfo, evalCurve, evalSurface, insideTrim, tessellate } from './core/nurbs';
import { TumbleControls } from './ui/tumblecontrols';
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree, MeshBVH } from 'three-mesh-bvh';
import { cloudSize, whiskerLength } from './core/exag';
import type { FitResult } from './core/fit';
import { AxisAnalysis, axisColorScale, displayPoint, nominalFoot } from './core/axisan';
import type { SearchRegion } from './core/reextract';
import { cross, norm, scale, sub, unit, type Vec3 } from './core/linalg';
import { nominalArcLocal } from './core/trim';
import { dimLineOpacity } from './core/dim';
import { angleVariantOf } from './core/anglevar';
import { DIM_ARROW, angleExtensionLines, arcPicture, arrowSense, legLengthsOnRays, minArcRadius, pointOnAnglePath, pointOnArc } from './core/dimplace';
import { isWorldAxes, snapAxisView, standardViewDir } from './core/viewsnap';
import { acceptHit, frontFacing, keepPoint, type ClipPlane } from './core/section';
import { Labels, ViewCube } from './overlay';

(THREE.BufferGeometry.prototype as any).computeBoundsTree = computeBoundsTree;
(THREE.BufferGeometry.prototype as any).disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

export const BASE_COLOR = [0.62, 0.66, 0.72];

export interface Hit { tri: number; point: [number, number, number]; normal: [number, number, number]; /** ray distance */ dist?: number; }

/** Screen-space handle on a distance or an angle. `id` is the feature, or −1 / −2 while it is still a preview. */
export interface DimHit { kind: 'witness' | 'leg' | 'line' | 'arc' | 'anchor'; id: number; which?: 0 | 1; pts: number[][]; }

export class Viewer {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  controls: TumbleControls;
  model: THREE.Mesh | THREE.Points | null = null;
  private bvhGen = 0;
  colors: Float32Array | null = null;
  private colorDirty = false;
  prims = new THREE.Group();
  /** Mesh vertices drawn as points (used / preview / brush). Not triangle colours. */
  private marks: THREE.Points | null = null;
  cursor: THREE.Mesh;
  snapDot: THREE.Mesh;
  private ray = new THREE.Raycaster();
  /** Dimension handles rebuilt with the primitives. */
  dimHits: DimHit[] = [];
  /** Handle under the pointer, so the anchor or the line can light up before the drag. */
  dimHot: { kind: string; id: number } | null = null;
  radius = 100;
  center = new THREE.Vector3();
  /** Active coordinate-system axes in world coordinates. The navigation cube snaps to these. */
  csAxes: [Vec3, Vec3, Vec3] | null = null;
  cube!: ViewCube;
  labels!: Labels;

  constructor(public el: HTMLElement) {
    const mobile = matchMedia('(pointer: coarse)').matches;
    // Mobil: kein MSAA, Pixelverhältnis begrenzt (GPU-Speicher auf iPhone)
    this.renderer = new THREE.WebGLRenderer({ antialias: !mobile, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    this.renderer.localClippingEnabled = true;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 2 : 2));
    el.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 10000);
    this.camera.up.set(0, 0, 1);
    this.camera.position.set(150, -200, 150);
    this.controls = new TumbleControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = false;
    this.controls.screenSpacePanning = true;
    this.controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    // Maus: links drehen (auch mehrfach um die horizontale Bildachse), mittlere Taste oder rechts = verschieben, Rad = zoomen
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
    // Hintergrund-Verlauf wie in typischer Messsoftware
    const cv = document.createElement('canvas'); cv.width = 2; cv.height = 256;
    const g = cv.getContext('2d')!, gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#5d6d84'); gr.addColorStop(1, '#dfe4ea'); g.fillStyle = gr; g.fillRect(0, 0, 2, 256);
    this.scene.background = new THREE.CanvasTexture(cv);
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6));
    const dl = new THREE.DirectionalLight(0xffffff, 1.4); dl.position.set(1, -1, 2);
    this.camera.add(dl); this.scene.add(this.camera);
    this.scene.add(this.prims);
    this.cursor = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48),
      new THREE.MeshBasicMaterial({ color: 0xffd400, side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.9 }));
    this.cursor.visible = false; this.cursor.renderOrder = 10; this.scene.add(this.cursor);
    this.snapDot = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0x00c853, depthTest: false }));
    this.snapDot.visible = false; this.snapDot.renderOrder = 22; this.scene.add(this.snapDot);
    new ResizeObserver(() => this.resize()).observe(el);
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 300));
    // iOS kann den WebGL-Kontext bei Speicherdruck verwerfen: Wiederherstellung zulassen
    const glc = this.renderer.domElement;
    glc.addEventListener('webglcontextlost', (e) => { e.preventDefault(); console.warn('WebGL-Kontext verloren'); });
    glc.addEventListener('webglcontextrestored', () => { this.resize(); });
    this.resize();
    this.cube = new ViewCube(this);
    this.labels = new Labels(this);
    const loop = () => {
      this.refreshStrokes();
      this.renderer.render(this.scene, this.camera);
      this.cube.render(this.renderer);
      this.labels.update();
      requestAnimationFrame(loop);
    };
    loop();
  }

  resize() {
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = w + 'px'; this.renderer.domElement.style.height = h + 'px';
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  wire: THREE.Mesh | null = null;
  /** Dreiecksnetz als Drahtgitter über dem Modell anzeigen (Ansicht › Netz). */
  setWireframe(on: boolean) {
    if (this.wire) { this.scene.remove(this.wire); this.wire = null; }
    if (on && this.model && (this.model as THREE.Mesh).isMesh) {
      this.wire = new THREE.Mesh(this.model.geometry, new THREE.MeshBasicMaterial({ color: 0x1b2633, wireframe: true, transparent: true, opacity: 0.35 }));
      this.wire.raycast = () => {}; this.wire.visible = this.model.visible; this.scene.add(this.wire);
      this.applySurface();
    }
  }
  /** Drop the polygon model (New project). */
  clearModel() {
    this.setWireframe(false);
    if (this.model) { this.model.parent?.remove(this.model); this.model.geometry.dispose(); this.model = null; }
    this.colors = null; this.visKey = ''; this.clearPointMarks(); this.clearPrims();
  }
  setModel(positions: Float32Array, indices: Uint32Array, normals: Float32Array | null, keepView = false) {
    const hadWire = !!this.wire; this.setWireframe(false);
    if (this.model) { this.model.parent?.remove(this.model); this.model.geometry.dispose(); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const nv = positions.length / 3;
    this.colors = new Float32Array(3 * nv);
    for (let i = 0; i < nv; i++) this.colors.set(BASE_COLOR, 3 * i);
    this.colorDirty = true;
    geo.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
    if (indices.length) {
      geo.setIndex(new THREE.BufferAttribute(indices, 1));
      if (normals) geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3)); else geo.computeVertexNormals();
      this.model = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.1, side: THREE.DoubleSide }));
      const nt = indices.length / 3;
      const buildTree = () => { try { (geo as any).computeBoundsTree({ indirect: true }); } catch { /* picking waits until the tree exists */ } };
      if (nt > 400000 && typeof Worker !== 'undefined') {
        const gen = ++this.bvhGen;
        const w = new Worker(new URL('./bvhworker.ts', import.meta.url), { type: 'module' });
        const pos = (geo.getAttribute('position').array as Float32Array).slice();
        const ix = new Uint32Array(geo.getIndex()!.array);
        w.onmessage = (e: MessageEvent) => {
          w.terminate();
          if (gen !== this.bvhGen || this.model?.geometry !== geo || e.data?.error || !e.data?.data) return;
          try { (geo as { boundsTree?: unknown }).boundsTree = MeshBVH.deserialize(e.data.data, geo, { setIndex: false }); }
          catch { /* picking waits until the tree exists */ }
        };
        w.postMessage({ gen, positions: pos, indices: ix }, [pos.buffer, ix.buffer]);
      } else buildTree();
    } else {
      this.model = new THREE.Points(geo, new THREE.PointsMaterial({ vertexColors: true, size: 2, sizeAttenuation: false }));
    }
    this.scene.add(this.model);
    if (hadWire) this.setWireframe(true);
    geo.computeBoundingSphere();
    this.center.copy(geo.boundingSphere!.center); this.radius = geo.boundingSphere!.radius;
    this.ray.params.Points = { threshold: this.radius / 300 };
    if (!keepView) this.view('iso');
    this.visKey = '';
    this.applySurface();
    this.afterModel?.();
  }

  /** Recomputed when a mesh is replaced, so a section follows the new bounds. */
  afterModel: (() => void) | null = null;
  /** Hide triangles whose back side faces the camera. Scan mesh only. */
  backHide = false;
  /** Active clip, shared with materials. Empty = section off. */
  private pool: THREE.Plane[] = [];
  clipList: THREE.Plane[] = [];
  plainClips: ClipPlane[] = [];
  private clipGen = 0;
  private visKey = '';
  private visMask: Uint8Array | null = null;

  modelBounds(): { min: Vec3; max: Vec3 } | null {
    const g = this.model?.geometry; if (!g) return null;
    if (!g.boundingBox) g.computeBoundingBox();
    const b = g.boundingBox!;
    return { min: [b.min.x, b.min.y, b.min.z], max: [b.max.x, b.max.y, b.max.z] };
  }

  setBackHide(on: boolean) {
    if (this.backHide === on) { this.applySurface(); return; }
    this.backHide = on; this.visKey = ''; this.applySurface();
  }

  setClip(planes: ClipPlane[]) {
    this.plainClips = planes;
    this.clipGen++;
    this.visKey = '';
    while (this.pool.length < planes.length) this.pool.push(new THREE.Plane());
    if (this.clipList.length !== planes.length) this.clipList = this.pool.slice(0, planes.length);
    for (let i = 0; i < planes.length; i++) {
      this.pool[i].normal.set(planes[i].n[0], planes[i].n[1], planes[i].n[2]);
      this.pool[i].constant = planes[i].d;
    }
    this.applySurface();
  }

  /** True when the point lies in a clipped-away half-space. */
  pointClipped(x: number, y: number, z: number): boolean {
    return !keepPoint([x, y, z], this.plainClips);
  }

  restrictsPicking(): boolean { return this.backHide || this.plainClips.length > 0; }

  /** Vertices that survive the current back-face hide and section. The same array when neither is on. */
  visibleOf(sel: ArrayLike<number>): Uint32Array {
    if (!this.backHide && !this.plainClips.length) return sel instanceof Uint32Array ? sel : Uint32Array.from(sel);
    const mesh = this.model; if (!mesh) return new Uint32Array();
    const pos = mesh.geometry.getAttribute('position');
    const mask = this.backHide ? this.visibleMask() : null;
    const out: number[] = [];
    for (let i = 0; i < sel.length; i++) {
      const v = sel[i];
      if (mask) { if (mask[v]) out.push(v); continue; }
      if (keepPoint([pos.getX(v), pos.getY(v), pos.getZ(v)], this.plainClips)) out.push(v);
    }
    return new Uint32Array(out);
  }

  private visibleMask(): Uint8Array | null {
    const mesh = this.model;
    if (!mesh || !(mesh as THREE.Mesh).isMesh) return null;
    const geo = mesh.geometry, index = geo.getIndex();
    if (!index) return null;
    const dir = new THREE.Vector3(); this.camera.getWorldDirection(dir);
    const key = this.clipGen + '|' + dir.x.toFixed(3) + ',' + dir.y.toFixed(3) + ',' + dir.z.toFixed(3);
    if (key === this.visKey && this.visMask) return this.visMask;
    const pos = geo.getAttribute('position');
    const keep = new Uint8Array(pos.count);
    const rd: Vec3 = [dir.x, dir.y, dir.z];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const ab = new THREE.Vector3(), ac = new THREE.Vector3(), fn = new THREE.Vector3();
    const arr = index.array;
    for (let t = 0; t < arr.length; t += 3) {
      const ia = arr[t], ib = arr[t + 1], ic = arr[t + 2];
      a.fromBufferAttribute(pos, ia); b.fromBufferAttribute(pos, ib); c.fromBufferAttribute(pos, ic);
      ab.subVectors(b, a); ac.subVectors(c, a); fn.crossVectors(ab, ac);
      if (fn.lengthSq() < 1e-20) continue;
      if (!frontFacing([fn.x, fn.y, fn.z], rd)) continue;
      for (const v of [ia, ib, ic]) {
        if (keep[v]) continue;
        if (keepPoint([pos.getX(v), pos.getY(v), pos.getZ(v)], this.plainClips)) keep[v] = 1;
      }
    }
    this.visKey = key; this.visMask = keep;
    return keep;
  }

  private applySurface() {
    const side = this.backHide ? THREE.FrontSide : THREE.DoubleSide;
    const planes = this.clipList;
    const apply = (m: THREE.Material, withSide: boolean) => {
      let dirty = false;
      if (withSide && (m as THREE.MeshStandardMaterial).side !== side) { (m as THREE.MeshStandardMaterial).side = side; dirty = true; }
      if (m.clippingPlanes !== planes) { m.clippingPlanes = planes; dirty = true; }
      if (dirty) m.needsUpdate = true;
    };
    if (this.model) apply(this.model.material as THREE.Material, (this.model as THREE.Mesh).isMesh);
    if (this.wire) apply(this.wire.material as THREE.Material, true);
  }

  private firstVisibleHit(): THREE.Intersection | null {
    if (!this.model) return null;
    (this.ray as any).firstHitOnly = false;
    let hits: THREE.Intersection[] = [];
    try { hits = this.ray.intersectObject(this.model, false); } catch { return null; }
    const d = this.ray.ray.direction;
    const rd: Vec3 = [d.x, d.y, d.z];
    for (const h of hits) {
      const n = h.face?.normal;
      if (acceptHit(n ? [n.x, n.y, n.z] : null, rd, [h.point.x, h.point.y, h.point.z], this.plainClips, this.backHide && !!h.face)) return h;
    }
    return null;
  }

  private colorsBase = true;
  resetColors() {
    if (!this.colors) return;
    const base = this.colorsBase && this.colors[0] === BASE_COLOR[0] && this.colors[1] === BASE_COLOR[1] && this.colors[2] === BASE_COLOR[2];
    if (base) return;
    for (let i = 0; i < this.colors.length / 3; i++) this.colors.set(BASE_COLOR, 3 * i);
    this.colorsBase = true; this.colorDirty = true;
  }
  paint(idx: Uint32Array, rgb: number[]) { if (!this.colors) return; for (const v of idx) this.colors.set(rgb, 3 * v); this.colorsBase = false; this.colorDirty = true; }
  /** Abweichungs-Farbkarte: −r blau → 0 grün → +r rot. */
  paintScalar(idx: Uint32Array, val: Float32Array, r: number, steps = 0, c0 = 0) {
    if (!this.colors) return;
    for (let k = 0; k < idx.length; k++) {
      let t = Math.max(-1, Math.min(1, (val[k] - c0) / r)); let c: number[];
      if (steps > 0) t = Math.max(-1, Math.min(1, (Math.round(((t + 1) / 2) * steps - 0.5) + 0.5) / steps * 2 - 1));
      c = devRGB(t);
      this.colors.set(c, 3 * idx[k]);
    }
    this.colorsBase = false; this.colorDirty = true;
  }
  /** Analyse: Modell halbtransparent (Abweichungskarte über einem durchscheinenden Netz). */
  setModelOpacity(a: number) {
    if (!this.model) return; const m = this.model.material as THREE.MeshStandardMaterial;
    const tr = a < 1; if (m.transparent !== tr || m.opacity !== a) { m.transparent = tr; m.opacity = a; m.depthWrite = !tr; m.needsUpdate = true; }
  }
  /** Analyse-Whisker: Linie je Punkt entlang der Elementnormalen, Länge = Abweichung × Überhöhung, Farbe wie Farbkarte. */
  addWhiskers(pos: Float32Array, dir: Float32Array, dev: Float32Array, exag: number, r: number, maxN = 6000) {
    if (!pos || !dir || !dev?.length) return;
    const n = dev.length, step = Math.max(1, Math.ceil(n / maxN)), v: number[] = [], col: number[] = [];
    const size = cloudSize(pos, Math.max(1, Math.floor(n / 400)));
    for (let i = 0; i < n; i += step) {
      const p = [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]], d = whiskerLength(dev[i], exag, size);
      v.push(p[0], p[1], p[2], p[0] + dir[3 * i] * d, p[1] + dir[3 * i + 1] * d, p[2] + dir[3 * i + 2] * d);
      const t = Math.max(-1, Math.min(1, dev[i] / r)); const c = t < 0 ? [0, 0.4 + 0.6 * (1 + t), 1] : [1, 0.4 + 0.6 * (1 - t), 0];
      col.push(...c, ...c);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true })); l.renderOrder = 4; this.prims.add(l);
  }
  /** Analyse-Pfeile: dicke, farbcodierte Vektoren (InstancedMesh, Schaft + Spitze) je Punkt entlang der Normalen. */
  addArrows(pos: Float32Array, dir: Float32Array, dev: Float32Array, exag: number, r: number, c0 = 0, maxN = 4000) {
    if (!pos || !dir || !dev?.length) return;
    const n = dev.length, step = Math.max(1, Math.ceil(n / maxN)), m = Math.ceil(n / step);
    const size = cloudSize(pos, Math.max(1, Math.floor(n / 400)));
    let sp = 0; { let ext = 0; for (let i = 0; i < n; i += step) ext = Math.max(ext, Math.abs(whiskerLength(dev[i], exag, size))); sp = Math.max(this.radius / 900, Math.min(this.radius / 120, ext / 10 || this.radius / 300)); }
    const shaft = new THREE.CylinderGeometry(1, 1, 1, 8); shaft.translate(0, 0.5, 0);
    const head = new THREE.ConeGeometry(1, 1, 10); head.translate(0, 0.5, 0);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const S = new THREE.InstancedMesh(shaft, mat, m), H = new THREE.InstancedMesh(head, mat, m);
    const up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), q = new THREE.Quaternion(), M = new THREE.Matrix4(), P = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
    let k = 0;
    for (let i = 0; i < n && k < m; i += step, k++) {
      const d = whiskerLength(dev[i], exag, size); v.set(dir[3 * i], dir[3 * i + 1], dir[3 * i + 2]); if (d < 0) v.negate(); const L = Math.abs(d);
      q.setFromUnitVectors(up, v.normalize()); P.set(pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]);
      const hl = Math.min(L * 0.45, sp * 4), w = Math.min(sp, Math.max(L, 1e-9) * 0.25);
      M.compose(P, q, sc.set(w * 0.5, Math.max(L - hl, 1e-9), w * 0.5)); S.setMatrixAt(k, M);
      M.compose(P.clone().addScaledVector(v, L - hl), q, sc.set(w * 1.3, Math.max(hl, 1e-9), w * 1.3)); H.setMatrixAt(k, M);
      const t = Math.max(-1, Math.min(1, (dev[i] - c0) / r)), a = Math.abs(t);
      const c = t < 0 ? (a < 0.5 ? [0, 0.75 + 0.25 * (1 - 2 * a), 2 * a] : [0, 1.5 * (1 - a), 1]) : (a < 0.5 ? [2 * a, 0.75 + 0.25 * (1 - 2 * a), 0] : [1, 1.5 * (1 - a), 0]);
      col.setRGB(c[0], c[1], c[2]); S.setColorAt(k, col); H.setColorAt(k, col);
    }
    S.count = H.count = k; S.renderOrder = H.renderOrder = 4; this.prims.add(S, H);
  }
  /** Normal/axis arrow + centre dot (used with trimmed geometry). */
  addPrimitiveMarkers(f: FitResult, color: number) {
    const c = new THREE.Vector3(...f.center), n = new THREE.Vector3(...f.normal).normalize(), s = this.radius;
    this.prims.add(new THREE.ArrowHelper(n, c, Math.max(s * 0.08, 3), color, s * 0.02, s * 0.012));
    const dot = new THREE.Mesh(new THREE.SphereGeometry(s / 250, 10, 8), new THREE.MeshBasicMaterial({ color, depthTest: false })); dot.position.copy(c); dot.renderOrder = 6; this.prims.add(dot);
  }
  /** Trimmed feature geometry: fitted surface over the selected triangles + boundary contour.
   *  `edgeColor` overrides the contour colour (selection boundaries use a darker shade of the fill). */
  addTrimmed(tri: Float32Array, edges: Float32Array, color: number, selected: boolean, edgeColor?: number, opacity?: number) {
    if (!tri?.length) return;
    const edgeBuf = edges?.length ? edges : new Float32Array(0);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(tri, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacity ?? (selected ? 0.35 : 0.2), side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.renderOrder = selected ? 4 : 2; m.raycast = () => {}; this.prims.add(m);
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(edgeBuf, 3));
    const l = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: edgeColor ?? (selected ? 0xff2bd6 : color), depthTest: !selected })); l.renderOrder = 6; this.prims.add(l);
  }
  /** Closed loop as straight segments (no curve smoothing). */
  addLoop(pts: number[][], color: number) {
    if (pts.length < 3) return;
    const g = new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
    const l = new THREE.LineLoop(g, new THREE.LineBasicMaterial({ color, depthTest: false }));
    l.renderOrder = 8; this.prims.add(l);
  }
  /** Re-extraction search region as a transparent body (preview before running). */
  addRegion(R: SearchRegion) {
    const V = (p: number[]) => new THREE.Vector3(p[0], p[1], p[2]);
    const mat = new THREE.MeshBasicMaterial({ color: 0x00a0ff, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false });
    const add = (g: THREE.BufferGeometry, q?: THREE.Quaternion, p?: THREE.Vector3) => { const m = new THREE.Mesh(g, mat); if (q) m.quaternion.copy(q); if (p) m.position.copy(p); m.renderOrder = 8; m.raycast = () => {}; this.prims.add(m);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), new THREE.LineBasicMaterial({ color: 0x0077cc, transparent: true, opacity: 0.6 })); if (q) e.quaternion.copy(q); if (p) e.position.copy(p); this.prims.add(e); };
    const up = new THREE.Vector3(0, 1, 0);
    switch (R.kind) {
      case 'prism': { // closed prism: top + bottom (cells at ±d) and side faces along the contour (cell edges with an empty neighbour)
        const pts: number[] = [], edge: number[] = []; const o = V(R.o), n = V(R.n), u = V(R.u), v = V(R.v);
        const P = (i: number, j: number, z: number) => o.clone().addScaledVector(u, (i + R.i0) * R.h).addScaledVector(v, (j + R.j0) * R.h).addScaledVector(n, z);
        const on = (i: number, j: number) => i >= 0 && j >= 0 && i < R.w && j < R.hgt && R.cells[j * R.w + i] === 1;
        const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => pts.push(...a.toArray(), ...b.toArray(), ...c.toArray(), ...a.toArray(), ...c.toArray(), ...d.toArray());
        const wall = (i0: number, j0: number, i1: number, j1: number) => { const a = P(i0, j0, -R.d), b = P(i1, j1, -R.d), c = P(i1, j1, R.d), d = P(i0, j0, R.d); quad(a, b, c, d);
          edge.push(...a.toArray(), ...b.toArray(), ...d.toArray(), ...c.toArray()); };
        // top/bottom: one quad per horizontal run of cells (keeps fine grids light)
        for (let j = 0; j < R.hgt; j++) for (let i = 0; i < R.w; i++) if (on(i, j) && !on(i - 1, j)) { let e = i; while (on(e + 1, j)) e++;
          for (const z of [-R.d, R.d]) quad(P(i, j, z), P(e + 1, j, z), P(e + 1, j + 1, z), P(i, j + 1, z)); }
        for (let j = 0; j < R.hgt; j++) for (let i = 0; i < R.w; i++) if (on(i, j)) {
          if (!on(i, j - 1)) wall(i, j, i + 1, j); if (!on(i + 1, j)) wall(i + 1, j, i + 1, j + 1); if (!on(i, j + 1)) wall(i + 1, j + 1, i, j + 1); if (!on(i - 1, j)) wall(i, j + 1, i, j);
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); const m = new THREE.Mesh(g, mat); m.renderOrder = 8; m.raycast = () => {}; this.prims.add(m);
        const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(edge, 3));
        const e = new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: 0x0077cc, transparent: true, opacity: 0.7 })); e.raycast = () => {}; this.prims.add(e); break; }
      case 'box': { const g = new THREE.BoxGeometry(R.u1 - R.u0, R.v1 - R.v0, 2 * R.d); const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V(R.u), V(R.v), V(R.n)));
        add(g, q, V(R.o).addScaledVector(V(R.u), (R.u0 + R.u1) / 2).addScaledVector(V(R.v), (R.v0 + R.v1) / 2)); break; }
      case 'shell': { const q = new THREE.Quaternion().setFromUnitVectors(up, V(R.a)), H = R.t1 - R.t0, mid = V(R.c).addScaledVector(V(R.a), (R.t0 + R.t1) / 2);
        const ta = R.type === 'Kegel' ? Math.tan(R.fit.halfAngle ?? 0) : 0, rr = (t: number) => Math.max(1e-3, R.fit.radius! + t * ta);
        // closed hollow shell: inner + outer wall and annular end faces (lathe of the closed profile)
        const prof = [new THREE.Vector2(Math.max(1e-4, rr(R.t0) - R.d), -H / 2), new THREE.Vector2(rr(R.t0) + R.d, -H / 2), new THREE.Vector2(rr(R.t1) + R.d, H / 2), new THREE.Vector2(Math.max(1e-4, rr(R.t1) - R.d), H / 2), new THREE.Vector2(Math.max(1e-4, rr(R.t0) - R.d), -H / 2)];
        add(new THREE.LatheGeometry(prof, 64), q, mid); break; }
      case 'torus': { const f = R.fit, q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), V(f.normal).normalize());
        for (const s of [-R.d, R.d]) add(new THREE.TorusGeometry(f.radius!, Math.max(1e-3, (f.minorRadius ?? 0) + s), 16, 64), q, V(f.center)); break; }
      case 'sphere': for (const s of [-R.d, R.d]) add(new THREE.SphereGeometry(Math.max(1e-3, R.r + s), 32, 20), undefined, V(R.c)); break;
      case 'band': { const f = R.fit, a = V(f.normal).normalize(), H = R.t1 - R.t0, mid = V(f.center).addScaledVector(a, (R.t0 + R.t1) / 2);
        // closed band body: extruded ring (circle) / stadium ring (slot) between contour − d and contour + d
        const r = f.radius!, hl = R.type === 'Kreis' ? 0 : f.length! / 2 - r;
        const stad = (rad: number, cw: boolean) => { const p = new THREE.Path(); if (hl <= 1e-9) p.absarc(0, 0, rad, 0, 2 * Math.PI, cw);
          else if (!cw) { p.absarc(hl, 0, rad, -Math.PI / 2, Math.PI / 2, false); p.absarc(-hl, 0, rad, Math.PI / 2, 1.5 * Math.PI, false); }
          else { p.absarc(-hl, 0, rad, 1.5 * Math.PI, Math.PI / 2, true); p.absarc(hl, 0, rad, Math.PI / 2, -Math.PI / 2, true); } return p; };
        const sh = new THREE.Shape(stad(r + R.d, false).getPoints(64)); if (r - R.d > 1e-4) sh.holes.push(stad(r - R.d, true));
        const g = new THREE.ExtrudeGeometry(sh, { depth: H, bevelEnabled: false, curveSegments: 48 }); g.translate(0, 0, -H / 2);
        const dx = R.type === 'Kreis' ? new THREE.Vector3().crossVectors(a, Math.abs(a.x) < 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize() : V(f.direction!).normalize(), y = new THREE.Vector3().crossVectors(a, dx);
        add(g, new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(dx, y, a)), mid);
        break; }
      case 'tube': { const q = new THREE.Quaternion().setFromUnitVectors(up, V(R.a)); add(new THREE.CylinderGeometry(R.d, R.d, R.t1 - R.t0, 24, 1, false), q, V(R.c).addScaledVector(V(R.a), (R.t0 + R.t1) / 2)); break; }
    }
  }
  /** Axis analysis: nominal axis (grey), tolerance cylinder Ø t (green), required zone envelope (orange),
   *  exaggerated actual axis (red) and section centres (red dots). All radial offsets × exag. */
  /**
   * Axis analysis: nominal axis (grey line) with tolerance zone Ø t (green) and required zone (orange) – true size,
   * scaled only by `locEx`; actual derived median line (red) at its REAL location, only its bend/form scaled by `formEx`;
   * location offset as a dimension arrow with value.
   */
  addAxisAnalysis(an: AxisAnalysis, formEx: number, locEx = 1, offLabel = '', show: { zones?: boolean; env?: boolean; labels?: { zone?: string; req?: string; env?: string; nom?: string } } = {}) {
    const lab = show.labels ?? {};
    const V = (p: Vec3) => new THREE.Vector3(...p), d = V(an.dir), L = an.length * 1.15;
    const mid = V(nominalFoot(an, an.mlPoint));
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    const line = (pts: THREE.Vector3[], color: number, dashed = false) => { const g = new THREE.BufferGeometry().setFromPoints(pts);
      const l = new THREE.Line(g, dashed ? new THREE.LineDashedMaterial({ color, depthTest: false, dashSize: an.length / 40, gapSize: an.length / 60 }) : new THREE.LineBasicMaterial({ color, depthTest: false }));
      if (dashed) l.computeLineDistances(); l.renderOrder = 7; l.raycast = () => {}; this.prims.add(l); };
    // nominal axis
    line([mid.clone().addScaledVector(d, -L / 2), mid.clone().addScaledVector(d, L / 2)], 0x555555);
    if (lab.nom) this.addText(mid.clone().addScaledVector(d, L / 2).toArray(), lab.nom, '#444444');
    const cyl = (R: number, color: number, op: number) => { if (!(R > 0)) return; const m = new THREE.Mesh(new THREE.CylinderGeometry(R, R, L, 48, 1, true), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false })); m.quaternion.copy(q); m.position.copy(mid); m.renderOrder = 5; m.raycast = () => {}; this.prims.add(m); };
    const zonesOn = show.zones !== false;
    if (!zonesOn) { /* tolerance + required zones hidden by the user */ }
    else if (an.planeN && an.centers.length) {
      // zone between two parallel planes (axis ∥ plane, axis ⟂ axis): slabs centred on the median line's extent along planeN
      const n = V(an.planeN).normalize(), t = an.centers.map((c) => n.dot(V(c))), c0 = (Math.max(...t) + Math.min(...t)) / 2;
      const ctr = mid.clone().addScaledVector(n, c0 - n.dot(mid)), w = new THREE.Vector3().crossVectors(d, n).normalize();
      const slab = (W: number, color: number, op: number) => { if (!(W > 0)) return; const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false }));
        m.matrixAutoUpdate = false; m.matrix.makeBasis(n.clone().multiplyScalar(W), d.clone().multiplyScalar(L), w.clone().multiplyScalar(4 * an.radius)).setPosition(ctr); m.renderOrder = 5; m.raycast = () => {}; this.prims.add(m); };
      if (an.tol) slab(an.tol * locEx, 0x22aa44, 0.2);
      if (!an.missing) slab(an.zone * locEx, 0xff8c1a, 0.14);
      if (lab.zone) this.addText(ctr.clone().addScaledVector(n, (an.tol ?? 0) * locEx / 2).addScaledVector(d, -L * 0.42).toArray(), lab.zone, '#1b7a32');
      if (lab.req) this.addText(ctr.clone().addScaledVector(n, -an.zone * locEx / 2).addScaledVector(d, -L * 0.3).toArray(), lab.req, '#c26200');
    } else {
      if (an.tol) cyl((an.tol / 2) * locEx, 0x22aa44, 0.2);
      if (!an.missing) cyl((an.zone / 2) * locEx, 0xff8c1a, 0.14);
      const side = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
      if (lab.zone) this.addText(mid.clone().addScaledVector(side, (an.tol ?? 0) * locEx / 2).addScaledVector(d, -L * 0.42).toArray(), lab.zone, '#1b7a32');
      if (lab.req) this.addText(mid.clone().addScaledVector(side, -an.zone * locEx / 2).addScaledVector(d, -L * 0.3).toArray(), lab.req, '#c26200');
    }
    // envelope: minimum-zone cylinder enclosing the derived median line (Ø = straightness), drawn with the same form scale
    if (show.env !== false && an.envAxis && an.centers.length >= 2 && an.straightness > 1e-9 && an.length > 1e-6) {
      const ep = V(displayPoint(an, an.envAxis.p, formEx, locEx)), ed = V(an.envAxis.d).normalize(), R = Math.max(1e-4, (an.straightness / 2) * Math.max(1, formEx || 1));
      const g = new THREE.CylinderGeometry(R, R, Math.max(1e-4, an.length * 1.05), 40, 4, true);
      const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x8e44ad, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
      const wire = new THREE.LineSegments(new THREE.EdgesGeometry(g, 1), new THREE.LineBasicMaterial({ color: 0x8e44ad, transparent: true, opacity: 0.7, depthTest: false }));
      for (const o of [mesh, wire]) { o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ed); o.position.copy(ep); o.renderOrder = 6; o.raycast = () => {}; this.prims.add(o); }
      if (lab.env) this.addText(ep.clone().addScaledVector(ed, an.length * 0.5).toArray(), lab.env, '#8e44ad');
    }
    // actual median line (real location, form exaggerated around its own axis)
    // coloured by deviation (app colour scale, 0 = green … h = red): radial distance from the reference axis
    const P = an.centers.map((c) => V(displayPoint(an, c, formEx, locEx)));
    const { vals, h } = axisColorScale(an), col = vals.map((v) => new THREE.Color(...devRGB(Math.min(1, v / h))));
    const r = Math.max(an.radius / 60, this.radius / 1000);
    for (let i = 0; i + 1 < P.length; i++) { // tube segments
      const a0 = P[i], a1 = P[i + 1], len = a0.distanceTo(a1); if (len < 1e-12) continue;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r * 0.7, len, 10, 1, true), new THREE.MeshBasicMaterial({ color: col[i].clone().lerp(col[i + 1], 0.5), depthTest: false }));
      m.position.copy(a0.clone().lerp(a1, 0.5)); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a1.clone().sub(a0).normalize()); m.renderOrder = 8; m.raycast = () => {}; this.prims.add(m); }
    P.forEach((p, i) => { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color: col[i], depthTest: false })); s.position.copy(p); s.renderOrder = 8; s.raycast = () => {}; this.prims.add(s); });
    // its own LSQ axis (dashed)
    const ml0 = V(displayPoint(an, an.mlPoint, formEx, locEx)), md = V(an.mlDir);
    line([ml0.clone().addScaledVector(md, -L / 2), ml0.clone().addScaledVector(md, L / 2)], 0xe57373, true);
    // location offset: dimension arrow nominal → actual (position mode)
    if (an.mode === 'position') {
      const from = mid, to = ml0, v = to.clone().sub(from), len = v.length();
      if (len > 1e-9) { const ah = new THREE.ArrowHelper(v.clone().normalize(), from, len, 0x1565c0, Math.min(len * 0.35, an.radius / 3), Math.min(len * 0.2, an.radius / 6));
        ah.traverse((c: any) => { if (c.material) c.material.depthTest = false; c.renderOrder = 9; c.raycast = () => {}; }); this.prims.add(ah); }
      if (offLabel) this.addText(from.clone().lerp(to, 0.5).addScaledVector(d, an.length * 0.08).toArray(), offLabel, '#1565c0');
    }
  }
  /** 0.39 (Martin): Wert-Labels der Analyse (Zone, Hülle, Nennachse, Geometrie …) sind HTML-Labels wie die Merkmalslabels –
   *  verschiebbar (Maus + Touch), Position bleibt (Projekt). Hier nur gesammelt; main.ts gibt sie an die Label-Schicht. */
  texts: { key: string; anchor: [number, number, number]; text: string; color: string }[] = [];
  addText(p: number[], text: string, color = '#22303f') {
    const n = this.texts.filter((t) => t.color === color).length;
    this.texts.push({ key: color + '#' + n, anchor: [p[0], p[1], p[2]], text, color });
  }
  /** Toleranz-/Formzone (ISO 1101): Grenzflächen bei Abweichung lo und hi entlang der Normalen des Ausgleichselements. */
  addZone(f: FitResult, lo: number, hi: number) {
    const c = new THREE.Vector3(...f.center), n = new THREE.Vector3(...f.normal).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n), qz = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    const mk = (g: THREE.BufferGeometry, color: number) => new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
    const out: THREE.Object3D[] = [], s = this.radius;
    for (const [d, color] of [[lo, 0x2060ff], [hi, 0xff4020]] as [number, number][]) {
      let o: THREE.Object3D | null = null;
      switch (f.type) {
        case 'Ebene': { const z = Math.max(s * 0.25, 5); o = mk(new THREE.PlaneGeometry(z, z), color); o.quaternion.copy(qz); o.position.copy(c).addScaledVector(n, d); break; }
        case 'Zylinder': { const rad = Math.max(1e-4, (f.radius ?? 0) + d); const len = Math.max(1e-4, f.length || rad); o = mk(new THREE.CylinderGeometry(rad, rad, len, 48, 1, true), color); o.quaternion.copy(q); o.position.copy(c); break; }
        case 'Kugel': { const R = Math.max(1e-4, (f.radius ?? 0) + d); o = mk(new THREE.SphereGeometry(R, 32, 20), color); o.position.copy(c); break; }
        case 'Kreis': { const rad = Math.max(1e-4, (f.radius ?? 0) + d), w = Math.max(rad * 0.04, 0.05); o = mk(new THREE.RingGeometry(Math.max(1e-4, rad - w / 2), rad + w / 2, 72), color); o.quaternion.copy(qz); o.position.copy(c); break; }
        case 'Linie': { if (d <= 0) break; const L = f.length || s * 0.1; o = mk(new THREE.CylinderGeometry(d, d, L, 24, 1, true), 0xff8020); o.quaternion.copy(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...f.direction!).normalize())); o.position.copy(c); break; }
      }
      if (o) { o.renderOrder = 3; out.push(o); }
    }
    if (out.length) this.prims.add(...out);
    return out.length > 0;
  }
  /** Freiformfläche: halbtransparente Fläche + Isolinien, Randkurven (kräftig), optional Kontrollnetz. */
  addFreeform(nb: NurbsInfo, color: number, selected: boolean, net: boolean) {
    const t = tessellate(nb as any, 40);
    if (!t?.positions || !t?.indices) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(t.positions, 3)); g.setIndex(new THREE.BufferAttribute(t.indices, 1));
    const surf = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: selected ? 0.18 : 0.1, side: THREE.DoubleSide, depthWrite: false }));
    surf.renderOrder = 2; this.prims.add(surf);
    // Isolinien (u, v) als Drahtgitter
    const iso: number[] = []; const S = nb.surface, K = 10, M = 40;
    for (let a = 0; a <= K; a++) for (const dir of [0, 1]) {
      let prev: number[] | null = null; let inside = false;
      for (let b = 0; b <= M; b++) {
        const u = dir ? a / K : b / M, v = dir ? b / M : a / K; const ok = insideTrim(nb.trimUV, u, v);
        const P = evalSurface(S, u, v, 0)[0];
        if (prev && ok && inside) iso.push(...prev, ...P);
        prev = P; inside = ok;
      }
    }
    const ig = new THREE.BufferGeometry(); ig.setAttribute('position', new THREE.Float32BufferAttribute(iso, 3));
    this.prims.add(new THREE.LineSegments(ig, new THREE.LineBasicMaterial({ color, transparent: true, opacity: selected ? 0.75 : 0.4 })));
    // Randkurven
    const BC = selected ? 0xff2bd6 : color;
    nb.boundary.forEach((C) => {
      const pts = Array.from({ length: 121 }, (_, i) => new THREE.Vector3(...evalCurve(C, i / 120)));
      const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: BC, depthTest: false }));
      ln.renderOrder = 7; this.prims.add(ln);
      if (selected) { // Röhre für bessere Sichtbarkeit
        const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, this.radius / 400, 6), new THREE.MeshBasicMaterial({ color: BC, depthTest: false }));
        tube.renderOrder = 7; this.prims.add(tube);
      }
    });
    for (const c of nb.corners) { const d = new THREE.Mesh(new THREE.SphereGeometry(this.radius / 180, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false })); d.position.set(...c); d.renderOrder = 8; this.prims.add(d); }
    if (net) {
      const L: number[] = []; const cp = (i: number, j: number) => S.ctrl.slice(3 * (i * S.nv + j), 3 * (i * S.nv + j) + 3);
      for (let i = 0; i < S.nu; i++) for (let j = 0; j < S.nv; j++) { if (i + 1 < S.nu) L.push(...cp(i, j), ...cp(i + 1, j)); if (j + 1 < S.nv) L.push(...cp(i, j), ...cp(i, j + 1)); }
      const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(L, 3));
      const nl = new THREE.LineSegments(ng, new THREE.LineBasicMaterial({ color: 0x1b1b1b, transparent: true, opacity: 0.85, depthTest: false })); nl.renderOrder = 6; this.prims.add(nl);
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(S.ctrl, 3));
      const pp = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0x111111, size: 5, sizeAttenuation: false, depthTest: false })); pp.renderOrder = 6; this.prims.add(pp);
    }
  }
  markColors() { this.colorDirty = true; this.colorsBase = false; }
  commitColors() {
    if (!this.colorDirty || !this.model) return;
    const attr = this.model.geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
    if (attr) attr.needsUpdate = true;
    this.colorDirty = false;
  }
  clearPointMarks() {
    if (!this.marks) return;
    this.marks.parent?.remove(this.marks); this.marks.geometry.dispose(); (this.marks.material as THREE.Material).dispose(); this.marks = null;
  }
  /** Draw the given mesh vertices as dots. Does not colour triangle faces. */
  setPointMarks(groups: { idx: ArrayLike<number>; rgb: number[]; dev?: Float32Array; devR?: number }[]) {
    this.clearPointMarks();
    const pos = this.model?.geometry.getAttribute('position')?.array as ArrayLike<number> | undefined;
    if (!pos) return;
    let n = 0; for (const g of groups) n += g.idx.length;
    if (!n) return;
    const P = new Float32Array(n * 3), C = new Float32Array(n * 3);
    let w = 0;
    for (const g of groups) for (let i = 0; i < g.idx.length; i++) {
      const v = g.idx[i] | 0, o = 3 * v;
      if (o < 0 || o + 2 >= pos.length) continue;
      P[w] = pos[o]; P[w + 1] = pos[o + 1]; P[w + 2] = pos[o + 2];
      const rgb = g.dev && g.devR ? devRGB(Math.max(-1, Math.min(1, g.dev[i] / g.devR))) : g.rgb;
      C[w] = rgb[0]; C[w + 1] = rgb[1]; C[w + 2] = rgb[2]; w += 3;
    }
    if (!w) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(w === P.length ? P : P.slice(0, w), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(w === C.length ? C : C.slice(0, w), 3));
    const mat = new THREE.PointsMaterial({ vertexColors: true, size: 6, sizeAttenuation: false, depthTest: true, depthWrite: false, transparent: true, opacity: 0.95 });
    this.marks = new THREE.Points(geo, mat); this.marks.renderOrder = 6; this.marks.raycast = () => {};
    (this.model ?? this.scene).add(this.marks);
  }

  /** Ansicht aus beliebiger Richtung (ViewCube: Flächen, Kanten, Ecken); Zielpunkt und Abstand bleiben erhalten. */
  viewDir(v: [number, number, number]) {
    const from = this.camera.position.clone().sub(this.controls.target);
    const dist = Math.max(from.length(), 1e-3);
    const snap = snapAxisView(v, [from.x, from.y, from.z], [this.camera.up.x, this.camera.up.y, this.camera.up.z], this.csAxes);
    const d = new THREE.Vector3(...snap.dir);
    this.camera.up.set(snap.up[0], snap.up[1], snap.up[2]);
    this.camera.position.copy(this.controls.target).addScaledVector(d, dist);
    this.camera.lookAt(this.controls.target);
    this.controls.update();
    this.camera.updateMatrixWorld();
  }

  view(dir: 'iso' | '+X' | '-X' | '+Y' | '-Y' | '+Z' | '-Z' | 'fit') {
    const d = new THREE.Vector3();
    const cur = this.camera.position.clone().sub(this.controls.target).normalize();
    const cs = !isWorldAxes(this.csAxes);
    if (dir !== 'fit' && cs && this.csAxes) {
      const pose = standardViewDir(dir, this.csAxes);
      d.set(pose.dir[0], pose.dir[1], pose.dir[2]);
      this.camera.up.set(pose.up[0], pose.up[1], pose.up[2]);
    } else {
      switch (dir) {
        case '+X': d.set(1, 0, 0); break; case '-X': d.set(-1, 0, 0); break;
        case '+Y': d.set(0, 1, 0); break; case '-Y': d.set(0, -1, 0); break;
        case '+Z': d.set(0, 0, 1); break; case '-Z': d.set(0, 0, -1); break;
        case 'iso': d.set(1, -1.3, 1.1).normalize(); break; default: d.copy(cur);
      }
      if (Math.abs(d.z) > 0.999) d.set(0, -1e-4, Math.sign(d.z) || 1).normalize();
      this.camera.up.set(0, 0, 1);
    }
    const vf = (this.camera.fov * Math.PI) / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * this.camera.aspect);
    const dist = (this.radius / Math.sin(Math.min(vf, hf) / 2)) * 0.9; // Hochformat: horizontaler Öffnungswinkel begrenzt
    this.controls.target.copy(this.center);
    this.camera.position.copy(this.center).addScaledVector(d, dist);
    this.camera.near = dist / 100; this.camera.far = dist * 10; this.camera.updateProjectionMatrix();
    this.controls.update();
    this.camera.updateMatrixWorld();
  }

  pick(clientX: number, clientY: number): Hit | null {
    if (!this.model || !this.model.visible) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    const h = this.firstVisibleHit();
    if (!h) return null;
    const n = h.face ? h.face.normal.clone() : this.camera.position.clone().sub(h.point).normalize();
    if (n.dot(this.ray.ray.direction) > 0) n.negate();
    return { tri: h.faceIndex ?? -1, point: [h.point.x, h.point.y, h.point.z], normal: [n.x, n.y, n.z], dist: h.distance };
  }

  /** Mesh hit with the interpolated vertex normal, in world coordinates. Does not replace pick(). */
  pickSurface(clientX: number, clientY: number): { tri: number; point: [number, number, number]; normal: [number, number, number]; dist: number } | null {
    if (!this.model || !this.model.visible) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    const h = this.firstVisibleHit();
    if (!h) return null;
    const mesh = h.object as THREE.Mesh;
    const attr = mesh.geometry?.getAttribute('normal');
    const bary = (h as THREE.Intersection & { barycoord?: THREE.Vector3 }).barycoord;
    const n = new THREE.Vector3();
    if (attr && bary && h.face) {
      const { a, b, c } = h.face;
      n.set(0, 0, 0);
      n.addScaledVector(new THREE.Vector3(attr.getX(a), attr.getY(a), attr.getZ(a)), bary.x);
      n.addScaledVector(new THREE.Vector3(attr.getX(b), attr.getY(b), attr.getZ(b)), bary.y);
      n.addScaledVector(new THREE.Vector3(attr.getX(c), attr.getY(c), attr.getZ(c)), bary.z);
      n.applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld));
    }
    if (n.lengthSq() < 1e-12) n.copy(h.face ? h.face.normal : this.camera.position.clone().sub(h.point));
    if (n.dot(this.ray.ray.direction) > 0) n.negate();
    n.normalize();
    return { tri: h.faceIndex ?? -1, point: [h.point.x, h.point.y, h.point.z], normal: [n.x, n.y, n.z], dist: h.distance };
  }

  private brushHi: THREE.Mesh | null = null;
  private hoverPts: THREE.Points[] = [];
  /** Hover marker for Pick on model, before the click is placed. */
  showSnap(point: [number, number, number] | null) {
    if (!point) { this.snapDot.visible = false; return; }
    this.snapDot.visible = true;
    this.snapDot.position.set(point[0], point[1], point[2]);
    this.snapDot.scale.setScalar(Math.max(this.radius * 0.012, 0.35));
  }
  showCursor(hit: Hit | null, radius: number, highlight = false) {
    if (this.brushHi) { this.scene.remove(this.brushHi); this.brushHi.geometry.dispose(); this.brushHi = null; }
    // radius <= 0: nominal pick — no ring and no brush disc. Hover highlight is the face colour.
    if (!hit || radius <= 0) { this.cursor.visible = false; return; }
    const pointer = false;
    const bt = (this.model?.geometry as any)?.boundsTree;
    if (highlight && !pointer && bt) {
      const c = new THREE.Vector3(...hit.point), n = new THREE.Vector3(...hit.normal), sph = new THREE.Sphere(c, radius); const out: number[] = [];
      const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), fnrm = new THREE.Vector3(), cam = this.camera.position.clone();
      bt.shapecast({ intersectsBounds: (box: THREE.Box3) => box.intersectsSphere(sph),
        intersectsTriangle: (t: any) => { if (out.length > 9 * 60000) return true;
          if (t.a.distanceTo(c) > radius && t.b.distanceTo(c) > radius && t.c.distanceTo(c) > radius) return false;
          // facing the camera (not only parallel to the tapped face): the hole wall next to a plane is part of the seed area
          fnrm.crossVectors(e1.subVectors(t.b, t.a), e2.subVectors(t.c, t.a)); if (fnrm.dot(e1.subVectors(cam, t.a)) <= 0 && fnrm.dot(n) <= 0) return false;
          if (this.plainClips.length && !keepPoint([(t.a.x + t.b.x + t.c.x) / 3, (t.a.y + t.b.y + t.c.y) / 3, (t.a.z + t.b.z + t.c.z) / 3], this.plainClips)) return false;
          out.push(t.a.x, t.a.y, t.a.z, t.b.x, t.b.y, t.b.z, t.c.x, t.c.y, t.c.z); return false; } });
      if (out.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(out), 3));
        this.brushHi = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x00e5ff, transparent: true, opacity: 0.45, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false }));
        this.brushHi.renderOrder = 9; this.scene.add(this.brushHi); }
    }
    this.cursor.visible = true;
    this.cursor.position.set(...hit.point);
    this.cursor.scale.setScalar(pointer ? Math.max(this.radius * 0.012, 0.45) : radius);
    this.cursor.lookAt(new THREE.Vector3(...hit.point).add(new THREE.Vector3(...hit.normal)));
  }

  /** Live-Vorschau (Hover): Punkte zweier Mengen in zwei Farben (z. B. Hilfsebene blau, Wand orange). */
  showHoverSets(sets: { idx: Uint32Array; color: number }[]) {
    for (const p of this.hoverPts) { this.scene.remove(p); p.geometry.dispose(); } this.hoverPts = [];
    const pos = this.model?.geometry.getAttribute('position') as THREE.BufferAttribute | undefined; if (!pos) return;
    for (const s of sets) { const step = Math.max(1, Math.floor(s.idx.length / 40000)); const a = new Float32Array(3 * Math.ceil(s.idx.length / step)); let k = 0;
      for (let i = 0; i < s.idx.length; i += step) { const v = s.idx[i]; a[k++] = pos.getX(v); a[k++] = pos.getY(v); a[k++] = pos.getZ(v); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a.subarray(0, k), 3));
      const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: s.color, size: 3, sizeAttenuation: false, depthTest: true, transparent: true, opacity: 0.95 }));
      pts.renderOrder = 8; this.scene.add(pts); this.hoverPts.push(pts); }
  }

  clearPrims() { this.dimHits = []; this.texts = []; for (const c of [...this.prims.children]) { this.prims.remove(c); (c as any).geometry?.dispose?.(); } }

  /** World size of one screen pixel at a point. The stroke stays a couple of pixels, not a fraction of the part. */
  private worldPerPixel(at: THREE.Vector3): number {
    const dist = Math.max(1e-4, this.camera.position.distanceTo(at));
    const height = 2 * Math.tan((this.camera.fov * Math.PI) / 360) * dist;
    const px = Math.max(1, this.el.clientHeight || this.renderer.domElement.clientHeight || 800);
    return height / px;
  }
  /** Thin stroke on a curve. Width is about 1.75 pixels, and never more than a small share of the feature. */
  private curveStroke(pts: THREE.Vector3[], color: number, closed = false, featureR = Infinity, worldAt?: THREE.Vector3): THREE.Group {
    const g = new THREE.Group();
    if (pts.length < 2) return g;
    const curve = pts.length === 2 ? new THREE.LineCurve3(pts[0], pts[1]) : new THREE.CatmullRomCurve3(pts, closed, 'catmullrom', 0);
    const segs = Math.max(8, pts.length * 2);
    const at = worldAt ?? pts[0];
    const r = Math.max(1e-4, this.worldPerPixel(at) * 1.75);
    const mat = (col: number, radius: number) => new THREE.Mesh(new THREE.TubeGeometry(curve, segs, radius, 5, closed), new THREE.MeshBasicMaterial({ color: col, depthTest: false, transparent: true, opacity: 0.95 }));
    const core = mat(color, r);
    core.renderOrder = 25;
    core.raycast = () => {};
    g.add(core);
    g.userData.pxStroke = { pts: pts.map((p) => p.clone()), closed, featureR, at: at.clone(), radius: r };
    return g;
  }

  /** Keep curve strokes at a fixed pixel width while the camera zooms. The tube radius is world-sized, so it is rebuilt when the pixel scale changes. */
  refreshStrokes() {
    const visit = (o: THREE.Object3D) => {
      const s = o.userData.pxStroke as { pts: THREE.Vector3[]; closed: boolean; featureR: number; at: THREE.Vector3; radius: number } | undefined;
      if (s && o.children[0]) {
        const r = Math.max(1e-4, this.worldPerPixel(s.at) * 1.75);
        if (Math.abs(r - s.radius) / s.radius > 0.04) {
          const mesh = o.children[0] as THREE.Mesh;
          const curve = s.pts.length === 2 ? new THREE.LineCurve3(s.pts[0], s.pts[1]) : new THREE.CatmullRomCurve3(s.pts, s.closed, 'catmullrom', 0);
          const segs = Math.max(8, s.pts.length * 2);
          mesh.geometry.dispose();
          mesh.geometry = new THREE.TubeGeometry(curve, segs, r, 5, s.closed);
          s.radius = r;
        }
      }
      for (const c of o.children) if (!c.userData.pxStroke) visit(c);
    };
    for (const c of this.prims.children) visit(c);
  }

  private thinCurve(pts: THREE.Vector3[], color: number, closed = false): THREE.Line {
    const draw = closed && pts.length > 2 ? [...pts, pts[0]] : pts;
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(draw), new THREE.LineBasicMaterial({ color }));
    line.renderOrder = 4;
    line.raycast = () => {};
    return line;
  }

  /** Fitted geometry. `solid` draws an opaque surface (CAD face highlight), otherwise a wireframe.
   *  `bold` is the thick hover/preview stroke. A created curve stays a normal line. */
  addPrimitive(f: FitResult, color: number, selected: boolean, opacity?: number, solid = false, bold = false) {
    const mat = solid
      ? new THREE.MeshBasicMaterial({ color, transparent: true, opacity: opacity ?? 0.86, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
      : new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: opacity ?? (selected ? 0.95 : 0.55), depthTest: !selected });
    const c = new THREE.Vector3(...f.center), n = new THREE.Vector3(...f.normal).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    const qz = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    let obj: THREE.Object3D;
    const s = this.radius;
    switch (f.type) {
      case 'Ebene': {
        const span = (f as FitResult & { span?: number }).span;
        // A solid stand-in used to grow to 70 % of the model, so a plane looked far larger than its face
        // whenever the exact trim was missing. A known span is the face diagonal; otherwise a small marker.
        const size = solid ? (span && span > 0 ? span : Math.min(48, Math.max(8, s * 0.08))) : Math.max(s * 0.25, 5);
        obj = new THREE.Mesh(new THREE.PlaneGeometry(size, size, solid ? 1 : 6, solid ? 1 : 6), mat); obj.quaternion.copy(qz); break;
      }
      case 'Zylinder': {
        obj = new THREE.Mesh(new THREE.CylinderGeometry(f.radius!, f.radius!, f.length || f.radius!, 36, 4, true), mat); obj.quaternion.copy(q); break;
      }
      case 'Kegel': {
        const h = f.length || f.radius!, ta = Math.tan(f.halfAngle!);
        // Achse zeigt von der Spitze weg -> unten (y=-h/2) liegt näher an der Spitze
        obj = new THREE.Mesh(new THREE.CylinderGeometry(f.radius! + (h / 2) * ta, Math.max(f.radius! - (h / 2) * ta, 0), h, 36, 4, true), mat);
        obj.quaternion.copy(q); break;
      }
      case 'Kugel': obj = new THREE.Mesh(new THREE.SphereGeometry(f.radius!, 24, 16), mat); break;
      case 'Torus': obj = new THREE.Mesh(new THREE.TorusGeometry(f.radius!, f.minorRadius!, 12, 48), mat); obj.quaternion.copy(qz); break;
      case 'Kreis': {
        const arc = nominalArcLocal(f);
        const stroke = bold ? (p: THREE.Vector3[], cl: boolean) => this.curveStroke(p, color, cl, f.radius, c) : (p: THREE.Vector3[], cl: boolean) => this.thinCurve(p, color, cl);
        if (arc) { obj = stroke(arc.map((p) => new THREE.Vector3(p[0], p[1], p[2])), false); break; }
        const pts = Array.from({ length: 64 }, (_, i) => new THREE.Vector3(f.radius! * Math.cos((i * Math.PI) / 32), f.radius! * Math.sin((i * Math.PI) / 32), 0));
        obj = stroke(pts, true); obj.quaternion.copy(qz); break;
      }
      case 'Langloch': {
        const r = f.radius!, h = Math.max(0, f.length! / 2 - r), pts: THREE.Vector3[] = [];
        for (let i = 0; i < 24; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 24; pts.push(new THREE.Vector3(h + r * Math.cos(a), r * Math.sin(a), 0)); }
        for (let i = 0; i < 24; i++) { const a = Math.PI / 2 + (i * Math.PI) / 24; pts.push(new THREE.Vector3(-h + r * Math.cos(a), r * Math.sin(a), 0)); }
        obj = bold ? this.curveStroke(pts, color, true, r, c) : this.thinCurve(pts, color, true);
        const d = new THREE.Vector3(...(f.direction ?? [1, 0, 0])).normalize(), y = new THREE.Vector3().crossVectors(n, d);
        obj.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(d, y, n)); break;
      }
      case 'Linienzug': {
        const P = (f.pts ?? []).map((p) => new THREE.Vector3(p[0] - c.x, p[1] - c.y, p[2] - c.z));
        obj = bold ? this.curveStroke(P, color, false, Infinity, c) : this.thinCurve(P, color, false);
        break;
      }
      case 'Linie': {
        const L = (f.length || s * 0.1) / 2, d = new THREE.Vector3(...(f.direction ?? f.normal)).normalize();
        const ends = [d.clone().multiplyScalar(-L), d.clone().multiplyScalar(L)];
        obj = bold ? this.curveStroke(ends, color, false, Infinity, c) : this.thinCurve(ends, color, false); break;
      }
      default: obj = new THREE.Mesh(new THREE.SphereGeometry(s / 150, 12, 8), new THREE.MeshBasicMaterial({ color })); break;
    }
    obj.position.copy(c);
    obj.renderOrder = selected ? 5 : 1;
    this.prims.add(obj);
    // Achse/Normale als Pfeil
    const arrow = new THREE.ArrowHelper(n, c, Math.max(s * 0.08, 3), color, s * 0.02, s * 0.012);
    this.prims.add(arrow);
    // Mittelpunkt
    const dot = new THREE.Mesh(new THREE.SphereGeometry(s / 250, 10, 8), new THREE.MeshBasicMaterial({ color, depthTest: false }));
    dot.position.copy(c); dot.renderOrder = 6; this.prims.add(dot);
  }

  /** |dot(plane normal, view direction)| → line opacity. Face-on stays solid; a grazing view fades. */
  private planeOpacity(normal?: number[]): number {
    if (!normal) return 1;
    this.camera.updateMatrixWorld();
    const e = this.camera.matrixWorld.elements;
    const vx = -e[8], vy = -e[9], vz = -e[10], vl = Math.hypot(vx, vy, vz) || 1;
    const nl = Math.hypot(normal[0], normal[1], normal[2]) || 1;
    const facing = Math.abs((normal[0] * vx + normal[1] * vy + normal[2] * vz) / (nl * vl));
    return dimLineOpacity(facing);
  }
  /** Explicit dashes (the out-of-plane drop of a witness). */
  private dashLine(pts: THREE.Vector3[], color: number, opacity: number) {
    if (pts.length < 2 || pts[0].distanceTo(pts[1]) < 1e-6) return;
    const span = pts[0].distanceTo(pts[1]);
    const o = Math.max(0.35, Math.min(1, opacity));
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({
      color, transparent: true, opacity: o, depthTest: false, depthWrite: false,
      dashSize: Math.max(this.radius / 70, span / 16), gapSize: Math.max(this.radius / 110, span / 26),
    }));
    line.computeLineDistances(); line.renderOrder = 7; line.raycast = () => {}; this.prims.add(line);
  }
  /** Solid dimension ink. Always drawn, never a hidden-line dash. */
  private ink(pts: THREE.Vector3[], color: number, opacity: number, hit?: Omit<DimHit, 'pts'>): THREE.Line | null {
    if (pts.length < 2) return null;
    let span = 0;
    for (let i = 1; i < pts.length; i++) span += pts[i].distanceTo(pts[i - 1]);
    if (span < 1e-6) return null;
    const o = Math.max(0, Math.min(1, opacity));
    const hot = !!(hit && this.dimHot && this.dimHot.kind === hit.kind && this.dimHot.id === hit.id);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: hot ? 0xf5b400 : color, transparent: o < 0.999, opacity: o, depthTest: false, depthWrite: false }));
    line.renderOrder = 8; line.raycast = () => {}; this.prims.add(line);
    if (hit && hit.id != null) this.dimHits.push({ ...hit, pts: pts.map((p) => [p.x, p.y, p.z]) });
    return line;
  }
  private dotAt(p: number[] | THREE.Vector3, color: number, div: number, role: string, hit?: Omit<DimHit, 'pts'>) {
    const v = p instanceof THREE.Vector3 ? p : new THREE.Vector3(p[0], p[1], p[2]);
    const hot = !!(hit && this.dimHot && this.dimHot.kind === hit.kind && this.dimHot.id === hit.id);
    const s = new THREE.Mesh(new THREE.SphereGeometry(Math.max(this.radius / (hot ? div * 0.55 : div), 0.12), 12, 8), new THREE.MeshBasicMaterial({ color: hot ? 0xf5b400 : color, depthTest: false, depthWrite: false }));
    s.position.copy(v); s.renderOrder = 9; s.raycast = () => {}; s.userData.dimRole = role; this.prims.add(s);
    if (hit && hit.id != null) this.dimHits.push({ ...hit, pts: [[v.x, v.y, v.z]] });
  }
  /** Closest dimension handle under the pointer, in screen pixels. The anchor dot wins when the click is on it. */
  pickDim(clientX: number, clientY: number): DimHit | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || !this.dimHits.length) return null;
    const sx = clientX - r.left, sy = clientY - r.top;
    const proj = (p: number[]) => {
      const v = new THREE.Vector3(p[0], p[1], p[2]).project(this.camera);
      if (v.z < -1 || v.z > 1) return null;
      return { x: ((v.x + 1) / 2) * r.width, y: ((1 - v.y) / 2) * r.height };
    };
    const segDist = (px: number, py: number, a: { x: number; y: number }, b: { x: number; y: number }) => {
      const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
      const t = L2 < 1e-6 ? 0 : Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / L2));
      return Math.hypot(px - (a.x + dx * t), py - (a.y + dy * t));
    };
    let anchor: { h: DimHit; d: number } | null = null;
    let line: { h: DimHit; d: number } | null = null;
    let ext: { h: DimHit; d: number } | null = null;
    for (const h of this.dimHits) {
      if (!h.pts.length) continue;
      if (h.kind === 'anchor') {
        const s = proj(h.pts[0]); if (!s) continue;
        const d = Math.hypot(s.x - sx, s.y - sy);
        if (d <= 14 && (!anchor || d < anchor.d)) anchor = { h, d };
        continue;
      }
      let md = Infinity;
      for (let i = 1; i < h.pts.length; i++) {
        const a = proj(h.pts[i - 1]), b = proj(h.pts[i]);
        if (!a || !b) continue;
        md = Math.min(md, segDist(sx, sy, a, b));
      }
      const slot = h.kind === 'line' || h.kind === 'arc' ? 'line' : 'ext';
      if (md > 11) continue;
      if (slot === 'line') { if (!line || md < line.d) line = { h, d: md }; }
      else if (!ext || md < ext.d) ext = { h, d: md };
    }
    if (anchor && anchor.d <= 14) return anchor.h;
    if (line) return line.h;
    return ext?.h ?? null;
  }
  /** Abstand. Ohne dim: Linie p1→p2 mit gestrichelten X/Y/Z-Komponenten. Mit dim: Maßlinie in der gespeicherten Ebene,
   *  Maßhilfslinien von den Bezugspunkten (Abstand + Überstand). Der Anteil, der nur die Projektion in die Ebene ist, ist gestrichelt. */
  addDistance(p1: number[], p2: number[], color: number, selected: boolean, dim?: { d1: number[]; d2: number[]; draw1?: number[]; draw2?: number[]; w1?: number[][]; w2?: number[][]; dash1?: number[][] | null; dash2?: number[][] | null; normal?: number[]; connector?: boolean; anchor?: number[]; refs?: number[][]; pickId?: number; along?: number }) {
    const a = new THREE.Vector3(...p1), b = new THREE.Vector3(...p2);
    const tube = (u: THREE.Vector3, v: THREE.Vector3, w: number) => {
      const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(u, v), 1, w, 6), new THREE.MeshBasicMaterial({ color, depthTest: false })); m.renderOrder = 7; this.prims.add(m); };
    if (dim) {
      const op = Math.max(0.8, this.planeOpacity(dim.normal));
      const V = (p: number[]) => new THREE.Vector3(p[0], p[1], p[2]);
      const d1 = V(dim.d1), d2 = V(dim.d2);
      const D1 = dim.draw1 ? V(dim.draw1) : d1, D2 = dim.draw2 ? V(dim.draw2) : d2;
      const seg = (w?: number[][]) => {
        if (!w || w.length !== 2) return null;
        const u = V(w[0]), v = V(w[1]);
        return u.distanceTo(v) < 1e-6 ? null : [u, v];
      };
      const pick = dim.pickId;
      if (!dim.connector) {
        const w1 = seg(dim.w1), w2 = seg(dim.w2);
        if (w1) this.ink(w1, color, 1, pick == null ? undefined : { kind: 'witness', id: pick, which: 0 }); else this.ink([a, D1], color, 1, pick == null ? undefined : { kind: 'witness', id: pick, which: 0 });
        if (w2) this.ink(w2, color, 1, pick == null ? undefined : { kind: 'witness', id: pick, which: 1 }); else this.ink([b, D2], color, 1, pick == null ? undefined : { kind: 'witness', id: pick, which: 1 });
        const dash = (w?: number[][] | null) => {
          if (!w || w.length !== 2) return;
          const u = V(w[0]), v = V(w[1]);
          if (u.distanceTo(v) > 1e-6) this.dashLine([u, v], color, 1);
        };
        dash(dim.dash1); dash(dim.dash2);
      }
      this.ink([D1, D2], color, op, pick == null ? undefined : { kind: 'line', id: pick });
      const span = d1.distanceTo(d2);
      if (span > 1e-6) {
        const u = d2.clone().sub(d1).normalize();
        const sense = arrowSense(dim.along ?? 0.5, span);
        const h = DIM_ARROW, rr = h / 3;
        // Tips sit on the witness intersections (d1, d2), never on the free ends D1/D2 of an overhang.
        // +1 at d2 is "away from the span". Inward arrows sit outside the witnesses and point back in.
        for (const [at, away] of [[d1, -1], [d2, 1]] as [THREE.Vector3, number][]) {
          const pointing = u.clone().multiplyScalar(sense === 'outward' ? away : -away);
          const cone = new THREE.Mesh(new THREE.ConeGeometry(rr, h, 12), new THREE.MeshBasicMaterial({ color, transparent: op < 0.999, opacity: op, depthTest: false, depthWrite: false }));
          cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pointing);
          cone.position.copy(at).addScaledVector(pointing, -h / 2);
          cone.renderOrder = 8; cone.raycast = () => {}; this.prims.add(cone);
        }
      }
      const marks = dim.refs?.length ? dim.refs : [p1, p2];
      for (const p of marks) this.dotAt(p, color, 150, 'measure');
      if (dim.anchor) this.dotAt(dim.anchor, color, 78, 'anchor', pick == null ? undefined : { kind: 'anchor', id: pick });
    } else {
      tube(a, b, this.radius / (selected ? 260 : 400));
      const cx = new THREE.Vector3(b.x, a.y, a.z), cy = new THREE.Vector3(b.x, b.y, a.z);
      const legs: [THREE.Vector3, THREE.Vector3, number][] = [[a, cx, 0xd32f2f], [cx, cy, 0x2e9d3a], [cy, b, 0x1f5fa8]];
      for (const [u, v, c] of legs) {
        if (u.distanceTo(v) < 1e-6) continue;
        const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([u, v]),
          new THREE.LineDashedMaterial({ color: c, dashSize: this.radius / 80, gapSize: this.radius / 120, depthTest: false }));
        l.computeLineDistances(); l.renderOrder = 6; this.prims.add(l);
      }
    }
    const op = dim ? 1 : 1;
    if (!dim) for (const p of [a, b]) {
      const d = new THREE.Mesh(new THREE.SphereGeometry(this.radius / 160, 10, 8), new THREE.MeshBasicMaterial({ color, transparent: op < 0.999, opacity: op, depthTest: !!dim, depthWrite: false }));
      d.position.copy(p); d.renderOrder = 8; this.prims.add(d);
    }
  }

  /** Kurve des Kurvennetzes als dünne Röhre auf der Oberfläche. */
  addCurve(pts: number[][], color: number, selected: boolean, id?: number, hover = false, thin = false) {
    if (pts.length < 2) return;
    const v = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    const path = new THREE.CatmullRomCurve3(v, false, 'centripetal');
    const tube = new THREE.Mesh(new THREE.TubeGeometry(path, Math.min(600, Math.max(8, v.length * 2)), this.radius / (selected ? 220 : hover ? 260 : thin ? 520 : 380), 5),
      new THREE.MeshBasicMaterial({ color: selected ? 0xffd400 : hover ? 0xffffff : color, transparent: thin, opacity: thin ? 0.8 : 1 }));
    tube.renderOrder = 5; if (id != null) tube.userData.curveId = id; this.prims.add(tube);
  }
  /** Position of a circle/slot centre: zone axis (⟂ aux plane) through the nominal point, tolerance cylinder Øt,
   *  nominal point, actual centre (green inside / red outside) and the offset arrow with its value; offset and zone ×locEx. */
  addCirclePos(v: { nom: number[]; act: number[]; dir: number[]; tol: number; val: number; radius: number }, locEx = 1, label = '', zones = true, lab: { zone?: string; nom?: string } = {}) {
    const V = (p: number[]) => new THREE.Vector3(p[0], p[1], p[2]), N = V(v.nom), d = V(v.dir).normalize(), S = Math.max(v.tol, v.val, 1e-3) * locEx, H = Math.min(v.radius * 1.6, S * 4);
    const off = V(v.act).sub(N), A = N.clone().addScaledVector(off, locEx), ok = v.val <= v.tol + 1e-12;
    const add = (o: THREE.Object3D, order = 7) => { o.traverse((c: any) => { if (c.material) { c.material.depthTest = false; c.material.transparent = true; } c.renderOrder = order; c.raycast = () => {}; }); this.prims.add(o); };
    const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints([N.clone().addScaledVector(d, -H / 2), N.clone().addScaledVector(d, H / 2)]), new THREE.LineBasicMaterial({ color: 0x555555 })); add(ln);
    if (zones && v.tol > 0) { const R = (v.tol / 2) * locEx, g = new THREE.CylinderGeometry(R, R, H, 48, 1, true);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x22aa44, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
      const w = new THREE.LineSegments(new THREE.EdgesGeometry(g, 1), new THREE.LineBasicMaterial({ color: 0x22aa44, opacity: 0.8 }));
      for (const o of [m, w]) { o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); o.position.copy(N); add(o, 5); }
      if (lab.zone) this.addText(N.clone().addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)), R).addScaledVector(d, -H / 2).toArray(), lab.zone, '#1b7a32'); }
    const r = S / 25;
    const dot = (p: THREE.Vector3, color: number) => { const s = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), new THREE.MeshBasicMaterial({ color })); s.position.copy(p); add(s, 8); };
    dot(N, 0x555555); dot(A, ok ? 0x2e9e3e : 0xc62828);
    if (lab.nom) this.addText(N.clone().addScaledVector(d, H / 2).toArray(), lab.nom, '#444444');
    const len = A.distanceTo(N);
    if (len > 1e-9) { const ah = new THREE.ArrowHelper(A.clone().sub(N).normalize(), N, len, 0x1565c0, Math.min(len * 0.35, S / 4), Math.min(len * 0.2, S / 8)); add(ah, 9); }
    if (label) this.addText(N.clone().lerp(A, 0.5).addScaledVector(d, H * 0.35).toArray(), label, '#1565c0');
  }
  /** Closed contour loop (e.g. the outer boundary of 'All inside boundary'): bold tube, always visible. */
  addContour(pts: number[][], color: number) {
    if (pts.length < 3) return;
    const path = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), true, 'centripetal');
    const tube = new THREE.Mesh(new THREE.TubeGeometry(path, Math.min(1200, pts.length * 3), this.radius / 400, 6), new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.85 }));
    tube.renderOrder = 8; this.prims.add(tube);
  }
  /** Kontrollpunkt (anfassbar), immer sichtbar. */
  addCtrl(p: number[], i: number, active = false) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(this.radius / (active ? 110 : 140), 12, 10), new THREE.MeshBasicMaterial({ color: active ? 0xff3d00 : 0xffffff, depthTest: false }));
    const r = new THREE.Mesh(new THREE.SphereGeometry(this.radius / 100, 12, 10), new THREE.MeshBasicMaterial({ color: 0x111111, depthTest: false, transparent: true, opacity: 0.55 }));
    d.position.set(p[0], p[1], p[2]); r.position.copy(d.position); r.renderOrder = 8; d.renderOrder = 9; d.userData.ctrl = i; r.userData.ctrl = i; this.prims.add(r); this.prims.add(d);
  }
  /** Textmarke (z. B. Seitenzahl eines Patches) an einem Punkt. */
  addLabel(p: number[], text: string, bg = '#ffffff') {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d')!;
    x.fillStyle = bg; x.beginPath(); x.arc(32, 32, 28, 0, 7); x.fill(); x.lineWidth = 4; x.strokeStyle = '#222'; x.stroke();
    x.fillStyle = '#111'; x.font = 'bold 34px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, 32, 34);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, sizeAttenuation: false }));
    s.scale.set(0.032, 0.032, 1); s.position.set(p[0], p[1], p[2]); s.renderOrder = 10; s.raycast = () => {}; this.prims.add(s);
  }
  /** Angle. The arc is the wedge of the chosen type. Extension lines stay on that side of the vertex. */
  addAngle(f: { center: number[]; p1?: number[]; p2?: number[]; angle?: number; normal?: number[] }, color: number, selected: boolean, opt?: { supplement?: boolean; variant?: 'acute' | 'supplement' | 'explement'; flip?: boolean; along?: number; labelAlong?: number; radius?: number; plane?: number[]; leg?: number; sector?: 0 | 1 | 2 | 3; pickId?: number; featA?: Vec3; featB?: Vec3 }): { anchor: [number, number, number]; value: [number, number, number] } {
    const variant = angleVariantOf(opt);
    const scene = this.radius || 80;
    const radius = Math.max(minArcRadius(scene), opt?.radius ?? Math.max(8, scene * 0.08));
    const u: Vec3 = f.p1 ? [f.p1[0] - f.center[0], f.p1[1] - f.center[1], f.p1[2] - f.center[2]] : [1, 0, 0];
    const v: Vec3 = f.p2 ? [f.p2[0] - f.center[0], f.p2[1] - f.center[1], f.p2[2] - f.center[2]] : [0, 1, 0];
    const plane: Vec3 = (opt?.plane ?? f.normal ?? [0, 0, 1]) as Vec3;
    const vertex = f.center as Vec3;
    const pic = arcPicture(u, v, plane, variant, !!opt?.flip, opt?.sector);
    const along = opt?.along ?? 0.5;
    const labelAlong = opt?.labelAlong ?? along;
    const op = Math.max(0.8, this.planeOpacity(plane));
    const t0 = Math.min(0, along, labelAlong);
    const t1 = Math.max(1, along, labelAlong);
    const spanT = Math.max(1e-4, t1 - t0);
    const steps = Math.max(16, Math.ceil((pic.sweep * spanT * 180 / Math.PI) / 3));
    const arcPts = Array.from({ length: steps + 1 }, (_, i) => {
      const p = pointOnAnglePath(vertex, pic.ray0, pic.ray1, pic.normal, pic.sweep, radius, t0 + spanT * (i / steps));
      return new THREE.Vector3(p[0], p[1], p[2]);
    });
    const anchor = pointOnAnglePath(vertex, pic.ray0, pic.ray1, pic.normal, pic.sweep, radius, along);
    const valueAt = pointOnAnglePath(vertex, pic.ray0, pic.ray1, pic.normal, pic.sweep, radius, labelAlong);
    const sense = arrowSense(labelAlong, radius * pic.sweep);
    const coneAt = (t: number, away: number) => {
      const p = pointOnArc(vertex, pic.ray0, pic.normal, pic.sweep, radius, t);
      const radial = sub(p, vertex);
      const tang = cross(pic.normal, norm(radial) > 1e-8 ? unit(radial) : [1, 0, 0]);
      if (norm(tang) < 1e-8) return;
      const pointing = scale(unit(tang), sense === 'outward' ? away : -away);
      const h = DIM_ARROW;
      const tip = new THREE.Vector3(p[0], p[1], p[2]);
      const dir = new THREE.Vector3(pointing[0], pointing[1], pointing[2]);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(h / 3, h, 12), new THREE.MeshBasicMaterial({ color, transparent: op < 0.999, opacity: op, depthTest: false, depthWrite: false }));
      cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      cone.position.copy(tip).addScaledVector(dir, -h / 2);
      cone.renderOrder = 8; cone.raycast = () => {}; this.prims.add(cone);
    };
    coneAt(0, -1);
    coneAt(1, 1);
    const mark = (line: THREE.Line | null, role: string) => {
      if (!line) return;
      line.userData.angleRole = role;
      line.userData.angleVertex = [vertex[0], vertex[1], vertex[2]];
      line.userData.angleRadius = radius;
    };
    const pick = opt?.pickId;
    const feats = [opt?.featA, opt?.featB].filter((p): p is Vec3 => !!p);
    const legs = legLengthsOnRays(vertex, pic.ray0, pic.ray1, pic.normal, feats);
    const drawnLeg = opt?.leg && opt.leg > 0 ? opt.leg : 0;
    const lines = angleExtensionLines(vertex, pic.ray0, pic.ray1, radius, Math.max(legs[0], drawnLeg), Math.max(legs[1], drawnLeg), along, labelAlong);
    lines.forEach((seg, which) => {
      if (!seg) return;
      const [a, b] = seg;
      mark(this.ink([new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(b[0], b[1], b[2])], color, 1, pick == null ? undefined : { kind: 'leg', id: pick, which: which as 0 | 1 }), 'leg');
    });
    mark(this.ink(arcPts, color, op, pick == null ? undefined : { kind: 'arc', id: pick }), 'arc');
    this.dotAt(vertex, color, selected ? 120 : 150, 'measure');
    this.dotAt(anchor, color, 78, 'anchor', pick == null ? undefined : { kind: 'anchor', id: pick });
    return { anchor: [anchor[0], anchor[1], anchor[2]], value: [valueAt[0], valueAt[1], valueAt[2]] };
  }
  /** Coordinate system triad: X red, Y green, Z blue arrows with letters; active one larger. */
  addTriad(o: number[], R: number[][], name: string, active: boolean, preview = false) {
    const L = this.radius * (active || preview ? 0.22 : 0.15), O = new THREE.Vector3(o[0], o[1], o[2]);
    const cols = [0xd32f2f, 0x2e9d3a, 0x1f5fa8];
    R.forEach((r, k) => {
      const d = new THREE.Vector3(r[0], r[1], r[2]).normalize();
      const a = new THREE.ArrowHelper(d, O, L, cols[k], L * 0.18, L * 0.08);
      a.traverse((c: any) => { if (c.material) { c.material.depthTest = false; c.material.transparent = true; c.material.opacity = preview ? 0.8 : 1; } c.renderOrder = 9; c.raycast = () => {}; });
      this.prims.add(a);
      const tip = O.clone().addScaledVector(d, L * 1.12); this.addLabel([tip.x, tip.y, tip.z], 'XYZ'[k], ['#ffd6d6', '#d6f5d6', '#d6e4ff'][k]);
    });
    const c = document.createElement('canvas'); c.width = 256; c.height = 48; const x = c.getContext('2d')!;
    x.font = `${active ? 'bold ' : ''}28px sans-serif`; x.fillStyle = preview ? '#c25e00' : '#22303f'; x.textBaseline = 'middle'; x.fillText(name, 4, 26);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, sizeAttenuation: false }));
    sp.scale.set(0.12, 0.0225, 1); sp.center.set(-0.05, 1.2); sp.position.copy(O); sp.renderOrder = 10; sp.raycast = () => {}; this.prims.add(sp);
  }
  /** Kurve oder Kontrollpunkt unter dem Zeiger (Kontrollpunkte haben Vorrang). */
  pickCurve(clientX: number, clientY: number): { curveId?: number; ctrl?: number; point: number[] } | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), this.camera);
    (this.ray as any).firstHitOnly = false; this.prims.updateMatrixWorld();
    const objs = this.prims.children.filter((o) => o.userData.curveId != null || o.userData.ctrl != null);
    const hs = this.ray.intersectObjects(objs, false);
    const c = hs.find((h) => h.object.userData.ctrl != null);
    if (c) return { ctrl: c.object.userData.ctrl, point: c.point.toArray() };
    // Kurven: Toleranz in Bildschirmpixeln (Röhren sind dünn) – nächster Kurvenpunkt innerhalb ~10 px
    const m = this.model && this.model.visible ? this.firstVisibleHit() : undefined;
    const depth = m ? m.distance : Infinity;
    const hit = hs.find((h) => h.object.userData.curveId != null && h.distance < depth + this.radius / 200);
    if (hit) return { curveId: hit.object.userData.curveId, point: hit.point.toArray() };
    let best: { curveId: number; point: number[] } | null = null, bd = 10;
    const v = new THREE.Vector3();
    for (const o of objs) if (o.userData.curveId != null) {
      const pos = ((o as THREE.Mesh).geometry.getAttribute('position').array as Float32Array);
      for (let i = 0; i < pos.length; i += 15) {
        v.set(pos[i], pos[i + 1], pos[i + 2]); const dd = v.distanceTo(this.ray.ray.origin);
        if (dd > depth + this.radius / 100) continue;
        const s = v.clone().project(this.camera); const px = Math.hypot((s.x + 1) / 2 * r.width - (clientX - r.left), (1 - s.y) / 2 * r.height - (clientY - r.top));
        if (px < bd) { bd = px; best = { curveId: o.userData.curveId, point: v.toArray() }; }
      }
    }
    return best;
  }
  addNode(p: number[], color: number, size = 1) {
    const d = new THREE.Mesh(new THREE.SphereGeometry((this.radius / 150) * size, 10, 8), new THREE.MeshBasicMaterial({ color }));
    d.position.set(p[0], p[1], p[2]); d.renderOrder = 6; this.prims.add(d);
  }
  /** Kamera auf einen Bereich zentrieren (Blickrichtung bleibt). */
  /** Center on c with radius r; optional view direction (camera placed on the +dir side, looking along −dir). */
  focus(c: [number, number, number], r: number, look?: [number, number, number]) {
    const dir = look ? new THREE.Vector3(...look).normalize() : this.camera.position.clone().sub(this.controls.target).normalize();
    if (look && Math.abs(dir.z) > 0.999) dir.set(0, -1e-4, Math.sign(dir.z)).normalize();
    if (look) this.camera.up.set(0, 0, 1);
    const vf = (this.camera.fov * Math.PI) / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * this.camera.aspect);
    const dist = Math.max(r, this.radius / 200) / Math.sin(Math.min(vf, hf) / 2) * 1.15;
    this.controls.target.set(...c);
    this.camera.position.copy(this.controls.target).addScaledVector(dir, dist); if (look) this.camera.lookAt(this.controls.target);
    this.camera.near = dist / 100; this.camera.far = dist * 10 + this.radius * 4; this.camera.updateProjectionMatrix();
    this.controls.update(); this.camera.updateMatrixWorld();
  }
  /** World point where the pointer ray meets a plane. Null when the ray is parallel to the plane or behind the camera. */
  pointOnPlane(clientX: number, clientY: number, point: number[], normal: number[]): [number, number, number] | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return null;
    this.ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), this.camera);
    const n = new THREE.Vector3(normal[0], normal[1], normal[2]);
    const dir = this.ray.ray.direction, origin = this.ray.ray.origin;
    const den = n.dot(dir);
    if (Math.abs(den) < 1e-8) return null;
    const t = n.dot(new THREE.Vector3(point[0], point[1], point[2]).sub(origin)) / den;
    if (!isFinite(t)) return null;
    const p = origin.clone().addScaledVector(dir, t);
    return [p.x, p.y, p.z];
  }
  getCamera() { return { position: this.camera.position.toArray(), target: this.controls.target.toArray(), near: this.camera.near, far: this.camera.far, up: this.camera.up.toArray() }; }
  setCamera(c: { position: number[]; target: number[]; near: number; far: number; up?: number[] }) {
    this.camera.position.fromArray(c.position); this.controls.target.fromArray(c.target);
    if (c.up) this.camera.up.fromArray(c.up);
    this.camera.near = c.near; this.camera.far = c.far; this.camera.updateProjectionMatrix(); this.controls.update(); this.camera.updateMatrixWorld();
  }

  snapshot(): string { return this.renderer.domElement.toDataURL('image/png'); }
}

/** App colour ramp for t ∈ [−1, 1]: blue (−1) … green (0) … yellow … red (+1). */
export function devRGB(t: number): [number, number, number] {
  if (t < 0) { const a = -t; return a < 0.5 ? [0, 0.75 + 0.25 * (1 - 2 * a), 2 * a] : [0, 1.5 * (1 - a), 1]; }
  const a = t; return a < 0.5 ? [2 * a, 0.75 + 0.25 * (1 - 2 * a), 0] : [1, 1.5 * (1 - a), 0];
}
