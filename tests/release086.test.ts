import { describe, expect, it } from 'vitest';
import { curvePointOk, defaultOrient, planeLockedToNormal, splitCurveIndices } from '../src/core/cadnominal';
import type { FitResult } from '../src/core/fit';

const circle: FitResult = {
  type: 'Kreis', center: [0, 0, 0], normal: [0, 0, 1], radius: 4,
  rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8,
};
const opt = { maxDist: 2, band: 1.5, ring: 2, maxAngleDeg: 35, orient: 'inner' as const };

describe('2026.0.86 nominal side and support plane', () => {
  it('a circle defaults to a hole and a line defaults to a pin', () => {
    expect(defaultOrient('Kreis')).toBe('inner');
    expect(defaultOrient('Langloch')).toBe('inner');
    expect(defaultOrient('Linie')).toBe('outer');
  });

  it('keeps a hole wall and rejects a pin wall', () => {
    const onWall: [number, number, number] = [4, 0, 0.2];
    expect(curvePointOk(circle, onWall, [-1, 0, 0], opt)).toBe(true);
    expect(curvePointOk(circle, onWall, [1, 0, 0], opt)).toBe(false);
    expect(curvePointOk(circle, onWall, [1, 0, 0], { ...opt, orient: 'outer' })).toBe(true);
  });

  it('a face normal along the axis is not a wrong side', () => {
    expect(curvePointOk(circle, [4, 0, 0.2], [0, 0, 1], opt)).toBe(true);
  });

  it('drops a point that is too far along the normal or off the curve', () => {
    expect(curvePointOk(circle, [4, 0, 5], [-1, 0, 0], opt)).toBe(false);
    expect(curvePointOk(circle, [8, 0, 0], [-1, 0, 0], opt)).toBe(false);
  });

  it('locks the support plane to the nominal normal and only shifts it', () => {
    const plane = planeLockedToNormal(circle, [[0, 0, 1], [1, 0, 3], [-1, 0, 2]]);
    expect(plane.normal[0]).toBeCloseTo(0);
    expect(plane.normal[1]).toBeCloseTo(0);
    expect(plane.normal[2]).toBeCloseTo(1);
    expect(plane.center[2]).toBeCloseTo(2);
    expect(plane.center[0]).toBeCloseTo(0);
  });

  it('splits the ring from the feature points', () => {
    const positions = new Float32Array([4, 0, 0.2, 4, 0, 0.2]);
    const toward = new Float32Array([-1, 0, 0]);
    const away = new Float32Array([1, 0, 0]);
    const pos = new Float32Array(6);
    pos.set(positions.subarray(0, 3), 0);
    pos.set([4, 0, 0.2], 3);
    const nrm = new Float32Array(6);
    nrm.set(toward, 0);
    nrm.set(away, 3);
    const split = splitCurveIndices(circle, pos, nrm, [0, 1], opt);
    expect(split.feat).toEqual([0]);
    expect(split.plane).toEqual([0, 1]);
  });
});
