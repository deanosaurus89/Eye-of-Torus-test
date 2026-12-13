// Weld Seam Inspection UI & 3D Viewport Overlays (Phases A, B, and C — Mockup v0.1).
// Cleanly encapsulated module wired via minimal hooks into boot.ts, render.ts, projectio.ts, and colormapui.ts.
import * as THREE from 'three';
import { add, cross, norm, scale, sub, unit, type Vec3 } from '../core/linalg';
import { esc } from '../core/html';
import {
  buildNominalBridge,
  evaluateWeldSeam,
  extractWeldSections,
  footLineFromCadFaces,
  footLineFromPolyline,
  generateSyntheticFilletJoint,
  iso5817Limits,
  nominalAZ,
  weldCorridorMask,
  weldReportCSV,
  type ArrowSide,
  type NominalLetter,
  type QualityLevel,
  type WeldCadFaceInput,
  type WeldCharacteristic,
  type WeldSeam,
  type WeldSeamSave,
  type WeldSection,
  type WeldSpec,
  type WeldStatus,
  type WeldType,
} from '../core/weld';
import { cad, cadLoadSyntheticFaces, cadPaint, cadPickHit } from '../cadui';
import { t as tt } from '../i18n';
import { MW } from './mw';

interface WeldDraftMode {
  kind: 'cad_faces' | 'mesh_polyline';
  picking: boolean;
  waitFace: 'A' | 'B' | null;
  faceA: number | null;
  faceB: number | null;
  points: Vec3[];
  spec: WeldSpec;
}

const STATUS_COLOR: Record<WeldStatus, string> = {
  pass: '#22c55e',
  near: '#f59e0b',
  fail: '#ef4444',
  gap: '#1f2937',
  not_evaluable: '#94a3b8',
  info: '#3b82f6',
};

const STATUS_HEX: Record<WeldStatus, number> = {
  pass: 0x22c55e,
  near: 0xf59e0b,
  fail: 0xef4444,
  gap: 0x1f2937,
  not_evaluable: 0x94a3b8,
  info: 0x3b82f6,
};

const CHAR_LABEL: Record<WeldCharacteristic, { short: string; label: string; unit: string }> = {
  a: { short: 'a', label: 'Throat thickness a', unit: 'mm' },
  z1: { short: 'z1', label: 'Leg length z1 (Plate A)', unit: 'mm' },
  z2: { short: 'z2', label: 'Leg length z2 (Plate B)', unit: 'mm' },
  h: { short: 'h', label: 'Convexity / reinforcement h', unit: 'mm' },
  undercut: { short: 'Undercut', label: 'Undercut depth', unit: 'mm' },
  toeAngle: { short: 'Toe angle', label: 'Toe transition angle', unit: 'deg' },
  misalignment: { short: 'Misalign.', label: 'Linear misalignment', unit: 'mm' },
};

MW.weldSeams = [] as WeldSeam[];
MW.weldSel = null as number | null;
MW.weldNextId = 1;
MW.weldMode = null as WeldDraftMode | null;
MW.weldReportOpen = false;

let weldGroup: THREE.Group | null = null;

function ensureWeldGroup(): THREE.Group | null {
  if (!MW.viewer?.scene) return null;
  if (!weldGroup) {
    weldGroup = new THREE.Group();
    weldGroup.name = 'weld-overlays';
    MW.viewer.scene.add(weldGroup);
  }
  return weldGroup;
}

function clearWeldGroup() {
  if (!weldGroup) return;
  for (const child of [...weldGroup.children]) {
    weldGroup.remove(child);
    const obj = child as { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] };
    obj.geometry?.dispose?.();
    if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose?.());
    else obj.material?.dispose?.();
  }
}

function defaultSpec(nextId: number, kind: 'cad_faces' | 'mesh_polyline' = 'cad_faces'): WeldSpec {
  const tag = String(nextId).padStart(2, '0');
  return {
    name: `WS-${tag}`,
    type: 'fillet',
    source: kind === 'cad_faces' ? { kind: 'cad_faces', faceA: -1, faceB: -1 } : { kind: 'mesh_polyline', points: [] },
    nominalLetter: 'a',
    nominalSize: 4.0,
    nominalLength: 100,
    arrowSide: 'A',
    offsetA: 8.0,
    offsetB: 8.0,
    gapThreshold: 2.0,
    sectionSpacing: 2.0,
    plateThickness: 10.0,
    qualityLevel: 'C',
  };
}

function toCadFaceInput(faceId: number): WeldCadFaceInput | null {
  const f = cad.faces.find((x) => x.id === faceId && !x.dropped);
  if (!f) return null;
  const tess = f.res ? f.res.tess : f.tess;
  if (!tess?.positions?.length) return null;
  return {
    id: f.id,
    geom: f.geom ?? null,
    positions: tess.positions,
    indices: tess.indices,
    loops: f.geom?.loops,
  };
}

function activeSeam(): WeldSeam | null {
  const seams = MW.weldSeams as WeldSeam[];
  if (MW.weldSel == null) return null;
  return seams.find((s) => s.id === MW.weldSel) ?? null;
}

function charValue(sec: WeldSection, ch: WeldCharacteristic): number {
  switch (ch) {
    case 'a': return sec.a;
    case 'z1': return sec.z1;
    case 'z2': return sec.z2;
    case 'h': return sec.h;
    case 'undercut': return sec.undercut;
    case 'toeAngle': return sec.toeAngle;
    case 'misalignment': return sec.misalignment;
  }
}

function sectionStatusFor(sec: WeldSection, ch: WeldCharacteristic): WeldStatus {
  if (!sec.present) return 'gap';
  if (!sec.evaluable) return 'not_evaluable';
  return sec.eval?.byChar[ch] ?? sec.eval?.overall ?? 'info';
}

function formatNum(v: number, digits = 2): string {
  return Number.isFinite(v) ? v.toFixed(digits) : 'n/a';
}

/** Recompute foot line, nominal bridge, cross-sections, presence/gaps, and ISO 5817 evaluation. */
MW.computeWeldSeam = function computeWeldSeam(seam: WeldSeam): boolean {
  const spec = seam.spec;
  let footLine = null;
  if (spec.source.kind === 'cad_faces') {
    const fA = toCadFaceInput(spec.source.faceA);
    const fB = toCadFaceInput(spec.source.faceB);
    if (!fA || !fB) {
      MW.toast(tt('Selected CAD faces are not loaded.'));
      return false;
    }
    try {
      footLine = footLineFromCadFaces(fA, fB, spec.type, spec.sectionSpacing);
    } catch (e: any) {
      MW.toast(tt('Foot line failed: {0}', e?.message ?? String(e)));
      return false;
    }
  } else {
    if (spec.source.points.length < 2) {
      MW.toast(tt('Pick at least two points on the mesh for the foot line.'));
      return false;
    }
    footLine = footLineFromPolyline(spec.source.points, spec.type, spec.sectionSpacing);
  }

  if (!footLine || footLine.stations.length < 2) {
    MW.toast(tt('Could not compute a foot line from the selected geometry.'));
    return false;
  }

  seam.footLine = footLine;
  seam.bridge = buildNominalBridge(footLine, spec.offsetA, spec.offsetB, spec.type);

  if (!MW.viewer?.model || !MW.state.data) {
    seam.sections = [];
    seam.presence = null;
    seam.evaluation = null;
    return true;
  }

  const scan = MW.meshArrays();
  const { sections, presence } = extractWeldSections(scan, footLine, spec);
  seam.sections = sections;
  seam.presence = presence;
  seam.evaluation = evaluateWeldSeam(spec, sections, presence);
  if (seam.activeSection >= sections.length) seam.activeSection = Math.max(0, Math.floor(sections.length / 2));
  return true;
};

/** Clear all weld seams and overlays (used by New project). */
MW.weldReset = function weldReset() {
  MW.weldSeams = [];
  MW.weldSel = null;
  MW.weldNextId = 1;
  MW.weldMode = null;
  MW.weldReportOpen = false;
  clearWeldGroup();
  document.getElementById('weld-hud')?.remove();
};

/** Serialize weld seams into .mw3d project state. */
MW.weldSeamRecords = function weldSeamRecords(): WeldSeamSave[] {
  return (MW.weldSeams as WeldSeam[]).map((s) => ({
    id: s.id,
    spec: JSON.parse(JSON.stringify(s.spec)),
    visible: s.visible,
    showFootLine: s.showFootLine,
    showNominalSurface: s.showNominalSurface,
    showSections: s.showSections,
    maskColorMap: s.maskColorMap,
    activeChar: s.activeChar,
    activeSection: s.activeSection,
  }));
};

