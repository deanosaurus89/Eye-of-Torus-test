import { describe, expect, it } from 'vitest';
import { nominalAtPointer, nominalFromCad, refitMeasuredCurve, type NominalFaceRef } from '../src/core/cadnominal';
import { fitOnAssignedPlane } from '../src/core/aux';
import { reextract } from '../src/core/reextract';
import { icpPointToPlaneRaw } from '../src/core/align';
import { eye } from '../src/core/align';
import { dot, sub, unit, type Vec3 } from '../src/core/linalg';
import type { FitResult } from '../src/core/fit';

const Z = { rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 };
function plane(normal: Vec3, center: Vec3 = [0, 0, 0]): FitResult {
  return { type: 'Ebene', center, normal: unit(normal), ...Z };
}
function onPlane(height: number): boolean {
  return Math.abs(height) < 1e-4;
}

describe('2026.0.91 auxiliary plane', () => {
  const tilt = plane([0, 3, 4], [0, 0, 2]);
  const circle: Vec3[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    circle.push([10 * Math.cos(a), 10 * Math.sin(a), 0]);
  }
  const slot: Vec3[] = [[-8, -3, 0], [8, -3, 0], [8, 3, 0], [-8, 3, 0], [-6, 0, 0], [6, 0, 0], [0, -2, 0], [0, 2, 0]];
  const line: Vec3[] = [[0, 0, 0], [10, 0, 1], [20, 0, -1], [30, 0, 0.5]];

  it('fits a circle in the selected plane', () => {
    const fit = fitOnAssignedPlane('Kreis', circle, tilt);
    expect(Math.abs(dot(unit(fit.normal), tilt.normal))).toBeGreaterThan(0.99);
    expect(onPlane(dot(sub(fit.center, tilt.center), tilt.normal))).toBe(true);
  });

  it('fits a slot in the selected plane', () => {
    const fit = fitOnAssignedPlane('Langloch', slot, tilt);
    expect(Math.abs(dot(unit(fit.normal), tilt.normal))).toBeGreaterThan(0.99);
    expect(onPlane(dot(sub(fit.center, tilt.center), tilt.normal))).toBe(true);
  });

  it('fits a line in the selected plane', () => {
    const fit = fitOnAssignedPlane('Linie', line, tilt);
    expect(Math.abs(dot(unit(fit.normal), unit(sub(line[line.length - 1], line[0]))))).toBeGreaterThan(0.9);
    expect(onPlane(dot(sub(fit.center, tilt.center), tilt.normal))).toBe(true);
  });

  it('fits a polyline in the selected plane', () => {
    const nominal: FitResult = { type: 'Linienzug', center: [15, 0, 0], normal: [1, 0, 0], pts: line, ...Z };
    const fit = refitMeasuredCurve(nominal, line, tilt);
    expect(fit.type).toBe('Linienzug');
    expect(onPlane(dot(sub(fit.center, tilt.center), tilt.normal))).toBe(true);
  });

  it('re-extracts a circle onto the auxiliary plane', () => {
    const n = 24;
    const pos = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      pos[3 * i] = 6 * Math.cos(a);
      pos[3 * i + 1] = 6 * Math.sin(a);
      pos[3 * i + 2] = 0;
    }
    const fit0: FitResult = { type: 'Kreis', center: [0, 0, 0], normal: [0, 0, 1], radius: 6, ...Z };
    const got = reextract(fit0, pos, null, new Uint32Array(0), { maxDist: 8, sigma: 0, sigmaOn: false, maxAngleDeg: 90, angleOn: false, margin: 0, iterations: 1, fill: false, pointBound: false, frozen: null, frozenIdx: null }, [[0, 6, 0]], null, tilt);
    expect(Math.abs(dot(unit(got.fit.normal), tilt.normal))).toBeGreaterThan(0.99);
    expect(onPlane(dot(sub(got.fit.center, tilt.center), tilt.normal))).toBe(true);
  });
});

describe('2026.0.91 CAD nominal on a large model', () => {
  it('finds the nearby face without scanning every face', () => {
    const faces: NominalFaceRef[] = [];
    for (let i = 0; i < 3500; i++) {
      const x = i * 4;
      faces.push({
        id: i,
        geom: {
          type: 'Ebene', origin: [x, 0, 0], normal: [0, 0, 1], edges: [
            { kind: 'line', mid: [x, 0, 0], a: [x, -1, 0], b: [x, 1, 0], length: 2 },
            { kind: 'circle', center: [x, 3, 0], normal: [0, 0, 1], radius: 1.2, mid: [x, 3, 0], length: 7 },
          ],
        },
      });
    }
    const point: Vec3 = [40, 3, 0];
    const t0 = performance.now();
    for (let k = 0; k < 20; k++) nominalFromCad(faces[k].geom!, point, 'auto', 4);
    const sample = performance.now() - t0;
    const naive = sample / 20 * 3500;
    const t1 = performance.now();
    const hit = nominalAtPointer(faces, 10, point, 'auto', 4);
    const indexed = performance.now() - t1;
    console.log(`cad nominal 3500 faces: naive ~${naive.toFixed(0)} ms, indexed ${indexed.toFixed(1)} ms`);
    expect(hit?.id).toBe(10);
    expect(hit?.pick.fit.type).toBe('Kreis');
    expect(indexed).toBeLessThan(Math.max(30, naive / 5));
  });
});

describe('2026.0.91 best fit', () => {
  function cloud(n: number, z: number): Float32Array {
    const side = Math.ceil(Math.sqrt(n));
    const xyz = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      xyz[3 * i] = (i % side) * 0.15;
      xyz[3 * i + 1] = Math.floor(i / side) * 0.15;
      xyz[3 * i + 2] = z;
    }
    return xyz;
  }
  function target(src: Float32Array, keep: number) {
    const n = src.length / 3;
    const step = Math.max(1, Math.floor(n / keep));
    const out: { p: Vec3; n: Vec3 }[] = [];
    for (let i = 0; i < n; i += step) out.push({ p: [src[3 * i], src[3 * i + 1], 0], n: [0, 0, 1] });
    return out;
  }

  it('fits 600k points from the current pose in a few seconds', async () => {
    const src = cloud(600_000, 0.2);
    const tgt = target(src, 8000);
    const t0 = performance.now();
    const r = await icpPointToPlaneRaw(src, null, eye(), tgt, { maxDist: 2, iters: 6 }, () => false);
    const ms = performance.now() - t0;
    console.log(`best fit 600k: ${ms.toFixed(0)} ms, rms ${r.rms.toFixed(4)}, n ${r.n}`);
    expect(r.n).toBeGreaterThan(1000);
    expect(r.rms).toBeLessThan(0.05);
    expect(ms).toBeLessThan(5000);
  }, 20000);

  it('fits 6M points from the current pose in under 20 seconds', async () => {
    const src = cloud(6_000_000, 0.2);
    const tgt = target(src, 12000);
    const t0 = performance.now();
    const r = await icpPointToPlaneRaw(src, null, eye(), tgt, { maxDist: 2, iters: 6 }, () => false);
    const ms = performance.now() - t0;
    console.log(`best fit 6M: ${ms.toFixed(0)} ms, rms ${r.rms.toFixed(4)}, n ${r.n}`);
    expect(r.n).toBeGreaterThan(1000);
    expect(r.rms).toBeLessThan(0.05);
    expect(ms).toBeLessThan(20000);
  }, 40000);
});
