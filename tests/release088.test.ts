import { describe, expect, it } from 'vitest';
import { radiusGap } from '../src/core/cadnominal';
import { sameSurfaceIds } from '../src/core/cadjoin';
import { edgeSegments } from '../src/core/cadedge';
import { whiskerLength } from '../src/core/exag';
import { icpPointToPlane } from '../src/core/align';
import { asNode, nodeToJSON } from '../src/core/featuremodel';
import { fitPlane, type FitResult } from '../src/core/fit';
import { fitPlaneIndexed } from '../src/core/fitall';
import { nominalReexParams } from '../src/core/cadnominal';
import { reextract } from '../src/core/reextract';
import { analyticShell } from '../src/core/trim';
import { applyPose } from '../src/core/trimcache';
import type { Vec3 } from '../src/core/linalg';

describe('2026.0.88 features on a large aligned scan', () => {
  it('warns on a small radius that leaves the nominal', () => {
    expect(radiusGap(0.3, 0.595)).toBeGreaterThan(0.2);
    expect(radiusGap(8.5, 9.15)).toBeGreaterThan(0.5);
    expect(radiusGap(6.02, 6.1)).toBeNull();
  });

  it('keeps the clicked cylinder and does not take a different hole', () => {
    const big: FitResult = { type: 'Zylinder', center: [0, 0, 0], normal: [0, 0, 1], radius: 30, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 };
    const ring = (r: number, z: number) => {
      const pts: [number, number, number][] = [];
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        pts.push([r * Math.cos(a), r * Math.sin(a), z]);
      }
      return pts;
    };
    const cyl = (id: number, r: number) => ({
      id, samples: ring(r, 0),
      geom: { type: 'Zylinder' as const, origin: [0, 0, 0] as [number, number, number], normal: [0, 0, 1] as [number, number, number], radius: r, t0: -5, t1: 5, edges: [] },
    });
    const ids = sameSurfaceIds([cyl(1, 30), cyl(2, 6)], 1, big, false, 50);
    expect(ids).toEqual([1]);
  });

  it('draws CAD edges as separate segments and skips a chord across the part', () => {
    const loop: [number, number, number][] = [[0, 0, 0], [1, 0, 0], [1, 1, 0], [40, 40, 0], [41, 40, 0]];
    const seg = edgeSegments(loop);
    const pairs = seg.length / 6;
    expect(pairs).toBeGreaterThan(0);
    for (let i = 0; i < seg.length; i += 6) {
      const d = Math.hypot(seg[i + 3] - seg[i], seg[i + 4] - seg[i + 1], seg[i + 5] - seg[i + 2]);
      expect(d).toBeLessThan(5);
    }
  });

  it('caps whiskers on a small feature with a large deviation', () => {
    const shown = whiskerLength(1, 50, 2);
    expect(Math.abs(shown)).toBeLessThanOrEqual(2);
    expect(Math.abs(shown)).toBeGreaterThan(1);
    expect(Math.abs(whiskerLength(0.05, 50, 80))).toBeLessThan(20);
  });

  it('stores the alignment id on the feature', () => {
    const fit: FitResult = { type: 'Ebene', center: [0, 0, 0], normal: [0, 0, 1], rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 4 };
    const node = asNode({ id: 4, name: 'Plane 1', type: 'Ebene', alignId: 3, ist: { source: 'extracted', pointCount: 4, method: 'aus Soll', fit } });
    const json = nodeToJSON(node);
    expect(json.alignId).toBe(3);
    const again = asNode(json as object);
    expect((again as { alignId?: number }).alignId).toBe(3);
  });

  it('puts extracted points on the face after a non-identity alignment', () => {
    const pose = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10, 0, 0, 1];
    const local = new Float32Array([0, 0, 0, 1, 0, 0]);
    const world = applyPose(local, pose);
    expect(world[0]).toBeCloseTo(10);
    expect(world[3]).toBeCloseTo(11);
    const back = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const same = applyPose(local, back);
    expect(same[0]).toBe(0);
  });

  it('fits every point, including one extreme that a stride would skip', () => {
    const n = 20002;
    const pos = new Float64Array(n * 3);
    const idx = new Uint32Array(n);
    const pts: Vec3[] = [];
    for (let i = 0; i < n; i++) {
      idx[i] = i;
      const x = (i % 200) * 0.1, y = Math.floor(i / 200) * 0.1, z = i === n - 1 ? 1 : 0;
      pos[3 * i] = x; pos[3 * i + 1] = y; pos[3 * i + 2] = z;
      pts.push([pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]]);
    }
    const ref = fitPlane(pts);
    const got = fitPlaneIndexed(pos, idx);
    expect(got.form).toBe(ref.form);
    expect(got.rms).toBe(ref.rms);
    expect(got.center[0]).toBe(ref.center[0]);
    expect(got.center[1]).toBe(ref.center[1]);
    expect(got.center[2]).toBe(ref.center[2]);
    expect(got.normal[0]).toBe(ref.normal[0]);
    expect(got.normal[1]).toBe(ref.normal[1]);
    expect(got.normal[2]).toBe(ref.normal[2]);
    const skipped = new Uint32Array(n / 2);
    for (let i = 0; i < skipped.length; i++) skipped[i] = i * 2;
    const sub = fitPlaneIndexed(pos, skipped);
    expect(got.form).toBeGreaterThan(0.5);
    expect(sub.form).toBeLessThan(got.form * 0.5);
    const nominal: FitResult = { type: 'Ebene', center: [0, 0, 0], normal: [0, 0, 1], rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 4 };
    const extracted = reextract(nominal, pos, null, new Uint32Array(0), { ...nominalReexParams(nominal, 2), angleOn: false, sigmaOn: false, iterations: 2 }, [[0, 0, 0], [20, 0, 0], [20, 10, 0], [0, 10, 0]]);
    expect(Array.from(extracted.indices)).toContain(n - 1);
    expect(extracted.fit.form).toBeGreaterThan(0.5);
  });

  it('keeps points on the trimmed face and drops a neighbouring surface', () => {
    const loops: Vec3[][] = [[[0, 0, 0], [10, 0, 0], [10, 4, 0], [4, 4, 0], [4, 10, 0], [0, 10, 0]]];
    const xyz: number[] = [];
    const add = (x: number, y: number, z: number) => { xyz.push(x, y, z); return xyz.length / 3 - 1; };
    for (let x = 0; x <= 10; x++) for (let y = 0; y <= 4; y++) add(x, y, 0);
    for (let x = 0; x <= 4; x++) for (let y = 5; y <= 10; y++) add(x, y, 0);
    const intruder = add(8, 8, 0);
    const wall = add(2, 2, 5);
    const onFace = 2 * 5 + 2;
    const nominal: FitResult = { type: 'Ebene', center: [5, 5, 0], normal: [0, 0, 1], rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 4 };
    const r = reextract(nominal, new Float32Array(xyz), null, new Uint32Array(0), { ...nominalReexParams(nominal, 2), faceLoops: loops, angleOn: false, iterations: 2 }, loops[0]);
    const kept = Array.from(r.indices);
    expect(kept).not.toContain(intruder);
    expect(kept).not.toContain(wall);
    expect(kept).toContain(onFace);
    expect(kept.length).toBeGreaterThan(20);
  });

  it('fits a circle of radius 6.02 and drops a few points on the neighbouring ring', () => {
    const R = 6.02;
    const xyz: number[] = [];
    const seeds: Vec3[] = [];
    for (let i = 0; i < 180; i++) {
      const a = (i / 180) * Math.PI * 2;
      const x = R * Math.cos(a) + 0.01 * Math.sin(3 * a), y = R * Math.sin(a);
      xyz.push(x, y, 0.05 * Math.cos(2 * a));
      if (i % 15 === 0) seeds.push([R * Math.cos(a), R * Math.sin(a), 0]);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      xyz.push(7.2 * Math.cos(a), 7.2 * Math.sin(a), 0);
    }
    const nominal: FitResult = { type: 'Kreis', center: [0, 0, 0], normal: [0, 0, 1], radius: R, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 };
    const r = reextract(nominal, new Float32Array(xyz), null, new Uint32Array(0), { ...nominalReexParams(nominal, 2), angleOn: false }, seeds);
    expect(r.indices.length).toBeGreaterThan(100);
    expect(Math.abs((r.fit.radius ?? 0) - R)).toBeLessThan(0.1);
  });

  it('finds an offset tilted circle that a 0.35 mm band around the nominal would miss', () => {
    const R = 30.96;
    const tilt = 4 * Math.PI / 180;
    const cy = Math.cos(tilt), sy = Math.sin(tilt);
    const place = (x: number, y: number, z: number): [number, number, number] => [x + 1, y * cy - z * sy, y * sy + z * cy + 0.7];
    const xyz: number[] = [];
    const seeds: Vec3[] = [];
    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      xyz.push(...place(R * Math.cos(a), R * Math.sin(a), 0));
      if (i % 10 === 0) seeds.push([31 * Math.cos(a), 31 * Math.sin(a), 0]);
    }
    const nominal: FitResult = { type: 'Kreis', center: [0, 0, 0], normal: [0, 0, 1], radius: 31, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 };
    const r = reextract(nominal, new Float32Array(xyz), null, new Uint32Array(0), { ...nominalReexParams(nominal, 2), angleOn: false }, seeds);
    expect(r.indices.length).toBeGreaterThan(40);
    expect(Math.abs((r.fit.radius ?? 0) - R)).toBeLessThan(0.1);
  });

  it('fits a small cylinder from its wall and ignores a distant cluster', () => {
    const xyz: number[] = [];
    const seeds: Vec3[] = [];
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      const z = ((i % 8) - 3.5) * 0.4;
      xyz.push(0.55 * Math.cos(a), 0.55 * Math.sin(a), z);
      if (i % 12 === 0) seeds.push([0.3 * Math.cos(a), 0.3 * Math.sin(a), z]);
    }
    const far = xyz.length / 3;
    for (let i = 0; i < 30; i++) xyz.push(20, (i - 15) * 0.2, 0);
    const nominal: FitResult = { type: 'Zylinder', center: [0, 0, 0], normal: [0, 0, 1], radius: 0.3, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 };
    const r = reextract(nominal, new Float32Array(xyz), null, new Uint32Array(0), { ...nominalReexParams(nominal, 2), angleOn: false }, seeds);
    expect(r.fit.radius ?? 0).toBeGreaterThan(0.4);
    expect(r.fit.radius ?? 0).toBeLessThan(0.8);
    expect(Array.from(r.indices).some((id) => id >= far)).toBe(false);
  });

  it('keeps a plane that the scan actually touches and drops points far from the trim', () => {
    const loops: Vec3[][] = [[[0, 0, 0], [20, 0, 0], [20, 20, 0], [0, 20, 0]]];
    const xyz: number[] = [];
    const add = (x: number, y: number, z: number) => { xyz.push(x, y, z); return xyz.length / 3 - 1; };
    const near: number[] = [];
    for (let x = 1; x <= 18; x += 2) for (let y = 1; y <= 18; y += 2) near.push(add(x, y, 0.11));
    const far = add(8, 8, 0);
    xyz[far * 3] = 40; xyz[far * 3 + 1] = 8; xyz[far * 3 + 2] = 0.1;
    const bogus: Vec3[][] = [[[1000, 1000, 0], [1010, 1000, 0], [1010, 1010, 0], [1000, 1010, 0]]];
    const nominal: FitResult = { type: 'Ebene', center: [10, 10, 0], normal: [0, 0, 1], rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 4 };
    const seeds = loops[0];
    const missed = reextract(nominal, new Float32Array(xyz), null, new Uint32Array(0), { ...nominalReexParams(nominal, 2), faceLoops: bogus, angleOn: false, sigmaOn: false }, seeds);
    expect(missed.short).toBe(true);
    expect(missed.indices.length).toBeLessThan(5);
    const trimmed = reextract(nominal, new Float32Array(xyz), null, new Uint32Array(0), { ...nominalReexParams(nominal, 2), faceLoops: loops, angleOn: false, sigmaOn: false }, seeds);
    const kept = Array.from(trimmed.indices);
    expect(kept.length).toBeGreaterThan(10);
    expect(kept).not.toContain(far);
  });

  it('rejects the opposite wall of a partial cylinder', () => {
    const R = 10;
    const loop: Vec3[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = -Math.PI / 2 + (i / 24) * Math.PI;
      loop.push([R * Math.cos(a), R * Math.sin(a), 0]);
    }
    for (let i = 24; i >= 0; i--) {
      const a = -Math.PI / 2 + (i / 24) * Math.PI;
      loop.push([R * Math.cos(a), R * Math.sin(a), 8]);
    }
    const xyz: number[] = [];
    const add = (x: number, y: number, z: number) => { xyz.push(x, y, z); return xyz.length / 3 - 1; };
    const front: number[] = [];
    for (let i = 0; i <= 8; i++) {
      const a = -Math.PI / 3 + (i / 8) * (2 * Math.PI / 3);
      front.push(add(R * Math.cos(a), R * Math.sin(a), 4));
    }
    const back = add(-R, 0, 4);
    const nominal: FitResult = { type: 'Zylinder', center: [0, 0, 4], normal: [0, 0, 1], radius: R, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 };
    const r = reextract(nominal, new Float32Array(xyz), null, new Uint32Array(0), { ...nominalReexParams(nominal, 2), faceLoops: [loop], angleOn: false, iterations: 1 }, loop);
    const kept = Array.from(r.indices);
    for (const id of front) expect(kept).toContain(id);
    expect(kept).not.toContain(back);
  });

  it('rejects fillet run-in and a neighbouring face inside the search band', () => {
    const R = 10;
    const xyz: number[] = [];
    const nrm: number[] = [];
    const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => { xyz.push(x, y, z); nrm.push(nx, ny, nz); };
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      for (const z of [-3, -1, 1, 3]) push(R * c, R * s, z, c, s, 0);
    }
    const tilt = 40 * Math.PI / 180;
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      push((R + 0.8) * c, (R + 0.8) * s, 3.5, c * Math.cos(tilt), s * Math.cos(tilt), Math.sin(tilt));
      push((R + 1.2) * c, (R + 1.2) * s, 2, 0, 0, 1);
    }
    const seeds: Vec3[] = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      seeds.push([R * Math.cos(a), R * Math.sin(a), -4]);
      seeds.push([R * Math.cos(a), R * Math.sin(a), 4]);
    }
    const nominal: FitResult = { type: 'Zylinder', center: [0, 0, 0], normal: [0, 0, 1], radius: R, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 };
    const r = reextract(nominal, new Float32Array(xyz), new Float32Array(nrm), new Uint32Array(0), { ...nominalReexParams(nominal, 2), angleOn: true, maxAngleDeg: 20, sigmaOn: true, sigma: 3 }, seeds);
    expect(Math.abs((r.fit.radius ?? 0) - R)).toBeLessThan(0.02);
    expect(r.removedAngle ?? 0).toBeGreaterThan(0);
  });

  it('keeps a circle edge and drops the fillet and the face beside it', () => {
    const R = 6.02;
    const xyz: number[] = [];
    const nrm: number[] = [];
    const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => { xyz.push(x, y, z); nrm.push(nx, ny, nz); };
    const seeds: Vec3[] = [];
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      push(R * c, R * s, 0.02, c, s, 0);
      if (i % 8 === 0) seeds.push([R * c, R * s, 0]);
    }
    const tilt = 40 * Math.PI / 180;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      push((R + 0.5) * c, (R + 0.5) * s, 0.45, c * Math.cos(tilt), s * Math.cos(tilt), Math.sin(tilt));
      push((R + 0.6) * c, (R + 0.6) * s, 0.2, 0, 0, 1);
    }
    const nominal: FitResult = { type: 'Kreis', center: [0, 0, 0], normal: [0, 0, 1], radius: R, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 };
    const r = reextract(nominal, new Float32Array(xyz), new Float32Array(nrm), new Uint32Array(0), { ...nominalReexParams(nominal, 2), angleOn: true, maxAngleDeg: 20, sigmaOn: true, sigma: 3 }, seeds);
    expect(r.indices.length).toBeGreaterThan(60);
    expect(Math.abs((r.fit.radius ?? 0) - R)).toBeLessThan(0.02);
  });

  it('does not put the unfiltered cloud back when the angle filter keeps almost nothing', () => {
    const xyz: number[] = [];
    const nrm: number[] = [];
    for (let i = 0; i < 40; i++) {
      xyz.push(i * 0.5, 0, 0);
      nrm.push(1, 0, 0);
    }
    const nominal: FitResult = { type: 'Ebene', center: [10, 0, 0], normal: [0, 0, 1], rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 4 };
    const r = reextract(nominal, new Float32Array(xyz), new Float32Array(nrm), new Uint32Array(0), { ...nominalReexParams(nominal, 2), angleOn: true, maxAngleDeg: 20, sigmaOn: false }, [[0, 0, 0], [20, 0, 0], [20, 1, 0], [0, 1, 0]]);
    expect(r.searched).toBe(40);
    expect(r.removedAngle).toBe(40);
    expect(r.indices.length).toBe(0);
    expect(r.short).toBe(true);
    expect(r.indices.length).not.toBe(r.searched);
  });

  it('finds circle points that sit off the nominal plane', () => {
    const R = 31;
    const xyz: number[] = [];
    const seeds: Vec3[] = [];
    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      xyz.push(R * Math.cos(a), R * Math.sin(a), 1.2);
      if (i % 10 === 0) seeds.push([R * Math.cos(a), R * Math.sin(a), 0]);
    }
    const nominal: FitResult = { type: 'Kreis', center: [0, 0, 0], normal: [0, 0, 1], radius: R, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 };
    const r = reextract(nominal, new Float32Array(xyz), null, new Uint32Array(0), { ...nominalReexParams(nominal, 2), margin: 0, angleOn: false, sigmaOn: false }, seeds);
    expect(r.indices.length).toBe(120);
    expect(Math.abs((r.fit.radius ?? 0) - R)).toBeLessThan(0.05);
  });

  it('sigma drops a coaxial ring that the angle filter cannot see', () => {
    const R = 10;
    const xyz: number[] = [];
    const nrm: number[] = [];
    const push = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => { xyz.push(x, y, z); nrm.push(nx, ny, nz); };
    for (let i = 0; i < 80; i++) {
      const a = (i / 80) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      for (const z of [-2, 0, 2]) push(R * c, R * s, z, c, s, 0);
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      push((R + 1.2) * c, (R + 1.2) * s, 0, c, s, 0);
    }
    const seeds: Vec3[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      seeds.push([R * Math.cos(a), R * Math.sin(a), -2]);
      seeds.push([R * Math.cos(a), R * Math.sin(a), 2]);
    }
    const nominal: FitResult = { type: 'Zylinder', center: [0, 0, 0], normal: [0, 0, 1], radius: R, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 };
    const r = reextract(nominal, new Float32Array(xyz), new Float32Array(nrm), new Uint32Array(0), { ...nominalReexParams(nominal, 2), angleOn: true, maxAngleDeg: 20, sigmaOn: true, sigma: 3 }, seeds);
    expect(r.removedSigma ?? 0).toBeGreaterThan(0);
    expect(Math.abs((r.fit.radius ?? 0) - R)).toBeLessThan(0.02);
  });

  it('keeps points on the face mesh and drops a coplanar point the oversized wire would allow', () => {
    const positions = new Float32Array([0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0]);
    const indices = new Uint32Array([0, 1, 2, 0, 2, 3]);
    const xyz: number[] = [];
    for (let x = 1; x <= 9; x += 2) for (let y = 1; y <= 9; y += 2) xyz.push(x, y, 0.11);
    const outside = xyz.length / 3;
    xyz.push(24, 5, 0.05);
    const wire: Vec3[][] = [[[-20, -20, 0], [40, -20, 0], [40, 40, 0], [-20, 40, 0]]];
    const nominal: FitResult = { type: 'Ebene', center: [5, 5, 0], normal: [0, 0, 1], rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 4 };
    const r = reextract(nominal, new Float32Array(xyz), null, new Uint32Array(0), {
      ...nominalReexParams(nominal, 2), faceLoops: wire, facePos: positions, faceIdx: indices, angleOn: false, sigmaOn: false,
    }, [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]]);
    const kept = Array.from(r.indices);
    expect(kept.length).toBeGreaterThan(10);
    expect(kept).not.toContain(outside);
    expect(r.short).not.toBe(true);
  });

  it('finds a plane only after the scan is posed into the nominal frame', () => {
    const pose = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 10, 1];
    const local: number[] = [];
    for (let x = 0; x <= 10; x += 2) for (let y = 0; y <= 10; y += 2) local.push(x, y, 0.11);
    const nominal: FitResult = { type: 'Ebene', center: [5, 5, 10], normal: [0, 0, 1], rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 4 };
    const loops: Vec3[][] = [[[0, 0, 10], [10, 0, 10], [10, 10, 10], [0, 10, 10]]];
    const params = { ...nominalReexParams(nominal, 2), faceLoops: loops, angleOn: false, sigmaOn: false };
    const seeds: Vec3[] = [[0, 0, 10], [10, 0, 10], [10, 10, 10], [0, 10, 10]];
    const missed = reextract(nominal, new Float32Array(local), null, new Uint32Array(0), params, seeds);
    expect(missed.short).toBe(true);
    expect(missed.indices.length).toBeLessThan(5);
    const hit = reextract(nominal, applyPose(new Float32Array(local), pose), null, new Uint32Array(0), params, seeds);
    expect(hit.indices.length).toBe(local.length / 3);
    expect(hit.short).not.toBe(true);
  });

  it('builds whisker geometry for a small cylinder that has no point index', () => {
    const fit: FitResult = { type: 'Zylinder', center: [0, 0, 0], normal: [0, 0, 1], radius: 0.3, length: 0.4, rms: 0, form: 0.05, maxPos: 0.05, maxNeg: 0, n: 0 };
    const shell = analyticShell(fit, new Float32Array(0), undefined, 24, { span: 'wall' });
    expect(shell.tri.length).toBeGreaterThan(0);
    expect(shell.edges).toBeDefined();
  });

  it('recovers the same shift on a small and a larger cloud', () => {
    const cloud = (n: number) => {
      const src: [number, number, number][] = [];
      const tgt: { p: [number, number, number]; n: [number, number, number] }[] = [];
      const side = Math.max(4, Math.round(Math.sqrt(n / 2)));
      for (let i = 0; i < side; i++) for (let j = 0; j < side; j++) {
        src.push([i, j, 0]);
        tgt.push({ p: [i + 1, j, 0], n: [0, 0, 1] });
        src.push([0, j, i]);
        tgt.push({ p: [1, j, i], n: [1, 0, 0] });
      }
      return icpPointToPlane(src, tgt, { maxDist: 3, iters: 15 });
    };
    const small = cloud(400);
    const large = cloud(2000);
    for (let k = 0; k < 16; k++) expect(Math.abs(small.matrix[k] - large.matrix[k])).toBeLessThan(0.05);
    expect(Math.abs(small.rms - large.rms)).toBeLessThan(0.05);
    expect(large.n).toBeGreaterThan(small.n);
  });
});
