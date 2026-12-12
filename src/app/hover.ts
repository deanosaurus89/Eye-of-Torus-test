import { esc } from '../core/html';
// UI module: hover
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.


// MessWerk 3D – Benutzeroberfläche (Ribbon oben, Baumansicht links, 3D-Szene Mitte,
// Dialogbereich rechts, Prüfmerkmal-Liste unten; auf Telefonen als Overlays).


import { t as tt, typeName } from '../i18n';


import { Hit } from '../viewer';

import { FitResult, GeomType, signedDistance } from '../core/fit';


import { attachCadAux, nominalHighlightsFace, roleWord } from '../core/nominalui';

import { trimLoops, wireOversized, wiresForFace } from '../core/facetrim';

import { canJoin, fitAsAnalytic, joinedFit, joinLoops, sameSurfaceIds, wallClosed } from '../core/cadjoin';


import { cad, cadPickHit, cadHighlight, cadHighlightIds } from '../cadui';


import { type Vec3 } from '../core/linalg';


import { fitFreeform } from '../core/nurbs';

import { creationSide, explicitSurfaceMiss, explicitSurfaceRejected, nominalOnCad, nearerTarget, samplePositions, type TessFace } from '../core/cadnominal';

import { edgeWindowMm } from '../ui/cadpick';
import { progressBegin, progressCancelled, progressEnd, progressPaint, progressUpdate, setProgressCancel } from '../progress';
import { cancelNominal, loadNominalModel, nominalReady, queryNominal } from '../nominalbus';
import type { FitMode, FeatureView, V3 } from './types';
import { MW } from './mw';


MW.clearAuxHover = function clearAuxHover() { clearTimeout(MW.auxT); clearTimeout(MW.cadHoverT); MW.auxSeq++; MW.cadHoverSeq++; MW.viewer.showHoverSets([]); if (MW.state.preview?.cadFace == null) cadHighlight(-1); const had = !!(MW.hoverType || MW.hoverNominal); MW.hoverType = null; MW.hoverNominal = null; if (had) MW.renderModeBar(); }

MW.edgeTol = function edgeTol(touch = false): number {
  const base = MW.state.opts.pick > 0 ? MW.state.opts.pick : (() => {
    const r = MW.viewer.radius || cad.faces.reduce((s, f) => Math.max(s, Math.sqrt(f.area)), 0);
    return Math.min(8, Math.max(2, r * 0.015 || 2));
  })();
  const h = Math.max(1, MW.viewer.renderer.domElement.clientHeight || 1);
  const dist = MW.viewer.camera.position.distanceTo(MW.viewer.controls.target);
  const fov = (MW.viewer.camera.fov * Math.PI) / 180;
  const mmPerPx = (2 * dist * Math.tan(fov / 2)) / h;
  let mm = edgeWindowMm(base, mmPerPx, touch);
  if (MW.state.mode?.kind === 'fit' && MW.state.mode.type === 'auto') mm += 14 * mmPerPx;
  return mm;
}

MW.nominalPointerNote = function nominalPointerNote(): string {
  return tt('Tap a face for a surface, or an edge for a circle, slot, line or polyline. A point is the spot under the cursor, with the face normal — the face is not highlighted. Create nominal adds it to the tree.');
}

MW.creationAim = function creationAim(x: number, y: number, soften = false) {
  const mode = MW.state.opts.side;
  if (mode === 'soll') {
    const c = cad.faces.length ? cadPickHit(x, y, soften) : null;
    return { side: c ? ('soll' as const) : null, cad: c, mesh: null };
  }
  const mesh = MW.viewer.pick(x, y);
  if (mesh) {
    return { side: 'ist' as const, cad: null, mesh };
  }
  const c = cad.faces.length ? cadPickHit(x, y, soften) : null;
  const which = nearerTarget(c ? c.dist : null, null);
  const side = creationSide({ cad: !!c, mesh: false, cadCloser: which === 'cad' }, mode);
  return { side, cad: c, mesh: null };
}

MW.cadTessFaces = function cadTessFaces(): TessFace[] {
  return cad.faces.map((f) => {
    // NURBS recognition uses the surface sample cloud. The display mesh is only the fallback.
    const cloud = f.fitCloud ?? f.res?.tess ?? f.tess;
    return { id: f.id, geom: f.geom ?? null, positions: cloud.positions, normals: cloud.normals };
  });
}