/** Restore weld seams from a saved .mw3d project. */
MW.restoreWeldSeams = function restoreWeldSeams(list?: WeldSeamSave[], next?: number) {
  MW.weldReset();
  if (!Array.isArray(list) || !list.length) return;
  MW.weldSeams = list.map((r) => ({
    id: r.id,
    spec: r.spec,
    visible: r.visible !== false,
    showFootLine: r.showFootLine !== false,
    showNominalSurface: r.showNominalSurface !== false,
    showSections: r.showSections !== false,
    maskColorMap: !!r.maskColorMap,
    activeChar: r.activeChar ?? (r.spec.type === 'butt' ? 'h' : 'a'),
    activeSection: r.activeSection ?? 0,
    footLine: null,
    bridge: null,
    presence: null,
    sections: [],
    evaluation: null,
  }));
  MW.weldNextId = next ?? (MW.weldSeams as WeldSeam[]).reduce((m, s) => Math.max(m, s.id + 1), 1);
  // Re-extract mesh-polyline seams immediately if scan is already loaded.
  for (const s of MW.weldSeams as WeldSeam[]) {
    if (s.spec.source.kind === 'mesh_polyline' || (cad.faces.length && s.spec.source.kind === 'cad_faces')) {
      try { MW.computeWeldSeam(s); } catch { /* wait until CAD is imported */ }
    }
  }
};

/** Signature of active Scan-to-CAD color-map weld masks (W4). */
MW.weldMaskSignature = function weldMaskSignature(): string {
  const seams = (MW.weldSeams as WeldSeam[]).filter((s) => s.visible && s.maskColorMap && s.footLine);
  if (!seams.length) return '';
  return seams.map((s) => `${s.id}:${s.spec.offsetA.toFixed(1)}:${s.spec.offsetB.toFixed(1)}:${s.footLine!.totalLength.toFixed(1)}`).join(';');
};

/** Apply W4 corridor masking to Scan-to-CAD distances (sets vertices inside masked weld corridors to NaN). */
MW.applyWeldColorMask = function applyWeldColorMask(worldPositions: Float32Array, dist: Float32Array): Float32Array {
  const seams = (MW.weldSeams as WeldSeam[]).filter((s) => s.visible && s.maskColorMap && s.footLine);
  if (!seams.length) return dist;
  const out = dist.slice();
  for (const s of seams) {
    const mask = weldCorridorMask(worldPositions, s.footLine!, s.spec.offsetA, s.spec.offsetB);
    for (let i = 0; i < out.length && i < mask.length; i++) {
      if (mask[i]) out[i] = Number.NaN;
    }
  }
  return out;
};

/** Start creating a new weld seam. */
MW.weldStartNew = function weldStartNew(kind: 'cad_faces' | 'mesh_polyline' = 'cad_faces') {
  MW.state.mode = null;
  MW.state.preview = null;
  MW.alignMode = null;
  if (kind === 'cad_faces' && !cad.faces.some((f) => !f.dropped)) {
    if (MW.state.data) {
      kind = 'mesh_polyline';
      MW.toast(tt('No CAD model loaded — switched to Draw on Mesh.'));
    } else {
      MW.toast(tt('Load a CAD model + scan mesh, or click Load Weld Demo.'));
    }
  }
  const spec = defaultSpec(MW.weldNextId, kind);
  MW.weldMode = {
    kind,
    picking: true,
    waitFace: kind === 'cad_faces' ? 'A' : null,
    faceA: null,
    faceB: null,
    points: [],
    spec,
  };
  MW.weldReportOpen = false;
  MW.renderAll();
  if (MW.isPhone()) MW.togglePanel('dialog', true);
};

/** Load a realistic synthetic 90-deg T-joint CAD + welded scan mesh and create WS-01 immediately. */
MW.weldLoadDemo = async function weldLoadDemo() {
  const demo = generateSyntheticFilletJoint({
    length: 120,
    plateSpan: 32,
    throat: 4.15,
    convexity: 0.65,
    gaps: [[48, 58]],
    thinZone: { s0: 82, s1: 96, throat: 3.15 },
    undercutZone: { s0: 20, s1: 30, depth: 0.42 },
    nz: 240,
    nu: 72,
    noise: 0.02,
  });

  // Load scan mesh through the existing worker pipeline so picking & normals work identically.
  const r = await MW.busy(MW.engine.call<any>({
    op: 'loadRaw',
    name: 'T-Joint_Weld_Demo.stl',
    positions: demo.scan.positions.slice(),
    indices: demo.scan.indices.slice(),
  }));
  MW.viewer.setModel(r.positions, r.indices, r.normals);
  MW.peReset?.();
  MW.resetAlign?.();
  MW.weldReset();
  MW.state.data = { name: r.name, vertexCount: r.vertexCount, triCount: r.triCount, diag: r.bounds.diag };
  MW.state.features = [];
  MW.state.controls = [];
  MW.state.sel = [];
  MW.state.selModel = false;
  MW.state.modelVisible = true;
  MW.$('#projname').textContent = r.name;
  MW.$('#stats').textContent = `${r.vertexCount.toLocaleString('en-US')} points · ${r.triCount.toLocaleString('en-US')} triangles`;

  // Inject the two analytic CAD faces into Reference
  cadLoadSyntheticFaces('T-Joint_CAD.step', demo.cadFaces);

  // Create & evaluate WS-01 automatically
  const spec = defaultSpec(MW.weldNextId, 'cad_faces');
  spec.name = 'WS-01';
  spec.source = { kind: 'cad_faces', faceA: 0, faceB: 1 };
  spec.nominalLetter = 'a';
  spec.nominalSize = 4.0;
  spec.nominalLength = 120;
  spec.offsetA = 8.0;
  spec.offsetB = 8.0;
  spec.gapThreshold = 2.0;
  spec.sectionSpacing = 2.0;
  spec.plateThickness = 10.0;
  spec.qualityLevel = 'C';

  const seam: WeldSeam = {
    id: MW.weldNextId++,
    spec,
    visible: true,
    showFootLine: true,
    showNominalSurface: true,
    showSections: true,
    maskColorMap: false,
    activeChar: 'a',
    activeSection: 44, // right inside the thin-throat zone so the 2D section is immediately interesting
    footLine: null,
    bridge: null,
    presence: null,
    sections: [],
    evaluation: null,
  };
  MW.weldSeams.push(seam);
  MW.weldSel = seam.id;
  MW.weldMode = null;
  MW.computeWeldSeam(seam);
  const firstFail = seam.sections.findIndex((s) => s.eval?.overall === 'fail');
  if (firstFail >= 0) seam.activeSection = firstFail;

  MW.setCadTrans?.(true, 35);
  MW.viewer.setCamera({ position: [125, 115, 145], target: [8, 8, 60], near: 0.5, far: 2000, up: [0, 1, 0] });
  MW.renderAll();
  MW.toast(tt('Weld demo loaded: WS-01 (Fillet a4, ISO 5817-C, 120 mm with gap, thin throat & undercut).'));
};

/** Handle 3D viewport clicks while picking CAD faces or drawing a mesh foot-line polyline. */
MW.weldClick = function weldClick(clientX: number, clientY: number, touch = false): boolean {
  const mode = MW.weldMode as WeldDraftMode | null;
  if (!mode || !mode.picking) return false;

  if (mode.kind === 'cad_faces') {
    const hit = cadPickHit(clientX, clientY, touch);
    if (!hit) {
      MW.status(tt('Click a CAD face to assign Face A or Face B.'));
      return true;
    }
    const target = mode.waitFace ?? (mode.faceA == null ? 'A' : 'B');
    if (target === 'A') {
      mode.faceA = hit.id;
      mode.waitFace = mode.faceB == null ? 'B' : null;
      MW.status(tt('Assigned CAD Face #{0} as Face A.', hit.id + 1));
    } else {
      if (hit.id === mode.faceA) {
        MW.toast(tt('Please pick a different CAD face for Face B.'));
        return true;
      }
      mode.faceB = hit.id;
      mode.waitFace = null;
      MW.status(tt('Assigned CAD Face #{0} as Face B.', hit.id + 1));
    }
    if (mode.faceA != null && mode.faceB != null) {
      mode.spec.source = { kind: 'cad_faces', faceA: mode.faceA, faceB: mode.faceB };
      const fA = toCadFaceInput(mode.faceA);
      const fB = toCadFaceInput(mode.faceB);
      if (fA && fB) {
        try {
          const fl = footLineFromCadFaces(fA, fB, mode.spec.type, mode.spec.sectionSpacing);
          if (fl) mode.spec.nominalLength = Math.round(fl.totalLength * 10) / 10;
        } catch { /* ignore until committed */ }
      }
    }
    cad.sel.clear();
    if (mode.faceA != null) cad.sel.add(mode.faceA);
    if (mode.faceB != null) cad.sel.add(mode.faceB);
    cadPaint();
    MW.renderAll();
    return true;
  }

  // Draw on mesh
  const h = MW.viewer.pick(clientX, clientY);
  if (!h) {
    MW.status(tt('Click on the scan mesh to place a foot-line point.'));
    return true;
  }
  const p: Vec3 = [h.point[0], h.point[1], h.point[2]];
  mode.points.push(p);
  mode.spec.source = { kind: 'mesh_polyline', points: mode.points.slice() };
  if (mode.points.length >= 2) {
    let total = 0;
    for (let i = 1; i < mode.points.length; i++) total += norm(sub(mode.points[i], mode.points[i - 1]));
    mode.spec.nominalLength = Math.round(total * 10) / 10;
  }
  MW.status(tt('Foot-line point {0} added.', mode.points.length));
  MW.renderAll();
  return true;
};

