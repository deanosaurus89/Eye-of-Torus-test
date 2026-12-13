import { describe, expect, it } from 'vitest';
import { buildKdTree3, KdQuery3 } from '../src/core/kdtree3';
import { buildCadBvh, cloneSerializedCadBvh, deserializeCadBvh, serializeCadBvh, writeBvhDistances } from '../src/core/cmapfast';
import { COLOR_SCALES, scaleColor, signedDistances, writeScaleColors, type Tri } from '../src/core/colormap';
import { inFaceTrim, inFaceTrimXYZ, prepareFaceTrim } from '../src/core/trimface';
import type { FitResult } from '../src/core/fit';
import type { Vec3 } from '../src/core/linalg';

describe('performance engine mathematical exactness', () => {
  it('KdTree3 matches brute-force exact nearest neighbor on clustered 3D points', () => {
    const n = 2500;
    const P = new Float32Array(n * 3);
    const N = new Float32Array(n * 3);
    let seed = 1337;
    const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 0xffffffff; };
    for (let i = 0; i < n; i++) {
      // Mix tight clusters (fillet-like) with wide spread
      const cluster = i % 5 === 0 ? 0.5 : 80;
      P[3 * i] = (rnd() - 0.5) * cluster;
      P[3 * i + 1] = (rnd() - 0.5) * cluster;
      P[3 * i + 2] = (rnd() - 0.5) * cluster;
      N[3 * i] = rnd() - 0.5;
      N[3 * i + 1] = rnd() - 0.5;
      N[3 * i + 2] = 1;
    }
    const tree = buildKdTree3(P, N, n);
    const q = new KdQuery3();
    let hint = -1;
    for (let k = 0; k < 400; k++) {
      const px = (rnd() - 0.5) * 90;
      const py = (rnd() - 0.5) * 90;
      const pz = (rnd() - 0.5) * 90;
      const maxD = k % 3 === 0 ? 3 : 25;
      const maxD2 = maxD * maxD;
      let bfD2 = maxD2;
      let bfFound = false;
      for (let i = 0; i < n; i++) {
        const dx = px - P[3 * i], dy = py - P[3 * i + 1], dz = pz - P[3 * i + 2];
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 <= bfD2) { bfD2 = d2; bfFound = true; }
      }
      const bi = q.nearest(tree, px, py, pz, maxD2, hint);
      if (bi >= 0) hint = bi;
      expect(bi >= 0).toBe(bfFound);
      if (bfFound) {
        expect(Math.abs(q.lastDist2 - bfD2)).toBeLessThan(1e-4);
        const nx = tree.N[3 * bi], ny = tree.N[3 * bi + 1], nz = tree.N[3 * bi + 2];
        expect(Math.abs(Math.hypot(nx, ny, nz) - 1)).toBeLessThan(1e-5);
      }
    }
  });

  it('direct BVH traversal and serialized BVH match brute-force signedDistances', () => {
    const tris: Tri[] = [];
    const pos: number[] = [];
    const ix: number[] = [];
    for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
      const b = pos.length / 3;
      const z0 = Math.sin(x * 0.4) * 0.5;
      const z1 = Math.sin((x + 1) * 0.4) * 0.5;
      pos.push(x, y, z0, x + 1, y, z1, x, y + 1, z0);
      ix.push(b, b + 1, b + 2);
      tris.push({ a: [x, y, z0], b: [x + 1, y, z1], c: [x, y + 1, z0] });
    }
    const mesh = { positions: new Float32Array(pos), indices: new Uint32Array(ix) };
    const bvh = buildCadBvh(mesh);
    const ser = serializeCadBvh(bvh, true);
    const { copy: cloned } = cloneSerializedCadBvh(ser);
    expect((cloned as { version?: number }).version).toBe((ser as { version?: number }).version);
    const deser = deserializeCadBvh(cloned, mesh);

    const nPts = 600;
    const ptsF = new Float32Array(nPts * 3);
    const ptsV: Vec3[] = [];
    for (let i = 0; i < nPts; i++) {
      const x = (i % 30) * 0.45 - 0.5;
      const y = Math.floor(i / 30) * 0.65 - 0.5;
      const z = ((i % 11) - 5) * 0.35;
      ptsF[3 * i] = x; ptsF[3 * i + 1] = y; ptsF[3 * i + 2] = z;
      ptsV.push([x, y, z]);
    }
    const ref = signedDistances(ptsV, tris, 2.5);
    const out1 = new Float32Array(nPts);
    const out2 = new Float32Array(nPts);
    writeBvhDistances(ptsF, bvh, mesh, 2.5, out1);
    writeBvhDistances(ptsF, deser, mesh, 2.5, out2);

    for (let i = 0; i < nPts; i++) {
      if (!Number.isFinite(ref[i])) {
        expect(Number.isFinite(out1[i])).toBe(false);
        expect(Number.isFinite(out2[i])).toBe(false);
      } else {
        expect(Math.abs(out1[i] - ref[i])).toBeLessThan(1e-4);
        expect(Math.abs(out2[i] - out1[i])).toBeLessThan(1e-6);
      }
    }
  });

  it('writeScaleColors matches scaleColor across every scale and option', () => {
    const dist = new Float32Array([-2.5, -1.0, -0.5, -0.05, 0, 0.08, 0.4, 1.0, 2.5, Number.NaN]);
    for (const sc of COLOR_SCALES) {
      for (const steps of [0, 6]) {
        const opt = { under: '#112233', over: 'yellow' as const, steps, ends: 'limits' as const };
        const buf = new Float32Array(dist.length * 3).fill(0.5);
        writeScaleColors(buf, dist, sc.id, -1.2, 1.2, 0.1, opt);
        for (let i = 0; i < dist.length; i++) {
          const ref = scaleColor(sc.id, dist[i], -1.2, 1.2, 0.1, opt);
          if (!ref) {
            expect(buf[3 * i]).toBeCloseTo(0.5, 5);
          } else {
            expect(buf[3 * i]).toBeCloseTo(ref[0], 5);
            expect(buf[3 * i + 1]).toBeCloseTo(ref[1], 5);
            expect(buf[3 * i + 2]).toBeCloseTo(ref[2], 5);
          }
        }
      }
    }
  });

  it('inFaceTrimXYZ matches polygon trim with outer ring, hole, and margin', () => {
    const fit: FitResult = { type: 'Ebene', center: [0, 0, 0], normal: [0, 0, 1], rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 0 };
    const outer: Vec3[] = [[-10, -10, 0], [10, -10, 0], [10, 10, 0], [-10, 10, 0]];
    const hole: Vec3[] = [[-2, -2, 0], [2, -2, 0], [2, 2, 0], [-2, 2, 0]];
    const trim = prepareFaceTrim(fit, [outer, hole]);
    expect(inFaceTrimXYZ(trim, 5, 5, 0.2, 1, 0)).toBe(true);
    expect(inFaceTrimXYZ(trim, 0, 0, 0.2, 1, 0)).toBe(false); // inside hole
    expect(inFaceTrimXYZ(trim, 12, 0, 0.2, 1, 0)).toBe(false); // outside outer
    expect(inFaceTrimXYZ(trim, 9.5, 0, 0.2, 1, 1)).toBe(false); // within margin of outer edge
    expect(inFaceTrimXYZ(trim, 5, 5, 0.2, 1, 1)).toBe(true);
    expect(inFaceTrim(trim, [5, 5, 0.2], 1, 1)).toBe(true);
  });
});