MW.faceLoopsOf = function faceLoopsOf(face: { geom?: { loops?: Vec3[][] } | null; tess?: { positions: ArrayLike<number>; indices: ArrayLike<number> }; res?: { tess: { positions: ArrayLike<number>; indices: ArrayLike<number> } } | null }): Vec3[][] {
  // Exact CAD wires when they match the face. An untrimmed surface rectangle is replaced
  // by the mesh outline so the patch cannot grow past the face.
  const tess = face.res?.tess ?? face.tess;
  const wires = trimLoops(face.geom?.loops);
  if (tess?.indices && tess.indices.length > 10000) {
    if (!tess.positions || !wires.length) return wires;
    const kept = wires.filter((L) => !wireOversized(L, tess.positions));
    return kept.length ? kept : wires;
  }
  return wiresForFace(wires, tess?.positions, tess?.indices);
}

let shellPacked: { key: number; rows: { id: number; geom: import('../cad/analytic').CadAnalytic | null; samples: Vec3[] }[] } | null = null;
function shellKey(): number {
  const f = cad.faces;
  return ((f.length * 131) ^ (f[0]?.id ?? 0) ^ ((f[f.length - 1]?.id ?? 0) << 8)) | 0;
}
function shellSamples(f: { geom?: { loops?: Vec3[][] } | null; tess?: { positions: ArrayLike<number> }; res?: { tess: { positions: ArrayLike<number> } } | null }): Vec3[] {
  const tess = f.res?.tess ?? f.tess;
  const loops = (f.geom?.loops ?? []).flat();
  const cloud = tess?.positions ? samplePositions(tess.positions, 80) : [];
  return loops.length ? loops.concat(cloud) : cloud;
}

let shellBuildPromise: Promise<void> | null = null;
let shellBuildKey = 0;

/** Sample every CAD face once. Yields at least every 50 ms so Cancel stays live. Never discarded by mouse-move hovers. */
MW.prepareCadShell = async function prepareCadShell(seq?: number) {
  void seq;
  const key = shellKey();
  if (shellPacked && shellPacked.key === key) return;
  if (shellBuildPromise && shellBuildKey === key) return shellBuildPromise;
  shellBuildKey = key;
  shellBuildPromise = (async () => {
    const faces = cad.faces.filter((f) => !f.dropped);
    const rows: { id: number; geom: import('../cad/analytic').CadAnalytic | null; samples: Vec3[] }[] = new Array(faces.length);
    let last = performance.now();
    for (let i = 0; i < faces.length; i++) {
      if (performance.now() - last > 50) {
        if (progressCancelled()) return;
        progressUpdate({ label: tt('Nominal from CAD') });
        await new Promise((r) => setTimeout(r, 0));
        last = performance.now();
      }
      const f = faces[i];
      rows[i] = { id: f.id, geom: f.geom ?? null, samples: shellSamples(f) };
    }
    if (progressCancelled()) return;
    shellPacked = { key, rows };
  })().finally(() => { if (shellBuildKey === key) shellBuildPromise = null; });
  return shellBuildPromise;
};

/** Full cylinder, cone, sphere or torus from every adjacent half, including an unsewn NURBS neighbour.
 *  A plane is already one face: import joined the same-domain patches, so a click does not walk the model again. */
