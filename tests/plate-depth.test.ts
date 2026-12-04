// 2026.0.71.1: on Multi Feature Plate a circle stays in the top face, not on the bore floor.
// tests/curve-plane.test.ts builds a perfect synthetic bore and calls curveFromPlaneAndWall with the
// plane triangle already known. It never clicks this scan, so a flat wall facet fitted as a circle
// of several thousand millimetres still passed.
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { parseSTL } from '../src/core/io';
import { MeshTopology } from '../src/core/region';
import { autoExtract, circleInPlane, circleOnOpening, fitInPlane, pickCoversEdge } from '../src/core/aux';
import { fitType } from '../src/core/fit';
import type { Vec3 } from '../src/core/linalg';

if (!existsSync('tests/fixtures/samples/multifeature.stl.gz')) {
  describe.skip('tests/fixtures/samples/multifeature.stl.gz' + ' is not in this checkout', () => { it('mesh absent', () => {}); });
} else {
  const raw = gunzipSync(readFileSync('tests/fixtures/samples/multifeature.stl.gz'));
  const mesh = parseSTL(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer, 'mf');
  const topo = new MeshTopology(mesh);
  const P = mesh.positions, F = mesh.indices, fn = mesh.faceNormals!;
  const nt = F.length / 3;
  const cen = (t: number): Vec3 => {
    const a = 3 * F[3 * t], b = 3 * F[3 * t + 1], c = 3 * F[3 * t + 2];
    return [(P[a] + P[b] + P[c]) / 3, (P[a + 1] + P[b + 1] + P[c + 1]) / 3, (P[a + 2] + P[b + 2] + P[c + 2]) / 3];
  };
  const o = { maxAngleDeg: 20, radius: 0, seedR: 1.5 };

  function topPlane() {
    const seen = new Uint8Array(nt);
    let best: number[] | null = null;
    for (let t = 0; t < nt; t++) {
      if (seen[t] || fn[3 * t + 2] < 0.92) continue;
      const comp = [t]; seen[t] = 1;
      for (let i = 0; i < comp.length && comp.length < 80000; i++) {
        for (const w of topo.neighbors(comp[i])) {
          if (seen[w] || fn[3 * w + 2] < 0.92) continue;
          seen[w] = 1; comp.push(w);
        }
      }
      if (!best || comp.length > best.length) best = comp;
    }
    const comp = best!;
    const v = topo.regionVertices(Uint32Array.from(comp));
    const use = v.interior.length >= 20 ? v.interior : v.all;
    const pts: Vec3[] = [];
    const step = Math.max(1, Math.floor(use.length / 4000));
    for (let i = 0; i < use.length; i += step) {
      const k = use[i];
      pts.push([P[3 * k], P[3 * k + 1], P[3 * k + 2]]);
    }
    const plane = fitType('Ebene', pts, pts.map(() => [0, 0, 1] as Vec3));
    if (plane.normal[2] < 0) plane.normal = [-plane.normal[0], -plane.normal[1], -plane.normal[2]];
    const inComp = new Uint8Array(nt);
    for (const t of comp) inComp[t] = 1;
    let tri = comp[0], bestRing = -1;
    for (let i = 0; i < comp.length; i += Math.max(1, Math.floor(comp.length / 400))) {
      const t = comp[i];
      let ring = 0, bad = 0;
      const q = [t], seen = new Set<number>([t]);
      for (let k = 0; k < q.length && q.length < 40; k++) {
        for (const w of topo.neighbors(q[k])) {
          if (seen.has(w)) continue;
          seen.add(w);
          if (!inComp[w] || fn[3 * w + 2] < 0.9) bad++;
          else { ring++; q.push(w); }
        }
      }
      if (bad === 0 && ring > bestRing) { bestRing = ring; tri = t; }
    }
    return { tri, plane, z: plane.center[2], n: use.length };
  }

  const top = topPlane();
  console.log('plate', top.z.toFixed(2), 'pts', top.n, 'n', top.plane.normal.map((v) => +v.toFixed(3)).join(','));

  function gap(center: number[]) {
    const n = bore.plane.normal, c = bore.plane.center;
    return Math.abs((center[0] - c[0]) * n[0] + (center[1] - c[1]) * n[1] + (center[2] - c[2]) * n[2]);
  }

  function onTop(center: number[], radius: number | undefined, where: string) {
    expect(gap(center), `${where} is not in the top face`).toBeLessThan(0.35);
    expect(radius ?? 0, where).toBeGreaterThan(0.5);
    expect(radius ?? 0, where).toBeLessThan(40);
  }

  function boreWall(): { tri: number; p: Vec3; plane: ReturnType<typeof fitType> } {
    for (let t = 0; t < nt; t += 70) {
      const nz = fn[3 * t + 2];
      const q = cen(t);
      if (q[2] < 0.4 || q[2] > 16) continue;
      const onWall = Math.abs(nz) < 0.35;
      const onFloor = nz > 0.9;
      if (!onWall && !onFloor) continue;
      const hit = circleOnOpening(mesh, topo, t, q);
      const R = hit?.fit.radius ?? hit?.fit.width ?? 0;
      if (!hit || hit.plane.normal[2] < 0.9 || R < 3 || R > 22) continue;
      const drop = hit.plane.center[2] - q[2];
      if (drop < 0.8 || drop > 14) continue;
      if (onWall && !pickCoversEdge(mesh, topo, t, q, o, 400)) continue;
      console.log('bore', onFloor ? 'floor' : 'rim', 'R', R.toFixed(2), 'seed z', q[2].toFixed(2), 'plane z', hit.plane.center[2].toFixed(2), 'n', hit.wallIdx.length);
      return { tri: t, p: q, plane: hit.plane };
    }
    throw new Error('no bore opening on Multi Feature Plate');
  }

  const bore = boreWall();

  describe('Multi Feature Plate circle depth', () => {
    it('a click at the bore opening lands in that plane, not at the click depth', () => {
      const planeGap = (pl: { center: number[]; normal: number[] }, q: number[]) => Math.abs((q[0] - pl.center[0]) * pl.normal[0] + (q[1] - pl.center[1]) * pl.normal[1] + (q[2] - pl.center[2]) * pl.normal[2]);
      const t0 = performance.now();
      const wall = autoExtract(mesh, topo, bore.tri, bore.p, o, 400);
      const wallMs = performance.now() - t0;
      expect(wall.fit.type === 'Kreis' || wall.fit.type === 'Langloch', `${wall.fit.type} n ${wall.indices.length}`).toBe(true);
      expect(wall.aux, 'aux plane').toBeTruthy();
      expect(planeGap(wall.aux!.plane, wall.fit.center), 'wall click off its plane').toBeLessThan(0.35);
      expect(wall.fit.radius ?? 0).toBeGreaterThan(1);
      expect(wall.fit.radius ?? 0).toBeLessThan(40);
      expect(Math.abs(wall.fit.center[2] - bore.p[2]), 'circle must not sit at the click depth').toBeGreaterThan(1);
      expect(wallMs).toBeLessThan(2000);
      console.log(`CLICK ${wallMs.toFixed(0)} ms clickZ ${bore.p[2].toFixed(3)} circleZ ${wall.fit.center[2].toFixed(3)} R ${wall.fit.radius?.toFixed(2)}`);
    });

    it('a chosen top-face plane keeps that height from a lower wall point', () => {
      const tri = bore.tri, p = bore.p;
      const t0 = performance.now();
      const hit = circleInPlane(mesh, topo, tri, p, bore.plane, o);
      const ms = performance.now() - t0;
      expect(hit).toBeTruthy();
      onTop(hit!.fit.center, hit!.fit.radius ?? hit!.fit.width, 'chosen plane');
      expect(hit!.plane.center[2]).toBeCloseTo(bore.plane.center[2], 5);
      const nn = mesh.vertexNormals!;
      let floorN = 0;
      for (const v of hit!.wallIdx) if (Math.abs(nn[3 * v + 2]) > 0.7) floorN++;
      expect(floorN / hit!.wallIdx.length).toBeLessThan(0.05);
      expect(ms).toBeLessThan(2000);
      console.log(`PLANE ${ms.toFixed(0)} ms n ${hit!.wallIdx.length} floorish ${floorN} z ${hit!.fit.center[2].toFixed(3)}`);
    });

    it('brushed wall points are the points that are fitted', () => {
      const hit = circleInPlane(mesh, topo, bore.tri, bore.p, bore.plane, o)!;
      const brushed = hit.wallIdx;
      const pts: Vec3[] = Array.from(brushed, (i) => [P[3 * i], P[3 * i + 1], P[3 * i + 2]] as Vec3);
      const fit = fitInPlane(hit.fit.type === 'Langloch' ? 'Langloch' : 'Kreis', pts, bore.plane, false);
      onTop(fit.center, fit.radius ?? fit.width, 'brush');
      expect(brushed.length).toBeGreaterThan(30);
      const back = Uint32Array.from(brushed);
      expect(Array.from(back)).toEqual(Array.from(brushed));
      const nn = mesh.vertexNormals!;
      let side = 0;
      const pn = bore.plane.normal;
      for (const v of brushed) {
        const d = Math.abs(nn[3 * v] * pn[0] + nn[3 * v + 1] * pn[1] + nn[3 * v + 2] * pn[2]);
        if (d < 0.55) side++;
      }
      expect(side / brushed.length).toBeGreaterThan(0.9);
      console.log(`BRUSH n ${brushed.length} side ${side} z ${fit.center[2].toFixed(3)}`);
    });

    it('a plain top-face click stays a plane and finishes quickly', () => {
      const t0 = performance.now();
      const r = autoExtract(mesh, topo, top.tri, cen(top.tri), o, 400);
      const ms = performance.now() - t0;
      expect(r.fit.type, `n ${r.indices.length} z ${cen(top.tri)[2].toFixed(2)}`).toBe('Ebene');
      expect(Math.abs(r.fit.center[2] - top.z)).toBeLessThan(1);
      expect(ms).toBeLessThan(2000);
      console.log(`TOP ${ms.toFixed(0)} ms n ${r.indices.length} z ${r.fit.center[2].toFixed(3)}`);
    });
  });
}
