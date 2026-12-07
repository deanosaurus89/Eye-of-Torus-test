// UI module: geomdraw
// Split from src/main.ts — same behavior. Cross-module bindings are properties of `g`.


// MessWerk 3D – Benutzeroberfläche (Ribbon oben, Baumansicht links, 3D-Szene Mitte,
// Dialogbereich rechts, Prüfmerkmal-Liste unten; auf Telefonen als Overlays).


import { trimmedSurface, analyticSphere, trimmedCurve } from '../core/trim';
import { applyPose, lookupTrim, poseMoves, type TrimSpec } from '../core/trimcache';
import { invertRigid, transformDir, transformPoint } from '../core/align';

import { smoothedBoundary, loopSegments, rawLoops, dropSealedLoops, openingFans, type SealMark } from '../core/boundary';


import { sealedFans } from '../core/frozen';


import { FitResult } from '../core/fit';

import { boundaryKind, coneDisplayShell, cylinderDisplayShell } from '../core/geombound';


import { type Vec3 } from '../core/linalg';


import type { FeatureView, Preview } from './types';
import { MW } from './mw';


function alignPose(): number[] | null {
  const p = MW.alignPose as number[] | undefined;
  return p && p.length === 16 ? p : null;
}

/** Fit in the same coordinates as the vertex buffer. Alignment is applied later, when the triangles are drawn. */
function localFit(fit: FitResult): FitResult {
  const pose = alignPose();
  if (!poseMoves(pose)) return fit;
  const inv = invertRigid(pose!);
  const c: FitResult = { ...fit };
  if (c.center?.length === 3) c.center = transformPoint(inv, c.center as Vec3);
  if (c.apex?.length === 3) c.apex = transformPoint(inv, c.apex as Vec3);
  if (c.normal?.length === 3) c.normal = transformDir(inv, c.normal as Vec3);
  if (c.direction?.length === 3) c.direction = transformDir(inv, c.direction as Vec3);
  return c;
}

function numKey(n: number | undefined): string {
  return n == null || !Number.isFinite(n) ? '' : n.toFixed(3);
}

/** Pose-invariant identity of a trimmed surface. A rigid move does not change it. */
function trimSpec(f: FeatureView, kind: string): TrimSpec {
  const fit = localFit(f.measured!);
  const seals = (f.fp?.seals?.length ?? 0) + (f.frozen?.sealed?.length ?? 0);
  return {
    cad: kind + '|' + (f.cadFace ?? '') + '|' + (fit.center?.map(numKey).join(',') ?? '') + '|' + numKey(fit.radius) + '|' + numKey(fit.length) + '|' + numKey(fit.halfAngle),
    indices: f.indices?.length ?? 0,
    seals,
    zone: (f.fp?.zoneSrc ?? '') + '|' + (f.type ?? ''),
  };
}

/** covered arc / segment of a circle, slot or line (null = whole closed curve → normal display) */
MW.curveTrimFor = function curveTrimFor(f: FeatureView) {
  const e = lookupTrim(MW.curveCache as Map<number, import('../core/trimcache').TrimEntry>, f.id, trimSpec(f, 'curve'), alignPose(), () => {
    const buf = MW.viewer.model?.geometry.getAttribute('position')?.array as Float32Array | undefined;
    const pts: Vec3[] = [];
    const ix = f.indices;
    if (buf && ix?.length) {
      const step = Math.max(1, Math.ceil(ix.length / 6000));
      for (let i = 0; i < ix.length; i += step) { const v = ix[i]; pts.push([buf[3 * v], buf[3 * v + 1], buf[3 * v + 2]]); }
    }
    const seg = pts.length ? trimmedCurve(localFit(f.measured!), pts) : null;
    return { tri: seg ?? new Float32Array(0), edges: new Float32Array(0) };
  });
  return e.tri.length ? e.tri : null;
}

/** Preview cone: full mesh frustum, cached so orbiting does not rescan the mesh every frame. */
MW.previewAnalytic = function previewAnalytic(p: Preview): boolean {
  if (p.role === 'soll') return false;
  return boundaryKind(p.fit.type, MW.state.opts.ex.zoneSrc) === 'analytic';
}