MW.expandShell = function expandShell(faceId: number, fit: FitResult): { ids: number[]; fit: FitResult; loops: Vec3[][] | undefined } {
  const face = cad.faces[faceId];
  const own = face ? MW.faceLoopsOf(face) : undefined;
  if (!face || !nominalHighlightsFace(fit.type) || fit.type === 'Ebene') return { ids: [faceId], fit, loops: own };
  const t0 = performance.now();
  const key = shellKey();
  if (!shellPacked || shellPacked.key !== key) {
    shellPacked = { key, rows: cad.faces.filter((f) => !f.dropped).map((f) => ({ id: f.id, geom: f.geom ?? null, samples: shellSamples(f) })) };
  }
  const packed = shellPacked.rows;
  const ids = sameSurfaceIds(packed, faceId, fit, false, 200);
  if (performance.now() - t0 > 200) return { ids: [faceId], fit, loops: own };
  let loops: Vec3[][] = [];
  let joined = fit;
  let verts = 0;
  for (const id of ids) {
    if (performance.now() - t0 > 250 || verts > 4000) return { ids, fit: joined, loops: loops.length ? loops : own };
    const other = cad.faces[id];
    if (!other) continue;
    const part = MW.faceLoopsOf(other);
    verts += part.reduce((s, L) => s + L.length, 0);
    loops = joinLoops(loops, part);
    const analytic = other.geom && other.geom.type !== 'NURBS' ? other.geom : fitAsAnalytic(joined);
    if (id !== faceId && analytic) joined = joinedFit(joined, analytic, loops);
  }
  if ((joined.type === 'Zylinder' || joined.type === 'Kegel') && loops.length) joined = { ...joined, closedSolid: wallClosed(joined, loops) };
  return { ids, fit: joined, loops };
};

async function nominalPick(id: number, point: V3, want: FitMode['type'], tol: number, seq?: number): Promise<{ id: number; pick: { fit: any; aux?: any; freeform?: boolean } } | null | 'local' | 'cancel'> {
  const stale = () => progressCancelled() || (seq != null && seq !== MW.cadHoverSeq);
  if (cad.faces.length > 40) {
    const key = `${cad.faces.length}:${cad.faces[0]?.id ?? 0}:${cad.faces[cad.faces.length - 1]?.id ?? 0}`;
    try {
      // Model load is model-scoped: only explicit user Cancel stops it, never a mouse-move hover.
      await loadNominalModel(cad.faces.map((f) => ({ id: f.id, geom: f.geom ?? null })), key, () => progressCancelled());
    } catch (e) {
      if (stale() || /cancel/i.test(String((e as { message?: string })?.message ?? e))) return 'cancel';
      throw e;
    }
  }
  if (stale()) return 'cancel';
  if (nominalReady()) {
    await nominalReady();
    if (stale()) return 'cancel';
    return queryNominal(id, point, want, tol);
  }
  return 'local';
}

MW.scheduleCadHover = function scheduleCadHover(c: { id: number; p: V3; normal: V3 }) {
  clearTimeout(MW.cadHoverT); const seq = ++MW.cadHoverSeq;
  MW.cadHoverT = window.setTimeout(() => { void (async () => {
    if (seq !== MW.cadHoverSeq || MW.state.preview) return;
    const heavy = cad.faces.length > 200;
    if (heavy) {
      progressBegin(tt('Nominal from CAD'));
      setProgressCancel(() => { cancelNominal(); });
      await progressPaint();
    }
    try {
    if (seq !== MW.cadHoverSeq || MW.state.preview || progressCancelled()) return;
    const wantEarly = (MW.state.mode as FitMode).type;
    const queried = await nominalPick(c.id, [...c.p] as V3, wantEarly, MW.edgeTol(false), seq);
    if (seq !== MW.cadHoverSeq || MW.state.preview || progressCancelled() || queried === 'cancel') return;
    const face = cad.faces[c.id];
    const want = (MW.state.mode as FitMode).type;
    const role = MW.state.opts.side;
    const faceType = face?.geom?.type ?? face?.type;
    if (explicitSurfaceRejected(want, faceType)) {
      cadHighlight(-1);
      MW.hoverNominal = { role, type: '', fit: null, cadId: c.id, cadPoint: [...c.p] as V3 };
      MW.hoverType = null;
      MW.renderModeBar(); MW.renderScene(); return;
    }
    const found = queried === 'local' ? nominalOnCad(MW.cadTessFaces(), c.id, c.p, want, MW.edgeTol(false), c.normal) : queried;
    if (explicitSurfaceMiss(want, found?.pick.fit.type)) {
      cadHighlight(-1);
      MW.hoverNominal = { role, type: '', fit: null, cadId: c.id, cadPoint: [...c.p] as V3 };
      MW.hoverType = null;
      MW.renderModeBar(); MW.renderScene(); return;
    }
    const owner = found ? cad.faces[found.id] : face;
    if (!owner && !found) { MW.hoverNominal = { role, type: '', fit: null }; MW.renderModeBar(); return; }
    const nom = found?.pick ?? null;
    let fit = nom && !nom.freeform ? nom.fit : null;
    let loops: Vec3[][] | undefined;
    let cadIds = [found?.id ?? c.id];
    if (fit && nominalHighlightsFace(fit.type)) {
      await MW.prepareCadShell(seq);
      if (seq !== MW.cadHoverSeq || progressCancelled()) return;
      const ex = MW.expandShell(found?.id ?? c.id, fit);
      fit = ex.fit; loops = ex.loops; cadIds = ex.ids;
    }
    const next = { role, type: fit?.type ?? nom?.fit.type ?? '', fit, loops, cadIds, cadId: found?.id ?? c.id, cadPoint: [...c.p] as V3 };
    cadHighlightIds(fit && nominalHighlightsFace(fit.type) ? cadIds : []);
    const same = MW.hoverNominal?.role === next.role && MW.hoverNominal.type === next.type && MW.hoverNominal.cadId === next.cadId && !!MW.hoverNominal.fit === !!next.fit;
    MW.hoverNominal = next; MW.hoverType = next.type; if (!same) { MW.renderModeBar(); MW.renderDialog(); } MW.renderScene();
    } finally { if (heavy) { setProgressCancel(() => {}); progressEnd(); } }
  })(); }, 60);
}

