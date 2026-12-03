import { describe, expect, it } from 'vitest';
import { eye, featureBestFit, frame321, icpPointToPlane, kabsch, transformDir, transformPoint, type FrameEl, type Mat4 } from '../src/core/align';
import { sameSurfaceIds } from '../src/core/cadjoin';
import { cappedEdgeTol, nominalAtPointer } from '../src/core/cadnominal';
import { PICK_NEED, pickGuide, slotFromPicks } from '../src/core/pickfit';
import type { CadAnalytic } from '../src/cad/analytic';
import type { FitResult } from '../src/core/fit';
import type { Vec3 } from '../src/core/linalg';

const Z = { rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 4 };

describe('slot and polyline picks', () => {
  it('builds a slot from two sides and two end tips', () => {
    expect(PICK_NEED.Langloch).toBe(6);
    expect(pickGuide('Langloch', 1)).toContain('straight side');
    const fit = slotFromPicks([
      [0, 0, 0], [10, 0, 0],
      [0, 4, 0], [10, 4, 0],
      [0, 2, 0], [20, 2, 0],
    ]);
    expect(fit.type).toBe('Langloch');
    expect(fit.width).toBeCloseTo(4, 5);
    expect(fit.radius).toBeCloseTo(2, 5);
    expect(fit.length).toBeCloseTo(20, 5);
    expect(fit.center[0]).toBeCloseTo(10, 5);
    expect(fit.center[1]).toBeCloseTo(2, 5);
  });

  it('a polyline is vertices in order and finishes from two points', () => {
    expect(PICK_NEED.Linienzug).toBe(2);
    expect(pickGuide('Linienzug', 3)).toContain('Finish');
    expect(pickGuide('Linienzug', 3)).toContain('3');
  });
});

describe('same analytic surface', () => {
  it('a click on one cylinder half includes the coaxial half and not a second bore', () => {
    const fit = { type: 'Zylinder', center: [0, 0, 10], normal: [0, 0, 1], radius: 8, length: 10, ...Z } as FitResult;
    const seam: Vec3[] = [[8, 0, 10], [0, 8, 10], [-8, 0, 10]];
    const wall = (id: number, origin: Vec3, samples: Vec3[], radius = 8) => ({
      id, samples, geom: { type: 'Zylinder' as const, origin, normal: [0, 0, 1] as Vec3, radius, edges: [] },
    });
    const ids = sameSurfaceIds([
      wall(1, [0, 0, 5], [...seam, [8, 0, 2]]),
      wall(2, [0, 0, 15], [...seam, [8, 0, 18]]),
      wall(3, [40, 0, 10], [[48, 0, 10], [40, 8, 10]]),
    ], 1, fit);
    expect(ids.slice().sort((a, b) => a - b)).toEqual([1, 2]);
  });
});

describe('auto curve window', () => {
  it('gives a circular edge a wider screen window than the middle of the face', () => {
    expect(cappedEdgeTol(4, 20, true)).toBeGreaterThan(cappedEdgeTol(4, 20, false));
    const edge: CadAnalytic = {
      type: 'Ebene', origin: [0, 0, 0], normal: [0, 0, 1], edges: [
        { kind: 'circle', mid: [10, 0, 0], length: 60, center: [0, 0, 0], normal: [0, 0, 1], radius: 10 },
      ],
    };
    const near: Vec3 = [11.5, 0, 0];
    const tight = nominalAtPointer([{ id: 1, geom: edge }], 1, near, 'auto', 1);
    const wide = nominalAtPointer([{ id: 1, geom: edge }], 1, near, 'auto', 2);
    expect(tight?.pick.fit.type).not.toBe('Kreis');
    expect(wide?.pick.fit.type).toBe('Kreis');
  });
});

function boxCloud() {
  const src: Vec3[] = [];
  const tgt: { p: Vec3; n: Vec3 }[] = [];
  const faces: { o: Vec3; n: Vec3 }[] = [
    { o: [5, 0, 0], n: [1, 0, 0] }, { o: [-5, 0, 0], n: [-1, 0, 0] },
    { o: [0, 5, 0], n: [0, 1, 0] }, { o: [0, -5, 0], n: [0, -1, 0] },
    { o: [0, 0, 5], n: [0, 0, 1] }, { o: [0, 0, -5], n: [0, 0, -1] },
  ];
  for (const f of faces) {
    const u: Vec3 = Math.abs(f.n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    const v: Vec3 = [f.n[1] * u[2] - f.n[2] * u[1], f.n[2] * u[0] - f.n[0] * u[2], f.n[0] * u[1] - f.n[1] * u[0]];
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
      src.push([f.o[0] + u[0] * i + v[0] * j, f.o[1] + u[1] * i + v[1] * j, f.o[2] + u[2] * i + v[2] * j]);
    }
  }
  return { src, faces, tgt };
}

