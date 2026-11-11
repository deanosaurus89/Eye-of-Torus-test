import { describe, expect, it } from 'vitest';
import { add, dot, norm, scale, sub, unit, type Vec3 } from '../src/core/linalg';
import type { FitResult } from '../src/core/fit';
import { buildDimGeometry, defaultDimPlane, dimLineOpacity } from '../src/core/dim';
import { angleOfVariant, angleVariantOf, angleVariantResult } from '../src/core/anglevar';
import { controlsCSV, evaluate, type Control, type Feature } from '../src/core/features';
import { nominalOfFit } from '../src/core/nominalvalue';
import { buildReport, reportCSV, reportHTML } from '../src/core/report';

const Z = { rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 0 };
const fit = (over: Partial<FitResult> & { type: FitResult['type'] }): FitResult => ({ center: [0, 0, 0], normal: [0, 0, 1], ...Z, ...over });

describe('2026.0.56 dimension plane and witness lines', () => {
  it('keeps an X dimension on the plane of the axis and both points, independent of the view', () => {
    const p1: Vec3 = [0, 0, 0], p2: Vec3 = [10, 4, 2];
    const axis: Vec3 = [1, 0, 0];
    const L = dot(sub(p2, p1), axis);
    const fromFront = defaultDimPlane(p1, p2, axis, [0, -1, 0], 'X', null);
    const fromTop = defaultDimPlane(p1, p2, axis, [0, 0, 1], 'X', null);
    expect(fromFront).toEqual(fromTop);
    expect(Math.abs(dot(fromFront, axis))).toBeLessThan(1e-8);
    expect(Math.abs(dot(fromFront, sub(p2, p1)))).toBeLessThan(1e-8);
    const g = buildDimGeometry(p1, p2, axis, L, fromFront, 8, 0.5, 0.4, 0.5);
    const again = buildDimGeometry(p1, p2, axis, L, fromFront, 8, 0.5, 0.4, 0.5);
    expect(again.d1).toEqual(g.d1);
    expect(again.d2).toEqual(g.d2);
    expect(again.label).toEqual(g.label);
    const mid = scale(add(p1, p2), 0.5);
    for (const p of [g.d1, g.d2, g.label]) expect(Math.abs(dot(sub(p, mid), fromFront))).toBeLessThan(1e-6);
    expect(Math.abs(norm(sub(g.d2, g.d1)) - Math.abs(L))).toBeLessThan(1e-6);
    expect(Math.abs(Math.abs(dot(unit(sub(g.d2, g.d1)), axis)) - 1)).toBeLessThan(1e-6);
  });

  it('drops witness lines perpendicular to the dimension line, with a gap and an overshoot', () => {
    const p1: Vec3 = [0, 0, 0], p2: Vec3 = [3, 5, 1];
    const axis = unit([0, 1, 0]);
    const L = dot(sub(p2, p1), axis);
    const n = defaultDimPlane(p1, p2, axis, [1, 0, 0], 'Y', null);
    const g = buildDimGeometry(p1, p2, axis, L, n, 7, 0.5, 0.4, 0.55);
    for (const [point, foot, seg] of [[p1, g.f1, g.w1], [p2, g.f2, g.w2]] as [Vec3, Vec3, [Vec3, Vec3]][]) {
      expect(Math.abs(dot(sub(foot, point), g.u))).toBeLessThan(1e-6);
      expect(norm(sub(seg[0], point))).toBeGreaterThan(0.05);
      expect(norm(sub(seg[0], point))).toBeLessThan(norm(sub(foot, point)));
      const away = unit(sub(foot, point));
      expect(dot(sub(seg[1], foot), away)).toBeCloseTo(0.55, 6);
    }
  });

  it('uses the active axis, not the world axis, for an X/Y/Z dimension', () => {
    const axis = unit([1, 1, 0]);
    const p1: Vec3 = [0, 0, 0], p2: Vec3 = [4, 1, 3];
    const L = dot(sub(p2, p1), axis);
    const n = defaultDimPlane(p1, p2, axis, [0, 0, 1], 'X', null);
    const g = buildDimGeometry(p1, p2, axis, L, n, 5, 0.25, 0.3, 0.3);
    expect(Math.abs(dot(n, axis))).toBeLessThan(1e-8);
    expect(Math.abs(norm(sub(g.d2, g.d1)) - Math.abs(L))).toBeLessThan(1e-6);
    expect(Math.abs(Math.abs(dot(unit(sub(g.d2, g.d1)), axis)) - 1)).toBeLessThan(1e-6);
    const along = sub(g.label, g.d1);
    expect(norm(along)).toBeCloseTo(0.25 * Math.abs(L), 6);
  });

  it('stores the view plane when the two elements do not define one, and does not follow a later view', () => {
    const p1: Vec3 = [0, 0, 0], p2: Vec3 = [0, 0, 12];
    const u: Vec3 = [0, 0, 1];
    const front = defaultDimPlane(p1, p2, u, [0, -1, 0], '3D', null);
    const side = defaultDimPlane(p1, p2, u, [1, 0, 0], '3D', null);
    expect(front).not.toEqual(side);
    const stored = front;
    const a = buildDimGeometry(p1, p2, u, 12, stored, 6, 0.5, 0.3, 0.4);
    const b = buildDimGeometry(p1, p2, u, 12, stored, 6, 0.5, 0.3, 0.4);
    expect(b.d1).toEqual(a.d1);
    expect(b.label).toEqual(a.label);
    const mid = scale(add(p1, p2), 0.5);
    expect(Math.abs(dot(sub(a.label, mid), stored))).toBeLessThan(1e-6);
  });

  it('prefers the plane that contains both elements', () => {
    const a = fit({ type: 'Kreis', center: [0, 0, 0], normal: [0, 0, 1] });
    const b = fit({ type: 'Kreis', center: [8, 3, 0], normal: [0, 0, 1] });
    const u = unit(sub(b.center, a.center));
    const n = defaultDimPlane(a.center, b.center, u, [0, -1, 0], '3D', [a, b]);
    expect(Math.abs(n[2])).toBeCloseTo(1);
    expect(Math.abs(n[1])).toBeLessThan(1e-8);
  });

  it('fades dimension lines at a grazing view', () => {
    expect(dimLineOpacity(1)).toBe(1);
    expect(dimLineOpacity(0)).toBeCloseTo(0.12);
    expect(dimLineOpacity(0.15)).toBeGreaterThan(0.12);
    expect(dimLineOpacity(0.15)).toBeLessThan(1);
  });
});