MW.freeformNominal = function freeformNominal(positions: ArrayLike<number>, normals: ArrayLike<number>): FitResult {
  const P = samplePositions(positions, 700);
  const step = Math.max(1, Math.ceil((positions.length / 3) / Math.max(1, P.length)));
  const N: Vec3[] = [];
  for (let i = 0; i < positions.length / 3 && N.length < P.length; i += step) N.push([normals[3 * i] || 0, normals[3 * i + 1] || 0, normals[3 * i + 2] || 1]);
  const nb = fitFreeform(P, N.length === P.length ? N : P.map(() => [0, 0, 1] as Vec3), null, { nu: 6, nv: 6, deg: 3, smooth: 1e-3, iterations: 2 });
  return { type: 'Freiformfläche', center: nb.frame.o, normal: nb.frame.n, nurbs: { surface: nb.surface, boundary: nb.boundary, kind: nb.kind, trimUV: nb.trimUV, corners: nb.corners, params: { nu: 6, nv: 6, deg: 3, smooth: 1e-3 }, std: nb.std, mean: nb.mean }, rms: nb.rms, form: nb.form, maxPos: nb.maxPos, maxNeg: nb.maxNeg, n: nb.n };
}

MW.previewFromCad = async function previewFromCad(c: { id: number; p: V3; normal?: V3 }, touch = MW.lastNominalTouch) {
  const heavy = cad.faces.length > 200;
  if (heavy) {
    progressBegin(tt('Nominal from CAD'));
    setProgressCancel(() => { cancelNominal(); });
    await progressPaint();
  }
  try {
  if (progressCancelled()) { MW.status(tt('Cancelled.')); return; }
  const hitFace = cad.faces[c.id];
  const want = (MW.state.mode as FitMode).type;
  const queried = await nominalPick(c.id, c.p, want, MW.edgeTol(touch));
  if (queried === 'cancel' || progressCancelled()) { MW.status(tt('Cancelled.')); return; }
  const role = MW.state.opts.side;
  const faceType = hitFace?.geom?.type ?? hitFace?.type;
  if (explicitSurfaceRejected(want, faceType)) {
    cadHighlight(-1); MW.hoverNominal = null;
    MW.status(tt('No {0} on this CAD face ({1}).', typeName(want), hitFace?.type ?? ''));
    MW.renderModeBar(); MW.renderScene(); return;
  }
  const found = queried === 'local' ? nominalOnCad(MW.cadTessFaces(), c.id, c.p, want, MW.edgeTol(touch), c.normal) : queried;
  if (explicitSurfaceMiss(want, found?.pick.fit.type)) {
    cadHighlight(-1); MW.hoverNominal = null;
    MW.status(tt('No {0} on this CAD face ({1}).', typeName(want), hitFace?.type ?? ''));
    MW.renderModeBar(); MW.renderScene(); return;
  }
  const face = found ? cad.faces[found.id] : hitFace;
  if (!face) { MW.status(tt('This CAD face has no analytic geometry.')); MW.renderAll(); return; }
  let nom = found?.pick ?? null;
  if (!nom && want !== 'Freiformfläche') { cadHighlight(-1); MW.status(tt('No {0} on this CAD face ({1}).', want === 'auto' ? tt('matching feature') : typeName(want), face.type)); MW.renderModeBar(); MW.renderScene(); return; }
  if (want === 'Freiformfläche' && (!nom || nom.freeform)) {
    try { const tess = face.res?.tess ?? face.tess; nom = { fit: MW.freeformNominal(tess.positions, tess.normals) }; }
    catch (e: any) { MW.status(tt('Freeform nominal failed: {0}', e.message)); return; }
  }
  if (!nom) { cadHighlight(-1); MW.status(tt('No {0} on this CAD face ({1}).', want === 'auto' ? tt('matching feature') : typeName(want), face.type)); MW.renderModeBar(); MW.renderScene(); return; }
  const curveOrPoint = !nominalHighlightsFace(nom.fit.type);
  const same = fitAsAnalytic(nom.fit);
  if (MW.state.opts.multi && MW.state.preview?.fit && same && nominalHighlightsFace(MW.state.preview.fit.type)) {
    if (canJoin(MW.state.preview.fit, same)) {
      const prev = MW.state.preview;
      const loops = joinLoops(prev.loops, MW.faceLoopsOf(face));
      const fit = joinedFit(prev.fit, same, loops);
      const ids = [...(prev.cadIds ?? (prev.cadFace != null ? [prev.cadFace] : [])), face.id];
      MW.regionSnaps.push(prev); MW.regionOps.push('add');
      MW.state.preview = { ...prev, fit, loops, cadFace: ids[0], cadIds: ids, cadPoint: c.p, role };
      cadHighlight(-1); MW.hoverNominal = null;
      MW.status(tt('{0} from {1} regions. The fitted surface now covers every added region.', typeName(fit.type), ids.length));
      MW.renderAll(); return;
    }
    MW.status(tt('Add region: that face is not the same {0}.', typeName(MW.state.preview.fit.type)));
    return;
  }
  MW.shellSeed = face.id;
  let ids = [face.id];
  let loops = curveOrPoint ? undefined : MW.faceLoopsOf(face);
  let fit = nom.fit;
  if (!MW.state.opts.multi && !curveOrPoint) {
    await MW.prepareCadShell();
    if (progressCancelled()) { MW.status(tt('Cancelled.')); return; }
    const ex = MW.expandShell(face.id, fit);
    ids = ex.ids; fit = ex.fit; loops = ex.loops;
  }
  cadHighlightIds(curveOrPoint ? [] : ids);
  const tess = face.res?.tess ?? face.tess;
  const seed = samplePositions(tess.positions, 240);
  if (fit.type === 'Ebene' && seed.length > 1) {
    let e = 0; for (let i = 1; i < seed.length; i++) e = Math.max(e, Math.hypot(seed[i][0] - seed[0][0], seed[i][1] - seed[0][1], seed[i][2] - seed[0][2]));
    (fit as FitResult & { span?: number }).span = Math.max(e, 8);
  }
  const auxPlane = attachCadAux(role, fit.type, nom.aux);
  if (fit.type === 'Kreis') {
    if (fit.arc0 != null) MW.arcBackup = { arc0: fit.arc0, arcSweep: fit.arcSweep };
    if (!MW.wantArc) { delete fit.arc0; delete fit.arcSweep; }
  }
  if (MW.cadExtent === 'full') loops = undefined;
  MW.state.preview = { fit, indices: new Uint32Array(0), candidates: [], method: 'Klick', role, cadFace: ids[0], cadIds: ids, cadSeed: seed, cadPoint: c.p, loops, extent: MW.cadExtent,
    aux: auxPlane ? { plane: auxPlane, indices: new Uint32Array(0), source: tt('From CAD') } : undefined };
  MW.hoverNominal = null;
  MW.status(role === 'soll'
    ? tt(ids.length > 1 ? 'Nominal preview: {0} from {1} faces of the same surface.' : 'Nominal preview: {0}. Create nominal adds it to the tree – the scan is not used yet.', typeName(fit.type), ids.length)
    : tt('Measured preview: {0}. ✓ adds it to the tree.', typeName(fit.type)));
  MW.renderAll();
  } finally { if (heavy) { setProgressCancel(() => {}); progressEnd(); } }
}