MW.drawAnalyticPreview = function drawAnalyticPreview(p: Preview) {
  const pos = MW.viewer.model?.geometry.getAttribute('position').array as Float32Array | undefined;
  if (p.fit.type === 'Kegel' && pos) {
    const s = MW.previewCone(p.fit, pos, p.indices);
    MW.viewer.addTrimmed(s.tri, s.edges, MW.PREVIEW_COLOR, true); MW.viewer.addPrimitiveMarkers(p.fit, MW.PREVIEW_COLOR); return;
  }
  if (p.fit.type === 'Zylinder' && pos) {
    const s = cylinderDisplayShell(p.fit, pos, p.indices);
    MW.viewer.addTrimmed(s.tri, s.edges, MW.PREVIEW_COLOR, true); MW.viewer.addPrimitiveMarkers(p.fit, MW.PREVIEW_COLOR); return;
  }
  if (p.fit.type === 'Kugel' && p.fit.radius) {
    const s = analyticSphere(p.fit); MW.viewer.addTrimmed(s.tri, s.edges, MW.PREVIEW_COLOR, true); MW.viewer.addPrimitiveMarkers(p.fit, MW.PREVIEW_COLOR); return;
  }
  // Torus (and any other analytic primitive): the full fitted solid, not the clicked patch.
  MW.viewer.addPrimitive(p.fit, MW.PREVIEW_COLOR, true); MW.viewer.addPrimitiveMarkers(p.fit, MW.PREVIEW_COLOR);
}

MW.previewCone = function previewCone(fit: FitResult, pos: ArrayLike<number>, idx: Uint32Array) {
  const key = fit.center.join(',') + '|' + fit.radius + '|' + fit.halfAngle + '|' + fit.length + '|' + idx.length + '|' + pos.length + '|disp';
  if (MW.conePrev?.key === key) return MW.conePrev.s;
  const s = coneDisplayShell(fit, pos, idx);
  MW.conePrev = { key, s }; return s;
}

MW.shellFor = function shellFor(f: FeatureView) {
  const cone = f.type === 'Kegel';
  return lookupTrim(MW.shellCache as Map<number, import('../core/trimcache').TrimEntry>, f.id, trimSpec(f, cone ? 'cone' : 'wall'), alignPose(), () => {
    const pos = MW.viewer.model!.geometry.getAttribute('position').array as Float32Array;
    const fit = localFit(f.measured!);
    const ix = f.indices ?? new Uint32Array(0);
    const r = cone ? coneDisplayShell(fit, pos, ix) : cylinderDisplayShell(fit, pos, ix);
    return { tri: r.tri, edges: r.edges };
  });
}

MW.trimFor = function trimFor(f: FeatureView) {
  const g = MW.viewer.model!.geometry; const ix = g.index; if (!ix) return null;
  return lookupTrim(MW.trimCache as Map<number, import('../core/trimcache').TrimEntry>, f.id, trimSpec(f, 'mesh'), alignPose(), () => {
  const pos = g.getAttribute('position').array as Float32Array, tris = ix.array as ArrayLike<number>;
  const r = trimmedSurface(localFit(f.measured!), pos, tris, f.indices);
  // 0.45: the outline is the triangle edges of the selection (no Taubin smoothing). A dismissed island is filled in the surface.
  let loops = rawLoops(pos, tris, f.indices).filter((L) => L.length >= 3);
  let tri = r.tri;
  const planeSeals: SealMark[] = f.type === 'Ebene' && f.frozen?.sealed?.length ? f.frozen.sealed.map((s) => ({ c: [f.frozen!.o[0] + f.frozen!.u[0] * s[0] + f.frozen!.v[0] * s[1], f.frozen!.o[1] + f.frozen!.u[1] * s[0] + f.frozen!.v[1] * s[1], f.frozen!.o[2] + f.frozen!.u[2] * s[0] + f.frozen!.v[2] * s[1]], r: s[2] })) : [];
  const allSeals = [...planeSeals, ...(f.fp?.seals ?? [])];
  if (allSeals.length) {
    loops = dropSealedLoops(loops, allSeals);
    const cap = f.type === 'Ebene' && f.frozen?.sealed?.length ? sealedFans(pos, tris, f.indices, f.frozen) : openingFans(localFit(f.measured!), rawLoops(pos, tris, f.indices), allSeals);
    if (cap.length) { const both = new Float32Array(tri.length + cap.length); both.set(tri); both.set(cap, tri.length); tri = both; }
  }
  return { tri, edges: loopSegments(loops) };
  });
}