describe('alignment math', () => {
  it('Kabsch recovers a rotation and a translation', () => {
    const c = Math.cos(0.4), s = Math.sin(0.4);
    const T: Mat4 = [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 4, -3, 2, 1];
    const src: Vec3[] = [[0, 0, 0], [10, 0, 0], [0, 6, 0], [0, 0, 4], [3, 2, 1]];
    const dst = src.map((p) => transformPoint(T, p));
    const M = kabsch(src, dst);
    for (const p of src) {
      const q = transformPoint(M, p);
      const d = dst[src.indexOf(p)];
      expect(Math.hypot(q[0] - d[0], q[1] - d[1], q[2] - d[2])).toBeLessThan(1e-6);
    }
  });

  it('point-to-plane ICP recovers a known rigid move of a box, with a little noise', () => {
    const c = Math.cos(0.2), s = Math.sin(0.2);
    const T: Mat4 = [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 3, -2, 1.5, 1];
    const { src } = boxCloud();
    const tgt = src.map((p, i) => {
      const n = [0, 0, 0] as Vec3;
      if (Math.abs(Math.abs(p[0]) - 5) < 0.1) n[0] = Math.sign(p[0]);
      else if (Math.abs(Math.abs(p[1]) - 5) < 0.1) n[1] = Math.sign(p[1]);
      else n[2] = Math.sign(p[2]);
      const noise = ((i % 5) - 2) * 0.01;
      const q = transformPoint(T, p);
      return { p: [q[0] + noise, q[1], q[2]] as Vec3, n: transformDir(T, n) };
    });
    const r = icpPointToPlane(src, tgt, { maxDist: 8, iters: 30 });
    expect(r.n).toBeGreaterThan(20);
    expect(r.rms).toBeLessThan(0.05);
    const probe = transformPoint(r.matrix, [1, 2, 3]);
    const want = transformPoint(T, [1, 2, 3]);
    expect(Math.hypot(probe[0] - want[0], probe[1] - want[1], probe[2] - want[2])).toBeLessThan(0.15);
  });

  it('3-2-1 carries a shifted frame onto the nominal frame', () => {
    const actual: [FrameEl, FrameEl, FrameEl] = [
      { kind: 'plane', origin: [0, 0, 2], dir: [0, 0, 1] },
      { kind: 'plane', origin: [3, 0, 0], dir: [1, 0, 0] },
      { kind: 'point', origin: [0, 4, 0], dir: [0, 1, 0] },
    ];
    const nominal: [FrameEl, FrameEl, FrameEl] = [
      { kind: 'plane', origin: [0, 0, 0], dir: [0, 0, 1] },
      { kind: 'plane', origin: [0, 0, 0], dir: [1, 0, 0] },
      { kind: 'point', origin: [0, 0, 0], dir: [0, 1, 0] },
    ];
    const M = frame321(actual, nominal);
    const o = transformPoint(M, [3, 4, 2]);
    expect(Math.hypot(o[0], o[1], o[2])).toBeLessThan(1e-6);
    expect(transformDir(M, [0, 0, 1])[2]).toBeCloseTo(1, 5);
  });

  it('feature best-fit reports a residual per pair and lands the centers', () => {
    const shift = (p: Vec3): Vec3 => [p[0] + 5, p[1] - 1, p[2] + 2];
    const nominal = [
      { name: 'A', center: [0, 0, 0] as Vec3 },
      { name: 'B', center: [10, 0, 0] as Vec3 },
      { name: 'C', center: [0, 8, 0] as Vec3 },
    ];
    const actual = nominal.map((f) => ({ name: f.name, center: shift(f.center) }));
    const r = featureBestFit(actual, nominal);
    expect(r.residuals).toHaveLength(3);
    for (const e of r.residuals) expect(e.residual).toBeLessThan(1e-6);
    expect(transformPoint(r.matrix, actual[0].center)[0]).toBeCloseTo(0, 4);
    expect(eye()[0]).toBe(1);
  });
});