MW.sideBadge = function sideBadge(role: 'soll' | 'ist' | null | undefined, type?: string): string {
  if (!role) return '';
  const label = roleWord(role);
  return `<span class="cp-side ${role}" data-side="${role}" data-label="${esc(label)}">${esc(label)}${type ? ' · ' + typeName(type) : ''}</span>`;
}

MW.scheduleAuxHover = function scheduleAuxHover(h: Hit | null) {
  clearTimeout(MW.auxT); const m = MW.state.mode as FitMode | null;
  if (!h || !m || m.kind !== 'fit' || m.type === 'Freiformfläche' || m.type === 'Punkt' || MW.state.preview) { if (!h || m?.type === 'Punkt') MW.viewer.showHoverSets([]); return; }
  const seq = ++MW.auxSeq;
  MW.auxT = window.setTimeout(async () => {
    if (seq !== MW.auxSeq) return;
    if (MW.auxBusy) { MW.scheduleAuxHover(h); return; } // höchstens eine Vorschau-Rechnung gleichzeitig
    MW.auxBusy = true;
    const ref = typeof MW.state.opts.aux === 'number' ? MW.state.features.find((f) => f.id === MW.state.opts.aux) : undefined;
    try {
      if (!MW.usesAux(m.type)) { // Live-Vorschau des erkannten Typs (Auto bzw. gewählter Typ)
        const r = await MW.engine.call<any>({ op: 'grow', tri: h.tri, point: h.point, maxAngleDeg: MW.state.opts.maxAngleDeg, radius: MW.state.opts.radius, type: m.type, seedR: MW.state.opts.pick });
        if (seq !== MW.auxSeq || MW.state.preview) return;
        MW.viewer.showHoverSets([...(r.aux ? [{ idx: r.aux.indices, color: 0x2f7de1 }] : []), { idx: r.indices, color: 0xff8c1a }]);
        MW.hoverType = r.fit.type; MW.renderModeBar();
        MW.status(tt('Hover: {0} ({1} pts) – click to preview.', typeName(r.fit.type) + (r.aux ? ' + ' + tt('aux. plane') : ''), r.indices.length)); return;
      }
      const r = await MW.auxCall(h.tri, h.point, MW.state.opts.maxAngleDeg, m.type as GeomType, ref);
      if (seq !== MW.auxSeq || MW.state.preview) return;
      MW.viewer.showHoverSets([{ idx: r.aux.indices, color: 0x2f7de1 }, { idx: r.indices, color: 0xff8c1a }]);
      MW.status(tt('Hover preview: {0} wall points (orange), {1} aux. plane points (blue) – click to take it.', r.indices.length, r.aux.indices.length));
    } catch (err: any) { if (seq === MW.auxSeq) { MW.viewer.showHoverSets([]); MW.status(tt('Preview: no auxiliary plane combination here ({0})', err.message)); } } finally { MW.auxBusy = false; }
  }, 220);
}


