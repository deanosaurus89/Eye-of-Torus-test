// Two viewports for N-point pre-alignment. Each canvas has its own camera.
import * as THREE from 'three';
import { TumbleControls } from '../ui/tumblecontrols';
import { nearestTriangleVertex } from '../core/vertsnap';
import type { Vec3 } from '../core/linalg';

let host: HTMLElement | null = null;
let cadR: THREE.WebGLRenderer | null = null;
let scanR: THREE.WebGLRenderer | null = null;
let cadScene: THREE.Scene | null = null;
let scanScene: THREE.Scene | null = null;
let cadCam: THREE.PerspectiveCamera | null = null;
let scanCam: THREE.PerspectiveCamera | null = null;
let cadCtl: TumbleControls | null = null;
let scanCtl: TumbleControls | null = null;
let raf = 0;
let cadGroup: THREE.Object3D | null = null;
let mainScene: THREE.Scene | null = null;
let viewerRef: { model: THREE.Object3D | null; scene: THREE.Scene; camera: THREE.PerspectiveCamera; controls: { target: THREE.Vector3 }; el: HTMLElement; radius: number } | null = null;
let tags = { cad: [] as { n: number; p: Vec3 }[], scan: [] as { n: number; p: Vec3 }[] };
let onPick: ((pane: 'cad' | 'scan', x: number, y: number) => void) | null = null;

function bg() {
  const cv = document.createElement('canvas'); cv.width = 2; cv.height = 64;
  const g = cv.getContext('2d')!, gr = g.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0, '#5d6d84'); gr.addColorStop(1, '#dfe4ea');
  g.fillStyle = gr; g.fillRect(0, 0, 2, 64);
  return new THREE.CanvasTexture(cv);
}

function copyView(from: THREE.PerspectiveCamera, target: THREE.Vector3, cam: THREE.PerspectiveCamera, ctl: TumbleControls) {
  cam.up.copy(from.up);
  cam.position.copy(from.position);
  ctl.target.copy(target);
  cam.lookAt(ctl.target);
  cam.updateProjectionMatrix();
}

function paneOf(name: 'cad' | 'scan') {
  return host?.querySelector<HTMLElement>(`[data-pane="${name}"]`) ?? null;
}

function placeTags() {
  const draw = (pane: 'cad' | 'scan', cam: THREE.PerspectiveCamera | null) => {
    const box = paneOf(pane)?.querySelector<HTMLElement>('.split-tags');
    const canvas = paneOf(pane)?.querySelector('canvas');
    if (!box || !canvas || !cam) return;
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    box.innerHTML = tags[pane].map((item) => {
      const v = new THREE.Vector3(item.p[0], item.p[1], item.p[2]).project(cam);
      if (v.z < -1 || v.z > 1) return '';
      const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
      return `<span class="split-tag" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px">${item.n}</span>`;
    }).join('');
  };
  draw('cad', cadCam);
  draw('scan', scanCam);
}

function resize() {
  const fit = (pane: 'cad' | 'scan', r: THREE.WebGLRenderer | null, cam: THREE.PerspectiveCamera | null) => {
    const el = paneOf(pane);
    if (!el || !r || !cam) return;
    const w = Math.max(2, el.clientWidth), h = Math.max(2, el.clientHeight);
    if (r.domElement.width !== w || r.domElement.height !== h) {
      r.setSize(w, h, false);
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
    }
  };
  fit('cad', cadR, cadCam);
  fit('scan', scanR, scanCam);
}

function ray(pane: 'cad' | 'scan', x: number, y: number): THREE.Intersection[] {
  const canvas = paneOf(pane)?.querySelector('canvas');
  const cam = pane === 'cad' ? cadCam : scanCam;
  const scene = pane === 'cad' ? cadScene : scanScene;
  if (!canvas || !cam || !scene) return [];
  const rect = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, -((y - rect.top) / rect.height) * 2 + 1);
  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(ndc, cam);
  return raycaster.intersectObjects(scene.children, true);
}

