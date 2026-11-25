// 2026.0.74: a distance follows the drawn line, and 360−(180−x) is its own check feature.
// 2026.0.75 moves the angle number along the arc itself; the leg-slide checks moved to release075.
import { describe, expect, it } from 'vitest';
import { dot, norm, scale, sub, unit, type Vec3 } from '../src/core/linalg';
import { angleSlide, arcPicture, dimClickDecision, pointOnAnglePath, rotateAround } from '../src/core/dimplace';
import { buildProjectedDim } from '../src/core/dimplane';
import { moveValueAlong } from '../src/core/dimplace';
import { angleControlOf, angleOfVariant, displayedAngle } from '../src/core/anglevar';
import { measuredValue, type Control, type Feature } from '../src/core/features';
import { nodeToJSON, migrateFeatures } from '../src/core/featuremodel';
import { readProject, writeProject } from '../src/project';

const N: Vec3 = [0, 0, 1];
const A: Vec3 = [1, 0, 0];
const leg = (deg: number): Vec3 => [Math.cos(deg * Math.PI / 180), Math.sin(deg * Math.PI / 180), 0];

describe('angle value stays on the circle', () => {
  const raw = 10.91;
  const B = leg(raw);

  it('continues the arc past either leg, for every type, including a small angle', () => {
    for (const flip of [false, true]) {
      for (const variant of ['acute', 'supplement', 'explement'] as const) {
        const pic = arcPicture(A, B, N, variant, flip, null);
        const radius = 25;
        const step = 0.08;
        const before = rotateAround(scale(unit(pic.ray0), radius), pic.normal, -step);
        const after = rotateAround(scale(unit(pic.ray1), radius), pic.normal, step);
        const t0 = angleSlide([0, 0, 0], pic.ray0, pic.ray1, pic.normal, pic.sweep, radius, before);
        const t1 = angleSlide([0, 0, 0], pic.ray0, pic.ray1, pic.normal, pic.sweep, radius, after);
        expect(t0, variant + (flip ? ' flip' : '')).toBeLessThan(0);
        expect(t1, variant + (flip ? ' flip' : '')).toBeGreaterThan(1);
        const p0 = pointOnAnglePath([0, 0, 0], pic.ray0, pic.ray1, pic.normal, pic.sweep, radius, t0);
        const p1 = pointOnAnglePath([0, 0, 0], pic.ray0, pic.ray1, pic.normal, pic.sweep, radius, t1);
        expect(norm(p0)).toBeCloseTo(radius, 4);
        expect(norm(p1)).toBeCloseTo(radius, 4);
        expect(dot(unit(p0), unit(before))).toBeGreaterThan(0.98);
        expect(dot(unit(p1), unit(after))).toBeGreaterThan(0.98);
        const past = pointOnAnglePath([0, 0, 0], pic.ray0, pic.ray1, pic.normal, pic.sweep, radius, -0.5);
        expect(norm(past)).toBeCloseTo(radius, 4);
        const onArc = angleSlide([0, 0, 0], pic.ray0, pic.ray1, pic.normal, pic.sweep, radius, pointOnAnglePath([0, 0, 0], pic.ray0, pic.ray1, pic.normal, pic.sweep, radius, 0.4));
        expect(onArc).toBeGreaterThan(0.2);
        expect(onArc).toBeLessThan(0.7);
      }
    }
  });

  it('a click without drag still creates', () => {
    expect(dimClickDecision(1, 2, true)).toBe('create');
    expect(dimClickDecision(5, 0, true)).toBe('move');
  });
});

