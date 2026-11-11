import { describe, expect, it } from 'vitest';
import { add, cross, dot, norm, scale, sub, type Vec3 } from '../src/core/linalg';
import type { FitResult } from '../src/core/fit';
import {
  acuteAngleDeg, angleDragStep, angleFrame, angleLegLength, applyAngleFrame, buildAngleGeom, clampArcRadius,
} from '../src/core/dimplane';
import { runConstruction } from '../src/core/construct';
import { annotationPointCount } from '../src/core/labelpts';
import { separateOverlaps, type LayItem } from '../src/ui/labellayout';

const Z = { rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 0 };
const fit = (over: Partial<FitResult> & { type: FitResult['type'] }): FitResult => ({ center: [0, 0, 0], normal: [0, 0, 1], ...Z, ...over });
const plane = (center: Vec3, normal: Vec3) => fit({ type: 'Ebene', center, normal });

function rot(v: Vec3, axis: Vec3, ang: number): Vec3 {
  const c = Math.cos(ang), s = Math.sin(ang), k = axis;
  return add(add(scale(v, c), scale(cross(k, v), s)), scale(k, dot(k, v) * (1 - c)));
}

describe('2026.0.59 angle vertex and plane', () => {
  const top = plane([20, 4, 0], [0, 0, 1]);
  const side = plane([0, -3, 15], [1, 0, 0]);

  it('puts a plane–plane angle on the intersection, in the plane perpendicular to it', () => {
    const fr = angleFrame(top, side);
    expect(fr.vertex[0]).toBeCloseTo(0, 5);
    expect(fr.vertex[2]).toBeCloseTo(0, 5);
    expect(fr.vertex[1]).toBeCloseTo((4 + -3) / 2, 5);
    expect(Math.abs(dot(sub(fr.vertex, top.center), top.normal))).toBeLessThan(1e-6);
    expect(Math.abs(dot(sub(fr.vertex, side.center), side.normal))).toBeLessThan(1e-6);
    expect(Math.abs(Math.abs(dot(fr.normal, [0, 1, 0])) - 1)).toBeLessThan(1e-6);
    expect(Math.abs(dot(fr.legA, fr.normal))).toBeLessThan(1e-6);
    expect(Math.abs(dot(fr.legB, fr.normal))).toBeLessThan(1e-6);
    expect(norm(fr.legA)).toBeCloseTo(1, 5);
    expect(norm(fr.legB)).toBeCloseTo(1, 5);
    expect(Math.abs(dot(fr.legA, fr.legB))).toBeLessThan(1e-6);
    expect(dot(sub(top.center, fr.vertex), fr.legA)).toBeGreaterThan(0);
    expect(dot(sub(side.center, fr.vertex), fr.legB)).toBeGreaterThan(0);
    const built = runConstruction('an-2', [top, side]);
    expect(built.angle).toBeCloseTo(90, 4);
    expect(norm(sub(built.center, fr.vertex))).toBeLessThan(1e-6);
  });

  it('uses the intersection for a plane and an axis, and the common perpendicular for two axes', () => {
    const wall = plane([0, 0, 0], [0, 0, 1]);
    const axis = fit({ type: 'Zylinder', center: [4, 2, 8], normal: [0, 0, 1], direction: [0, 0, 1] });
    const hit = angleFrame(wall, axis);
    expect(hit.vertex[0]).toBeCloseTo(4, 4);
    expect(hit.vertex[1]).toBeCloseTo(2, 4);
    expect(hit.vertex[2]).toBeCloseTo(0, 4);
    expect(acuteAngleDeg(wall, axis)).toBeCloseTo(90, 4);
    const a = fit({ type: 'Linie', center: [0, 0, 0], normal: [1, 0, 0], direction: [1, 0, 0] });
    const b = fit({ type: 'Linie', center: [0, 0, 6], normal: [0, 1, 0], direction: [0, 1, 0] });
    const skew = angleFrame(a, b);
    expect(skew.vertex[2]).toBeCloseTo(3, 4);
    expect(norm(skew.legA)).toBeCloseTo(1, 5);
    expect(norm(skew.legB)).toBeCloseTo(1, 5);
  });

  it('keeps both legs when a projection into the wrong plane would vanish', () => {
    const g = buildAngleGeom([0, 0, 0], [1, 0, 0], [0, 0, 1], [0, 0, 1], 90, 12, 0.5, false);
    expect(norm(g.a)).toBeCloseTo(1, 5);
    expect(norm(g.leg)).toBeCloseTo(1, 5);
    expect(Math.abs(dot(g.a, g.leg))).toBeLessThan(0.2);
    expect(Math.abs(dot(g.a, g.normal))).toBeLessThan(1e-6);
    expect(Math.abs(dot(g.leg, g.normal))).toBeLessThan(1e-6);
    expect(angleLegLength(g.radius, 80)).toBeGreaterThan(g.radius);
  });

  it('meets the second leg on the acute arc', () => {
    const fr = angleFrame(top, side);
    const g = buildAngleGeom(fr.vertex, fr.legA, fr.legB, fr.normal, 90, 14, 0.5, false);
    const end = rot(g.a, g.axis, g.sweep);
    expect(dot(end, g.leg)).toBeGreaterThan(0.98);
    expect(norm(sub(g.vertex, fr.vertex))).toBe(0);
  });
});

