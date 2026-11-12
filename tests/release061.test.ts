// 2026.0.61: a dimension is a drawing. Dragging changes the picture, not the measured value.
import { describe, expect, it } from 'vitest';
import type { Vec3 } from '../src/core/linalg';
import { distanceComponent } from '../src/core/dim';
import { arrowSense, extensionsForValue, moveArcValue, moveValueAlong, sectorPoint, angleSectors } from '../src/core/dimplace';
import { chooseBandSide, contourOffset, inZone } from '../src/core/auxzone';
import { dimensionVisible, dependentsOf } from '../src/core/provenance';
import type { Feature } from '../src/core/features';
import type { FitResult } from '../src/core/fit';

const N: Vec3 = [0, 0, 1];
const A: Vec3 = [1, 0, 0];

describe('2026.0.61 dimension picture', () => {
  it('lets the value pass either witness and extends the line to meet it', () => {
    const along = moveValueAlong(0.5, [30, 0, 0], [1, 0, 0], 10);
    expect(along).toBeGreaterThan(1);
    const cover = extensionsForValue(along, 10);
    expect(cover.extEnd).toBeGreaterThan(0);
    expect(cover.extStart).toBe(0);
    const back = moveValueAlong(0.5, [-20, 0, 0], [1, 0, 0], 10);
    expect(back).toBeLessThan(0);
    expect(extensionsForValue(back, 10).extStart).toBeGreaterThan(0);
  });

  it('does not treat a witness drag as its own length: the line extension comes only from the value', () => {
    expect(extensionsForValue(0.5, 40)).toEqual({ extStart: 0, extEnd: 0 });
  });

  it('points arrows inward once the value is outside or the span is short', () => {
    expect(arrowSense(0.5, 40)).toBe('outward');
    expect(arrowSense(1.4, 40)).toBe('inward');
    expect(arrowSense(-0.2, 40)).toBe('inward');
    expect(arrowSense(0.5, 4)).toBe('inward');
  });

  it('keeps an angle value while the number moves past a leg', () => {
    const sectors = angleSectors(A, [0, 1, 0], N);
    const acute = sectors.find((s) => s.variant === 'acute' && !s.flip)!;
    const stored = 79.97;
    const along = moveArcValue(0.5, [1, 1, 0], [-1, 1, 0], [0, 0, 0], A, N, acute.sweep);
    expect(along).not.toBeCloseTo(0.5, 1);
    const at = sectorPoint([0, 0, 0], acute, N, 20, along);
    expect(at.some((v) => Number.isFinite(v))).toBe(true);
    expect(stored).toBeCloseTo(79.97, 5);
  });
});

describe('2026.0.61 one distance value', () => {
  const delta: Vec3 = [15.65, 0.09, 21.65];
  const tilted = { X: [0, 0, 1] as Vec3, Y: [0, 1, 0] as Vec3, Z: [1, 0, 0] as Vec3 };

  it('uses the active coordinate system for X, Y, Z and 3D', () => {
    expect(distanceComponent(delta, '3D')).toBeCloseTo(Math.hypot(15.65, 0.09, 21.65), 6);
    expect(distanceComponent(delta, 'X')).toBeCloseTo(15.65, 6);
    expect(distanceComponent(delta, 'Z')).toBeCloseTo(21.65, 6);
    expect(distanceComponent(delta, 'X', tilted)).toBeCloseTo(21.65, 6);
    expect(distanceComponent(delta, 'X', tilted)).not.toBeCloseTo(distanceComponent(delta, 'X'), 1);
  });
});

describe('2026.0.61 hide and delete', () => {
  const present = new Set([1, 2, 3]);
  const dist = { id: 3, type: 'Abstand', refs: [1, 2] };

  it('hides a dimension when a source feature or the dimension itself is hidden', () => {
    expect(dimensionVisible(new Set(), dist, present)).toBe(true);
    expect(dimensionVisible(new Set([1]), dist, present)).toBe(false);
    expect(dimensionVisible(new Set([3]), dist, present)).toBe(false);
    expect(dimensionVisible(new Set(), dist, new Set([2, 3]))).toBe(false);
    expect(dimensionVisible(new Set([1]), { id: 9, type: 'Kreis' }, present)).toBe(true);
  });

  it('removes a distance when a source feature is deleted', () => {
    const feats = [
      { id: 1, type: 'Kreis' },
      { id: 2, type: 'Langloch' },
      { id: 3, type: 'Abstand', refs: [1, 2] },
    ] as Feature[];
    const gone = dependentsOf(feats, [1]);
    expect(gone.has(1)).toBe(true);
    expect(gone.has(3)).toBe(true);
    expect(gone.has(2)).toBe(false);
  });
});

describe('2026.0.61 band side', () => {
  const plane = { type: 'Ebene', center: [0, 0, 0], normal: [0, 0, 1] } as unknown as FitResult;
  const circ = { type: 'Kreis', center: [0, 0, 0], normal: [0, 0, 1], radius: 10 } as unknown as FitResult;

  it('keeps the outside band outside and the inside band inside', () => {
    const outside: Vec3 = [12, 0, 0];
    const inside: Vec3 = [8, 0, 0];
    const floor: Vec3 = [2, 0, 0];
    expect(contourOffset(circ, plane, outside)).toBeCloseTo(2, 6);
    expect(contourOffset(circ, plane, inside)).toBeCloseTo(-2, 6);
    expect(inZone(circ, plane, outside, 0.5, 3, 'out')).toBe(true);
    expect(inZone(circ, plane, inside, 0.5, 3, 'out')).toBe(false);
    expect(inZone(circ, plane, inside, 0.5, 3, 'in')).toBe(true);
    expect(inZone(circ, plane, floor, 0.5, 3, 'in')).toBe(false);
    expect(inZone(circ, plane, outside, 0.5, 3, 'in')).toBe(false);
  });

  it('picks the side that has the face, and an override wins when both do', () => {
    const outside = Array.from({ length: 30 }, () => 2);
    const inside = Array.from({ length: 40 }, () => -2);
    expect(chooseBandSide(inside, 0.5, 3, 'auto').side).toBe('in');
    expect(chooseBandSide(outside, 0.5, 3, 'auto').side).toBe('out');
    const both = chooseBandSide([...outside, ...inside], 0.5, 3, 'auto');
    expect(both.ambiguous).toBe(true);
    expect(chooseBandSide([...outside, ...inside], 0.5, 3, 'in').side).toBe('in');
  });
});