function commitDraftSeam() {
  const mode = MW.weldMode as WeldDraftMode | null;
  if (!mode) return;
  if (mode.kind === 'cad_faces') {
    if (mode.faceA == null || mode.faceB == null) {
      MW.toast(tt('Pick both CAD Face A and Face B first.'));
      return;
    }
    mode.spec.source = { kind: 'cad_faces', faceA: mode.faceA, faceB: mode.faceB };
  } else {
    if (mode.points.length < 2) {
      MW.toast(tt('Pick at least two points on the mesh first.'));
      return;
    }
    mode.spec.source = { kind: 'mesh_polyline', points: mode.points.slice() };
  }
  const seam: WeldSeam = {
    id: MW.weldNextId++,
    spec: JSON.parse(JSON.stringify(mode.spec)),
    visible: true,
    showFootLine: true,
    showNominalSurface: true,
    showSections: true,
    maskColorMap: false,
    activeChar: mode.spec.type === 'butt' ? 'h' : 'a',
    activeSection: 0,
    footLine: null,
    bridge: null,
    presence: null,
    sections: [],
    evaluation: null,
  };
  if (!MW.computeWeldSeam(seam)) return;
  seam.activeSection = Math.floor(seam.sections.length / 2);
  MW.weldSeams.push(seam);
  MW.weldSel = seam.id;
  MW.weldMode = null;
  cad.sel.clear();
  cadPaint();
  MW.renderAll();
  MW.toast(tt('Created {0} ({1} sections).', seam.spec.name, seam.sections.length));
}

MW.weldSelect = function weldSelect(id: number, ch?: WeldCharacteristic) {
  const s = (MW.weldSeams as WeldSeam[]).find((x) => x.id === id);
  if (!s) return;
  MW.weldMode = null;
  MW.weldSel = id;
  if (ch) s.activeChar = ch;
  MW.state.sel = [];
  MW.state.selModel = false;
  MW.renderAll();
  if (MW.isPhone()) MW.togglePanel('dialog', true);
};

MW.weldDelete = function weldDelete(id: number) {
  const seams = MW.weldSeams as WeldSeam[];
  const idx = seams.findIndex((s) => s.id === id);
  if (idx < 0) return;
  seams.splice(idx, 1);
  if (MW.weldSel === id) MW.weldSel = seams[0]?.id ?? null;
  MW.renderAll();
};

MW.weldExportCsv = function weldExportCsv(seam?: WeldSeam | null) {
  const s = seam ?? activeSeam();
  if (!s || !s.evaluation) {
    MW.toast(tt('Evaluate a weld seam before exporting CSV.'));
    return;
  }
  const csv = weldReportCSV(s.spec.name, s.evaluation);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${s.spec.name.replace(/[^a-zA-Z0-9_-]+/g, '_')}_ISO5817.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  MW.toast(tt('Exported weld report CSV for {0}.', s.spec.name));
};

/** Tree section: Weld Seams (N) -> WS-01 Fillet a4 -> Foot line / Nominal surface / Sections / characteristics. */
MW.weldTree = function weldTree(
  node: (html: string, cls: string, onClick?: (e: MouseEvent) => void, sel?: boolean, fid?: number, eye?: HTMLElement) => HTMLElement,
) {
  const seams = MW.weldSeams as WeldSeam[];
  const anyVis = seams.some((s) => s.visible);
  const head = node(
    `<span class="tw">▾</span>⚡ ${tt('Weld Seams')} (${seams.length})`,
    'indent1 grp-weld',
    undefined,
    false,
    undefined,
    MW.eyeBtn(seams.length ? anyVis : true, () => {
      if (!seams.length) return;
      const on = !anyVis;
      seams.forEach((s) => { s.visible = on; });
      MW.renderAll();
    }),
  );
  head.oncontextmenu = (e) => {
    e.preventDefault();
    e.stopPropagation();
    MW.showMenu(e.clientX, e.clientY, [
      [`+ ${tt('New Seam (CAD Edges)')}`, () => MW.weldStartNew('cad_faces')],
      [`✎ ${tt('New Seam (Draw on Mesh)')}`, () => MW.weldStartNew('mesh_polyline')],
      [`⚡ ${tt('Load Weld Demo')}`, () => { void MW.weldLoadDemo(); }],
    ]);
  };

  for (const s of seams) {
    const overall = s.evaluation?.overall ?? 'info';
    const dotColor = STATUS_COLOR[overall];
    const desc = s.spec.type === 'fillet'
      ? `Fillet ${s.spec.nominalLetter}${s.spec.nominalSize}`
      : `Butt t${s.spec.plateThickness}`;
    const sel = MW.weldSel === s.id && !MW.weldMode;
    const row = node(
      `<span class="tw">▾</span><span class="weld-dot" style="background:${dotColor}"></span>${esc(s.spec.name)} <span class="sub">${esc(desc)}</span>`,
      'indent2' + (s.visible ? '' : ' hidden-feat'),
      () => MW.weldSelect(s.id),
      sel,
      undefined,
      MW.eyeBtn(s.visible, () => {
        s.visible = !s.visible;
        MW.renderAll();
      }),
    );
    row.oncontextmenu = (e) => {
      e.preventDefault();
      e.stopPropagation();
      MW.showMenu(e.clientX, e.clientY, [
        [`↻ ${tt('Re-extract & Evaluate')}`, () => { MW.computeWeldSeam(s); MW.renderAll(); }],
        [`⎙ ${tt('Export CSV')}`, () => MW.weldExportCsv(s)],
        [`✕ ${tt('Delete')}`, () => MW.weldDelete(s.id)],
      ]);
    };

    if (!sel && seams.length > 3) continue;

    node(
      `<span class="tw"></span>─ ${tt('Foot line')} <span class="sub">${s.footLine ? `${s.footLine.totalLength.toFixed(1)} mm` : '—'}</span>`,
      'indent3',
      () => MW.weldSelect(s.id),
      false,
      undefined,
      MW.eyeBtn(s.showFootLine, () => { s.showFootLine = !s.showFootLine; MW.renderScene(); MW.renderTree(); }),
    );
    node(
      `<span class="tw"></span>▱ ${tt('Nominal surface')}`,
      'indent3',
      () => MW.weldSelect(s.id),
      false,
      undefined,
      MW.eyeBtn(s.showNominalSurface, () => { s.showNominalSurface = !s.showNominalSurface; MW.renderScene(); MW.renderTree(); }),
    );
    node(
      `<span class="tw"></span>║ ${tt('Sections')} (${s.sections.length})`,
      'indent3',
      () => MW.weldSelect(s.id),
      false,
      undefined,
      MW.eyeBtn(s.showSections, () => { s.showSections = !s.showSections; MW.renderScene(); MW.renderTree(); }),
    );

    const chars: WeldCharacteristic[] = s.spec.type === 'fillet'
      ? ['a', 'z1', 'z2', 'h', 'undercut', 'toeAngle']
      : ['h', 'undercut', 'toeAngle', 'misalignment'];
    for (const ch of chars) {
      const rep = s.evaluation?.rows.find((r) => r.characteristic === ch);
      const st: WeldStatus = rep?.status ?? 'info';
      const active = sel && s.activeChar === ch;
      node(
        `<span class="tw"></span><span class="weld-dot sm" style="background:${STATUS_COLOR[st]}"></span>${esc(CHAR_LABEL[ch].short)}${rep ? ` <span class="sub">${esc(rep.min)}..${esc(rep.max)}</span>` : ''}`,
        'indent3',
        () => MW.weldSelect(s.id, ch),
        active,
      );
    }
    if (s.presence) {
      const lenRow = s.evaluation?.rows.find((r) => r.characteristic === 'length');
      const lst: WeldStatus = lenRow?.status ?? 'info';
      node(
        `<span class="tw"></span><span class="weld-dot sm" style="background:${STATUS_COLOR[lst]}"></span>${tt('Length')} <span class="sub">${s.presence.effectiveLength.toFixed(1)} / ${s.spec.nominalLength.toFixed(0)} mm</span>`,
        'indent3',
        () => MW.weldSelect(s.id),
        false,
      );
    }
  }
};

