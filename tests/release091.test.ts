import { describe, expect, it } from 'vitest';
import { facesNear, nominalAtPointer, nominalFromCad, refitMeasuredCurve, type NominalFaceRef } from '../src/core/cadnominal';
import { fitOnAssignedPlane } from '../src/core/aux';
import { reextract } from '../src/core/reextract';
import { eye, icpPointToPlaneRaw } from '../src/core/align';
import { strideIndices } from '../src/core/subsample';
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
    const near = facesNear(faces, 10, point, 4);
    console.log(`cad nominal 3500 faces on a 14 m row: naive ~${naive.toFixed(0)} ms, indexed ${indexed.toFixed(1)} ms, near ${near.length}`);
    expect(hit?.id).toBe(10);
    expect(hit?.pick.fit.type).toBe('Kreis');
    expect(near.length).toBeLessThan(40);
    expect(indexed).toBeLessThan(Math.max(30, naive / 5));
  });

  it('keeps a 140 mm part’s search on the picked face, not the whole model', () => {
    const faces: NominalFaceRef[] = [];
    const span = 140;
    for (let i = 0; i < 3700; i++) {
      const x = (i % 62) * (span / 62);
      const y = Math.floor(i / 62) * (span / 60);
      faces.push({
        id: i,
        geom: {
          type: 'Ebene', origin: [x, y, 0], normal: [0, 0, 1], edges: [
            { kind: 'line', mid: [x, y, 0], a: [x - 1, y, 0], b: [x + 1, y, 0], length: 2 },
            { kind: 'circle', center: [x, y + 1, 0], normal: [0, 0, 1], radius: 0.8, mid: [x, y + 1, 0], length: 5 },
          ],
        },
      });
    }
    const id = 100;
    const origin = faces[id].geom!.origin;
    const t0 = performance.now();
    const near = facesNear(faces, id, origin, 3);
    const hit = nominalAtPointer(faces, id, [origin[0], origin[1] + 1, 0], 'auto', 3);
    const ms = performance.now() - t0;
    console.log(`cad nominal 3700 faces in 140 mm: ${ms.toFixed(1)} ms, near ${near.length}`);
    expect(near.length).toBeLessThan(150);
    expect(hit?.id).toBe(id);
    expect(ms).toBeLessThan(200);
  });
});

describe('2026.0.91b best fit', () => {
  it('takes a tenth of the points, not a voxel handful', () => {
    const n = 3_018_468;
    const pos = new Float32Array(n * 3);
    const ids = strideIndices(pos, 10)!;
    expect(ids.length).toBe(Math.round(n * 0.1));
  });

  /** Cylinder scan, 0.2 mm outside a CAD of several thousand face samples. Already pre-aligned. */
  function cylinderScan(n: number, radius: number, height: number): Float32Array {
    const xyz = new Float32Array(n * 3);
    const nx = Math.max(16, Math.round(Math.sqrt(n * 2 * Math.PI * radius / height)));
    const nz = Math.ceil(n / nx);
    for (let i = 0; i < n; i++) {
      const ang = ((i % nx) / nx) * Math.PI * 2;
      const z = (Math.floor(i / nx) / nz) * height;
      xyz[3 * i] = radius * Math.cos(ang) + 0.15;
      xyz[3 * i + 1] = radius * Math.sin(ang) - 0.08;
      xyz[3 * i + 2] = z + 0.05;
    }
    return xyz;
  }
  function cadFaces(samples: number, radius: number, height: number) {
    const out: { p: Vec3; n: Vec3 }[] = [];
    const nx = Math.max(8, Math.round(Math.sqrt(samples)));
    const nz = Math.ceil(samples / nx);
    for (let i = 0; i < samples; i++) {
      const ang = ((i % nx) / nx) * Math.PI * 2;
      const z = (Math.floor(i / nx) / nz) * height;
      out.push({ p: [radius * Math.cos(ang), radius * Math.sin(ang), z], n: [Math.cos(ang), Math.sin(ang), 0] });
    }
    return out;
  }

  it('fits a 3M-point curved scan at 10 % and at 100 %', async () => {
    const n = 3_000_000;
    const src = cylinderScan(n, 40, 80);
    const tgt = cadFaces(4000, 40, 80);
    const ten = strideIndices(src, 10)!;
    expect(ten.length).toBe(Math.round(n * 0.1));
    const t0 = performance.now();
    const a = await icpPointToPlaneRaw(src, ten, eye(), tgt, { maxDist: 1.5, iters: 6 }, () => false);
    const ms10 = performance.now() - t0;
    const t1 = performance.now();
    const b = await icpPointToPlaneRaw(src, null, eye(), tgt, { maxDist: 1.5, iters: 6 }, () => false);
    const ms100 = performance.now() - t1;
    console.log(`curved best fit 3M / 4000 faces: 10% ${ten.length} pts ${ms10.toFixed(0)} ms rms ${a.rms.toFixed(4)}; 100% ${ms100.toFixed(0)} ms rms ${b.rms.toFixed(4)}`);
    expect(a.rms).toBeLessThan(0.05);
    expect(b.rms).toBeLessThan(0.05);
    expect(ms10).toBeLessThan(3000);
    expect(ms100).toBeLessThan(20000);
  }, 40000);
});
