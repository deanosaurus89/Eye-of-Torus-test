// Global undo / redo. A step stores the project as it was before the action.
// The mesh arrays are copied only when the action changes the mesh.
import { asNode } from '../core/featuremodel';
import { createHistory, historyClear, historyRecord, historyRedo, historyUndo, redoLabel, trimMeshCopies, undoLabel, type History } from '../core/history';
import { t as tt } from '../i18n';
import { MW } from './mw';

const EMPTY_POS = new Float32Array();
const EMPTY_IDX = new Uint32Array();

const MESH_COPIES = 8;

interface Doc {
  features: typeof MW.state.features;
  controls: typeof MW.state.controls;
  csys: typeof MW.state.csys;
  activeCs: number | null;
  nextCs: number;
  csSel: number | null;
  labelOffsets: [number, [number, number, number]][];
  hidden: number[];
  hiddenLabels: number[];
  sel: number[];
  selControl: number | null;
  curves: typeof MW.state.curves;
  nextId: number;
  nextCtrl: number;
  nextCurve: number;
  nextReport: number;
  typeCount: Record<string, number>;
  treePins: string[];
  data: { name: string; vertexCount: number; triCount: number; diag: number } | null;
  alignments: { id: number; name: string; matrix: number[]; kind: string; note: string }[];
  activeAlign: number;
  alignPose: number[];
  nextAlign: number;
  colorMaps: { id: number; name: string; visible: boolean; maxDist: number; tol: number; vmin: number; vmax: number; dist?: string }[];
  nextColorMap: number;
}

interface Snap { doc: Doc; positions: Float32Array; indices: Uint32Array }

MW.hist = createHistory<Snap>(100);
MW.histLock = false;

function liveMesh(): { positions: Float32Array; indices: Uint32Array } | null {
  if (!MW.viewer?.model) return null;
  return MW.localMesh();
}

function captureDoc(): Doc {
  return structuredClone({
    features: MW.state.features,
    controls: MW.state.controls,
    csys: MW.state.csys,
    activeCs: MW.state.activeCs,
    nextCs: MW.state.nextCs,
    csSel: MW.state.csSel,
    labelOffsets: [...MW.state.labelOffsets.entries()] as Doc['labelOffsets'],
    hidden: [...MW.state.hidden],
    hiddenLabels: [...MW.state.hiddenLabels],
    sel: [...MW.state.sel],
    selControl: MW.state.selControl,
    curves: MW.state.curves,
    nextId: MW.state.nextId,
    nextCtrl: MW.state.nextCtrl,
    nextCurve: MW.state.nextCurve,
    nextReport: MW.state.nextReport,
    typeCount: MW.state.typeCount,
    treePins: [...MW.treePins],
    data: MW.state.data ? { ...MW.state.data } : null,
    alignments: MW.alignments ?? [],
    activeAlign: MW.activeAlign ?? 0,
    alignPose: MW.alignPose ?? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    nextAlign: MW.nextAlign ?? 1,
    colorMaps: MW.colorMapRecords?.(false) ?? [],
    nextColorMap: MW.nextColorMap ?? 1,
  });
}

function capture(copyMesh: boolean): Snap {
  const live = liveMesh();
  const positions = live ? (copyMesh ? live.positions.slice() : live.positions) : EMPTY_POS;
  const indices = live ? (copyMesh ? live.indices.slice() : live.indices) : EMPTY_IDX;
  return { doc: captureDoc(), positions, indices };
}

MW.syncHistButtons = function syncHistButtons() {
  const u = undoLabel(MW.hist), r = redoLabel(MW.hist);
  const undoTitle = u ? tt('Undo: {0}', u) : tt('Undo (Ctrl+Z)');
  const redoTitle = r ? tt('Redo: {0}', r) : tt('Redo (Ctrl+Y)');
  for (const id of ['#q-undo', '#q-undo-p']) {
    const b = document.querySelector<HTMLButtonElement>(id);
    if (!b) continue;
    b.disabled = !u;
    b.title = undoTitle;
  }
  for (const id of ['#q-redo', '#q-redo-p']) {
    const b = document.querySelector<HTMLButtonElement>(id);
    if (!b) continue;
    b.disabled = !r;
    b.title = redoTitle;
  }
};

