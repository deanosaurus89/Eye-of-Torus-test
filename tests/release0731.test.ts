// 2026.0.73.1: the angle arc follows its type, and a later circle aims an axis at its center.
import { describe, expect, it } from 'vitest';
import { dot, norm, sub, type Vec3 } from '../src/core/linalg';
import {
  arcDegrees, arcPicture, dimClickDecision, extensionOnRay, followAngleLabel, pointOnArc,
} from '../src/core/dimplace';
import { applyDatumConstraints, computeCSys, dofBreakdown, newCSys, suggestOrigin, toLocal } from '../src/core/csys';
import type { Feature } from '../src/core/features';

const N: Vec3 = [0, 0, 1];
const A: Vec3 = [1, 0, 0];
const leg = (deg: number): Vec3 => [Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180), 0];

const feat = (id: number, type: string, center: number[], normal: number[]): Feature => ({
  id, name: 'f' + id, type, pointCount: 4, method: 'Klick',
  measured: { type, center, normal, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 4 },
} as Feature);

describe('angle picture', () => {
  const raw = 10.91;
  const B = leg(raw);

  it('moves an acute arc to the opposite side and keeps the acute value', () => {
    const hit: Vec3 = [-1, -0.05, 0];
    const follow = followAngleLabel(A, B, N, [0, 0, 0], hit, 'acute', false, 0);
    expect(follow.kind).toBe('acute');
    expect(follow.flip).toBe(true);
    expect(arcDegrees(raw, follow.kind)).toBeCloseTo(raw, 6);
    const pic = arcPicture(A, B, N, 'acute', follow.flip, follow.sector);
    const at = pointOnArc([0, 0, 0], pic.ray0, pic.normal, pic.sweep, 30, follow.labelAlong);
    expect(norm(at)).toBeCloseTo(30, 5);
    expect(dot(at, hit)).toBeGreaterThan(0);
  });

  it('keeps a supplement on a supplement wedge, including the opposite one', () => {
    const hit: Vec3 = [-1, 0.2, 0];
    const follow = followAngleLabel(A, B, N, [0, 0, 0], hit, 'supplement', false, null);
    expect(follow.kind).toBe('supplement');
    expect(arcDegrees(raw, follow.kind)).toBeCloseTo(180 - raw, 5);
    const pic = arcPicture(A, B, N, 'supplement', follow.flip, follow.sector);
    expect(pic.sweep * 180 / Math.PI).toBeCloseTo(180 - raw, 1);
  });

  it('draws 360−x and 360−(180−x) with the anchor on the arc', () => {
    for (const flip of [false, true]) {
      const pic = arcPicture(A, B, N, 'explement', flip, null);
      const anchor = pointOnArc([0, 0, 0], pic.ray0, pic.normal, pic.sweep, 40, 0.35);
      const number = pointOnArc([0, 0, 0], pic.ray0, pic.normal, pic.sweep, 40, 0.7);
      expect(norm(anchor)).toBeCloseTo(40, 5);
      expect(norm(number)).toBeCloseTo(40, 5);
      expect(arcDegrees(raw, pic.kind)).toBeCloseTo(flip ? 180 + raw : 360 - raw, 5);
      const follow = followAngleLabel(A, B, N, [0, 0, 0], anchor, 'explement', flip, pic.sector);
      expect(follow.kind).toBe(pic.kind);
      expect(follow.sweep).toBeCloseTo(pic.sweep, 4);
    }
  });

  it('stops an extension line on the arc side and still reaches a far arc', () => {
    const vertex: Vec3 = [0, 0, 0];
    const feature: Vec3 = [80, 0, 0];
    const [a, b] = extensionOnRay(vertex, A, feature, N, 20);
    for (const p of [a, b]) expect(dot(p, A)).toBeGreaterThanOrEqual(-1e-6);
    const ts = [dot(a, A), dot(b, A)].sort((x, y) => x - y);
    expect(ts[0]).toBeLessThanOrEqual(20);
    expect(ts[1]).toBeGreaterThanOrEqual(20);
    const far = extensionOnRay(vertex, A, feature, N, 200);
    const ft = [dot(far[0], A), dot(far[1], A)].sort((x, y) => x - y);
    expect(ft[0]).toBeLessThanOrEqual(200);
    expect(ft[1]).toBeGreaterThanOrEqual(200);
    expect(ft[0]).toBeGreaterThanOrEqual(-1e-6);
  });

  it('a short click still creates and a drag still only moves', () => {
    expect(dimClickDecision(1, 1, true)).toBe('create');
    expect(dimClickDecision(6, 0, true)).toBe('move');
  });
});