/** Merkmal, dessen Punktmenge den getroffenen Dreiecksknoten enthält (Indizes sind sortiert). */
MW.featureAtHit = function featureAtHit(h: Hit): FeatureView | null {
  const idx = (MW.viewer.model!.geometry.index!.array as Uint32Array);
  const vs = [idx[3 * h.tri], idx[3 * h.tri + 1], idx[3 * h.tri + 2]];
  const has = (arr: Uint32Array, v: number) => { let lo = 0, hi = arr.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m] === v) return true; arr[m] < v ? (lo = m + 1) : (hi = m - 1); } return false; };
  for (let i = MW.state.features.length - 1; i >= 0; i--) {
    const f = MW.state.features[i];
    if (f.type !== 'Abstand' && !MW.state.hidden.has(f.id) && f.indices?.length && vs.some((v) => has(f.indices, v))) return f;
  }
  // Nominal (and other features without mesh points): nearest analytic surface under the click.
  let surf: FeatureView | null = null, sd = 0.8;
  for (const f of MW.state.features) {
    if (f.type === 'Abstand' || MW.state.hidden.has(f.id) || f.indices?.length) continue;
    const m = MW.shownFit(f); if (!m) continue;
    const d = Math.abs(signedDistance(m, h.point));
    if (d < sd) { sd = d; surf = f; }
  }
  if (surf) return surf;
  // sonst: nächster Mittelpunkt in der Nähe
  let best: FeatureView | null = null, bd = (MW.state.data?.diag ?? 100) / 30;
  for (const f of MW.state.features) if (f.type !== 'Abstand' && !MW.state.hidden.has(f.id)) {
    const c = MW.shownFit(f)?.center; if (!c) continue; const d = Math.hypot(c[0] - h.point[0], c[1] - h.point[1], c[2] - h.point[2]);
    if (d < bd) { bd = d; best = f; }
  }
  return best;
}

