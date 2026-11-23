// 2026.0.75: the dimension line reaches an outside anchor, the angle stays on an extended arc,
// brushed points change the fit and survive a project file, and an assigned plane sets the height.
import { describe, expect, it } from 'vitest';
import { dot, sub, type Vec3 } from '../src/core/linalg';
import { arrowSense, lineToHandles } from '../src/core/dimplace';
import { fitType, type FitResult, type GeomType } from '../src/core/fit';
import { fitOnAssignedPlane } from '../src/core/aux';
import { unionIndices } from '../src/core/region';
import { packIndices, readProject, unpackIndex, writeProject } from '../src/project';
import * as S from './synth';

describe('distance line reaches the anchor', () => {
  const span = 40;

  it('extends to an anchor past either witness, and the arrows follow the value', () => {
    const right = lineToHandles(0.45, 1.7, span);
    expect(right.sense).toBe('outward');
    expect(arrowSense(0.45, span)).toBe('outward');
    expect(right.extEnd).toBeGreaterThanOrEqual(0.7 * span - 1e-6);
    const left = lineToHandles(0.55, -0.8, span);
    expect(left.sense).toBe('outward');
    expect(left.extStart).toBeGreaterThanOrEqual(0.8 * span - 1e-6);
    const valueLeft = lineToHandles(-0.4, 0.5, span);
    expect(valueLeft.sense).toBe('inward');
    expect(arrowSense(-0.4, span)).toBe('inward');
    expect(valueLeft.extStart).toBeGreaterThanOrEqual(0.4 * span - 1e-6);
    const valueRight = lineToHandles(1.35, 0.2, span);
    expect(valueRight.sense).toBe('inward');
    expect(valueRight.extEnd).toBeGreaterThanOrEqual(0.35 * span - 1e-6);
  });
});

function moved(a: FitResult, b: FitResult): boolean {
  for (const k of ['form', 'rms', 'radius', 'diameter', 'length', 'width', 'halfAngle'] as const) {
    const x = a[k], y = b[k];
    if (typeof x === 'number' && typeof y === 'number' && Math.abs(x - y) > 1e-6) return true;
  }
  return a.center.some((v, i) => Math.abs(v - b.center[i]) > 1e-4);
}