/** 3D Scene Overlays: foot line, translucent nominal bridge, color-coded seam ribbon, active cutting plane + profile, and bottom HUD. */
MW.renderWeldScene = function renderWeldScene() {
  clearWeldGroup();
  const grp = ensureWeldGroup();
  const seams = MW.weldSeams as WeldSeam[];
  const mode = MW.weldMode as WeldDraftMode | null;

  if (grp && mode && mode.kind === 'mesh_polyline' && mode.points.length) {
    const pts = mode.points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
    if (pts.length >= 2) {
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x38bdf8, depthTest: false }));
      l.renderOrder = 25;
      grp.add(l);
    }
    const r = Math.max(0.4, (MW.viewer?.radius ?? 50) * 0.012);
    for (const p of pts) {
      const sph = new THREE.Mesh(
        new THREE.SphereGeometry(r, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, depthTest: false }),
      );
      sph.position.copy(p);
      sph.renderOrder = 26;
      grp.add(sph);
    }
  }

  if (grp) {
    for (const seam of seams) {
      if (!seam.visible || !seam.footLine) continue;
      const isSel = seam.id === MW.weldSel;

      // 1. Foot line
      if (seam.showFootLine) {
        const fp = seam.footLine.stations.map((st) => new THREE.Vector3(st.p[0], st.p[1], st.p[2]));
        if (fp.length >= 2) {
          const g = new THREE.BufferGeometry().setFromPoints(fp);
          const line = new THREE.Line(g, new THREE.LineBasicMaterial({
            color: isSel ? 0x38bdf8 : 0x0284c7,
            depthTest: false,
            transparent: true,
            opacity: isSel ? 0.95 : 0.65,
          }));
          line.renderOrder = 18;
          grp.add(line);
        }
      }

      // 2. Translucent open nominal bridging surface
      if (seam.showNominalSurface && seam.bridge && seam.bridge.indices.length) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(seam.bridge.positions.slice(), 3));
        g.setIndex(new THREE.BufferAttribute(seam.bridge.indices.slice(), 1));
        g.computeVertexNormals();
        const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: isSel ? 0.18 : 0.1,
          side: THREE.DoubleSide,
          depthWrite: false,
        }));
        mesh.renderOrder = 12;
        grp.add(mesh);
      }

      // 3. Color-coded 3D seam strip along the weld face
      if (seam.sections.length >= 2) {
        const n = seam.sections.length;
        const ribbonPos = new Float32Array((n - 1) * 6 * 3);
        const ribbonCol = new Float32Array((n - 1) * 6 * 3);
        const { a: aNom } = nominalAZ(seam.spec);
        const halfW = Math.max(1.2, aNom * 0.65);
        const col = new THREE.Color();
        let vp = 0;
        for (let i = 0; i < n - 1; i++) {
          const s0 = seam.sections[i];
          const s1 = seam.sections[i + 1];
          const st0 = seam.footLine.stations[Math.min(i, seam.footLine.stations.length - 1)];
          const st1 = seam.footLine.stations[Math.min(i + 1, seam.footLine.stations.length - 1)];
          const status = sectionStatusFor(s0, seam.activeChar);
          col.setHex(STATUS_HEX[status]);

          const side0 = unit(cross(st0.t, st0.bisect));
          const side1 = unit(cross(st1.t, st1.bisect));
          const lift0 = status === 'gap' ? 0.3 : Math.max(0.8, (Number.isFinite(s0.a) ? s0.a : aNom) * 0.9);
          const lift1 = status === 'gap' ? 0.3 : Math.max(0.8, (Number.isFinite(s1.a) ? s1.a : aNom) * 0.9);
          const c0 = add(st0.p, scale(st0.bisect, lift0));
          const c1 = add(st1.p, scale(st1.bisect, lift1));
          const p0L = add(c0, scale(side0, -halfW));
          const p0R = add(c0, scale(side0, halfW));
          const p1L = add(c1, scale(side1, -halfW));
          const p1R = add(c1, scale(side1, halfW));

          const verts: Vec3[] = [p0L, p0R, p1R, p0L, p1R, p1L];
          for (const v of verts) {
            ribbonPos[vp] = v[0]; ribbonPos[vp + 1] = v[1]; ribbonPos[vp + 2] = v[2];
            ribbonCol[vp] = col.r; ribbonCol[vp + 1] = col.g; ribbonCol[vp + 2] = col.b;
            vp += 3;
          }
        }
        const rg = new THREE.BufferGeometry();
        rg.setAttribute('position', new THREE.BufferAttribute(ribbonPos, 3));
        rg.setAttribute('color', new THREE.BufferAttribute(ribbonCol, 3));
        const rm = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({
          vertexColors: true,
          transparent: true,
          opacity: isSel ? 0.72 : 0.45,
          side: THREE.DoubleSide,
          depthWrite: false,
        }));
        rm.renderOrder = 15;
        grp.add(rm);
      }

      // 4. Active cutting plane + 3D sliced profile curve for the selected seam
      if (isSel && seam.showSections && seam.sections.length) {
        const idx = Math.max(0, Math.min(seam.sections.length - 1, seam.activeSection));
        const sec = seam.sections[idx];
        const span = Math.max(seam.spec.offsetA, seam.spec.offsetB, 8) + 3;
        const c0 = add(sec.origin, add(scale(sec.u, -span * 0.55), scale(sec.v, -span * 0.25)));
        const c1 = add(sec.origin, add(scale(sec.u, span * 1.15), scale(sec.v, -span * 0.25)));
        const c2 = add(sec.origin, add(scale(sec.u, span * 1.15), scale(sec.v, span * 1.15)));
        const c3 = add(sec.origin, add(scale(sec.u, -span * 0.55), scale(sec.v, span * 1.15)));
        const rectPts = [c0, c1, c2, c3, c0].map((p) => new THREE.Vector3(p[0], p[1], p[2]));
        const pg = new THREE.BufferGeometry().setFromPoints(rectPts);
        const pl = new THREE.Line(pg, new THREE.LineBasicMaterial({ color: 0xfbbf24, depthTest: false }));
        pl.renderOrder = 22;
        grp.add(pl);

        if (sec.profile3d && sec.profile3d.length >= 2) {
          const pp = sec.profile3d.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
          const pGeo = new THREE.BufferGeometry().setFromPoints(pp);
          const pLine = new THREE.Line(pGeo, new THREE.LineBasicMaterial({ color: 0xfef08a, depthTest: false }));
          pLine.renderOrder = 24;
          grp.add(pLine);
        }
      }
    }
  }

  renderWeldHud();
};

function renderWeldHud() {
  const existing = document.getElementById('weld-hud');
  const seam = activeSeam();
  if (!seam || !seam.visible || !seam.footLine) {
    existing?.remove();
    return;
  }
  const host = MW.viewer?.el as HTMLElement | undefined;
  if (!host) return;
  const el = existing ?? (() => {
    const d = document.createElement('div');
    d.id = 'weld-hud';
    host.appendChild(d);
    return d;
  })();

  const ev = seam.evaluation;
  const pr = seam.presence;
  const lenText = pr
    ? `length ${pr.effectiveLength.toFixed(1)} of ${seam.spec.nominalLength.toFixed(0)} mm`
    : `foot line ${seam.footLine.totalLength.toFixed(1)} mm`;
  const gapCount = pr?.gaps.length ?? 0;
  const failCount = ev?.failCount ?? 0;
  const st = ev?.overall ?? 'info';
  el.innerHTML = `
    <span class="weld-badge ${st}">${esc(seam.spec.name)} · ${esc(CHAR_LABEL[seam.activeChar].short)}</span>
    <span class="weld-hud-meta">${esc(lenText)} · ${gapCount} gap${gapCount === 1 ? '' : 's'} · ${failCount} section${failCount === 1 ? '' : 's'} out of tol.</span>
    <span class="weld-hud-leg">
      <span><i style="background:${STATUS_COLOR.pass}"></i>In tol.</span>
      <span><i style="background:${STATUS_COLOR.near}"></i>Near</span>
      <span><i style="background:${STATUS_COLOR.fail}"></i>Out of tol.</span>
      <span><i style="background:${STATUS_COLOR.gap}"></i>Gap</span>
      <span><i style="background:${STATUS_COLOR.not_evaluable}"></i>Not eval.</span>
    </span>`;
}

function build1DStripSvg(seam: WeldSeam): string {
  const secs = seam.sections;
  if (!secs.length) return '<div class="note">No sections extracted yet.</div>';
  const W = 320, H = 26, padL = 6, padR = 6;
  const innerW = W - padL - padR;
  const total = Math.max(seam.footLine?.totalLength ?? 1, 1);
  const segW = innerW / secs.length;

  let rects = '';
  for (let i = 0; i < secs.length; i++) {
    const s = secs[i];
    const st = sectionStatusFor(s, seam.activeChar);
    const x = padL + i * segW;
    const val = charValue(s, seam.activeChar);
    const tip = `s=${s.s.toFixed(1)} mm · ${CHAR_LABEL[seam.activeChar].short}=${formatNum(val)} ${CHAR_LABEL[seam.activeChar].unit} (${st})`;
    rects += `<rect class="weld-strip-seg" data-sec="${i}" x="${x.toFixed(2)}" y="3" width="${Math.max(1.2, segW + 0.3).toFixed(2)}" height="16" fill="${STATUS_COLOR[st]}"><title>${esc(tip)}</title></rect>`;
  }

  const cur = Math.max(0, Math.min(secs.length - 1, seam.activeSection));
  const cx = padL + (cur + 0.5) * segW;
  return `
    <div class="weld-svg-wrap">
      <svg class="weld-strip-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}">
        ${rects}
        <polygon points="${(cx - 4).toFixed(1)},0 ${(cx + 4).toFixed(1)},0 ${cx.toFixed(1)},5" fill="#ffffff" stroke="#0f172a" stroke-width="0.8"/>
        <line x1="${cx.toFixed(1)}" y1="3" x2="${cx.toFixed(1)}" y2="20" stroke="#ffffff" stroke-width="1.4"/>
      </svg>
      <div class="weld-axis-row"><span>0 mm</span><span>s = ${secs[cur].s.toFixed(1)} mm (${cur + 1}/${secs.length})</span><span>${total.toFixed(1)} mm</span></div>
    </div>`;
}

