// 2026.0.73: a click confirms a distance or an angle; a datum says which degrees of freedom it locks.
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { parseSTL } from '../src/core/io';
import { MeshTopology } from '../src/core/region';
import { circleOnOpening } from '../src/core/aux';
import { dimClickDecision } from '../src/core/dimplace';
import { applyDatumConstraints, computeCSys, datumChoices, defaultLock, dofBreakdown, newCSys, suggestOrigin, toLocal, usableAs } from '../src/core/csys';
import { dot, unit } from '../src/core/linalg';
import type { Feature } from '../src/core/features';

const F = (id: number, type: string, center: number[], normal: number[]): Feature => ({
  id, name: 'f' + id, type, pointCount: 8, method: 'Klick',
  measured: { type, center, normal, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 },
} as Feature);

describe('click confirms, drag moves', () => {
  it('a distance click creates and a drag does not', () => {
    expect(dimClickDecision(0, 2, true)).toBe('create');
    expect(dimClickDecision(2, 2, true)).toBe('create');
    expect(dimClickDecision(5, 0, true)).toBe('move');
    expect(dimClickDecision(0, 0, false)).toBe('ignore');
  });
  it('an angle click creates and a drag does not', () => {
    expect(dimClickDecision(1, -1, true)).toBe('create');
    expect(dimClickDecision(-6, 1, true)).toBe('move');
    expect(dimClickDecision(0, 4, false)).toBe('ignore');
  });
});

describe('datum degrees of freedom', () => {
  const circle = F(1, 'Kreis', [10, 20, 5], [0, 0, 1]);
  const tilted = F(2, 'Kreis', [10, 20, 5], unit([0, 3, 4]));
  const side = F(3, 'Ebene', [0, 0, 0], [1, 0, 0]);
  const end = F(4, 'Ebene', [0, 0, 0], [0, 1, 0]);
  const point = F(5, 'Punkt', [4, 5, 6], [0, 0, 1]);
  const feats = new Map<number, Feature>([[1, circle], [2, tilted], [3, side], [4, end], [5, point]]);

  it('a circle used as an axis without a constraint does not put the origin on the center', () => {
    const cs = newCSys(1, 'Legacy');
    cs.primary.fid = 1;
    suggestOrigin(cs, feats);
    const o = computeCSys(cs, feats).frame!.o;
    expect(o[0]).toBeCloseTo(10);
    expect(o[1]).toBeCloseTo(20);
    expect(o[2]).toBeCloseTo(0);
    expect(cs.primary.lock).toBeUndefined();
  });

  it('circle primary, origin only: the origin is the center and the secondary sets the direction', () => {
    const cs = newCSys(2, 'Origin');
    cs.primary = { fid: 2, axis: 'Z', flip: false, lock: 'origin' };
    cs.secondary = { fid: 3, axis: 'X', flip: false, lock: 'both' };
    cs.tertiary = { fid: 4, axis: 'Y', flip: false, lock: 'direction' };
    suggestOrigin(cs, feats);
    applyDatumConstraints(cs, feats);
    const r = computeCSys(cs, feats);
    expect(r.error).toBeUndefined();
    expect(r.frame!.o.map((v) => +v.toFixed(9))).toEqual([10, 20, 5]);
    expect(dot(r.frame!.R[0], [1, 0, 0])).toBeCloseTo(1);
    expect(dot(r.frame!.R[1], [0, 1, 0])).toBeCloseTo(1);
    expect(dot(r.frame!.R[2], tilted.measured!.normal)).toBeLessThan(0.95);
    expect(toLocal(r.frame!, [10, 20, 5]).map((v) => +v.toFixed(9))).toEqual([0, 0, 0]);
    const gap = dofBreakdown(cs, feats);
    expect(gap.locked).toBe(6);
    expect(gap.missing).toEqual([]);
  });

  it('circle primary, direction and origin: Z is the plane normal and the origin is the center', () => {
    const cs = newCSys(3, 'Both');
    cs.primary = { fid: 2, axis: 'Z', flip: false, lock: 'both' };
    suggestOrigin(cs, feats);
    applyDatumConstraints(cs, feats);
    expect([cs.origin.X.fid, cs.origin.Y.fid, cs.origin.Z.fid]).toEqual([2, 2, 2]);
    const r = computeCSys(cs, feats);
    expect(r.frame!.o.map((v) => +v.toFixed(9))).toEqual([10, 20, 5]);
    expect(dot(r.frame!.R[2], tilted.measured!.normal)).toBeCloseTo(1);
    expect(toLocal(r.frame!, tilted.measured!.center).every((v) => Math.abs(v) < 1e-9)).toBe(true);
    const gap = dofBreakdown(cs, feats);
    expect(gap.rot.X && gap.rot.Y && !gap.rot.Z).toBe(true);
    expect(gap.missing.some((m) => m.includes('Rotation about Z'))).toBe(true);
  });

  it('a point cannot be a direction, and a parallel secondary is disabled', () => {
    expect(usableAs('Punkt', 'primary')).toBe(true);
    expect(usableAs('Abstand', 'primary')).toBe(false);
    expect(defaultLock('Punkt')).toBe('origin');
    expect(defaultLock('Kreis')).toBe('both');
    const pointChoices = datumChoices('Punkt', null, [], 3, 3);
    expect(pointChoices.find((c) => c.id === 'direction')!.enabled).toBe(false);
    expect(pointChoices.find((c) => c.id === 'direction')!.reason).toMatch(/point cannot define a direction/);
    expect(pointChoices.find((c) => c.id === 'origin')!.enabled).toBe(true);
    const parallel = datumChoices('Ebene', [0, 0, 1], [[0, 0, 1]], 1, 3);
    expect(parallel.find((c) => c.id === 'both')!.enabled).toBe(false);
    expect(parallel.find((c) => c.id === 'both')!.reason).toMatch(/Parallel/);
    const full = datumChoices('Kreis', [0, 0, 1], [[1, 0, 0], [0, 1, 0]], 0, 0);
    expect(full.every((c) => !c.enabled)).toBe(true);
    expect(full.find((c) => c.id === 'direction')!.reason).toMatch(/already locked/);
  });

  it('a plane system with no lock is unchanged by the new origin pass', () => {
    const cs = newCSys(4, 'Planes');
    cs.primary.fid = 3; cs.secondary.fid = 4;
    suggestOrigin(cs, feats);
    const before = JSON.stringify(cs);
    applyDatumConstraints(cs, feats);
    expect(JSON.stringify(cs)).toBe(before);
    expect(computeCSys(cs, feats).error).toBeUndefined();
  });

  it('a point primary locks the origin and leaves the rotations open', () => {
    const cs = newCSys(5, 'Point');
    cs.primary = { fid: 5, axis: 'Z', flip: false, lock: 'origin' };
    suggestOrigin(cs, feats);
    applyDatumConstraints(cs, feats);
    const r = computeCSys(cs, feats);
    expect(r.frame!.o.map((v) => +v.toFixed(9))).toEqual([4, 5, 6]);
    const gap = dofBreakdown(cs, feats);
    expect(gap.trans).toEqual({ X: true, Y: true, Z: true });
    expect(gap.missing.filter((m) => m.startsWith('Rotation')).length).toBe(3);
  });
});