describe('brushed points count for every feature type', () => {
  const clouds: { type: GeomType; P: Vec3[]; N: Vec3[]; extra: Vec3; nrm: Vec3 }[] = [
    (() => { const g = S.plane([0, 0, 0], [0, 0, 1], 20, 80, 0); return { type: 'Ebene' as const, P: g.P, N: g.N, extra: [1, 1, 2] as Vec3, nrm: [0, 0, 1] as Vec3 }; })(),
    (() => { const g = S.cylinder([0, 0, 0], [0, 0, 1], 6, 1, 80, 0); return { type: 'Kreis' as const, P: g.P, N: g.N, extra: [9, 0, 0] as Vec3, nrm: [1, 0, 0] as Vec3 }; })(),
    (() => { const g = S.cylinder([0, 0, 0], [0, 0, 1], 8, 16, 80, 0); return { type: 'Zylinder' as const, P: g.P, N: g.N, extra: [14, 0, 4] as Vec3, nrm: [1, 0, 0] as Vec3 }; })(),
    (() => { const g = S.sphere([0, 0, 0], 10, 80, 0, 1, 1.2); return { type: 'Kugel' as const, P: g.P, N: g.N, extra: [0, 0, 16] as Vec3, nrm: [0, 0, 1] as Vec3 }; })(),
    (() => { const g = S.cone([0, 0, 0], [0, 0, 1], 0.3, 8, 20, 80, 0); return { type: 'Kegel' as const, P: g.P, N: g.N, extra: [12, 0, 14] as Vec3, nrm: [1, 0, 0] as Vec3 }; })(),
    (() => { const g = S.slot([0, 0, 0], 24, 8, 6, 80, 0); return { type: 'Langloch' as const, P: g.P, N: g.N, extra: [0, 9, 0] as Vec3, nrm: [0, 1, 0] as Vec3 }; })(),
    { type: 'Linie', P: [[0, 0, 0], [10, 0, 0], [20, 0, 0], [30, 0, 0]], N: [[0, 0, 1], [0, 0, 1], [0, 0, 1], [0, 0, 1]], extra: [15, 4, 0], nrm: [0, 1, 0] },
    { type: 'Punkt', P: [[0, 0, 0], [4, 0, 0], [0, 2, 0]], N: [[0, 0, 1], [0, 0, 1], [0, 0, 1]], extra: [0, 0, 9], nrm: [0, 0, 1] },
    (() => {
      const P: Vec3[] = [], N: Vec3[] = [];
      const R = 18, r = 4;
      for (let i = 0; i < 16; i++) for (let j = 0; j < 8; j++) {
        const u = (i / 16) * Math.PI * 2, v = (j / 8) * Math.PI * 2;
        const n: Vec3 = [Math.cos(u) * Math.cos(v), Math.sin(u) * Math.cos(v), Math.sin(v)];
        P.push([n[0] * r + Math.cos(u) * R, n[1] * r + Math.sin(u) * R, n[2] * r]);
        N.push(n);
      }
      return { type: 'Torus' as const, P, N, extra: [R + r + 3, 0, 0] as Vec3, nrm: [1, 0, 0] as Vec3 };
    })(),
  ];

  it('changes the fit and keeps the added point after save and load', () => {
    const sets: Record<string, Uint32Array> = {};
    for (const c of clouds) {
      const base = fitType(c.type, c.P, c.N, false);
      const more = fitType(c.type, [...c.P, c.extra], [...c.N, c.nrm], false);
      expect(moved(base, more), c.type).toBe(true);
      const recognised = Uint32Array.from({ length: c.P.length }, (_, i) => i);
      const brushed = new Uint32Array([c.P.length]);
      sets['f' + c.type] = unionIndices(recognised, brushed);
    }
    const bin = writeProject({ state: { features: clouds.map((c) => ({ id: c.type, type: c.type })) } }, { positions: new Float32Array([0, 0, 0]), indices: new Uint32Array([0, 0, 0]) }, packIndices(sets));
    const back = readProject(bin);
    for (const c of clouds) {
      const idx = Array.from(unpackIndex(back.idx, 'f' + c.type)!);
      expect(idx, c.type).toContain(0);
      expect(idx, c.type).toContain(c.P.length);
      expect(idx.length).toBe(c.P.length + 1);
    }
  });
});

describe('an existing plane sets the curve height', () => {
  const plane = { type: 'Ebene' as const, center: [0, 0, 10] as Vec3, normal: [0, 0, 1] as Vec3, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 4 };
  const height = (f: { center: Vec3 }) => Math.abs(dot(sub(f.center, plane.center), plane.normal));

  it('projects circle, slot, line and cylinder wall points onto that plane', () => {
    const ring: Vec3[] = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ring.push([8 * Math.cos(a), 8 * Math.sin(a), 2 + (i % 5)]);
    }
    const circle = fitOnAssignedPlane('Kreis', ring, plane);
    expect(height(circle)).toBeLessThan(1e-6);
    expect(circle.radius!).toBeCloseTo(8, 2);
    const slotPts: Vec3[] = [];
    for (let i = 0; i < 20; i++) slotPts.push([-12 + (i % 10) * 2.6, i < 10 ? 3.5 : -3.5, 1 + (i % 4)]);
    const slot = fitOnAssignedPlane('Langloch', slotPts, plane);
    expect(height(slot)).toBeLessThan(1e-6);
    const line = fitOnAssignedPlane('Linie', [[0, 0, 1], [12, 0, 7], [24, 0.4, 3], [36, -0.2, 9]], plane);
    expect(height(line)).toBeLessThan(1e-6);
    const cyl = fitOnAssignedPlane('Zylinder', ring, plane);
    expect(cyl.type).toBe('Zylinder');
    expect(height(cyl)).toBeLessThan(1e-6);
    expect(cyl.normal[2]).toBeCloseTo(1, 6);
  });
});