/** Slightly darker than a feature fill, for the triangle-edge outline. */
MW.shade = function shade(color: number, k = 0.62): number {
  const r = Math.round(((color >> 16) & 255) * k), g = Math.round(((color >> 8) & 255) * k), b = Math.round((color & 255) * k);
  return (r << 16) | (g << 8) | b;
}

/** Selected triangles projected onto the fit, outlined by their own mesh edges. Dismissed islands are filled. */
MW.selectionDraw = function selectionDraw(fit: FitResult, indices: Uint32Array, seals: SealMark[]) {
  const g = MW.viewer.model!.geometry;
  const pos = g.getAttribute('position').array as Float32Array, tris = g.index!.array as ArrayLike<number>;
  const r = trimmedSurface(fit, pos, tris, indices);
  let loops = rawLoops(pos, tris, indices).filter((L) => L.length >= 3);
  let tri = r.tri;
  if (seals.length) {
    const cap = openingFans(fit, loops, seals);
    if (cap.length) { const both = new Float32Array(tri.length + cap.length); both.set(tri); both.set(cap, tri.length); tri = both; }
    loops = dropSealedLoops(loops, seals);
  }
  return { tri, edges: loopSegments(loops) };
}

MW.setSmoothTol = function setSmoothTol(v: number | null) { MW.smoothTol = v; if (v == null) localStorage.removeItem('mw3d-smooth'); else localStorage.setItem('mw3d-smooth', String(v)); MW.trimCache.clear(); MW.pvLoops = null; }

/** smoothed boundary loops of a selection (tiny loops of isolated points dropped) */
MW.boundaryLoops = function boundaryLoops(f: FitResult | null, pos: ArrayLike<number>, tris: ArrayLike<number>, verts: ArrayLike<number>) {
  return smoothedBoundary(f, pos, tris, verts, MW.smoothTol).filter((L) => L.length >= 8);
}

MW.previewLoops = function previewLoops(p: { fit: FitResult; indices: Uint32Array }) {
  const g = MW.viewer.model?.geometry; if (!g?.index) return [];
  const key = p.fit.center.join(',') + '|' + MW.smoothTol;
  if (MW.pvLoops && MW.pvLoops.ind === p.indices && MW.pvLoops.key === key) return MW.pvLoops.loops;
  const loops = MW.boundaryLoops(p.fit, g.getAttribute('position').array as Float32Array, g.index.array as ArrayLike<number>, p.indices);
  MW.pvLoops = { ind: p.indices, key, loops }; return loops;
}

MW.featPoints = function featPoints(fid: number): Vec3[] | null {
  const hit = MW.ptsCache.get(fid); if (hit) return hit;
  const f = MW.state.features.find((x) => x.id === fid); if (!f?.indices?.length || !MW.viewer.model) return null;
  const pos = MW.viewer.model.geometry.getAttribute('position').array as Float32Array;
  const step = Math.max(1, Math.ceil(f.indices.length / 6000)), raw = new Float32Array(Math.ceil(f.indices.length / step) * 3);
  let w = 0;
  for (let i = 0; i < f.indices.length; i += step) { const v = f.indices[i]; raw[w++] = pos[3 * v]; raw[w++] = pos[3 * v + 1]; raw[w++] = pos[3 * v + 2]; }
  const world = applyPose(raw.subarray(0, w), alignPose());
  const out: Vec3[] = [];
  for (let i = 0; i < world.length; i += 3) out.push([world[i], world[i + 1], world[i + 2]]);
  MW.ptsCache.set(fid, out); return out;
}

MW.featNormals = function featNormals(fid: number): Vec3[] | null {
  const P = MW.featPoints(fid); if (!P) return null; const hit = MW.nrmOf.get(P); if (hit) return hit;
  const f = MW.state.features.find((x) => x.id === fid), na = MW.viewer.model?.geometry.getAttribute('normal')?.array as Float32Array | undefined; if (!f || !na) return null;
  const step = Math.max(1, Math.ceil(f.indices.length / 6000)), out: Vec3[] = [];
  for (let i = 0; i < f.indices.length; i += step) { const v = f.indices[i]; out.push([na[3 * v], na[3 * v + 1], na[3 * v + 2]]); }
  MW.nrmOf.set(P, out); return out;
}

MW.setShowZone = function setShowZone(on: boolean) { MW.showZone = on; try { localStorage.setItem('mw3d-show-zone', on ? '1' : '0'); } catch { /* private mode */ } MW.renderAll(); }
