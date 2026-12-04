import { describe, expect, it } from 'vitest';
import { averageDistances, colorOf, deviationHistogram } from '../src/core/colormap';
import { distanceToNominal, pointsNearNominal, refitMeasuredCurve } from '../src/core/cadnominal';
import type { Vec3 } from '../src/core/linalg';

const Z = { rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 };

describe('support plane stays on the nominal', () => {
  it('ignores points at the moved measured position and projects the rest', () => {
    const nominal = { type: 'Kreis' as const, center: [0, 0, 0] as Vec3, normal: [0, 0, 1] as Vec3, radius: 4, ...Z };
    const near: Vec3[] = [];
    const moved: Vec3[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      near.push([4 * Math.cos(a), 4 * Math.sin(a), 0.2]);
      moved.push([4 * Math.cos(a), 4 * Math.sin(a), 10]);
    }
    expect(distanceToNominal(nominal, near[0])).toBeLessThan(0.3);
    expect(distanceToNominal(nominal, moved[0])).toBeGreaterThan(9);
    const kept = pointsNearNominal(nominal, near.concat(moved), 1);
    expect(kept.length).toBe(near.length);
    const fit = refitMeasuredCurve(nominal, kept, null);
    expect(fit.radius).toBeGreaterThan(3.8);
    expect(fit.radius).toBeLessThan(4.2);
    expect(Math.abs(fit.center[2] - 0.2)).toBeLessThan(0.05);
  });
});

describe('color scale', () => {
  it('puts out-of-range values in the end boxes and can hide them', () => {
    const black = colorOf(-4, -3, 3, 0.1, { fixed: 3, under: 'black', over: 'yellow' })!;
    const yellow = colorOf(4, -3, 3, 0.1, { fixed: 3, under: 'black', over: 'yellow' })!;
    expect(black[0]).toBeLessThan(0.2);
    expect(yellow[0]).toBeGreaterThan(0.8);
    expect(yellow[1]).toBeGreaterThan(0.7);
    expect(colorOf(4, -3, 3, 0.1, { fixed: 3, under: 'hide', over: 'hide' })).toBeNull();
    expect(colorOf(0.05, -3, 3, 0.1, { fixed: 3 })![1]).toBeGreaterThan(0.5);
  });

  it('counts the share of points in each range, including the two ends', () => {
    const dist = new Float32Array([-5, -1, -0.2, 0, 0.2, 1, 5]);
    const h = deviationHistogram(dist, -2, 2, 4);
    expect(h.n).toBe(7);
    expect(h.under).toBeCloseTo(100 / 7, 5);
    expect(h.over).toBeCloseTo(100 / 7, 5);
    expect(h.bins.reduce((s, v) => s + v, 0) + h.under + h.over).toBeCloseTo(100, 5);
  });

  it('averages a spike with its neighbours', () => {
    const pts: Vec3[] = [[0, 0, 0], [0.4, 0, 0], [5, 0, 0]];
    const dist = new Float32Array([0, 4, 0]);
    const smooth = averageDistances(pts, dist, 1);
    expect(smooth[0]).toBeGreaterThan(0);
    expect(smooth[1]).toBeGreaterThan(smooth[0]);
    expect(smooth[1]).toBeLessThan(4);
    expect(smooth[2]).toBeCloseTo(0, 5);
  });
});
