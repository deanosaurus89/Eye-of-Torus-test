// UI module: projectio
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.


import { safeName } from '../core/html';

// MessWerk 3D – Benutzeroberfläche (Ribbon oben, Baumansicht links, 3D-Szene Mitte,
// Dialogbereich rechts, Prüfmerkmal-Liste unten; auf Telefonen als Overlays).


import { normReex } from '../core/reextract';


import { migrateFeatures, nodeToJSON, FEATURE_MODEL } from '../core/featuremodel';


import { t as tt } from '../i18n';


import { angleVariantOf } from '../core/anglevar';


import { keepFirstDistanceControls, keepFirstAngleControls,
} from '../core/features';


import { idbGet, idbSet, packIndices, readProject, unpackIndex, writeProject } from '../project';


import { invertRigid, transformPoint } from '../core/align';
import { MW } from './mw';


MW.projectJSON = function projectJSON(opts?: { colorDist?: boolean }) {
  const withColorDist = opts?.colorDist !== false;
  const feats = MW.state.features.map((f) => nodeToJSON(f)); // node + ist (runtime point sets go to the index blob)
  return {
    savedAt: new Date().toISOString(), app: 'Eye of Torus', featureModel: FEATURE_MODEL,
    mesh: { name: MW.state.data!.name, vertexCount: MW.state.data!.vertexCount, triCount: MW.state.data!.triCount },
    state: {
      features: feats, controls: MW.state.controls, typeCount: MW.state.typeCount, nextId: MW.state.nextId, nextCtrl: MW.state.nextCtrl, nextReport: MW.state.nextReport,
      reports: MW.state.reports, hidden: [...MW.state.hidden], modelVisible: MW.state.modelVisible, labelOffsets: [...MW.state.labelOffsets.entries()],
      showLabels: MW.state.showLabels, showPrims: MW.state.showPrims, colorPts: MW.state.colorPts, opts: MW.state.opts, camera: MW.viewer.getCamera(),
      dimViews: MW.state.dimViews, nextDimView: MW.state.nextDimView,
      curves: MW.state.curves, nextCurve: MW.state.nextCurve, showLayout: MW.state.showLayout,
      csys: MW.state.csys, activeCs: MW.state.activeCs, nextCs: MW.state.nextCs, showCs: MW.state.showCs,
      alignments: MW.alignments ?? [], activeAlign: MW.activeAlign ?? 0, alignPose: MW.alignPose, nextAlign: MW.nextAlign ?? 1,
      meshLocal: true,
      colorMaps: MW.colorMapRecords?.(withColorDist) ?? [], nextColorMap: MW.nextColorMap ?? 1,
      weldSeams: MW.weldSeamRecords?.() ?? [], nextWeld: MW.weldNextId ?? 1,
    },
  };
}

MW.featureIndexBlob = function featureIndexBlob() {
  const o: Record<string, Uint32Array | undefined> = {};
  for (const f of MW.state.features) { o['f' + f.id] = f.indices; o['a' + f.id] = f.auxIndices; o['s' + f.id] = f.src; o['z' + f.id] = f.frozenIdx; o['d' + f.id] = f.dev ? new Uint32Array(f.dev.buffer.slice(f.dev.byteOffset, f.dev.byteOffset + f.dev.byteLength)) : undefined; }
  return packIndices(o);
}

MW.localMesh = function localMesh() {
  const g = MW.viewer.model!.geometry;
  return { positions: g.getAttribute('position').array as Float32Array, indices: (g.index?.array ?? new Uint32Array(0)) as Uint32Array };
}