function buildAlongChartSvg(seam: WeldSeam): string {
  const secs = seam.sections;
  if (!secs.length) return '';
  const ch = seam.activeChar;
  const W = 320, H = 122, padL = 34, padR = 10, padT = 10, padB = 20;
  const iw = W - padL - padR, ih = H - padT - padB;
  const total = Math.max(seam.footLine?.totalLength ?? 1, 1);

  const vals: number[] = [];
  for (const s of secs) {
    if (!s.present || !s.evaluable) continue;
    const v = charValue(s, ch);
    if (Number.isFinite(v)) vals.push(v);
  }
  const { a: aNom, z: zNom } = nominalAZ(seam.spec);
  const lim = iso5817Limits(seam.spec, aNom);

  const refLines: { y: number; color: string; dash: string; label: string }[] = [];
  if (ch === 'a') {
    refLines.push({ y: aNom, color: '#38bdf8', dash: '4,3', label: `a=${aNom.toFixed(1)}` });
    const minA = Math.max(0, aNom - lim.throatDeficitMax);
    refLines.push({ y: minA, color: '#ef4444', dash: '2,2', label: `min ${minA.toFixed(1)}` });
  } else if (ch === 'z1' || ch === 'z2') {
    refLines.push({ y: zNom, color: '#38bdf8', dash: '4,3', label: `z=${zNom.toFixed(1)}` });
  } else if (ch === 'undercut') {
    refLines.push({ y: lim.undercutMax, color: '#ef4444', dash: '3,2', label: `max ${lim.undercutMax.toFixed(2)}` });
  } else if (ch === 'toeAngle') {
    refLines.push({ y: lim.toeAngleMin, color: '#ef4444', dash: '3,2', label: `min ${lim.toeAngleMin} deg` });
  } else if (ch === 'misalignment') {
    refLines.push({ y: lim.misalignmentMax, color: '#ef4444', dash: '3,2', label: `max ${lim.misalignmentMax.toFixed(2)}` });
  } else if (ch === 'h') {
    const avgB = secs.filter((s) => s.present && s.b > 0).reduce((a, s) => a + s.b, 0) / Math.max(1, secs.filter((s) => s.present && s.b > 0).length);
    const maxH = lim.convexityMax(avgB || 6);
    refLines.push({ y: maxH, color: '#ef4444', dash: '3,2', label: `max ${maxH.toFixed(1)}` });
  }

  let yMin = Infinity, yMax = -Infinity;
  for (const v of vals) { if (v < yMin) yMin = v; if (v > yMax) yMax = v; }
  for (const r of refLines) { if (r.y < yMin) yMin = r.y; if (r.y > yMax) yMax = r.y; }
  if (!Number.isFinite(yMin)) { yMin = 0; yMax = 5; }
  if (ch !== 'toeAngle') yMin = Math.min(0, yMin);
  const ySpan = Math.max(0.5, yMax - yMin);
  yMin -= ySpan * 0.1;
  yMax += ySpan * 0.12;

  const sx = (s: number) => padL + (s / total) * iw;
  const sy = (v: number) => padT + ih - ((v - yMin) / (yMax - yMin)) * ih;

  // Build polyline segments split by gaps / non-evaluable stations
  const paths: string[] = [];
  let curPts: string[] = [];
  let dots = '';
  for (let i = 0; i < secs.length; i++) {
    const s = secs[i];
    const v = charValue(s, ch);
    if (!s.present || !s.evaluable || !Number.isFinite(v)) {
      if (curPts.length >= 2) paths.push(`<polyline fill="none" stroke="#cbd5e1" stroke-width="1.3" points="${curPts.join(' ')}"/>`);
      curPts = [];
      continue;
    }
    const px = sx(s.s), py = sy(v);
    curPts.push(`${px.toFixed(1)},${py.toFixed(1)}`);
    const st = sectionStatusFor(s, ch);
    dots += `<circle class="weld-chart-pt" data-sec="${i}" cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${i === seam.activeSection ? 3.5 : 2.1}" fill="${STATUS_COLOR[st]}" stroke="${i === seam.activeSection ? '#ffffff' : 'none'}" stroke-width="1"><title>s=${s.s.toFixed(1)} mm · ${formatNum(v)}</title></circle>`;
  }
  if (curPts.length >= 2) paths.push(`<polyline fill="none" stroke="#cbd5e1" stroke-width="1.3" points="${curPts.join(' ')}"/>`);

  const curSec = secs[Math.max(0, Math.min(secs.length - 1, seam.activeSection))];
  const curX = sx(curSec.s);

  let refsSvg = '';
  for (const r of refLines) {
    const ry = sy(r.y);
    refsSvg += `<line x1="${padL}" y1="${ry.toFixed(1)}" x2="${W - padR}" y2="${ry.toFixed(1)}" stroke="${r.color}" stroke-width="1" stroke-dasharray="${r.dash}"/>`;
    refsSvg += `<text x="${W - padR - 2}" y="${(ry - 2).toFixed(1)}" fill="${r.color}" font-size="8" text-anchor="end">${esc(r.label)}</text>`;
  }

  return `
    <svg class="weld-chart-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}">
      <rect x="${padL}" y="${padT}" width="${iw}" height="${ih}" fill="#0f172a" rx="3"/>
      <line x1="${curX.toFixed(1)}" y1="${padT}" x2="${curX.toFixed(1)}" y2="${padT + ih}" stroke="#fbbf24" stroke-width="1" stroke-dasharray="2,2"/>
      ${refsSvg}
      ${paths.join('')}
      ${dots}
      <text x="${padL - 4}" y="${padT + 7}" fill="#94a3b8" font-size="8" text-anchor="end">${yMax.toFixed(1)}</text>
      <text x="${padL - 4}" y="${padT + ih}" fill="#94a3b8" font-size="8" text-anchor="end">${yMin.toFixed(1)}</text>
      <text x="${padL}" y="${H - 4}" fill="#94a3b8" font-size="8">0</text>
      <text x="${W - padR}" y="${H - 4}" fill="#94a3b8" font-size="8" text-anchor="end">${total.toFixed(0)} mm</text>
    </svg>`;
}