describe.skipIf(!existsSync('tests/fixtures/samples/multifeature.stl.gz'))('circle on the demo part', () => {
  if (!existsSync('tests/fixtures/samples/multifeature.stl.gz')) return;
  const raw = gunzipSync(readFileSync('tests/fixtures/samples/multifeature.stl.gz'));
  const mesh = parseSTL(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer, 'mf');
  const topo = new MeshTopology(mesh);
  const P = mesh.positions, idx = mesh.indices, fn = mesh.faceNormals!;
  const nt = idx.length / 3;
  function opening() {
    for (let t = 0; t < nt; t += 70) {
      const q: [number, number, number] = [
        (P[3 * idx[3 * t]] + P[3 * idx[3 * t + 1]] + P[3 * idx[3 * t + 2]]) / 3,
        (P[3 * idx[3 * t] + 1] + P[3 * idx[3 * t + 1] + 1] + P[3 * idx[3 * t + 2] + 1]) / 3,
        (P[3 * idx[3 * t] + 2] + P[3 * idx[3 * t + 1] + 2] + P[3 * idx[3 * t + 2] + 2]) / 3,
      ];
      if (Math.abs(fn[3 * t + 2]) > 0.35 || q[2] < 0.4 || q[2] > 16) continue;
      const hit = circleOnOpening(mesh, topo, t, q);
      const R = hit?.fit.radius ?? 0;
      if (hit?.fit.type === 'Kreis' && hit.plane.normal[2] > 0.9 && R > 3 && R < 22) return hit;
    }
    throw new Error('no circle on the demo part');
  }
  const hit = opening();
  const circle = F(1, 'Kreis', hit.fit.center, hit.fit.normal ?? hit.plane.normal);
  const side = F(2, 'Ebene', [0, 0, 0], [1, 0, 0]);
  const feats = new Map<number, Feature>([[1, circle], [2, side]]);

  it('origin only and direction plus origin both sit on the fitted center', () => {
    const originOnly = newCSys(1, 'C');
    originOnly.primary = { fid: 1, axis: 'Z', flip: false, lock: 'origin' };
    originOnly.secondary = { fid: 2, axis: 'X', flip: false, lock: 'direction' };
    suggestOrigin(originOnly, feats);
    applyDatumConstraints(originOnly, feats);
    const a = computeCSys(originOnly, feats).frame!;
    expect(a.o[0]).toBeCloseTo(circle.measured!.center[0], 8);
    expect(a.o[1]).toBeCloseTo(circle.measured!.center[1], 8);
    expect(a.o[2]).toBeCloseTo(circle.measured!.center[2], 8);
    expect(dot(a.R[0], [1, 0, 0])).toBeCloseTo(1, 6);

    const both = newCSys(2, 'D');
    both.primary = { fid: 1, axis: 'Z', flip: false, lock: 'both' };
    suggestOrigin(both, feats);
    applyDatumConstraints(both, feats);
    const b = computeCSys(both, feats).frame!;
    expect(b.o[0]).toBeCloseTo(circle.measured!.center[0], 8);
    expect(b.o[1]).toBeCloseTo(circle.measured!.center[1], 8);
    expect(b.o[2]).toBeCloseTo(circle.measured!.center[2], 8);
    expect(dot(b.R[2], unit(circle.measured!.normal))).toBeCloseTo(1, 6);
  });
});