export function splitOpen(viewer: typeof viewerRef, group: THREE.Object3D, pick: (pane: 'cad' | 'scan', x: number, y: number) => void) {
  if (!viewer) return;
  if (host) splitClose();
  viewerRef = viewer;
  mainScene = viewer.scene;
  cadGroup = group;
  onPick = pick;
  host = document.createElement('div');
  host.id = 'align-split';
  host.innerHTML = `<div class="split-pane" data-pane="cad"><canvas></canvas><div class="split-tags"></div><div class="split-cap">CAD (Nominal)</div></div><div class="split-div"></div><div class="split-pane" data-pane="scan"><canvas></canvas><div class="split-tags"></div><div class="split-cap">Scan (Measured)</div></div>`;
  viewer.el.appendChild(host);
  const make = (pane: 'cad' | 'scan') => {
    const canvas = paneOf(pane)!.querySelector('canvas') as HTMLCanvasElement;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const scene = new THREE.Scene();
    scene.background = bg();
    const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 100000);
    cam.up.set(0, 0, 1);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.6));
    const dl = new THREE.DirectionalLight(0xffffff, 1.3); dl.position.set(1, -1, 2); cam.add(dl); scene.add(cam);
    const ctl = new TumbleControls(cam, canvas);
    ctl.target.copy(viewer.controls.target);
    copyView(viewer.camera, viewer.controls.target, cam, ctl);
    let down: { x: number; y: number } | null = null;
    canvas.addEventListener('pointerdown', (e) => { if (e.button === 0) down = { x: e.clientX, y: e.clientY }; });
    canvas.addEventListener('pointerup', (e) => {
      if (!down || e.button !== 0) { down = null; return; }
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved < 6) onPick?.(pane, e.clientX, e.clientY);
    });
    return { renderer, scene, cam, ctl };
  };
  const cad = make('cad'), scan = make('scan');
  cadR = cad.renderer; cadScene = cad.scene; cadCam = cad.cam; cadCtl = cad.ctl;
  scanR = scan.renderer; scanScene = scan.scene; scanCam = scan.cam; scanCtl = scan.ctl;
  if (viewer.model) { viewer.model.parent?.remove(viewer.model); scanScene.add(viewer.model); }
  if (group.parent) group.parent.remove(group);
  cadScene.add(group);
  const loop = () => { raf = requestAnimationFrame(loop); resize(); cadR?.render(cadScene!, cadCam!); scanR?.render(scanScene!, scanCam!); placeTags(); };
  loop();
}

export function splitClose() {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  if (viewerRef?.model && scanScene && mainScene) { scanScene.remove(viewerRef.model); mainScene.add(viewerRef.model); }
  if (cadGroup && cadScene && mainScene) { cadScene.remove(cadGroup); mainScene.add(cadGroup); }
  cadCtl?.dispose(); scanCtl?.dispose();
  cadR?.dispose(); scanR?.dispose();
  host?.remove();
  host = null; cadR = scanR = null; cadScene = scanScene = null; cadCam = scanCam = null; cadCtl = scanCtl = null;
  cadGroup = null; mainScene = null; viewerRef = null; onPick = null;
  tags = { cad: [], scan: [] };
}

export function splitOn() { return !!host; }

/** Meshes drawn in the scan viewport. One polygon model, never a stale copy. */
export function splitScanMeshes(): number {
  if (!scanScene) return 0;
  return scanScene.children.filter((c) => (c as THREE.Mesh).isMesh).length;
}

/** After the mesh is replaced, drop any previous copy and keep the new one. */
export function splitHoldScan() {
  const model = viewerRef?.model;
  if (!model || !scanScene || !mainScene) return;
  for (const c of [...scanScene.children]) {
    if ((c as THREE.Mesh).isMesh && c !== model) scanScene.remove(c);
  }
  if (model.parent !== scanScene) { model.parent?.remove(model); scanScene.add(model); }
}

export function splitTags(cad: { n: number; p: Vec3 }[], scan: { n: number; p: Vec3 }[]) { tags = { cad, scan }; }

export function splitPick(pane: 'cad' | 'scan', x: number, y: number): Vec3 | null {
  const hits = ray(pane, x, y).filter((h) => (h.object as THREE.Mesh).isMesh && h.face);
  const hit = hits[0];
  if (!hit?.face || !hit.object) return null;
  if (pane === 'scan') {
    const g = (hit.object as THREE.Mesh).geometry;
    const pos = g.getAttribute('position')?.array as ArrayLike<number> | undefined;
    const idx = g.index?.array as ArrayLike<number> | undefined;
    if (pos && idx && hit.faceIndex != null) {
      const snap = nearestTriangleVertex(pos, idx, hit.faceIndex, [hit.point.x, hit.point.y, hit.point.z]);
      if (snap) return snap.point;
    }
  }
  return [hit.point.x, hit.point.y, hit.point.z];
}