function build2DSectionSvg(seam: WeldSeam, sec: WeldSection): string {
  const W = 320, H = 196, pad = 20;
  const prof = sec.profile2d;
  if (!prof || !prof.pts.length) {
    return `<div class="weld-sec-empty">${esc(sec.reason || 'No scan profile points on this section.')}</div>`;
  }

  // Compute bounding box over profile points + nominal toes + root
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const include = (p: [number, number]) => {
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) return;
    if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0];
    if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1];
  };
  for (const p of prof.pts) include(p);
  include(prof.root);
  include(prof.nomToeA);
  include(prof.nomToeB);
  include(prof.toeA);
  include(prof.toeB);

  const spanX = Math.max(4, x1 - x0);
  const spanY = Math.max(4, y1 - y0);
  const sc = Math.min((W - 2 * pad) / spanX, (H - 2 * pad) / spanY);
  const cx = (x0 + x1) * 0.5, cy = (y0 + y1) * 0.5;
  const tx = (p: [number, number]) => W * 0.5 + (p[0] - cx) * sc;
  const ty = (p: [number, number]) => H * 0.5 - (p[1] - cy) * sc;

  const lineSeg = (o: [number, number], d: [number, number], len: number, color: string) => {
    const p1: [number, number] = [o[0] - d[0] * 1.5, o[1] - d[1] * 1.5];
    const p2: [number, number] = [o[0] + d[0] * len, o[1] + d[1] * len];
    return `<line x1="${tx(p1).toFixed(1)}" y1="${ty(p1).toFixed(1)}" x2="${tx(p2).toFixed(1)}" y2="${ty(p2).toFixed(1)}" stroke="${color}" stroke-width="1.2" stroke-dasharray="4,3"/>`;
  };

  const plateLen = Math.max(seam.spec.offsetA, seam.spec.offsetB, 10) + 4;
  const plateASvg = lineSeg(prof.root, prof.plateA.d, plateLen, '#64748b');
  const plateBSvg = lineSeg(prof.root, prof.plateB.d, plateLen, '#64748b');

  // Nominal weld triangle (fillet)
  const nomPoly = seam.spec.type === 'fillet'
    ? `<polygon points="${tx(prof.root).toFixed(1)},${ty(prof.root).toFixed(1)} ${tx(prof.nomToeA).toFixed(1)},${ty(prof.nomToeA).toFixed(1)} ${tx(prof.nomToeB).toFixed(1)},${ty(prof.nomToeB).toFixed(1)}" fill="rgba(56,189,248,0.10)" stroke="#38bdf8" stroke-width="1.2" stroke-dasharray="4,3"/>`
    : `<line x1="${tx(prof.nomToeA).toFixed(1)}" y1="${ty(prof.nomToeA).toFixed(1)}" x2="${tx(prof.nomToeB).toFixed(1)}" y2="${ty(prof.nomToeB).toFixed(1)}" stroke="#38bdf8" stroke-width="1.2" stroke-dasharray="4,3"/>`;

  // Actual scan profile
  const scanPts = prof.pts.map((p) => `${tx(p).toFixed(1)},${ty(p).toFixed(1)}`).join(' ');

  // Throat thickness segment a
  const throatColor = STATUS_COLOR[sectionStatusFor(sec, 'a')];
  const throatSvg = seam.spec.type === 'fillet' && sec.present && Number.isFinite(sec.a)
    ? `<line x1="${tx(prof.throatStart).toFixed(1)}" y1="${ty(prof.throatStart).toFixed(1)}" x2="${tx(prof.throatEnd).toFixed(1)}" y2="${ty(prof.throatEnd).toFixed(1)}" stroke="${throatColor}" stroke-width="2.2"/>
       <text x="${((tx(prof.throatStart) + tx(prof.throatEnd)) * 0.5 + 4).toFixed(1)}" y="${((ty(prof.throatStart) + ty(prof.throatEnd)) * 0.5 - 3).toFixed(1)}" fill="${throatColor}" font-size="9" font-weight="600">a=${sec.a.toFixed(2)}</text>`
    : '';

  // Convexity segment h
  const convSvg = prof.convexityBase && prof.convexityPeak && sec.h > 0.05
    ? `<line x1="${tx(prof.convexityBase).toFixed(1)}" y1="${ty(prof.convexityBase).toFixed(1)}" x2="${tx(prof.convexityPeak).toFixed(1)}" y2="${ty(prof.convexityPeak).toFixed(1)}" stroke="#f59e0b" stroke-width="1.8"/>`
    : '';

  // Undercut highlight
  const ucSvg = prof.undercutPoint && prof.undercutRef && sec.undercut > 0.05
    ? `<line x1="${tx(prof.undercutRef).toFixed(1)}" y1="${ty(prof.undercutRef).toFixed(1)}" x2="${tx(prof.undercutPoint).toFixed(1)}" y2="${ty(prof.undercutPoint).toFixed(1)}" stroke="#ef4444" stroke-width="2.4"/>
       <circle cx="${tx(prof.undercutPoint).toFixed(1)}" cy="${ty(prof.undercutPoint).toFixed(1)}" r="3.5" fill="none" stroke="#ef4444" stroke-width="1.5"/>`
    : '';

  const toeSvg = sec.present
    ? `<circle cx="${tx(prof.toeA).toFixed(1)}" cy="${ty(prof.toeA).toFixed(1)}" r="2.8" fill="#fbbf24"/>
       <circle cx="${tx(prof.toeB).toFixed(1)}" cy="${ty(prof.toeB).toFixed(1)}" r="2.8" fill="#fbbf24"/>
       <line x1="${tx(prof.toeA).toFixed(1)}" y1="${ty(prof.toeA).toFixed(1)}" x2="${tx(prof.toeB).toFixed(1)}" y2="${ty(prof.toeB).toFixed(1)}" stroke="#fbbf24" stroke-width="0.9" stroke-dasharray="2,2" opacity="0.7"/>`
    : '';

  return `
    <svg class="weld-sec-svg" viewBox="0 0 ${W} ${H}" width="100%" height="${H}">
      <rect x="0" y="0" width="${W}" height="${H}" fill="#0b1220" rx="4"/>
      ${plateASvg}
      ${plateBSvg}
      ${nomPoly}
      <polyline fill="none" stroke="#e2e8f0" stroke-width="1.8" points="${scanPts}"/>
      ${toeSvg}
      ${throatSvg}
      ${convSvg}
      ${ucSvg}
      <circle cx="${tx(prof.root).toFixed(1)}" cy="${ty(prof.root).toFixed(1)}" r="3" fill="#38bdf8"/>
      <text x="8" y="14" fill="#94a3b8" font-size="9">Section #${sec.index + 1} · s = ${sec.s.toFixed(1)} mm</text>
      <text x="${W - 8}" y="14" fill="${STATUS_COLOR[sec.eval?.overall ?? 'info']}" font-size="9" font-weight="600" text-anchor="end">${esc((sec.eval?.overall ?? 'info').replace('_', ' ').toUpperCase())}</text>
      <text x="8" y="${H - 6}" fill="#64748b" font-size="8">Dashed blue: nominal · White: scan profile · Red: undercut</text>
    </svg>`;
}

function renderDraftDialog(d: HTMLElement, mode: WeldDraftMode) {
  const sp = mode.spec;
  const ready = mode.kind === 'cad_faces' ? (mode.faceA != null && mode.faceB != null) : mode.points.length >= 2;
  const hasCad = cad.faces.some((f) => !f.dropped);

  d.innerHTML = `
    <div class="weld-dlg">
      <h3>⚡ New Weld Seam</h3>
      <div class="weld-row">
        <label>Source</label>
        <div class="seg" role="radiogroup">
          <button type="button" class="${mode.kind === 'cad_faces' ? 'on' : ''}" data-wsrc="cad_faces" ${hasCad ? '' : 'title="Load a STEP/IGES CAD file first"'}>CAD faces A / B</button>
          <button type="button" class="${mode.kind === 'mesh_polyline' ? 'on' : ''}" data-wsrc="mesh_polyline">Draw on Mesh</button>
        </div>
      </div>

      ${mode.kind === 'cad_faces' ? `
        <div class="weld-pick-box">
          <div class="weld-pick-row">
            <button type="button" class="btn ${mode.waitFace === 'A' ? 'primary' : ''}" id="w-pick-a">Face A: ${mode.faceA != null ? `#${mode.faceA + 1}` : 'Pick in 3D…'}</button>
            <button type="button" class="btn ${mode.waitFace === 'B' ? 'primary' : ''}" id="w-pick-b">Face B: ${mode.faceB != null ? `#${mode.faceB + 1}` : 'Pick in 3D…'}</button>
          </div>
          <p class="note">Click two intersecting CAD faces in the 3D view to compute the foot line automatically.</p>
        </div>
      ` : `
        <div class="weld-pick-box">
          <div class="weld-pick-row">
            <span>Points picked: <b>${mode.points.length}</b></span>
            <button type="button" class="btn" id="w-pt-undo" ${mode.points.length ? '' : 'disabled'}>Undo</button>
            <button type="button" class="btn" id="w-pt-clear" ${mode.points.length ? '' : 'disabled'}>Clear</button>
          </div>
          <p class="note">Click 2 or more points along the weld root on the scan mesh.</p>
        </div>
      `}

      <div class="weld-grid">
        <label>Name <input id="w-name" value="${esc(sp.name)}"></label>
        <label>Type <select id="w-type">
          <option value="fillet" ${sp.type === 'fillet' ? 'selected' : ''}>Fillet weld</option>
          <option value="butt" ${sp.type === 'butt' ? 'selected' : ''}>Butt weld</option>
        </select></label>
        <label>Nominal (ISO 2553)
          <span class="weld-inline">
            <select id="w-letter" style="width:3.4em">
              <option value="a" ${sp.nominalLetter === 'a' ? 'selected' : ''}>a</option>
              <option value="z" ${sp.nominalLetter === 'z' ? 'selected' : ''}>z</option>
            </select>
            <input id="w-size" type="number" step="0.5" min="0.5" value="${sp.nominalSize}"> mm
          </span>
        </label>
        <label>Nominal length <input id="w-len" type="number" step="1" min="1" value="${sp.nominalLength}"> mm</label>
        <label>Offset A <input id="w-offa" type="number" step="0.5" min="2" value="${sp.offsetA}"> mm</label>
        <label>Offset B <input id="w-offb" type="number" step="0.5" min="2" value="${sp.offsetB}"> mm</label>
        <label>Gap threshold <input id="w-gap" type="number" step="0.5" min="0.5" value="${sp.gapThreshold}"> mm</label>
        <label>Section spacing <input id="w-step" type="number" step="0.5" min="0.5" value="${sp.sectionSpacing}"> mm</label>
        <label>Plate thickness t <input id="w-thick" type="number" step="0.5" min="1" value="${sp.plateThickness}"> mm</label>
        <label>Quality level <select id="w-qual">
          <option value="B" ${sp.qualityLevel === 'B' ? 'selected' : ''}>ISO 5817 - B (Stringent)</option>
          <option value="C" ${sp.qualityLevel === 'C' ? 'selected' : ''}>ISO 5817 - C (Intermediate)</option>
          <option value="D" ${sp.qualityLevel === 'D' ? 'selected' : ''}>ISO 5817 - D (Moderate)</option>
        </select></label>
      </div>

      <div class="row" style="margin-top:8px">
        <button type="button" class="btn primary" id="w-commit" ${ready ? '' : 'disabled'}>Extract &amp; Evaluate</button>
        <button type="button" class="btn" id="w-cancel">Cancel</button>
      </div>
      ${!MW.state.data ? `<div class="row" style="margin-top:8px"><button type="button" class="btn" id="w-demo">⚡ Load T-Joint Weld Demo</button></div>` : ''}
    </div>`;

  const syncFields = () => {
    const val = (id: string) => (d.querySelector<HTMLInputElement | HTMLSelectElement>(id)?.value ?? '').replace(',', '.');
    const num = (id: string, fb: number) => { const v = Number(val(id)); return Number.isFinite(v) && v > 0 ? v : fb; };
    sp.name = val('#w-name').trim() || sp.name;
    sp.type = (val('#w-type') as WeldType) || 'fillet';
    sp.nominalLetter = (val('#w-letter') as NominalLetter) || 'a';
    sp.nominalSize = num('#w-size', sp.nominalSize);
    sp.nominalLength = num('#w-len', sp.nominalLength);
    sp.offsetA = num('#w-offa', sp.offsetA);
    sp.offsetB = num('#w-offb', sp.offsetB);
    sp.gapThreshold = num('#w-gap', sp.gapThreshold);
    sp.sectionSpacing = num('#w-step', sp.sectionSpacing);
    sp.plateThickness = num('#w-thick', sp.plateThickness);
    sp.qualityLevel = (val('#w-qual') as QualityLevel) || 'C';
  };

  d.querySelectorAll<HTMLButtonElement>('[data-wsrc]').forEach((b) => {
    b.onclick = () => {
      syncFields();
      const next = b.dataset.wsrc as 'cad_faces' | 'mesh_polyline';
      mode.kind = next;
      mode.waitFace = next === 'cad_faces' ? (mode.faceA == null ? 'A' : mode.faceB == null ? 'B' : null) : null;
      MW.renderAll();
    };
  });
  d.querySelector('#w-pick-a')?.addEventListener('click', () => { syncFields(); mode.waitFace = 'A'; MW.renderDialog(); });
  d.querySelector('#w-pick-b')?.addEventListener('click', () => { syncFields(); mode.waitFace = 'B'; MW.renderDialog(); });
  d.querySelector('#w-pt-undo')?.addEventListener('click', () => { syncFields(); mode.points.pop(); MW.renderAll(); });
  d.querySelector('#w-pt-clear')?.addEventListener('click', () => { syncFields(); mode.points = []; MW.renderAll(); });
  d.querySelector('#w-commit')?.addEventListener('click', () => { syncFields(); commitDraftSeam(); });
  d.querySelector('#w-cancel')?.addEventListener('click', () => { MW.weldMode = null; cad.sel.clear(); cadPaint(); MW.renderAll(); });
  d.querySelector('#w-demo')?.addEventListener('click', () => { void MW.weldLoadDemo(); });
}