/** World positions. A rigid alignment is the model matrix, so the buffer stays in import coordinates. */
MW.meshArrays = function meshArrays() {
  const g = MW.viewer.model!.geometry;
  const local = g.getAttribute('position').array as Float32Array;
  const indices = (g.index?.array ?? new Uint32Array(0)) as Uint32Array;
  const pose = MW.alignPose as number[] | undefined;
  const moved = pose && pose.length === 16 && (Math.abs(pose[0] - 1) > 1e-12 || Math.abs(pose[5] - 1) > 1e-12 || Math.abs(pose[10] - 1) > 1e-12 || Math.abs(pose[12]) > 1e-12 || Math.abs(pose[13]) > 1e-12 || Math.abs(pose[14]) > 1e-12);
  if (!moved) return { positions: local, indices };
  if (MW.worldCache && MW.worldCachePose === pose) return { positions: MW.worldCache as Float32Array, indices };
  const out = new Float32Array(local.length);
  const m = pose!;
  for (let i = 0; i < local.length; i += 3) {
    const x = local[i], y = local[i + 1], z = local[i + 2];
    out[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
    out[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
    out[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
  }
  MW.worldCache = out;
  MW.worldCachePose = pose;
  return { positions: out, indices };
}

MW.saveProject = async function saveProject() {
  if (!MW.state.data) { MW.toast('No project to save.'); return; }
  const bin = writeProject(MW.projectJSON(), MW.localMesh(), MW.featureIndexBlob());
  const name = MW.state.data.name.replace(/\.[^.]+$/, '') + '.mw3d';
  const file = new File([bin as BlobPart], name, { type: 'application/octet-stream' });
  const nav = navigator as any;
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) && nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: name }); MW.markClean(); MW.toast(`✔ ${name} shared`); return; } catch (e: any) { if (e?.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  MW.markClean(); MW.toast(`✔ Project saved: ${name} (${(bin.length / 1048576).toFixed(1)} MB)`);
}

/** Existing projects may have several distance or angle controls ticked. Keep the first and show it. */
MW.migrateDistanceControls = function migrateDistanceControls() {
  const migrated = keepFirstDistanceControls(MW.state.controls);
  MW.state.controls = migrated.controls;
  const angles = keepFirstAngleControls(MW.state.controls);
  MW.state.controls = angles.controls;
  for (const f of MW.state.features) {
    if (f.type === 'Abstand') {
      const comp = migrated.byFeature.get(f.id);
      if (comp && (f.dim?.comp ?? '3D') !== comp) MW.showDistanceComp(f, comp);
    } else if (f.type === 'Winkel') {
      const spec = angles.byFeature.get(f.id);
      if (spec && (angleVariantOf(f.ang) !== spec.variant || !!f.ang?.flip !== spec.flip)) MW.showAngleVariant(f, spec.variant, spec.flip);
    }
  }
};

MW.applyProject = async function applyProject(json: any, mesh: { positions: Float32Array; indices: Uint32Array }, idx: { offsets: any; data: Uint32Array }) {
  MW.restoring = true;
  try {
    const meshName = safeName(json.mesh?.name, 'mesh');
    const st0 = json.state ?? {};
    const storedPose = Array.isArray(st0.alignPose) && st0.alignPose.length === 16 ? st0.alignPose as number[] : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const poseMoved = Math.abs(storedPose[0] - 1) > 1e-12 || Math.abs(storedPose[5] - 1) > 1e-12 || Math.abs(storedPose[10] - 1) > 1e-12 || Math.abs(storedPose[12]) > 1e-12 || Math.abs(storedPose[13]) > 1e-12 || Math.abs(storedPose[14]) > 1e-12;
    let positions = mesh.positions;
    if (!st0.meshLocal && poseMoved) {
      const inv = invertRigid(storedPose);
      const local = new Float32Array(positions.length);
      for (let i = 0; i < positions.length; i += 3) {
        const p = transformPoint(inv, [positions[i], positions[i + 1], positions[i + 2]]);
        local[i] = p[0]; local[i + 1] = p[1]; local[i + 2] = p[2];
      }
      positions = local;
    }
    const r = await MW.busy(MW.engine.call<any>({ op: 'loadRaw', name: meshName, positions: positions.slice(), indices: mesh.indices.slice() }));
    MW.viewer.setModel(r.positions, r.indices, r.normals); MW.peReset();
    const st = json.state;
    MW.state.data = { name: safeName(r.name, meshName), vertexCount: r.vertexCount, triCount: r.triCount, diag: r.bounds.diag };
    // feature model 1 (≤ 0.27: flat features) is migrated to feature node + Ist; format 2 passes through
    MW.state.features = migrateFeatures(st.features, json.featureModel).map((f: any) => { if (f.reex) f.reex = normReex(f.reex);
      f.name = safeName(f.name, 'Feature');
      if (f.datum) f.datum = safeName(f.datum).slice(0, 8);
      if (f.cons) {
        if (f.cons.error != null) f.cons.error = safeName(String(f.cons.error));
        if (typeof f.cons.key === 'string') f.cons.key = safeName(f.cons.key);
      }
      if (f.derived) {
        if (f.derived.error != null) f.derived.error = safeName(String(f.derived.error));
        if (typeof f.derived.key === 'string') f.derived.key = safeName(f.derived.key);
      }
      if (f.aux?.source != null) f.aux.source = safeName(String(f.aux.source));
      f.indices = unpackIndex(idx, 'f' + f.id) ?? new Uint32Array(0); f.auxIndices = unpackIndex(idx, 'a' + f.id); f.src = unpackIndex(idx, 's' + f.id); f.frozenIdx = unpackIndex(idx, 'z' + f.id);
      f.dev = ((d) => (d ? new Float32Array(d.slice().buffer) : undefined))(unpackIndex(idx, 'd' + f.id)); return f; });
    MW.state.controls = st.controls; MW.migrateDistanceControls(); MW.state.typeCount = st.typeCount; MW.state.nextId = st.nextId; MW.state.nextCtrl = st.nextCtrl; MW.state.nextReport = st.nextReport;
    MW.state.reports = (st.reports ?? []).map((rep: any) => ({ ...rep, name: safeName(rep.name, 'Report'), created: safeName(rep.created ?? ''), source: safeName(rep.source ?? '') })); MW.state.hidden = new Set(st.hidden ?? []); MW.state.modelVisible = st.modelVisible ?? true;
    MW.state.labelOffsets = new Map(st.labelOffsets ?? []); MW.state.showLabels = st.showLabels ?? true; MW.state.showPrims = st.showPrims ?? true; MW.state.colorPts = st.colorPts ?? true;
    if (st.opts) { Object.assign(MW.state.opts, st.opts); MW.state.opts.ex.outlierOn = false; MW.state.opts.fill.on = true; MW.state.opts.radius = 0; } (MW.state.opts.ex as any).raw30 = 1; MW.syncGenTolUI(); // ≤ 0.29 projects: outlier filter on by default → off (raw fit at creation)
    MW.state.csys = (st.csys ?? []).map((c: any) => {
      const origin = c.origin && typeof c.origin === 'object' ? { ...c.origin } : c.origin;
      if (origin) for (const a of ['X', 'Y', 'Z']) if (origin[a]?.auto != null) origin[a] = { ...origin[a], auto: safeName(String(origin[a].auto)) };
      return { ...c, name: safeName(c.name, 'CS'), origin };
    }); MW.state.activeCs = st.activeCs ?? null; MW.state.nextCs = st.nextCs ?? MW.state.csys.length + 1; MW.state.showCs = st.showCs ?? true; MW.state.csSel = null; MW.state.csEdit = null;
    MW.curvesReset(); MW.state.curves = (st.curves ?? []).map((c: any) => ({ ...c, name: safeName(c.name, 'Curve') })); MW.state.nextCurve = st.nextCurve ?? MW.state.curves.length + 1; MW.state.showLayout = !!st.showLayout;
    MW.state.dimViews = (st.dimViews ?? []).map((v: any) => ({ ...v, name: safeName(v.name, 'View') })); MW.state.nextDimView = st.nextDimView ?? MW.state.dimViews.reduce((m: number, v: { id: number }) => Math.max(m, v.id + 1), 1);
    if (MW.state.curves.length) MW.updateLayout();
    MW.alignments = Array.isArray(st.alignments) ? st.alignments : [];
    MW.activeAlign = st.activeAlign ?? 0;
    MW.alignPose = Array.isArray(st.alignPose) && st.alignPose.length === 16 ? st.alignPose : [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    MW.nextAlign = st.nextAlign ?? MW.alignments.reduce((m: number, a: { id: number }) => Math.max(m, a.id), 0) + 1;
    MW.restoreColorMaps?.(st.colorMaps, st.nextColorMap);
    MW.restoreWeldSeams?.(st.weldSeams, st.nextWeld);
    MW.alignMode = null;
    MW.state.sel = []; MW.state.mode = null; MW.state.preview = null; MW.state.openReport = null; MW.ptsCache.clear();
    MW.$('#projname').textContent = r.name; MW.$('#stats').textContent = `${r.vertexCount.toLocaleString('en-US')} points · ${r.triCount.toLocaleString('en-US')} triangles`;
    MW.loadCount++; await MW.storeMeshForAutosave(r.name); MW.$('#restore-bar').classList.add('hidden');
    MW.applyAlignMatrix?.();
    void MW.engine.call({ op: 'poseMesh', matrix: (MW.alignPose as number[]).slice() }).catch(() => { /* no scan in the worker */ });
    MW.renderAll();
    if (st.camera) MW.viewer.setCamera(st.camera);
  } finally { MW.restoring = false; }
  MW.historyClear();
  MW.markClean(); MW.scheduleAutosave();
}

MW.openProjectFile = async function openProjectFile(buf: ArrayBuffer, name: string) {
  try {
    const p = readProject(new Uint8Array(buf));
    await MW.applyProject(p.json, p.mesh, p.idx);
    MW.toast(tt('✔ Project {0} loaded ({1} features, {2} controls)', name, MW.state.features.length, MW.state.controls.length));
  } catch (e: any) { MW.toast(tt('Project could not be loaded: {0}', e.message)); }
}

MW.storeMeshForAutosave = async function storeMeshForAutosave(name: string) {
  if (!MW.viewer.model) return;
  MW.meshKey = name + ':' + Date.now();
  try { const m = MW.localMesh(); await idbSet('mesh', { key: MW.meshKey, name, positions: m.positions, indices: m.indices }); } catch (e) { console.warn('Autosave (mesh) not possible', e); }
}

MW.scheduleAutosave = function scheduleAutosave() {
  if (!MW.state.data || MW.restoring || !MW.meshKey) return;
  clearTimeout(MW.autoTimer);
  MW.autoTimer = window.setTimeout(async () => {
    try {
      const b = MW.featureIndexBlob();
      await idbSet('project', { meshKey: MW.meshKey, savedAt: new Date().toISOString(), json: MW.projectJSON({ colorDist: false }), idxOffsets: b.offsets, idxData: b.data, features: MW.state.features.length });
      MW.$('#autosave').textContent = 'Autosave ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } catch (e) { console.warn('Autosave failed', e); }
  }, 1500);
}

MW.restoreLast = async function restoreLast() {
  const p = await idbGet('project'), m = await idbGet('mesh');
  if (!p || !m || p.meshKey !== m.key) { MW.toast('No saved project found.'); return; }
  await MW.applyProject(p.json, { positions: m.positions, indices: m.indices }, { offsets: p.idxOffsets, data: p.idxData });
  MW.$('#restore-bar').classList.add('hidden');
  MW.toast(`✔ Last project restored (${p.features} features)`);
}