describe('2026.0.56 angle variants as inspection features', () => {
  const raw = 30, nominalRaw = 45;

  it('recomputes acute, supplement and explement instead of relabeling', () => {
    expect(angleVariantOf({ supplement: true })).toBe('supplement');
    expect(angleVariantOf({ variant: 'explement', supplement: true })).toBe('explement');
    expect(angleOfVariant(raw, 'acute')).toBe(30);
    expect(angleOfVariant(raw, 'supplement')).toBe(150);
    expect(angleOfVariant(raw, 'explement')).toBe(330);
    expect(angleVariantResult(raw, nominalRaw, 'acute')).toEqual({ actual: 30, nominal: 45, deviation: -15 });
    expect(angleVariantResult(raw, nominalRaw, 'supplement')).toEqual({ actual: 150, nominal: 135, deviation: 15 });
    expect(angleVariantResult(raw, nominalRaw, 'explement')).toEqual({ actual: 330, nominal: 315, deviation: 15 });
    expect(angleVariantResult(raw, null, 'supplement').deviation).toBeNull();
  });

  it('gives each variant its own nominal, actual, deviation and export row', () => {
    const measured = fit({ type: 'Winkel', angle: raw, normal: [0, 1, 0] });
    const soll = fit({ type: 'Winkel', angle: nominalRaw, normal: [0, 1, 0] });
    expect(nominalOfFit('Winkelwert', soll)).toBe(45);
    expect(nominalOfFit('Winkel 180', soll)).toBe(135);
    expect(nominalOfFit('Winkel 360', soll)).toBe(315);
    const feature = {
      id: 1, name: 'Angle 1', type: 'Winkel' as const, pointCount: 0, method: 'Konstruiert' as const,
      measured, soll: { source: 'constructed' as const, fit: soll }, ang: { variant: 'acute' as 'acute' | 'supplement' | 'explement' },
    };
    const fm = new Map<number, Feature>([[1, feature]]);
    const kinds = ['Winkelwert', 'Winkel 180', 'Winkel 360'] as const;
    const controls: Control[] = kinds.map((kind, i) => ({
      id: i + 1, kind, featureIds: [1], nominal: nominalOfFit(kind, soll), tolUp: 0.5, tolLo: -0.5,
    }));
    const got = controls.map((c) => ({ kind: c.kind, ...evaluate(c, fm) }));
    expect(got.map((r) => r.measured)).toEqual([30, 150, 330]);
    expect(got.map((r) => r.deviation)).toEqual([-15, 15, 15]);
    expect(got.every((r) => r.status === 'NIO')).toBe(true);
    const csv = controlsCSV(controls, fm);
    expect(csv).toContain('Acute');
    expect(csv).toContain('180−x');
    expect(csv).toContain('360−x');
    expect(csv).toContain('150');
    expect(csv).toContain('330');
    expect(csv).toContain('-15');
    const report = buildReport(1, [feature], controls, 'sample');
    expect(report.controls).toHaveLength(3);
    expect(report.controls.map((c) => c.measured)).toEqual([30, 150, 330]);
    expect(report.controls.map((c) => c.deviation)).toEqual([-15, 15, 15]);
    expect(report.features[0].size).toMatch(/30\.0000/);
    const html = reportHTML(report);
    expect(html).toContain('Acute');
    expect(html).toContain('180−x');
    expect(html).toContain('360−x');
    expect(reportCSV(report)).toContain('330');
    feature.ang = { variant: 'explement' };
    const switched = buildReport(2, [feature], controls, 'sample');
    expect(switched.features[0].size).toMatch(/330\.0000/);
    expect(switched.controls.map((c) => c.measured)).toEqual([30, 150, 330]);
  });
});