function renderSeamInspector(d: HTMLElement, seam: WeldSeam) {
  const sp = seam.spec;
  const ev = seam.evaluation;
  const pr = seam.presence;
  const secs = seam.sections;
  const curIdx = Math.max(0, Math.min(Math.max(0, secs.length - 1), seam.activeSection));
  const curSec = secs[curIdx];
  const { a: aNom, z: zNom } = nominalAZ(sp);
  const chars: WeldCharacteristic[] = sp.type === 'fillet'
    ? ['a', 'z1', 'z2', 'h', 'undercut', 'toeAngle']
    : ['h', 'undercut', 'toeAngle', 'misalignment'];

  const overall = ev?.overall ?? 'info';
  const sourceDesc = sp.source.kind === 'cad_faces'
    ? `CAD faces #${sp.source.faceA + 1} / #${sp.source.faceB + 1}`
    : `Mesh polyline (${sp.source.points.length} pts)`;

  const reportRows = ev ? ev.rows.map((r) => `
    <tr>
      <td>${esc(r.label)}</td>
      <td class="mono">${esc(r.isoRef)}</td>
      <td>${esc(r.nominal)}</td>
      <td>${esc(r.min)}</td>
      <td>${esc(r.max)}</td>
      <td>${esc(r.limit)}</td>
      <td><span class="weld-pill ${r.status}">${esc(r.resultText)}</span></td>
    </tr>`).join('') : '';

  const secReadout = curSec ? `
    <div class="weld-sec-stats">
      ${sp.type === 'fillet' ? `
        <span><b>a:</b> ${formatNum(curSec.a)} mm</span>
        <span><b>z1/z2:</b> ${formatNum(curSec.z1)} / ${formatNum(curSec.z2)} mm</span>
      ` : `
        <span><b>Misalign.:</b> ${formatNum(curSec.misalignment)} mm</span>
      `}
      <span><b>h:</b> ${formatNum(curSec.h)} mm</span>
      <span><b>Undercut:</b> ${formatNum(curSec.undercut)} mm</span>
      <span><b>Toe &alpha;:</b> ${formatNum(curSec.toeAngle, 1)}&deg;</span>
      <span><b>b:</b> ${formatNum(curSec.b)} mm</span>
    </div>` : '';

  d.innerHTML = `
    <div class="weld-dlg">
      <div class="weld-head">
        <h3>⚡ ${esc(sp.name)}</h3>
        <span class="weld-pill ${overall}">${esc(overall.replace('_', ' ').toUpperCase())}</span>
      </div>
      <div class="weld-submeta">
        ${esc(sourceDesc)} · ISO 5817-${esc(sp.qualityLevel)} · ${sp.type === 'fillet' ? `a=${aNom.toFixed(2)} / z=${zNom.toFixed(2)} mm` : `Butt t=${sp.plateThickness} mm`}
      </div>

      ${MW.dsec('weld-props', 'Weld Seam Properties', `
        <div class="weld-grid">
          <label>Name <input id="we-name" value="${esc(sp.name)}"></label>
          <label>Type <select id="we-type">
            <option value="fillet" ${sp.type === 'fillet' ? 'selected' : ''}>Fillet weld</option>
            <option value="butt" ${sp.type === 'butt' ? 'selected' : ''}>Butt weld</option>
          </select></label>
          <label>Nominal (ISO 2553)
            <span class="weld-inline">
              <select id="we-letter" style="width:3.4em">
                <option value="a" ${sp.nominalLetter === 'a' ? 'selected' : ''}>a</option>
                <option value="z" ${sp.nominalLetter === 'z' ? 'selected' : ''}>z</option>
              </select>
              <input id="we-size" type="number" step="0.5" min="0.5" value="${sp.nominalSize}"> mm
            </span>
          </label>
          <label>Nominal length <input id="we-len" type="number" step="1" min="1" value="${sp.nominalLength}"> mm</label>
          <label>Arrow side <select id="we-side">
            <option value="A" ${sp.arrowSide === 'A' ? 'selected' : ''}>Face A</option>
            <option value="B" ${sp.arrowSide === 'B' ? 'selected' : ''}>Face B</option>
            <option value="both" ${sp.arrowSide === 'both' ? 'selected' : ''}>Both</option>
          </select></label>
          <label>Quality level <select id="we-qual">
            <option value="B" ${sp.qualityLevel === 'B' ? 'selected' : ''}>B (Stringent)</option>
            <option value="C" ${sp.qualityLevel === 'C' ? 'selected' : ''}>C (Intermediate)</option>
            <option value="D" ${sp.qualityLevel === 'D' ? 'selected' : ''}>D (Moderate)</option>
          </select></label>
          <label>Offset A <input id="we-offa" type="number" step="0.5" min="2" value="${sp.offsetA}"> mm</label>
          <label>Offset B <input id="we-offb" type="number" step="0.5" min="2" value="${sp.offsetB}"> mm</label>
          <label>Gap threshold <input id="we-gap" type="number" step="0.5" min="0.5" value="${sp.gapThreshold}"> mm</label>
          <label>Section spacing <input id="we-step" type="number" step="0.5" min="0.5" value="${sp.sectionSpacing}"> mm</label>
          <label>Plate thickness t <input id="we-thick" type="number" step="0.5" min="1" value="${sp.plateThickness}"> mm</label>
        </div>
        <label class="weld-chk" title="Exclude vertices inside this weld corridor from Scan-to-CAD color maps (W4).">
          <input type="checkbox" id="we-mask" ${seam.maskColorMap ? 'checked' : ''}> Mask weld corridor in Scan-to-CAD color map (W4)
        </label>
        <div class="row" style="margin-top:6px">
          <button type="button" class="btn primary" id="we-reextract">↻ Re-extract &amp; Evaluate</button>
          <button type="button" class="btn" id="we-csv">⎙ Export CSV</button>
          <button type="button" class="btn" id="we-del">✕ Delete</button>
        </div>
      `, false)}

      ${MW.dsec('weld-along', '1D Color Strip & Along-Seam Chart', `
        <div class="weld-char-bar">
          <label>Characteristic
            <select id="we-char">
              ${chars.map((c) => `<option value="${c}" ${seam.activeChar === c ? 'selected' : ''}>${esc(CHAR_LABEL[c].label)}</option>`).join('')}
            </select>
          </label>
        </div>
        ${build1DStripSvg(seam)}
        ${buildAlongChartSvg(seam)}
        ${pr ? `<div class="weld-gap-summary">Effective length: <b>${pr.effectiveLength.toFixed(1)} mm</b> / ${sp.nominalLength.toFixed(0)} mm · Gaps: <b>${pr.gaps.length}</b>${pr.gaps.length ? ` (${pr.gaps.map((g) => `${g.s0.toFixed(0)}..${g.s1.toFixed(0)} mm`).join(', ')})` : ''}</div>` : ''}
      `, true)}

      ${MW.dsec('weld-sec2d', '2D Cross-Section Inspector', `
        ${curSec ? build2DSectionSvg(seam, curSec) : '<div class="note">No scan sections available.</div>'}
        ${secs.length ? `
          <div class="weld-sec-nav">
            <button type="button" class="btn sm" id="we-prev" ${curIdx <= 0 ? 'disabled' : ''}>&lt; Prev</button>
            <input type="range" id="we-slider" min="0" max="${Math.max(0, secs.length - 1)}" value="${curIdx}" style="flex:1">
            <button type="button" class="btn sm" id="we-next" ${curIdx >= secs.length - 1 ? 'disabled' : ''}>Next &gt;</button>
            <button type="button" class="btn sm" id="we-worst" title="Jump to the first out-of-tolerance or gap section">Worst</button>
          </div>
          ${secReadout}
        ` : ''}
      `, true)}

      ${MW.dsec('weld-report', `ISO 5817-${sp.qualityLevel} Inspection Report`, ev ? `
        <div class="weld-counts">
          <span class="weld-pill pass">${ev.passCount} Pass</span>
          <span class="weld-pill near">${ev.nearCount} Near</span>
          <span class="weld-pill fail">${ev.failCount} Fail</span>
          <span class="weld-pill gap">${ev.gapCount} Gap</span>
          ${ev.notEvaluableCount ? `<span class="weld-pill not_evaluable">${ev.notEvaluableCount} Not eval.</span>` : ''}
        </div>
        <div class="weld-table-wrap">
          <table class="weld-table">
            <thead><tr><th>Char.</th><th>ISO</th><th>Nom.</th><th>Min</th><th>Max</th><th>Limit</th><th>Result</th></tr></thead>
            <tbody>${reportRows}</tbody>
          </table>
        </div>
        <div class="weld-notes">
          ${ev.notes.map((n) => `<p>${esc(n)}</p>`).join('')}
        </div>
      ` : '<div class="note">Load a scan mesh and click Re-extract &amp; Evaluate.</div>', true)}
    </div>`;

  // Persist collapsible details state
  d.querySelectorAll<HTMLDetailsElement>('details[data-dsec]').forEach((det) => {
    det.addEventListener('toggle', () => {
      MW.dsecOpen[det.dataset.dsec!] = det.open;
      try { localStorage.setItem('mw3d-dsec', JSON.stringify(MW.dsecOpen)); } catch { /* */ }
    });
  });

  const applyPropsAndRun = () => {
    const val = (id: string) => (d.querySelector<HTMLInputElement | HTMLSelectElement>(id)?.value ?? '').replace(',', '.');
    const num = (id: string, fb: number) => { const v = Number(val(id)); return Number.isFinite(v) && v > 0 ? v : fb; };
    sp.name = val('#we-name').trim() || sp.name;
    sp.type = (val('#we-type') as WeldType) || sp.type;
    sp.nominalLetter = (val('#we-letter') as NominalLetter) || sp.nominalLetter;
    sp.nominalSize = num('#we-size', sp.nominalSize);
    sp.nominalLength = num('#we-len', sp.nominalLength);
    sp.arrowSide = (val('#we-side') as ArrowSide) || sp.arrowSide;
    sp.qualityLevel = (val('#we-qual') as QualityLevel) || sp.qualityLevel;
    sp.offsetA = num('#we-offa', sp.offsetA);
    sp.offsetB = num('#we-offb', sp.offsetB);
    sp.gapThreshold = num('#we-gap', sp.gapThreshold);
    sp.sectionSpacing = num('#we-step', sp.sectionSpacing);
    sp.plateThickness = num('#we-thick', sp.plateThickness);
    if (sp.type === 'butt' && (seam.activeChar === 'a' || seam.activeChar === 'z1' || seam.activeChar === 'z2')) {
      seam.activeChar = 'h';
    }
    MW.computeWeldSeam(seam);
    MW.renderAll();
  };

  d.querySelector('#we-reextract')?.addEventListener('click', applyPropsAndRun);
  d.querySelector('#we-csv')?.addEventListener('click', () => MW.weldExportCsv(seam));
  d.querySelector('#we-del')?.addEventListener('click', () => MW.weldDelete(seam.id));
  d.querySelector<HTMLSelectElement>('#we-char')?.addEventListener('change', (e) => {
    seam.activeChar = (e.target as HTMLSelectElement).value as WeldCharacteristic;
    MW.renderAll();
  });
  d.querySelector<HTMLInputElement>('#we-mask')?.addEventListener('change', (e) => {
    seam.maskColorMap = (e.target as HTMLInputElement).checked;
    if ((MW.colorMaps as { visible?: boolean }[] | undefined)?.some((m) => m.visible)) {
      void MW.recomputeColorMaps?.();
    }
    MW.renderScene();
  });

  const jumpTo = (idx: number) => {
    seam.activeSection = Math.max(0, Math.min(secs.length - 1, idx));
    MW.renderDialog();
    MW.renderWeldScene();
  };

  d.querySelector('#we-prev')?.addEventListener('click', () => jumpTo(seam.activeSection - 1));
  d.querySelector('#we-next')?.addEventListener('click', () => jumpTo(seam.activeSection + 1));
  d.querySelector<HTMLInputElement>('#we-slider')?.addEventListener('input', (e) => {
    jumpTo(Number((e.target as HTMLInputElement).value));
  });
  d.querySelector('#we-worst')?.addEventListener('click', () => {
    const bad = secs.findIndex((s) => sectionStatusFor(s, seam.activeChar) === 'fail')
      ?? secs.findIndex((s) => s.eval?.overall === 'fail');
    if (bad >= 0) { jumpTo(bad); return; }
    const gap = secs.findIndex((s) => !s.present);
    if (gap >= 0) { jumpTo(gap); return; }
    const near = secs.findIndex((s) => sectionStatusFor(s, seam.activeChar) === 'near');
    if (near >= 0) jumpTo(near);
    else MW.toast(tt('All evaluable sections are within tolerance.'));
  });

  // Clickable 1D strip segments & 2D chart points
  d.querySelectorAll<SVGElement>('[data-sec]').forEach((el) => {
    el.addEventListener('click', () => jumpTo(Number(el.dataset.sec)));
  });
}