MW.brushAt = async function brushAt(h: Hit) {
  if (MW.brushBusy || !MW.state.brushMask) return;
  MW.brushBusy = true;
  try {
    const r = await MW.engine.call<any>({ op: 'brush', center: h.point, radius: MW.state.opts.brush, facing: h.normal });
    const stroke = MW.brushUndo[MW.brushUndo.length - 1] ?? [];
    const ch: number[] = [];
    for (const v of MW.viewer.visibleOf(r.indices as Uint32Array)) {
      if (!MW.strokeErase && !MW.state.brushMask[v]) { MW.state.brushMask[v] = 1; MW.state.brushCount++; ch.push(v); stroke.push(v + 1); }
      else if (MW.strokeErase && MW.state.brushMask[v]) { MW.state.brushMask[v] = 0; MW.state.brushCount--; ch.push(v); stroke.push(-(v + 1)); }
    }
    if (MW.strokeErase) MW.renderScene(); else MW.syncPointMarks();
    MW.renderDialog(); MW.renderModeBar();
  } finally { MW.brushBusy = false; }
}

MW.undoBrush = function undoBrush() {
  while (MW.brushUndo.length && !MW.brushUndo[MW.brushUndo.length - 1].length) MW.brushUndo.pop();
  const st = MW.brushUndo.pop(); if (!st || !MW.state.brushMask) { MW.toast('Nothing to undo.'); return; }
  for (let i = st.length - 1; i >= 0; i--) { const v = Math.abs(st[i]) - 1; const was = st[i] > 0 ? 0 : 1; if (MW.state.brushMask[v] !== was) { MW.state.brushMask[v] = was; MW.state.brushCount += was ? 1 : -1; } }
  MW.state.preview = null; MW.renderAll(); MW.scheduleBrushFit(); MW.status(tt('Brush stroke undone – {0} points marked.', MW.state.brushCount));
}

MW.scheduleBrushFit = function scheduleBrushFit() {
  window.clearTimeout(MW.brushLiveT); MW.brushLive = null;
  if (!MW.state.brushMask || !MW.state.brushCount || MW.state.mode?.kind !== 'fit' || (MW.state.mode as FitMode).type === 'Freiformfläche') { MW.renderModeBar(); return; }
  MW.brushLiveT = window.setTimeout(async () => { const seq = ++MW.brushLiveSeq, idx = MW.brushIndices();
    try {
      const aux = MW.state.preview?.aux, asked = (MW.state.mode as FitMode).type;
      const ref = typeof MW.state.opts.aux === 'number' ? MW.state.features.find((f) => f.id === MW.state.opts.aux) : undefined;
      const plane = aux?.plane ?? ref?.measured;
      const type = aux && asked === 'auto' ? MW.state.preview!.fit.type : asked;
      const r = await MW.engine.call<any>({ op: 'fit', indices: idx, type, plane });
      if (seq !== MW.brushLiveSeq) return;
      const kept = plane ? { plane, indices: aux?.indices ?? new Uint32Array(0), source: ref ? ref.name : (aux?.source ?? ''), refId: ref?.id ?? aux?.refId, locked: true, bandSide: aux?.bandSide } : aux;
      MW.brushLive = { fit: r.fit, indices: idx, candidates: r.candidates, method: 'Pinsel', aux: kept };
      MW.state.preview = { ...(MW.state.preview ?? { candidates: [] }), fit: r.fit, indices: idx, candidates: r.candidates ?? [], method: 'Pinsel', aux: kept, needsPlane: undefined, hit: MW.state.preview?.hit };
      MW.renderAll(); }
    catch {
      MW.brushLive = null;
      const asked = (MW.state.mode as FitMode).type;
      if (asked === 'Kreis' || asked === 'Langloch' || asked === 'Linie' || asked === 'Zylinder') {
        MW.state.preview = { fit: { type: asked, center: [0, 0, 0], normal: [0, 0, 1], direction: [1, 0, 0], radius: 0.01, length: 0.01, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: idx.length }, indices: idx, candidates: [], method: 'Pinsel', needsPlane: true, hit: MW.state.preview?.hit };
        MW.status(tt('Wall points kept ({0}). Choose an existing plane as the auxiliary plane.', idx.length));
      }
    } MW.renderModeBar(); }, 150);
}

