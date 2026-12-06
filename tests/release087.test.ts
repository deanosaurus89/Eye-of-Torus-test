import { describe, expect, it } from 'vitest';
import { averageDistances, averageDistancesAt } from '../src/core/colormap';
import { radiusGap } from '../src/core/cadnominal';
import { weld } from '../src/core/mesh';
import { sameSurfaceIds } from '../src/core/cadjoin';
import { icpPointToPlane } from '../src/core/align';
import type { FitResult } from '../src/core/fit';

describe('2026.0.87 large-model paths', () => {
  it('smooths from a flat position buffer the same way as from points', () => {
    const pts: [number, number, number][] = [[0, 0, 0], [0.4, 0, 0], [5, 0, 0]];
    const dist = new Float32Array([0, 4, 0]);
    const pos = new Float32Array([0, 0, 0, 0.4, 0, 0, 5, 0, 0]);
    const a = averageDistances(pts, dist, 1);
    const b = averageDistancesAt(pos, dist, 1);
    expect(b[1]).toBeGreaterThan(b[0]);
    expect(b[1]).toBeLessThan(4);
    expect(b[2]).toBeCloseTo(0, 5);
    expect(b[0]).toBeCloseTo(a[0], 5);
  });

  it('warns when a circle radius leaves the nominal', () => {
    expect(radiusGap(6.02, 8.11)).toBeGreaterThan(0.5);
    expect(radiusGap(6.02, 6.1)).toBeNull();
    expect(radiusGap(undefined, 4)).toBeNull();
  });

  it('welds a repeated vertex without string keys', () => {
    const tri = new Float32Array([
      0, 0, 0, 1, 0, 0, 0, 1, 0,
      0, 0, 0, 0, 1, 0, 1, 1, 0,
    ]);
    const w = weld(tri, 1e-5);
    expect(w.positions.length / 3).toBe(4);
    expect(w.indices[0]).toBe(w.indices[3]);
  });

  it('still joins two adjacent cylinder halves inside the time budget', () => {
    const fit: FitResult = { type: 'Zylinder', center: [0, 0, 0], normal: [0, 0, 1], radius: 8, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 };
    const arc = (a0: number, a1: number) => {
      const pts: [number, number, number][] = [];
      for (let i = 0; i <= 8; i++) {
        const a = a0 + (a1 - a0) * i / 8;
        pts.push([8 * Math.cos(a), 8 * Math.sin(a), 0]);
      }
      return pts;
    };
    const faces = [
      { id: 1, samples: arc(0, Math.PI), geom: { type: 'Zylinder' as const, origin: [0, 0, 0] as [number, number, number], normal: [0, 0, 1] as [number, number, number], radius: 8, t0: -1, t1: 1, edges: [] } },
      { id: 2, samples: arc(Math.PI, 2 * Math.PI), geom: { type: 'Zylinder' as const, origin: [0, 0, 0] as [number, number, number], normal: [0, 0, 1] as [number, number, number], radius: 8, t0: -1, t1: 1, edges: [] } },
    ];
    expect(sameSurfaceIds(faces, 1, fit, false, 50).slice().sort((a, b) => a - b)).toEqual([1, 2]);
  });

  it('fits a shifted cloud without scanning every target point', () => {
    const src: [number, number, number][] = [];
    const tgt: { p: [number, number, number]; n: [number, number, number] }[] = [];
    for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) {
      src.push([i, j, 0]);
      tgt.push({ p: [i + 2, j, 0.2], n: [0, 0, 1] });
    }
    const r = icpPointToPlane(src, tgt, { maxDist: 5, iters: 8 });
    expect(r.n).toBeGreaterThan(100);
    expect(r.rms).toBeLessThan(0.5);
  });
});