/** Right-panel dialog renderer registered in MW.DIALOGS. */
MW.renderWeldDialog = function renderWeldDialog(d: HTMLElement) {
  const mode = MW.weldMode as WeldDraftMode | null;
  if (mode) {
    renderDraftDialog(d, mode);
    return;
  }
  const seam = activeSeam();
  if (seam) {
    renderSeamInspector(d, seam);
    return;
  }
  d.innerHTML = `<div class="dlg-empty">${tt('Create a weld seam from CAD edges, draw on the mesh, or load the T-Joint Weld Demo.')}</div>`;
};

/** Bind ribbon buttons under the Weld tab. */
MW.bindWeldRibbon = function bindWeldRibbon() {
  document.querySelectorAll<HTMLButtonElement>('[data-weld]').forEach((btn) => {
    btn.onclick = () => {
      const act = btn.dataset.weld;
      const seam = activeSeam();
      if (act === 'new') MW.weldStartNew(cad.faces.some((f) => !f.dropped) ? 'cad_faces' : 'mesh_polyline');
      else if (act === 'cad') MW.weldStartNew('cad_faces');
      else if (act === 'draw') MW.weldStartNew('mesh_polyline');
      else if (act === 'demo') void MW.weldLoadDemo();
      else if (act === 'sections') {
        if (!seam) { MW.toast(tt('Select or create a weld seam first.')); return; }
        seam.showSections = !seam.showSections;
        MW.renderAll();
      } else if (act === 'eval') {
        if (!seam) { MW.toast(tt('Select or create a weld seam first.')); return; }
        MW.computeWeldSeam(seam);
        MW.renderAll();
        MW.toast(tt('Evaluated {0} against ISO 5817-{1}.', seam.spec.name, seam.spec.qualityLevel));
      } else if (act === 'gaps') {
        if (!seam) { MW.toast(tt('Select or create a weld seam first.')); return; }
        const gapIdx = seam.sections.findIndex((s) => !s.present);
        if (gapIdx >= 0) {
          seam.activeSection = gapIdx;
          MW.renderAll();
          MW.toast(tt('Jumped to gap at s = {0} mm ({1} gap(s), effective length {2} mm).',
            seam.sections[gapIdx].s.toFixed(1),
            seam.presence?.gaps.length ?? 0,
            (seam.presence?.effectiveLength ?? 0).toFixed(1)));
        } else {
          MW.toast(tt('No gaps >= {0} mm detected (effective length {1} mm).',
            seam.spec.gapThreshold,
            (seam.presence?.effectiveLength ?? 0).toFixed(1)));
        }
      } else if (act === 'report') {
        if (!seam) { MW.toast(tt('Select or create a weld seam first.')); return; }
        MW.dsecOpen['weld-report'] = true;
        MW.weldSelect(seam.id);
      } else if (act === 'csv') {
        MW.weldExportCsv(seam);
      }
    };
  });
};