MW.canUndo = function canUndo() { return !!undoLabel(MW.hist); };
MW.canRedo = function canRedo() { return !!redoLabel(MW.hist); };

MW.checkpoint = function checkpoint(label: string, copyMesh = false) {
  if (MW.histLock) return;
  historyRecord(MW.hist as History<Snap>, label, capture(copyMesh));
  const live = liveMesh();
  trimMeshCopies(MW.hist as History<Snap>, (s) => s.positions, live?.positions ?? null, MESH_COPIES);
  MW.syncHistButtons();
};

MW.historyClear = function clearHist() {
  historyClear(MW.hist as History<Snap>);
  MW.syncHistButtons();
};

async function applySnap(snap: Snap) {
  MW.histLock = true;
  try {
    const d = snap.doc;
    MW.activeAlign = d.activeAlign ?? 0;
    MW.alignPose = d.alignPose ?? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const live = liveMesh();
    if (live && (snap.positions !== live.positions || snap.indices !== live.indices) && snap.positions.length) {
      const name = snap.doc.data?.name ?? 'mesh';
      const r = await MW.engine.call<any>({ op: 'loadRaw', name, positions: snap.positions.slice(), indices: snap.indices.slice() });
      MW.viewer.setModel(r.positions, r.indices, r.normals, true);
    }
    // A snapshot is a structured clone. Feature accessors (measured, indices, …) are
    // non-enumerable, so the clone keeps the data in `ist` but drops the getters.
    // Reattach them or one undo shows every earlier feature as empty.
    MW.state.features = d.features.map((f) => asNode(f));
    MW.state.controls = d.controls;
    MW.state.csys = d.csys;
    MW.state.activeCs = d.activeCs;
    MW.state.nextCs = d.nextCs;
    MW.state.csSel = d.csSel;
    MW.state.csEdit = null;
    MW.state.labelOffsets = new Map(d.labelOffsets);
    MW.state.hidden = new Set(d.hidden);
    MW.state.hiddenLabels = new Set(d.hiddenLabels);
    MW.state.sel = d.sel;
    MW.state.selControl = d.selControl;
    MW.state.curves = d.curves;
    MW.state.nextId = d.nextId;
    MW.state.nextCtrl = d.nextCtrl;
    MW.state.nextCurve = d.nextCurve;
    MW.state.nextReport = d.nextReport;
    MW.state.typeCount = d.typeCount;
    MW.treePins = new Set(d.treePins);
    MW.alignments = d.alignments ?? [];
    MW.activeAlign = d.activeAlign ?? 0;
    MW.alignPose = d.alignPose ?? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    MW.nextAlign = d.nextAlign ?? 1;
    MW.restoreColorMaps?.(d.colorMaps, d.nextColorMap);
    MW.state.data = d.data ? { ...d.data } : null;
    if (MW.state.data && MW.viewer.model) {
      const m = MW.localMesh();
      MW.state.data.vertexCount = m.positions.length / 3;
      MW.state.data.triCount = m.indices.length / 3;
      MW.$('#stats').textContent = `${MW.state.data.vertexCount.toLocaleString('en-US')} points · ${MW.state.data.triCount.toLocaleString('en-US')} triangles`;
    }
    MW.ptsCache.clear();
    MW.applyAlignMatrix?.();
    void MW.engine.call({ op: 'poseMesh', matrix: (MW.alignPose as number[]).slice() }).catch(() => { /* no scan in the worker */ });
    MW.renderAll();
    MW.renderCsIndicator();
  } finally {
    MW.histLock = false;
    MW.syncHistButtons();
  }
}

MW.historyUndo = async function doUndo() {
  if (MW.histLock || !undoLabel(MW.hist as History<Snap>)) return;
  const item = historyUndo(MW.hist as History<Snap>, capture(false));
  if (!item) return;
  await applySnap(item.state);
  MW.status(tt('Undo: {0}', item.label));
};

MW.historyRedo = async function doRedo() {
  if (MW.histLock || !redoLabel(MW.hist as History<Snap>)) return;
  const item = historyRedo(MW.hist as History<Snap>, capture(false));
  if (!item) return;
  await applySnap(item.state);
  MW.status(tt('Redo: {0}', item.label));
};

void (MW.hist satisfies History<Snap>);