MW.brushIndices = function brushIndices(): Uint32Array { const idx = new Uint32Array(MW.state.brushCount); let k = 0; MW.state.brushMask!.forEach((v, i) => { if (v) idx[k++] = i; }); return idx; }

MW.brushCreate = async function brushCreate() { await MW.previewFromBrush(); if (MW.state.preview?.method === 'Pinsel') await MW.commitPreview(); }

MW.clearBrush = function clearBrush() { MW.brushLive = null; window.clearTimeout(MW.brushLiveT); MW.state.brushMask = MW.state.data ? new Uint8Array(MW.state.data.vertexCount) : null; MW.state.brushCount = 0; MW.brushUndo.length = 0; }

MW.clearSelectionAll = function clearSelectionAll() {
  const had = MW.state.brushCount > 0 || !!MW.state.preview;
  MW.clearBrush(); MW.state.preview = null; MW.renderAll(); MW.status(had ? tt('Selection cleared.') : tt('No selection.'));
}

/** 0.40: Pinsel-Ergänzung – die Punkte der aktuellen Vorschau werden in die Pinselmaske übernommen, Typ bleibt;
 *  weiter malen fügt hinzu, ✓ erzeugt das Merkmal aus beidem (ohne Wachsen). */
MW.brushAddToPreview = function brushAddToPreview() {
  const p = MW.state.preview; if (MW.state.mode?.kind !== 'fit' || !p || !MW.state.data) return;
  const keep = p.indices, t = p.fit.type as GeomType; const m = MW.state.mode; m.type = t; MW.setMethod('Pinsel');
  const mask = MW.state.brushMask!; for (const v of keep) mask[v] = 1; MW.state.brushCount = keep.length;
  MW.status(tt('Brush add: paint further points – the {0} points of the selection stay.', keep.length)); MW.scheduleBrushFit(); MW.renderAll();
}

MW.setMethod = function setMethod(m: 'Klick' | 'Pinsel') {
  if (MW.state.mode?.kind !== 'fit') return;
  if (m === 'Pinsel' && MW.state.opts.side === 'soll') { MW.status(tt('A CAD nominal is picked with the pointer, not the brush.')); return; }
  const prev = MW.state.preview;
  const keep = m === 'Pinsel' && prev?.indices?.length && prev.fit.type !== 'Abstand' && prev.fit.type !== 'Winkel' ? prev : null;
  MW.state.mode.method = m; MW.clearBrush(); MW.brushErase = false; MW.viewer.showCursor(null, 1); MW.clearAuxHover();
  if (keep && MW.state.brushMask) {
    const chosen = (MW.state.mode as FitMode).type;
    if (!keep.needsPlane || chosen === 'auto') (MW.state.mode as FitMode).type = keep.fit.type as GeomType;
    for (const v of keep.indices) if (v < MW.state.brushMask.length) MW.state.brushMask[v] = 1;
    MW.state.brushCount = keep.indices.length;
    MW.state.preview = { ...keep, method: 'Pinsel' };
    MW.status(keep.aux ? tt('Brush keeps the auxiliary plane. Further points stay in that plane.') : tt('Brush keeps the recognised points. Further points are included in the fit.'));
  } else MW.state.preview = null;
  MW.renderAll();
}