describe('distance drag follows the drawn line', () => {
  it('moves with the mouse when the axis component is negative, in a rotated frame', () => {
    const axis: Vec3 = [0, 0, 1];
    const g = buildProjectedDim([0, 0, 5], [0, 0, -15], [0, 0, 5], [0, 0, -15], axis, -20, [1, 0, 0], 8, 0.5, 0.4, 0.5);
    const drawn = sub(g.d2, g.d1);
    expect(dot(unit(drawn), g.u)).toBeCloseTo(1, 6);
    const span = norm(drawn);
    const up = moveValueAlong(0.5, [0, 0, 6], g.u, span);
    expect(up).toBeLessThan(0.5);
    const down = moveValueAlong(0.5, [0, 0, -6], g.u, span);
    expect(down).toBeGreaterThan(0.5);
    const positive = buildProjectedDim([0, 0, 0], [0, 0, 20], [0, 0, 0], [0, 0, 20], axis, 20, [1, 0, 0], 8, 0.5, 0.4, 0.5);
    expect(moveValueAlong(0.5, [0, 0, 4], positive.u, norm(sub(positive.d2, positive.d1)))).toBeGreaterThan(0.5);
  });
});

describe('360−(180−x) is stored with the drawing', () => {
  const raw = 10.91;

  it('ticks a different check feature from 360−x, and the value matches the drawing', () => {
    expect(angleControlOf('explement', false)).toBe('Winkel 360');
    expect(angleControlOf('explement', true)).toBe('Winkel 360s');
    expect(angleControlOf('acute', true)).toBe('Winkelwert');
    expect(displayedAngle(raw, 'explement', false)).toBeCloseTo(angleOfVariant(raw, 'explement'), 8);
    expect(displayedAngle(raw, 'explement', true)).toBeCloseTo(180 + raw, 8);
    const feat = {
      id: 4, name: 'A', type: 'Winkel', pointCount: 0, method: 'Konstruiert',
      measured: { type: 'Winkel', center: [0, 0, 0], normal: [0, 0, 1], angle: raw, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 0 },
      ang: { variant: 'explement' as const, flip: true },
    } as Feature;
    const ctrl = (kind: string) => ({ id: 1, kind, name: kind, featureIds: [4], nominal: null, tolUp: 0, tolLo: 0 }) as Control;
    const feats = new Map<number, Feature>([[4, feat]]);
    expect(measuredValue(ctrl('Winkel 360'), feats)).toBeCloseTo(360 - raw, 6);
    expect(measuredValue(ctrl('Winkel 360s'), feats)).toBeCloseTo(180 + raw, 6);
    expect(measuredValue(ctrl('Winkel 360s'), feats)).toBeCloseTo(displayedAngle(raw, 'explement', true), 6);
  });

  it('survives a project save and load, and toggling back restores 360−x', () => {
    const feature = {
      id: 4, name: 'Angle', type: 'Winkel', pointCount: 0, method: 'Konstruiert',
      ist: { source: 'constructed', method: 'Konstruiert', pointCount: 0, fit: { type: 'Winkel', center: [0, 0, 0], normal: [0, 0, 1], angle: raw, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 0 } },
      ang: { variant: 'explement', flip: true, along: 0.5, labelAlong: -1.2 },
    };
    const json = {
      format: 'messwerk3d-project', version: 2,
      state: {
        features: [nodeToJSON(feature as object)],
        controls: [{ id: 1, kind: 'Winkel 360s', name: '360', featureIds: [4], nominal: null, tolUp: 1, tolLo: 0 }],
      },
    };
    const bin = writeProject(json, { positions: new Float32Array([0, 0, 0]), indices: new Uint32Array([0, 0, 0]) }, { offsets: {}, data: new Uint32Array() });
    const back = readProject(bin);
    const loaded = migrateFeatures(back.json.state.features, back.json.featureModel)[0];
    expect(loaded.ang.flip).toBe(true);
    expect(loaded.ang.variant).toBe('explement');
    expect(loaded.ang.labelAlong).toBeCloseTo(-1.2, 6);
    expect(back.json.state.controls[0].kind).toBe('Winkel 360s');
    expect(angleControlOf('explement', false)).toBe('Winkel 360');
    expect(displayedAngle(raw, 'explement', false)).toBeCloseTo(360 - raw, 6);
  });
});
