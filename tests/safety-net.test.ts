// Pass 1 safety net. Every sweep uses a seeded PRNG. Counts are the variants actually asserted.
import { describe, expect, it } from 'vitest';
import { angleOfVariant, angleVariantResult, displayedAngle } from '../src/core/anglevar';
import { eye, featureBestFit, frame321, icpPointToPlane, invertRigid, kabsch, mul, transformDir, transformPoint, type FrameEl, type Mat4 } from '../src/core/align';
import { jointShell, pointsOnShell, sameSurfaceIds } from '../src/core/cadjoin';
import { circleArc } from '../src/cad/curvetype';
import { colorOf, signedDistances } from '../src/core/colormap';
import { distanceComponent } from '../src/core/dim';
import { measurePair } from '../src/core/dimpair';
import { evaluate, type Control, type Feature } from '../src/core/features';
import { axisFromNormals, fitCircle3D, fitCone, fitCylinder, fitLine, fitPlane, fitSlot, fitSphere, fitType, type FitResult } from '../src/core/fit';
import { createHistory, historyRecord, historyRedo, historyUndo } from '../src/core/history';
import { parseOBJ, parsePLY, parseSTL, parseXYZ } from '../src/core/io';
import { add, basis, dot, norm, scale, sub, unit, type Vec3 } from '../src/core/linalg';
import { coneFromPicks, cylinderFromPicks, slotFromPicks } from '../src/core/pickfit';
import { reextract } from '../src/core/reextract';
import { packIndices, readProject, writeProject } from '../src/project';
import { cone, cylinder, plane, rng, slot, sphere } from './synth';

const POSES = 16;
const RADII = [0.05, 0.2, 1, 8, 40, 250, 2500];
const CONE_ANGLES = [2, 8, 20, 45, 70];

function mulberry(seed: number) {
  return rng(seed);
}

