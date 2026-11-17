// 2026.0.72: the active coordinate system reports X/Y/Z, and a dimension's number and anchor are separate handles.
import { describe, expect, it } from 'vitest';
import { computeCSys, newCSys, rotate90, toLocal } from '../src/core/csys';
import { measuredValue, type Feature } from '../src/core/features';
import { applyHandleDrag, arrowSense } from '../src/core/dimplace';
import { isWorldAxes, standardViewDir } from '../src/core/viewsnap';
import { dot } from '../src/core/linalg';

const plane = (id: number, center: number[], normal: number[]) => ({
  id, name: 'P' + id, type: 'Ebene', pointCount: 4, method: 'Klick',
  measured: { type: 'Ebene', center, normal, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 4 },
}) as Feature;

describe('active coordinate system', () => {
  const feats = new Map<number, Feature>([
    [1, plane(1, [0, 0, 0], [0, 0, 1])],
    [2, plane(2, [0, 0, 0], [1, 0, 0])],
  ]);
  const point = [10, 20, 5] as [number, number, number];
  const cs = () => {
    const c = newCSys(1, 'User');
    c.primary = { fid: 1, axis: 'Z', flip: false };
    c.secondary = { fid: 2, axis: 'X', flip: false };
    return c;
  };

  it('a 90° rotation about Z swaps X and Y with a sign, and the geometry stays put', () => {
    const c = cs();
    const before = toLocal(computeCSys(c, feats).frame!, point);
    expect(before[0]).toBeCloseTo(10);
    expect(before[1]).toBeCloseTo(20);
    expect(before[2]).toBeCloseTo(5);
    const center = feats.get(1)!.measured!.center.slice();
    rotate90(c);
    const after = toLocal(computeCSys(c, feats).frame!, point);
    expect(after[0]).toBeCloseTo(-before[1]);
    expect(after[1]).toBeCloseTo(before[0]);
    expect(after[2]).toBeCloseTo(before[2]);
    expect(feats.get(1)!.measured!.center).toEqual(center);
    rotate90(c); rotate90(c); rotate90(c);
    const back = toLocal(computeCSys(c, feats).frame!, point);
    expect(back[0]).toBeCloseTo(before[0]);
    expect(back[1]).toBeCloseTo(before[1]);
    expect(back[2]).toBeCloseTo(before[2]);
  });

  it('controls follow the frame, and no frame is the world value', () => {
    const f: Feature = { id: 9, name: 'Pt', type: 'Punkt', pointCount: 1, method: 'Klick', measured: { type: 'Punkt', center: point, normal: [0, 0, 1], rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 1 } };
    const map = new Map([[9, f]]);
    const ctrl = { id: 1, kind: 'X' as const, featureIds: [9], nominal: null, tolUp: 1, tolLo: -1 };
    expect(measuredValue(ctrl, map)).toBeCloseTo(10);
    const c = cs();
    rotate90(c);
    const fr = computeCSys(c, feats).frame!;
    expect(measuredValue(ctrl, map, { frame: fr })).toBeCloseTo(-20);
    expect(f.measured!.center).toEqual(point);
  });
});

describe('standard views of the active coordinate system', () => {
  it('top looks along the system Z axis, not the world Z axis', () => {
    const axes = [[0, 1, 0], [0, 0, 1], [1, 0, 0]] as [[number, number, number], [number, number, number], [number, number, number]];
    expect(isWorldAxes(axes)).toBe(false);
    const top = standardViewDir('+Z', axes);
    expect(dot(top.dir, axes[2])).toBeCloseTo(1);
    expect(Math.abs(dot(top.up, top.dir))).toBeLessThan(1e-6);
    const world = standardViewDir('+Z', [[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
    expect(world.dir[2]).toBeCloseTo(1);
  });
});

describe('dimension handles', () => {
  const u = [1, 0, 0] as [number, number, number];
  const side = [0, 1, 0] as [number, number, number];
  const start = { along: 0.5, labelAlong: 0.5, height: 8 };

  it('the number and the anchor move independently', () => {
    const value = applyHandleDrag('value', start, [6, 4, 0], u, side, 20);
    expect(value.labelAlong).toBeGreaterThan(start.labelAlong);
    expect(value.along).toBe(start.along);
    expect(value.height).toBe(start.height);
    const anchor = applyHandleDrag('anchor', start, [6, 4, 0], u, side, 20);
    expect(anchor.along).toBeGreaterThan(start.along);
    expect(anchor.labelAlong).toBe(start.labelAlong);
    expect(anchor.height).toBe(start.height);
    const line = applyHandleDrag('line', start, [6, 4, 0], u, side, 20);
    expect(line.height).toBeCloseTo(12);
    expect(line.along).toBe(start.along);
    expect(line.labelAlong).toBe(start.labelAlong);
  });

  it('arrows point inward when the span is short or the number is outside', () => {
    expect(arrowSense(0.5, 40)).toBe('outward');
    expect(arrowSense(0.5, 3)).toBe('inward');
    expect(arrowSense(1.4, 40)).toBe('inward');
  });
});
