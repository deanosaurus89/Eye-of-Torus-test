import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dot, norm, sub, type Vec3 } from '../src/core/linalg';
import type { FitResult } from '../src/core/fit';
import {
  PLANE_DOMINANCE, WORLD_FRAME, buildAngleGeom, buildProjectedDim, compsForPlane,
  planeNormal, proposePrincipalPlane, referencePoint,
} from '../src/core/dimplane';
import { computeDistance } from '../src/core/features';

const Z = { rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 0 };
const fit = (over: Partial<FitResult> & { type: FitResult['type'] }): FitResult => ({ center: [0, 0, 0], normal: [0, 0, 1], ...Z, ...over });
const ang = (deg: number) => deg * Math.PI / 180;

describe('2026.0.58 principal dimension plane', () => {
  it('picks the plane the view faces, and switches only when another plane leads', () => {
    expect(proposePrincipalPlane([0, 0, 1], WORLD_FRAME, null)).toBe('XY');
    expect(proposePrincipalPlane([0, 1, 0], WORLD_FRAME, null)).toBe('XZ');
    expect(proposePrincipalPlane([1, 0, 0], WORLD_FRAME, null)).toBe('YZ');
    const hold = proposePrincipalPlane([0, Math.sin(ang(47)), Math.cos(ang(47))], WORLD_FRAME, 'XY');
    expect(hold).toBe('XY');
    const next = proposePrincipalPlane([0, Math.sin(ang(52)), Math.cos(ang(52))], WORLD_FRAME, 'XY');
    expect(next).toBe('XZ');
    const still = proposePrincipalPlane([0, Math.sin(ang(47)), Math.cos(ang(47))], WORLD_FRAME, 'XZ');
    expect(still).toBe('XZ');
    const back = proposePrincipalPlane([0, Math.sin(ang(40)), Math.cos(ang(40))], WORLD_FRAME, 'XZ');
    expect(back).toBe('XY');
    expect(PLANE_DOMINANCE).toBeGreaterThan(0.05);
    expect(PLANE_DOMINANCE).toBeLessThan(0.15);
  });

  it('offers 3D and only the two axes in the plane', () => {
    expect(compsForPlane('XY')).toEqual(['3D', 'X', 'Y']);
    expect(compsForPlane('XZ')).toEqual(['3D', 'X', 'Z']);
    expect(compsForPlane('YZ')).toEqual(['3D', 'Y', 'Z']);
    expect(Math.abs(dot(planeNormal(WORLD_FRAME, 'XY'), [0, 0, 1]))).toBeCloseTo(1);
    expect(Math.abs(dot(planeNormal(WORLD_FRAME, 'XZ'), [0, 1, 0]))).toBeCloseTo(1);
  });
});

describe('2026.0.58 projected dimension', () => {
  it('starts witnesses at the reference point and dashes the drop onto the plane', () => {
    const pl = fit({ type: 'Ebene', center: [0, 0, 0], normal: [0, 0, 1] });
    const tilted = fit({ type: 'Ebene', center: [30, 4, 12], normal: [0.08, 0, 0.996] });
    expect(referencePoint(pl, tilted)).toEqual(pl.center);
    expect(referencePoint(tilted, pl)).toEqual(tilted.center);
    const cyl = fit({ type: 'Zylinder', center: [10, 0, 40], normal: [1, 0, 0], direction: [1, 0, 0] });
    const foot = referencePoint(cyl, pl);
    expect(foot[0]).toBeCloseTo(0);
    expect(foot[2]).toBeCloseTo(40);
    const d = computeDistance(pl, tilted);
    const n = planeNormal(WORLD_FRAME, 'XY');
    const g = buildProjectedDim(pl.center, tilted.center, d.p1!, d.p2!, d.delta!, d.distance!, n, 8, 0.5, 0.4, 0.5);
    for (const p of [g.d1, g.d2, g.label]) expect(Math.abs(p[2] - (d.p1![2] + d.p2![2]) / 2)).toBeLessThan(1e-6);
    expect(g.dash1 || g.dash2).toBeTruthy();
    expect(Number.isFinite(g.d1[0] + g.d2[0] + g.label[0])).toBe(true);
    expect(norm(sub(g.w1[0], g.w1[1]))).toBeGreaterThan(0.05);
  });

  it('keeps an in-plane point-to-point dimension solid and along the measurement', () => {
    const a = fit({ type: 'Punkt', center: [0, 0, 0], normal: [0, 0, 1] });
    const b = fit({ type: 'Punkt', center: [10, 4, 0], normal: [0, 0, 1] });
    const d = computeDistance(a, b);
    const n = planeNormal(WORLD_FRAME, 'XY');
    const g = buildProjectedDim(a.center, b.center, d.p1!, d.p2!, [1, 0, 0], 10, n, 6, 0.5, 0.4, 0.5);
    expect(g.dash1).toBeNull();
    expect(g.dash2).toBeNull();
    const dir = sub(g.d2, g.d1);
    expect(Math.abs(Math.abs(dir[0]) / (norm(dir) || 1) - 1)).toBeLessThan(1e-6);
    expect(norm(dir)).toBeCloseTo(10, 6);
    expect(Math.abs(dot(sub(g.w1[1], g.w1[0]), g.u))).toBeLessThan(1e-6);
  });
});

describe('2026.0.58 angle in the dimension plane', () => {
  it('grows the arc with the radius and keeps the labelled sweep', () => {
    const g = buildAngleGeom([0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], 90, 12, 0.5, false);
    expect(norm(sub(g.label, [0, 0, 0]))).toBeCloseTo(12, 5);
    expect(Math.abs(g.label[2])).toBeLessThan(1e-6);
    const far = buildAngleGeom([0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], 90, 40, 0.5, false);
    expect(norm(sub(far.label, [0, 0, 0]))).toBeCloseTo(40, 5);
    expect(g.sweep).toBeCloseTo(Math.PI / 2, 5);
    const supp = buildAngleGeom([0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1], 150, 12, 0.5, false);
    expect(supp.sweep).toBeCloseTo(150 * Math.PI / 180, 5);
  });
});

describe('2026.0.58 calculation notes are in the repo and the help source', () => {
  it('ships the English rules and an in-app help section', () => {
    const doc = readFileSync(new URL('../docs/berechnung-abstand-winkel.md', import.meta.url), 'utf8');
    expect(doc).toMatch(/Point to point/);
    expect(doc).toMatch(/Plane to plane/);
    expect(doc).toMatch(/Axis to axis/);
    expect(doc).toMatch(/180−x/);
    expect(doc).toMatch(/Dimension plane/);
    const help = readFileSync(new URL('../src/docs.ts', import.meta.url), 'utf8');
    expect(help).toContain("id: 'distance'");
    expect(help).toMatch(/dimension plane/);
  });
});
