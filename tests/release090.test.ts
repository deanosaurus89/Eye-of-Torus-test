import { describe, expect, it } from 'vitest';
import { angularGapDeg, joinLoops, joinedFit, nominalSurface, sameSurfaceIds } from '../src/core/cadjoin';
import { bufferArea, loopsForNominal, meshArea, planeNominalDraw } from '../src/core/facetrim';
import type { FitResult } from '../src/core/fit';
import type { Vec3 } from '../src/core/linalg';

function gridPlane(n = 6) {
  const pos: number[] = [];
  const idx: number[] = [];
  const id = (i: number, j: number) => i * (n + 1) + j;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) pos.push(i * 4, j * 4, 0.35);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const a = id(i, j), b = id(i + 1, j), c = id(i + 1, j + 1), d = id(i, j + 1);
    idx.push(a, b, c, a, c, d);
  }
  const tri: Vec3[] = [0, 1, n + 1].map((k) => [pos[3 * k], pos[3 * k + 1], pos[3 * k + 2]]);
  return { pos: new Float32Array(pos), idx: new Uint32Array(idx), wires: [tri] };
}

function semi(ang0: number, z0 = -10, z1 = 10, R = 10): Vec3[] {
  const loop: Vec3[] = [];
  for (let i = 0; i <= 18; i++) {
    const a = ang0 + (Math.PI * i) / 18;
    loop.push([R * Math.cos(a), R * Math.sin(a), z0]);
  }
  for (let i = 0; i <= 18; i++) {
    const a = ang0 + (Math.PI * (18 - i)) / 18;
    loop.push([R * Math.cos(a), R * Math.sin(a), z1]);
  }
  return loop;
}

describe('2026.0.90 CAD nominals', () => {
  it('preview and the created plane cover the same whole face, not one triangle', () => {
    const { pos, idx, wires } = gridPlane();
    const fit: FitResult = { type: 'Ebene', center: [12, 12, 0], normal: [0, 0, 1], rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 4 };
    const loops = loopsForNominal(fit, wires, pos, idx);
    const preview = planeNominalDraw(fit, loops, pos, idx)!;
    const created = planeNominalDraw(fit, loops, pos, idx)!;
    const mesh = meshArea(pos, idx);
    const one = meshArea(pos, idx.slice(0, 3));
    const previewA = bufferArea(preview.tri);
    const createdA = bufferArea(created.tri);
    expect(createdA).toBeCloseTo(previewA, 4);
    expect(previewA).toBeGreaterThan(mesh * 0.9);
    expect(previewA).toBeGreaterThan(one * 8);
    const zs = new Set<number>();
    for (let i = 2; i < preview.tri.length; i += 3) zs.add(Math.round(preview.tri[i] * 1000));
    expect(zs.size).toBe(1);
  });

  it('two coaxial half-faces become one complete cylinder, and a separate bore stays out', () => {
    const fit: FitResult = { type: 'Zylinder', center: [0, 0, 0], normal: [0, 0, 1], radius: 10, length: 20, rms: 0, form: 0, maxPos: 0, maxNeg: 0, n: 8 };
    const left = semi(0);
    const right = semi(Math.PI);
    const far = semi(0).map((p) => [p[0] + 80, p[1], p[2]] as Vec3);
    const faces = [
      { id: 1, geom: { type: 'Zylinder' as const, origin: [0, 0, 0] as Vec3, normal: [0, 0, 1] as Vec3, radius: 10, edges: [], loops: [left] }, samples: left },
      { id: 2, geom: { type: 'Zylinder' as const, origin: [0.1, -0.1, 0] as Vec3, normal: [0, 0, -1] as Vec3, radius: 10.05, edges: [], loops: [right] }, samples: right },
      { id: 3, geom: { type: 'Zylinder' as const, origin: [80, 0, 0] as Vec3, normal: [0, 0, 1] as Vec3, radius: 10, edges: [], loops: [far] }, samples: far },
    ];
    expect(sameSurfaceIds(faces, 1, fit).slice().sort((a, b) => a - b)).toEqual([1, 2]);
    const loops = joinLoops(faces[0].geom.loops, faces[1].geom.loops);
    const joined = joinedFit(fit, faces[1].geom, loops);
    expect(angularGapDeg(joined, loops)).toBeLessThan(25);
    const surf = nominalSurface(joined, loops)!;
    expect(bufferArea(surf.tri)).toBeGreaterThan(2 * Math.PI * 10 * 20 * 0.75);
  });
});
