// 2026.0.63: arrowheads sit on the witness intersections, and a tilted 3D distance has no leftover overhang.
import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../src/core/linalg';
import { add, dot, norm, scale, sub } from '../src/core/linalg';
import { buildProjectedDim } from '../src/core/dimplane';
import { DIM_ARROW, arcDrawRange, arrowTips, dimensionLine, extendLineEnds } from '../src/core/dimplace';

const distToSeg = (p: Vec3, a: Vec3, b: Vec3) => {
  const ab = sub(b, a);
  const L2 = dot(ab, ab);
  const t = L2 < 1e-12 ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), ab) / L2));
  return norm(sub(p, add(a, scale(ab, t))));
};

describe('2026.0.63 arrowheads meet the witnesses', () => {
  const tilted = () => {
    const meas1: Vec3 = [0, 0, 0];
    const meas2: Vec3 = [20, 12, 8];
    const L = Math.hypot(20, 12, 8);
    const u: Vec3 = [20 / L, 12 / L, 8 / L];
    return buildProjectedDim(meas1, meas2, meas1, meas2, u, L, [0, 1, 0], 6, 0.5, 0.4, 0.5);
  };

  it('draws a 3D distance on a tilted plane as the witness span, with the tips on the intersections', () => {
    const g = tilted();
    const span = norm(sub(g.d2, g.d1));
    const L = Math.hypot(20, 12, 8);
    expect(span).toBeGreaterThan(5);
    expect(span).toBeLessThan(L - 1);
    const lay = dimensionLine(0.5, span);
    expect(lay.sense).toBe('outward');
    expect(lay).toMatchObject({ extStart: 0, extEnd: 0 });
    const [draw1, draw2] = extendLineEnds(g.d1, g.d2, lay.extStart, lay.extEnd);
    const tips = arrowTips(g.d1, g.d2);
    expect(tips[0]).toEqual(g.d1);
    expect(tips[1]).toEqual(g.d2);
    expect(norm(sub(draw1, tips[0]))).toBeLessThan(1e-6);
    expect(norm(sub(draw2, tips[1]))).toBeLessThan(1e-6);
    expect(distToSeg(tips[0], g.w1[0], g.w1[1])).toBeLessThan(1e-4);
    expect(distToSeg(tips[1], g.w2[0], g.w2[1])).toBeLessThan(1e-4);
    expect(norm(sub(tips[0], g.w1[1]))).toBeGreaterThan(0.2);
    expect(norm(sub(tips[1], g.w2[1]))).toBeGreaterThan(0.2);
  });

  it('keeps the tips on the intersections when the value is outside, and extends only as far as the value plus one arrow', () => {
    const d1: Vec3 = [0, 0, 0];
    const d2: Vec3 = [40, 0, 0];
    const lay = dimensionLine(1.5, 40, DIM_ARROW);
    expect(lay.sense).toBe('inward');
    expect(lay.extEnd).toBeCloseTo(20, 6);
    expect(lay.extStart).toBeCloseTo(DIM_ARROW, 6);
    const [draw1, draw2] = extendLineEnds(d1, d2, lay.extStart, lay.extEnd);
    const tips = arrowTips(d1, d2);
    expect(norm(sub(tips[0], d1))).toBe(0);
    expect(norm(sub(tips[1], d2))).toBe(0);
    expect(norm(sub(tips[1], draw2))).toBeCloseTo(20, 6);
    expect(norm(sub(tips[0], draw1))).toBeCloseTo(DIM_ARROW, 6);
  });

  it('puts both arrows outside on a short span, with a tail of one arrow length and the tips still on the feet', () => {
    const d1: Vec3 = [0, 0, 0];
    const d2: Vec3 = [4, 0, 0];
    const lay = dimensionLine(0.5, 4, DIM_ARROW);
    expect(lay.sense).toBe('inward');
    expect(lay.extStart).toBeCloseTo(DIM_ARROW, 6);
    expect(lay.extEnd).toBeCloseTo(DIM_ARROW, 6);
    const [draw1, draw2] = extendLineEnds(d1, d2, lay.extStart, lay.extEnd);
    const tips = arrowTips(d1, d2);
    expect(norm(sub(tips[0], draw1))).toBeCloseTo(DIM_ARROW, 6);
    expect(norm(sub(tips[1], draw2))).toBeCloseTo(DIM_ARROW, 6);
    expect(norm(sub(tips[0], d1))).toBe(0);
    expect(norm(sub(tips[1], d2))).toBe(0);
  });

  it('keeps angle arrowheads on the legs while the arc grows only to the value and one arrow', () => {
    const sweep = Math.PI / 2;
    const radius = 20;
    const inside = arcDrawRange(0.4, sweep, radius, DIM_ARROW);
    expect(inside[0]).toBeCloseTo(0, 8);
    expect(inside[1]).toBeCloseTo(1, 8);
    const span = radius * sweep;
    const outside = arcDrawRange(1.4, sweep, radius, DIM_ARROW);
    expect(outside[0]).toBeCloseTo(-DIM_ARROW / span, 6);
    expect(outside[1]).toBeCloseTo(1.4, 6);
    expect(outside[0]).toBeLessThan(0);
    expect(outside[1]).toBeGreaterThan(1);
  });
});