describe('tertiary circle aims at its center', () => {
  const circle1 = feat(1, 'Kreis', [0, 0, 10], [0, 0, 1]);
  const plane = feat(6, 'Ebene', [0, 0, 0], [0, 0, 1]);
  const circle3 = feat(3, 'Kreis', [4, 12, 18], [0, 0, 1]);
  const feats = new Map<number, Feature>([[1, circle1], [6, plane], [3, circle3]]);

  function martin(center: number[]) {
    const cs = newCSys(1, 'CS');
    cs.primary = { fid: 1, axis: 'Z', flip: false, lock: 'origin' };
    cs.secondary = { fid: 6, axis: 'Z', flip: false };
    cs.tertiary = { fid: 3, axis: 'X', flip: false, lock: 'direction' };
    feats.set(3, feat(3, 'Kreis', center, [0, 0, 1]));
    suggestOrigin(cs, feats);
    applyDatumConstraints(cs, feats);
    return computeCSys(cs, feats);
  }

  it('points X at circle 3 projected perpendicular to Z', () => {
    const r = martin([4, 12, 18]);
    expect(r.error).toBeUndefined();
    const local = toLocal(r.frame!, [4, 12, 18]);
    expect(local[0]).toBeGreaterThan(0);
    expect(Math.abs(local[1])).toBeLessThan(1e-6);
    expect(dot(r.frame!.R[2], [0, 0, 1])).toBeCloseTo(1, 6);
    expect(r.frame!.o[0]).toBeCloseTo(0, 8);
    expect(r.frame!.o[1]).toBeCloseTo(0, 8);
    expect(r.frame!.o[2]).toBeCloseTo(10, 8);
    const cs = newCSys(1, 'CS');
    cs.primary = { fid: 1, axis: 'Z', flip: false, lock: 'origin' };
    cs.secondary = { fid: 6, axis: 'Z', flip: false };
    cs.tertiary = { fid: 3, axis: 'X', flip: false, lock: 'direction' };
    suggestOrigin(cs, feats);
    applyDatumConstraints(cs, feats);
    const rep = dofBreakdown(cs, feats);
    expect(rep.missing).toEqual([]);
    expect(rep.locked).toBe(6);
  });

  it('does not call the system fully constrained when the center lies on Z', () => {
    const r = martin([0, 0, 30]);
    expect(r.warnings.some((w) => w.includes('does not fix the remaining rotation'))).toBe(true);
    const cs = newCSys(1, 'CS');
    cs.primary = { fid: 1, axis: 'Z', flip: false, lock: 'origin' };
    cs.secondary = { fid: 6, axis: 'Z', flip: false };
    cs.tertiary = { fid: 3, axis: 'X', flip: false, lock: 'direction' };
    feats.set(3, feat(3, 'Kreis', [0, 0, 30], [0, 0, 1]));
    const rep = dofBreakdown(cs, feats);
    expect(rep.rot.Z).toBe(false);
    expect(rep.missing.some((m) => m.includes('Rotation about Z'))).toBe(true);
    expect(sub(r.frame!.o, [0, 0, 10]).every((v) => Math.abs(v) < 1e-8)).toBe(true);
  });
});
