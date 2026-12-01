// 2026.0.78.1: point counts, cylinder 3+1, cone 3+1, and CAD edge snap.
import { describe, expect, it } from 'vitest';
import { coneFromPicks, cylinderFromPicks, pickGuide, PICK_NEED } from '../src/core/pickfit';
import { snapToCadEdges } from '../src/core/cadsnap';
import type { Vec3 } from '../src/core/linalg';

const circle: Vec3[] = [[10, 0, 0], [0, 10, 0], [-10, 0, 0]];

describe('pick on model', () => {
  it('states which points to pick', () => {
    expect(PICK_NEED.Zylinder).toBe(4);
    expect(PICK_NEED.Kegel).toBe(4);
    expect(pickGuide('Punkt', 0)).toBe('Pick 1 point');
    expect(pickGuide('Linie', 1)).toBe('Pick 2 points for the line — 1/2');
    expect(pickGuide('Ebene', 2)).toBe('Pick 3 points on the plane — 2/3');
    expect(pickGuide('Kreis', 3)).toBe('Pick 3 points on the circle — 3/3');
    expect(pickGuide('Kugel', 1)).toBe('Pick 4 points on the sphere — 1/4');
    expect(pickGuide('Zylinder', 2)).toBe('Pick 3 points for the circle (2/3), then 1 point for the length');
    expect(pickGuide('Kegel', 3)).toBe('Pick 3 points for the base circle (3/3), then 1 point for length & second radius');
  });

  it('builds a cylinder from a circle and one length point', () => {
    const fit = cylinderFromPicks([...circle, [0, 0, 12]]);
    expect(fit.type).toBe('Zylinder');
    expect(fit.radius).toBeCloseTo(10, 6);
    expect(fit.length).toBeCloseTo(12, 6);
    expect(fit.center[2]).toBeCloseTo(6, 6);
    expect(Math.abs(fit.normal[2])).toBeCloseTo(1, 6);
  });

  it('builds a cone from a base circle and a second radius', () => {
    const fit = coneFromPicks([...circle, [4, 0, 10]]);
    expect(fit.type).toBe('Kegel');
    expect(fit.length).toBeCloseTo(10, 5);
    expect(fit.halfAngle).toBeCloseTo(Math.atan2(6, 10), 5);
    expect(fit.radius).toBeCloseTo(7, 5);
  });

  it('snaps three clicks onto a circular CAD edge', () => {
    const edge = { kind: 'circle' as const, center: [0, 0, 0] as Vec3, normal: [0, 0, 1] as Vec3, radius: 10 };
    const clicks: Vec3[] = [[12, 1, 0.4], [1, 13, -0.2], [-11, -2, 0.3]];
    const snapped = clicks.map((p) => snapToCadEdges(p, [edge], 4)!);
    expect(snapped.every((s) => s && s.kind === 'curve')).toBe(true);
    for (const s of snapped) {
      const r = Math.hypot(s.point[0], s.point[1]);
      expect(r).toBeCloseTo(10, 6);
      expect(Math.abs(s.point[2])).toBeLessThan(1e-6);
    }
  });
});