function quatMat(r: () => number): Mat4 {
  let q = [r() - 0.5, r() - 0.5, r() - 0.5, r() - 0.5];
  const l = Math.hypot(...q) || 1;
  q = q.map((x) => x / l);
  const w = q[0], x = q[1], y = q[2], z = q[3];
  const R = [
    [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
    [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
    [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
  ];
  const t: Vec3 = [(r() - 0.5) * 800, (r() - 0.5) * 800, (r() - 0.5) * 800];
  return [R[0][0], R[1][0], R[2][0], 0, R[0][1], R[1][1], R[2][1], 0, R[0][2], R[1][2], R[2][2], 0, t[0], t[1], t[2], 1];
}

function applyPts(m: Mat4, pts: Vec3[]): Vec3[] {
  return pts.map((p) => transformPoint(m, p));
}

function applyN(m: Mat4, nrm: Vec3[]): Vec3[] {
  return nrm.map((n) => transformDir(m, n));
}

function finiteFit(fit: FitResult, label: string) {
  const nums = [fit.rms, fit.form, fit.radius, fit.diameter, fit.length, fit.halfAngle, fit.width, fit.angle, ...fit.center, ...fit.normal, ...(fit.apex ?? []), ...(fit.direction ?? [])];
  for (const v of nums) {
    if (v == null) continue;
    expect(Number.isFinite(v), `${label} produced ${v}`).toBe(true);
  }
}

function close(a: number, b: number, abs = 1e-6, rel = 1e-6) {
  expect(Math.abs(a - b)).toBeLessThanOrEqual(abs + rel * Math.max(Math.abs(a), Math.abs(b), 1));
}

function ang(a: Vec3, b: Vec3) {
  const d = Math.min(1, Math.abs(dot(unit(a), unit(b))));
  return Math.acos(d) * 180 / Math.PI;
}

describe('rigid pose leaves sizes and angles unchanged', () => {
  const r = mulberry(2026081);
  const poses = Array.from({ length: POSES }, () => quatMat(r));

  it(`cylinder, sphere, plane and circle across ${POSES} poses`, () => {
    const cyl = cylinder([3, -2, 1], [0, 0, 1], 12.5, 30, 64, 0, 11);
    const sph = sphere([1, 2, 3], 7, 48, 0, 12);
    const pl = plane([0, 0, 4], [0, 0, 1], 20, 36, 0, 13);
    const base = fitCylinder(cyl.P, axisFromNormals(cyl.N).axis);
    const baseS = fitSphere(sph.P);
    const baseP = fitPlane(pl.P, pl.N[0]);
    const baseC = fitCircle3D(cyl.P.slice(0, 24), [0, 0, 1]);
    finiteFit(base, 'cylinder');
    for (const m of poses) {
      const c = fitCylinder(applyPts(m, cyl.P), axisFromNormals(applyN(m, cyl.N)).axis);
      const s = fitSphere(applyPts(m, sph.P));
      const p = fitPlane(applyPts(m, pl.P));
      const k = fitCircle3D(applyPts(m, cyl.P.slice(0, 24)), transformDir(m, [0, 0, 1]));
      finiteFit(c, 'posed cylinder'); finiteFit(s, 'posed sphere'); finiteFit(p, 'posed plane'); finiteFit(k, 'posed circle');
      close(c.radius!, base.radius!, 1e-4, 1e-6);
      close(c.length!, base.length!, 1e-4, 1e-6);
      close(c.form, base.form, 1e-4, 1e-4);
      close(s.radius!, baseS.radius!, 1e-4, 1e-6);
      close(s.form, baseS.form, 1e-4, 1e-4);
      close(p.form, baseP.form, 1e-5, 1e-4);
      expect(Math.abs(dot(p.normal, transformDir(m, baseP.normal)))).toBeGreaterThan(0.999);
      close(k.radius!, baseC.radius!, 1e-4, 1e-6);
    }
  });

  it('cone half-angle and slot size survive the same poses', () => {
    const co = cone([0, 0, 0], [0, 0, 1], 20 * Math.PI / 180, 8, 24, 72, 0, 21);
    const sl = slot([0, 0, 0], 30, 8, 4, 80, 0, 22);
    const base = fitCone(co.P, co.N);
    const baseS = fitSlot(sl.P, [0, 0, 1]);
    finiteFit(base, 'cone'); finiteFit(baseS, 'slot');
    for (const m of poses.slice(0, 8)) {
      const c = fitCone(applyPts(m, co.P), applyN(m, co.N));
      const s = fitSlot(applyPts(m, sl.P), transformDir(m, [0, 0, 1]));
      finiteFit(c, 'posed cone'); finiteFit(s, 'posed slot');
      close(c.halfAngle!, base.halfAngle!, 1e-3, 1e-4);
      close(s.width!, baseS.width!, 1e-3, 1e-4);
      close(s.length!, baseS.length!, 1e-2, 1e-4);
    }
  });

  it('inter-feature angle and plane distance stay invariant', () => {
    const a = fitLine([[0, 0, 0], [10, 0, 0], [20, 0, 0]], { center: [0, 0, 0], normal: [0, 0, 1] });
    const b = fitLine([[0, 0, 0], [0, 10, 0], [0, 20, 0]], { center: [0, 0, 0], normal: [0, 0, 1] });
    const pa = fitPlane([[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]]);
    const pb = fitPlane([[0, 0, 5], [1, 0, 5], [0, 1, 5], [1, 1, 5]]);
    const theta = ang(a.direction!, b.direction!);
    const gap = norm(sub(measurePair(pa, pb).p2, measurePair(pa, pb).p1));
    for (const m of poses) {
      const A = fitLine(applyPts(m, [[0, 0, 0], [10, 0, 0], [20, 0, 0]]));
      const B = fitLine(applyPts(m, [[0, 0, 0], [0, 10, 0], [0, 20, 0]]));
      const PA = fitPlane(applyPts(m, [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]]));
      const PB = fitPlane(applyPts(m, [[0, 0, 5], [1, 0, 5], [0, 1, 5], [1, 1, 5]]));
      close(ang(A.direction!, B.direction!), theta, 1e-4, 0);
      const d = measurePair(PA, PB);
      close(norm(sub(d.p2, d.p1)), gap, 1e-6, 1e-6);
      close(distanceComponent(sub(d.p2, d.p1), '3D'), gap, 1e-6, 1e-6);
    }
  });

  it('picked cylinder, cone and slot keep radius and length', () => {
    for (const m of poses.slice(0, 8)) {
      const R = 6, L = 14;
      const circ: Vec3[] = [[R, 0, 0], [0, R, 0], [-R, 0, 0]];
      const cyl = cylinderFromPicks([...circ, [R, 0, L]]);
      const posed = cylinderFromPicks(applyPts(m, [...circ, [R, 0, L]]));
      close(posed.radius!, cyl.radius!, 1e-6, 1e-8);
      close(posed.length!, cyl.length!, 1e-6, 1e-8);
      const conePts: Vec3[] = [[4, 0, 0], [0, 4, 0], [-4, 0, 0], [8, 0, 10]];
      const co = coneFromPicks(conePts);
      const co2 = coneFromPicks(applyPts(m, conePts));
      close(co2.halfAngle!, co.halfAngle!, 1e-6, 1e-6);
      close(co2.length!, co.length!, 1e-5, 1e-6);
      const slotPts: Vec3[] = [[4, 0, 0], [0, 4, 0], [-4, 0, 0], [24, 0, 0], [20, 4, 0]];
      const sl = slotFromPicks(slotPts);
      const sl2 = slotFromPicks(applyPts(m, slotPts));
      close(sl2.width!, sl.width!, 1e-4, 1e-5);
      close(sl2.length!, sl.length!, 1e-3, 1e-4);
    }
  });
});

describe('extreme sizes, angles, arcs and unsewn shells', () => {
  it('fits cylinders from a hairline radius up to metres', () => {
    for (const radius of RADII) {
      const cloud = cylinder([0, 0, 0], [0.2, 0.3, 0.9], radius, radius * 4, 48, 0, 1000 + Math.round(radius * 10));
      const fit = fitCylinder(cloud.P, axisFromNormals(cloud.N).axis);
      finiteFit(fit, `r=${radius}`);
      close(fit.radius!, radius, Math.max(1e-4, radius * 1e-4), 1e-4);
      expect(fit.form).toBeLessThan(Math.max(1e-3, radius * 1e-4));
    }
  });

  it('fits shallow and steep cones', () => {
    for (const deg of CONE_ANGLES) {
      const cloud = cone([0, 0, 0], [0, 0, 1], deg * Math.PI / 180, 10, 30, 80, 0, 3000 + deg);
      const fit = fitCone(cloud.P, cloud.N);
      finiteFit(fit, `cone ${deg}`);
      close(fit.halfAngle! * 180 / Math.PI, deg, 0.35, 0);
    }
  });

  it('angle variants at 0°, 90° and 180° and the values between them', () => {
    for (const x of [0, 1e-6, 0.01, 45, 90, 135, 179.999, 180]) {
      close(angleOfVariant(x, 'acute'), x, 0, 0);
      close(angleOfVariant(x, 'supplement'), 180 - x, 1e-9, 0);
      close(angleOfVariant(x, 'explement'), 360 - x, 1e-9, 0);
      close(displayedAngle(x, 'explement', true), 180 + x, 1e-9, 0);
      const row = angleVariantResult(x, 90, 'supplement');
      close(row.actual, 180 - x, 1e-9, 0);
      close(row.deviation!, (180 - x) - 90, 1e-9, 0);
      expect(Number.isFinite(row.actual)).toBe(true);
    }
  });

  it('a full turn stays a full circle and a partial sweep keeps the midpoint', () => {
    const r = mulberry(77);
    for (let i = 0; i < 12; i++) {
      const radius = 0.2 + r() * 40;
      const center: Vec3 = [r() * 10, r() * 10, r() * 10];
      const normal = unit([r() - 0.5, r() - 0.5, r() - 0.5 || 1]);
      const full = circleArc(center, normal, [center[0] + radius, center[1], center[2]], center, center, Math.PI * 2 * radius, radius);
      expect(full).toBeUndefined();
      const sweep = 0.2 + r() * (Math.PI * 1.6);
      const a0 = (r() - 0.5) * Math.PI;
      const angAt = (a: number): Vec3 => {
        const [u, v] = basis(normal);
        return add(center, add(scale(u, radius * Math.cos(a)), scale(v, radius * Math.sin(a))));
      };
      const arc = circleArc(center, normal, angAt(a0), angAt(a0 + sweep / 2), angAt(a0 + sweep), sweep * radius, radius);
      expect(arc).toBeTruthy();
      close(arc!.sweep, sweep, 1e-6, 1e-6);
      expect(arc!.sweep).toBeGreaterThan(0.15);
      expect(arc!.sweep).toBeLessThan(Math.PI * 2 - 0.05);
    }
  });

  it('joins a tilted 180° half by a joint fit, not by the biased single-face cylinder', () => {
    const a = halfCylinder(0, 10, 0.3);
    const b = halfCylinder(Math.PI, 10, 0.3);
    const tilted = { type: 'Zylinder' as const, center: [2, 0, 7] as Vec3, normal: unit([0.45, 0, 1]), radius: 13, length: 14, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 20 };
    expect(pointsOnShell(tilted, b, 0.5)).toBe(false);
    const joint = jointShell('Zylinder', tilted, a, b);
    expect(joint).toBeTruthy();
    close(joint!.radius!, 10, 0.2, 0.02);
    const faces = [
      { id: 1, geom: null, samples: a },
      { id: 2, geom: null, samples: b },
      { id: 3, geom: null, samples: b.map((p) => [p[0] + 80, p[1], p[2]] as Vec3) },
    ];
    expect(sameSurfaceIds(faces, 1, tilted).slice().sort((x, y) => x - y)).toEqual([1, 2]);
    expect(sameSurfaceIds(faces, 1, tilted, true)).toEqual([1]);
  });

  it('joins unsewn half-shells with a seam gap and a small radius drift, and keeps a bore apart', () => {
    const r = mulberry(81);
    for (let i = 0; i < 8; i++) {
      const radius = 4 + r() * 20;
      const gap = 0.05 + r() * 0.35;
      const drift = (r() - 0.5) * 0.3;
      const a = halfCylinder(0, radius, gap);
      const b = halfCylinder(Math.PI, radius + drift, gap);
      const fit = { type: 'Zylinder' as const, center: [0, 0, 7] as Vec3, normal: [0, 0, 1] as Vec3, radius, length: 14, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 20 };
      const faces = [
        { id: 1, geom: null, samples: a },
        { id: 2, geom: null, samples: b },
        { id: 3, geom: null, samples: b.map((p) => [p[0] + radius * 6, p[1], p[2]] as Vec3) },
      ];
      expect(sameSurfaceIds(faces, 1, fit).slice().sort((x, y) => x - y)).toEqual([1, 2]);
      expect(sameSurfaceIds(faces, 1, fit, true)).toEqual([1]);
    }
    for (let i = 0; i < 4; i++) {
      const ha = (8 + r() * 30) * Math.PI / 180;
      const gap = 0.03;
      const fit = { type: 'Kegel' as const, center: [0, 0, 16] as Vec3, apex: [0, 0, 0] as Vec3, normal: [0, 0, 1] as Vec3, radius: 16 * Math.tan(ha), halfAngle: ha, length: 12, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 20 };
      const faces = [
        { id: 1, geom: null, samples: halfCone(0, ha, gap) },
        { id: 2, geom: null, samples: halfCone(Math.PI, ha, gap) },
      ];
      expect(sameSurfaceIds(faces, 1, fit).slice().sort((x, y) => x - y)).toEqual([1, 2]);
      expect(sameSurfaceIds(faces, 1, fit, true)).toEqual([1]);
    }
  });

  it('too few points throw a clear error, and a minimal legal set stays finite', () => {
    expect(() => fitPlane([[0, 0, 0], [1, 0, 0]])).toThrow(/Plane/);
    expect(() => fitCylinder([[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]], [0, 0, 1])).toThrow(/Cylinder/);
    expect(() => fitSphere([[0, 0, 0], [1, 0, 0], [0, 1, 0]])).toThrow(/Sphere/);
    expect(() => fitCone([[0, 0, 0]], [[0, 0, 1]])).toThrow(/Cone/);
    expect(() => slotFromPicks([[0, 0, 0], [1, 0, 0]])).toThrow(/Slot/);
    const min = fitType('Ebene', [[0, 0, 0], [2, 0, 0.01], [0, 3, -0.01]], [[0, 0, 1], [0, 0, 1], [0, 0, 1]]);
    finiteFit(min, 'minimal plane');
    const noisy = cylinder([0, 0, 0], [0, 0, 1], 5, 10, 20, 0.05, 9);
    finiteFit(fitCylinder(noisy.P, [0, 0, 1]), 'noisy cylinder');
  });
});

describe('alignment, extraction, undo and project roundtrip', () => {
  it('invert, Kabsch and a switch back to Original leave no drift', () => {
    const r = mulberry(321);
    const base: Vec3[] = [[0, 0, 0], [10, 0, 0], [0, 12, 0], [1, 2, 9], [4, -3, 2]];
    for (let i = 0; i < 12; i++) {
      const T = quatMat(r);
      for (const p of base) {
        const back = transformPoint(invertRigid(T), transformPoint(T, p));
        close(back[0], p[0], 1e-8, 1e-9);
        close(back[1], p[1], 1e-8, 1e-9);
        close(back[2], p[2], 1e-8, 1e-9);
      }
      const moved = applyPts(T, base);
      const abs = kabsch(base, moved);
      const err = moved.map((p, k) => norm(sub(transformPoint(abs, base[k]), p)));
      expect(Math.max(...err)).toBeLessThan(1e-6);
    }
    let pose = eye();
    let cloud = base.map((p) => [...p] as Vec3);
    const r2 = mulberry(322);
    for (let i = 0; i < 6; i++) {
      const absolute = quatMat(r2);
      const delta = mul(absolute, invertRigid(pose));
      cloud = applyPts(delta, cloud);
      pose = mul(delta, pose);
      const back = mul(eye(), invertRigid(pose));
      cloud = applyPts(back, cloud);
      pose = eye();
    }
    for (let i = 0; i < base.length; i++) {
      close(cloud[i][0], base[i][0], 1e-6, 1e-8);
      close(cloud[i][1], base[i][1], 1e-6, 1e-8);
      close(cloud[i][2], base[i][2], 1e-6, 1e-8);
    }
  });

  it('best fit, 3-2-1 and feature fit recover a known rigid move', () => {
    const src: Vec3[] = [];
    const tgt: { p: Vec3; n: Vec3 }[] = [];
    const shift: Vec3 = [0.3, -0.2, 0.15];
    const faces: { o: Vec3; n: Vec3 }[] = [
      { o: [1, 0, 0], n: [1, 0, 0] }, { o: [-1, 0, 0], n: [-1, 0, 0] },
      { o: [0, 1, 0], n: [0, 1, 0] }, { o: [0, -1, 0], n: [0, -1, 0] },
      { o: [0, 0, 1], n: [0, 0, 1] }, { o: [0, 0, -1], n: [0, 0, -1] },
    ];
    for (const f of faces) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const u: Vec3 = Math.abs(f.n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
      const v: Vec3 = [f.n[1] * u[2] - f.n[2] * u[1], f.n[2] * u[0] - f.n[0] * u[2], f.n[0] * u[1] - f.n[1] * u[0]];
      const p = add(f.o, add(scale(u, i * 0.4), scale(v, j * 0.4)));
      src.push(sub(p, shift));
      tgt.push({ p, n: f.n });
    }
    const icp = icpPointToPlane(src, tgt, { maxDist: 2, iters: 25 });
    const probe = transformPoint(icp.matrix, src[0]);
    close(probe[0], src[0][0] + shift[0], 0.05, 0);
    close(probe[1], src[0][1] + shift[1], 0.05, 0);
    close(probe[2], src[0][2] + shift[2], 0.05, 0);
    expect(icp.rms).toBeLessThan(0.05);

    const actual: [FrameEl, FrameEl, FrameEl] = [
      { kind: 'plane', origin: [0, 0, 0], dir: [0, 0, 1] },
      { kind: 'axis', origin: [0, 0, 0], dir: [1, 0, 0] },
      { kind: 'point', origin: [0, 0, 0], dir: [0, 1, 0] },
    ];
    const nominal: [FrameEl, FrameEl, FrameEl] = [
      { kind: 'plane', origin: [10, 20, 30], dir: [0, 0, 1] },
      { kind: 'axis', origin: [10, 20, 30], dir: [1, 0, 0] },
      { kind: 'point', origin: [10, 20, 30], dir: [0, 1, 0] },
    ];
    const posed = transformPoint(frame321(actual, nominal), [1, 2, 3]);
    close(posed[0], 11, 1e-6, 0);
    close(posed[1], 22, 1e-6, 0);
    close(posed[2], 33, 1e-6, 0);

    const names = ['A', 'B', 'C', 'D'];
    const centers: Vec3[] = [[0, 0, 0], [8, 1, 0], [1, 9, 2], [2, 3, 7]];
    const fit = featureBestFit(
      centers.map((c, i) => ({ name: names[i], center: c })),
      centers.map((c, i) => ({ name: names[i], center: add(c, [4, -1, 2]) })),
    );
    expect(Math.max(...fit.residuals.map((e) => e.residual))).toBeLessThan(1e-6);
  });

  it('controls follow the measured point back to the original pose', () => {
    const nominal: Vec3 = [8, 0, 0];
    let center: Vec3 = [10, 2, 3];
    const control = { id: 1, kind: 'X', featureIds: [1], nominal: nominal[0], tolUp: 5, tolLo: -5 } as Control;
    const read = () => evaluate(control, new Map([[1, { id: 1, measured: { type: 'Punkt', center, normal: [0, 0, 1], rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 1 } } as Feature]]));
    const start = read();
    close(start.deviation!, 2, 1e-9, 0);
    const r = mulberry(15);
    let pose = eye();
    for (let i = 0; i < 5; i++) {
      const absolute = quatMat(r);
      const delta = mul(absolute, invertRigid(pose));
      center = transformPoint(delta, center);
      pose = mul(delta, pose);
      expect(Number.isFinite(read().measured!)).toBe(true);
      const back = mul(eye(), invertRigid(pose));
      center = transformPoint(back, center);
      pose = eye();
    }
    const end = read();
    close(end.measured!, start.measured!, 1e-6, 0);
    close(end.deviation!, start.deviation!, 1e-6, 0);
  });

  it('boundary-from-points re-extraction does not grow', () => {
    const seg = 16, rings = 5, radius = 5, h = 12;
    const pos: number[] = [], nrm: number[] = [], idx: number[] = [];
    for (let j = 0; j < rings; j++) {
      const z = (j / (rings - 1)) * h;
      for (let i = 0; i < seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        pos.push(radius * Math.cos(a), radius * Math.sin(a), z);
        nrm.push(Math.cos(a), Math.sin(a), 0);
      }
    }
    for (let j = 0; j < rings - 1; j++) for (let i = 0; i < seg; i++) {
      const a = j * seg + i, b = j * seg + (i + 1) % seg, c = (j + 1) * seg + i, d = (j + 1) * seg + (i + 1) % seg;
      idx.push(a, c, b, b, c, d);
    }
    const created = Uint32Array.from({ length: pos.length / 3 }, (_, i) => i);
    const pts: Vec3[] = [];
    for (let i = 0; i < pos.length; i += 3) pts.push([pos[i], pos[i + 1], pos[i + 2]]);
    const ns: Vec3[] = [];
    for (let i = 0; i < nrm.length; i += 3) ns.push([nrm[i], nrm[i + 1], nrm[i + 2]]);
    let fit = { ...fitCylinder(pts, [0, 0, 1]), type: 'Zylinder' as const };
    const params = { maxDist: 0.5, sigma: 3, sigmaOn: false, maxAngleDeg: 35, angleOn: true, margin: 0, iterations: 2, pointBound: true, frozenIdx: created };
    const counts: number[] = [];
    let cur: Uint32Array = created;
    for (let k = 0; k < 4; k++) {
      const out = reextract(fit, new Float32Array(pos), new Float32Array(nrm), cur, params, [[radius, 0, 0], [radius, 0, h]], new Uint32Array(idx));
      finiteFit(out.fit, 'reextract');
      counts.push(out.indices.length);
      cur = Uint32Array.from(out.indices);
      fit = { ...out.fit, type: 'Zylinder' };
    }
    expect(new Set(counts).size).toBe(1);
    expect(counts[0]).toBe(created.length);
  });

  it('undo and redo walk one generated action at a time', () => {
    const r = mulberry(77);
    const h = createHistory<number[]>(40);
    let now: number[] = [];
    const states: number[][] = [[]];
    for (let i = 0; i < 15; i++) {
      historyRecord(h, `step ${i}`, now.slice());
      now = [...now, Math.floor(r() * 1000)];
      states.push(now.slice());
    }
    for (let i = states.length - 2; i >= 0; i--) {
      now = historyUndo(h, now)!.state;
      expect(now).toEqual(states[i]);
    }
    expect(historyUndo(h, now)).toBeNull();
    for (let i = 1; i < states.length; i++) {
      now = historyRedo(h, now)!.state;
      expect(now).toEqual(states[i]);
    }
    historyRecord(h, 'branch', now.slice());
    expect(h.redoStack).toEqual([]);
  });

  it('a project file keeps features, alignments and color maps', () => {
    const r = mulberry(9);
    for (let n = 0; n < 4; n++) {
      const positions = Float32Array.from({ length: 12 }, () => r() * 10);
      const indices = Uint32Array.from([0, 1, 2, 1, 2, 3]);
      const json = {
        state: {
          features: [{ id: n + 1, name: `Plane ${n}`, type: 'Ebene' }],
          alignments: [{ id: n + 1, name: `N-point ${n}`, matrix: quatMat(r), kind: 'points' }],
          colorMaps: [{ id: n + 1, name: `Color map ${n}`, visible: n === 0, maxDist: 2 + n, tol: 0.1, vmin: -1, vmax: 1 }],
        },
      };
      const back = readProject(writeProject(json, { positions, indices }, packIndices({ ['f' + (n + 1)]: indices })));
      expect(back.json.state.features).toEqual(json.state.features);
      expect(back.json.state.alignments[0].name).toBe(json.state.alignments[0].name);
      expect(back.json.state.alignments[0].matrix).toEqual(json.state.alignments[0].matrix);
      expect(back.json.state.colorMaps).toEqual(json.state.colorMaps);
      expect(Array.from(back.mesh.positions)).toEqual(Array.from(positions));
      expect(Array.from(back.idx.data)).toEqual(Array.from(indices));
    }
  });
});

describe('signed color map and mesh import', () => {
  it('signed distance follows the CAD normal through a rigid pose', () => {
    const r = mulberry(5);
    const tri = { a: [0, 0, 0] as Vec3, b: [10, 0, 0] as Vec3, c: [0, 8, 0] as Vec3 };
    const offsets = [-1.5, -0.2, 0, 0.2, 1.5];
    for (let i = 0; i < 8; i++) {
      const m = quatMat(r);
      const posed = { a: transformPoint(m, tri.a), b: transformPoint(m, tri.b), c: transformPoint(m, tri.c) };
      const origin = [2, 2, 0] as Vec3;
      const samples = offsets.map((d) => transformPoint(m, [origin[0], origin[1], d]));
      const dist = signedDistances(samples, [posed], 2);
      offsets.forEach((d, k) => {
        if (Math.abs(d) > 2) expect(Number.isFinite(dist[k])).toBe(false);
        else close(dist[k], d, 1e-6, 1e-6);
      });
    }
    const inside = colorOf(0.02, -2, 2, 0.1)!;
    const over = colorOf(1, -2, 2, 0.1)!;
    const under = colorOf(-1, -2, 2, 0.1)!;
    expect(inside[1]).toBeGreaterThan(inside[0]);
    expect(over[0]).toBeGreaterThan(over[2]);
    expect(under[2]).toBeGreaterThan(under[0]);
    expect(colorOf(0.02, -1, 1, 0.05)).toEqual(colorOf(0.02, -1, 1, 0.05));
    const far = signedDistances([[2, 2, 9]], [tri], 2);
    expect(Number.isFinite(far[0])).toBe(false);
  });

  it('STL, PLY, OBJ and XYZ round-trip, and a forged PLY is refused', () => {
    const tri = [0, 0, 0, 1, 0, 0, 0, 1, 0];
    const ascii = `solid t\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 0\nendloop\nendfacet\nendsolid t\n`;
    const stl = parseSTL(new TextEncoder().encode(ascii).buffer);
    expect(stl.indices.length).toBe(3);
    expect(stl.positions.length).toBeGreaterThanOrEqual(9);
    const bin = new ArrayBuffer(84 + 50);
    const dv = new DataView(bin);
    dv.setUint32(80, 1, true);
    tri.forEach((v, i) => dv.setFloat32(84 + 12 + i * 4, v, true));
    const bst = parseSTL(bin);
    expect(bst.indices.length).toBe(3);
    const obj = parseOBJ(new TextEncoder().encode('v 0 0 0\nv 2 0 0\nv 0 3 0\nv 0 0 4\nf 1 2 3\nf -1 -2 -3\n').buffer);
    expect(obj.indices.length).toBe(6);
    const ply = parsePLY(new TextEncoder().encode('ply\nformat ascii 1.0\nelement vertex 3\nproperty float x\nproperty float y\nproperty float z\nelement face 1\nproperty list uchar int vertex_indices\nend_header\n0 0 0\n1 0 0\n0 1 0\n3 0 1 2\n').buffer);
    expect(ply.indices.length).toBe(3);
    const xyz = parseXYZ(new TextEncoder().encode('# comment\n1 2 3\nbad line\n4,5,6\n').buffer);
    expect(Array.from(xyz.positions)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(() => parseSTL(new TextEncoder().encode('solid empty\nendsolid empty\n').buffer)).toThrow(/STL/);
    expect(() => parsePLY(new TextEncoder().encode('ply\nformat ascii 1.0\nelement vertex 999999999\nproperty float x\nproperty float y\nproperty float z\nend_header\n').buffer)).toThrow(/PLY/);
    const pointStl = new ArrayBuffer(84 + 50);
    const pd = new DataView(pointStl);
    pd.setUint32(80, 1, true);
    for (let k = 0; k < 9; k++) pd.setFloat32(84 + 12 + k * 4, k < 3 ? [4, 5, 6][k] : [4, 5, 6][k % 3], true);
    const cloud = parseSTL(pointStl, 'scaniverse');
    expect(cloud.indices.length).toBe(0);
    expect(cloud.positions[0]).toBeCloseTo(4);
  });
});

function halfCylinder(ang0: number, radius: number, gap: number): Vec3[] {
  const inset = gap / Math.max(radius, 0.1);
  const out: Vec3[] = [];
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const a = ang0 + inset + ((Math.PI - 2 * inset) * i) / 7;
    out.push([radius * Math.cos(a), radius * Math.sin(a), j * 2]);
  }
  return out;
}

function halfCone(ang0: number, ha: number, gap: number): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) {
    const a = ang0 + gap + ((Math.PI - 2 * gap) * i) / 7;
    const t = 10 + j * 2;
    const rad = t * Math.tan(ha);
    out.push([rad * Math.cos(a), rad * Math.sin(a), t]);
  }
  return out;
}
