import { describe, expect, it } from 'vitest';
import { averageDistances, colorOf, deviationHistogram, distributionCurve } from '../src/core/colormap';
import type { Vec3 } from '../src/core/linalg';

describe('color map reads the same deviation it draws', () => {
  it('puts a positive mean on the positive side of the histogram and in the red ramp', () => {
    const values = new Float32Array([0.2, 0.4, 0.5, 0.36, 0.8, 1.1, -0.05]);
    const hist = deviationHistogram(values, -2, 2, 8);
    const neg = hist.bins.slice(0, 4).reduce((s, v) => s + v, 0);
    const pos = hist.bins.slice(4).reduce((s, v) => s + v, 0);
    expect(pos).toBeGreaterThan(neg);
    const mean = values.reduce((s, v) => s + v, 0) / values.length;
    const rgb = colorOf(mean, -2, 2, 0.1, { ends: 'limits' })!;
    expect(rgb[0]).toBeGreaterThan(rgb[2]);
    const curve = distributionCurve(hist.bins);
    expect(curve.length).toBe(hist.bins.length);
    expect(curve.some((v, i) => v > 0 && hist.bins[i] > 0)).toBe(true);
  });

  it('recolours when Min and Max change, without touching the distances', () => {
    const inside = colorOf(1.5, -2, 2, 0.1, { ends: 'limits', over: '#ff0000' })!;
    const past = colorOf(1.5, -1, 1, 0.1, { ends: 'limits', over: '#ff0000' })!;
    expect(past[0]).toBeCloseTo(1, 5);
    expect(inside[0]).toBeLessThan(past[0]);
  });
});

describe('neighbourhood average is per vertex', () => {
  it('does not paint a constant block around a spike', () => {
    const pts: Vec3[] = [];
    const raw = new Float32Array(11 * 11);
    let i = 0;
    for (let x = 0; x < 11; x++) for (let y = 0; y < 11; y++) {
      pts.push([x, y, 0]);
      raw[i++] = x === 5 && y === 5 ? 4 : 0;
    }
    const smooth = averageDistances(pts, raw, 4);
    const at = (x: number, y: number) => smooth[x * 11 + y];
    expect(at(5, 5)).toBeGreaterThan(at(6, 5));
    expect(at(6, 5)).toBeGreaterThan(at(8, 5));
    expect(new Set([at(5, 5), at(6, 5), at(7, 5)].map((v) => v.toFixed(4))).size).toBe(3);
  });

  it('keeps a smooth ramp from turning into cell-sized steps', () => {
    const pts: Vec3[] = [];
    const raw = new Float32Array(8 * 2);
    let i = 0;
    for (let x = 0; x < 8; x++) for (let y = 0; y < 2; y++) {
      pts.push([x, y, 0]);
      raw[i++] = x * 0.25;
    }
    const smooth = averageDistances(pts, raw, 3);
    expect(smooth[0]).toBeLessThan(smooth[2]);
    expect(smooth[2]).toBeLessThan(smooth[6]);
    expect(Math.abs(smooth[0] - smooth[2])).toBeGreaterThan(0.05);
  });
});