describe('2026.0.59 angle drag', () => {
  const top = plane([20, 0, 0], [0, 0, 1]);
  const side = plane([0, 0, 15], [1, 0, 0]);
  const fr = angleFrame(top, side);
  const fit0 = applyAngleFrame(fit({ type: 'Winkel', angle: 90, center: fr.vertex, normal: fr.normal }), top, side);

  it('changes only the radius, smoothly, and leaves the vertex and the plane fixed', () => {
    const radii: number[] = [];
    let radius = 12;
    let prevN: Vec3 | null = null;
    const bis = [fr.legA[0] + fr.legB[0], fr.legA[1] + fr.legB[1], fr.legA[2] + fr.legB[2]] as Vec3;
    const dir = scale(bis, 1 / (norm(bis) || 1));
    for (let r = 12; r <= 36; r += 2) {
      const hit = add(fr.vertex, scale(dir, r));
      const g = buildAngleGeom(fit0.center, fr.legA, fr.legB, fr.normal, 90, radius, 0.5, false);
      const step = angleDragStep(g, hit, 100, { variant: 'acute', along: 0.5 });
      radii.push(step.radius);
      expect(step.along).toBeCloseTo(0.5, 6);
      expect(norm(sub(g.vertex, fr.vertex))).toBeLessThan(1e-9);
      expect(Math.abs(Math.abs(dot(g.normal, fr.normal)) - 1)).toBeLessThan(1e-6);
      if (prevN) expect(dot(g.normal, prevN)).toBeGreaterThan(0.99);
      prevN = g.normal;
      radius = step.radius;
    }
    for (let i = 1; i < radii.length; i++) {
      expect(radii[i]).toBeGreaterThan(radii[i - 1] - 1e-6);
      expect(radii[i] - radii[i - 1]).toBeLessThan(2.6);
    }
    expect(radii[radii.length - 1] - radii[0]).toBeGreaterThan(15);
  });

  it('does not explode when the hit is far away, and switches side across a leg', () => {
    const g = buildAngleGeom(fr.vertex, fr.legA, fr.legB, fr.normal, 90, 12, 0.5, false);
    const far = angleDragStep(g, add(fr.vertex, scale(fr.legA, 1e6)), 80, { variant: 'acute', along: 0.5 });
    expect(far.radius).toBeLessThanOrEqual(clampArcRadius(1e6, 80) + 1e-6);
    expect(far.radius).toBeLessThan(50);
    const across = add(fr.vertex, scale(rot(fr.legA, fr.normal, -0.2), 20));
    const sideStep = angleDragStep(g, across, 80, { variant: 'acute', along: 0.5 });
    expect(sideStep.variant === 'acute' || sideStep.variant === 'supplement').toBe(true);
    expect(Math.abs(sideStep.radius - 20) < 2 || sideStep.radius <= 40).toBe(true);
    const alt = angleDragStep(g, add(fr.vertex, scale(fr.legA, 18)), 80, { variant: 'acute', along: 0.5, alt: true });
    expect(alt.variant).toBe('explement');
    expect(alt.along).toBeCloseTo(0.5, 6);
  });
});

describe('2026.0.59 point counts and label spacing', () => {
  it('hides a zero count and keeps a count only for measured features and point fits', () => {
    expect(annotationPointCount({ type: 'Winkel', method: 'Konstruiert', pointCount: 0, measured: { n: 0 } })).toBeNull();
    expect(annotationPointCount({ type: 'Abstand', method: 'Konstruiert', pointCount: 0, measured: { n: 0 } })).toBeNull();
    expect(annotationPointCount({ type: 'Linie', method: 'Konstruiert', pointCount: 0, cons: { key: 'ln-axis' }, measured: { n: 0 } })).toBeNull();
    expect(annotationPointCount({ type: 'Linie', method: 'Konstruiert', pointCount: 0, cons: { key: 'ln-planes' }, measured: { n: 0 } })).toBeNull();
    expect(annotationPointCount({ type: 'Ebene', method: 'Abgeleitet', pointCount: 0, derived: { key: 'zone-upper' } })).toBeNull();
    expect(annotationPointCount({ type: 'Ebene', method: 'Konstruiert', pointCount: 0, cons: { key: 'pl-fit' }, measured: { n: 4 } })).toBe(4);
    expect(annotationPointCount({ type: 'Ebene', method: 'Klick', pointCount: 120, measured: { n: 120 } })).toBe(120);
    expect(annotationPointCount({ type: 'Ebene', method: 'Klick', pointCount: 0, measured: { n: 0 } })).toBeNull();
    expect(annotationPointCount({ type: 'Ebene', method: 'Anker', pointCount: 0, anchor: { pts: [[0, 0, 0], [1, 0, 0], [0, 1, 0]] } })).toBe(3);
  });

  it('shifts a newer label off one it covers and leaves a clear label where it is', () => {
    const box = (id: number, ax: number, ay: number, pinned = false): LayItem => ({ id, ax, ay, w: 80, h: 28, pinned, px: ax, py: ay, choice: -1 });
    const items = [box(1, 100, 100, true), box(2, 100, 100), box(3, 400, 300, true)];
    const placed = items.map((it) => ({ id: it.id, cx: it.pinned ? it.px : it.ax, cy: it.pinned ? it.py : it.ay, choice: -1 }));
    const out = separateOverlaps(items, placed);
    const a = out.find((p) => p.id === 1)!;
    const b = out.find((p) => p.id === 2)!;
    const c = out.find((p) => p.id === 3)!;
    expect(a.cx).toBe(100);
    expect(a.cy).toBe(100);
    expect(Math.abs(b.cy - a.cy) + Math.abs(b.cx - a.cx)).toBeGreaterThan(28);
    expect(c.cx).toBe(400);
    expect(c.cy).toBe(300);
  });
});
