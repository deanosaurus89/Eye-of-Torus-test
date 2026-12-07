import { describe, expect, it } from 'vitest';
import { averageDistances, averageDistancesAt, colorMapPayload } from '../src/core/colormap';
import { lookupTrim } from '../src/core/trimcache';
import { curvePointOk, radiusGap, sizedSearchDist } from '../src/core/cadnominal';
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

  it('warns when a fitted radius leaves the nominal', () => {
    expect(radiusGap(6.02, 8.11)).toBeGreaterThan(0.5);
    expect(radiusGap(0.3, 1.04)).toBeGreaterThan(0.3);
    expect(radiusGap(8.5, 9.15)).toBeGreaterThan(0.5);
    expect(radiusGap(6.02, 6.1)).toBeNull();
    expect(sizedSearchDist(0.3, 2)).toBeLessThan(0.6);
    expect(sizedSearchDist(31, 2)).toBeLessThanOrEqual(2);
    expect(sizedSearchDist(31, 2)).toBeGreaterThan(0.15);
    expect(sizedSearchDist(31, 2)).toBeLessThanOrEqual(0.35);
  });

  it('keeps a point on a narrow arc when the normal faces the other way', () => {
    const circle: FitResult = { type: 'Kreis', center: [0, 0, 0], normal: [0, 0, 1], radius: 31, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 };
    const onArc: [number, number, number] = [31, 0, 0.2];
    const opt = { maxDist: 2, band: 2, ring: 2, maxAngleDeg: 35, orient: 'inner' as const };
    expect(curvePointOk(circle, onArc, [1, 0, 0], opt)).toBe(false);
    expect(curvePointOk(circle, onArc, [1, 0, 0], { ...opt, ignoreSide: true })).toBe(true);
  });

  it('does not re-trim when only the alignment changes', () => {
    const memo = new Map();
    const spec = { cad: 'cad-1', indices: 40, seals: 0, zone: 'points' };
    let builds = 0;
    const build = () => { builds++; return { tri: new Float32Array([0, 0, 0]), edges: new Float32Array([1, 0, 0, 0, 1, 0]) }; };
    const eye = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const shift = (x: number) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, 0, 1];
    lookupTrim(memo, 3, spec, eye, build);
    const moved = lookupTrim(memo, 3, spec, shift(5), build);
    expect(moved.tri[0]).toBeCloseTo(5);
    const again = lookupTrim(memo, 3, spec, shift(-2), build);
    expect(builds).toBe(1);
    expect(again.tri[0]).toBeCloseTo(-2);
    lookupTrim(memo, 3, { ...spec, zone: 'geom' }, shift(-2), build);
    expect(builds).toBe(2);
  });

  it('autosave omits derived colour-map distances', () => {
    const dist = new Float32Array(3_000_000);
    dist[0] = 1.25;
    const map = { id: 1, name: 'Map', visible: true, maxDist: 3, tol: 0.1, vmin: -1, vmax: 1, scale: 'classic', dist };
    const t = performance.now();
    const rows = colorMapPayload([map]);
    expect(performance.now() - t).toBeLessThan(100);
    expect(rows).toEqual([{ id: 1, name: 'Map', visible: true, maxDist: 3, tol: 0.1, vmin: -1, vmax: 1, scale: 'classic' }]);
    expect('dist' in rows[0]).toBe(false);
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
